// 연기·증기·불꽃 입자와 밤 조명 후광
import * as THREE from 'three';
import type { EmitKind } from './builder';

const VERT = `
attribute float size;
attribute vec4 tint;
attribute float add;
uniform float ppu;
varying vec4 vT;
varying float vA;
void main() {
  vT = tint;
  vA = add;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(size * ppu, 1.0, 420.0);
}`;
const FRAG = `
uniform float gain;
varying vec4 vT;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
#ifdef HALO
  float h = max(0.0, 1.0 - d);
  float a = h * h * (0.35 + 0.65 * h) * vT.a * gain;
#else
  float a = smoothstep(1.0, 0.25, d) * vT.a * gain;
#endif
  if (a < 0.004) discard;
  gl_FragColor = vec4(vT.rgb * a, a * (1.0 - vA));
}`;

function pointMat(halo = false) {
  return new THREE.ShaderMaterial({
    defines: halo ? { HALO: 1 } : {},
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { ppu: { value: 20 }, gain: { value: 1 } },
    transparent: true,
    depthWrite: false,
    depthTest: !halo,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

interface Look {
  color: [number, number, number][];
  size: number;
  grow: number;
  life: number;
  rise: number;
  alpha: number;
  add: number;
  grav: number;
}
const LOOK: Record<EmitKind, Look> = {
  steam: { color: [[1, 1, 1], [0.95, 0.97, 0.99]], size: 0.5, grow: 1.7, life: 2.4, rise: 0.62, alpha: 0.42, add: 0, grav: 0 },
  smoke: { color: [[0.62, 0.62, 0.63], [0.7, 0.69, 0.68]], size: 0.45, grow: 2.2, life: 4.2, rise: 0.5, alpha: 0.34, add: 0, grav: 0 },
  dust: { color: [[0.68, 0.55, 0.42], [0.6, 0.5, 0.42]], size: 0.45, grow: 1.6, life: 2.6, rise: 0.22, alpha: 0.26, add: 0, grav: 0 },
  flame: { color: [[1, 0.62, 0.18], [1, 0.42, 0.12], [1, 0.82, 0.4]], size: 0.4, grow: -0.7, life: 0.65, rise: 0.95, alpha: 0.75, add: 0.75, grav: 0 },
  spark: { color: [[1, 0.8, 0.35], [1, 0.62, 0.2]], size: 0.09, grow: -0.4, life: 0.7, rise: 0.9, alpha: 1, add: 0.9, grav: 2.4 },
};

const MAX = 2600;

export class Particles {
  points: THREE.Points;
  private mat = pointMat();
  private n = 0;
  private pos = new Float32Array(MAX * 3);
  private size = new Float32Array(MAX);
  private tint = new Float32Array(MAX * 4);
  private add = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private age = new Float32Array(MAX);
  private life = new Float32Array(MAX);
  private s0 = new Float32Array(MAX);
  private grow = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private al = new Float32Array(MAX);
  /** 해풍: 바다에서 내륙으로 */
  wind = new THREE.Vector2(-0.3, -0.1);

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('add', new THREE.BufferAttribute(this.add, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  spawn(kind: EmitKind, x: number, y: number, z: number, o: { size?: number; spread?: number; rise?: number; scale?: number } = {}) {
    if (this.n >= MAX) return;
    const L = LOOK[kind];
    const i = this.n++;
    const sp = o.spread ?? (kind === 'spark' ? 0.25 : 0.12);
    const R = () => Math.random() * 2 - 1;
    this.pos.set([x + R() * sp * 0.5, y, z + R() * sp * 0.5], i * 3);
    const v = kind === 'spark' ? 1 : 0.12;
    this.vel.set([R() * v, (o.rise ?? L.rise) * (0.75 + Math.random() * 0.5) * (kind === 'spark' ? 1 + Math.random() : 1), R() * v], i * 3);
    this.age[i] = 0;
    this.life[i] = L.life * (0.75 + Math.random() * 0.5);
    this.s0[i] = (o.size ?? L.size) * (o.scale ?? 1) * (0.8 + Math.random() * 0.4);
    this.grow[i] = L.grow;
    this.grav[i] = L.grav;
    this.al[i] = L.alpha;
    this.add[i] = L.add;
    const c = L.color[Math.floor(Math.random() * L.color.length)];
    this.tint.set([c[0], c[1], c[2], 0], i * 4);
  }

  update(dt: number, ppu: number, night: number) {
    this.mat.uniforms.ppu.value = ppu;
    const dim = 1 - night * 0.55;
    for (let i = 0; i < this.n; ) {
      this.age[i] += dt;
      const k = this.age[i] / this.life[i];
      if (k >= 1) {
        this.swap(i, --this.n);
        continue;
      }
      const a = i * 3;
      const light = this.grav[i] > 0 ? 0.15 : 1;
      this.vel[a + 1] -= this.grav[i] * dt;
      this.pos[a] += (this.vel[a] + this.wind.x * light * Math.min(1, k * 2)) * dt;
      this.pos[a + 1] = Math.max(0.03, this.pos[a + 1] + this.vel[a + 1] * (1 - k * 0.5) * dt);
      this.pos[a + 2] += (this.vel[a + 2] + this.wind.y * light * Math.min(1, k * 2)) * dt;
      this.size[i] = Math.max(0.01, this.s0[i] * (1 + this.grow[i] * k));
      const fade = k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88;
      this.tint[i * 4 + 3] = this.al[i] * fade * (this.add[i] > 0.5 ? 1 : dim);
      i++;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, this.n);
    for (const k of ['position', 'size', 'tint', 'add']) (g.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
  }
  private swap(i: number, j: number) {
    if (i === j) return;
    for (const a of [this.pos, this.vel]) for (let k = 0; k < 3; k++) a[i * 3 + k] = a[j * 3 + k];
    for (let k = 0; k < 4; k++) this.tint[i * 4 + k] = this.tint[j * 4 + k];
    for (const a of [this.size, this.add, this.age, this.life, this.s0, this.grow, this.grav, this.al]) a[i] = a[j];
  }
  clear() {
    this.n = 0;
  }
  get count() {
    return this.n;
  }
}

/** 밤에 켜지는 후광. 위치가 바뀔 때만 버퍼를 새로 만든다. */
export class Glows {
  points: THREE.Points;
  private mat = pointMat(true);
  constructor() {
    this.points = new THREE.Points(new THREE.BufferGeometry(), this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }
  set(list: { at: [number, number, number]; color: string; size: number }[]) {
    const n = list.length;
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const tint = new Float32Array(n * 4);
    const add = new Float32Array(n).fill(1);
    const c = new THREE.Color();
    list.forEach((l, i) => {
      pos.set(l.at, i * 3);
      size[i] = l.size * 3.4;
      c.set(l.color).convertLinearToSRGB();
      tint.set([c.r, c.g, c.b, 0.85], i * 4);
    });
    this.points.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    g.setAttribute('tint', new THREE.BufferAttribute(tint, 4));
    g.setAttribute('add', new THREE.BufferAttribute(add, 1));
    this.points.geometry = g;
  }
  update(ppu: number, night: number) {
    this.mat.uniforms.ppu.value = ppu;
    this.mat.uniforms.gain.value = night;
    this.points.visible = night > 0.02;
  }
}
