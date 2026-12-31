// 재료·강종 정의
import type { Family, FlatFamily, Mat, ProductMat, RawMat, RevKey } from './types';

export const FAMILIES: Family[] = ['RB', 'CQ', 'HS', 'LP', 'IF'];
export const FLAT: FlatFamily[] = ['CQ', 'HS', 'LP', 'IF'];

export interface FamilyInfo {
  id: Family;
  name: string;
  short: string;
  color: string;
  use: string;
  /** 성분 상한(wt%, N·H는 ppm) - 게임용 대표 사양 */
  spec: { P: number; S: number; Cu: number; N: number; C?: number; H?: number };
  needLF: boolean;
  needRH: boolean;
  /** 합금철 원단위 kg/t */
  alloy: number;
}

export const FAMILY: Record<Family, FamilyInfo> = {
  RB: {
    id: 'RB',
    name: '철근용강',
    short: '철근',
    color: '#f2a600',
    use: '건설용 철근(SD400·SD500)',
    spec: { P: 0.045, S: 0.045, Cu: 0.4, N: 130 },
    needLF: false,
    needRH: false,
    alloy: 13,
  },
  CQ: {
    id: 'CQ',
    name: '일반강',
    short: '일반',
    color: '#257de0',
    use: '일반구조용 열연·건재용 냉연/도금',
    spec: { P: 0.03, S: 0.025, Cu: 0.15, N: 100 },
    needLF: false,
    needRH: false,
    alloy: 7,
  },
  HS: {
    id: 'HS',
    name: '고강도 구조용강',
    short: '고강도',
    color: '#f47230',
    use: '조선용 후판·고강도 열연',
    spec: { P: 0.02, S: 0.008, Cu: 0.15, N: 70 },
    needLF: true,
    needRH: false,
    alloy: 18,
  },
  LP: {
    id: 'LP',
    name: '라인파이프강',
    short: 'API',
    color: '#6a4ce2',
    use: '송유관·가스관용 열연/후판(API X70급)',
    spec: { P: 0.01, S: 0.002, Cu: 0.12, N: 50, H: 2 },
    needLF: true,
    needRH: true,
    alloy: 24,
  },
  IF: {
    id: 'IF',
    name: '극저탄소강(IF)',
    short: 'IF',
    color: '#00b894',
    use: '자동차 외판용 냉연·도금',
    spec: { P: 0.015, S: 0.01, Cu: 0.04, N: 40, C: 0.003 },
    needLF: false,
    needRH: true,
    alloy: 9,
  },
};

export type StoreGroup =
  | 'bulk' // 원료야드
  | 'scrap' // 스크랩야드
  | 'bin' // 설비 부속 빈(부원료·합금철·아연)
  | 'semi' // 설비별 중간재고
  | 'liquid' // 용선·용강
  | 'cast' // 슬래브·빌릿 야드
  | 'product'; // 제품창고

export interface MatInfo {
  id: Mat;
  name: string;
  group: StoreGroup;
  color: string;
  rev?: RevKey;
  family?: Family;
}

const M: MatInfo[] = [
  { id: 'ore', name: '분철광석', group: 'bulk', color: '#8c4a35' },
  { id: 'pellet', name: '펠릿·괴광', group: 'bulk', color: '#6d5560' },
  { id: 'drpellet', name: 'DR급 펠릿', group: 'bulk', color: '#5a4a6b' },
  { id: 'coal', name: '원료탄', group: 'bulk', color: '#2c2f33' },
  { id: 'pci', name: 'PCI탄', group: 'bulk', color: '#43474d' },
  { id: 'flux', name: '부원료(석회석)', group: 'bin', color: '#cfcabb' },
  { id: 'scrap', name: '철스크랩', group: 'scrap', color: '#8b8f94' },
  { id: 'alloy', name: '합금철', group: 'bin', color: '#6f7a86' },
  { id: 'zinc', name: '아연', group: 'bin', color: '#b9c6cf' },
  { id: 'sinter', name: '소결광', group: 'semi', color: '#7a4b3a' },
  { id: 'coke', name: '코크스', group: 'semi', color: '#54585e' },
  { id: 'hotmetal', name: '용선', group: 'liquid', color: '#ff7a1f' },
  { id: 'pigiron', name: '냉선(형선)', group: 'semi', color: '#5d6066', rev: 'semi' },
  { id: 'dri', name: '직접환원철(DRI)', group: 'semi', color: '#4c5257', rev: 'semi' },
  { id: 'raw_bof', name: '전로 용강', group: 'liquid', color: '#ffb347' },
  { id: 'raw_eaf', name: '전기로 용강', group: 'liquid', color: '#ffb347' },
  { id: 'slag', name: '슬래그', group: 'semi', color: '#a7a18d', rev: 'byprod' },
  { id: 'billet', name: '빌릿', group: 'cast', color: '#d86a35', rev: 'semi', family: 'RB' },
  { id: 'rebar', name: '철근', group: 'product', color: '#8a6a4f', rev: 'long', family: 'RB' },
];
for (const f of FAMILIES) {
  M.push({ id: `steel_${f}`, name: `용강·${FAMILY[f].short}`, group: 'liquid', color: '#ffd27a', family: f });
}
for (const f of FLAT) {
  M.push({ id: `slab_${f}`, name: `슬래브·${FAMILY[f].short}`, group: 'cast', color: '#d8763f', rev: 'semi', family: f });
  M.push({ id: `hrc_${f}`, name: `열연코일·${FAMILY[f].short}`, group: 'product', color: '#6a7683', rev: 'hrc', family: f });
}
for (const f of ['CQ', 'HS', 'LP'] as const) {
  M.push({ id: `plate_${f}`, name: `후판·${FAMILY[f].short}`, group: 'product', color: '#77808a', rev: 'plate', family: f });
}
for (const f of ['CQ', 'IF'] as const) {
  M.push({ id: `crc_${f}`, name: `냉연코일·${FAMILY[f].short}`, group: 'product', color: '#a9b6c2', rev: 'crc', family: f });
  M.push({ id: `gi_${f}`, name: `도금코일·${FAMILY[f].short}`, group: 'product', color: '#c9d6df', rev: 'gi', family: f });
}

