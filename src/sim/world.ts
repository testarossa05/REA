// 부지 격자, 도로망, 설비 배치 규칙
import { DEF, footprint } from './facilities';
import type { FacType, Facility, SimState } from './types';

export const W = 64;
export const H = 64;
/** 바다가 시작되는 x좌표. 부두는 이 선에 붙여 짓는다. */
export const SEA_X = 56;
/** 정문: 외부 도로와 이어지는 지점. 구내도로망의 기점이다. */
export const GATE = { x: 0, y: 34 };
/** 북서쪽 주거지역 */
export const TOWN = { x0: 0, y0: 0, x1: 11, y1: 12 };

export const idx = (x: number, y: number) => y * W + x;
export const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;
export const isSea = (x: number, y: number) => x >= SEA_X || (y > 57 && x > 50 - (y - 57));
export const isTown = (x: number, y: number) => x >= TOWN.x0 && x <= TOWN.x1 && y >= TOWN.y0 && y <= TOWN.y1;
export const buildable = (x: number, y: number) => inMap(x, y) && !isSea(x, y) && !isTown(x, y);

export interface Cell {
  x: number;
  y: number;
}

export function cells(type: FacType, x: number, y: number, rot: number): Cell[] {
  const [w, d] = footprint(type, rot);
  const out: Cell[] = [];
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) out.push({ x: x + i, y: y + j });
  return out;
}

/** 설비 둘레에 맞닿은 타일(대각선 제외) */
export function perimeter(type: FacType, x: number, y: number, rot: number): Cell[] {
  const [w, d] = footprint(type, rot);
  const out: Cell[] = [];
  for (let i = 0; i < w; i++) {
    out.push({ x: x + i, y: y - 1 }, { x: x + i, y: y + d });
  }
  for (let j = 0; j < d; j++) {
    out.push({ x: x - 1, y: y + j }, { x: x + w, y: y + j });
  }
  return out.filter((c) => inMap(c.x, c.y));
}

export class World {
  occ = new Int32Array(W * H); // 설비 id
  road = new Uint8Array(W * H);
  tree = new Uint8Array(W * H);
  /** 정문에서 이어진 도로까지의 BFS 거리(-1: 끊김) */
  net = new Int32Array(W * H).fill(-1);
  private distCache = new Map<string, number>();
  private pathCache = new Map<string, Cell[]>();
  version = 0;

  constructor(public s: SimState) {
    this.rebuild();
  }

  rebuild() {
    this.occ.fill(0);
    this.road.fill(0);
    this.tree.fill(0);
    for (const r of this.s.road) this.road[r] = 1;
    for (const t of this.s.trees) this.tree[t] = 1;
    for (const f of this.s.facs) for (const c of cells(f.type, f.x, f.y, f.rot)) this.occ[idx(c.x, c.y)] = f.id;
    this.refresh();
  }

