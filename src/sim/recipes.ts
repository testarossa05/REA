// 공정 모델: 조업변수 → 원단위·생산능력·품질·위험도
// 모든 값은 "주 생산물 1t당" 기준이다. 순수 함수로 유지해 단위 테스트로 검증한다.
import { DEF } from './facilities';
import { SCRAP_GRADES } from './materials';
import type { Attr, FacType, Facility, Family, FlatFamily, Mat } from './types';

export interface Recipe {
  cap: number; // t/d
  in: Record<string, number>;
  out: Record<string, number>;
  kwh: number; // kWh/t
  low: number; // 저열량 가스 수요 GJ/t (고로가스로 충당 가능)
  high: number; // 고열량 가스 수요 GJ/t (COG·LDG·NG 필요)
  ng: number; // 천연가스 직접사용 GJ/t
  o2: number; // Nm³/t
  h2: number; // kg/t
  bfg: number; // 부생가스 발생 GJ/t
  cog: number;
  ldg: number;
  gen: number; // 폐열·압력 회수 발전 kWh/t
  co2: number; // 직접배출 t/t (탄소수지 기준)
  vc: number; // 기타 변동비 만원/t
  attr: Record<string, Attr>;
  kpi: Record<string, number>;
  stress: number; // 설비 마모 배수
  risk: number; // 돌발상황 위험 배수
}

export interface Ctx {
  attr(m: Mat): Attr;
  stock(m: Mat): number;
  tech(id: string): boolean;
  scrapGrade: number;
  /** 용선 이송 중 온도강하 ℃ */
  hmDrop(f: Facility): number;
  /** 주편 장입온도 ℃ (열편장입 시) */
  chargeT(f: Facility): number;
  /** 강종 혼합비 (합 = 1) */
  mix(f: Facility): Partial<Record<Family, number>>;
  /** 원료 단가 만원/t */
  price(id: string): number;
}

export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
/** 적정구간 점수: [a,b] 안이면 1, 벗어나면 폭 w로 완만하게 감소 */
export const win = (x: number, a: number, b: number, w: number) =>
  x < a ? Math.exp(-(((a - x) / w) ** 2)) : x > b ? Math.exp(-(((x - b) / w) ** 2)) : 1;

export const has = (f: Facility, id: string) => f.upgrades.includes(id);

/** 공정식 밖에서 쓰는 기술 계수. 시뮬레이션과 「포트폴리오」 창이 같은 값을 본다 */
export const COEF = {
  bag: 0.4, // 비산먼지
  dome: 0.15, // 비산먼지
  scr: 0.35, // SOx·NOx
  steam: 0.37, // 부생가스 발전효율
  gtcc: 0.46,
  slag: 0.25, // 급랭하지 않은 슬래그 단가 만원/t
  l2: 0.98, // 기타 변동비
  pdm: 0.6, // 돌발고장
  ai: 0.75, // 돌발상황
};

const blank = (): Recipe => ({
  cap: 0,
  in: {},
  out: {},
  kwh: 0,
  low: 0,
  high: 0,
  ng: 0,
  o2: 0,
  h2: 0,
  bfg: 0,
  cog: 0,
  ldg: 0,
  gen: 0,
  co2: 0,
  vc: 0,
  attr: {},
  kpi: {},
  stress: 1,
  risk: 1,
});

/** 설비 상태가 나빠지면 능력이 떨어진다 (80 이상 100%, 30 이하 75%) */
export const condF = (c: number) => clamp(0.75 + (c - 30) * 0.005, 0.75, 1);

/** 강종별 압연 적정구간 */
export const HSM_WIN: Record<FlatFamily, { fdt: [number, number]; ct: [number, number] }> = {
  CQ: { fdt: [850, 900], ct: [560, 650] },
  HS: { fdt: [830, 880], ct: [520, 600] },
  LP: { fdt: [780, 840], ct: [480, 580] },
  IF: { fdt: [900, 935], ct: [650, 720] },
};
export const PLATE_WIN: Record<'CQ' | 'HS' | 'LP', { fdt: [number, number]; acc: [number, number] | null }> = {
  CQ: { fdt: [850, 940], acc: null },
  HS: { fdt: [780, 850], acc: [8, 15] },
  LP: { fdt: [750, 820], acc: [15, 25] },
};
export const CRM_WIN: Record<'CQ' | 'IF', { red: [number, number]; ann: [number, number] }> = {
  CQ: { red: [55, 75], ann: [680, 760] },
  IF: { red: [72, 82], ann: [790, 850] },
};

// ─────────────────────────── 제선 ───────────────────────────

