// 구내도로와 매립 레일
import { W, idx, inMap } from '../sim/world';
import type { Cell, World } from '../sim/world';
import { B } from './builder';

const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** 경로가 지나는 타일의 방향 비트(N1 E2 S4 W8) */
export function railMask(paths: Cell[][]): Map<number, number> {
  const m = new Map<number, number>();
  for (const p of paths)
    for (let i = 0; i < p.length; i++) {
      let k = m.get(idx(p[i].x, p[i].y)) ?? 0;
      for (const n of [p[i - 1], p[i + 1]]) {
        if (!n) continue;
        const d = DIRS.findIndex(([dx, dy]) => p[i].x + dx === n.x && p[i].y + dy === n.y);
        if (d >= 0) k |= 1 << d;
      }
      m.set(idx(p[i].x, p[i].y), k);
    }
  return m;
}

export function roadModel(w: World, rails: Map<number, number>): B {
  const b = new B();
  const on = (x: number, y: number) => inMap(x, y) && w.road[idx(x, y)] === 1;
  for (const i of w.s.road) {
    const x = i % W;
    const y = (i / W) | 0;
    const cx = x + 0.5;
    const cz = y + 0.5;
    const live = w.net[i] >= 0;
    const base = live ? ((x + y) % 2 ? '#767b7f' : '#73787c') : '#9a7f70';
    b.box(cx, 0, cz, 1, 0.03, 1, base);
    const c = DIRS.map(([dx, dy]) => on(x + dx, y + dy) || (x === 0 && dx === -1 && y === 34));
    const n = c.filter(Boolean).length;
    DIRS.forEach(([dx, dy], d) => {
      // 도로가 이어지지 않는 변에는 경계석
      if (!c[d]) b.box(cx + dx * 0.46, 0.03, cz + dy * 0.46, dx ? 0.08 : 1, 0.025, dy ? 0.08 : 1, '#c9c3b3');
      else if (n <= 2 && !rails.has(i)) b.box(cx + dx * 0.25, 0.03, cz + dy * 0.25, dx ? 0.24 : 0.035, 0.005, dy ? 0.24 : 0.035, '#e6dcc0');
    });
    // 교차로 횡단보도
    if (n >= 3 && live)
      DIRS.forEach(([dx, dy], d) => {
        if (!c[d]) return;
        for (let k = -2; k <= 2; k++) b.box(cx + dx * 0.41 + (dy ? k * 0.15 : 0), 0.03, cz + dy * 0.41 + (dx ? k * 0.15 : 0), dx ? 0.13 : 0.07, 0.005, dy ? 0.13 : 0.07, '#e6dcc0');
      });
    const r = rails.get(i);
    if (r)
      DIRS.forEach(([dx, dy], d) => {
        if (!(r & (1 << d))) return;
        for (const s of [-0.12, 0.12]) b.box(cx + dx * 0.25 + (dy ? s : 0), 0.03, cz + dy * 0.25 + (dx ? s : 0), dx ? 0.5 : 0.03, 0.02, dy ? 0.5 : 0.03, '#d7d2c4');
        for (const k of [0.1, 0.26, 0.42]) b.box(cx + dx * k, 0.03, cz + dy * k, dx ? 0.05 : 0.36, 0.008, dy ? 0.05 : 0.36, '#5d5348');
      });
    // 가로등
    if (live && n <= 2 && (x * 3 + y * 5) % 7 === 0) {
      const d = c.findIndex((k) => !k);
      if (d >= 0) {
        const [dx, dy] = DIRS[d];
        const px = cx + dx * 0.46;
        const pz = cz + dy * 0.46;
        b.box(px, 0.03, pz, 0.03, 0.62, 0.03, '#7d868c');
        b.box(px - dx * 0.1, 0.63, pz - dy * 0.1, dx ? 0.24 : 0.05, 0.03, dy ? 0.24 : 0.05, '#7d868c');
        b.lamp([px - dx * 0.18, 0.55, pz - dy * 0.18], '#ffdf9e', 0.8);
      }
    }
  }
  return b;
}
