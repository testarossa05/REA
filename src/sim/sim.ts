// 시뮬레이션 본체: 건설 → 공정 실행 → 에너지 수지 → 판매 → 구매 → 일/월 마감
// 렌더러·UI와 무관한 순수 로직이다. 고정 시간간격(0.1일)으로 step()을 반복 호출한다.
import { FREIGHT, HAUL, MAINT, SGA, WAGE } from './econ';
import { DEF, isProcess } from './facilities';
import { FAMILIES, FAMILY, FLAT, MAT, MATS, RAWS, SCRAP_GRADES, DEPTH, SEMI_SALE } from './materials';
import * as market from './market';
import * as orders from './orders';
import { COEF, RECIPE, clamp, condF, has, lfS, rhC, rhH, rhN, treatCap } from './recipes';
import type { Ctx, Recipe } from './recipes';
import { rand } from './rng';
import { updateRatings } from './rating';
import { blankLedger, dateOf, ebitda, netIncome, opIncome, sumRev } from './state';
import { TECH } from './techs';
import type {
  Attr,
  CostKey,
  FacType,
  Facility,
  Family,
  FlatFamily,
  Mat,
  NewsItem,
  Order,
  ProductMat,
  RawMat,
  RevKey,
  SimState,
} from './types';
import { World, cells, idx } from './world';
import type { Cell } from './world';

export const DT = 0.1;
/** 도로 1타일당 용선 온도강하 ℃ (토페도카) */
export const HM_DROP = 2.2;
export const ROAD_COST = 0.5;

/** 렌더러·오디오가 소비하는 일회성 이벤트 */
export interface Fx {
  kind: 'place' | 'built' | 'demolish' | 'broken' | 'fixed' | 'order' | 'late' | 'tech' | 'incident' | 'money' | 'goal' | 'upgrade' | 'news' | 'month';
  fac?: number;
  text?: string;
  amount?: number;
}

/** 틱 동안의 에너지·배출 집계 */
interface TickE {
  low: number;
  high: number;
  ng: number;
  bfg: number;
  cog: number;
  ldg: number;
  kwh: number;
  gen: number;
  o2: number;
  h2: number;
  co2: number;
}

const FLAT_SET = new Set<string>(FLAT);
const IRONMAKING: FacType[] = ['bf1', 'bf2'];
const CASTERS: FacType[] = ['ccm_b', 'ccm_s'];

export const GRID_FACTOR_2026 = 0.41; // tCO2/MWh
export const NG_CO2 = 0.0561; // tCO2/GJ

export class Sim implements Ctx {
  w: World;
  rec = new Map<number, Recipe>();
  /** t당 구내물류비(만원) */
  logi = new Map<number, number>();
  fx: Fx[] = [];
  dirty = true;
  private e: TickE = blankTick();
  private capCache: Record<string, number> = {};
  private shipLeft = 0;
  /** 일 단위 판매량(글럿 계산) */
  soldToday: Record<string, number> = {};
  /** 외부에서 등록하는 돌발상황 선택기 */
  pickIncident: ((sim: Sim) => { id: string; fac: number | null } | null) | null = null;
  /** 목표 평가기 */
  checkGoals: ((sim: Sim) => void) | null = null;

  constructor(public s: SimState) {
    this.w = new World(s);
    this.sync();
  }

  // ─────────────── 조회 ───────────────
  fac(id: number) {
    return this.s.facs.find((f) => f.id === id);
  }
  list(...types: FacType[]) {
    return this.s.facs.filter((f) => types.includes(f.type));
  }
  /** 가동 가능한(건설 완료·연결) 설비 */
  live(...types: FacType[]) {
    return this.s.facs.filter((f) => types.includes(f.type) && f.state !== 'building' && f.connected);
  }
  has(type: FacType) {
    return this.s.facs.some((f) => f.type === type && f.state !== 'building');
  }
  // Ctx 구현
  attr(m: Mat): Attr {
    return this.s.attr[m] ?? DEFAULT_ATTR[m] ?? {};
  }
  stock(m: Mat) {
    return this.s.stock[m] ?? 0;
  }
  tech(id: string) {
    return this.s.tech.includes(id);
  }
  get scrapGrade() {
    return this.s.scrapGrade;
  }
  price(id: string) {
    let p = this.s.market.price[id] ?? 0;
    if (id === 'scrap') p += SCRAP_GRADES[this.s.scrapGrade].add;
    else if (MAT[id as Mat]?.group === 'product') p += this.s.carbon.bonus ?? 0;
    return p;
  }
  hmDrop(f: Facility) {
    let q = 0;
    let d = 0;
    for (const b of this.live(...IRONMAKING)) {
      const k = this.w.dist(b, f);
      if (k < 0) continue;
      const wgt = Math.max(1, b.rate);
      q += wgt;
      d += wgt * k;
    }
    return q ? (d / q) * HM_DROP : 40;
  }
  chargeT(f: Facility) {
    if (!has(f, 'hcr')) return 25;
    const src = this.live(f.type === 'barmill' ? 'ccm_b' : 'ccm_s');
    let best = Infinity;
    for (const c of src) {
      const d = this.w.dist(c, f);
      if (d >= 0) best = Math.min(best, d);
    }
    if (!Number.isFinite(best)) return 25;
    // 재고가 오래 머물수록 식는다
    const st = f.type === 'barmill' ? this.stock('billet') : FLAT.reduce((a, k) => a + this.stock(`slab_${k}`), 0);
    const days = st / Math.max(500, f.rate);
    const fresh = clamp(1 - (days - 0.6) / 4, 0.3, 1);
    return Math.max(25, 25 + (Math.max(250, 720 - 14 * best) - 25) * fresh);
  }
  mix(f: Facility): Partial<Record<Family, number>> {
    const m: Partial<Record<Family, number>> = {};
    const fill = (fams: readonly Family[], src: string, route: string) => {
      let sum = 0;
      for (const k of fams) {
        const q = this.stock(`${src}_${k}` as Mat) * this.routeW(route, k);
        if (q > 0.5) {
          m[k] = q;
          sum += q;
        }
      }
      if (sum <= 0) {
        // 재고가 없을 때는 계획 비중으로 표시만 한다
        const sh = fams.map((k) => this.s.plan.share[k] ?? 0);
        const t = sh.reduce((a, b) => a + b, 0);
        if (t > 0) fams.forEach((k, i) => sh[i] > 0 && (m[k] = sh[i] / t));
        else m[fams[0]] = 1;
      } else for (const k of fams) if (m[k]) m[k]! /= sum;
    };
    switch (f.type) {
      case 'ccm_b':
      case 'barmill':
        m.RB = 1;
        break;
      case 'ccm_s':
        fill(FLAT, 'steel', '');
        break;
      case 'hsm':
        fill(FLAT, 'slab', 'hrc');
        break;
      case 'plate':
        fill(['CQ', 'HS', 'LP'], 'slab', 'plate');
        break;
      case 'crm':
        fill(['CQ', 'IF'], 'hrc', '');
        break;
      case 'cgl':
        fill(['CQ', 'IF'], 'crc', '');
        break;
    }
    return m;
  }
  /** 같은 슬래브를 열연과 후판이 나눠 쓸 때, 주문이 몰린 쪽으로 우선 배정 */
  private routeW(route: string, k: Family) {
    if (route !== 'hrc' && route !== 'plate') return 1;
    if (k === 'IF') return 1;
    if (!this.has('hsm') || !this.has('plate')) return 1;
    const need = (r: string) =>
      this.s.orders.reduce((a, o) => {
        if (o.status !== 'active' || o.family !== k) return a;
        const viaHsm = o.mat.startsWith('hrc') || o.mat.startsWith('crc') || o.mat.startsWith('gi');
        return a + ((r === 'hrc') === viaHsm ? o.qty - o.done : 0);
      }, 0);
    const nh = need('hrc') + 400;
    const np = need('plate') + 400;
    return route === 'hrc' ? clamp((2 * nh) / (nh + np), 0.05, 1) : clamp((2 * np) / (nh + np), 0.05, 1);
  }

  // ─────────────── 저장공간 ───────────────
  storeKey(m: string) {
    const g = MAT[m].group;
    if (g === 'bulk') return 'bulk';
    if (g === 'product') return 'product';
    if (m.startsWith('slab_')) return 'slab';
    if (m.startsWith('steel_') && m !== 'steel_RB') return 'steelS';
    return m;
  }
  capOf(key: string) {
    return this.capCache[key] ?? 0;
  }
  used(key: string) {
    if (key === 'bulk') return BULK.reduce((a, m) => a + this.stock(m), 0);
    if (key === 'product') return PROD.reduce((a, m) => a + this.stock(m), 0);
    if (key === 'slab') return FLAT.reduce((a, k) => a + this.stock(`slab_${k}`), 0);
    if (key === 'steelS') return FLAT.reduce((a, k) => a + this.stock(`steel_${k}`), 0);
    return this.stock(key as Mat);
  }
  space(key: string) {
    return Math.max(0, this.capOf(key) - this.used(key));
  }
  private calcCaps() {
    const n = (t: FacType) => this.live(t).length;
    const sum = (ts: FacType[]) => this.live(...ts).reduce((a, f) => a + DEF[f.type].cap, 0);
    const c: Record<string, number> = {};
    c.bulk = n('yard') * DEF.yard.cap;
    c.scrap = n('scrapyard') * DEF.scrapyard.cap;
    c.flux = 12000 + n('yard') * 30000; // 국내 석회석: 사일로 + 야드 일부
    c.alloy = 20000;
    c.zinc = 6000;
    c.sinter = n('sinter') * 30000;
    c.coke = n('coke') * 20000;
    c.dri = n('dri') * 20000;
    c.hotmetal = sum(['bf1', 'bf2']) * 0.35;
    c.pigiron = c.hotmetal > 0 || n('eaf') ? 60000 : 0;
    c.raw_bof = sum(['bof']) * 0.25;
    c.raw_eaf = sum(['eaf']) * 0.25;
    c.steel_RB = sum(['ccm_b']) * 0.25;
    c.steelS = sum(['ccm_s']) * 0.25;
    c.billet = n('ccm_b') * 20000 + n('barmill') * 10000;
    c.slab = n('ccm_s') * 40000 + (n('hsm') + n('plate')) * 30000;
    c.product = n('warehouse') * DEF.warehouse.cap + (n('barmill') + n('hsm') + n('plate') + n('crm') + n('cgl')) * 8000;
    c.slag = 1e9;
    this.capCache = c;
  }

