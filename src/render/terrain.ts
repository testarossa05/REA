// 지형: 부지, 바다, 주거지역, 정문, 부지 밖 풍경
import * as THREE from 'three';
import { GATE, H, SEA_X, TOWN, W, isSea, isTown } from '../sim/world';
import { B, seeded, toObject } from './builder';
import type { Mats } from './builder';
import { PAL, treeGeo } from './models';

const FAR = 72; // 부지 밖으로 그리는 폭(타일)

/** 부지 밖 언덕 높이. 부지 안은 평지다. */
function hill(x: number, z: number) {
  const out = Math.max(-x, -z, z - H, 0);
  if (out <= 2 || isSea(x, z)) return 0;
  const seaGap = Math.max(0, Math.min(1, (SEA_X - 4 - x) / 14, (100 - x - z) / 26));
  const n =
    Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09 - 0.4) * 0.5 +
    Math.sin(x * 0.047 - z * 0.061) * 0.7 +
    Math.sin((x + z) * 0.19) * 0.18 +
    0.55;
  // 정문 앞 도로가 지나는 골짜기는 낮게 둔다
  const valley = Math.min(1, Math.max(0, Math.abs(z - GATE.y - 0.5) - 5) / 14);
  const ramp = Math.min(1, (out - 2) / 22);
  return Math.max(0, n) * ramp * seaGap * valley * (z > H ? 2.2 : 5.2);
}

function mix(a: string, b: string, k: number) {
  return new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, k)));
}

