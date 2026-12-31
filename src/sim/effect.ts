// 요소기술의 효과: 같은 조업조건에서 있을 때와 없을 때를 게임의 공정식으로 계산해 견준다
import { DEF } from './facilities';
import { BASE_PRICE } from './materials';
import { COEF, KPI, RECIPE, has } from './recipes';
import type { Ctx, Recipe } from './recipes';
import { DEFAULT_ATTR } from './sim';
import type { FacType, Facility, Family } from './types';

/** 높을수록 좋으면 1, 낮을수록 좋으면 -1, 좋고 나쁨이 없으면 0 */
type Dir = 1 | -1 | 0;

export interface Row {
  name: string;
  unit: string;
  /** 소수점 자릿수 */
  d: number;
  /** 없을 때 */
  a: number;
  /** 있을 때 */
  b: number;
  /** 1 좋아짐, -1 대신 치르는 비용, 0 달라질 뿐 */
  good: Dir;
}

interface Metric {
  name: string;
  unit: string;
  d: number;
  dir: Dir;
  get: (r: Recipe) => number;
}

export interface Case {
  type: FacType;
  /** 견줄 업그레이드 또는 기술 */
  up?: string;
  tech?: string;
  /** 기준 조업조건을 풀어 쓴 말 */
  when: string;
  p?: Record<string, number>;
  mix?: Partial<Record<Family, number>>;
  calc?: Metric[];
  /** 공정식 밖의 계수로 정해지는 값 */
  fixed?: Omit<Row, 'good'>[];
  fixedDir?: Dir;
}

const k = (id: string, dir: Dir, name = KPI[id].name): Metric => ({ name, unit: KPI[id].unit, d: KPI[id].d, dir, get: (r) => r.kpi[id] });
const quality = (m: string): Metric => ({ name: '제품 품질', unit: '점', d: 0, dir: 1, get: (r) => r.attr[m].q });
const KWH: Metric = { name: '전력 사용', unit: 'kWh/t', d: 0, dir: -1, get: (r) => r.kwh };
const GEN: Metric = { name: '회수 전력', unit: 'kWh/t', d: 0, dir: 1, get: (r) => r.gen };
const CO2: Metric = { name: '직접배출 CO₂', unit: 't/t', d: 2, dir: -1, get: (r) => r.co2 };
const VC: Metric = { name: '부원료·소모품비', unit: '만원/t', d: 2, dir: -1, get: (r) => r.vc };
const METAL: Metric = { name: '쇳물·스크랩 투입', unit: 'kg/t', d: 0, dir: -1, get: (r) => (r.in.hotmetal + r.in.scrap) * 1000 };
const LDG: Metric = { name: '전로가스 회수', unit: 'GJ/t', d: 2, dir: 1, get: (r) => r.ldg };
/** 없을 때를 100으로 본 비율 */
const share = (name: string, v: number) => ({ name, unit: '', d: 0, a: 100, b: v * 100 });

const NORMAL = '기본 조업조건';
const INDEX = '없을 때를 100으로 본 값';