  // ─────────────── 재고 입출 ───────────────
  add(m: string, q: number, unit?: number, at?: Attr) {
    if (q <= 0) return;
    const s = this.s;
    const old = Math.max(0, s.stock[m] ?? 0);
    const tot = old + q;
    if (unit !== undefined) s.avg[m] = ((s.avg[m] ?? unit) * old + unit * q) / tot;
    if (at) {
      const a = (s.attr[m] ??= { ...at });
      const w = q / tot;
      for (const k of Object.keys(at)) a[k] = a[k] === undefined ? at[k] : a[k] * (1 - w) + at[k] * w;
    }
    s.stock[m] = tot;
  }
  take(m: string, q: number) {
    const s = this.s;
    const have = s.stock[m] ?? 0;
    const g = Math.min(have, q);
    s.stock[m] = have - g < 1e-6 ? 0 : have - g;
    return g;
  }
  private flow(key: string, rate: number, dt: number) {
    const f = this.s.flows;
    const a = 1 - Math.exp(-dt / 4);
    f[key] = (f[key] ?? 0) + (rate - (f[key] ?? 0)) * a;
  }

  // ─────────────── 돈 ───────────────
  pay(k: CostKey, v: number) {
    this.s.led.cost[k] += v;
    this.s.cash -= v;
  }
  /** 비용 인식만 하고 현금은 움직이지 않는다(원료는 입고 시 현금 지출) */
  private expense(k: CostKey, v: number) {
    this.s.led.cost[k] += v;
  }
  earn(k: RevKey, v: number) {
    this.s.led.rev[k] += v;
    this.s.cash += v;
  }
  /** 철강재 판매: 매출을 잡고 출하 운임과 판매관리비를 함께 낸다 */
  sell(m: string, q: number, price: number) {
    const v = (q * price) / 10000;
    this.earn(MAT[m].rev ?? 'semi', v);
    this.pay('logistics', (q * FREIGHT) / 10000);
    this.pay('other', v * SGA);
  }
  spendCapex(v: number) {
    this.s.led.capex += v;
    this.s.cash -= v;
  }
  /** 쓸 수 있는 돈: 현금 + 남은 차입한도(자동차입 시) */
  get buyingPower() {
    return this.s.cash + (this.s.flags.autoLoan ? Math.max(0, this.s.credit - this.s.loan) : 0);
  }
  canAfford(v: number) {
    return !!this.s.flags.freeMoney || this.buyingPower >= v;
  }
  borrow(v: number) {
    const q = Math.min(v, this.s.credit - this.s.loan);
    if (q <= 0) return 0;
    this.s.loan += q;
    this.s.cash += q;
    return q;
  }
  repay(v: number) {
    const q = Math.min(v, this.s.loan, Math.max(0, this.s.cash));
    if (q <= 0) return 0;
    this.s.loan -= q;
    this.s.cash -= q;
    return q;
  }

  news(kind: NewsItem['kind'], text: string, fac?: number) {
    this.s.news.unshift({ day: this.s.t, kind, text, fac });
    if (this.s.news.length > 160) this.s.news.length = 160;
    this.fx.push({ kind: 'news', text, fac });
  }

  // ─────────────── 건설·철거 ───────────────
  why(type: FacType): string {
    const d = DEF[type];
    if (d.tech && !this.tech(d.tech)) return `연구 필요: ${TECH[d.tech].name}`;
    if (!this.canAfford(d.cost)) return '자금 부족';
    return '';
  }

  place(type: FacType, x: number, y: number, rot: 0 | 1 | 2 | 3, instant = false): { ok: boolean; why: string; id: number } {
    const d = DEF[type];
    const no = (why: string) => ({ ok: false, why, id: 0 });
    if (!instant) {
      const w = this.why(type);
      if (w) return no(w);
    }
    const c = this.w.canPlace(type, x, y, rot);
    if (!c.ok) return no(c.why);
    const s = this.s;
    const params: Record<string, number> = {};
    for (const p of d.params) params[p.id] = p.def;
    const f: Facility = {
      id: s.nextFac++,
      type,
      x,
      y,
      rot,
      state: instant || d.days === 0 ? 'run' : 'building',
      enabled: true,
      left: instant ? 0 : d.days,
      repairTeam: false,
      params,
      upgrades: [],
      upgrading: null,
      cond: 100,
      lining: 100,
      heat: IRONMAKING.includes(type) ? (instant ? 100 : 45) : 100,
      util: 0,
      rate: 0,
      limit: 'ok',
      connected: false,
      maintEvery: isProcess(type) && d.cap > 0 && !STORAGE.has(type) ? 180 : 0,
      sinceMaint: 0,
      total: 0,
      day0: s.t,
      capex: d.cost,
      kpi: {},
      derate: 0,
      derateLeft: 0,
      utilHist: [],
    };
    s.facs.push(f);
    // 부지 정리: 나무 제거
    const set = new Set(cells(type, x, y, rot).map((k) => idx(k.x, k.y)));
    if (s.trees.some((t) => set.has(t))) s.trees = s.trees.filter((t) => !set.has(t));
    if (!instant) this.spendCapex(d.cost);
    this.dirty = true;
    this.w.rebuild();
    this.sync();
    if (!instant) this.fx.push({ kind: 'place', fac: f.id, amount: -d.cost });
    return { ok: true, why: '', id: f.id };
  }

  /** 철거. 착공 직후에는 대부분 돌려받고, 이후에는 고철값만 남는다. */
  refundOf(f: Facility) {
    const d = DEF[f.type];
    if (d.cat === 'scenery') return d.cost * 0.5;
    if (f.state === 'building' && f.left > d.days * 0.9) return d.cost * 0.95;
    return f.capex * 0.2;
  }
  demolish(id: number) {
    const s = this.s;
    const f = this.fac(id);
    if (!f) return 0;
    const r = this.refundOf(f);
    s.cash += r;
    s.led.capex -= r;
    s.facs = s.facs.filter((k) => k.id !== id);
    this.rec.delete(id);
    this.dirty = true;
    this.w.rebuild();
    this.sync();
    this.fx.push({ kind: 'demolish', amount: r });
    return r;
  }

  addRoad(cs: Cell[]): { n: number; cost: number; why: string } {
    const ok = cs.filter((c) => this.w.roadOk(c.x, c.y));
    if (!ok.length) return { n: 0, cost: 0, why: cs.length ? '도로를 놓을 수 없는 자리입니다' : '' };
    const cost = ok.length * ROAD_COST;
    if (!this.canAfford(cost)) return { n: 0, cost, why: '자금 부족' };
    const set = new Set(ok.map((c) => idx(c.x, c.y)));
    this.s.road.push(...set);
    this.s.trees = this.s.trees.filter((t) => !set.has(t));
    this.spendCapex(cost);
    this.dirty = true;
    this.w.rebuild();
    this.sync();
    return { n: ok.length, cost, why: '' };
  }
  removeRoad(x: number, y: number) {
    const i = idx(x, y);
    if (!this.w.road[i] || (y === 34 && x < 4)) return false;
    this.s.road = this.s.road.filter((r) => r !== i);
    this.s.cash += ROAD_COST * 0.5;
    this.dirty = true;
    this.w.rebuild();
    this.sync();
    return true;
  }
  /** 끊어진 설비를 가장 가까운 연결 도로까지 자동으로 잇는다 */
  autoRoad(id: number) {
    const f = this.fac(id);
    if (!f) return { n: 0, cost: 0, why: '' };
    const p = this.w.autoRoad(f);
    if (p === null) return { n: 0, cost: 0, why: '이어 붙일 길을 찾지 못했습니다' };
    if (!p.length) return { n: 0, cost: 0, why: '이미 연결되어 있습니다' };
    return this.addRoad(p);
  }

  setParam(id: number, key: string, v: number) {
    const f = this.fac(id);
    const p = f && DEF[f.type].params.find((k) => k.id === key);
    if (!f || !p) return;
    if (p.needUpgrade && !has(f, p.needUpgrade)) return;
    f.params[key] = clamp(Math.round(v / p.step) * p.step, p.min, p.max);
    this.ahead.clear();
    this.refreshRecipe(f);
  }
  upgradeWhy(f: Facility, uid: string) {
    const u = DEF[f.type].upgrades.find((k) => k.id === uid);
    if (!u) return '없는 업그레이드';
    if (has(f, uid)) return '설치 완료';
    if (f.upgrading) return '다른 공사 진행 중';
    if (f.state === 'building') return '건설 중';
    if (u.tech && !this.tech(u.tech)) return `연구 필요: ${TECH[u.tech].name}`;
    if (!this.canAfford(u.cost)) return '자금 부족';
    return '';
  }
  upgrade(id: number, uid: string) {
    const f = this.fac(id);
    if (!f || this.upgradeWhy(f, uid)) return false;
    const u = DEF[f.type].upgrades.find((k) => k.id === uid)!;
    this.spendCapex(u.cost);
    f.capex += u.cost;
    f.upgrading = { id: uid, left: u.days };
    return true;
  }
  maintDays(f: Facility) {
    // 전로·연주처럼 상류가 멈출 수 없는 공정은 수리일수를 짧게 잡는다
    const hot = f.type === 'bof' || f.type === 'ccm_s' || f.type === 'ccm_b';
    return clamp(1.8 + Math.sqrt(f.capex) / 22, 1.5, 5) * (hot ? 0.65 : 1);
  }
  maintCost(f: Facility) {
    return f.capex * MAINT;
  }
  startMaint(id: number) {
    const f = this.fac(id);
    if (!f || f.state !== 'run' || !isProcess(f.type)) return false;
    f.state = 'maint';
    f.left = this.maintDays(f);
    this.pay('maint', this.maintCost(f));
    f.sinceMaint = 0;
    return true;
  }
  relineCost(f: Facility) {
    return DEF[f.type].cost * 0.4;
  }
  startReline(id: number) {
    const f = this.fac(id);
    if (!f || !IRONMAKING.includes(f.type) || f.state === 'building' || f.state === 'reline') return false;
    const c = this.relineCost(f);
    if (!this.canAfford(c)) return false;
    this.spendCapex(c);
    f.state = 'reline';
    f.left = 40;
    return true;
  }
  hire(kind: 'mech' | 'res' | 'safety' | 'env', d: number) {
    const s = this.s;
    s.staff[kind] = clamp(s.staff[kind] + d, 0, this.staffCap(kind));
  }
  staffCap(kind: 'mech' | 'res' | 'safety' | 'env') {
    const n = (t: FacType) => this.s.facs.filter((f) => f.type === t && f.state !== 'building').length;
    if (kind === 'mech') return n('maint') * 4;
    if (kind === 'res') return n('rnd') * 10;
    if (kind === 'safety') return n('safety') * 6;
    return 2 + n('safety') * 4;
  }

