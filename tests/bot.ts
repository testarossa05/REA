// 사람이 할 만한 조작만으로 시나리오를 운영하는 자동 플레이어.
// 목표 난이도와 재무 구조가 한쪽으로 치우치지 않는지 확인하는 데 쓴다.
import { answerIncident, pickIncident } from '../src/content/incidents';
import { DEF } from '../src/sim/facilities';
import { accept, judge } from '../src/sim/orders';
import { checkGoals, scenarioOf } from '../src/sim/scenarios';
import type { Sim } from '../src/sim/sim';
import { opIncome, sumRev } from '../src/sim/state';
import type { FacType } from '../src/sim/types';
import { roadLine } from '../src/sim/world';

/** 0 손대지 않음, 1 안내대로 따라 하는 초보, 2 숙련 */
export type Skill = 0 | 1 | 2;
type Step = [type: FacType, x: number, y: number, rot?: 0 | 1 | 2 | 3];

export interface Opt {
  years: number;
  skill: Skill;
  incidents?: boolean;
  /** 짓는 순서. 돈이 모일 때까지 기다렸다가 하나씩 짓는다 */
  build?: Step[];
  roads?: [number, number, number, number][];
  research?: string[];
  /** 매일 부르는 추가 조작 */
  each?: (sim: Sim, day: number) => void;
  log?: number;
}

const RESEARCH: Record<Skill, string[]> = {
  0: [],
  1: ['t_pci', 't_ldg', 't_hcr', 't_trt', 't_rh'],
  2: ['t_pci', 't_trt', 't_ldg', 't_hcr', 't_rh', 't_ems', 't_combi', 't_hmpt', 't_bag', 't_bell', 't_cdq', 't_l2', 't_agc', 't_pdm', 't_ai'],
};
const UPGRADES: Record<Skill, string[]> = {
  0: [],
  1: ['pci', 'ldg', 'hcr', 'trt', 'hotdri'],
  2: ['pci', 'ldg', 'hcr', 'trt', 'hotdri', 'ems', 'combi', 'hmpt', 'bag', 'bell', 'cdq', 'l2', 'agc', 'ggbs', 'preheat', 'h2'],
};

export interface Result {
  sim: Sim;
  /** 목표 id → 달성일 */
  goals: Record<string, number>;
  minCash: number;
  /** 월별 영업이익률 % */
  margins: number[];
  lines: string[];
}

export function play(scenario: string, o: Opt): Result {
  const sim = scenarioOf(scenario).make();
  const s = sim.s;
  sim.checkGoals = checkGoals;
  s.tut = -1;
  if (o.incidents) sim.pickIncident = pickIncident;
  else s.flags.incidents = 0;
  const goals: Record<string, number> = {};
  const lines: string[] = [];
  const todo = [...(o.build ?? [])];
  for (const [a, b, c, d] of o.roads ?? []) sim.addRoad(roadLine(a, b, c, d));
  let minCash = s.cash;
  let months = s.months.length;

  for (let i = 0; i < o.years * 3650; i++) {
    sim.step();
    if (s.incident) answerIncident(sim, i % 3);
    if (i % 10) continue;
    const d = Math.round(s.t);
    minCash = Math.min(minCash, s.cash);
    for (const g of s.goalsDone) goals[g] ??= d;

    while (todo.length) {
      const [t, x, y, r] = todo[0];
      const spare = d < 5 ? 0 : 150;
      if (sim.buyingPower < DEF[t].cost + spare) break;
      const k = sim.place(t, x, y, r ?? 0);
      if (!k.ok) {
        if (!k.why.startsWith('연구')) lines.push(`d${d} 배치 실패 ${t} (${x},${y}) ${k.why}`), todo.shift();
        break;
      }
      todo.shift();
      if (!todo.length) lines.push(`d${d} 건설 발주 완료`);
    }
    if (o.skill) manage(sim, o.skill, d, o.research ?? RESEARCH[o.skill]);
    o.each?.(sim, d);

    if (o.log && d % o.log === 0) lines.push(status(sim, d));
    if (s.months.length !== months) months = s.months.length;
  }
  const margins = s.months.filter((m) => m.rev > 50).map((m) => (m.op / m.rev) * 100);
  return { sim, goals, minCash, margins, lines };
}

