// 공유 재질과 재고 더미
import * as THREE from 'three';
import { B, seeded, toObject } from './builder';
import type { Mats, Pile } from './builder';

export function makeMats(): Mats {
  return {
    solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    win: new THREE.MeshBasicMaterial({ color: '#35505f' }),
    cold: new THREE.MeshLambertMaterial({ vertexColors: true, color: '#4a3630' }),
  };
}

/** 밤(1)일수록 창에 불이 켜지고 쇳물이 도드라진다 */
export function setGlow(m: Mats, night: number) {
  m.win.color.set('#35505f').lerp(new THREE.Color('#ffd27a'), Math.min(1, night * 1.2));
}

/** 재고 비율 fill(0..1)에 맞춘 더미 */
export function pileMesh(p: Pile, fill: number, m: Mats): THREE.Group {
  const b = new B();
  drawPile(b, p, fill);
  const g = toObject(b, m);
  g.position.set(...p.at);
  return g;
}

function shade(hex: string, k: number) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
}

export function drawPile(b: B, p: Pile, fill: number) {
  const [w, h, d] = p.size;
  const f = Math.max(0, Math.min(1, fill));
  if (f < 0.01) return;
  const r = seeded(Math.round(p.at[0] * 100 + p.at[2] * 7919 + w * 31));
  if (p.kind === 'ridge') {
    // 스태커가 쌓은 삼각단면 더미: 재고가 늘면 길이와 높이가 함께 자란다
    const L = d * (0.25 + 0.75 * Math.min(1, f * 1.4));
    const k = Math.min(1, 0.35 + f * 0.75);
    const H = h * k;
    const W = w * (0.55 + 0.45 * k);
    const z0 = -d / 2;
    const n = Math.max(3, Math.round(L / 0.45));
    const ridge = [...Array(n + 1)].map((_, i) => H * (0.86 + r() * 0.24) * (i === 0 || i === n ? 0 : 1));
    const cap = Math.min(0.42, L * 0.25);
    const zs = ridge.map((_, i) => (i === 0 ? z0 : i === n ? z0 + L : z0 + cap + ((L - 2 * cap) * (i - 1)) / Math.max(1, n - 2)));
    for (let i = 0; i < n; i++) {
      const a = zs[i];
      const c = zs[i + 1];
      const wa = i === 0 ? 0.3 : 1;
      const wc = i === n - 1 ? 0.3 : 1;
      const col = shade(p.color, 0.92 + r() * 0.16);
      b.quadPts([-(W / 2) * wa, 0, c], [0, ridge[i + 1], c], [0, ridge[i], a], [-(W / 2) * wa, 0, a], col);
      b.quadPts([0, ridge[i + 1], c], [(W / 2) * wc, 0, c], [(W / 2) * wa, 0, a], [0, ridge[i], a], shade(col, 1.06));
      if (i === 0) b.quadPts([-(W / 2) * wa, 0, a], [-(W / 2), 0, c], [0, ridge[1], c], [0, 0, a], col);
      if (i === n - 1) b.quadPts([-(W / 2), 0, a], [-(W / 2) * wc, 0, c], [0, 0, c], [0, ridge[i], a], col);
    }
    return;
  }
  if (p.kind === 'scrap') {
    const cols = [p.color, shade(p.color, 0.8), shade(p.color, 1.2), '#8b5a44', '#6d7880'];
    const n = Math.round(26 + 70 * f);
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1;
      const v = r() * 2 - 1;
      const k = Math.max(0, 1 - Math.max(Math.abs(u), Math.abs(v)));
      const y = Math.min(1, k * 1.5) * h * (0.25 + 0.75 * f) * r();
      const s = 0.09 + r() * 0.13;
      b.push().move((u * w) / 2, y, (v * d) / 2).rotY(r() * 3);
      b.box(0, 0, 0, s * (0.8 + r()), s * 0.6, s * (0.5 + r() * 0.8), cols[Math.floor(r() * cols.length)]);
      b.pop();
    }
    return;
  }
  if (p.kind === 'slabs') {
    const nx = Math.max(1, Math.round(w / 0.62));
    const nz = Math.max(1, Math.round(d / 0.8));
    const layers = 7;
    const total = Math.ceil(nx * nz * layers * f);
    const sw = w / nx;
    const sd = d / nz;
    let c = 0;
    for (let l = 0; l < layers; l++)
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          if (c++ >= total) return;
          b.box(-w / 2 + sw * (i + 0.5), (l * h) / layers, -d / 2 + sd * (j + 0.5), sw * 0.9, (h / layers) * 0.86, sd * 0.9, shade(p.color, 0.88 + r() * 0.24));
        }
    return;
  }
  // 코일
  const R = Math.min(0.13, h * 0.3);
  const nx = Math.max(1, Math.floor(w / 0.3));
  const nz = Math.max(1, Math.floor(d / (R * 2.08)));
  const total = Math.ceil(nx * nz * 1.8 * f);
  let c = 0;
  for (const l of [0, 1])
    for (let j = 0; j < nz - l; j++)
      for (let i = 0; i < nx; i++) {
        if (c++ >= total) return;
        const x = -w / 2 + (w / nx) * (i + 0.5);
        const z = -d / 2 + (d / nz) * (j + 0.5 + l * 0.5);
        b.drum(x, R + l * R * 1.72, z, R, (w / nx) * 0.72, shade(p.color, 0.86 + r() * 0.26), 'x');
      }
}