  // ─────────────── 공정 실행 ───────────────
  private refreshRecipe(f: Facility) {
    const fn = RECIPE[f.type];
    if (!fn) return null;
    const r = fn(f, this);
    this.rec.set(f.id, r);
    f.kpi = r.kpi;
    return r;
  }
  /** 도로망·저장능력·물류거리 등 느리게 변하는 값 갱신 */
  sync() {
    this.calcCaps();
    for (const f of this.s.facs) {
      this.refreshRecipe(f);
      this.logi.set(f.id, this.calcLogi(f));
    }
    this.dirty = false;
  }
  private calcLogi(f: Facility) {
    const r = this.rec.get(f.id);
    if (!r || !f.connected) return 0;
    let c = 0;
    for (const m of Object.keys(r.in)) {
      const src = this.nearestSource(m, f);
      if (src) c += r.in[m] * Math.max(0, src.d) * HAUL;
    }
    return c;
  }
  nearestSource(m: string, f: Facility): { f: Facility; d: number } | null {
    const types = SOURCE[m] ?? (m.startsWith('slab_') || m.startsWith('steel_') ? ['ccm_s'] : m.startsWith('hrc_') ? ['hsm'] : m.startsWith('crc_') ? ['crm'] : []);
    let best: { f: Facility; d: number } | null = null;
    for (const c of this.live(...(types as FacType[]))) {
      if (c.id === f.id) continue;
      const d = this.w.dist(c, f);
      if (d >= 0 && (!best || d < best.d)) best = { f: c, d };
    }
    return best;
  }

  /** 지금 낼 수 있는 능력 t/d. 0이면 이유를 limit에 기록한다. */
  private effective(f: Facility, r: Recipe): number {
    if (f.state !== 'run') {
      f.limit = f.state;
      return 0;
    }
    if (!f.connected) {
      f.limit = 'noroad';
      return 0;
    }
    if (!f.enabled) {
      f.limit = 'off';
      return 0;
    }
    f.limit = 'ok';
    const en = this.s.en;
    let k = 1 - f.derate;
    if (en.powerF < 0.995) {
      k *= en.powerF;
      f.limit = 'power';
    }
    if (r.o2 > 0 && en.o2F < 0.995) {
      const share = f.type === 'bf1' || f.type === 'bf2' ? 0.4 : 1;
      k *= 1 - share * (1 - en.o2F);
      f.limit = 'o2';
    }
    if (r.h2 > 0 && en.h2Cap < en.h2 * 0.995) {
      const h2F = en.h2 > 0 ? en.h2Cap / en.h2 : 1;
      k *= Math.max(0.1, h2F);
      f.limit = 'h2';
    }
    return r.cap * k;
  }

  /** 같은 원료를 쓰는 설비 묶음을 공평 배분으로 돌린다 */
  private run(types: FacType[], dt: number) {
    const jobs: { f: Facility; r: Recipe; q: number; k: number }[] = [];
    for (const f of this.s.facs) {
      if (!types.includes(f.type)) continue;
      const r = this.refreshRecipe(f);
      if (!r) continue;
      const cap = this.effective(f, r);
      if (cap <= 0) this.idle(f, dt);
      else jobs.push({ f, r, q: cap * dt, k: 1 });
    }
    if (!jobs.length) return;
    const dem: Record<string, number> = {};
    for (const j of jobs) for (const m in j.r.in) dem[m] = (dem[m] ?? 0) + j.r.in[m] * j.q;
    const outs: Record<string, number> = {};
    for (const j of jobs) {
      for (const m in j.r.in) {
        const ratio = dem[m] > 0 ? Math.min(1, this.stock(m as Mat) / dem[m]) : 1;
        if (ratio < j.k - 1e-6) {
          j.k = ratio;
          if (ratio < 0.97) j.f.limit = `in:${m}`;
        }
      }
      for (const m in j.r.out) {
        const key = this.storeKey(m);
        outs[key] = (outs[key] ?? 0) + j.r.out[m] * j.q * j.k;
      }
    }
    for (const j of jobs) {
      let k2 = 1;
      let why = '';
      for (const m in j.r.out) {
        if (m === 'slag') continue;
        const key = this.storeKey(m);
        if (m === 'hotmetal') continue; // 고로는 넘치면 주선기로 보낸다
        const ratio = outs[key] > 0 ? Math.min(1, this.space(key) / outs[key]) : 1;
        if (ratio < k2) {
          k2 = ratio;
          why = m;
        }
      }
      if (j.f.type === 'bf1' || j.f.type === 'bf2') {
        const room = this.space('hotmetal') + this.space('pigiron');
        const ratio = Math.min(1, room / Math.max(1, outs.hotmetal ?? 1));
        if (ratio < k2) {
          k2 = ratio;
          why = 'hotmetal';
        }
      }
      if (k2 < 0.97) j.f.limit = `out:${why}`;
      j.k *= k2;
    }
    for (const j of jobs) this.commit(j.f, j.r, j.q * j.k, dt);
  }

  private idle(f: Facility, dt: number) {
    const a = 1 - Math.exp(-dt / 2);
    f.rate += (0 - f.rate) * a;
    f.util += (0 - f.util) * a;
  }

  /** q t 생산을 확정하고 물질·에너지·비용을 기장 */
  private commit(f: Facility, r: Recipe, q: number, dt: number) {
    const s = this.s;
    const rate = q / dt;
    const a = 1 - Math.exp(-dt / 2);
    f.rate += (rate - f.rate) * a;
    f.util += (clamp(rate / Math.max(1, DEF[f.type].cap), 0, 1.3) - f.util) * a;
    if (q <= 0) return;
    f.total += q;
    let steelIn = 0;
    let steelOut = 0;
    for (const m in r.in) {
      const g = this.take(m, r.in[m] * q);
      this.cons[m] = (this.cons[m] ?? 0) + g;
      if (RAW_SET.has(m)) this.expense('raw', (g * (s.avg[m] ?? 0)) / 10000);
      if (m !== 'zinc') steelIn += g;
    }
    for (const m in r.out) {
      let g = r.out[m] * q;
      steelOut += m === 'slag' ? 0 : g;
      if (m === 'slag') {
        const p = (f.type === 'bf1' || f.type === 'bf2') && has(f, 'ggbs') ? this.price('slag') : COEF.slag;
        this.earn('byprod', (g * p) / 10000);
        continue;
      }
      if (m === 'hotmetal') {
        const room = this.space('hotmetal');
        if (g > room) {
          this.add('pigiron', g - room, undefined, { Cu: 0.005, P: r.attr.hotmetal?.P ?? 0.105 });
          this.prod.pigiron = (this.prod.pigiron ?? 0) + (g - room);
          this.expense('other', ((g - room) * 0.8) / 10000);
          s.cash -= ((g - room) * 0.8) / 10000;
          g = room;
        }
      }
      this.add(m, g, undefined, r.attr[m]);
      this.prod[m] = (this.prod[m] ?? 0) + g;
    }
    // 압연·연주에서 잘라낸 크롭은 사내 스크랩으로 되돌린다(스케일 손실 제외)
    if (CROP.has(f.type)) {
      const back = Math.max(0, steelIn - steelOut) * 0.8;
      const got = Math.min(back, this.space('scrap'));
      if (got > 0) {
        const p = s.avg.scrap * 0.6;
        this.add('scrap', got, p);
        this.expense('raw', -(got * p) / 10000); // 되돌린 스크랩만큼 원료비에서 공제한다
      }
    }
    const E = this.e;
    E.low += r.low * q;
    E.high += r.high * q;
    E.ng += r.ng * q;
    E.bfg += r.bfg * q;
    E.cog += r.cog * q;
    E.ldg += r.ldg * q;
    E.kwh += r.kwh * q;
    E.gen += r.gen * q;
    E.o2 += r.o2 * q;
    E.h2 += r.h2 * q;
    E.co2 += r.co2 * q;
    const l2 = this.tech('t_l2') ? COEF.l2 : 1;
    this.pay('other', (r.vc * l2 * q) / 10000);
    this.pay('logistics', ((this.logi.get(f.id) ?? 0) * q) / 10000);
    // 마모
    f.cond = clamp(f.cond - 0.12 * dt * clamp(rate / DEF[f.type].cap, 0, 1.2) * r.stress * (1 - 0.04 * Math.min(4, s.staff.mech)), 0, 100);
    if (f.type === 'bf1' || f.type === 'bf2') f.lining = clamp(f.lining - 0.016 * dt * r.stress, 0, 100);
  }

  cons: Record<string, number> = {};
  prod: Record<string, number> = {};
  sales: Record<string, number> = {};