function manage(sim: Sim, skill: Skill, d: number, research: string[]) {
  const s = sim.s;
  const set = (t: FacType, p: Record<string, number>) => sim.list(t).forEach((f) => Object.entries(p).forEach(([k, v]) => sim.setParam(f.id, k, v)));
  if (!s.techNow) {
    const n = research.find((t) => !sim.tech(t) && sim.canResearch(t));
    if (n) s.techNow = n;
  }
  if (d % 10) return;
  // 인력
  if (sim.has('maint') && s.staff.mech < 2) sim.hire('mech', 2);
  if (sim.has('rnd') && s.staff.res < 8) sim.hire('res', 4);
  if (sim.has('safety') && s.staff.safety < 5) sim.hire('safety', 3);
  if (sim.has('safety') && s.staff.env < 4) sim.hire('env', 3);
  s.techFund = skill === 2 && s.cash > 1000 ? 3 : 2;
  // 투자
  for (const f of s.facs)
    for (const u of DEF[f.type].upgrades) if (UPGRADES[skill].includes(u.id) && s.cash > u.cost + 500 && !sim.upgradeWhy(f, u.id)) sim.upgrade(f.id, u.id);
  if (sim.tech('t_rh') && sim.list('ccm_s').length && !sim.list('rh').length && s.cash > 900) sim.place('rh', 34, 20, 0);
  for (const f of sim.list('bf1', 'bf2')) if (f.lining < 8 && f.state === 'run' && s.cash > sim.relineCost(f)) sim.startReline(f.id);
  // 조업
  set('sinter', { basicity: 1.9, breeze: 51 });
  set('ccm_s', { sh: 22 });
  set('ccm_b', { sh: 22 });
  for (const f of sim.list('bf1', 'bf2'))
    if (f.upgrades.includes('pci') && sim.stock('pci') > 1000) for (const [k, v] of Object.entries(skill === 2 ? { pci: 160, temp: 1210, o2: 3 } : { pci: 130, temp: 1160, o2: 1.5 })) sim.setParam(f.id, k, v);
  for (const f of sim.list('bof')) if (f.kpi.scrapMax) sim.setParam(f.id, 'scrap', Math.floor(f.kpi.scrapMax - 1));
  // 영업
  for (const o of s.orders) {
    if (o.status !== 'offer') continue;
    const j = judge(sim, o).tone;
    const n = s.orders.filter((k) => k.status === 'active').length;
    if (skill === 2 ? j !== 'b' && n < 5 : j === 'g' && n < 3) accept(sim, o.id);
  }
  // 재무
  if (s.loan > 0 && s.cash > 2500) sim.repay(Math.min(s.loan, s.cash - 2500));
}

export function status(sim: Sim, d: number) {
  const s = sim.s;
  const l = sim.recent(1);
  const y = sim.recent(12);
  const bf = sim.list('bf1', 'bf2')[0];
  const n = (v: number) => Math.round(v).toLocaleString('en');
  const r = s.rating as unknown as Record<string, number>;
  return [
    `d${d}`,
    `현금 ${n(s.cash)} 차입 ${n(s.loan)}`,
    `월영업 ${n(opIncome(l))}/${n(sumRev(l))}`,
    `연영업 ${n(opIncome(y))}`,
    `조강 ${n(l.crude / 30)}/일 누적 ${n(s.totals.crude / 1e4)}만`,
    bf ? `코크스비 ${n(bf.kpi.cokeRate ?? 0)}` : '',
    `CO₂ ${(l.co2 / Math.max(1, l.crude)).toFixed(2)}`,
    `평점 ${s.rating.total}[${['cust', 'env', 'safe', 'tech', 'fin'].map((k) => n(r[k])).join('/')}]`,
    `목표 ${s.goalsDone.join(',') || '-'}`,
    `기술 ${s.tech.length} 경기 ${s.market.cycle.toFixed(2)}`,
  ]
    .filter(Boolean)
    .join(' | ');
}

/** 전기로 미니밀: 안내대로 짓는다 */
export const MINI: Pick<Opt, 'roads' | 'build'> = {
  roads: [[4, 34, 30, 34]],
  build: [
    ['substation', 5, 31],
    ['scrapyard', 26, 30],
    ['eaf', 21, 30],
    ['ccm_b', 17, 30],
    ['barmill', 9, 35, 1],
    ['warehouse', 9, 31, 1],
    ['maint', 14, 31],
    ['lf', 25, 35],
  ],
};

/** 일관제철소: 견학 시나리오와 같은 배치를 순서대로 짓는다 */
export const GREENFIELD: Pick<Opt, 'roads' | 'build'> = {
  roads: [
    [0, 34, 52, 34],
    [31, 14, 31, 34],
    [36, 14, 36, 34],
    [42, 14, 42, 34],
    [46, 14, 46, 34],
    [52, 14, 52, 34],
    [31, 14, 52, 14],
  ],
  build: [
    ['port', 53, 24],
    ['yard', 47, 24],
    ['substation', 28, 31],
    ['sinter', 43, 25],
    ['coke', 43, 16],
    ['bf1', 37, 26],
    ['asu', 28, 15],
    ['scrapyard', 32, 31, 1],
    ['bof', 32, 25],
    ['ccm_s', 28, 25],
    ['hsm', 14, 35, 1],
    ['warehouse', 7, 35],
    ['maint', 24, 31],
    ['safety', 11, 32],
    ['lf', 34, 22],
    ['rnd', 7, 31],
    ['office', 4, 31],
    ['power', 28, 19],
    ['canteen', 14, 32],
    ['canteen', 21, 32],
    ['yard', 47, 16],
  ],
};
