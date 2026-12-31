// 탄소중립 전환: 고로만 돌려서는 목표에 못 닿고, 전기로로 바꾸면 세 목표를 함께 만족한다
import { expect, it } from 'vitest';
import { goalDone, scenarioOf } from '../src/sim/scenarios';
import { convert, play, sick } from './bot';

const research = ['t_preheat', 't_l2', 't_agc', 't_rh', 't_combi', 't_pdm', 't_hmpt', 't_ai'];

it('고로 조업만 다듬어서는 이루지 못한다', () => {
  const r = play('green', { years: 8, skill: 2, research, incidents: true });
  expect(sick(r.sim)).toEqual([]);
  expect(r.sim.s.won).toBe(0);
  expect(r.sim.intensity()).toBeGreaterThan(1.4);
});

it('전기로로 전환하면 12년 안에 세 목표를 같은 시점에 만족한다', () => {
  const r = play('green', { years: 12, skill: 2, research, incidents: true, each: convert(1100), stop: (m) => m.s.won !== 0 });
  expect(sick(r.sim)).toEqual([]);
  expect(r.sim.s.won).toBe(1);
  for (const g of scenarioOf('green').goals) expect(goalDone(g, r.sim), g.text).toBe(true);
  expect(r.sim.s.t).toBeGreaterThan(3 * 365);
});