  /** 정련 배분: 전로·전기로 용강을 강종별 래들로 나누고 LF·RH를 거치게 한다 */
  private dispatch(dt: number) {
    const s = this.s;
    const lfs = this.live('lf').filter((f) => f.state === 'run' && f.enabled);
    const rhs = this.live('rh').filter((f) => f.state === 'run' && f.enabled);
    const pf = s.en.powerF;
    const tLF = lfs.length ? lfs.reduce((a, f) => a + f.params.time, 0) / lfs.length : 0;
    const tRH = rhs.length ? rhs.reduce((a, f) => a + f.params.time, 0) / rhs.length : 0;
    let mLF = lfs.reduce((a, f) => a + 1440 * 0.92 * condF(f.cond) * (1 - f.derate), 0) * dt * pf; // 가용 처리시간(분)
    let mRH = rhs.reduce((a, f) => a + 1440 * 0.92 * condF(f.cond) * (1 - f.derate), 0) * dt * pf;
    const mLF0 = mLF;
    const mRH0 = mRH;
    let tonLF = 0;
    let tonRH = 0;
    const pool: Record<'bof' | 'eaf', number> = { bof: this.stock('raw_bof'), eaf: this.stock('raw_eaf') };
    const total = pool.bof + pool.eaf;
    let outS = 0;
    let wS = 0;
    if (total > 0.01) {
      const roomB = this.space('steel_RB');
      const roomS = this.space('steelS');
      const sh = this.planShare();
      const flatSh = FLAT.reduce((a, k) => a + sh[k], 0);
      const T = Math.min(total, (sh.RB > 0 ? roomB : 0) + (flatSh > 0 ? roomS : 0));
      let RB = Math.min(T * sh.RB, roomB);
      let FL = flatSh > 0 ? Math.min(T - RB, roomS) : 0;
      if (sh.RB > 0) RB = Math.min(T - FL, roomB);
      FL = Math.max(0, FL);
      const alloyNeed = (RB * FAMILY.RB.alloy + FLAT.reduce((a, k) => a + ((FL * sh[k]) / Math.max(1e-9, flatSh)) * FAMILY[k].alloy, 0)) / 1000;
      const alloyF = alloyNeed > 0 ? Math.min(1, this.stock('alloy') / alloyNeed) : 1;
      RB *= alloyF;
      FL *= alloyF;
      this.flagAlloy = alloyF < 0.97;

      const heat = { bof: 300, eaf: 130 };
      const lfMin = (src: 'bof' | 'eaf') => (tLF + 10) / heat[src];
      const rhMin = (src: 'bof' | 'eaf') => (tRH + 10) / heat[src];
      const send = (k: Family, src: 'bof' | 'eaf', q: number, lf: boolean, rh: boolean) => {
        q = Math.min(q, pool[src]);
        if (q <= 1e-6) return 0;
        pool[src] -= q;
        const raw = `raw_${src}` as Mat;
        const at = refine(this.attr(raw), k, src, lf ? tLF : 0, rh ? tRH : 0);
        this.take(raw, q);
        if (lf) {
          mLF -= q * lfMin(src);
          tonLF += q;
          this.e.kwh += (18 + 0.65 * tLF) * q;
          this.pay('other', (0.55 * q) / 10000);
        }
        if (rh) {
          mRH -= q * rhMin(src);
          tonRH += q;
          this.e.kwh += 8 * q;
          this.pay('other', (0.75 * q) / 10000);
        }
        const al = (FAMILY[k].alloy / 1000) * q;
        const g = this.take('alloy', al);
        this.cons.alloy = (this.cons.alloy ?? 0) + g;
        this.expense('raw', (g * (s.avg.alloy ?? 0)) / 10000);
        this.add(`steel_${k}`, q, undefined, at);
        s.led.crude += q;
        s.totals.crude += q;
        this.crudeTick += q;
        if (lf) {
          outS += (at.S ?? 0) * q;
          wS += q;
        }
        return q;
      };
      // 고급강부터 정련능력을 배정하고, 못 받는 물량은 일반강으로 격하한다
      let down = 0;
      for (const k of ['LP', 'HS', 'IF'] as const) {
        let want = (FL * sh[k]) / Math.max(1e-9, flatSh);
        if (want <= 0) continue;
        const F = FAMILY[k];
        const srcs = s.plan.auto ? this.cleanSrc(k) : MELT;
        for (const src of srcs.length ? srcs : MELT) {
          if (want <= 1e-6) break;
          const lf = F.needLF || src === 'eaf';
          let q = Math.min(want, pool[src]);
          if (lf) q = Math.min(q, tLF > 0 ? Math.max(0, mLF) / lfMin(src) : 0);
          if (F.needRH) q = Math.min(q, tRH > 0 ? Math.max(0, mRH) / rhMin(src) : 0);
          want -= send(k, src, q, lf, F.needRH);
        }
        down += want;
      }
      this.downgraded = FL > 0 ? down / FL : 0;
      let cq = flatSh > 0 ? (FL * sh.CQ) / Math.max(1e-9, flatSh) + down : 0;
      let rb = RB;
      // 전기로강은 LF 처리분과 미처리분으로 나눠 보낸다
      for (const src of ['eaf', 'bof'] as const) {
        for (const k of ['RB', 'CQ'] as const) {
          let want = k === 'RB' ? rb : cq;
          if (want <= 1e-6 || pool[src] <= 1e-6) continue;
          if (src === 'eaf') {
            const can = tLF > 0 ? Math.max(0, mLF) / lfMin('eaf') : 0;
            const q1 = send(k, 'eaf', Math.min(want, can), true, false);
            want -= q1;
          }
          want -= send(k, src, want, false, false);
          if (k === 'RB') rb = want;
          else cq = want;
        }
      }
    }
    // LF·RH 설비 지표
    const upd = (fs: Facility[], all: FacType, ton: number, used: number, avail: number) => {
      const a = 1 - Math.exp(-dt / 2);
      for (const f of this.list(all)) {
        const on = fs.includes(f);
        const load = on && avail > 0 ? clamp(used / avail, 0, 1) : 0;
        const rate = on ? ton / dt / fs.length : 0;
        f.util += (load - f.util) * a;
        f.rate += (rate - f.rate) * a;
        f.total += on ? ton / fs.length : 0;
        f.cond = clamp(f.cond - 0.12 * dt * load, 0, 100);
        f.limit = f.state !== 'run' ? f.state : !f.connected ? 'noroad' : !f.enabled ? 'off' : load > 0.97 ? 'full' : 'ok';
        if (all === 'lf') f.kpi = { lfTime: f.params.time, lfLoad: f.util * 100, lfOutS: wS > 0 ? outS / wS : (f.kpi.lfOutS ?? lfS(0.02, f.params.time)) };
        else f.kpi = { rhTime: f.params.time, rhLoad: f.util * 100, rhC: rhC(f.params.time) * 10000, rhH: rhH(4, f.params.time) };
      }
    };
    upd(lfs, 'lf', tonLF, mLF0 - mLF, mLF0);
    upd(rhs, 'rh', tonRH, mRH0 - mRH, mRH0);
  }
  flagAlloy = false;
  /** 정련능력 부족으로 일반강으로 격하된 비율 */
  downgraded = 0;
  private crudeTick = 0;

  /** 강종 제조 가능 여부 */
  feasible(k: Family): string {
    const lf = this.live('lf').length > 0;
    const rh = this.live('rh').length > 0;
    if (k === 'RB') return this.live('ccm_b').length ? '' : '빌릿 연주기 필요';
    if (!this.live('ccm_s').length) return '슬래브 연주기 필요';
    if (FAMILY[k].needLF && !lf) return 'LF 필요';
    if (FAMILY[k].needRH && !rh) return 'RH 필요';
    return '';
  }

  /** 제강로별로, 그 용강을 정련하면 나올 성분과 규격을 넘는 원소 */
  private meltFor(k: Family) {
    const mean = (t: 'lf' | 'rh') => {
      const fs = this.live(t).filter((f) => f.enabled);
      return fs.length ? fs.reduce((a, f) => a + f.params.time, 0) / fs.length : 0;
    };
    return MELT.flatMap((src) => {
      const a = this.s.attr[`raw_${src}`];
      const fs = this.live(src).filter((f) => f.enabled);
      if (!a || !fs.length) return [];
      const at = refine(a, k, src, FAMILY[k].needLF || src === 'eaf' ? mean('lf') : 0, FAMILY[k].needRH ? mean('rh') : 0);
      return [{ src, at, bad: orders.specFail(at, k), rate: fs.reduce((x, f) => x + f.rate, 0) }];
    });
  }
  /** 이 강종의 규격을 맞출 수 있는 제강로 */
  private cleanSrc(k: Family): readonly ('bof' | 'eaf')[] {
    return this.meltFor(k).flatMap((r) => (r.bad.length ? [] : [r.src]));
  }
  /** 지금 조업조건으로 이 강종을 만들면 나올 성분과 규격을 넘는 원소. 용강을 만든 적이 없으면 null */
  forecast(k: Family): { at: Attr; bad: string[] } | null {
    if (this.feasible(k)) return null;
    const rows = this.meltFor(k);
    if (!rows.length) return null;
    const best = rows.reduce((a, b) => (b.bad.length < a.bad.length ? b : a));
    if (k !== 'RB' && k !== 'CQ') return best;
    // 범용강에는 전로강과 전기로강이 섞여 들어간다
    const sum = rows.reduce((a, r) => a + r.rate, 0);
    if (rows.length < 2 || sum < 1) return best;
    const at: Attr = {};
    for (const r of rows) for (const e in r.at) at[e] = (at[e] ?? 0) + ((r.at[e] ?? 0) * r.rate) / sum;
    return { at, bad: orders.specFail(at, k) };
  }
  private ahead = new Map<string, { bad: string[]; q: number } | null>();
  /** 지금 조건으로 이 제품을 만들면 넘는 원소와 품질점수. 정련부터 마지막 압연까지 공정 모델을 차례로 태워 본다 */
  outlook(m: ProductMat): { bad: string[]; q: number } | null {
    if (!this.ahead.has(m)) this.ahead.set(m, this.runAhead(m));
    return this.ahead.get(m)!;
  }
  private runAhead(m: ProductMat) {
    const k = MAT[m].family!;
    const fc = this.forecast(k);
    if (!fc) return null;
    const got: Record<string, Attr> = { [`steel_${k}`]: fc.at };
    const c: Ctx = {
      attr: (x) => got[x] ?? this.attr(x),
      stock: (x) => this.stock(x),
      tech: (id) => this.tech(id),
      scrapGrade: this.scrapGrade,
      hmDrop: (f) => this.hmDrop(f),
      chargeT: (f) => this.chargeT(f),
      mix: () => ({ [k]: 1 }),
      price: (id) => this.price(id),
    };
    const form = m.split('_')[0];
    const route: FacType[] = { rebar: ['ccm_b', 'barmill'], hrc: ['ccm_s', 'hsm'], plate: ['ccm_s', 'plate'], crc: ['ccm_s', 'hsm', 'crm'], gi: ['ccm_s', 'hsm', 'crm', 'cgl'] }[form] as FacType[];
    for (const t of route) {
      const fs = this.live(t).filter((f) => f.enabled);
      if (!fs.length) return null;
      // 같은 설비가 여럿이면 품질은 섞인 평균으로 본다
      const rs = fs.map((f) => RECIPE[t]!(f, c).attr);
      for (const x in rs[0]) got[x] = { ...rs[0][x], q: rs.reduce((a, r) => a + (r[x]?.q ?? 0), 0) / rs.length };
    }
    return { bad: fc.bad, q: got[m]?.q ?? 0 };
  }
  /** 지금 조건으로는 요구를 못 맞춰 자동계획이 생산을 미루는 주문. 막는 항목(원소 또는 q)과 설명을 준다 */
  held(o: Order): { el: string; text: string } | null {
    if (o.status !== 'active' || o.concession || !this.s.plan.auto) return null;
    const v = this.outlook(o.mat);
    if (!v) return null;
    if (v.bad.length) return { el: v.bad[0], text: `지금 용강으로는 ${v.bad.join('·')} 규격을 맞출 수 없습니다` };
    if (v.q < o.minQ - 0.5) return { el: 'q', text: `지금 조건이면 품질 ${Math.round(v.q)}점으로 요구 ${o.minQ}점에 못 미칩니다` };
    return null;
  }

