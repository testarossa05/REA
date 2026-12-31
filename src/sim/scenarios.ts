// 시나리오: 초기 부지·자금·목표
import { DEF } from './facilities';
import { BASE_PRICE, FLAT } from './materials';
import { warmup } from './market';
import { offer } from './orders';
import { Sim } from './sim';
import { newState, opIncome } from './state';
import { TECHS } from './techs';
import type { FacType } from './types';
import { cells, idx, roadLine } from './world';
import type { Cell } from './world';

export interface Goal {
  id: string;
  text: string;
  /** 현재값, 목표값. down이면 낮을수록 좋다 */
  cur: (sim: Sim) => number;
  target: number;
  down?: boolean;
  unit: string;
  d?: number;
}

export interface ScenarioDef {
  id: string;
  name: string;
  tag: string;
  level: number; // 난이도 1~5
  brief: string;
  learn: string[];
  years: number; // 0 = 무제한
  goals: Goal[];
  /** 모든 목표를 같은 시점에 만족해야 한다 */
  together?: boolean;
  make: () => Sim;
}

type R = 0 | 1 | 2 | 3;

function put(sim: Sim, type: FacType, x: number, y: number, rot: R = 0) {
  const r = sim.place(type, x, y, rot, true);
  if (!r.ok) throw new Error(`배치 실패 ${type} (${x},${y}): ${r.why}`);
  return sim.fac(r.id)!;
}
function road(sim: Sim, segs: [number, number, number, number][]) {
  const set = new Set(sim.s.road);
  for (const [a, b, c, d] of segs) for (const p of roadLine(a, b, c, d)) if (sim.w.roadOk(p.x, p.y)) set.add(idx(p.x, p.y));
  sim.s.road = [...set];
  sim.s.trees = sim.s.trees.filter((t) => !set.has(t));
  sim.w.rebuild();
  sim.sync();
}
function trees(sim: Sim, list: [FacType, number, number][]) {
  for (const [t, x, y] of list) if (sim.w.canPlace(t, x, y, 0).ok) put(sim, t, x, y);
}
function stockUp(sim: Sim, m: Record<string, number>) {
  for (const k in m) sim.add(k, m[k], BASE_PRICE[k]);
}

const lastYear = (sim: Sim) => sim.recent(12);
const yearOp = (sim: Sim) => opIncome(lastYear(sim));

