// 수주: 제안 생성, 규격 판정, 출하, 지체상금
import { FAMILY, MAT } from './materials';
import { chance, pick, range, weighted } from './rng';
import { YIELD_TO_STEEL } from './sim';
import type { Sim } from './sim';
import type { Attr, Family, Order, ProductMat } from './types';

/** 고객명은 모두 가상이다 */
const BUYERS: Record<string, { who: string[]; use: string }[]> = {
  rebar: [
    { who: ['무쇠건설', '기린타워건설'], use: '초고층 골조용 철근' },
    { who: ['두더지지하철공사'], use: '지하구조물용 철근' },
    { who: ['튼튼주택'], use: '아파트 벽체용 철근' },
  ],
  hrc_CQ: [
    { who: ['모아철강유통', '뚝딱강구조'], use: '일반구조용 열연' },
    { who: ['동글강관'], use: '구조용 강관 소재' },
  ],
  hrc_HS: [
    { who: ['코끼리중장비'], use: '굴착기 붐·암용 고강도 열연' },
    { who: ['달구지모터스'], use: '상용차 프레임용 고강도 열연' },
  ],
  hrc_LP: [{ who: ['사막송유관공사', '북극파이프라인'], use: '송유관용 API X70급 열연' }],
  hrc_IF: [{ who: ['매끈냉연'], use: '냉연 재압연용 극저탄소 열연' }],
  plate_CQ: [{ who: ['우람크레인', '뚝딱강구조'], use: '일반 구조용 후판' }],
  plate_HS: [
    { who: ['고래조선', '파도중공업'], use: '대형 컨테이너선 선체용 후판' },
    { who: ['바람개비풍력'], use: '해상풍력 하부구조용 후판' },
  ],
  plate_LP: [{ who: ['북극파이프라인', '도시가스배관단'], use: '가스관용 API X70급 후판' }],
  crc_CQ: [{ who: ['눈꽃가전', '반듯사무가구'], use: '가전·가구용 냉연' }],
  crc_IF: [{ who: ['번개모터스', '달구지모터스'], use: '차체 내판용 냉연' }],
  gi_CQ: [{ who: ['비막이건재', '눈꽃가전'], use: '지붕재·덕트용 도금강판' }],
  gi_IF: [{ who: ['번개모터스', '은하자동차'], use: '차체 외판용 도금강판' }],
};

const MINQ: Record<Family, [number, number]> = { RB: [62, 76], CQ: [66, 80], HS: [74, 84], LP: [76, 86], IF: [78, 88] };
const PREM: Record<Family, [number, number]> = { RB: [0.03, 0.09], CQ: [0.03, 0.1], HS: [0.06, 0.14], LP: [0.1, 0.22], IF: [0.07, 0.18] };

const ROUTE: Record<string, 'barmill' | 'hsm' | 'plate' | 'crm' | 'cgl'> = {
  rebar: 'barmill',
  hrc: 'hsm',
  plate: 'plate',
  crc: 'crm',
  gi: 'cgl',
};
export const routeOf = (m: string) => ROUTE[m.split('_')[0]];

/** 지금 이 제품을 만들 수 없는 이유(만들 수 있으면 빈 문자열) */
export function producible(sim: Sim, m: ProductMat): string {
  const k = MAT[m].family!;
  const r = routeOf(m);
  if (!sim.live(r).length) return `${{ barmill: '철근압연공장', hsm: '열연공장', plate: '후판공장', crm: '냉연공장', cgl: '도금공장' }[r]} 필요`;
  return sim.feasible(k);
}

export function specFail(a: Attr, k: Family): string[] {
  const sp = FAMILY[k].spec;
  const out: string[] = [];
  const over = (v: number | undefined, lim: number | undefined) => v !== undefined && lim !== undefined && v > lim * 1.0001;
  if (over(a.P, sp.P)) out.push('P');
  if (over(a.S, sp.S)) out.push('S');
  if (over(a.Cu, sp.Cu)) out.push('Cu');
  if (over(a.N, sp.N)) out.push('N');
  if (over(a.C, sp.C)) out.push('C');
  if (over(a.H, sp.H)) out.push('H');
  return out;
}