  /** 실제로 적용되는 강종별 생산 비중(합 1) */
  planShare(): Record<Family, number> {
    const s = this.s;
    const out = { RB: 0, CQ: 0, HS: 0, LP: 0, IF: 0 } as Record<Family, number>;
    if (!s.plan.auto) {
      let sum = 0;
      for (const k of FAMILIES) {
        out[k] = this.feasible(k) ? 0 : Math.max(0, s.plan.share[k]);
        sum += out[k];
      }
      if (sum > 0) {
        for (const k of FAMILIES) out[k] /= sum;
        return out;
      }
    }
    // 자동: 주문 잔량/잔여기간에 맞춰 고급강 비중을 정하고 나머지는 범용강
    const capB = this.live('ccm_b').reduce((a, f) => a + (this.rec.get(f.id)?.cap ?? 0), 0);
    const capS = this.live('ccm_s').reduce((a, f) => a + (this.rec.get(f.id)?.cap ?? 0), 0);
    const steel = Math.max(1500, this.live('bof', 'eaf').reduce((a, f) => a + f.rate, 0));
    if (capB + capS <= 0) {
      out.CQ = 1;
      return out;
    }
    const need: Record<Family, number> = { RB: 0, CQ: 0, HS: 0, LP: 0, IF: 0 };
    for (const o of s.orders) {
      if (o.status !== 'active' || this.held(o)) continue;
      const left = Math.max(0, o.qty - o.done) * YIELD_TO_STEEL(o.mat);
      need[o.family] += left / Math.max(3, o.due - s.t - 5);
    }
    for (const k of ['HS', 'LP', 'IF'] as const) {
      const wip = this.stock(`slab_${k}`) + this.stock(`steel_${k}`);
      if (this.feasible(k)) continue;
      // 규격을 맞출 수 있는 제강로의 용강보다 많이 계획하지 않는다
      const rows = this.meltFor(k);
      const clean = rows.reduce((a, r) => a + (r.bad.length ? 0 : r.rate), 0);
      const lim = clean > 0 ? Math.min(0.7, clean / steel) : 0.7;
      out[k] = clamp((need[k] * 1.15 - wip / 12) / steel, 0, lim);
    }
    let sp = out.HS + out.LP + out.IF;
    const maxFlat = capS / Math.max(1, Math.min(steel, capB + capS));
    const lim = Math.min(0.85, maxFlat);
    if (sp > lim) {
      for (const k of ['HS', 'LP', 'IF'] as const) out[k] *= lim / sp;
      sp = lim;
    }
    const rest = 1 - sp;
    // 범용강은 주조능력과 주문량에 비례해 나눈다
    const wB = capB > 0 ? capB * 0.6 + need.RB * 2 : 0;
    const wS = capS > 0 ? Math.max(0, capS * 0.6 - sp * steel * 0.5) + need.CQ * 2 : 0;
    const t = wB + wS || 1;
    out.RB = (rest * wB) / t;
    out.CQ = (rest * wS) / t;
    if (out.RB + out.CQ < rest - 1e-6) out.CQ += rest - out.RB - out.CQ;
    return out;
  }

  /** 부생가스·전력·산소·수소 수지 */
  private energy(dt: number) {
    const s = this.s;
    const E = this.e;
    const en = s.en;
    const d = (x: number) => x / dt; // 일 환산
    // CCUS
    let co2dir = d(E.co2);
    let cap = 0;
    for (const f of this.list('ccus')) {
      const on = f.state === 'run' && f.connected && f.enabled;
      const q = on ? DEF.ccus.cap * (f.params.load / 100) * condF(f.cond) * en.powerF * (1 - f.derate) : 0;
      const got = Math.min(q, Math.max(0, co2dir * 0.5 - cap));
      cap += got;
      f.kpi = { captured: got };
      this.track(f, got, dt);
      E.low += got * 2.5 * dt;
      E.kwh += got * 120 * dt;
      this.pay('carbon', (got * dt * 2.0) / 10000);
    }
    // 수소
    const h2need = d(E.h2) / 1000; // t/d
    let h2cap = 0;
    const el = this.list('electrolyser');
    for (const f of el) if (f.state === 'run' && f.connected && f.enabled) h2cap += DEF.electrolyser.cap * (f.params.load / 100) * condF(f.cond) * (1 - f.derate);
    const h2buyMax = 60;
    const h2own = Math.min(h2need, h2cap);
    const h2buy = Math.min(h2buyMax, Math.max(0, h2need - h2own));
    for (const f of el) {
      const on = f.state === 'run' && f.connected && f.enabled;
      const mine = on && h2cap > 0 ? (h2own * DEF.electrolyser.cap * (f.params.load / 100) * condF(f.cond) * (1 - f.derate)) / h2cap : 0;
      f.kpi = { h2out: mine, mw: (mine * 52000) / 24000 };
      this.track(f, mine, dt);
      E.kwh += mine * 52000 * dt;
    }
    this.pay('energy', (h2buy * dt * this.price('h2')) / 10000);
    en.h2 = this.nominalUse('h2') / 1000;
    en.h2Cap = h2cap + h2buyMax;
    // 산소
    let o2cap = 0;
    const asu = this.list('asu');
    const o2use = d(E.o2) / 1000; // kNm3/d
    for (const f of asu) if (f.state === 'run' && f.connected && f.enabled) o2cap += DEF.asu.cap * condF(f.cond) * (1 - f.derate);
    const lox = 150;
    const own = Math.min(o2use, o2cap);
    for (const f of asu) {
      const on = f.state === 'run' && f.connected && f.enabled && o2cap > 0;
      const mine = on ? own / asu.length : 0;
      f.kpi = { o2use: mine, mw: (mine * 1000 * 0.5) / 24000 };
      this.track(f, mine, dt);
      E.kwh += mine * 1000 * 0.5 * dt;
    }
    this.pay('energy', (Math.min(lox, Math.max(0, o2use - own)) * 1000 * dt * 0.015) / 10000);
    const o2nom = this.nominalUse('o2') / 1000;
    en.o2 = o2use;
    en.o2Cap = o2cap + lox;
    en.o2F = o2nom > en.o2Cap ? en.o2Cap / o2nom : 1;

    // 부생가스 배분: 저열량 수요 → BFG, 고열량 수요 → COG·LDG, 부족분은 BFG 혼합과 NG
    const low = d(E.low);
    const high = d(E.high);
    let bfg = d(E.bfg);
    let rich = d(E.cog) + d(E.ldg);
    en.bfg = bfg;
    en.cog = d(E.cog);
    en.ldg = d(E.ldg);
    en.low = low;
    en.high = high;
    let lowDef = Math.max(0, low - bfg);
    bfg = Math.max(0, bfg - low);
    let highDef = Math.max(0, high - rich);
    rich = Math.max(0, rich - high);
    const mixB = Math.min(bfg, 0.4 * high, highDef);
    bfg -= mixB;
    highDef -= mixB;
    const r2 = Math.min(rich, lowDef);
    rich -= r2;
    lowDef -= r2;
    let ngBuy = lowDef + highDef; // GJ/d, 배출은 별도 계상
    let surplus = bfg + rich;
    // 발전
    let gen = d(E.gen) / 24000; // MW
    en.toPower = 0;
    const pps = this.list('power').sort((a, b) => Number(has(b, 'gtcc')) - Number(has(a, 'gtcc')));
    for (const f of pps) {
      const on = f.state === 'run' && f.connected && f.enabled;
      const eff = has(f, 'gtcc') ? COEF.gtcc : COEF.steam;
      const mwMax = on ? DEF.power.cap * condF(f.cond) * (1 - f.derate) : 0;
      const fuelMax = (mwMax * 86.4) / eff;
      const use = Math.min(surplus, fuelMax);
      surplus -= use;
      const ng = Math.min(fuelMax - use, (fuelMax * (f.params.ng ?? 0)) / 100);
      ngBuy += ng;
      const mw = ((use + ng) * eff) / 86.4;
      gen += mw;
      en.toPower += use;
      f.kpi = { mw };
      this.track(f, mw, dt);
    }
    en.flare = surplus;
    // 전력
    const base = this.s.facs.reduce((a, f) => a + (f.state !== 'building' && DEF[f.type].cat !== 'scenery' ? 0.15 : 0), 0);
    const demand = d(E.kwh) / 24000 + base;
    const subs = this.live('substation').filter((f) => f.state === 'run');
    const gridCap = subs.length * DEF.substation.cap + 3;
    const nominal = this.nominalUse('kwh') / 24000 + base + this.utilMW();
    const grid = Math.max(0, demand - gen);
    en.demand = demand;
    en.gen = gen;
    en.grid = Math.min(grid, gridCap);
    en.gridCap = gridCap;
    const avail = gridCap + gen;
    const target = nominal > avail ? clamp(avail / nominal, 0.02, 1) : 1;
    en.powerF += (target - en.powerF) * 0.5;
    if (target === 1 && en.powerF > 0.99) en.powerF = 1;
    for (const f of this.list('substation')) {
      const mw = subs.includes(f) ? en.grid / Math.max(1, subs.length) : 0;
      f.kpi = { mw };
      this.track(f, mw, dt);
    }
    const mwh = en.grid * 24 * dt;
    this.pay('energy', (mwh * this.price('power')) / 10000);
    if (gen > demand) this.s.led.cost.energy -= ((gen - demand) * 24 * dt * this.price('power') * 0.8) / 10000;
    if (gen > demand) s.cash += ((gen - demand) * 24 * dt * this.price('power') * 0.8) / 10000;
    // 천연가스
    en.ng = ngBuy + d(E.ng);
    this.pay('energy', (en.ng * dt * this.price('gas')) / 10000);
    s.led.kwh += demand * 24 * dt;
    s.led.gen += gen * 24 * dt;
    // CO2
    co2dir += ngBuy * NG_CO2;
    const yrs = s.startYear - 2026 + s.t / 365;
    const gf = GRID_FACTOR_2026 * Math.pow(0.975, Math.max(0, yrs));
    const s2 = en.grid * 24 * gf;
    en.captured = cap;
    en.co2 = Math.max(0, co2dir - cap) + s2;
    en.co2s2 = s2;
    s.led.co2 += en.co2 * dt;
    s.led.co2s2 += s2 * dt;
    s.totals.co2 += en.co2 * dt;
    if (s.carbon.on) {
      // 직접배출만 배출권 대상으로 보고, 조강 1t당 무상할당을 차감한다
      const net = Math.max(0, co2dir - cap) * dt - this.freeAlloc() * this.crudeTick;
      const v = (net * s.carbon.price) / 10000;
      this.pay('carbon', v > 0 ? v : v * 0.7); // 남는 배출권은 할인된 값에 판다
    }
  }
  /** 최근 6개월 조강 1t당 CO₂. 사 온 전력의 간접배출을 포함한다 */
  intensity() {
    const l = this.recent(6);
    return l.crude > 1000 ? l.co2 / l.crude : 9;
  }
  /** 지금 조강 1t당 받는 무상할당(tCO₂). 시나리오에 따라 해마다 줄어든다 */
  freeAlloc() {
    const c = this.s.carbon;
    return c.freePerT * Math.pow(1 - (c.cut ?? 0), this.s.t / 365);
  }
  private track(f: Facility, v: number, dt: number) {
    const a = 1 - Math.exp(-dt / 2);
    const cap = DEF[f.type].cap;
    f.rate += (v - f.rate) * a;
    f.util += (clamp(v / Math.max(1, cap), 0, 1.2) - f.util) * a;
    f.total += v * dt;
    f.cond = clamp(f.cond - 0.06 * dt * clamp(v / Math.max(1, cap), 0, 1), 0, 100);
    if (f.state !== 'run') f.limit = f.state;
    else f.limit = !f.connected ? 'noroad' : !f.enabled ? 'off' : 'ok';
  }
  /** 모든 설비가 현재 조건에서 정상가동할 때의 사용량(부하 차단 판단용) */
  private nominalUse(k: 'kwh' | 'o2' | 'h2') {
    let v = 0;
    for (const f of this.s.facs) {
      const r = this.rec.get(f.id);
      if (!r || f.state !== 'run' || !f.enabled || !f.connected) continue;
      const load = f.limit.startsWith('in:') || f.limit.startsWith('out:') ? clamp(f.rate / Math.max(1, r.cap), 0, 1) : 1;
      v += r[k] * r.cap * load;
    }
    return v;
  }
  private utilMW() {
    let mw = 0;
    for (const f of this.list('asu', 'electrolyser')) mw += f.kpi.mw ?? 0;
    for (const f of this.list('ccus')) mw += ((f.kpi.captured ?? 0) * 120) / 24000;
    for (const f of this.list('lf')) mw += (f.rate * (18 + 0.65 * f.params.time)) / 24000;
    return mw;
  }