/** 완성된 일관제철소 배치(견학·친환경 시나리오 공용) */
function buildIntegrated(sim: Sim) {
  road(sim, [
    [0, 34, 52, 34],
    [31, 14, 31, 34],
    [36, 14, 36, 34],
    [42, 14, 42, 34],
    [46, 14, 46, 34],
    [52, 14, 52, 34],
    [31, 14, 52, 14],
    [12, 34, 12, 46],
    [12, 40, 43, 40],
    [43, 34, 43, 40],
  ]);
  put(sim, 'port', 53, 24);
  put(sim, 'yard', 47, 24);
  put(sim, 'yard', 47, 16);
  put(sim, 'sinter', 43, 25);
  put(sim, 'coke', 43, 16);
  put(sim, 'bf1', 37, 26);
  put(sim, 'bof', 32, 25);
  put(sim, 'scrapyard', 32, 31, 1);
  put(sim, 'lf', 34, 22);
  put(sim, 'ccm_s', 28, 25);
  put(sim, 'hsm', 14, 35, 1);
  put(sim, 'warehouse', 7, 35);
  put(sim, 'power', 28, 19);
  put(sim, 'asu', 28, 15);
  put(sim, 'substation', 28, 31);
  put(sim, 'maint', 24, 31);
  put(sim, 'office', 4, 31);
  put(sim, 'rnd', 7, 31);
  put(sim, 'safety', 11, 32);
  put(sim, 'canteen', 14, 32);
  put(sim, 'canteen', 21, 32);
  put(sim, 'fountain', 17, 32);
  trees(sim, [
    ...[...Array(8)].map((_, i) => ['tree3', 4 + i * 1, 30] as [FacType, number, number]),
    ...[...Array(9)].map((_, i) => ['tree1', 2, 36 + i] as [FacType, number, number]),
    ...[...Array(6)].map((_, i) => ['tree2', 14 + i * 2, 30] as [FacType, number, number]),
    ['garden', 6, 33],
    ['garden', 10, 33],
    ['garden', 13, 33],
    ['garden', 16, 33],
    ['garden', 19, 33],
    ['garden', 20, 33],
    ...[...Array(10)].map((_, i) => ['tree1', 15 + i, 39] as [FacType, number, number]),
  ]);
  // 준공 이후 어느 정도 쓴 설비로 시작
  let i = 0;
  for (const f of sim.s.facs) {
    f.day0 = -400 + (i % 5) * 60;
    f.sinceMaint = (i * 37) % 150;
    f.cond = 97 - ((i * 37) % 150) * 0.1;
    if (f.type === 'bf1') f.lining = 82;
    i++;
  }
  sim.s.staff = { mech: 3, res: 6, safety: 4, env: 1 };
  stockUp(sim, { ore: 150000, pellet: 38000, coal: 90000, pci: 0, flux: 14000, scrap: 16000, alloy: 900 });
  sim.add('sinter', 9000, undefined, { q: 87 });
  sim.add('coke', 7000, undefined, { q: 64 });
  sim.add('slab_CQ', 9000, undefined, { P: 0.016, S: 0.018, Cu: 0.045, N: 33, C: 0.12, H: 4, q: 84 });
  sim.add('hrc_CQ', 9000, undefined, { P: 0.016, S: 0.018, Cu: 0.045, N: 33, C: 0.12, H: 4, q: 82 });
}

function begin(sim: Sim) {
  sim.s.led.capex = 0;
  sim.dirty = true;
  sim.sync();
  warmup(sim);
  sim.fx.length = 0;
}