function ground(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const r = seeded(77);
  const push = (x0: number, z0: number, s: number, c: THREE.Color, inside: boolean) => {
    const y = (x: number, z: number) => (inside ? 0 : hill(x, z));
    const p = [
      [x0, z0],
      [x0, z0 + s],
      [x0 + s, z0 + s],
      [x0 + s, z0],
    ].map(([x, z]) => new THREE.Vector3(x, y(x, z), z));
    for (const [a, b, d] of [
      [0, 1, 2],
      [0, 2, 3],
    ]) {
      // 경사면은 방향에 따라 살짝 다른 색
      const n = new THREE.Vector3().subVectors(p[b], p[a]).cross(new THREE.Vector3().subVectors(p[d], p[a])).normalize();
      const k = 1 + (n.x * 0.25 - n.z * 0.12);
      for (const q of [a, b, d]) {
        pos.push(p[q].x, p[q].y, p[q].z);
        col.push(c.r * k, c.g * k, c.b * k);
      }
    }
  };
  for (let z = 0; z < H; z++)
    for (let x = 0; x < W; x++) {
      if (isSea(x, z)) continue;
      const chk = (x + z) % 2 ? 0.035 : 0;
      const n = Math.sin(x * 0.32) * Math.cos(z * 0.27) * 0.5 + 0.5;
      let c = mix('#a5bd82', '#94b074', n * 0.75 + r() * 0.2 + chk);
      if (isTown(x, z)) c = mix('#c3c4a4', '#b7bd98', r());
      // 해안 매립지 쪽은 모래빛
      const shore = Math.min(SEA_X - x, isSea(x + 2, z + 2) ? 1.5 : 9);
      if (shore <= 3) c.lerp(new THREE.Color('#cdbf96'), 0.65 - shore * 0.17);
      push(x, z, 1, c, true);
    }
  const S = 4;
  for (let z = -FAR; z < H + FAR; z += S)
    for (let x = -FAR; x < W; x += S) {
      if (x >= 0 && z >= 0 && z < H && x < W) continue;
      // 해안선 근처는 1타일로 잘게
      const near = isSea(x + S, z + S) || isSea(x + S, z);
      const f = near ? 1 : S;
      for (let j = 0; j < S; j += f)
        for (let i = 0; i < S; i += f) {
          const X = x + i;
          const Z = z + j;
          if (isSea(X, Z)) continue;
          const h = hill(X + f / 2, Z + f / 2);
          const field = h < 0.35 && (Math.floor(X / 8) * 7 + Math.floor(Z / 8) * 13) % 5;
          let c = mix('#9cb67a', '#7f9f66', h / 4 + r() * 0.25);
          if (field === 1) c = mix('#c9bf83', '#bfb576', r());
          else if (field === 2) c = mix('#aebf77', '#a5b86d', r());
          else if (field === 3) c = mix('#8eae70', '#88a86a', r());
          if (isSea(X + 1, Z + 1)) c.lerp(new THREE.Color('#d6c79c'), 0.7);
          push(X, Z, f, c, false);
        }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const ROOFS = ['#c65a3e', '#3f6d8c', '#7a8f4a', '#8c4b3b', '#4d8f86', '#b9853a'];

function town(b: B) {
  const r = seeded(4242);
  // 마을 도로
  const roads: [number, number, number, number][] = [
    [TOWN.x0 + 6, TOWN.y0 + 6.5, 12, 0.5],
    [TOWN.x0 + 5.5, TOWN.y0 + 6, 0.5, 13],
  ];
  for (const [x, z, w, d] of roads) b.box(x, 0, z, w, 0.02, d, '#a7a59a');
  // 아파트 단지
  for (const [i, x, z, h] of [
    [0, 1.6, 1.8, 1.5],
    [1, 1.6, 3.6, 1.35],
    [2, 3.7, 1.8, 1.6],
    [3, 3.7, 3.6, 1.2],
  ] as const) {
    b.box(x, 0, z, 1.5, h, 0.5, '#e8e2d2', '#cfc8b6');
    b.box(x, 0, z + 0.253, 0.2, h * 0.98, 0.01, ['#c65a3e', '#3f6d8c'][i % 2]);
    b.strips(x, h * 0.25, z, 1.5, 0.5, 0.09, 7, 2);
    b.strips(x, h * 0.45, z, 1.5, 0.5, 0.09, 7, 2);
    b.strips(x, h * 0.65, z, 1.5, 0.5, 0.09, 7, 2);
    b.strips(x, h * 0.85, z, 1.5, 0.5, 0.09, 7, 2);
  }
  // 단독주택
  for (let gz = 0; gz < 12; gz++)
    for (let gx = 0; gx < 11; gx++) {
      const x = gx + 0.9;
      const z = gz + 0.9;
      if (x < 5.2 && z < 5) continue;
      if (Math.abs(x - 5.5) < 0.85 || Math.abs(z - 6.5) < 0.85) continue;
      const k = r();
      if (k < 0.36) {
        const w = 0.5 + r() * 0.18;
        const h = 0.24 + r() * 0.16;
        b.shed(x, 0, z, w, h, w * 0.85, 0.17, r() < 0.5 ? '#efe7d5' : '#dcd3bf', ROOFS[Math.floor(r() * ROOFS.length)], r() < 0.5 ? 'x' : 'z');
        b.strips(x, h * 0.4, z, w, w * 0.85, h * 0.32, 2, 2);
      } else if (k < 0.5) b.push().move(x + r() * 0.2, 0, z + r() * 0.2), treeGeo(b, r() < 0.5 ? 2 : 1), b.pop();
    }
  // 학교
  b.box(8.6, 0, 2.3, 2.2, 0.55, 0.6, '#e9cfa8', '#b0573f');
  b.strips(8.6, 0.2, 2.3, 2.2, 0.6, 0.12, 9, 2);
  b.box(8.6, 0, 3.7, 2.2, 0.015, 1.5, '#cdb588');
  b.lamp([5.5, 0.4, 6.5], '#ffe2a8', 1.6);
  b.lamp([2.5, 0.6, 2.8], '#ffe2a8', 1.6);
  b.lamp([8.6, 0.5, 9.5], '#ffe2a8', 1.6);
}

function gate(b: B) {
  const z = GATE.y + 0.5;
  // 부지 밖 국도
  b.box(-FAR / 2, 0.0, z, FAR, 0.025, 0.86, '#7b7f82');
  for (let x = -FAR + 1; x < -0.5; x += 1) b.box(x, 0.025, z, 0.5, 0.006, 0.05, '#e9dfc4');
  // 정문
  for (const s of [-1, 1]) b.box(-0.35, 0, z + s * 0.72, 0.26, 0.9, 0.26, PAL.white, PAL.red);
  b.box(-0.35, 0.86, z, 0.3, 0.3, 1.75, PAL.blueD, PAL.blueD);
  b.box(-0.19, 0.93, z, 0.02, 0.16, 1.2, PAL.yellow);
  b.box(-0.35, 0, z + 1.35, 0.6, 0.42, 0.7, PAL.white, PAL.blueD);
  b.strips(-0.35, 0.2, z + 1.35, 0.6, 0.7, 0.13, 2, 3);
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) b.box(-0.35, 0, z + s * (2.4 + k * 1.05) + (s > 0 ? 0.4 : 0), 0.05, 0.32, 0.95, '#d6d1c2');
  b.lamp([-0.1, 0.9, z], '#ffe2a8', 1.2);
}

function coast(b: B) {
  // 안벽
  b.box(SEA_X + 0.03, -0.34, 28.5, 0.16, 0.38, 58, '#aaa596', '#c4bfb0');
  const r = seeded(9);
  // 남쪽 해안의 갯바위
  for (let i = 0; i < 90; i++) {
    const z = 57.5 + r() * 60;
    const x = 50 - (z - 57) + 0.9 + r() * 1.1;
    const s = 0.16 + r() * 0.34;
    b.push().move(x, -0.28, z).rotY(r() * 3);
    b.box(0, 0, 0, s * 1.3, s, s, r() < 0.5 ? '#8f8b80' : '#7d7a71');
    b.pop();
  }
  for (let i = 0; i < 60; i++) {
    const z = -r() * 66;
    const s = 0.16 + r() * 0.34;
    b.push().move(SEA_X + 0.1 + r() * 0.7, -0.28, z).rotY(r() * 3);
    b.box(0, 0, 0, s * 1.3, s, s, r() < 0.5 ? '#8f8b80' : '#7d7a71');
    b.pop();
  }
  // 방파제와 등대
  for (let i = 0; i < 46; i++) {
    const s = 0.5 + r() * 0.3;
    b.push().move(76 + (r() - 0.5) * 0.7, -0.5, 6 + i * 0.52).rotY(r() * 3);
    b.box(0, 0, 0, s, s, s, r() < 0.5 ? '#a19c8e' : '#8f8b80');
    b.pop();
  }
  b.cyl(76, 0.1, 30, 0.55, 0.5, 0.3, '#b9b4a6', 12);
  b.cyl(76, 0.4, 30, 0.24, 0.16, 1.2, PAL.white, 12);
  b.cyl(76, 0.75, 30, 0.215, 0.2, 0.24, PAL.red, 12);
  b.cyl(76, 1.6, 30, 0.2, 0.2, 0.05, PAL.red, 12);
  b.hot(() => b.cyl(76, 1.65, 30, 0.1, 0.1, 0.16, '#ffe9a8', 8));
  b.dome(76, 1.81, 30, 0.13, PAL.red, 10, 0.8);
  b.lamp([76, 1.75, 30], '#fff2c0', 2.6);
}

function outskirts(b: B) {
  const r = seeded(31);
  // 송전탑: 북서쪽 언덕에서 부지로
  for (let i = 0; i < 6; i++) {
    const x = -6 - i * 9;
    const z = 24 - i * 3.5;
    const y = hill(x, z);
    b.push().move(x, y, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam([sx * 0.34, 0, sz * 0.34], [sx * 0.06, 2.4, sz * 0.06], 0.035, 0.035, '#9aa3a7');
    for (const h of [1.7, 2.05, 2.4]) b.box(0, h, 0, 0.05, 0.04, 1.3 - (h - 1.7) * 0.6, '#9aa3a7');
    b.pop();
  }
  // 농가
  for (let i = 0; i < 46; i++) {
    const x = -4 - r() * 55;
    const z = -20 + r() * 110;
    const y = hill(x, z);
    if (y > 0.6 || Math.abs(z - GATE.y - 0.5) < 2) continue;
    b.push().move(x, y - 0.03, z).rotY(r() * 3);
    b.shed(0, 0, 0, 0.6, 0.28, 0.46, 0.17, '#e9e0cc', ROOFS[Math.floor(r() * ROOFS.length)], 'x');
    b.strips(0, 0.12, 0, 0.6, 0.46, 0.1, 3, 1);
    b.pop();
  }
}

export interface Terrain {
  group: THREE.Group;
  lamps: { at: [number, number, number]; color: string; size: number }[];
  update: (t: number) => void;
  /** 부지 밖 나무(계절색을 부지 안 나무와 함께 바꾸기 위해 노출) */
  farTrees: { x: number; y: number; z: number; k: 1 | 2; s: number }[];
}

export function makeTerrain(m: Mats): Terrain {
  const group = new THREE.Group();
  const g = new THREE.Mesh(ground(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  g.receiveShadow = true;
  group.add(g);

  // 바다
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(260, 330), new THREE.MeshLambertMaterial({ color: '#5fa3b8' }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(64 + 40, -0.24, 32);
  sea.receiveShadow = true;
  group.add(sea);
  const shallow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 58), new THREE.MeshLambertMaterial({ color: '#7fbac7' }));
  shallow.rotation.x = -Math.PI / 2;
  shallow.position.set(SEA_X + 0.8, -0.235, 28.5);
  group.add(shallow);

  // 물결
  const r = seeded(5);
  const N = 210;
  const waves = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.045), new THREE.MeshBasicMaterial({ color: '#d4ecef', transparent: true, opacity: 0.55, depthWrite: false }), N);
  waves.frustumCulled = false;
  const ws = [...Array(N)].map(() => {
    let x = 0;
    let z = 0;
    do {
      x = 20 + r() * 100;
      z = -44 + r() * 150;
    } while (!isSea(x - 1.5, z - 1.5) || x < 20);
    return { x, z, p: r() * 6.28, w: 0.5 + r() * 0.9, v: 0.5 + r() * 0.5 };
  });
  group.add(waves);

  const b = new B();
  town(b);
  gate(b);
  coast(b);
  outskirts(b);
  const o = toObject(b, m);
  group.add(o);

  const farTrees: Terrain['farTrees'] = [];
  const q = seeded(88);
  for (let i = 0; i < 1500; i++) {
    const x = -FAR + q() * (SEA_X + FAR - 2);
    const z = -FAR + q() * (H + FAR * 2);
    if (x > -0.6 && z > -0.6 && z < H + 0.6) continue;
    if (isSea(x + 1, z + 1) || Math.abs(z - GATE.y - 0.5) < 1.2) continue;
    const y = hill(x, z);
    const dens = Math.sin(x * 0.21) * Math.cos(z * 0.17) + (y > 0.8 ? 0.7 : -0.1);
    if (dens < q() - 0.15) continue;
    farTrees.push({ x, y: y - 0.05, z, k: q() < 0.6 ? 1 : 2, s: 0.8 + q() * 0.7 });
  }

  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const P = new THREE.Vector3();
  const S = new THREE.Vector3();
  return {
    group,
    lamps: b.lamps,
    farTrees,
    update(t) {
      ws.forEach((w, i) => {
        const k = Math.sin(t * w.v + w.p);
        P.set(w.x + t * 0.05 - Math.floor((t * 0.05) / 3) * 3, -0.225, w.z + k * 0.12);
        S.set(Math.max(0, k) * w.w, 1, 1);
        M.compose(P, Q, S);
        waves.setMatrixAt(i, M);
      });
      waves.instanceMatrix.needsUpdate = true;
    },
  };
}