  // ─────────────── 원료 구매 ───────────────
  /** 예상 소비량 t/d */
  expected(m: string): number {
    let nom = 0;
    for (const f of this.s.facs) {
      const r = this.rec.get(f.id);
      if (!r || !r.in[m] || !f.enabled || !f.connected) continue;
      if (f.state === 'building' && f.left > 14) continue;
      nom += r.in[m] * r.cap;
    }
    if (m === 'alloy') {
      const sh = this.planShare();
      const mixA = FAMILIES.reduce((a, k) => a + sh[k] * FAMILY[k].alloy, 0) / 1000;
      nom = this.s.facs.reduce((a, f) => a + ((f.type === 'bof' || f.type === 'eaf') && f.connected && (f.state !== 'building' || f.left < 14) ? DEF[f.type].cap * mixA : 0), 0);
    }
    // 미분탄은 재고가 없으면 조업에서 빠지므로 설정값으로 계산하고, 취입설비 공사가 끝나기 전에 미리 발주한다
    if (m === 'pci') {
      const ready = (f: Facility) => f.upgrades.includes('pci') || (f.upgrading?.id === 'pci' && f.upgrading.left < this.leadDays('pci') + 3);
      nom = this.s.facs.reduce((a, f) => a + ((f.type === 'bf1' || f.type === 'bf2') && f.connected && f.enabled && ready(f) ? (f.params.pci / 1000) * (this.rec.get(f.id)?.cap ?? 0) : 0), 0);
    }
    return Math.max(this.s.flows[`c:${m}`] ?? 0, nom * 0.55);
  }
  /** 해송이 가능한가(부두) */
  get byShip() {
    return this.live('port').some((f) => f.state === 'run');
  }
  landed(m: string) {
    const base = this.price(m);
    return BULK_SET.has(m) && !this.byShip ? base + 3 : base;
  }
  leadDays(m: string) {
    if (BULK_SET.has(m)) return this.byShip ? 12 : 4;
    return m === 'scrap' ? 2 : 3;
  }
  order(m: RawMat, qty: number) {
    const q = Math.min(qty, Math.max(0, this.freeFor(m)));
    if (q < 1) return 0;
    this.s.ships.push({ mat: m, qty: q, eta: this.s.t + this.leadDays(m), price: this.landed(m) });
    return q;
  }
  inTransit(m: string) {
    return this.s.ships.reduce((a, b) => a + (b.mat === m ? b.qty : 0), 0);
  }
  private freeFor(m: string) {
    const key = this.storeKey(m);
    const tr = this.s.ships.reduce((a, b) => a + (this.storeKey(b.mat) === key ? b.qty : 0), 0);
    return this.capOf(key) - this.used(key) - tr;
  }
  private purchase() {
    const s = this.s;
    for (const m of RAWS) {
      const b = s.buy[m];
      if (!b?.auto) continue;
      const use = this.expected(m);
      if (use <= 0) continue;
      // 도착까지 쓸 양은 항상 확보한다. 목표일수가 운송기간보다 짧으면 여유 4일을 더한다.
      const target = use * Math.max(b.days, this.leadDays(m) + 4);
      const pos = this.stock(m) + this.inTransit(m);
      if (pos > target) continue;
      const lot = m === 'alloy' || m === 'zinc' ? 60 : m === 'scrap' || m === 'flux' ? 1500 : this.byShip ? 15000 : 2500;
      const q = Math.max(target - pos + use * 3, Math.min(lot, use * 6));
      const cost = (q * this.landed(m)) / 10000;
      if (!s.flags.freeMoney && this.buyingPower - this.committed() < cost * 0.5) continue;
      this.order(m, q);
    }
  }
  /** 도착하면 지급할 구매대금 */
  committed() {
    return this.s.ships.reduce((a, b) => a + (b.qty * b.price) / 10000, 0);
  }
  private receive(dt: number) {
    const s = this.s;
    if (!s.ships.length) return;
    const ports = this.live('port').filter((f) => f.state === 'run' && f.enabled);
    let sea = ports.reduce((a, f) => a + DEF.port.cap * condF(f.cond) * (1 - f.derate), 0) * dt;
    let rail = 6000 * dt;
    const sea0 = sea;
    for (const sh of s.ships) {
      if (sh.eta > s.t) continue;
      const key = this.storeKey(sh.mat);
      let q = Math.min(sh.qty, this.space(key));
      if (BULK_SET.has(sh.mat)) {
        if (sea > 0) {
          q = Math.min(q, sea);
          sea -= q;
        } else {
          q = Math.min(q, rail);
          rail -= q;
        }
      }
      if (q <= 0) continue;
      sh.qty -= q;
      const cost = (q * sh.price) / 10000;
      this.add(sh.mat, q, sh.price);
      s.cash -= cost;
      s.led.purchase += cost;
    }
    const used = (sea0 - sea) / dt;
    for (const f of this.list('port')) this.track(f, ports.length ? used / ports.length : 0, dt);
    s.ships = s.ships.filter((k) => k.qty > 0.5);
  }