/** 이미 돌아가던 제철소: 같은 공장을 30일 미리 돌려 본 평균 물량을 갖고 시작한다. 없으면 첫 2주 동안 생산량이 실제보다 낮게 보인다 */
function running(build: () => Sim): Sim {
  const pre = build();
  pre.s.flags.incidents = 0;
  const sum: Record<string, number> = {};
  for (let i = 0; i < 300; i++) {
    pre.step();
    if (i >= 100) for (const k in pre.s.flows) sum[k] = (sum[k] ?? 0) + pre.s.flows[k] / 200;
  }
  const sim = build();
  sim.s.flows = sum;
  return sim;
}

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'mini',
    name: '전기로 미니밀 창업',
    tag: '입문 · 안내 있음',
    level: 1,
    brief: '빈 부지와 2,600억원으로 전기로 → 빌릿 연주 → 철근압연의 짧은 공정을 짓는다. 제강의 기본 흐름과 원가 구조를 익히는 첫 시나리오.',
    learn: ['스크랩-전기로 공정', '연속주조의 주조속도와 과열도', '스크랩-철근 스프레드', '납기와 지체상금'],
    years: 4,
    goals: [
      { id: 'g1', text: '철근 누적 판매', cur: (m) => (m.s.totals.mats.rebar ?? 0) / 10000, target: 200, unit: '만t' },
      { id: 'g2', text: '전기로 전력 원단위', cur: (m) => Math.min(...m.live('eaf').map((f) => (f.rate > 1000 && f.kpi.eafKwh ? f.kpi.eafKwh : 999)), 999), target: 360, down: true, unit: 'kWh/t' },
      { id: 'g3', text: '최근 1년 영업이익', cur: yearOp, target: 500, unit: '억원' },
      { id: 'g4', text: '회사 평점', cur: (m) => m.s.rating.total, target: 640, unit: '점' },
    ],
    make: () => {
      const sim = new Sim(newState({ scenario: 'mini', cash: 2600, credit: 1500, carbon: { on: true, price: 3, freePerT: 0.12, debt: 0, drift: 0.05 } }));
      sim.s.incCool = 60;
      sim.s.tut = 0;
      begin(sim);
      return sim;
    },
  },
  {
    id: 'tour',
    name: '일관제철소 견학과 운영',
    tag: '학습 추천 · 안내 있음',
    level: 2,
    brief: '이미 돌아가는 고로 일관제철소를 인수했다. 원료부터 열연코일까지 공정을 따라 둘러본 뒤, 조업조건을 다듬어 코크스비와 원가를 낮춘다.',
    learn: ['소결·코크스·고로의 역할', '전로의 열수지', '슬래브 연주와 열연의 온도 관리', '부생가스와 전력 수지'],
    years: 5,
    goals: [
      { id: 'g1', text: '고로 코크스비', cur: (m) => Math.min(...m.live('bf1', 'bf2').map((f) => (f.rate > 1000 ? f.kpi.cokeRate : 999)), 999), target: 340, down: true, unit: 'kg/t' },
      { id: 'g2', text: '최근 1년 영업이익', cur: yearOp, target: 4000, unit: '억원' },
      { id: 'g3', text: '고급강(고강도·API·IF) 누적 판매', cur: (m) => premiumSold(m) / 10000, target: 60, unit: '만t', d: 1 },
      { id: 'g4', text: '회사 평점', cur: (m) => m.s.rating.total, target: 760, unit: '점' },
    ],
    make: () => running(() => {
      const sim = new Sim(newState({ scenario: 'tour', cash: 2200, loan: 3000, credit: 9000, tech: ['t_ggbs'] }));
      buildIntegrated(sim);
      sim.s.incCool = 45;
      sim.s.tut = 0;
      begin(sim);
      for (let i = 0; i < 2; i++) offer(sim, i ? 'hrc_CQ' : 'hrc_HS');
      sim.fx.length = 0;
      return sim;
    }),
  },
  {
    id: 'integrated',
    name: '일관제철소 건설',
    tag: '도전',
    level: 3,
    brief: '해안 부지에 부두부터 열연까지 직접 배치한다. 고로와 전로, 연주와 압연의 거리가 원가와 품질을 가른다. 투자 순서와 자금 계획이 관건.',
    learn: ['공정 간 능력 균형', '설비 배치와 열손실', '대규모 투자의 자금 계획', '부생가스 활용'],
    years: 8,
    goals: [
      { id: 'g1', text: '조강 누적 생산', cur: (m) => m.s.totals.crude / 10000, target: 1200, unit: '만t', d: 0 },
      { id: 'g2', text: '최근 1년 영업이익', cur: yearOp, target: 4500, unit: '억원' },
      { id: 'g3', text: '차입금 잔액', cur: (m) => (m.s.totals.crude > 1e5 ? m.s.loan : 99999), target: 1000, down: true, unit: '억원' },
      { id: 'g4', text: '회사 평점', cur: (m) => m.s.rating.total, target: 780, unit: '점' },
    ],
    make: () => {
      const sim = new Sim(newState({ scenario: 'integrated', cash: 14000, credit: 8000 }));
      sim.s.incCool = 120;
      begin(sim);
      return sim;
    },
  },
  {
    id: 'green',
    name: '탄소중립 전환',
    tag: '심화',
    level: 4,
    brief: '2030년, 배출권 가격이 해마다 뛰고 무상할당은 줄었다. 잘 돌아가는 고로 제철소를 멈추지 않으면서 저탄소 공정으로 갈아탄다.',
    learn: ['공정별 CO₂ 원단위', '수소환원·전기로 전환', '전력 배출계수의 의미', '탄소비용과 투자 판단'],
    years: 12,
    together: true,
    goals: [
      { id: 'g1', text: '최근 6개월 CO₂ 원단위', cur: (m) => m.intensity(), target: 0.8, down: true, unit: 't/t', d: 2 },
      { id: 'g2', text: '최근 1년 조강생산', cur: (m) => lastYear(m).crude / 10000, target: 200, unit: '만t', d: 0 },
      { id: 'g3', text: '최근 1년 영업이익', cur: yearOp, target: 1500, unit: '억원' },
    ],
    make: () => running(() => {
      const sim = new Sim(
        newState({
          scenario: 'green',
          startYear: 2030,
          cash: 9000,
          loan: 2000,
          credit: 9000,
          tech: ['t_pci', 't_ggbs', 't_trt', 't_ldg', 't_bag', 't_dri', 't_ems', 't_hcr'],
          carbon: { on: true, price: 5, freePerT: 1.3, debt: 0, drift: 0.16, cut: 0.05, pass: 0.5, prem: 6 },
        }),
      );
      buildIntegrated(sim);
      for (const f of sim.s.facs) {
        if (f.type === 'bf1') {
          f.upgrades.push('pci', 'trt', 'ggbs');
          Object.assign(f.params, { temp: 1180, o2: 2.5, pci: 140 });
          f.lining = 55;
        }
        if (f.type === 'bof') f.upgrades.push('ldg');
        if (f.type === 'hsm') f.upgrades.push('hcr');
      }
      sim.add('pci', 20000, BASE_PRICE.pci);
      sim.s.incCool = 45;
      begin(sim);
      return sim;
    }),
  },
  {
    id: 'sandbox',
    name: '자유 건설',
    tag: '자금 무제한',
    level: 0,
    brief: '자금 걱정 없이 원하는 제철소를 그려 본다. 모든 기술이 열려 있고 돌발상황은 꺼져 있다.',
    learn: ['자유 실험', '공정 비교', '배치 연습'],
    years: 0,
    goals: [],
    make: () => {
      const sim = new Sim(newState({ scenario: 'sandbox', cash: 100000, credit: 0, tech: TECHS.map((t) => t.id) }));
      sim.s.flags.freeMoney = 1;
      sim.s.flags.incidents = 0;
      begin(sim);
      return sim;
    },
  },
];

