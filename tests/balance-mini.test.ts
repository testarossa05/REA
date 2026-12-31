// 전기로 미니밀: 손대지 않으면 목표에 못 미치고, 다듬으면 기한 안에 이룬다
import { expect, it } from 'vitest';
import { MINI, play, sick } from './bot';

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

it('손대지 않은 미니밀은 살아남지만 목표를 이루지 못한다', () => {
  const r = play('mini', { years: 4, skill: 0, incidents: true, ...MINI, build: MINI.build!.slice(0, 8) });
  expect(sick(r.sim)).toEqual([]);
  expect(r.sim.s.won).toBe(0);
  expect(r.goals.g2).toBeUndefined();
  expect(mean(r.margins)).toBeGreaterThan(-6);
  expect(mean(r.margins)).toBeLessThan(10);
});

it.each([0, 777])('잘 운영한 미니밀은 4년 안에 모든 목표를 이룬다 (난수 %i)', (seed) => {
  const r = play('mini', { years: 4, skill: 2, incidents: true, seed, ...MINI, stop: (m) => m.s.won !== 0 });
  expect(sick(r.sim)).toEqual([]);
  expect(r.sim.s.won).toBe(1);
  expect(r.lines.filter((l) => l.includes('실패'))).toEqual([]);
  expect(Math.max(...Object.values(r.goals))).toBeGreaterThan(400);
});