export function sinter(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const { basicity: B, breeze: br, speed: sp } = f.params;
  const q = 100 * (0.45 * win(B, 1.8, 2.1, 0.35) + 0.35 * win(br, 48, 54, 8) + 0.2 * win(sp, 60, 100, 18)) * (0.9 + 0.001 * f.cond);
  const yieldF = 0.85 + 0.15 * win(br, 48, 56, 9);
  r.cap = DEF.sinter.cap * (sp / 95) * yieldF * condF(f.cond);
  const flux = 0.03 + 0.05 * (B - 0.2);
  r.in = { ore: 0.92, flux, coke: br / 1000 };
  r.out = { sinter: 1 };
  r.kwh = 40 + (has(f, 'bag') ? 4 : 0) + (has(f, 'scr') ? 5 : 0);
  r.high = 0.07;
  r.co2 = (br / 1000) * 3.1 + flux * 0.42;
  r.vc = 0.9 + (has(f, 'scr') ? 0.15 : 0);
  r.attr.sinter = { q };
  r.stress = 1 + Math.max(0, sp - 100) * 0.03;
  r.kpi = { sinterQ: q, sinterProd: r.cap / 330, fluxKg: flux * 1000, breeze: br };
  void c;
  return r;
}

export function coke(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const { hard, time } = f.params;
  const cdq = has(f, 'cdq');
  const csr = clamp(48 + 0.26 * hard + 3 * win(time, 19, 24, 2) + (cdq ? 2 : 0) - (100 - f.cond) * 0.04, 45, 76);
  r.cap = DEF.coke.cap * (19 / time) * condF(f.cond);
  r.in = { coal: 1.32 };
  r.out = { coke: 1 };
  r.kwh = 35 + (cdq ? 15 : 0) + (has(f, 'bag') ? 3 : 0);
  r.gen = cdq ? 140 : 0;
  r.low = 3.3;
  r.cog = 7.6; // ≈ 425 Nm³/t × 17.9 MJ/Nm³
  r.co2 = 0.53;
  // 강점탄 비율에 따른 배합단가 차이, 타르·조경유 판매수입 차감
  r.vc = 2.0 + 1.32 * c.price('coal') * 0.32 * ((hard - 60) / 100) - 2.0;
  r.attr.coke = { q: csr };
  r.stress = 1 + Math.max(0, 18 - time) * 0.45;
  r.kpi = { csr, cokeYield: 100 / 1.32, cogNm3: 425 };
  return r;
}

export const BF_VOL: Partial<Record<FacType, number>> = { bf1: 2500, bf2: 5000 };

export function bf(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const V = BF_VOL[f.type] ?? 2500;
  const { blast, temp, o2, pellet } = f.params;
  // 미분탄은 하루치 재고가 안 되면 있는 만큼만 분다. 재고가 없으면 전량 코크스 조업으로 돌아간다
  const want = has(f, 'pci') ? f.params.pci : 0;
  const pci = want > 0 ? want * Math.min(1, c.stock('pci') / ((want / 1000) * V * 2.28)) : 0;
  const SQ = c.attr('sinter').q ?? 85;
  const CSR = c.attr('coke').q ?? 65;
  const bell = has(f, 'bell');
  const csrNeed = V >= 4000 ? 68 : 64; // 대형일수록 높은 열간강도가 필요

  // 이론연소온도(RAFT) 경험식: 열풍온도↑ 산소부화↑ → 상승, 습분·미분탄 → 하강
  const RAFT = 1489 + 0.82 * temp - 5.705 * 15 + 52.8 * o2 - 18.1 * ((pci / 1267) * 100);

  const stab = clamp(
    100 -
      45 * (1 - win(RAFT, 2080, 2320, 130)) -
      Math.max(0, pci - 175) * 0.32 * (1 - o2 / 10) -
      Math.max(0, csrNeed - CSR) * 2.2 -
      Math.max(0, 80 - SQ) * 0.7 -
      Math.max(0, blast - 100) * 1.5 -
      Math.max(0, pellet - 42) * 0.8 -
      (100 - f.cond) * 0.22 -
      (100 - f.lining) * 0.12 +
      (bell ? 6 : 0) +
      (c.tech('t_ai') ? 8 : 0),
    5,
    100,
  );

  const rr = 0.9 - 0.0014 * Math.max(0, pci - 150) * (1 - Math.min(1, o2 / 5) * 0.6); // 코크스 치환율
  const cokeKg = Math.max(
    235,
    490 -
      0.15 * (temp - 1100) -
      rr * pci +
      0.6 * (90 - SQ) +
      (CSR < 66 ? 1.4 * (66 - CSR) : -0.7 * Math.min(8, CSR - 66)) -
      0.5 * (pellet - 20) -
      (bell ? 12 : 0) +
      Math.max(0, 85 - stab) * 0.6 +
      (100 - f.heat) * 0.5,
  );
  const fuel = cokeKg + pci;
  const burden = 1.62 - 0.0018 * (pellet - 20);
  const prod =
    2.28 * (blast / 100) * (1 + 0.032 * o2) * (0.88 + 0.0012 * SQ) * (1 + 0.0015 * (pellet - 20)) * (0.75 + 0.0025 * stab);
  r.cap = V * prod * condF(f.cond) * (0.5 + 0.005 * f.heat);

  r.in = { sinter: burden * (1 - pellet / 100), pellet: (burden * pellet) / 100, coke: cokeKg / 1000, flux: 0.012 };
  if (pci > 0) r.in.pci = pci / 1000;
  const slag = 0.295 - 0.0017 * (pellet - 20);
  r.out = { hotmetal: 1, slag };
  r.kwh = 105;
  r.gen = has(f, 'trt') ? 35 : 0;
  r.low = (1.75 * (temp - 150)) / 1000; // 열풍로
  r.o2 = 12.5 * o2;
  r.bfg = (5.1 * fuel) / 495;
  r.co2 = (cokeKg / 1000) * 3.19 + (pci / 1000) * 2.93 - 0.165 + 0.012 * 0.42;
  r.vc = 1.2;
  const Si = clamp(0.45 + (RAFT - 2200) / 1200, 0.25, 0.95);
  r.attr.hotmetal = { Si, S: 0.034 + 0.00004 * Math.max(0, fuel - 470), P: 0.105, T: clamp(1500 + (RAFT - 2200) * 0.06 - (100 - f.heat) * 0.8, 1400, 1530) };
  r.stress = (1 + Math.max(0, blast - 100) * 0.05) * (1 + Math.max(0, 80 - stab) * 0.012);
  r.risk = 1 + Math.max(0, 85 - stab) * 0.09;
  r.kpi = { cokeRate: cokeKg, pciRate: pci, fuelRate: fuel, raft: RAFT, bfProd: r.cap / V, stab, slagKg: slag * 1000, hmSi: Si, hmT: r.attr.hotmetal.T };
  return r;
}