  /** 도로망 연결 상태 갱신 */
  refresh() {
    this.version++;
    this.distCache.clear();
    this.pathCache.clear();
    this.net.fill(-1);
    const q: number[] = [];
    const g = idx(GATE.x, GATE.y);
    if (this.road[g]) {
      this.net[g] = 0;
      q.push(g);
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      const x = i % W;
      const y = (i / W) | 0;
      for (const [dx, dy] of D4) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inMap(nx, ny)) continue;
        const n = idx(nx, ny);
        if (this.road[n] && this.net[n] < 0) {
          this.net[n] = this.net[i] + 1;
          q.push(n);
        }
      }
    }
    for (const f of this.s.facs) f.connected = DEF[f.type].cat === 'scenery' || this.access(f).length > 0;
  }

  /** 설비에 맞닿은 도로 타일(정문과 연결된 것만) */
  access(f: Facility): Cell[] {
    return perimeter(f.type, f.x, f.y, f.rot).filter((c) => this.net[idx(c.x, c.y)] >= 0);
  }

  canPlace(type: FacType, x: number, y: number, rot: number): { ok: boolean; why: string; bad: Cell[] } {
    const cs = cells(type, x, y, rot);
    const bad: Cell[] = [];
    let why = '';
    for (const c of cs) {
      if (!inMap(c.x, c.y)) {
        bad.push(c);
        why = '부지 밖입니다';
      } else if (isSea(c.x, c.y)) {
        bad.push(c);
        why = why || '바다 위에는 지을 수 없습니다';
      } else if (isTown(c.x, c.y)) {
        bad.push(c);
        why = why || '주거지역입니다';
      } else if (this.occ[idx(c.x, c.y)] || this.road[idx(c.x, c.y)]) {
        bad.push(c);
        why = why || (this.road[idx(c.x, c.y)] ? '도로가 있습니다' : '다른 설비가 있습니다');
      }
    }
    if (!why && DEF[type].coastal) {
      const [w] = footprint(type, rot);
      const touch = x + w === SEA_X;
      if (!touch || rot % 2 !== 0) {
        why = '부두는 해안선에 붙여 지어야 합니다';
        return { ok: false, why, bad: cs };
      }
    }
    return { ok: bad.length === 0 && !why, why, bad };
  }

  roadOk(x: number, y: number) {
    return buildable(x, y) && !this.occ[idx(x, y)] && !this.road[idx(x, y)];
  }

  /** 도로를 따라 두 설비 사이의 최단거리(타일). 연결되지 않으면 -1 */
  dist(a: Facility, b: Facility): number {
    const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
    const hit = this.distCache.get(key);
    if (hit !== undefined) return hit;
    const p = this.path(a, b);
    const d = p.length ? p.length - 1 : -1;
    this.distCache.set(key, d);
    return d;
  }

  path(a: Facility, b: Facility): Cell[] {
    const key = `${a.id}>${b.id}`;
    const hit = this.pathCache.get(key);
    if (hit) return hit;
    const p = this.bfs(
      this.access(a),
      new Set(this.access(b).map((c) => idx(c.x, c.y))),
      (i) => this.road[i] === 1,
    );
    this.pathCache.set(key, p);
    return p;
  }

  /** 정문에서 설비까지의 경로 */
  pathFromGate(f: Facility): Cell[] {
    const key = `gate>${f.id}`;
    const hit = this.pathCache.get(key);
    if (hit) return hit;
    const p = this.bfs([GATE], new Set(this.access(f).map((c) => idx(c.x, c.y))), (i) => this.road[i] === 1);
    this.pathCache.set(key, p);
    return p;
  }

  private bfs(src: Cell[], goal: Set<number>, pass: (i: number) => boolean): Cell[] {
    if (!src.length || !goal.size) return [];
    const prev = new Int32Array(W * H).fill(-2);
    const q: number[] = [];
    for (const c of src) {
      const i = idx(c.x, c.y);
      if (prev[i] === -2) {
        prev[i] = -1;
        q.push(i);
      }
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      if (goal.has(i)) {
        const out: Cell[] = [];
        let k = i;
        while (k >= 0) {
          out.push({ x: k % W, y: (k / W) | 0 });
          k = prev[k];
        }
        return out.reverse();
      }
      const x = i % W;
      const y = (i / W) | 0;
      for (const [dx, dy] of D4) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inMap(nx, ny)) continue;
        const n = idx(nx, ny);
        if (prev[n] !== -2 || !(pass(n) || goal.has(n))) continue;
        prev[n] = i;
        q.push(n);
      }
    }
    return [];
  }

  /** 설비를 기존 도로망에 잇는 최단 신설 경로. 이미 이어져 있으면 빈 배열 */
  autoRoad(f: Facility): Cell[] | null {
    if (this.access(f).length) return [];
    const goal = new Set<number>();
    for (let i = 0; i < this.net.length; i++) if (this.net[i] >= 0) goal.add(i);
    if (!goal.size) return null;
    const src = perimeter(f.type, f.x, f.y, f.rot).filter((c) => this.roadOk(c.x, c.y) || this.road[idx(c.x, c.y)]);
    const p = this.bfs(src, goal, (i) => {
      const x = i % W;
      const y = (i / W) | 0;
      return this.road[i] === 1 || this.roadOk(x, y);
    });
    if (!p.length) return null;
    return p.filter((c) => !this.road[idx(c.x, c.y)]);
  }

  /** 주거지역 중심까지의 직선거리(타일) */
  townDist(f: Facility) {
    const [w, d] = footprint(f.type, f.rot);
    const cx = f.x + w / 2;
    const cy = f.y + d / 2;
    const dx = Math.max(0, cx - TOWN.x1);
    const dy = Math.max(0, cy - TOWN.y1);
    return Math.hypot(dx, dy);
  }
}

const D4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** 두 점을 잇는 ㄱ자 도로 구간 */
export function roadLine(x0: number, y0: number, x1: number, y1: number): Cell[] {
  const out: Cell[] = [];
  const horizFirst = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
  const sx = Math.sign(x1 - x0);
  const sy = Math.sign(y1 - y0);
  let x = x0;
  let y = y0;
  out.push({ x, y });
  const goX = () => {
    while (x !== x1) {
      x += sx;
      out.push({ x, y });
    }
  };
  const goY = () => {
    while (y !== y1) {
      y += sy;
      out.push({ x, y });
    }
  };
  if (horizFirst) {
    goX();
    goY();
  } else {
    goY();
    goX();
  }
  return out;
}