  // ─────────────── 판매 ───────────────
  shipCap() {
    const n = this.live('warehouse').filter((f) => f.state === 'run').length;
    return 2500 + 12000 * n;
  }
  /** 주문 출하: 납기 순 */
  private shipOrders(dt: number) {
    this.shipLeft = this.shipCap() * dt;
    orders.ship(this, dt);
  }
  /** 출하능력 한도 안에서 제품을 내보낸다. as는 어떤 제품으로 팔았는지(격하 판매면 일반강) */
  haul(m: string, q: number, as = m) {
    const g = this.take(m, Math.min(q, this.shipLeft));
    this.shipLeft -= g;
    this.s.led.sold += g;
    this.s.totals.sold += g;
    this.s.totals.mats[as] = (this.s.totals.mats[as] ?? 0) + g;
    this.sales[m] = (this.sales[m] ?? 0) + g;
    this.soldToday[as] = (this.soldToday[as] ?? 0) + g;
    return g;
  }
  /** 규격을 벗어난 고급강은 같은 모양의 일반강으로 격하해 판다 */
  sellAs(m: string) {
    const k = MAT[m].family;
    if (!k || k === 'RB' || k === 'CQ') return m;
    return orders.specFail(this.attr(m as Mat), k).length ? `${m.split('_')[0]}_CQ` : m;
  }
  /** 스팟 판매 단가 계수: 품질과 규격 이탈 */
  spotFactor(m: string) {
    const k = MAT[m].family;
    if (!k) return 1;
    const a = this.attr(m as Mat);
    const q = a.q ?? 85;
    const qf = q >= 85 ? 1 + (q - 85) * 0.0015 : q >= 70 ? 1 - (85 - q) * 0.004 : 0.94 - (70 - q) * 0.006;
    const plain = this.sellAs(m) !== m ? 'CQ' : k;
    return Math.max(0.6, qf) * (orders.specFail(a, plain).length ? 0.88 : 1);
  }
  /** 제품창고가 75%를 넘으면 값을 깎아서라도 재고를 밀어낸다. 1이면 평소, 가득 차면 4 */
  pushSale() {
    const cap = this.capOf('product');
    return cap > 0 ? 1 + Math.max(0, this.used('product') / cap - 0.75) * 12 : 1;
  }
  private spot(dt: number) {
    const s = this.s;
    const push = this.pushSale();
    for (const m of [...PROD, ...SEMI_SALE]) {
      if (!s.autoSell[m]) continue;
      const have = this.stock(m as Mat);
      if (have < 1) continue;
      const down = this.downstream(m);
      const hold = down ? Math.max(down * 1.2, 300) : 0;
      const as = this.sellAs(m);
      const wantRate = DEPTH[as] * 1.6 * (MAT[m].group === 'product' ? push : 1);
      const q = Math.min(have - hold, wantRate * dt);
      if (q <= 0) continue;
      const g = this.haul(m, q, as);
      if (g <= 0) continue;
      this.sell(as, g, Math.min(this.price(as), this.price(m)) * this.spotFactor(m));
    }
  }
  /** 다음 공정이 필요로 하는 양 t/d */
  private downstream(m: string) {
    const use = (types: FacType[]) =>
      this.live(...types).reduce((a, f) => a + (f.enabled && f.state === 'run' ? (this.rec.get(f.id)?.cap ?? 0) : 0), 0);
    if (m === 'hrc_CQ' || m === 'hrc_IF') return use(['crm']);
    if (m === 'crc_CQ' || m === 'crc_IF') return use(['cgl']);
    if (m === 'billet') return use(['barmill']);
    if (m.startsWith('slab_')) return use(['hsm', 'plate']);
    if (m === 'pigiron') return this.live('eaf').some((f) => f.params.hm > 0) ? 3000 : 0;
    if (m === 'dri') return this.live('eaf').some((f) => f.params.dri > 0) ? 4000 : 0;
    return 0;
  }

  // ─────────────── 시간 진행 ───────────────
  step(dt = DT) {
    const s = this.s;
    if (s.won === -1) return;
    const day0 = Math.floor(s.t + 1e-6);
    const d0 = dateOf(s);
    this.e = blankTick();
    this.cons = {};
    this.prod = {};
    this.sales = {};
    this.crudeTick = 0;
    this.ahead.clear();

    this.timers(dt);
    if (this.dirty) this.sync();
    this.receive(dt);
    // 하류부터 돌려야 한 틱 안에서 빈자리가 상류로 전달된다
    this.run(['cgl'], dt);
    this.run(['crm'], dt);
    this.run(['barmill'], dt);
    this.run(['hsm', 'plate'], dt);
    this.run(CASTERS, dt);
    this.dispatch(dt);
    this.run(['bof', 'eaf'], dt);
    this.run(['bf1', 'bf2', 'dri'], dt);
    this.run(['sinter', 'coke'], dt);
    this.hearth(dt);
    this.energy(dt);
    // 계약 물량을 먼저 내보내고 남는 제품만 스팟으로 판다
    this.shipOrders(dt);
    this.spot(dt);
    this.fixedCosts(dt);
    for (const m of MATS) {
      this.flow(`c:${m.id}`, (this.cons[m.id] ?? 0) / dt, dt);
      this.flow(`p:${m.id}`, (this.prod[m.id] ?? 0) / dt, dt);
      this.flow(`s:${m.id}`, (this.sales[m.id] ?? 0) / dt, dt);
    }
    this.flow('crude', this.crudeTick / dt, dt);
    // 원단위의 분자와 분모를 같은 기간으로 평균한다
    this.flow('e:co2', s.en.co2, dt);
    this.flow('e:kwh', s.en.demand * 24000, dt);
    this.flow('e:o2', s.en.o2 * 1000, dt);

    s.t = Math.round((s.t + dt) * 1000) / 1000;
    if (Math.floor(s.t + 1e-6) !== day0) {
      this.daily();
      const d1 = dateOf(s);
      if (d1.m !== d0.m || d1.y !== d0.y) this.monthly();
    }
  }

  private timers(dt: number) {
    const s = this.s;
    // 정비팀 배정: 고장 설비 순서대로, 팀이 모자라면 외주(느림)
    let teams = s.staff.mech;
    const hubs = this.live('maint');
    for (const f of s.facs) {
      if (f.state === 'broken') {
        f.repairTeam = teams > 0;
        if (teams > 0) teams--;
      } else f.repairTeam = false;
    }
    for (const f of s.facs) {
      if (f.upgrading) {
        f.upgrading.left -= dt;
        if (f.upgrading.left <= 0) {
          const u = DEF[f.type].upgrades.find((k) => k.id === f.upgrading!.id);
          f.upgrades.push(f.upgrading.id);
          f.upgrading = null;
          this.dirty = true;
          this.news('tech', `${this.nameOf(f)}: ${u?.name ?? '업그레이드'} 설치 완료`, f.id);
          this.fx.push({ kind: 'upgrade', fac: f.id });
        }
      }
      if (f.derateLeft > 0) {
        f.derateLeft -= dt;
        if (f.derateLeft <= 0) f.derate = 0;
      }
      if (f.state === 'run') {
        f.sinceMaint += dt;
        continue;
      }
      if (f.state === 'broken') {
        let sp = 0.3; // 외주 수리
        if (f.repairTeam) {
          let near = 40;
          for (const h of hubs) {
            const d = this.w.dist(h, f);
            if (d >= 0) near = Math.min(near, d);
          }
          sp = 1.15 - near * 0.008;
        }
        f.left -= dt * sp;
      } else f.left -= dt;
      if (f.left <= 0) {
        const was = f.state;
        f.left = 0;
        f.state = 'run';
        this.dirty = true;
        if (was === 'building') {
          f.day0 = s.t;
          this.news('good', `${this.nameOf(f)} 준공`, f.id);
          this.fx.push({ kind: 'built', fac: f.id });
        } else if (was === 'maint') {
          f.cond = Math.min(100, f.cond + 45);
        } else if (was === 'broken') {
          f.cond = Math.min(100, Math.max(f.cond, 55) + 8);
          this.news('info', `${this.nameOf(f)} 복구 완료`, f.id);
          this.fx.push({ kind: 'fixed', fac: f.id });
        } else if (was === 'reline') {
          f.lining = 100;
          f.cond = 100;
          f.heat = 45;
          this.news('good', `${this.nameOf(f)} 개수 완료, 화입했습니다`, f.id);
          this.fx.push({ kind: 'built', fac: f.id });
        }
      }
    }
  }

  /** 고로 노열: 오래 멈추면 노저가 식어 굳는다 */
  private hearth(dt: number) {
    for (const f of this.list('bf1', 'bf2')) {
      if (f.state === 'building' || f.state === 'reline') continue;
      const u = f.rate / DEF[f.type].cap;
      if (u > 0.45) f.heat = Math.min(100, f.heat + 5 * dt);
      else if (u < 0.2) f.heat = Math.max(0, f.heat - 8 * dt);
      if (f.heat <= 8 && f.state === 'run') {
        f.state = 'broken';
        f.left = 14;
        f.heat = 40;
        this.pay('maint', 80);
        this.news('bad', `${this.nameOf(f)} 노저 냉각! 굳은 용선을 녹이는 복구작업에 80억원과 2주 이상이 든다`, f.id);
        this.fx.push({ kind: 'broken', fac: f.id });
      }
    }
  }

  private fixedCosts(dt: number) {
    const s = this.s;
    let fix = 0;
    let crew = 0;
    let capex = 0;
    for (const f of s.facs) {
      capex += f.capex;
      if (f.state === 'building') continue;
      fix += DEF[f.type].fixed * 0.35;
      crew += DEF[f.type].staff;
    }
    this.pay('labor', crew * WAGE * dt);
    this.pay('other', fix * dt);
    const st = s.staff;
    this.pay('labor', (st.mech * 0.03 + st.safety * 0.01 + st.env * 0.01) * dt);
    this.pay('rnd', (st.res * 0.008 + (s.techNow ? RND_FUND[s.techFund].cost : 0) * (st.res / 10)) * dt);
    s.led.dep += (capex / (20 * 365)) * dt;
    const int = (s.loan * s.rate * dt) / 365;
    s.led.interest += int;
    s.cash -= int;
  }