export function dri(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const h = has(f, 'h2') ? f.params.h2 / 100 : 0;
  const met = f.params.met;
  r.cap = DEF.dri.cap * (1 - (met - 94) * 0.045) * condF(f.cond) * (1 - 0.06 * h);
  r.in = { drpellet: 1.42 };
  r.out = { dri: 1 };
  r.ng = 10.0 * (1 - h);
  r.h2 = 54 * h;
  r.kwh = 100 + 620 * h; // 수소는 흡열환원이므로 가스 가열을 전기로 보충
  const C = 2.0 * (1 - h);
  r.co2 = Math.max(0.01, r.ng * 0.0561 - (C / 100) * 3.667);
  r.vc = 1.7;
  r.attr.dri = { met, C, q: met };
  r.stress = 1 + Math.max(0, met - 95) * 0.2;
  r.kpi = { met, driC: C, ngGJ: r.ng, h2kg: r.h2 };
  void c;
  return r;
}

// ─────────────────────────── 제강 ───────────────────────────

export function bof(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const { scrap, tap, lime } = f.params;
  const hmA = c.attr('hotmetal');
  const g = SCRAP_GRADES[c.scrapGrade];
  const combi = has(f, 'combi');
  const hmpt = has(f, 'hmpt');
  const hmT = (hmA.T ?? 1500) - 95 - c.hmDrop(f) - (hmpt ? 25 : 0);
  const Si = (hmA.Si ?? 0.45) * (hmpt ? 0.55 : 1);
  // 열수지로 정해지는 스크랩 한계
  const maxScrap = clamp(22 + 13 * (Si - 0.45) + 0.05 * (hmT - 1360) - 0.06 * (tap - 1655) + (combi ? 1 : 0), 5, 34);
  const lack = Math.max(0, scrap - maxScrap);
  const metallic = 1.088 + 0.0007 * (lime - 45) + 0.00012 * (tap - 1655) - (combi ? 0.008 : 0) + lack * 0.0012;
  const hm = metallic * (1 - scrap / 100);
  const sc = (metallic * scrap) / 100;
  const ttt = 37 + lack * 1.3 + Math.max(0, lime - 58) * 0.12;
  r.cap = ((300 * 1440) / ttt) * 0.92 * condF(f.cond);
  r.in = { hotmetal: hm, scrap: sc, flux: lime / 1000 };
  r.out = { raw_bof: 1, slag: 0.075 + lime * 0.0008 };
  r.o2 = 53 * hm + lack * 1.5;
  r.kwh = 28 + (has(f, 'bag') ? 5 : 0) + (hmpt ? 4 : 0);
  r.ldg = has(f, 'ldg') ? 0.82 * hm : 0;
  r.co2 = hm * 0.165 + (lime / 1000) * 0.05 + lack * 0.012 - 0.002;
  r.vc = 1.9 + (lime / 1000) * 8 + lack * 0.28 + (hmpt ? 0.75 : 0) + (combi ? 0.1 : 0);
  const Phm = (hmA.P ?? 0.105) * (hmpt ? 0.33 : 1);
  const Shm = (hmA.S ?? 0.035) * (hmpt ? 0.12 : 1);
  const P = Phm * 0.155 * Math.exp(-(lime - 45) / 38) * Math.exp((tap - 1655) / 75) * (combi ? 0.8 : 1);
  const S = Shm * hm * 0.62 + sc * 0.012;
  r.attr.raw_bof = {
    P: clamp(P, 0.003, 0.05),
    S: clamp(S, 0.0015, 0.05),
    Cu: 0.006 + g.cu * sc,
    N: 27 + 0.35 * scrap,
    C: 0.04,
    H: 4,
    T: tap,
    q: clamp(100 - lack * 3 - Math.max(0, tap - 1680) * 0.4, 40, 100),
  };
  r.stress = 1 + Math.max(0, tap - 1665) * 0.025 + lack * 0.05;
  r.risk = 1 + Math.max(0, (hmA.Si ?? 0.45) - 0.65) * 4 * (hmpt ? 0.3 : 1) + lack * 0.12;
  r.kpi = { scrapMax: maxScrap, heatLack: lack, hmCharge: hm * 1000, ttt, hmTin: hmT, bofO2: r.o2, endP: P, endS: S, lime };
  return r;
}

