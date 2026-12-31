// 일관제철소 건설: 빈 부지에서 순서대로 지어 8년 안에 목표를 이룰 수 있다
import { expect, it } from 'vitest';
import { GREENFIELD, play, sick } from './bot';

it('빈 부지에서 시작해 8년 안에 모든 목표를 이룬다', () => {
  const r = play('integrated', { years: 8, skill: 2, incidents: true, ...GREENFIELD, stop: (m) => m.s.won !== 0 });
  expect(sick(r.sim)).toEqual([]);
  expect(r.lines.filter((l) => l.includes('실패'))).toEqual([]);
  expect(r.sim.s.won).toBe(1);
  expect(Math.max(...Object.values(r.goals))).toBeGreaterThan(3 * 365);
  expect(r.minCash).toBeGreaterThan(-300);
});
