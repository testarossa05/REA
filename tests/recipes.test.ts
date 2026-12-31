// 공정 모델이 공개 기준값 범위 안에서 움직이는지, 물질수지가 맞는지 확인한다.
// 기준값 출처: docs/REFERENCE_DATA.md
import { describe, expect, it } from 'vitest';
import { DEF } from '../src/sim/facilities';
import { BASE_PRICE } from '../src/sim/materials';
import * as R from '../src/sim/recipes';
import type { Ctx } from '../src/sim/recipes';
import { DEFAULT_ATTR } from '../src/sim/sim';
import type { Attr, FacType, Facility, Family } from '../src/sim/types';

function fac(type: FacType, params: Record<string, number> = {}, upgrades: string[] = []): Facility {
  const p: Record<string, number> = {};
  for (const d of DEF[type].params) p[d.id] = d.def;
  return {
    id: 1, type, x: 0, y: 0, rot: 0, state: 'run', enabled: true, left: 0, repairTeam: false,
    params: { ...p, ...params }, upgrades, upgrading: null, cond: 100, lining: 100, heat: 100, util: 1, rate: 0,
    limit: 'ok', connected: true, maintEvery: 0, sinceMaint: 0, total: 0, day0: 0, capex: DEF[type].cost, kpi: {},
    derate: 0, derateLeft: 0, utilHist: [],
  };
}
function ctx(over: Partial<{ attr: Record<string, Attr>; tech: string[]; grade: number; mix: Partial<Record<Family, number>>; charge: number; drop: number; stock: Record<string, number> }> = {}): Ctx {
  return {
    attr: (m) => over.attr?.[m] ?? DEFAULT_ATTR[m] ?? {},
    stock: (m) => over.stock?.[m] ?? (m === 'pci' ? 50000 : 0),
    tech: (id) => (over.tech ?? []).includes(id),
    scrapGrade: over.grade ?? 0,
    hmDrop: () => over.drop ?? 10,
    chargeT: () => over.charge ?? 25,
    mix: () => over.mix ?? { CQ: 1 },
    price: (id) => BASE_PRICE[id] ?? 0,
  };
}
const between = (v: number, a: number, b: number) => {
  expect(v).toBeGreaterThanOrEqual(a);
  expect(v).toBeLessThanOrEqual(b);
};

describe('제선', () => {
  it('고로 기본조업(전코크스)과 PCI 조업의 연료비가 실조업 범위에 있다', () => {
    const base = R.bf(fac('bf1'), ctx());
    between(base.kpi.cokeRate, 440, 520);
    const good = R.bf(
      fac('bf1', { temp: 1200, o2: 3, pci: 160 }, ['pci', 'bell']),
      ctx({ attr: { sinter: { q: 95 }, coke: { q: 68 } } }),
    );
    between(good.kpi.cokeRate, 286, 345);
    between(good.kpi.fuelRate, 455, 510);
    between(good.kpi.raft, 2080, 2340);
    between(good.kpi.bfProd, 2.0, 2.6);
    between(good.kpi.slagKg, 250, 340);
  });
  it('화염온도: 열풍·산소는 올리고 미분탄은 내린다', () => {
    const r = (p: Record<string, number>) => R.bf(fac('bf1', p, ['pci']), ctx()).kpi.raft;
    expect(r({ temp: 1200, pci: 100 })).toBeGreaterThan(r({ temp: 1100, pci: 100 }));
    expect(r({ o2: 4, pci: 100 })).toBeGreaterThan(r({ o2: 0, pci: 100 }));
    expect(r({ pci: 200 })).toBeLessThan(r({ pci: 100 }));
  });
  it('미분탄 없이 고열풍·고산소를 쓰면 노황이 불안정해진다', () => {
    const ok = R.bf(fac('bf1'), ctx());
    const hot = R.bf(fac('bf1', { temp: 1250, o2: 4 }), ctx());
    expect(hot.kpi.stab).toBeLessThan(ok.kpi.stab - 15);
    expect(hot.risk).toBeGreaterThan(ok.risk);
  });
  it('고로 철 수지: 장입 철분이 용선 철분을 덮는다', () => {
    const r = R.bf(fac('bf1'), ctx());
    const fe = r.in.sinter * 0.575 + r.in.pellet * 0.645;
    between(fe / 0.945, 0.98, 1.06); // 용선 Fe 약 94.5%
  });
  it('소결·코크스 원단위와 품질', () => {
    const s = R.sinter(fac('sinter'), ctx());
    between(s.in.ore + s.in.flux, 0.95, 1.12);
    between(s.kpi.sinterProd, 28, 42);
    const best = R.sinter(fac('sinter', { basicity: 1.9, breeze: 51, speed: 90 }), ctx());
    expect(best.kpi.sinterQ).toBeGreaterThan(s.kpi.sinterQ + 5);
    const c = R.coke(fac('coke'), ctx());
    between(c.kpi.cokeYield, 70, 78);
    between(c.kpi.csr, 60, 72);
  });
  it('DRI: 천연가스 약 10GJ/t, 수소 100%면 54kg/t', () => {
    const ng = R.dri(fac('dri'), ctx());
    between(ng.ng, 9.8, 10.5);
    between(ng.in.drpellet, 1.38, 1.48);
    between(ng.co2, 0.35, 0.6);
    const h = R.dri(fac('dri', { h2: 100 }, ['h2']), ctx());
    expect(h.h2).toBeCloseTo(54, 0);
    expect(h.co2).toBeLessThan(0.05);
  });
});

