// 시뮬레이션 전체의 항등식과 규칙: 돈과 물질이 새지 않는지, 저장이 상태를 보존하는지
import { describe, expect, it } from 'vitest';
import { DEF } from '../src/sim/facilities';
import { accept, offer } from '../src/sim/orders';
import { checkGoals, overlaps, scenarioOf } from '../src/sim/scenarios';
import { pack, unpack } from '../src/sim/save';
import type { Sim } from '../src/sim/sim';
import { addLedger } from '../src/sim/sim';
import { blankLedger, sumCost, sumRev } from '../src/sim/state';
import { MINI, play, sick } from './bot';

const quiet = (id: string) => {
  const sim = scenarioOf(id).make();
  sim.s.flags.incidents = 0;
  sim.s.tut = -1;
  return sim;
};
const run = (sim: Sim, days: number) => {
  for (let i = 0; i < days * 10; i++) sim.step();
};
const book = (sim: Sim) => {
  const l = blankLedger();
  for (const m of sim.s.months) addLedger(l, m.led);
  addLedger(l, sim.s.led);
  return l;
};
const RAW = ['ore', 'pellet', 'drpellet', 'coal', 'pci', 'flux', 'scrap', 'alloy', 'zinc'];
const rawValue = (sim: Sim) => RAW.reduce((a, k) => a + (sim.stock(k as never) * (sim.s.avg[k] ?? 0)) / 10000, 0);

describe('회계', () => {
  it.each(['tour', 'green'])('%s: 현금 증감이 손익·매입·투자·차입의 합과 같다', (id) => {
    const sim = quiet(id);
    const [c0, l0, v0] = [sim.s.cash, sim.s.loan, rawValue(sim)];
    run(sim, 400);
    const l = book(sim);
    const cashCost = sumCost(l) - l.cost.raw;
    const want = sumRev(l) - cashCost - l.purchase - l.interest - l.capex + (sim.s.loan - l0);
    expect(sim.s.cash - c0).toBeCloseTo(want, 3);
    // 원료 재고의 장부가 증감 = 매입 − 원료비
    expect(Math.abs(rawValue(sim) - v0 - (l.purchase - l.cost.raw))).toBeLessThan(l.cost.raw * 0.002);
  });

  it('건설과 도로에 쓴 돈이 투자로 잡힌다', () => {
    const r = play('mini', { years: 1, skill: 0, ...MINI });
    const l = book(r.sim);
    const spent = r.sim.s.facs.reduce((a, f) => a + DEF[f.type].cost, 0);
    expect(l.capex).toBeGreaterThanOrEqual(spent);
    expect(l.capex).toBeLessThan(spent + 40);
  });
});

describe('물질수지', () => {
  it('조강이 제품·반제품과 압연 손실로 모두 설명된다', () => {
    const sim = quiet('tour');
    run(sim, 200);
    const semi = () => Object.keys(sim.s.stock).reduce((a, k) => a + (/^(steel_|slab_|hrc_|plate_|crc_|gi_|rebar|billet)/.test(k) ? sim.s.stock[k] : 0), 0);
    const a = { crude: sim.s.totals.crude, sold: sim.s.totals.sold, wip: semi() };
    run(sim, 300);
    const crude = sim.s.totals.crude - a.crude;
    const out = sim.s.totals.sold - a.sold + semi() - a.wip;
    expect(out / crude).toBeGreaterThan(0.93);
    expect(out / crude).toBeLessThan(1);
  });
});

describe('저장', () => {
  it('저장하고 불러온 뒤에도 같은 미래가 펼쳐진다', () => {
    const a = quiet('tour');
    run(a, 150);
    const b = unpack(pack(a));
    expect(b.s.facs.length).toBe(a.s.facs.length);
    run(a, 60);
    run(b, 60);
    expect(b.s.cash / a.s.cash).toBeCloseTo(1, 4);
    expect(b.s.totals.crude / a.s.totals.crude).toBeCloseTo(1, 5);
    expect(b.s.rating.total).toBe(a.s.rating.total);
    expect(sick(b)).toEqual([]);
  });
  it('깨진 파일은 이유를 알리고 거절한다', () => {
    expect(() => unpack('{')).toThrow('손상');
    expect(() => unpack('{"app":"other"}')).toThrow('저장 파일이 아닙니다');
    expect(() => unpack('{"app":"steel-tycoon","v":1,"state":{}}')).toThrow('빠져');
  });
});

