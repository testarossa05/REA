// 초기 상태와 날짜·장부 보조함수
import { BASE_PRICE, FAMILIES, MATS, RAWS } from './materials';
import { rand } from './rng';
import type { CostKey, EnergyState, Family, Ledger, RevKey, SimState } from './types';
import { GATE, H, W, buildable, idx } from './world';

export const SAVE_VERSION = 1;

export const REV_KEYS: RevKey[] = ['long', 'hrc', 'plate', 'crc', 'gi', 'semi', 'byprod'];
export const COST_KEYS: CostKey[] = ['raw', 'energy', 'labor', 'maint', 'logistics', 'other', 'carbon', 'rnd', 'penalty'];

export const REV_NAME: Record<RevKey, string> = {
  long: '철근',
  hrc: '열연코일',
  plate: '후판',
  crc: '냉연코일',
  gi: '도금코일',
  semi: '반제품',
  byprod: '부산물',
};
export const COST_NAME: Record<CostKey, string> = {
  raw: '원료',
  energy: '에너지',
  labor: '인건비',
  maint: '정비',
  logistics: '물류',
  other: '부자재·기타',
  carbon: '탄소비용',
  rnd: '연구개발',
  penalty: '지체상금·사고',
};

export const blankLedger = (): Ledger => ({
  rev: Object.fromEntries(REV_KEYS.map((k) => [k, 0])) as Record<RevKey, number>,
  cost: Object.fromEntries(COST_KEYS.map((k) => [k, 0])) as Record<CostKey, number>,
  dep: 0,
  interest: 0,
  capex: 0,
  purchase: 0,
  crude: 0,
  sold: 0,
  co2: 0,
  co2s2: 0,
  kwh: 0,
  gen: 0,
});

export const sumRev = (l: Ledger) => REV_KEYS.reduce((a, k) => a + l.rev[k], 0);
export const sumCost = (l: Ledger) => COST_KEYS.reduce((a, k) => a + l.cost[k], 0);
export const ebitda = (l: Ledger) => sumRev(l) - sumCost(l);
export const opIncome = (l: Ledger) => ebitda(l) - l.dep;
export const netIncome = (l: Ledger) => opIncome(l) - l.interest;

export const blankEnergy = (): EnergyState => ({
  bfg: 0,
  cog: 0,
  ldg: 0,
  low: 0,
  high: 0,
  ng: 0,
  toPower: 0,
  flare: 0,
  demand: 0,
  gen: 0,
  grid: 0,
  gridCap: 0,
  o2: 0,
  o2Cap: 0,
  h2: 0,
  h2Cap: 0,
  powerF: 1,
  o2F: 1,
  co2: 0,
  co2s2: 0,
  captured: 0,
});

const DAY = 86400000;
export function dateOf(s: { startYear: number; t: number }, t = s.t) {
  const d = new Date(Date.UTC(s.startYear, 0, 1) + Math.floor(t + 1e-6) * DAY);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}
export const dateStr = (s: { startYear: number; t: number }, t = s.t) => {
  const d = dateOf(s, t);
  return `${d.y}.${String(d.m).padStart(2, '0')}.${String(d.d).padStart(2, '0')}`;
};

export interface NewStateOpts {
  scenario: string;
  seed?: number;
  startYear?: number;
  cash: number;
  loan?: number;
  credit: number;
  carbon?: SimState['carbon'];
  tech?: string[];
}

/** 빈 부지의 초기 상태 */
export function newState(o: NewStateOpts): SimState {
  const seed = o.seed ?? 20260101;
  const s: SimState = {
    v: SAVE_VERSION,
    scenario: o.scenario,
    seed,
    rng: seed,
    t: 0,
    startYear: o.startYear ?? 2026,
    cash: o.cash,
    loan: o.loan ?? 0,
    credit: o.credit,
    rate: 0.055,
    road: [idx(GATE.x, GATE.y), idx(GATE.x + 1, GATE.y), idx(GATE.x + 2, GATE.y), idx(GATE.x + 3, GATE.y)],
    trees: [],
    facs: [],
    nextFac: 1,
    stock: Object.fromEntries(MATS.map((m) => [m.id, 0])),
    avg: Object.fromEntries(RAWS.map((m) => [m, BASE_PRICE[m]])),
    attr: {},
    buy: {
      ore: { days: 25, auto: true },
      pellet: { days: 25, auto: true },
      drpellet: { days: 25, auto: true },
      coal: { days: 25, auto: true },
      pci: { days: 25, auto: true },
      flux: { days: 15, auto: true },
      scrap: { days: 10, auto: true },
      alloy: { days: 15, auto: true },
      zinc: { days: 15, auto: true },
    },
    scrapGrade: 0,
    ships: [],
    autoSell: { ...Object.fromEntries(MATS.filter((m) => m.group === 'product').map((m) => [m.id, true])), pigiron: true },
    market: {
      price: { ...BASE_PRICE },
      base: {},
      mult: {},
      glut: {},
      hist: {},
      cycle: 0,
      phase: 0.6,
    },
    orders: [],
    nextOrder: 1,
    plan: { auto: true, share: Object.fromEntries(FAMILIES.map((f) => [f, 0])) as Record<Family, number> },
    staff: { mech: 0, res: 0, safety: 0, env: 0 },
    tech: o.tech ?? [],
    techNow: null,
    techPts: {},
    techFund: 1,
    know: {},
    led: blankLedger(),
    ytd: blankLedger(),
    months: [],
    totals: { crude: 0, sold: 0, rev: 0, op: 0, co2: 0, mats: {} },
    rating: { total: 500, cust: 100, env: 100, safe: 100, tech: 100, fin: 100 },
    trust: 50,
    envScore: 85,
    safeScore: 65,
    morale: 65,
    en: blankEnergy(),
    carbon: o.carbon ?? { on: true, price: 3, freePerT: 1.9, debt: 0, drift: 0.04 },
    news: [],
    incident: null,
    incCool: 25,
    incCount: {},
    incRight: 0,
    incTotal: 0,
    tut: -1,
    goalsDone: [],
    won: 0,
    negDays: 0,
    flags: { autoLoan: 1, incidents: 1 },
    flows: {},
  };
  s.market.price = { ...BASE_PRICE };
  scatterTrees(s);
  return s;
}

/** 자연 수목: 부지 외곽과 북쪽 언덕에 군락으로 배치한다 */
function scatterTrees(s: SimState) {
  const blobs: [number, number, number, number][] = [
    [16, 3, 6, 0.55],
    [30, 1, 7, 0.5],
    [45, 2, 6, 0.45],
    [4, 18, 5, 0.5],
    [2, 27, 3, 0.35],
    [3, 48, 6, 0.55],
    [10, 60, 7, 0.6],
    [28, 62, 6, 0.55],
    [44, 61, 4, 0.4],
    [14, 14, 3, 0.35],
  ];
  const out = new Set<number>();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!buildable(x, y)) continue;
      let p = 0.008;
      for (const [bx, by, r, d] of blobs) {
        const k = Math.hypot(x - bx, y - by) / r;
        if (k < 1.3) p = Math.max(p, d * (1.3 - k));
      }
      if (rand(s) < p) out.add(idx(x, y));
    }
  for (const r of s.road) out.delete(r);
  s.trees = [...out];
}