  private daily() {
    const s = this.s;
    market.daily(this);
    orders.daily(this);
    this.purchase();
    this.maintDaily();
    this.research();
    updateRatings(this);
    // 자금
    if (s.flags.autoLoan && s.cash < 0 && s.loan < s.credit) {
      const q = Math.min(s.credit - s.loan, Math.ceil((-s.cash + 50) / 100) * 100);
      this.borrow(q);
      this.news('warn', `운영자금 부족으로 ${q.toLocaleString()}억원을 자동 차입했습니다`);
    }
    if (s.cash < 0 && !s.flags.freeMoney) {
      s.negDays++;
      if (s.negDays === 1) this.news('bad', '현금이 바닥났습니다. 60일 안에 흑자로 돌리지 못하면 법정관리에 들어갑니다');
      if (s.negDays >= 60) {
        s.won = -1;
        this.news('bad', '자금난으로 회사가 법정관리에 들어갔습니다');
      }
    } else s.negDays = 0;
    if (s.flags.freeMoney && s.cash < 50000) s.cash = 100000;
    // 돌발상황
    if (s.incCool > 0) s.incCool--;
    else if (!s.incident && s.flags.incidents && this.pickIncident) {
      const c = this.pickIncident(this);
      if (c) {
        s.incident = { id: c.id, fac: c.fac, day: s.t };
        s.incCool = 14 + Math.floor(rand(s) * 14);
        this.fx.push({ kind: 'incident', fac: c.fac ?? undefined });
      }
    }
    this.checkGoals?.(this);
    if (Math.floor(s.t) % 3 === 0)
      for (const f of s.facs) {
        if (!isProcess(f.type)) continue;
        f.utilHist.push(Math.round(f.util * 100) / 100);
        if (f.utilHist.length > 60) f.utilHist.shift();
      }
  }

  private maintDaily() {
    const s = this.s;
    const pdm = this.tech('t_pdm') ? COEF.pdm : 1;
    const calm = 1.25 - s.morale / 260;
    for (const f of s.facs) {
      if (!isProcess(f.type) || f.state !== 'run' || STORAGE.has(f.type)) continue;
      if (f.maintEvery > 0 && f.sinceMaint >= f.maintEvery) {
        this.startMaint(f.id);
        continue;
      }
      if (f.util < 0.02) continue;
      const stress = this.rec.get(f.id)?.stress ?? 1;
      const p = 0.0021 * Math.exp((80 - f.cond) / 14) * stress * pdm * calm;
      if (rand(s) < p) this.breakdown(f);
      if ((f.type === 'bf1' || f.type === 'bf2') && f.lining < 12 && rand(s) < 0.01) this.news('warn', `${this.nameOf(f)} 노체수명이 얼마 남지 않았습니다. 개수를 준비하세요`, f.id);
    }
  }
  breakdown(f: Facility, days?: number, text?: string) {
    const s = this.s;
    f.state = 'broken';
    f.left = days ?? 1 + rand(s) * 3 + (100 - f.cond) * 0.03;
    f.limit = 'broken';
    this.pay('maint', f.capex * (0.0015 + rand(s) * 0.003));
    this.news('bad', text ?? `${this.nameOf(f)} 고장으로 가동 중단`, f.id);
    this.fx.push({ kind: 'broken', fac: f.id });
  }

  private research() {
    const s = this.s;
    if (!s.techNow) return;
    const t = TECH[s.techNow];
    // 과제가 없을 때 쌓인 현장 노하우를 새 과제에 보탠다
    const bank = s.flags.bankPts ?? 0;
    if (bank > 0) s.flags.bankPts = 0;
    s.techPts[t.id] = (s.techPts[t.id] ?? 0) + bank + s.staff.res * RND_FUND[s.techFund].speed;
    if (s.techPts[t.id] >= t.pts) this.finishTech(t.id);
  }
  finishTech(id: string) {
    const s = this.s;
    if (!s.tech.includes(id)) s.tech.push(id);
    delete s.techPts[id];
    if (s.techNow === id) s.techNow = null;
    this.news('tech', `연구 완료: ${TECH[id].name}`);
    this.fx.push({ kind: 'tech', text: TECH[id].name });
    this.dirty = true;
  }
  canResearch(id: string) {
    return !this.tech(id) && TECH[id].need.every((n) => this.tech(n));
  }

  private monthly() {
    const s = this.s;
    const l = s.led;
    // 재고 저장설비는 고장 대신 서서히 노후하므로 월 단위로만 관리한다
    s.months.push({
      m: s.months.length,
      cash: s.cash,
      loan: s.loan,
      rev: sumRev(l),
      ebitda: ebitda(l),
      op: opIncome(l),
      net: netIncome(l),
      crude: l.crude,
      sold: l.sold,
      co2: l.co2,
      rating: s.rating.total,
      led: l,
    });
    if (s.months.length > 240) s.months.shift();
    s.totals.rev += sumRev(l);
    s.totals.op += opIncome(l);
    addLedger(s.ytd, l);
    s.led = blankLedger();
    if (dateOf(s).m === 1) s.ytd = blankLedger();
    this.fx.push({ kind: 'month' });
  }

  nameOf(f: Facility) {
    const same = this.s.facs.filter((k) => k.type === f.type);
    const short = DEF[f.type].name.replace(/\s*\(.*\)/, '');
    if (same.length < 2) return short;
    return `제${same.findIndex((k) => k.id === f.id) + 1}${short}`;
  }

  /** 최근 n개월(당월 제외) 합산 장부 */
  recent(n: number) {
    const l = blankLedger();
    for (const m of this.s.months.slice(-n)) addLedger(l, m.led);
    return l;
  }
  treatCapOf(f: Facility, src: 'bof' | 'eaf') {
    return treatCap(src === 'bof' ? 300 : 130, f.params.time);
  }
}

export function addLedger(a: ReturnType<typeof blankLedger>, b: ReturnType<typeof blankLedger>) {
  for (const k in b.rev) a.rev[k as RevKey] += b.rev[k as RevKey];
  for (const k in b.cost) a.cost[k as CostKey] += b.cost[k as CostKey];
  a.dep += b.dep;
  a.interest += b.interest;
  a.capex += b.capex;
  a.purchase += b.purchase;
  a.crude += b.crude;
  a.sold += b.sold;
  a.co2 += b.co2;
  a.co2s2 += b.co2s2;
  a.kwh += b.kwh;
  a.gen += b.gen;
}

function blankTick(): TickE {
  return { low: 0, high: 0, ng: 0, bfg: 0, cog: 0, ldg: 0, kwh: 0, gen: 0, o2: 0, h2: 0, co2: 0 };
}

const RAW_SET = new Set<string>(RAWS);
const BULK: Mat[] = ['ore', 'pellet', 'drpellet', 'coal', 'pci'];
export const BULK_SET = new Set<string>(BULK);
export const PROD = MATS.filter((m) => m.group === 'product').map((m) => m.id as ProductMat);
/** 재고시설: 정기수리·돌발고장 대상에서 제외 */
export const STORAGE = new Set<FacType>(['yard', 'scrapyard', 'warehouse', 'substation']);
const MELT = ['bof', 'eaf'] as const;
const CROP = new Set<FacType>(['ccm_b', 'ccm_s', 'barmill', 'hsm', 'plate', 'crm']);

const SOURCE: Record<string, FacType[]> = {
  ore: ['yard'],
  pellet: ['yard'],
  drpellet: ['yard'],
  coal: ['yard'],
  pci: ['yard'],
  flux: ['yard'],
  scrap: ['scrapyard'],
  sinter: ['sinter'],
  coke: ['coke'],
  hotmetal: ['bf1', 'bf2'],
  pigiron: ['bf1', 'bf2'],
  dri: ['dri'],
  billet: ['ccm_b'],
  steel_RB: ['bof', 'eaf'],
  steel_CQ: ['bof', 'eaf'],
  steel_HS: ['bof', 'eaf'],
  steel_LP: ['bof', 'eaf'],
  steel_IF: ['bof', 'eaf'],
};

/** 재고가 없을 때 계산에 쓰는 대표 성분 */
export const DEFAULT_ATTR: Record<string, Attr> = {
  sinter: { q: 85 },
  coke: { q: 65 },
  hotmetal: { Si: 0.45, S: 0.034, P: 0.105, T: 1500 },
  dri: { met: 94, C: 2, q: 94 },
  raw_bof: { P: 0.016, S: 0.02, Cu: 0.04, N: 32, C: 0.04, H: 4, T: 1655, q: 97 },
  raw_eaf: { P: 0.018, S: 0.038, Cu: 0.3, N: 82, C: 0.07, H: 4, T: 1640, q: 97 },
};

export const RND_FUND = [
  { name: '최소', cost: 0, speed: 0.4 },
  { name: '보통', cost: 0.06, speed: 1 },
  { name: '적극', cost: 0.16, speed: 1.6 },
  { name: '총력', cost: 0.34, speed: 2.2 },
];

/** 제품 1t을 만드는 데 필요한 용강 t (대표 실수율 누적) */
/** 2차정련을 거친 뒤의 성분. tLF·tRH는 처리시간(분), 0이면 거치지 않는다 */
export function refine(raw: Attr, k: Family, src: 'bof' | 'eaf', tLF: number, tRH: number): Attr {
  const at = { ...raw };
  if (tLF > 0) {
    at.S = lfS(at.S ?? 0.03, tLF);
    at.N = (at.N ?? 40) + 3;
    at.q = Math.min(100, (at.q ?? 95) + 2);
  } else if (src === 'eaf') at.q = (at.q ?? 95) - 15; // LF 없이 바로 주조한 전기로강
  if (tRH > 0) {
    at.C = rhC(tRH);
    at.H = rhH(at.H ?? 4, tRH);
    at.N = rhN(at.N ?? 40, tRH);
    at.q = Math.min(100, (at.q ?? 95) + 1);
  } else at.C = k === 'RB' ? 0.22 : 0.12;
  return at;
}

export function YIELD_TO_STEEL(m: string) {
  if (m === 'rebar') return 1.065;
  if (m.startsWith('hrc')) return 1.055;
  if (m.startsWith('plate')) return 1.12;
  if (m.startsWith('crc')) return 1.115;
  if (m.startsWith('gi')) return 1.105;
  return 1.03;
}

export const isFlat = (k: string): k is FlatFamily => FLAT_SET.has(k);
