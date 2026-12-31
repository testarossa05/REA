// 시장: 약 4년 주기의 경기순환 + 평균회귀 잡음 + 사건 충격 + 내 물량에 의한 가격하락
import { BASE_PRICE, DEPTH, MAT } from './materials';
import { chance, gauss, pick, range } from './rng';
import type { Sim } from './sim';

const CYCLE_DAYS = 365 * 4;

interface Dyn {
  amp: number; // 경기순환 진폭
  lag: number; // 순환 지연(라디안)
  vol: number; // 일간 변동성
  drift?: number; // 연간 추세
}
const DYN: Record<string, Dyn> = {
  ore: { amp: 0.17, lag: 0.35, vol: 0.011 },
  pellet: { amp: 0.16, lag: 0.35, vol: 0.01 },
  drpellet: { amp: 0.14, lag: 0.35, vol: 0.009 },
  coal: { amp: 0.18, lag: 0.5, vol: 0.013 },
  pci: { amp: 0.16, lag: 0.5, vol: 0.011 },
  flux: { amp: 0.02, lag: 0, vol: 0.003 },
  scrap: { amp: 0.14, lag: 0.15, vol: 0.01 },
  alloy: { amp: 0.12, lag: 0.3, vol: 0.009 },
  zinc: { amp: 0.14, lag: 0.2, vol: 0.01 },
  power: { amp: 0.03, lag: 0.8, vol: 0.003, drift: 0.015 },
  gas: { amp: 0.12, lag: 0.7, vol: 0.012 },
  h2: { amp: 0, lag: 0, vol: 0.004, drift: -0.05 },
  slag: { amp: 0.04, lag: 0, vol: 0.004 },
};
const STEEL: Dyn = { amp: 0.13, lag: 0, vol: 0.006 };

/** 시장 사건: 배우는 재미를 위해 실제로 가격을 움직이는 요인을 일반화했다 */
interface Shock {
  text: string;
  ids: string[];
  v: [number, number];
  days: [number, number];
}
const SHOCKS: Shock[] = [
  { text: '호주 동부에 사이클론. 원료탄 선적이 지연되며 가격 급등', ids: ['coal', 'pci'], v: [1.18, 1.38], days: [50, 100] },
  { text: '브라질 광산지대 집중호우로 철광석 출하 차질', ids: ['ore', 'pellet', 'drpellet'], v: [1.12, 1.28], days: [45, 90] },
  { text: '신규 광산 가동으로 철광석 공급 증가', ids: ['ore', 'pellet'], v: [0.8, 0.9], days: [70, 140] },
  { text: '해외 대형 인프라 투자 발표. 열연·후판 수요 기대감', ids: ['hrc_CQ', 'hrc_HS', 'plate_CQ', 'slab_CQ'], v: [1.07, 1.15], days: [60, 120] },
  { text: '저가 수입 열연이 대량 유입. 범용 판재 가격 약세', ids: ['hrc_CQ', 'crc_CQ', 'gi_CQ', 'plate_CQ'], v: [0.84, 0.92], days: [60, 130] },
  { text: '수입 판재 반덤핑 관세 부과. 내수 가격 반등', ids: ['hrc_CQ', 'hrc_HS', 'plate_CQ', 'plate_HS'], v: [1.05, 1.12], days: [80, 160] },
  { text: '건설경기 위축으로 철근 재고 증가', ids: ['rebar', 'billet'], v: [0.85, 0.92], days: [60, 130] },
  { text: '대규모 주택 착공 확대. 철근 품귀', ids: ['rebar', 'billet'], v: [1.07, 1.16], days: [50, 100] },
  { text: '조선사 수주잔량 증가. 조선용 후판 강세', ids: ['plate_HS', 'plate_CQ'], v: [1.07, 1.15], days: [90, 180] },
  { text: '가스관·송유관 프로젝트 재개. API 강재 수요 증가', ids: ['hrc_LP', 'plate_LP'], v: [1.08, 1.18], days: [80, 160] },
  { text: '완성차 생산 증가. 자동차용 도금강판 공급 부족', ids: ['gi_IF', 'crc_IF', 'hrc_IF'], v: [1.06, 1.14], days: [70, 140] },
  { text: '전기로 증설 붐으로 스크랩 확보 경쟁', ids: ['scrap'], v: [1.1, 1.22], days: [60, 120] },
  { text: '국제 가스가격 급등', ids: ['gas'], v: [1.25, 1.6], days: [50, 110] },
  { text: '산업용 전기요금 인상', ids: ['power'], v: [1.06, 1.12], days: [180, 330] },
  { text: '합금철 주요 생산국의 수출 제한', ids: ['alloy'], v: [1.15, 1.35], days: [60, 120] },
];

/** 값을 흔들지 않고 살 수 있는 스크랩 t/일 */
export const SCRAP_POOL = 6000;

/** 값을 정하는 고로 제철소의 직접배출(tCO₂/t)과, 저탄소강 웃돈이 붙기 시작하는 원단위 */
const BF_BENCH = 1.9;
export const PREM_FROM = 1.2;

