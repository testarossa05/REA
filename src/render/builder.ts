// 저폴리 모델 제작 도구: 도형을 쌓아 정점색 지오메트리 하나로 합친다
import * as THREE from 'three';

export type V3 = [number, number, number];

/** 삼각형을 모아 두는 버퍼 */
class Geo {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, k: THREE.Color, ao: boolean) {
    const n = tmpN.copy(b).sub(a).cross(tmpE.copy(c).sub(a)).normalize();
    for (const v of [a, b, c]) {
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(n.x, n.y, n.z);
      // 바닥에 가까울수록 살짝 어둡게: 값싼 접지 음영
      const s = ao ? 0.8 + 0.2 * Math.min(1, Math.max(0, v.y) / 0.55) : 1;
      this.col.push(k.r * s, k.g * s, k.b * s);
    }
  }
  build() {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}
const tmpN = new THREE.Vector3();
const tmpE = new THREE.Vector3();
const colorCache = new Map<string, THREE.Color>();
const C = (hex: string) => {
  let c = colorCache.get(hex);
  if (!c) colorCache.set(hex, (c = new THREE.Color(hex)));
  return c;
};

export type EmitKind = 'steam' | 'smoke' | 'dust' | 'flame' | 'spark';
export interface Emitter {
  at: V3;
  kind: EmitKind;
  /** 최대부하에서 초당 입자 수 */
  rate: number;
  size?: number;
  spread?: number;
  rise?: number;
  /** 이 업그레이드가 있으면 배출이 줄어든다 */
  cut?: string;
  /** 부생가스를 방산할 때만 켜지는 불꽃 */
  flare?: boolean;
}
export type MatKind = 'solid' | 'glow' | 'win';

export interface MovingPart {
  geo: B;
  at: V3;
  /** 모델 전체 배율이 걸린 경우의 바깥 변환 */
  m: THREE.Matrix4;
  /** 시간(초), 부하(0..1)에 따라 위치·회전을 바꾼다 */
  move: (o: THREE.Object3D, t: number, load: number) => void;
}

/** 원료·제품 더미: 재고 비율로 높이가 변한다 */
export interface Pile {
  mat: string;
  at: V3;
  size: V3;
  color: string;
  kind: 'ridge' | 'slabs' | 'coils' | 'scrap';
}

export class B {
  solid = new Geo();
  glow = new Geo();
  win = new Geo();
  emit: Emitter[] = [];
  parts: MovingPart[] = [];
  piles: Pile[] = [];
  /** 밤에 켜지는 점광(후광 스프라이트) 위치 */
  lamps: { at: V3; color: string; size: number }[] = [];
  private target: MatKind = 'solid';
  private m = new THREE.Matrix4();
  private saved: THREE.Matrix4[] = [];

  // ── 변환 ──
  push() {
    this.saved.push(this.m.clone());
    return this;
  }
  pop() {
    this.m = this.saved.pop() ?? new THREE.Matrix4();
    return this;
  }
  move(x: number, y: number, z: number) {
    this.m.multiply(new THREE.Matrix4().makeTranslation(x, y, z));
    return this;
  }
  rotY(a: number) {
    this.m.multiply(new THREE.Matrix4().makeRotationY(a));
    return this;
  }
  scale(x: number, y = x, z = x) {
    this.m.multiply(new THREE.Matrix4().makeScale(x, y, z));
    return this;
  }
  on(k: MatKind) {
    this.target = k;
    return this;
  }
  private geo() {
    return this[this.target];
  }
  quadPts(a: V3, b: V3, c: V3, d: V3, hex: string) {
    const g = this.geo();
    const k = C(hex);
    const ao = this.target === 'solid';
    const v = [a, b, c, d].map((p) => new THREE.Vector3(...p).applyMatrix4(this.m));
    g.tri(v[0], v[1], v[2], k, ao);
    g.tri(v[0], v[2], v[3], k, ao);
  }
  private triPts(a: V3, b: V3, c: V3, hex: string) {
    const v = [a, b, c].map((p) => new THREE.Vector3(...p).applyMatrix4(this.m));
    this.geo().tri(v[0], v[1], v[2], C(hex), this.target === 'solid');
  }