/** 견적 판정: 규격 여유, 라인능력, 남은 납기로 본 가능성 */
export function judge(sim: Sim, o: Order): { tone: 'g' | 'y' | 'b'; text: string } {
  const why = producible(sim, o.mat);
  if (why) return { tone: 'b', text: `지금은 만들 수 없음: ${why}` };
  const v = sim.outlook(o.mat);
  if (v?.bad.length) return { tone: 'b', text: `지금 조업조건으로는 규격 초과: ${v.bad.join('·')}` };
  if (v && v.q < o.minQ) return { tone: 'b', text: `지금 조건이면 품질 ${Math.round(v.q)}점, 요구 ${o.minQ}점` };
  const have = sim.stock(o.mat);
  const line = sim.live(routeOf(o.mat)).reduce((x, f) => x + (sim.rec.get(f.id)?.cap ?? 0), 0);
  const steel = sim.live('bof', 'eaf').reduce((x, f) => x + f.rate, 0);
  // 같은 강종의 기존 계약 물량까지 합쳐 하루에 얼마나 만들어야 하는지 본다
  const other = sim.s.orders.filter((k) => k.status === 'active' && k.id !== o.id && k.family === o.family).reduce((x, k) => x + Math.max(0, k.qty - k.done), 0);
  const days = Math.max(1, o.due - sim.s.t - 6);
  const need = Math.max(0, o.qty + other - have) / days;
  const cap = Math.min(line, (steel || line) / YIELD_TO_STEEL(o.mat));
  const n = (v: number) => Math.round(v).toLocaleString();
  const load = `능력의 ${Math.round((cap ? need / cap : 0) * 100)}%`;
  if (need > cap) return { tone: 'b', text: `납기 불가: 하루 ${n(need)}t이 필요한데 능력은 ${n(cap)}t` };
  if (need > cap * 0.6) return { tone: 'y', text: `빠듯함: 하루 ${n(need)}t 필요 (${load})` };
  return { tone: 'g', text: `가능: 하루 ${n(need)}t 필요 (${load})${v ? `, 예상 품질 ${n(v.q)}점` : ''}` };
}

export function daily(sim: Sim) {
  const s = sim.s;
  // 만료·취소
  for (const o of s.orders) {
    if (o.status === 'offer' && s.t > o.day + 14) o.status = 'expired';
    if (o.status !== 'active' || s.t <= o.due) continue;
    const value = ((o.qty - o.done) * o.price) / 10000;
    const cap = ((o.qty * o.price) / 10000) * (o.ldCap / 100);
    const add = Math.min(value * (o.ld / 100), Math.max(0, cap - o.penalty));
    o.penalty += add;
    sim.pay('penalty', add);
    if (o.penalty >= cap - 1e-9 || s.t > o.due + 60) {
      o.status = 'failed';
      s.trust = Math.max(0, s.trust - 9);
      sim.news('bad', `${o.customer}: 지체상금 한도 초과로 계약 해지 (${MAT[o.mat].name})`);
      sim.fx.push({ kind: 'late' });
    }
  }
  if (s.orders.length > 60) s.orders = s.orders.filter((o) => o.status === 'offer' || o.status === 'active' || o.day > s.t - 200);

  const offers = s.orders.filter((o) => o.status === 'offer').length;
  const active = s.orders.filter((o) => o.status === 'active').length;
  if (offers >= 5 || active + offers >= 12) return;
  const office = sim.has('office') ? 1.4 : 1;
  const p = 0.11 * (0.5 + s.trust / 100) * office * (1 + 0.25 * s.market.cycle);
  if (chance(s, p)) offer(sim);
}