/** 포트폴리오 항목 id → 비교 조건 */
export const CASES: Record<string, Case> = {
  dome: { type: 'yard', up: 'dome', when: INDEX, fixed: [share('비산먼지', COEF.dome)], fixedDir: -1 },
  cdq: { type: 'coke', up: 'cdq', when: NORMAL, calc: [GEN, k('csr', 1), KWH] },
  pci: { type: 'bf1', up: 'pci', when: '미분탄을 150kg/t 불 때', p: { pci: 150 }, calc: [k('cokeRate', -1), k('pciRate', 0), k('raft', 0)] },
  bell: { type: 'bf1', up: 'bell', when: '풍량을 105%로 올렸을 때', p: { blast: 105 }, calc: [k('cokeRate', -1), k('stab', 1)] },
  trt: { type: 'bf1', up: 'trt', when: NORMAL, calc: [GEN] },
  ggbs: { type: 'bf1', up: 'ggbs', when: '게임 기준단가', fixed: [{ name: '슬래그 판매단가', unit: '만원/t', d: 2, a: COEF.slag, b: BASE_PRICE.slag }], fixedDir: 1 },
  h2: { type: 'dri', up: 'h2', when: '환원가스를 모두 수소로 바꿀 때', p: { h2: 100 }, calc: [k('ngGJ', -1), CO2, k('h2kg', 0), KWH] },
  hmpt: { type: 'bof', up: 'hmpt', when: NORMAL, calc: [k('endP', -1), k('endS', -1), VC] },
  combi: { type: 'bof', up: 'combi', when: NORMAL, calc: [k('endP', -1), METAL, VC] },
  ldg: { type: 'bof', up: 'ldg', when: NORMAL, calc: [LDG] },
  preheat: { type: 'eaf', up: 'preheat', when: '스크랩만 녹일 때', calc: [k('eafKwh', -1), k('ttt', -1)] },
  hotdri: { type: 'eaf', up: 'hotdri', when: 'DRI만 녹일 때', p: { dri: 100 }, calc: [k('eafKwh', -1), k('ttt', -1)] },
  ems_b: { type: 'ccm_b', up: 'ems', when: NORMAL, calc: [k('innerQ', 1)] },
  hispeed_b: { type: 'ccm_b', up: 'hispeed', when: '주조속도를 3.9m/분으로 올렸을 때', p: { speed: 3.9 }, calc: [k('breakout', -1)] },
  ems_s: { type: 'ccm_s', up: 'ems', when: NORMAL, calc: [k('innerQ', 1)] },
  hispeed_s: { type: 'ccm_s', up: 'hispeed', when: '주조속도를 1.7m/분으로 올렸을 때', p: { speed: 1.7 }, calc: [k('breakout', -1)] },
  hcr_b: { type: 'barmill', up: 'hcr', when: '빌릿을 500℃에서 바로 넣을 때', mix: { RB: 1 }, calc: [k('chargeT', 0), k('reheat', -1)] },
  hcr: { type: 'hsm', up: 'hcr', when: '슬래브를 500℃에서 바로 넣을 때(열연 기준)', calc: [k('chargeT', 0), k('reheat', -1)] },
  agc: { type: 'hsm', up: 'agc', when: NORMAL, calc: [k('rollYield', 1), quality('hrc_CQ')] },
  l2: {
    type: 'hsm',
    up: 'l2',
    when: '네 강종을 온도 조정 없이 번갈아 압연할 때',
    mix: { CQ: 0.25, HS: 0.25, LP: 0.25, IF: 0.25 },
    calc: [k('mechQ', 1)],
    fixed: [share('전 공정 부원료·소모품비(없을 때 100)', COEF.l2)],
    fixedDir: -1,
  },
  acc: { type: 'plate', up: 'acc', when: '조선용 후판을 820℃에서 마무리하고 초당 12℃로 식힐 때', mix: { HS: 1 }, p: { fdt_HS: 820, acc_HS: 12 }, calc: [k('mechQ', 1), quality('plate_HS')] },
  cal: { type: 'crm', up: 'cal', when: '자동차용 IF강을 압하율 77%, 소둔 820℃로 만들 때', mix: { IF: 1 }, p: { red_IF: 77, ann_IF: 820 }, calc: [k('mechQ', 1), quality('crc_IF')] },
  agc_c: { type: 'crm', up: 'agc', when: NORMAL, calc: [k('rollYield', 1), quality('crc_CQ')] },
  ga: { type: 'cgl', up: 'ga', when: '자동차용 IF강을 도금할 때', mix: { IF: 1 }, calc: [k('mechQ', 1), quality('gi_IF'), KWH] },
  gtcc: { type: 'power', up: 'gtcc', when: '부생가스로 발전할 때', fixed: [{ name: '발전효율', unit: '%', d: 0, a: COEF.steam * 100, b: COEF.gtcc * 100 }], fixedDir: 1 },
  bag: { type: 'eaf', up: 'bag', when: '전력은 전기로 기준', calc: [KWH], fixed: [share('비산먼지(없을 때 100)', COEF.bag)], fixedDir: -1 },
  scr: { type: 'sinter', up: 'scr', when: '소결공장 기준', calc: [KWH, VC], fixed: [share('황산화물·질소산화물(없을 때 100)', COEF.scr)], fixedDir: -1 },
  pdm: { type: 'maint', tech: 't_pdm', when: INDEX, fixed: [share('돌발고장', COEF.pdm)], fixedDir: -1 },
  ai: { type: 'bf1', tech: 't_ai', when: '고로는 풍량을 105%로 올렸을 때', p: { blast: 105 }, calc: [k('stab', 1)], fixed: [share('돌발상황(없을 때 100)', COEF.ai)], fixedDir: -1 },
};

/** 갓 정비한 설비 한 대 */
function unit(type: FacType, p: Record<string, number>, upgrades: string[]): Facility {
  const params: Record<string, number> = {};
  for (const d of DEF[type].params) params[d.id] = p[d.id] ?? d.def;
  return {
    id: 0, type, x: 0, y: 0, rot: 0, state: 'run', enabled: true, left: 0, repairTeam: false, params, upgrades, upgrading: null,
    cond: 100, lining: 100, heat: 100, util: 1, rate: 0, limit: 'ok', connected: true, maintEvery: 0, sinceMaint: 0, total: 0,
    day0: 0, capex: DEF[type].cost, kpi: {}, derate: 0, derateLeft: 0, utilHist: [],
  };
}

function run(c: Case, on: boolean): Recipe | null {
  const calc = RECIPE[c.type];
  if (!calc || !c.calc) return null;
  const ctx: Ctx = {
    attr: (m) => DEFAULT_ATTR[m] ?? {},
    stock: () => 1e6,
    tech: (id) => on && id === c.tech,
    scrapGrade: 0,
    hmDrop: () => 10,
    chargeT: (f) => (has(f, 'hcr') ? 500 : 25),
    mix: () => c.mix ?? { CQ: 1 },
    price: (id) => BASE_PRICE[id] ?? 0,
  };
  return calc(unit(c.type, c.p ?? {}, on && c.up ? [c.up] : []), ctx);
}

const turn = (a: number, b: number, dir: Dir): Dir => (Math.abs(b - a) < 1e-9 ? 0 : ((Math.sign(b - a) * dir) as Dir));
const memo = new Map<string, Row[]>();

/** 항목의 효과. 좋아지는 값이 먼저, 치르는 비용이 나중에 온다 */
export function effect(id: string): Row[] {
  const c = CASES[id];
  if (!c) return [];
  const old = memo.get(id);
  if (old) return old;
  const off = run(c, false);
  const on = run(c, true);
  const rows: Row[] = (c.fixed ?? []).map((r) => ({ ...r, good: turn(r.a, r.b, c.fixedDir ?? 0) }));
  if (off && on)
    for (const m of c.calc!) {
      const a = m.get(off);
      const b = m.get(on);
      rows.push({ name: m.name, unit: m.unit, d: m.d, a, b, good: turn(a, b, m.dir) });
    }
  const rank = { 1: 0, 0: 1, '-1': 2 };
  rows.sort((x, y) => rank[x.good] - rank[y.good]);
  memo.set(id, rows);
  return rows;
}