export function eaf(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const g = SCRAP_GRADES[c.scrapGrade];
  const { power, o2 } = f.params;
  let d = f.params.dri / 100;
  let h = f.params.hm / 100;
  if (d + h > 1) {
    const s = d + h;
    d /= s;
    h /= s;
  }
  const s = 1 - d - h;
  const useHM = c.stock('hotmetal') > 300;
  const met = c.attr('dri').met ?? 94;
  const yS = g.yld - 0.0006 * (o2 - 32) - Math.max(0, o2 - 42) * 0.0025;
  const yD = 0.88 + (met - 94) * 0.006;
  const charge = 1 / (s * yS + d * yD + h * 0.94);
  const hot = has(f, 'hotdri') ? 120 * d : 0;
  const kwh =
    392 +
    d * (135 - (met - 94) * 8) -
    h * (useHM ? 330 : 120) -
    3.3 * (o2 - 32) -
    (has(f, 'preheat') ? 60 * s : 0) -
    hot +
    (100 - f.cond) * 0.5;
  const ttt = 48 * (95 / power) * (0.35 + (0.65 * kwh) / 392);
  r.cap = ((130 * 1440) / ttt) * 0.92 * condF(f.cond);
  r.in = { flux: 0.045 + d * 0.015 };
  if (s > 0.001) r.in.scrap = charge * s;
  if (d > 0.001) r.in.dri = charge * d;
  if (h > 0.001) r.in[useHM ? 'hotmetal' : 'pigiron'] = charge * h;
  r.out = { raw_eaf: 1, slag: 0.12 + d * 0.09 };
  r.kwh = kwh + 25 + (has(f, 'bag') ? 6 : 0);
  r.o2 = o2;
  r.ng = 0.12;
  const electrode = 1.25 * (power / 95) ** 1.6 * (kwh / 392);
  const driC = (c.attr('dri').C ?? 2) / 100;
  r.co2 = 0.055 + electrode * 0.0037 + h * charge * 0.16 + d * charge * driC * 3.4;
  r.vc = 1.5 + electrode * 0.62 + (0.045 + d * 0.015) * 8 - 0.36;
  r.attr.raw_eaf = {
    P: 0.018 + 0.006 * d + h * 0.006,
    S: clamp(0.038 * s + 0.012 * d + 0.03 * h, 0.01, 0.05),
    Cu: g.cu * charge * s + 0.006 * (d + h),
    N: 82 - 48 * d - 40 * h - (o2 - 32) * 0.3,
    C: 0.07,
    H: 4,
    T: 1640,
    q: clamp(97 - Math.max(0, power - 104) * 0.8, 60, 100),
  };
  r.stress = 1 + Math.max(0, power - 98) * 0.045 + Math.max(0, o2 - 42) * 0.03;
  r.risk = 1 + Math.max(0, power - 100) * 0.08 + Math.max(0, o2 - 44) * 0.06;
  r.kpi = { eafKwh: kwh, ttt, electrode, eafYield: 100 / charge, tapCu: r.attr.raw_eaf.Cu, tapN: r.attr.raw_eaf.N };
  return r;
}

