// 시뮬레이션 전역 타입 정의
// 단위 규약: 질량 t, 에너지 GJ(가스)·kWh/MWh(전력), 산소 Nm³, 시간 day, 금액 억원, 단가 만원/t

/** 강종군: RB 철근, CQ 일반강, HS 고강도구조용, LP 라인파이프, IF 극저탄소 */
export type Family = 'RB' | 'CQ' | 'HS' | 'LP' | 'IF';
export type FlatFamily = 'CQ' | 'HS' | 'LP' | 'IF';

export type RawMat = 'ore' | 'pellet' | 'drpellet' | 'coal' | 'pci' | 'flux' | 'scrap' | 'alloy' | 'zinc';
export type SemiMat =
  | 'sinter'
  | 'coke'
  | 'hotmetal'
  | 'pigiron'
  | 'dri'
  | 'raw_bof'
  | 'raw_eaf'
  | 'slag'
  | 'billet'
  | `steel_${Family}`
  | `slab_${FlatFamily}`;
export type ProductMat =
  | 'rebar'
  | `hrc_${FlatFamily}`
  | 'plate_CQ'
  | 'plate_HS'
  | 'plate_LP'
  | 'crc_CQ'
  | 'crc_IF'
  | 'gi_CQ'
  | 'gi_IF';
export type Mat = RawMat | SemiMat | ProductMat;

/** 재고에 붙는 품질·성분 속성. 투입 시 질량가중 평균으로 섞인다. */
export type Attr = Record<string, number>;

export type FacType =
  | 'port'
  | 'yard'
  | 'scrapyard'
  | 'warehouse'
  | 'sinter'
  | 'coke'
  | 'bf1'
  | 'bf2'
  | 'dri'
  | 'bof'
  | 'eaf'
  | 'lf'
  | 'rh'
  | 'ccm_b'
  | 'ccm_s'
  | 'barmill'
  | 'hsm'
  | 'plate'
  | 'crm'
  | 'cgl'
  | 'substation'
  | 'asu'
  | 'power'
  | 'electrolyser'
  | 'ccus'
  | 'office'
  | 'rnd'
  | 'maint'
  | 'safety'
  | 'canteen'
  | 'tree1'
  | 'tree2'
  | 'tree3'
  | 'garden'
  | 'fountain'
  | 'monument';

export type Category = 'raw' | 'iron' | 'steel' | 'roll' | 'util' | 'support' | 'scenery';

export interface ParamDef {
  id: string;
  name: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  def: number;
  /** 조업 요령 한 줄 설명 */
  tip: string;
  /** 이 기술/업그레이드가 있어야 조절 가능 */
  needUpgrade?: string;
  needTech?: string;
  /** 강종별 작업표준이면 강종군 */
  family?: FlatFamily;
}

export interface UpgradeDef {
  id: string;
  name: string;
  cost: number; // 억원
  days: number;
  tech?: string;
  desc: string;
}

export interface FacDef {
  id: FacType;
  name: string;
  en: string;
  cat: Category;
  size: [number, number];
  cost: number;
  days: number;
  fixed: number; // 설비 고정비 억원/일(이 가운데 35%가 보험·용역비로 잡힌다)
  staff: number;
  cap: number;
  capUnit: string;
  desc: string;
  params: ParamDef[];
  upgrades: UpgradeDef[];
  tech?: string;
  coastal?: boolean;
  process?: boolean; // 생산 설비 여부(고장·정비 대상)
  /** 환경부하: 비산먼지, 가스상(SOx·NOx), 소음 (최대부하 기준 상대지수) */
  env?: { dust: number; gas: number; noise: number };
  /** 조경물의 녹지 점수 */
  green?: number;
  height: number; // 렌더러·픽킹용 대략 높이(타일 단위)
}

export type FacState = 'building' | 'run' | 'broken' | 'maint' | 'reline';

export interface Facility {
  id: number;
  type: FacType;
  x: number;
  y: number;
  rot: 0 | 1 | 2 | 3;
  state: FacState;
  enabled: boolean;
  left: number; // 건설/정비/수리 잔여일
  repairTeam: boolean;
  params: Record<string, number>;
  upgrades: string[];
  upgrading: { id: string; left: number } | null;
  cond: number; // 설비 상태 0..100
  lining: number; // 고로 노체수명 0..100
  heat: number; // 고로 노열 0..100
  util: number; // 가동률 EMA 0..1
  rate: number; // 생산속도 EMA t/d
  limit: string; // 제약 요인 코드
  connected: boolean;
  maintEvery: number; // 정기수리 주기(일), 0=미실시
  sinceMaint: number;
  total: number; // 누적 생산 t
  day0: number; // 준공일
  capex: number;
  kpi: Record<string, number>;
  derate: number; // 돌발상황으로 인한 일시 능력저하 0..1
  derateLeft: number;
  utilHist: number[];
}