describe('제강·연주', () => {
  it('전로: 산소 45~55Nm³/t, 스크랩 한계 초과 시 열 부족', () => {
    const b = R.bof(fac('bof'), ctx());
    between(b.o2, 43, 55);
    between(b.kpi.ttt, 34, 42);
    expect(b.kpi.heatLack).toBe(0);
    const over = R.bof(fac('bof', { scrap: 32 }), ctx());
    expect(over.kpi.heatLack).toBeGreaterThan(3);
    expect(over.cap).toBeLessThan(b.cap);
  });
  it('용선이 멀리서 오면 스크랩을 덜 넣을 수 있다', () => {
    expect(R.bof(fac('bof'), ctx({ drop: 80 })).kpi.scrapMax).toBeLessThan(R.bof(fac('bof'), ctx({ drop: 5 })).kpi.scrapMax);
  });
  it('전기로: 전력 300~450kWh/t, 용선 배합 시 감소', () => {
    const e = R.eaf(fac('eaf'), ctx());
    between(e.kpi.eafKwh, 360, 450);
    between(e.kpi.electrode, 0.7, 1.6);
    const hm = R.eaf(fac('eaf', { hm: 30 }), ctx({ stock: { hotmetal: 5000 } }));
    expect(hm.kpi.eafKwh).toBeLessThan(e.kpi.eafKwh - 70);
    const best = R.eaf(fac('eaf', { o2: 40 }, ['preheat']), ctx());
    between(best.kpi.eafKwh, 290, 345);
  });
  it('스크랩 등급이 Cu를 결정한다: 일반 스크랩으로는 IF강 불가', () => {
    const lo = R.eaf(fac('eaf'), ctx({ grade: 0 })).attr.raw_eaf.Cu;
    const hi = R.eaf(fac('eaf', { dri: 60 }), ctx({ grade: 2 })).attr.raw_eaf.Cu;
    expect(lo).toBeGreaterThan(0.15);
    expect(lo).toBeLessThan(0.4);
    expect(hi).toBeLessThan(0.04);
  });
  it('LF 탈황과 RH 탈탄이 시간에 따라 진행된다', () => {
    expect(R.lfS(0.0215, 50)).toBeLessThanOrEqual(0.002);
    expect(R.lfS(0.0215, 25)).toBeGreaterThan(0.005);
    expect(R.rhC(20) * 10000).toBeLessThan(30);
    expect(R.rhC(12) * 10000).toBeGreaterThan(30);
  });
  it('연주: 고속·고과열일수록 브레이크아웃 위험이 커지고 껍질이 얇아진다', () => {
    const n = R.ccm(fac('ccm_s'), ctx());
    const f = R.ccm(fac('ccm_s', { speed: 1.9, sh: 45 }), ctx());
    expect(n.kpi.breakout).toBeLessThan(0.3);
    expect(f.kpi.breakout).toBeGreaterThan(5);
    expect(f.kpi.shell).toBeLessThan(n.kpi.shell);
  });
});

describe('압연·후처리', () => {
  it('열연: 강종별 온도를 맞춰야 재질이 나온다', () => {
    const bad = R.hsm(fac('hsm'), ctx({ mix: { LP: 1 } }));
    const good = R.hsm(fac('hsm', { fdt_LP: 810, ct_LP: 530 }), ctx({ mix: { LP: 1 } }));
    expect(good.kpi.mech_LP).toBeGreaterThan(95);
    expect(good.kpi.mech_LP).toBeGreaterThan(bad.kpi.mech_LP + 15);
  });
  it('가열로: 냉편 약 1.3GJ/t, 열편장입 시 25~60% 절감', () => {
    const cold = R.hsm(fac('hsm'), ctx()).high;
    const hot = R.hsm(fac('hsm'), ctx({ charge: 600 })).high;
    between(cold, 1.15, 1.4);
    between(1 - hot / cold, 0.25, 0.6);
  });
  it('실수율은 1보다 작다', () => {
    for (const [t, m] of [['barmill', { RB: 1 }], ['hsm', { CQ: 1 }], ['plate', { CQ: 1 }], ['crm', { CQ: 1 }]] as const) {
      const r = R.RECIPE[t]!(fac(t), ctx({ mix: m }));
      const i = Object.values(r.in).reduce((a, b) => a + b, 0);
      const o = Object.values(r.out).reduce((a, b) => a + b, 0);
      expect(o).toBeCloseTo(1, 6);
      between(o / i, 0.88, 0.99);
    }
  });
});

describe('경로별 CO₂ 원단위(직접+전력)', () => {
  const GF = 0.4173 / 1000; // t/kWh
  it('고로-전로 경로는 worldsteel 평균(2.34) 부근', () => {
    const c = ctx();
    const s = R.sinter(fac('sinter'), c);
    const k = R.coke(fac('coke'), c);
    const b = R.bf(fac('bf1'), c);
    const o = R.bof(fac('bof'), c);
    const hm = o.in.hotmetal;
    const sin = hm * b.in.sinter;
    const cok = hm * b.in.coke + sin * s.in.coke;
    const co2 = o.co2 + hm * b.co2 + sin * s.co2 + cok * k.co2;
    between(co2, 1.9, 2.6);
  });
  it('전기로(스크랩) 경로는 0.3~0.8', () => {
    const e = R.eaf(fac('eaf'), ctx());
    between(e.co2 + (e.kwh + 150) * GF, 0.25, 0.8);
  });
});