  // ── 기본 도형 ──
  /** 바닥 중심 (x,y,z), 크기 w×h×d. top을 주면 윗면 색을 따로 쓴다 */
  box(x: number, y: number, z: number, w: number, h: number, d: number, hex: string, top?: string) {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    const y1 = y + h;
    this.quadPts([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top ?? hex);
    this.quadPts([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], hex);
    this.quadPts([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], hex);
    this.quadPts([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], hex);
    this.quadPts([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], hex);
    if (y > 0.02) this.quadPts([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], hex);
    return this;
  }
  /** 원기둥/원뿔대 */
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, hex: string, seg = 12, top?: string, open = false) {
    const y1 = y + h;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const b = ((i + 1) / seg) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const cb = Math.cos(b);
      const sb = Math.sin(b);
      this.quadPts([x + cb * r0, y, z + sb * r0], [x + ca * r0, y, z + sa * r0], [x + ca * r1, y1, z + sa * r1], [x + cb * r1, y1, z + sb * r1], hex);
      if (r1 > 0.001 && !open) this.triPts([x, y1, z], [x + cb * r1, y1, z + sb * r1], [x + ca * r1, y1, z + sa * r1], top ?? hex);
    }
    return this;
  }
  /** 회전체: [반지름, 높이] 목록 */
  lathe(x: number, y: number, z: number, prof: [number, number, string?][], hex: string, seg = 14) {
    for (let i = 0; i + 1 < prof.length; i++) {
      const [r0, h0] = prof[i];
      const [r1, h1, c] = prof[i + 1];
      this.cyl(x, y + h0, z, r0, r1, h1 - h0, c ?? hex, seg, c ?? hex, i + 2 < prof.length);
    }
    return this;
  }
  dome(x: number, y: number, z: number, r: number, hex: string, seg = 12, k = 1) {
    const n = 4;
    const prof: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * (Math.PI / 2);
      prof.push([Math.cos(a) * r, Math.sin(a) * r * k]);
    }
    return this.lathe(x, y, z, prof, hex, seg);
  }
  ball(x: number, y: number, z: number, r: number, hex: string, seg = 12) {
    const n = 8;
    const prof: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + (i / n) * Math.PI;
      prof.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r + r]);
    }
    return this.lathe(x, y, z, prof, hex, seg);
  }
  /** 두 점을 잇는 각기둥(관·보·컨베이어) */
  beam(p: V3, q: V3, w: number, h: number, hex: string, top?: string) {
    const a = new THREE.Vector3(...p);
    const b = new THREE.Vector3(...q);
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 1e-5) return this;
    dir.normalize();
    const up = Math.abs(dir.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const side = dir.clone().cross(up).normalize().multiplyScalar(w / 2);
    const u = side.clone().cross(dir).normalize().multiplyScalar(h / 2);
    const P = (o: THREE.Vector3, s: number, t: number): V3 => {
      const v = o.clone().addScaledVector(side, s).addScaledVector(u, t);
      return [v.x, v.y, v.z];
    };
    const a0 = P(a, -1, -1);
    const a1 = P(a, 1, -1);
    const a2 = P(a, 1, 1);
    const a3 = P(a, -1, 1);
    const b0 = P(b, -1, -1);
    const b1 = P(b, 1, -1);
    const b2 = P(b, 1, 1);
    const b3 = P(b, -1, 1);
    this.quadPts(a3, a2, b2, b3, top ?? hex);
    this.quadPts(a1, a0, b0, b1, hex);
    this.quadPts(a2, a1, b1, b2, hex);
    this.quadPts(a0, a3, b3, b0, hex);
    this.quadPts(a0, a1, a2, a3, hex);
    this.quadPts(b1, b0, b3, b2, hex);
    return this;
  }
  /** 둥근 관. 여러 점을 이으면 꺾인 배관이 된다 */
  pipe(pts: V3[], r: number, hex: string, seg = 7) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = new THREE.Vector3(...pts[i]);
      const b = new THREE.Vector3(...pts[i + 1]);
      const d = b.clone().sub(a);
      if (d.lengthSq() < 1e-8) continue;
      d.normalize();
      const up = Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const s = d.clone().cross(up).normalize();
      const u = s.clone().cross(d).normalize();
      const ring = (o: THREE.Vector3): V3[] =>
        [...Array(seg)].map((_, k) => {
          const t = (k / seg) * Math.PI * 2;
          const v = o
            .clone()
            .addScaledVector(s, Math.cos(t) * r)
            .addScaledVector(u, Math.sin(t) * r);
          return [v.x, v.y, v.z];
        });
      const A = ring(a);
      const Bk = ring(b);
      for (let k = 0; k < seg; k++) {
        const n = (k + 1) % seg;
        this.quadPts(A[n], A[k], Bk[k], Bk[n], hex);
      }
      if (i + 2 < pts.length) this.ball(pts[i + 1][0], pts[i + 1][1] - r, pts[i + 1][2], r, hex, seg);
    }
    return this;
  }

  // ── 건물 부품 ──
  /** 박공지붕 건물. axis='x'면 용마루가 x방향 */
  shed(x: number, y: number, z: number, w: number, h: number, d: number, rise: number, wall: string, roof: string, axis: 'x' | 'z' = 'z', over = 0.05) {
    this.box(x, y, z, w, h, d, wall);
    const x0 = x - w / 2 - over;
    const x1 = x + w / 2 + over;
    const z0 = z - d / 2 - over;
    const z1 = z + d / 2 + over;
    const y0 = y + h - 0.01;
    const y1 = y + h + rise;
    if (axis === 'z') {
      this.quadPts([x0, y0, z1], [x, y1, z1], [x, y1, z0], [x0, y0, z0], roof);
      this.quadPts([x, y1, z1], [x1, y0, z1], [x1, y0, z0], [x, y1, z0], roof);
      this.triPts([x0, y0, z1], [x1, y0, z1], [x, y1, z1], wall);
      this.triPts([x1, y0, z0], [x0, y0, z0], [x, y1, z0], wall);
    } else {
      this.quadPts([x0, y0, z1], [x1, y0, z1], [x1, y1, z], [x0, y1, z], roof);
      this.quadPts([x0, y1, z], [x1, y1, z], [x1, y0, z0], [x0, y0, z0], roof);
      this.triPts([x1, y0, z1], [x1, y0, z0], [x1, y1, z], wall);
      this.triPts([x0, y0, z0], [x0, y0, z1], [x0, y1, z], wall);
    }
    return this;
  }
  /** 지붕 위 환기 모니터 */
  monitor(x: number, y: number, z: number, w: number, h: number, d: number, hex: string) {
    this.box(x, y, z, w, h, d, '#30393f');
    this.box(x, y + h, z, w + 0.1, 0.04, d + 0.06, hex);
    return this;
  }
  /** 벽면 띠창: face = 바라보는 방향 */
  strip(x: number, y: number, z: number, len: number, h: number, face: 'x+' | 'x-' | 'z+' | 'z-', n = 1) {
    const t = this.target;
    this.target = 'win';
    const e = 0.012;
    const gap = n > 1 ? 0.18 * (len / n) : 0;
    const L = len / n;
    for (let i = 0; i < n; i++) {
      const c = -len / 2 + L * (i + 0.5);
      const a = c - (L - gap) / 2;
      const b = c + (L - gap) / 2;
      if (face === 'z+') this.quadPts([x + a, y, z + e], [x + b, y, z + e], [x + b, y + h, z + e], [x + a, y + h, z + e], '#ffffff');
      if (face === 'z-') this.quadPts([x + b, y, z - e], [x + a, y, z - e], [x + a, y + h, z - e], [x + b, y + h, z - e], '#ffffff');
      if (face === 'x+') this.quadPts([x + e, y, z + b], [x + e, y, z + a], [x + e, y + h, z + a], [x + e, y + h, z + b], '#ffffff');
      if (face === 'x-') this.quadPts([x - e, y, z + a], [x - e, y, z + b], [x - e, y + h, z + b], [x - e, y + h, z + a], '#ffffff');
    }
    this.target = t;
    return this;
  }
  /** 사방 띠창 */
  strips(x: number, y: number, z: number, w: number, d: number, h: number, nx: number, nz: number) {
    this.strip(x, y, z + d / 2, w * 0.86, h, 'z+', nx);
    this.strip(x, y, z - d / 2, w * 0.86, h, 'z-', nx);
    this.strip(x + w / 2, y, z, d * 0.86, h, 'x+', nz);
    this.strip(x - w / 2, y, z, d * 0.86, h, 'x-', nz);
    return this;
  }
  /** 굴뚝: 상단에 항공장애 표시 띠 */
  stack(x: number, z: number, r: number, h: number, hex = '#c9c5bb', bands = true, y = 0) {
    const seg = 10;
    if (!bands) return this.cyl(x, y, z, r * 1.25, r, h, hex, seg, '#2b2f33');
    const b = h * 0.12;
    this.cyl(x, y, z, r * 1.3, r * 1.08, h - 3 * b, hex, seg);
    this.cyl(x, y + h - 3 * b, z, r * 1.08, r * 1.05, b, '#c8452e', seg);
    this.cyl(x, y + h - 2 * b, z, r * 1.05, r * 1.02, b, '#ece7dc', seg);
    this.cyl(x, y + h - b, z, r * 1.02, r, b, '#c8452e', seg, '#2b2f33');
    return this;
  }
  /** 철골 격자탑 */
  frame(x: number, y: number, z: number, w: number, h: number, d: number, floors: number, hex: string, t = 0.05, open = false) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) this.box(x + (sx * w) / 2, y, z + (sz * d) / 2, t, h, t, hex);
    for (let i = 1; i <= floors; i++) {
      const yy = y + (h * i) / floors;
      this.box(x, yy - t, z + d / 2, w, t, t, hex);
      this.box(x, yy - t, z - d / 2, w, t, t, hex);
      this.box(x + w / 2, yy - t, z, t, t, d, hex);
      this.box(x - w / 2, yy - t, z, t, t, d, hex);
    }
    for (let i = 0; i < floors; i++) {
      const a = y + (h * i) / floors;
      const b = y + (h * (i + 1)) / floors;
      const s = i % 2 ? 1 : -1;
      if (!open) {
        this.beam([x - (s * w) / 2, a, z + d / 2], [x + (s * w) / 2, b, z + d / 2], t * 0.6, t * 0.6, hex);
        this.beam([x + w / 2, a, z - (s * d) / 2], [x + w / 2, b, z + (s * d) / 2], t * 0.6, t * 0.6, hex);
      }
      this.beam([x - (s * w) / 2, a, z - d / 2], [x + (s * w) / 2, b, z - d / 2], t * 0.6, t * 0.6, hex);
      this.beam([x - w / 2, a, z - (s * d) / 2], [x - w / 2, b, z + (s * d) / 2], t * 0.6, t * 0.6, hex);
    }
    return this;
  }
  /** 난간 달린 작업 발판 */
  deck(x: number, y: number, z: number, w: number, d: number, hex = '#5c666e', rail = '#f0b43a') {
    this.box(x, y, z, w, 0.035, d, hex);
    const h = 0.1;
    const t = 0.018;
    this.box(x, y + h, z + d / 2, w, t, t, rail);
    this.box(x, y + h, z - d / 2, w, t, t, rail);
    this.box(x + w / 2, y + h, z, t, t, d, rail);
    this.box(x - w / 2, y + h, z, t, t, d, rail);
    return this;
  }
  /** 경사 컨베이어 갤러리(지지 다리 포함) */
  gallery(p: V3, q: V3, hex = '#7d8790', roof = '#b8bfc4', w = 0.24) {
    this.beam(p, q, w, 0.2, hex, roof);
    const n = Math.max(1, Math.floor(Math.hypot(q[0] - p[0], q[2] - p[2]) / 1.3));
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      const x = p[0] + (q[0] - p[0]) * t;
      const y = p[1] + (q[1] - p[1]) * t;
      const z = p[2] + (q[2] - p[2]) * t;
      if (y > 0.35) this.box(x, 0, z, 0.07, y - 0.08, 0.07, '#5c666e');
    }
    return this;
  }
  /** 콘크리트 기초판 */
  pad(w: number, d: number, hex = '#b3aea2', edge = '#99948a') {
    this.box(0, 0, 0, w - 0.06, 0.05, d - 0.06, edge, hex);
    return this;
  }
  tank(x: number, y: number, z: number, r: number, h: number, hex: string, top?: string, seg = 14) {
    this.cyl(x, y, z, r, r, h, hex, seg, top ?? hex);
    this.dome(x, y + h, z, r, top ?? hex, seg, 0.35);
    return this;
  }
  /** 눕힌 원통 탱크 */
  drum(x: number, y: number, z: number, r: number, len: number, hex: string, axis: 'x' | 'z' = 'x') {
    if (axis === 'x') this.pipe([[x - len / 2, y, z], [x + len / 2, y, z]], r, hex, 10);
    else this.pipe([[x, y, z - len / 2], [x, y, z + len / 2]], r, hex, 10);
    const e = len / 2;
    const cap = (cx: number, cz: number, s: number) => {
      const n = 10;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const b = ((k + 1) / n) * Math.PI * 2;
        const P = (t: number): V3 => (axis === 'x' ? [cx, y + Math.sin(t) * r, cz + Math.cos(t) * r] : [cx + Math.cos(t) * r, y + Math.sin(t) * r, cz]);
        const flip = axis === 'x' ? s < 0 : s > 0;
        if (flip) this.triPts([cx, y, cz], P(a), P(b), hex);
        else this.triPts([cx, y, cz], P(b), P(a), hex);
      }
    };
    if (axis === 'x') {
      cap(x - e, z, -1);
      cap(x + e, z, 1);
    } else {
      cap(x, z - e, -1);
      cap(x, z + e, 1);
    }
    return this;
  }
  /** 빛나는 쇳물·적열재 */
  hot(f: () => void) {
    const t = this.target;
    this.target = 'glow';
    f();
    this.target = t;
    return this;
  }
  /** 현재 변환을 적용한 좌표 */
  private world(p: V3): V3 {
    const v = new THREE.Vector3(...p).applyMatrix4(this.m);
    return [v.x, v.y, v.z];
  }
  lamp(at: V3, color = '#ffb45a', size = 1) {
    this.lamps.push({ at: this.world(at), color, size });
    return this;
  }
  puff(at: V3, kind: EmitKind, rate: number, o: Partial<Emitter> = {}) {
    this.emit.push({ at: this.world(at), kind, rate, ...o });
    return this;
  }
  part(at: V3, make: (b: B) => void, move: MovingPart['move']) {
    const b = new B();
    make(b);
    this.parts.push({ geo: b, at, move, m: this.m.clone() });
    return this;
  }
  pile(p: Pile) {
    this.piles.push(p);
    return this;
  }
}

/** 재질 묶음: 장면 전체가 공유한다 */
export interface Mats {
  solid: THREE.Material;
  glow: THREE.MeshBasicMaterial;
  win: THREE.MeshBasicMaterial;
  /** 멈춘 설비의 식은 쇳물 */
  cold: THREE.Material;
}

/** B를 Object3D로 만든다 */
export function toObject(b: B, m: Mats, shadow = true): THREE.Group {
  const g = new THREE.Group();
  const s = b.solid.build();
  if (s) {
    const mesh = new THREE.Mesh(s, m.solid);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  const gl = b.glow.build();
  if (gl) g.add(new THREE.Mesh(gl, m.glow));
  const w = b.win.build();
  if (w) g.add(new THREE.Mesh(w, m.win));
  return g;
}

/** 결정적 난수(모델 장식용) */
export function seeded(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