export function premiumSold(sim: Sim) {
  const t = sim.s.totals.mats;
  let q = 0;
  for (const k in t) if (/_(HS|LP|IF)$/.test(k)) q += t[k];
  return q;
}

export const scenarioOf = (id: string) => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];

export const goalDone = (g: Goal, sim: Sim) => (g.down ? g.cur(sim) <= g.target : g.cur(sim) >= g.target);

/** 매일 목표를 평가한다. 한 번 달성한 목표는 유지되고, together 시나리오만 지금 만족하는지로 센다. */
export function checkGoals(sim: Sim) {
  const s = sim.s;
  const sc = scenarioOf(s.scenario);
  if (!sc.goals.length || s.won) return;
  for (const g of sc.goals) {
    const has = s.goalsDone.includes(g.id);
    if (!goalDone(g, sim)) {
      if (has && sc.together) s.goalsDone = s.goalsDone.filter((k) => k !== g.id);
      continue;
    }
    if (has) continue;
    s.goalsDone.push(g.id);
    if (s.flags[`goal_${g.id}`]) continue;
    s.flags[`goal_${g.id}`] = 1;
    sim.news('good', `목표 달성: ${g.text}`);
    sim.fx.push({ kind: 'goal', text: g.text });
  }
  if (s.goalsDone.length === sc.goals.length) {
    s.won = 1;
    sim.fx.push({ kind: 'goal', text: 'ALL' });
  }
}

/** 시나리오 도로·설비 배치가 겹치지 않는지 점검(테스트용) */
export function overlaps(sim: Sim): Cell[] {
  const seen = new Set<number>();
  const bad: Cell[] = [];
  for (const f of sim.s.facs)
    for (const c of cells(f.type, f.x, f.y, f.rot)) {
      const i = idx(c.x, c.y);
      if (seen.has(i) || sim.w.road[i]) bad.push(c);
      seen.add(i);
    }
  return bad;
}

export const totalCapex = (sim: Sim) => sim.s.facs.reduce((a, f) => a + DEF[f.type].cost, 0);
export const FLATS = FLAT;