export function offer(sim: Sim, only?: ProductMat) {
  const s = sim.s;
  const cand = (Object.keys(BUYERS) as ProductMat[]).map((m) => {
    const why = producible(sim, m);
    const k = MAT[m].family!;
    // 만들 수 없는 제품도 가끔 제안해 다음 투자 방향을 알려준다
    let w = why ? 0.05 : k === 'RB' || k === 'CQ' ? 1 : 1.3;
    if (sim.s.orders.some((o) => o.mat === m && (o.status === 'offer' || o.status === 'active'))) w *= 0.35;
    if (only) w = m === only ? 1 : 0;
    return { v: m, w };
  });
  const m = weighted(s, cand);
  if (!m) return null;
  const k = MAT[m].family!;
  const why = producible(sim, m);
  const b = pick(s, BUYERS[m]);
  const line = sim.live(routeOf(m));
  const cap = line.length ? line.reduce((a, f) => a + (sim.rec.get(f.id)?.cap ?? 2000), 0) : 3000;
  const special = k !== 'RB' && k !== 'CQ';
  const daysOf = range(s, 3, 10);
  const qty = Math.max(500, Math.round((cap * daysOf * (special ? 0.32 : 0.55)) / 500) * 500);
  const lead = qty / (cap * (special ? 0.25 : 0.4)) + range(s, 14, 32);
  const o: Order = {
    id: s.nextOrder++,
    customer: pick(s, b.who),
    mat: m,
    family: k,
    qty,
    done: 0,
    price: Math.round(sim.price(m) * (1 + range(s, PREM[k][0], PREM[k][1])) * 10) / 10,
    minQ: Math.round(range(s, MINQ[k][0], MINQ[k][1])),
    day: s.t,
    due: Math.round(s.t + lead),
    ld: Math.round(range(s, 0.15, 0.3) * 100) / 100,
    ldCap: pick(s, [6, 8, 10]),
    status: 'offer',
    concession: false,
    block: '',
    penalty: 0,
    note: b.use,
  };
  s.orders.unshift(o);
  sim.news('order', `${o.customer} 견적 요청: ${MAT[m].name} ${qty.toLocaleString()}t${why ? ` (${why})` : ''}`);
  sim.fx.push({ kind: 'order' });
  return o;
}

export function accept(sim: Sim, id: number) {
  const o = sim.s.orders.find((k) => k.id === id);
  if (!o || o.status !== 'offer') return false;
  // 수락이 늦어진 만큼 납기를 밀어주지 않는다: 견적 검토도 시간이다
  o.status = 'active';
  sim.news('order', `${o.customer} 계약 체결: ${MAT[o.mat].name} ${o.qty.toLocaleString()}t`);
  return true;
}
export function decline(sim: Sim, id: number) {
  const o = sim.s.orders.find((k) => k.id === id);
  if (o && o.status === 'offer') o.status = 'declined';
}

export function ship(sim: Sim, dt: number) {
  const s = sim.s;
  void dt;
  const list = s.orders.filter((o) => o.status === 'active').sort((a, b) => a.due - b.due);
  for (const o of list) {
    const have = sim.stock(o.mat);
    if (have < 1) {
      if (!o.block.startsWith('규격') && !o.block.startsWith('품질')) o.block = '';
      continue;
    }
    const a = sim.attr(o.mat);
    const bad = specFail(a, o.family);
    const lowQ = (a.q ?? 80) < o.minQ;
    o.block = bad.length ? `규격 초과: ${bad.join('·')}` : lowQ ? `품질 ${Math.round(a.q ?? 0)}점 < 요구 ${o.minQ}점` : '';
    if (o.block && !o.concession) continue;
    const q = sim.haul(o.mat, Math.min(have, o.qty - o.done));
    if (q <= 0) continue;
    const price = o.price * (o.block ? 0.9 : 1);
    sim.sell(o.mat, q, price);
    o.done += q;
    if (o.block) s.trust = Math.max(0, s.trust - (4 * q) / o.qty);
    if (o.done >= o.qty - 0.5) {
      const late = s.t > o.due;
      o.status = late ? 'late' : 'done';
      const size = Math.min(1.6, 0.6 + (o.qty * o.price) / 10000 / 250);
      s.trust = Math.min(100, Math.max(0, s.trust + (late ? -1.5 : o.block ? 0 : 2.4 * size)));
      sim.news(late ? 'warn' : 'good', late ? `${o.customer} 납품 완료(지연). 지체상금 ${o.penalty.toFixed(1)}억원` : `${o.customer} 납기 내 납품 완료`);
      sim.fx.push({ kind: late ? 'late' : 'money', amount: (o.qty * o.price) / 10000 });
    }
  }
}
