// 움직이는 것들: 차량, 사람, 선박, 물류 흐름 표시
import * as THREE from 'three';
import { DEF } from '../sim/facilities';
import type { Sim } from '../sim/sim';
import type { FacType, Facility, Shipment } from '../sim/types';
import { GATE, SEA_X, W, idx } from '../sim/world';
import type { Cell } from '../sim/world';
import { B, seeded, toObject } from './builder';
import type { Mats } from './builder';
import { shipModel, vehicle } from './models';
import type { VehKind } from './models';

export interface Route {
  kind: VehKind;
  path: Cell[];
  n: number;
}

const near = (sim: Sim, f: Facility, types: FacType[]) => {
  let best: Facility | null = null;
  let bd = 1e9;
  for (const c of sim.live(...types)) {
    if (c.id === f.id) continue;
    const d = sim.w.dist(c, f);
    if (d >= 0 && d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
};
const fleetSize = (t: number, len: number, load: number, max = 3) => (t <= 0 ? 0 : Math.max(1, Math.min(max, Math.round(((t / load) * (len + 4)) / 26))));

/** 용선 경로: 레일을 깔 타일 */
export function hotMetalPaths(sim: Sim): Cell[][] {
  const out: Cell[][] = [];
  for (const f of sim.live('bof', 'eaf')) {
    if (f.type === 'eaf' && !(f.params.hm > 0)) continue;
    const src = near(sim, f, ['bf1', 'bf2']);
    if (src) out.push(sim.w.path(src, f));
  }
  return out.filter((p) => p.length);
}

export function routes(sim: Sim): Route[] {
  const out: Route[] = [];
  const add = (kind: VehKind, a: Facility | null, b: Facility | null, t: number, load: number, max?: number) => {
    if (!a || !b || t <= 1) return;
    const path = sim.w.path(a, b);
    if (path.length < 2) return;
    out.push({ kind, path, n: fleetSize(t, path.length, load, max) });
  };
  const gate = (kind: VehKind, f: Facility | null, t: number, load: number, max?: number) => {
    if (!f || t <= 1) return;
    const path = sim.w.pathFromGate(f);
    if (path.length < 2) return;
    out.push({ kind, path: [{ x: -6, y: GATE.y }, ...path], n: fleetSize(t, path.length + 6, load, max) });
  };
  const fl = sim.s.flows;
  for (const f of sim.live('bof', 'eaf')) {
    if (f.type === 'bof' || f.params.hm > 0) add('torpedo', near(sim, f, ['bf1', 'bf2']), f, f.rate, 1500, 3);
    add('scraptruck', near(sim, f, ['scrapyard']), f, f.rate * (f.type === 'eaf' ? 1 : 0.2), 900, 3);
  }
  for (const f of sim.live('hsm', 'plate')) add('slabcar', near(sim, f, ['ccm_s']), f, f.rate, 2600, 3);
  for (const f of sim.live('barmill')) add('slabcar', near(sim, f, ['ccm_b']), f, f.rate, 1500, 2);
  for (const f of sim.live('crm')) add('coiltruck', near(sim, f, ['hsm']), f, f.rate, 1800, 2);
  for (const f of sim.live('cgl')) add('coiltruck', near(sim, f, ['crm']), f, f.rate, 1200, 2);
  for (const f of sim.live('barmill', 'hsm', 'plate', 'crm', 'cgl')) add('coiltruck', f, near(sim, f, ['warehouse']), f.rate * 0.7, 2600, 2);
  const wh = sim.live('warehouse');
  const sold = Object.keys(fl).reduce((a, k) => a + (k.startsWith('s:') ? fl[k] : 0), 0);
  wh.forEach((f) => gate('coiltruck', f, sold / wh.length, 1300, 4));
  const sy = sim.live('scrapyard');
  sy.forEach((f) => gate('scraptruck', f, (fl['c:scrap'] ?? 0) / sy.length, 900, 4));
  const y = sim.live('yard')[0];
  if (y && !sim.byShip) gate('truck', y, (fl['c:ore'] ?? 0) + (fl['c:pellet'] ?? 0) + (fl['c:coal'] ?? 0), 2500, 4);
  if (y) gate('truck', y, fl['c:flux'] ?? 0, 900, 2);
  const off = sim.live('office')[0];
  if (off) gate('bus', off, 1000, 1000, 1);
  const mt = sim.live('maint')[0];
  if (mt)
    for (const f of sim.s.facs)
      if (f.state === 'broken' || f.state === 'maint' || f.state === 'reline' || f.upgrading) add('van', mt, f, 1000, 1000, 1);
  // 건설 현장 자재 트럭
  let k = 0;
  for (const f of sim.s.facs)
    if (f.state === 'building' && f.connected && DEF[f.type].cost >= 50 && k++ < 5) gate('truck', f, 1000, 1000, 2);
  return out;
}

interface Car {
  r: Route;
  s: number;
  dir: 1 | -1;
  wait: number;
}

/** 종류별 인스턴싱 묶음 */
class Bunch {
  meshes: THREE.InstancedMesh[] = [];
  n = 0;
  constructor(b: B, m: Mats, private cap: number, shadow = true) {
    const o = toObject(b, m, shadow);
    for (const c of o.children as THREE.Mesh[]) {
      const im = new THREE.InstancedMesh(c.geometry, c.material as THREE.Material, cap);
      im.castShadow = c.castShadow;
      im.receiveShadow = c.receiveShadow;
      im.frustumCulled = false;
      im.count = 0;
      this.meshes.push(im);
    }
  }
  begin() {
    this.n = 0;
  }
  put(m: THREE.Matrix4) {
    if (this.n >= this.cap) return;
    for (const k of this.meshes) k.setMatrixAt(this.n, m);
    this.n++;
  }
  end() {
    for (const k of this.meshes) {
      k.count = this.n;
      k.instanceMatrix.needsUpdate = true;
    }
  }
}

const KINDS: VehKind[] = ['truck', 'torpedo', 'slabcar', 'scraptruck', 'coiltruck', 'van', 'bus'];
const SPEED: Record<VehKind, number> = { truck: 1.7, torpedo: 0.95, slabcar: 0.9, scraptruck: 1.5, coiltruck: 1.5, van: 2.4, bus: 1.9 };
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const P = new THREE.Vector3();
const S1 = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

export class Fleet {
  group = new THREE.Group();
  private bunch: Record<VehKind, Bunch>;
  private cars: Car[] = [];
  constructor(m: Mats) {
    this.bunch = Object.fromEntries(
      KINDS.map((k) => {
        const b = new B();
        vehicle(b, k);
        const u = new Bunch(b, m, 40);
        this.group.add(...u.meshes);
        return [k, u];
      }),
    ) as Record<VehKind, Bunch>;
  }
  /** 경로가 바뀌면 차량을 다시 배치하되, 같은 경로의 차량은 이어서 달린다 */
  setRoutes(rs: Route[]) {
    const old = new Map<string, Car[]>();
    const key = (r: Route) => `${r.kind}:${r.path[0].x},${r.path[0].y}>${r.path[r.path.length - 1].x},${r.path[r.path.length - 1].y}:${r.path.length}`;
    for (const c of this.cars) {
      const k = key(c.r);
      old.set(k, [...(old.get(k) ?? []), c]);
    }
    this.cars = [];
    for (const r of rs) {
      const prev = old.get(key(r)) ?? [];
      const L = r.path.length - 1;
      for (let i = 0; i < r.n; i++) {
        const c = prev[i];
        if (c) this.cars.push({ ...c, r });
        else {
          const u = ((i + 0.3) / r.n) * 2 * L;
          this.cars.push({ r, s: u > L ? 2 * L - u : u, dir: u > L ? -1 : 1, wait: 0 });
        }
      }
    }
  }
  update(dt: number) {
    for (const k of KINDS) this.bunch[k].begin();
    for (const c of this.cars) {
      const L = c.r.path.length - 1;
      if (c.wait > 0) c.wait -= dt;
      else {
        c.s += c.dir * SPEED[c.r.kind] * dt;
        if (c.s >= L) {
          c.s = L;
          c.dir = -1;
          c.wait = 1.2;
        } else if (c.s <= 0) {
          c.s = 0;
          c.dir = 1;
          c.wait = 1.2;
        }
      }
      place(c.r.path, c.s, c.dir, c.r.kind === 'torpedo' ? 0 : 0.21);
      this.bunch[c.r.kind].put(M);
    }
    for (const k of KINDS) this.bunch[k].end();
  }
}

/** 경로 위 위치 s의 변환을 M에 쓴다. 모서리는 둥글게 돈다. */
function place(path: Cell[], s: number, dir: number, lane: number) {
  const at = (u: number) => {
    const L = path.length - 1;
    const v = Math.max(0, Math.min(L, u));
    const i = Math.min(L - 1, Math.floor(v));
    const k = v - i;
    const a = path[i];
    const b = path[i + 1] ?? a;
    return [a.x + (b.x - a.x) * k + 0.5, a.y + (b.y - a.y) * k + 0.5] as const;
  };
  const e = 0.34;
  const [ax, az] = at(s - e);
  const [bx, bz] = at(s + e);
  const [mx, mz] = at(s);
  let dx = (bx - ax) * dir;
  let dz = (bz - az) * dir;
  const n = Math.hypot(dx, dz) || 1;
  dx /= n;
  dz /= n;
  const x = (mx * 2 + ax + bx) / 4;
  const z = (mz * 2 + az + bz) / 4;
  // 우측통행
  P.set(x - dz * lane, 0.035, z + dx * lane);
  Q.setFromAxisAngle(UP, Math.atan2(dx, dz));
  M.compose(P, Q, S1);
}

// ───────────────────────── 사람 ─────────────────────────

interface Walker {
  x: number;
  y: number;
  px: number;
  py: number;
  k: number;
  side: number;
  v: number;
  ph: number;
}
const HELMET = ['#f2b632', '#f2b632', '#f2b632', '#ffffff', '#4f8fc0', '#5aa06a'];
const VEST = ['#e2762e', '#c9d64a', '#4f6d86', '#e2762e', '#5d7391'];

export class Crowd {
  group = new THREE.Group();
  private body: THREE.InstancedMesh;
  private head: THREE.InstancedMesh;
  private hat: THREE.InstancedMesh;
  private ws: Walker[] = [];
  private r = seeded(1234);
  constructor(m: Mats, private cap = 110) {
    const mk = (f: (b: B) => void) => {
      const b = new B();
      f(b);
      const g = (toObject(b, m).children[0] as THREE.Mesh).geometry;
      const im = new THREE.InstancedMesh(g, m.solid, cap);
      im.frustumCulled = false;
      im.count = 0;
      im.castShadow = true;
      this.group.add(im);
      return im;
    };
    this.body = mk((b) => {
      b.box(0, 0, 0, 0.055, 0.07, 0.045, '#5a6470');
      b.box(0, 0.07, 0, 0.08, 0.09, 0.055, '#ffffff');
    });
    this.head = mk((b) => b.box(0, 0.165, 0, 0.05, 0.045, 0.05, '#e8c09a'));
    this.hat = mk((b) => b.box(0, 0.205, 0.004, 0.066, 0.028, 0.07, '#ffffff'));
    const c = new THREE.Color();
    for (let i = 0; i < cap; i++) {
      this.body.setColorAt(i, c.set(VEST[i % VEST.length]));
      this.hat.setColorAt(i, c.set(HELMET[i % HELMET.length]));
    }
  }
  setCount(sim: Sim, n: number) {
    const road = sim.s.road.filter((i) => sim.w.net[i] >= 0);
    const want = road.length > 4 ? Math.min(this.cap, n) : 0;
    this.ws = this.ws.filter((w) => sim.w.road[idx(w.x, w.y)] && sim.w.road[idx(w.px, w.py)]).slice(0, want);
    while (this.ws.length < want) {
      const i = road[Math.floor(this.r() * road.length)];
      const x = i % W;
      const y = (i / W) | 0;
      this.ws.push({ x, y, px: x, py: y, k: 1, side: this.r() < 0.5 ? 1 : -1, v: 0.28 + this.r() * 0.2, ph: this.r() * 6 });
    }
  }
  update(sim: Sim, dt: number, t: number) {
    const w = sim.w;
    let n = 0;
    for (const p of this.ws) {
      p.k += p.v * dt;
      if (p.k >= 1) {
        const nb: [number, number][] = [];
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const x = p.x + dx;
          const y = p.y + dy;
          if (x >= 0 && y >= 0 && x < W && w.net[idx(x, y)] >= 0 && !(x === p.px && y === p.py)) nb.push([x, y]);
        }
        const go = nb.length ? nb[Math.floor(this.r() * nb.length)] : ([p.px, p.py] as [number, number]);
        p.px = p.x;
        p.py = p.y;
        [p.x, p.y] = go;
        p.k = 0;
      }
      const dx = p.x - p.px;
      const dz = p.y - p.py;
      P.set(p.px + dx * p.k + 0.5 - dz * 0.39 * p.side, 0.055 + Math.abs(Math.sin(t * 7 + p.ph)) * 0.012, p.py + dz * p.k + 0.5 + dx * 0.39 * p.side);
      Q.setFromAxisAngle(UP, Math.atan2(dx, dz));
      M.compose(P, Q, S1);
      for (const m of [this.body, this.head, this.hat]) m.setMatrixAt(n, M);
      n++;
    }
    for (const m of [this.body, this.head, this.hat]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
  }
}

// ───────────────────────── 선박 ─────────────────────────

interface Vessel {
  ref: Shipment | null;
  port: number;
  z: number;
  t: number; // 0 접근 → 1 접안 → 2 출항
  o: THREE.Object3D;
}
export class Harbor {
  group = new THREE.Group();
  private proto: THREE.Group;
  private vs: Vessel[] = [];
  constructor(m: Mats) {
    const b = new B();
    shipModel(b);
    this.proto = toObject(b, m);
  }
  update(sim: Sim, dtDay: number, t: number) {
    const s = sim.s;
    const ports = sim.live('port').filter((f) => f.state === 'run');
    const big = s.ships.filter((k) => !['scrap', 'alloy', 'zinc', 'flux'].includes(k.mat) && k.eta - s.t < 3.5);
    for (const sh of big) {
      if (this.vs.some((v) => v.ref === sh)) continue;
      const free = ports.find((p) => !this.vs.some((v) => v.port === p.id));
      if (!free) break;
      const o = this.proto.clone();
      this.group.add(o);
      this.vs.push({ ref: sh, port: free.id, z: free.y + 3, t: s.ships.includes(sh) && sh.eta <= s.t ? 1 : 0, o });
    }
    for (const v of this.vs) {
      const alive = v.ref && s.ships.includes(v.ref);
      if (v.t < 1) v.t = Math.min(1, v.t + dtDay / 3);
      else if (!alive) v.t += dtDay / 3.5;
      const ease = (k: number) => k * k * (3 - 2 * k);
      const bob = Math.sin(t * 0.8 + v.z) * 0.02;
      if (v.t <= 1) {
        const k = ease(v.t);
        v.o.position.set(SEA_X + 1.02 + (1 - k) * 6, bob - 0.02, v.z + (1 - k) * 40);
        v.o.rotation.y = (1 - k) * -0.12;
      } else {
        const k = ease(Math.min(1, v.t - 1));
        v.o.position.set(SEA_X + 1.02 + k * 6, bob - 0.02, v.z - k * 46);
        v.o.rotation.y = k * -0.12;
      }
    }
    for (const v of this.vs.filter((k) => k.t >= 2 || !ports.some((p) => p.id === k.port))) this.group.remove(v.o);
    this.vs = this.vs.filter((k) => k.t < 2 && ports.some((p) => p.id === k.port));
  }
  clear() {
    for (const v of this.vs) this.group.remove(v.o);
    this.vs = [];
  }
}

// ───────────────────────── 물류 흐름 표시 ─────────────────────────

export const FLOW_COLOR: Record<string, string> = {
  raw: '#a5532f',
  coal: '#2b2e32',
  iron: '#ff9a3c',
  scrap: '#6f8796',
  steel: '#ffd166',
  semi: '#ff5a26',
  product: '#3f9fd8',
};
export interface FlowLine {
  pts: [number, number, number][];
  color: string;
  t: number;
}

export class FlowView {
  mesh: THREE.InstancedMesh;
  private lines: { pts: THREE.Vector3[]; len: number[]; L: number; color: THREE.Color; n: number }[] = [];
  private cap = 900;
  constructor() {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.24);
    sh.lineTo(0.2, -0.04);
    sh.lineTo(0.2, -0.2);
    sh.lineTo(0, 0.08);
    sh.lineTo(-0.2, -0.2);
    sh.lineTo(-0.2, -0.04);
    const g = new THREE.ShapeGeometry(sh);
    g.rotateX(-Math.PI / 2);
    g.rotateY(Math.PI);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.95 }), this.cap);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
    this.mesh.setColorAt(0, new THREE.Color('#fff'));
  }
  set(ls: FlowLine[]) {
    this.lines = ls
      .filter((l) => l.pts.length > 1)
      .map((l) => {
        const pts = l.pts.map((p) => new THREE.Vector3(...p));
        const len = [0];
        for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
        const L = len[len.length - 1];
        return { pts, len, L, color: new THREE.Color(l.color), n: Math.max(1, Math.round(L / (l.t > 6000 ? 0.75 : l.t > 2000 ? 1.05 : 1.5))) };
      });
  }
  update(t: number) {
    if (!this.mesh.visible) return;
    let c = 0;
    for (const l of this.lines)
      for (let i = 0; i < l.n && c < this.cap; i++) {
        const s = (((i / l.n) * L0(l.L) + t * 1.3) % L0(l.L)) as number;
        let k = 1;
        while (k < l.pts.length - 1 && l.len[k] < s) k++;
        const a = l.pts[k - 1];
        const b = l.pts[k];
        const seg = l.len[k] - l.len[k - 1] || 1;
        P.lerpVectors(a, b, (s - l.len[k - 1]) / seg);
        Q.setFromAxisAngle(UP, Math.atan2(b.x - a.x, b.z - a.z));
        M.compose(P, Q, S1);
        this.mesh.setMatrixAt(c, M);
        this.mesh.setColorAt(c, l.color);
        c++;
      }
    this.mesh.count = c;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
const L0 = (l: number) => Math.max(0.01, l);