/** 고로 제철소가 치르는 탄소비용 가운데 철강값에 얹히는 몫(만원/t) */
export function passThrough(sim: Sim) {
  const c = sim.s.carbon;
  return c.pass ? c.pass * c.price * Math.max(0, BF_BENCH - sim.freeAlloc()) : 0;
}

const STEP = 3; // 가격 기록 간격(일)
export const HIST_STEP = STEP;
export const HIST_MAX = 244;

export function daily(sim: Sim) {
  const s = sim.s;
  const M = s.market;
  M.phase += (2 * Math.PI) / CYCLE_DAYS;
  M.cycle = Math.sin(M.phase);
  const yrs = s.t / 365;
  // 철강재 공통 잡음
  M.base._steel = ar(M.base._steel, 0.006, s);
  const pass = passThrough(sim);
  s.carbon.bonus = s.carbon.prem ? s.carbon.prem * Math.min(1, Math.max(0, PREM_FROM - sim.intensity())) : 0;

  for (const id in BASE_PRICE) {
    if (id === 'co2') continue;
    const steel = !DYN[id];
    const d = DYN[id] ?? STEEL;
    M.base[id] = ar(M.base[id], d.vol, s);
    let p = BASE_PRICE[id] * (1 + d.amp * Math.sin(M.phase - d.lag)) * (1 + M.base[id] + (steel ? M.base._steel : 0));
    if (d.drift) p *= Math.pow(1 + d.drift, yrs);
    if (steel) p += pass * (id === 'rebar' || id === 'billet' ? 0.3 : 1);
    const ev = M.mult[id];
    if (ev) p *= 1 + (ev.v - 1) * Math.min(1, ev.left / 20);
    // 내가 한꺼번에 많이 팔면 스팟가격이 밀린다
    const depth = DEPTH[id];
    if (depth) {
      const r = (sim.soldToday[id] ?? 0) / depth;
      const target = Math.min(0.35, Math.max(0, (r - 0.7) * 0.25));
      M.glut[id] = (M.glut[id] ?? 0) + (target - (M.glut[id] ?? 0)) * 0.07;
      p *= 1 - M.glut[id];
    }
    if (id === 'scrap') {
      // 스크랩은 나라 안에서 나오는 양이 정해져 있어, 많이 사들이면 값이 오른다
      const target = -Math.min(0.2, Math.max(0, (s.flows['c:scrap'] ?? 0) / SCRAP_POOL - 0.8) * 0.12);
      M.glut.scrap = (M.glut.scrap ?? 0) + (target - (M.glut.scrap ?? 0)) * 0.04;
      p *= 1 - M.glut.scrap;
    }
    M.price[id] = p;
  }
  sim.soldToday = {};

  // 배출권
  M.base.co2 = ar(M.base.co2, 0.012, s);
  const c0 = s.flags.co2Base ?? s.carbon.price;
  s.flags.co2Base = c0;
  s.carbon.price = c0 * Math.pow(1 + s.carbon.drift, yrs) * (1 + M.base.co2);
  M.price.co2 = s.carbon.price;

  for (const id in M.mult) {
    M.mult[id].left -= 1;
    if (M.mult[id].left <= 0) delete M.mult[id];
  }
  if (chance(s, 1 / 55)) {
    const sh = pick(s, SHOCKS);
    if (!sh.ids.some((i) => M.mult[i])) {
      const v = range(s, sh.v[0], sh.v[1]);
      const left = Math.round(range(s, sh.days[0], sh.days[1]));
      for (const i of sh.ids) M.mult[i] = { v, left };
      sim.news('market', sh.text);
    }
  }
  if (Math.floor(s.t) % STEP === 0) record(sim);
}

export function record(sim: Sim) {
  const M = sim.s.market;
  for (const id in M.price) {
    const h = (M.hist[id] ??= []);
    h.push(Math.round(M.price[id] * 100) / 100);
    if (h.length > HIST_MAX) h.shift();
  }
}

/** 시작 시점의 경기 위치와 과거 1년치 차트를 만들어 둔다 */
export function warmup(sim: Sim, days = 360) {
  const news = sim.s.news.length;
  const t = sim.s.t;
  sim.s.market.phase -= (2 * Math.PI * days) / CYCLE_DAYS;
  for (let i = 0; i < days; i++) {
    sim.s.t = i;
    daily(sim);
  }
  sim.s.t = t;
  sim.s.market.mult = {};
  sim.s.news.length = Math.min(sim.s.news.length, news);
  sim.fx.length = 0;
}

function ar(x: number | undefined, vol: number, s: { rng: number }) {
  return (x ?? 0) * 0.985 + gauss(s) * vol * 0.6;
}

export const unitOf = (id: string) => (id === 'power' ? '만원/MWh' : id === 'gas' ? '만원/GJ' : id === 'co2' ? '만원/tCO₂' : '만원/t');
export const priceName = (id: string) => MAT[id]?.name ?? { power: '산업용 전력', gas: '천연가스', h2: '구매 수소', co2: '탄소배출권' }[id] ?? id;