describe('조업과 생산계획', () => {
  it('미분탄 재고가 없으면 전코크스 조업으로 버틴다', () => {
    const sim = quiet('tour');
    const bf = sim.list('bf1')[0];
    sim.s.tech.push('t_pci');
    bf.upgrades.push('pci');
    sim.setParam(bf.id, 'pci', 150);
    sim.s.buy.pci = { ...sim.s.buy.pci, auto: false };
    run(sim, 20);
    expect(sim.stock('pci')).toBeLessThan(1);
    expect(bf.rate).toBeGreaterThan(DEF.bf1.cap * 0.6);
    expect(bf.kpi.cokeRate).toBeGreaterThan(430);
  });

  it('규격을 맞출 수 없는 주문은 생산을 미루고 이유를 알린다', () => {
    const sim = quiet('tour');
    sim.s.tech.push('t_rh');
    expect(sim.place('rh', 34, 20, 0).ok).toBe(true);
    run(sim, 30);
    // 일반 스크랩 25%로는 구리를 0.04% 아래로 낮출 수 없다
    for (const f of sim.list('bof')) sim.setParam(f.id, 'scrap', 24);
    const o = offer(sim, 'hrc_IF')!;
    expect(accept(sim, o.id)).toBeTruthy();
    run(sim, 10);
    const h = sim.held(o);
    expect(h).not.toBeNull();
    expect(h!.text).toMatch(/Cu|구리/);
    expect(sim.stock('slab_IF')).toBeLessThan(3000);
    run(sim, 120);
    expect(sim.used('product') / sim.capOf('product')).toBeLessThan(0.98);
  });

  it('도로가 끊긴 설비는 멈추고, 이으면 다시 돈다', () => {
    const sim = quiet('tour');
    run(sim, 5);
    const bof = sim.list('bof')[0];
    expect(bof.rate).toBeGreaterThan(1000);
    for (let y = 14; y < 34; y++) sim.removeRoad(31, y), sim.removeRoad(36, y);
    run(sim, 10);
    expect(bof.connected).toBe(false);
    expect(bof.rate).toBeLessThan(100);
    sim.autoRoad(bof.id);
    run(sim, 10);
    expect(bof.connected).toBe(true);
  });
});

describe('시나리오', () => {
  it.each(['mini', 'tour', 'integrated', 'green', 'sandbox'])('%s: 배치가 겹치지 않고 모든 설비가 이어져 있다', (id) => {
    const sim = scenarioOf(id).make();
    expect(overlaps(sim)).toEqual([]);
    for (const f of sim.s.facs) if (DEF[f.type].staff) expect(f.connected, f.type).toBe(true);
    expect(sick(sim)).toEqual([]);
  });

  it('이미 돌아가는 제철소는 첫날부터 원단위가 정상 범위로 보인다', () => {
    for (const id of ['tour', 'green']) {
      const sim = quiet(id);
      for (let d = 0; d <= 20; d++) {
        const f = sim.s.flows;
        expect(f['e:co2'] / f.crude).toBeGreaterThan(1.7);
        expect(f['e:co2'] / f.crude).toBeLessThan(2.4);
        expect((f['c:ore'] + (f['c:pellet'] ?? 0)) / f.crude).toBeLessThan(2.1);
        for (let k = 0; k < 10; k++) sim.step();
      }
    }
  });
  it('탄소중립 전환은 조건이 깨지면 달성 표시도 풀린다', () => {
    const sim = scenarioOf('green').make();
    sim.s.goalsDone = ['g1'];
    checkGoals(sim);
    expect(sim.s.goalsDone).toEqual([]);
    const tour = scenarioOf('tour').make();
    tour.s.goalsDone = ['g1'];
    checkGoals(tour);
    expect(tour.s.goalsDone).toContain('g1');
  });
});
