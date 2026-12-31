// 일관제철소 견학: 조업 수준에 따라 이익률이 벌어지고, 배운 대로 하면 목표에 닿는다
import { describe, expect, it } from 'vitest';
import { play, sick } from './bot';

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

describe('일관제철소 견학', () => {
  it('조업을 다듬을수록 이익률이 높아지고, 손대지 않으면 목표를 이루지 못한다', () => {
    const [a, b, c] = ([0, 1, 2] as const).map((skill) => play('tour', { years: 4, skill, incidents: true }));
    for (const r of [a, b, c]) expect(sick(r.sim)).toEqual([]);
    expect(a.sim.s.won).toBe(0);
    expect(mean(a.margins)).toBeGreaterThan(-2);
    expect(mean(a.margins)).toBeLessThan(10);
    expect(mean(b.margins)).toBeGreaterThan(mean(a.margins) + 4);
    expect(mean(c.margins)).toBeGreaterThan(mean(b.margins) + 1);
    expect(mean(c.margins)).toBeLessThan(26);
  });

  it.each([0, 4242])('숙련된 운영은 5년 안에 모든 목표를 이룬다 (난수 %i)', (seed) => {
    const r = play('tour', { years: 5, skill: 2, incidents: true, seed, stop: (m) => m.s.won !== 0 });
    expect(r.sim.s.won).toBe(1);
    expect(Math.max(...Object.values(r.goals))).toBeGreaterThan(300);
  });
});