/** LF 처리 후 황 농도(%) */
export const lfS = (S: number, min: number) => Math.max(0.0008, S * Math.exp(-min / 21));
/** RH 처리 후 탄소(%), 수소(ppm), 질소(ppm) */
export const rhC = (min: number) => (13 + 380 * Math.exp(-min / 5.6)) / 10000;
export const rhH = (H: number, min: number) => 0.9 + (H - 0.9) * Math.exp(-min / 9);
export const rhN = (N: number, min: number) => Math.max(18, N * (1 - 0.008 * min));

/** 진행 처리 능력 t/d: 1대, 히트 크기, 처리시간 */
export const treatCap = (heat: number, min: number) => ((heat * 1440) / (min + 10)) * 0.92;

// ─────────────────────────── 연주 ───────────────────────────

function castQ(v: number, vNom: number, sh: number, ems: boolean) {
  const inner = clamp(100 - Math.max(0, sh - 24) * 1.0 - Math.max(0, v / vNom - 0.95) * 42 - (ems ? 0 : 12), 20, 100);
  const surf = clamp(100 - Math.max(0, v / vNom - 1.08) * 60 - Math.max(0, 18 - sh) * 2.4, 20, 100);
  return { inner, surf };
}

export function ccm(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const slab = f.type === 'ccm_s';
  const { speed: v, sh } = f.params;
  const vNom = slab ? 1.4 : 3.0;
  const vMax = (slab ? 1.6 : 3.6) + (has(f, 'hispeed') ? (slab ? 0.35 : 0.6) : 0);
  const { inner, surf } = castQ(v, vNom, sh, has(f, 'ems'));
  const freeze = Math.max(0, 16 - sh);
  r.cap = DEF[f.type].cap * (v / vNom) * condF(f.cond) * (1 - freeze * 0.02);
  const yld = (slab ? 0.976 : 0.972) - Math.max(0, freeze) * 0.002;
  const mix = c.mix(f);
  for (const k of Object.keys(mix) as Family[]) {
    const w = mix[k] ?? 0;
    if (w <= 0) continue;
    const src = `steel_${k}` as Mat;
    const dst = slab ? `slab_${k}` : 'billet';
    r.in[src] = w / yld;
    r.out[dst] = (r.out[dst] ?? 0) + w;
    const a = c.attr(src);
    const { T: _t, ...chem } = a;
    void _t;
    r.attr[dst] = { ...chem, q: 0.35 * (a.q ?? 90) + 0.35 * inner + 0.3 * surf };
  }
  r.kwh = slab ? 14 : 18;
  r.vc = slab ? 0.9 : 1.0;
  r.co2 = 0.001;
  r.stress = 1 + Math.max(0, v - vMax) * (slab ? 3 : 1.2);
  // 브레이크아웃 위험지수: 주조속도와 과열도가 함께 높을 때 급증
  const bo = clamp(Math.exp((v - vMax) / (slab ? 0.13 : 0.32)) * Math.exp((sh - 34) / 14), 0, 40);
  r.risk = 1 + bo * 1.4 + Math.max(0, 15 - sh) * 0.4;
  // 몰드 출구 응고껍질 두께 mm: K√t, 유효 몰드길이 0.8m
  const shell = (slab ? 21 : 25) * Math.sqrt(0.8 / v);
  r.kpi = { castSpeed: v, superheat: sh, innerQ: inner, surfQ: surf, breakout: bo, shell, castYield: yld * 100 };
  return r;
}

// ─────────────────────────── 압연·후처리 ───────────────────────────

export function barmill(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const { rht, quench } = f.params;
  const T0 = c.chargeT(f);
  const mech = 100 * (0.7 * win(quench, 45, 70, 25) + 0.3 * win(rht, 1040, 1150, 50));
  r.cap = DEF.barmill.cap * condF(f.cond) * (rht < 1040 ? 0.94 : 1);
  const yld = 0.968 - Math.max(0, rht - 1130) * 0.00008;
  r.in = { billet: 1 / yld };
  r.out = { rebar: 1 };
  r.high = (1.15 * (rht - T0)) / 1075;
  r.kwh = 82 + Math.max(0, 1090 - rht) * 0.25;
  r.vc = 1.4;
  const a = c.attr('billet');
  r.attr.rebar = { ...a, q: 0.4 * (a.q ?? 85) + 0.6 * mech };
  r.stress = 1 + Math.max(0, 1060 - rht) * 0.012;
  r.risk = 1 + Math.max(0, 1050 - rht) * 0.02;
  r.kpi = { chargeT: T0, reheat: r.high, mechQ: mech, rollYield: yld * 100 };
  return r;
}