export const MATS = M;
export const MAT: Record<string, MatInfo> = Object.fromEntries(M.map((m) => [m.id, m]));
export const RAWS: RawMat[] = ['ore', 'pellet', 'drpellet', 'coal', 'pci', 'flux', 'scrap', 'alloy', 'zinc'];
export const PRODUCTS: ProductMat[] = M.filter((m) => m.group === 'product').map((m) => m.id as ProductMat);
/** 스팟 판매가 가능한 중간재 */
export const SEMI_SALE: Mat[] = ['pigiron', 'billet', 'slab_CQ', 'slab_HS', 'slab_LP', 'slab_IF', 'dri'];

/**
 * 게임 기준단가 (만원/t, 전력 만원/MWh, 천연가스 만원/GJ, 수소 만원/t, 배출권 만원/tCO2)
 * 2026년 공개 시세를 참고해 잡은 게임용 값이다. 근거는 docs/REFERENCE_DATA.md 참조.
 */
export const BASE_PRICE: Record<string, number> = {
  ore: 14.5,
  pellet: 20,
  drpellet: 23,
  coal: 29,
  pci: 20,
  flux: 4.5,
  scrap: 43,
  alloy: 175,
  zinc: 410,
  power: 16.5,
  gas: 1.5,
  h2: 650,
  co2: 3,
  // 반제품
  pigiron: 52,
  dri: 50,
  billet: 66,
  slab_CQ: 68,
  slab_HS: 74,
  slab_LP: 84,
  slab_IF: 78,
  slag: 1.8,
  // 제품
  rebar: 81,
  hrc_CQ: 90,
  hrc_HS: 98,
  hrc_LP: 117,
  hrc_IF: 99,
  plate_CQ: 94,
  plate_HS: 106,
  plate_LP: 130,
  crc_CQ: 103,
  crc_IF: 121,
  gi_CQ: 115,
  gi_IF: 139,
};

/** 스팟 시장 소화능력 t/d: 이보다 많이 팔면 내 판매가격이 떨어진다 */
export const DEPTH: Record<string, number> = {
  pigiron: 2500,
  dri: 1500,
  billet: 3500,
  slab_CQ: 9000,
  slab_HS: 1500,
  slab_LP: 600,
  slab_IF: 900,
  rebar: 4200,
  hrc_CQ: 9500,
  hrc_HS: 2200,
  hrc_LP: 900,
  hrc_IF: 1500,
  plate_CQ: 3000,
  plate_HS: 2200,
  plate_LP: 700,
  crc_CQ: 3600,
  crc_IF: 2000,
  gi_CQ: 2400,
  gi_IF: 1800,
};

/** 철스크랩 등급: 혼입 Cu(%)와 가격 가산 */
export const SCRAP_GRADES = [
  { name: '일반(노폐·중량 혼합)', cu: 0.3, add: 0, yld: 0.905, desc: '노폐스크랩 위주. Cu·Sn 등 혼입원소(tramp)가 많아 철근용으로 적합' },
  { name: '혼합(중량 + 생철)', cu: 0.16, add: 3, yld: 0.92, desc: '가공스크랩을 섞어 혼입원소를 낮춘 배합' },
  { name: '고급(생철·신다찌)', cu: 0.07, add: 7, yld: 0.935, desc: '공장발생 가공스크랩 위주. 판재류 전기로 조업에 필요' },
];