export interface Order {
  id: number;
  customer: string;
  mat: ProductMat;
  family: Family;
  qty: number;
  done: number;
  price: number; // 만원/t
  minQ: number;
  day: number; // 제시일
  due: number; // 납기일
  ld: number; // 지체상금 %/일
  ldCap: number; // 지체상금 한도 %
  status: 'offer' | 'active' | 'done' | 'late' | 'failed' | 'declined' | 'expired';
  concession: boolean; // 특채(할인) 출하 허용
  block: string; // 출하 불가 사유
  penalty: number; // 누적 지체상금 억원
  note: string;
}

export interface Shipment {
  mat: RawMat;
  qty: number;
  eta: number;
  price: number;
}

export interface NewsItem {
  day: number;
  kind: 'info' | 'good' | 'warn' | 'bad' | 'market' | 'tech' | 'order';
  text: string;
  fac?: number;
}

export type CostKey =
  | 'raw'
  | 'energy'
  | 'labor'
  | 'maint'
  | 'logistics'
  | 'other'
  | 'carbon'
  | 'rnd'
  | 'penalty';
export type RevKey = 'long' | 'hrc' | 'plate' | 'crc' | 'gi' | 'semi' | 'byprod';

export interface Ledger {
  rev: Record<RevKey, number>;
  cost: Record<CostKey, number>;
  dep: number;
  interest: number;
  capex: number;
  /** 원료 매입 현금지출 */
  purchase: number;
  crude: number; // 조강생산 t
  sold: number; // 제품판매 t
  co2: number; // 총배출 t (scope1+2)
  co2s2: number;
  kwh: number; // 사용전력 MWh
  gen: number; // 자가발전 MWh
}

export interface MonthRecord {
  m: number; // 시작월 기준 경과월
  cash: number;
  loan: number;
  rev: number;
  ebitda: number;
  op: number;
  net: number;
  crude: number;
  sold: number;
  co2: number;
  rating: number;
  led: Ledger;
}

export interface MarketState {
  price: Record<string, number>;
  base: Record<string, number>;
  mult: Record<string, { v: number; left: number }>;
  glut: Record<string, number>;
  hist: Record<string, number[]>;
  cycle: number;
  phase: number;
}

export interface ActiveIncident {
  id: string;
  fac: number | null;
  day: number;
}

export interface SimState {
  v: number;
  scenario: string;
  seed: number;
  rng: number;
  t: number; // 경과일(실수)
  startYear: number;
  cash: number;
  loan: number;
  credit: number;
  rate: number; // 연이자율
  road: number[]; // 도로 타일 index
  trees: number[]; // 자연 수목 타일
  facs: Facility[];
  nextFac: number;
  stock: Record<string, number>;
  avg: Record<string, number>; // 평균 취득단가 만원/t
  attr: Record<string, Attr>;
  buy: Record<string, { days: number; auto: boolean }>;
  scrapGrade: number; // 0 일반, 1 혼합, 2 고급
  ships: Shipment[];
  autoSell: Record<string, boolean>;
  market: MarketState;
  orders: Order[];
  nextOrder: number;
  plan: { auto: boolean; share: Record<Family, number> };
  staff: { mech: number; res: number; safety: number; env: number };
  tech: string[];
  techNow: string | null;
  techPts: Record<string, number>;
  techFund: number; // 0..3
  know: Record<string, number>; // 학습 기록
  led: Ledger; // 당월
  ytd: Ledger;
  months: MonthRecord[];
  totals: { crude: number; sold: number; rev: number; op: number; co2: number; mats: Record<string, number> };
  rating: { total: number; cust: number; env: number; safe: number; tech: number; fin: number };
  trust: number; // 고객 신뢰 0..100
  envScore: number;
  safeScore: number;
  morale: number;
  en: EnergyState;
  carbon: {
    on: boolean;
    price: number;
    freePerT: number;
    debt: number;
    drift: number;
    /** 무상할당이 해마다 줄어드는 비율 */
    cut?: number;
    /** 고로 제철소의 탄소비용이 철강값에 옮겨 붙는 비율 */
    pass?: number;
    /** 배출이 0일 때 받는 저탄소강 웃돈(만원/t) */
    prem?: number;
    /** 지금 내 제품이 받는 저탄소강 웃돈(만원/t) */
    bonus?: number;
  };
  news: NewsItem[];
  incident: ActiveIncident | null;
  incCool: number;
  incCount: Record<string, number>;
  incRight: number;
  incTotal: number;
  tut: number; // 튜토리얼 단계, -1 = 없음
  goalsDone: string[];
  won: number; // 0 진행중, 1 달성, -1 실패
  negDays: number;
  flags: Record<string, number>;
  flows: Record<string, number>;
}

export interface EnergyState {
  bfg: number; // GJ/d 발생
  cog: number;
  ldg: number;
  low: number; // 저열량 수요
  high: number; // 고열량 수요
  ng: number; // NG 구매 GJ/d
  toPower: number;
  flare: number;
  demand: number; // MW 사용
  gen: number; // MW 자가발전
  grid: number; // MW 수전
  gridCap: number;
  o2: number; // kNm³/d 사용
  o2Cap: number;
  h2: number; // t/d 사용
  h2Cap: number;
  powerF: number; // 전력 충족률
  o2F: number;
  co2: number; // t/d
  co2s2: number;
  captured: number;
}