export function hsm(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const rht = f.params.rht;
  const T0 = c.chargeT(f);
  const agc = has(f, 'agc');
  const l2 = has(f, 'l2');
  const mix = c.mix(f);
  const yld = 0.973 + (agc ? 0.006 : 0) - Math.max(0, rht - 1225) * 0.00012;
  let mech = 0;
  let coldRisk = 0;
  for (const k of Object.keys(mix) as FlatFamily[]) {
    const w = mix[k] ?? 0;
    if (w <= 0) continue;
    const W = HSM_WIN[k];
    const fdt = l2 ? (W.fdt[0] + W.fdt[1]) / 2 : f.params[`fdt_${k}`];
    const ct = l2 ? (W.ct[0] + W.ct[1]) / 2 : f.params[`ct_${k}`];
    const m = 100 * (0.52 * win(fdt, W.fdt[0], W.fdt[1], 32) + 0.48 * win(ct, W.ct[0], W.ct[1], 55));
    mech += w * m;
    coldRisk += w * Math.max(0, W.fdt[0] - 25 - fdt) * 0.01;
    const src = `slab_${k}`;
    const dst = `hrc_${k}`;
    r.in[src] = w / yld;
    r.out[dst] = w;
    const a = c.attr(src as Mat);
    r.attr[dst] = { ...a, q: clamp(0.42 * (a.q ?? 85) + 0.5 * m + 0.08 * f.cond + (agc ? 3 : 0), 0, 100) };
    r.kpi[`mech_${k}`] = m;
  }
  r.cap = DEF.hsm.cap * condF(f.cond) * (rht < 1160 ? 0.93 : 1);
  r.high = ((1.28 * (rht - T0)) / 1185) * (1 + (100 - f.cond) * 0.0015);
  r.kwh = 95 + Math.max(0, 1195 - rht) * 0.22;
  r.vc = 1.9;
  r.stress = 1 + Math.max(0, 1165 - rht) * 0.01;
  r.risk = 1 + Math.max(0, 1160 - rht) * 0.02 + coldRisk;
  r.kpi = { ...r.kpi, chargeT: T0, reheat: r.high, mechQ: mech, rollYield: yld * 100 };
  return r;
}

export function plate(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const rht = f.params.rht;
  const T0 = c.chargeT(f);
  const acc = has(f, 'acc');
  const mix = c.mix(f);
  const yld = 0.915;
  let mech = 0;
  for (const k of Object.keys(mix) as ('CQ' | 'HS' | 'LP')[]) {
    const w = mix[k] ?? 0;
    if (w <= 0 || !PLATE_WIN[k]) continue;
    const W = PLATE_WIN[k];
    const fw = win(f.params[`fdt_${k}`], W.fdt[0], W.fdt[1], 45);
    const aw = W.acc ? (acc ? win(f.params[`acc_${k}`], W.acc[0], W.acc[1], 6) : 0.25) : 1;
    const rw = win(rht, 1090, 1190, 60);
    const m = 100 * (W.acc ? 0.45 * fw + 0.4 * aw + 0.15 * rw : 0.75 * fw + 0.25 * rw);
    mech += w * m;
    r.in[`slab_${k}`] = w / yld;
    r.out[`plate_${k}`] = w;
    const a = c.attr(`slab_${k}` as Mat);
    r.attr[`plate_${k}`] = { ...a, q: clamp(0.45 * (a.q ?? 85) + 0.47 * m + 0.08 * f.cond, 0, 100) };
    r.kpi[`mech_${k}`] = m;
  }
  r.cap = DEF.plate.cap * condF(f.cond);
  r.high = (1.45 * (rht - T0)) / 1135;
  r.kwh = 78;
  r.vc = 1.9;
  r.stress = 1 + Math.max(0, 1080 - rht) * 0.012;
  r.kpi = { ...r.kpi, chargeT: T0, reheat: r.high, mechQ: mech, rollYield: yld * 100 };
  return r;
}

export function crm(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const cal = has(f, 'cal');
  const agc = has(f, 'agc');
  const yld = 0.945 + (agc ? 0.01 : 0);
  const mix = c.mix(f);
  let mech = 0;
  for (const k of Object.keys(mix) as ('CQ' | 'IF')[]) {
    const w = mix[k] ?? 0;
    if (w <= 0 || !CRM_WIN[k]) continue;
    const W = CRM_WIN[k];
    const m =
      100 *
      (0.45 * win(f.params[`red_${k}`], W.red[0], W.red[1], 9) + 0.55 * win(f.params[`ann_${k}`], W.ann[0], W.ann[1], 35)) *
      (k === 'IF' && !cal ? 0.88 : 1);
    mech += w * m;
    r.in[`hrc_${k}`] = w / yld;
    r.out[`crc_${k}`] = w;
    const a = c.attr(`hrc_${k}` as Mat);
    r.attr[`crc_${k}`] = { ...a, q: clamp(0.42 * (a.q ?? 85) + 0.5 * m + 0.08 * f.cond + (agc ? 3 : 0), 0, 100) };
    r.kpi[`mech_${k}`] = m;
  }
  r.cap = DEF.crm.cap * condF(f.cond);
  r.high = 1.05;
  r.kwh = 170;
  r.vc = 2.6;
  r.kpi = { ...r.kpi, mechQ: mech, rollYield: yld * 100 };
  return r;
}

export function cgl(f: Facility, c: Ctx): Recipe {
  const r = blank();
  const { pot, coat } = f.params;
  const ga = has(f, 'ga');
  const mix = c.mix(f);
  // 평균 판두께 0.8mm(6.28kg/㎡) 기준 아연 원단위, 드로스 손실 8%
  const zn = (coat / 6280) * 1.08 * (1 + Math.max(0, pot - 465) * 0.01);
  const potW = win(pot, 455, 465, 9);
  let mech = 0;
  for (const k of Object.keys(mix) as ('CQ' | 'IF')[]) {
    const w = mix[k] ?? 0;
    if (w <= 0) continue;
    const coatW = k === 'CQ' ? win(coat, 120, 275, 30) : win(coat, 80, 160, 40);
    const m = 100 * (0.6 * potW + 0.4 * coatW) * (k === 'IF' && !ga ? 0.86 : 1);
    mech += w * m;
    r.in[`crc_${k}`] = w * 0.99;
    r.out[`gi_${k}`] = w;
    const a = c.attr(`crc_${k}` as Mat);
    r.attr[`gi_${k}`] = { ...a, q: clamp(0.45 * (a.q ?? 85) + 0.47 * m + 0.08 * f.cond, 0, 100) };
    r.kpi[`mech_${k}`] = m;
  }
  r.in.zinc = zn;
  r.cap = DEF.cgl.cap * condF(f.cond);
  r.high = 0.75 + (ga ? 0.1 : 0);
  r.kwh = 115 + (ga ? 20 : 0);
  r.vc = 1.7;
  r.stress = 1 + Math.max(0, pot - 468) * 0.05;
  r.kpi = { ...r.kpi, znKg: zn * 1000, potT: pot, mechQ: mech };
  return r;
}

export const RECIPE: Partial<Record<FacType, (f: Facility, c: Ctx) => Recipe>> = {
  sinter,
  coke,
  bf1: bf,
  bf2: bf,
  dri,
  bof,
  eaf,
  ccm_b: ccm,
  ccm_s: ccm,
  barmill,
  hsm,
  plate,
  crm,
  cgl,
};

/** 지표 표시 정보: 이름, 단위, 소수점, 참고범위(실조업 대표값) */
export const KPI: Record<string, { name: string; unit: string; d: number; ref?: [number, number]; help?: string }> = {
  sinterQ: { name: '소결광 품질지수', unit: '점', d: 0, ref: [85, 100], help: '낙하강도·저온환원분화를 합친 게임 지수' },
  sinterProd: { name: '소결 생산성', unit: 't/㎡·일', d: 1, ref: [32, 42] },
  fluxKg: { name: '부원료', unit: 'kg/t', d: 0 },
  breeze: { name: '분코크스', unit: 'kg/t', d: 0, ref: [41, 65] },
  csr: { name: '열간강도(CSR)', unit: '%', d: 1, ref: [64, 72] },
  cokeYield: { name: '코크스 회수율', unit: '%', d: 1, ref: [70, 78] },
  cogNm3: { name: 'COG 발생', unit: 'Nm³/t', d: 0, ref: [400, 450] },
  cokeRate: { name: '코크스비', unit: 'kg/t', d: 0, ref: [286, 380] },
  pciRate: { name: '미분탄비', unit: 'kg/t', d: 0, ref: [100, 220] },
  fuelRate: { name: '연료비 합계', unit: 'kg/t', d: 0, ref: [470, 520] },
  raft: { name: '풍구앞 화염온도', unit: '℃', d: 0, ref: [2080, 2320], help: '너무 높으면 걸림(hanging), 너무 낮으면 노열 부족' },
  bfProd: { name: '출선비', unit: 't/㎥·일', d: 2, ref: [2.0, 2.5] },
  stab: { name: '노황 안정도', unit: '점', d: 0, ref: [85, 100] },
  slagKg: { name: '슬래그비', unit: 'kg/t', d: 0, ref: [250, 340] },
  hmSi: { name: '용선 [Si]', unit: '%', d: 2, ref: [0.3, 0.6] },
  hmT: { name: '용선 온도', unit: '℃', d: 0, ref: [1480, 1520] },
  met: { name: '금속화율', unit: '%', d: 1, ref: [92, 95] },
  driC: { name: 'DRI 탄소', unit: '%', d: 1 },
  ngGJ: { name: '천연가스', unit: 'GJ/t', d: 1, ref: [9.8, 10.5] },
  h2kg: { name: '수소', unit: 'kg/t', d: 0 },
  scrapMax: { name: '열수지상 스크랩 한계', unit: '%', d: 1 },
  heatLack: { name: '열 부족분', unit: '%p', d: 1, ref: [0, 0.1] },
  hmCharge: { name: '용선 장입', unit: 'kg/t', d: 0 },
  ttt: { name: 'Tap-to-Tap', unit: '분', d: 0, ref: [32, 48] },
  hmTin: { name: '장입 용선 온도', unit: '℃', d: 0, ref: [1330, 1420] },
  bofO2: { name: '산소', unit: 'Nm³/t', d: 0, ref: [45, 55] },
  endP: { name: '종점 [P]', unit: '%', d: 4 },
  endS: { name: '종점 [S]', unit: '%', d: 4 },
  lime: { name: '생석회', unit: 'kg/t', d: 0 },
  eafKwh: { name: '전기로 전력', unit: 'kWh/t', d: 0, ref: [300, 450] },
  electrode: { name: '전극 소모', unit: 'kg/t', d: 2, ref: [0.7, 1.6] },
  eafYield: { name: '용강 실수율', unit: '%', d: 1, ref: [88, 93] },
  tapCu: { name: '용강 [Cu]', unit: '%', d: 3 },
  tapN: { name: '용강 [N]', unit: 'ppm', d: 0 },
  castSpeed: { name: '주조속도', unit: 'm/분', d: 2 },
  superheat: { name: '과열도', unit: '℃', d: 0, ref: [20, 30] },
  innerQ: { name: '내부품질(편석)', unit: '점', d: 0, ref: [80, 100] },
  surfQ: { name: '표면품질', unit: '점', d: 0, ref: [85, 100] },
  breakout: { name: '브레이크아웃 위험지수', unit: '', d: 2, ref: [0, 0.5] },
  shell: { name: '몰드출구 응고껍질', unit: 'mm', d: 1 },
  castYield: { name: '주편 실수율', unit: '%', d: 1 },
  chargeT: { name: '주편 장입온도', unit: '℃', d: 0 },
  reheat: { name: '가열로 연료', unit: 'GJ/t', d: 2, ref: [0.6, 1.3] },
  mechQ: { name: '재질 적중률', unit: '점', d: 0, ref: [85, 100] },
  rollYield: { name: '압연 실수율', unit: '%', d: 1 },
  mech_CQ: { name: '재질 · 일반강', unit: '점', d: 0, ref: [85, 100] },
  mech_HS: { name: '재질 · 고강도강', unit: '점', d: 0, ref: [85, 100] },
  mech_LP: { name: '재질 · API강', unit: '점', d: 0, ref: [85, 100] },
  mech_IF: { name: '재질 · IF강', unit: '점', d: 0, ref: [85, 100] },
  znKg: { name: '아연 원단위', unit: 'kg/t', d: 1 },
  potT: { name: '도금욕 온도', unit: '℃', d: 0, ref: [455, 465] },
  lfTime: { name: 'LF 처리시간', unit: '분', d: 0 },
  lfLoad: { name: 'LF 부하율', unit: '%', d: 0 },
  lfOutS: { name: '처리 후 [S]', unit: '%', d: 4 },
  rhTime: { name: 'RH 처리시간', unit: '분', d: 0 },
  rhLoad: { name: 'RH 부하율', unit: '%', d: 0 },
  rhC: { name: '처리 후 [C]', unit: 'ppm', d: 0, ref: [10, 30] },
  rhH: { name: '처리 후 [H]', unit: 'ppm', d: 1, ref: [0.8, 2] },
  mw: { name: '현재 전력', unit: 'MW', d: 0 },
  o2use: { name: '산소 공급', unit: 'kNm³/일', d: 0 },
  h2out: { name: '수소 생산', unit: 't/일', d: 0 },
  captured: { name: 'CO₂ 포집', unit: 't/일', d: 0 },
  stockpct: { name: '저장률', unit: '%', d: 0 },
};
