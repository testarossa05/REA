// 설비 모델. 원점은 부지 중심, x는 폭, z는 길이 방향이다.
// 공정의 핵심부가 보이도록 앞쪽(+x, +z) 지붕을 연 디오라마 방식으로 만든다.
import type { FacType } from '../sim/types';
import { B, seeded } from './builder';
import type { V3 } from './builder';

export const PAL = {
  conc: '#b9b4a6',
  concD: '#989386',
  steel: '#66727b',
  steelL: '#8b979f',
  dark: '#343b41',
  rust: '#8f4e32',
  rail: '#a5a19a',
  yellow: '#e9ab2e',
  red: '#c2432b',
  white: '#ece8de',
  silver: '#cfd3d2',
  blue: '#4f7f9f',
  blueD: '#33566f',
  blueL: '#8fb0c2',
  teal: '#4d8f86',
  tealD: '#2f6660',
  green: '#6f9463',
  greenD: '#4b6d47',
  cream: '#dccfae',
  brick: '#a8553c',
  hot: '#ff9a3c',
  hotY: '#ffd166',
  hotR: '#ff5a26',
  water: '#5fa8c4',
  gas: '#c78d3b',
  pipe: '#aab4b9',
  dirt: '#8b7a63',
} as const;
const P = PAL;

export type ModelFn = (b: B, up: (id: string) => boolean) => void;

// ───────────────────────── 공용 부품 ─────────────────────────

/** 래들(쇳물 바가지) */
function ladle(b: B, x: number, y: number, z: number, r = 0.2, hot = true) {
  b.lathe(x, y, z, [[r * 0.8, 0], [r, r * 1.5, P.steel], [r * 1.08, r * 1.55, P.yellow], [r * 1.08, r * 1.75, P.yellow]], P.steel, 10);
  if (hot) b.hot(() => b.cyl(x, y + r * 1.7, z, r * 0.9, r * 0.9, 0.02, P.hotY, 10));
}
/** 토페도카 */
export function torpedo(b: B, x = 0, y = 0, z = 0) {
  b.box(x, y + 0.05, z - 0.38, 0.2, 0.05, 0.22, P.dark);
  b.box(x, y + 0.05, z + 0.38, 0.2, 0.05, 0.22, P.dark);
  b.push().move(x, y + 0.22, z);
  b.pipe([[0, 0, -0.42], [0, 0, -0.24]], 0.075, P.steel, 8);
  b.pipe([[0, 0, 0.24], [0, 0, 0.42]], 0.075, P.steel, 8);
  b.drum(0, 0, 0, 0.135, 0.52, '#7a5546', 'z');
  b.box(0, 0.12, 0, 0.1, 0.05, 0.12, P.dark);
  b.hot(() => b.box(0, 0.165, 0, 0.07, 0.012, 0.09, P.hot));
  b.pop();
}
/** 야외 크레인 주행로: 기둥과 거더 */
function runway(b: B, x0: number, x1: number, z0: number, z1: number, h: number, hex: string = P.steel) {
  const n = Math.max(1, Math.round((z1 - z0) / 1.3));
  for (let i = 0; i <= n; i++) {
    const z = z0 + ((z1 - z0) * i) / n;
    for (const x of [x0, x1]) b.box(x, 0, z, 0.07, h, 0.07, hex);
  }
  for (const x of [x0, x1]) b.box(x, h, (z0 + z1) / 2, 0.1, 0.08, z1 - z0 + 0.1, hex);
}
/** 천장크레인: z방향으로 왕복 */
function crane(b: B, x0: number, x1: number, z0: number, z1: number, h: number, speed = 0.25, phase = 0, color: string = P.yellow) {
  const w = x1 - x0;
  b.part(
    [(x0 + x1) / 2, h + 0.08, (z0 + z1) / 2],
    (c) => {
      c.box(0, 0, -0.07, w, 0.09, 0.05, color);
      c.box(0, 0, 0.07, w, 0.09, 0.05, color);
      c.box(w * 0.18, 0.09, 0, 0.18, 0.08, 0.18, P.dark);
      c.beam([w * 0.18, 0, 0], [w * 0.18, -h * 0.4, 0], 0.012, 0.012, P.dark);
      c.box(w * 0.18, -h * 0.4 - 0.06, 0, 0.1, 0.06, 0.1, P.dark);
    },
    (o, t, load) => {
      o.position.z = (z0 + z1) / 2 + Math.sin(t * speed * (0.35 + load) + phase) * (z1 - z0) * 0.42;
    },
  );
}
/** 굴러가는 롤러 테이블 */
function table(b: B, x: number, y: number, z0: number, z1: number, w: number, hex: string = P.dark) {
  b.box(x, 0.05, (z0 + z1) / 2, w + 0.12, y - 0.07, z1 - z0, '#59626a');
  const n = Math.floor((z1 - z0) / 0.16);
  for (let i = 0; i <= n; i++) b.box(x, y - 0.03, z0 + ((z1 - z0) * i) / Math.max(1, n), w, 0.03, 0.05, hex);
}
/** 압연 스탠드 */
function stand(b: B, x: number, z: number, w: number, h: number, hex: string) {
  for (const s of [-1, 1]) b.box(x + (s * w) / 2, 0.05, z, 0.12, h, 0.2, hex);
  b.box(x, h - 0.03, z, w + 0.16, 0.1, 0.24, hex);
  b.pipe([[x - w / 2, h * 0.42, z], [x + w / 2, h * 0.42, z]], 0.05, P.silver, 8);
  b.pipe([[x - w / 2, h * 0.7, z], [x + w / 2, h * 0.7, z]], 0.09, P.steelL, 8);
}
/** 집진기(백필터) */
function baghouse(b: B, x: number, z: number, w: number, d: number, h: number) {
  b.box(x, h * 0.35, z, w, h * 0.65, d, '#7f9db0', '#5f7d90');
  const n = Math.max(2, Math.round(d / 0.3));
  for (let i = 0; i < n; i++) {
    const zz = z - d / 2 + (d * (i + 0.5)) / n;
    b.cyl(x, h * 0.1, zz, 0.03, Math.min(w, d / n) * 0.45, h * 0.26, P.steelL, 4);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(x + (sx * w) / 2.2, 0, z + (sz * d) / 2.2, 0.04, h * 0.36, 0.04, P.steel);
}
/** 코일 더미 장식 */
function coil(b: B, x: number, z: number, r = 0.14, w = 0.2, hex = '#7b8791') {
  b.drum(x, r + 0.04, z, r, w, hex, 'x');
}
function shedWithMonitor(b: B, x: number, z: number, w: number, h: number, d: number, wall: string, roof: string, axis: 'x' | 'z' = 'z') {
  b.shed(x, 0, z, w, h, d, Math.min(w, d) * 0.16, wall, roof, axis);
  const L = axis === 'z' ? d : w;
  const y = h + Math.min(w, d) * 0.13;
  if (axis === 'z') b.box(x, y, z, 0.24, 0.12, L * 0.82, '#48545c', roof);
  else b.box(x, y, z, L * 0.82, 0.12, 0.24, '#48545c', roof);
}
/** 원통 가스홀더 */
function gasHolder(b: B, x: number, z: number, r: number, h: number, hex: string) {
  b.cyl(x, 0, z, r, r, h, hex, 18);
  b.dome(x, h, z, r, hex, 18, 0.28);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.box(x + Math.cos(a) * (r + 0.02), 0, z + Math.sin(a) * (r + 0.02), 0.035, h, 0.035, P.white);
  }
  b.lathe(x, h * 0.48, z, [[r + 0.035, 0], [r + 0.035, 0.035]], P.white, 18);
}

// ───────────────────────── 원료·물류 ─────────────────────────

const port: ModelFn = (b) => {
  b.box(0, 0, 0, 2.98, 0.09, 5.96, P.concD, '#bdb7a9');
  b.box(1.44, 0.09, 0, 0.12, 0.05, 5.96, P.yellow);
  for (let i = -5; i <= 5; i++) b.box(1.52, -0.22, i * 0.53, 0.07, 0.28, 0.16, P.dark);
  for (const x of [0.35, 1.18]) b.box(x, 0.09, 0, 0.05, 0.02, 5.8, P.rail);
  // 컨베이어 갤러리와 환승탑
  b.beam([-0.45, 0.42, -2.7], [-0.45, 0.42, 2.2], 0.24, 0.18, P.steelL, P.blueL);
  for (let i = -2; i <= 2; i++) b.box(-0.45, 0.09, i * 1.05, 0.06, 0.28, 0.06, P.steel);
  b.box(-0.75, 0.09, 2.45, 0.75, 1.0, 0.7, P.blueL, P.blueD);
  b.strips(-0.75, 0.75, 2.45, 0.75, 0.7, 0.12, 3, 3);
  b.box(-1.05, 0.09, -2.35, 0.7, 0.42, 0.9, P.cream, P.brick);
  b.strips(-1.05, 0.27, -2.35, 0.7, 0.9, 0.1, 3, 4);
  // 하역기 2기
  for (const [i, z] of [-1.45, 1.05].entries()) {
    b.part(
      [0, 0.1, z],
      (c) => {
        for (const x of [0.35, 1.18])
          for (const s of [-0.34, 0.34]) c.box(x, 0, s, 0.09, 1.05, 0.09, P.red);
        for (const x of [0.35, 1.18]) c.box(x, 1.0, 0, 0.1, 0.09, 0.78, P.red);
        c.box(0.76, 1.0, -0.34, 0.95, 0.09, 0.09, P.red);
        c.box(0.76, 1.0, 0.34, 0.95, 0.09, 0.09, P.red);
        c.box(0.5, 1.09, 0, 0.55, 0.32, 0.5, P.white, P.steelL);
        c.beam([-0.55, 1.32, 0], [2.95, 1.32, 0], 0.16, 0.12, P.red, P.red);
        c.beam([1.05, 1.3, 0], [1.05, 2.12, 0], 0.1, 0.1, P.red);
        c.beam([1.05, 2.1, 0], [2.7, 1.36, 0], 0.03, 0.03, P.dark);
        c.beam([1.05, 2.1, 0], [-0.45, 1.36, 0], 0.03, 0.03, P.dark);
        c.cyl(0.1, 0.42, 0, 0.05, 0.24, 0.42, P.steel, 4);
      },
      (o, t, load) => {
        o.position.z = z + Math.sin(t * 0.12 * (0.3 + load) + i * 2) * 0.28;
      },
    );
    b.part(
      [2.2, 1.0, z],
      (c) => {
        c.beam([0, 0.38, 0], [0, 0, 0], 0.014, 0.014, P.dark);
        c.box(0, -0.14, 0, 0.2, 0.16, 0.24, P.dark);
      },
      (o, t, load) => {
        const k = (t * 0.45 * load + i * 0.5) % 1;
        const s = k < 0.5 ? k * 2 : 2 - k * 2;
        o.position.set(2.35 - s * 2.2, 0.95 - Math.sin(k * Math.PI * 2) ** 2 * 0.1, z + Math.sin(t * 0.12 * (0.3 + load) + i * 2) * 0.28);
      },
    );
  }
  b.lamp([1.2, 1.5, 0], '#ffe2a8', 1.1);
  b.puff([0.1, 0.9, 1.05], 'dust', 2.5, { size: 0.35 });
};

/** 벌크선: 부두에 접안 */
export function shipModel(b: B) {
  const hull = '#7a2f26';
  const L = 3.5;
  b.box(0, -0.18, 0.2, 1.2, 0.5, L * 2 - 1.4, hull, '#8f8a7e');
  // 선수
  const y0 = -0.18;
  const y1 = 0.42;
  const zf = -L + 0.9;
  b.beam([0, 0.12, zf], [0, 0.18, zf - 0.75], 0.62, 0.52, hull, '#8f8a7e');
  b.box(0, y0, zf + 0.05, 1.0, y1 - y0, 0.5, hull, '#8f8a7e');
  b.box(0, 0.32, 0.2, 1.24, 0.06, L * 2 - 1.4, P.dark, '#a09a8c');
  for (let i = 0; i < 5; i++) {
    b.box(0, 0.38, -2.2 + i * 0.95, 0.78, 0.1, 0.7, '#5f6b63', '#74827a');
  }
  b.box(0, 0.38, L - 0.85, 1.05, 0.7, 0.55, P.white, '#d9d4c6');
  b.strips(0, 0.82, L - 0.85, 1.05, 0.55, 0.1, 5, 3);
  b.box(0, 1.08, L - 0.75, 0.3, 0.34, 0.26, P.red, P.dark);
  b.box(0, 1.08, L - 1.08, 1.25, 0.05, 0.12, P.white);
}

const yard: ModelFn = (b, up) => {
  b.box(0, 0, 0, 4.94, 0.04, 6.94, '#75664f', P.dirt);
  for (const x of [-2.43, 2.43]) b.box(x, 0.04, 0, 0.08, 0.1, 6.94, P.conc);
  const piles: [string, number, number, number, number, string][] = [
    ['ore', -1.68, 0, 1.12, 6.2, '#9a4f36'],
    ['coal', 0, -0.0, 1.12, 6.2, '#2b2e32'],
    ['pellet', 1.68, -1.65, 1.12, 2.9, '#6b525e'],
    ['drpellet', 1.68, 0.75, 1.12, 1.5, '#57486a'],
    ['pci', 1.68, 2.35, 1.12, 1.4, '#41454b'],
  ];
  for (const [mat, x, z, w, d, color] of piles) b.pile({ mat, at: [x, 0.04, z], size: [w, 0.95, d], color, kind: 'ridge' });
  for (const [i, x] of [-0.84, 0.84].entries()) {
    b.box(x, 0.04, 0, 0.34, 0.06, 6.6, '#6a5d4a', '#7d6f5a');
    for (const s of [-0.13, 0.13]) b.box(x + s, 0.1, 0, 0.03, 0.02, 6.6, P.rail);
    b.beam([x, 0.18, -3.2], [x, 0.18, 3.2], 0.12, 0.05, P.dark, '#23272b');
    b.part(
      [x, 0.1, 0],
      (c) => {
        const col = i ? P.blue : P.yellow;
        for (const s of [-0.16, 0.16]) for (const q of [-0.26, 0.26]) c.box(s, 0, q, 0.06, 0.45, 0.06, col);
        c.box(0, 0.45, 0, 0.42, 0.14, 0.62, col);
        c.box(0, 0.59, 0, 0.2, 0.5, 0.2, col);
        c.beam([0, 0.82, 0.05], [i ? -0.95 : 0.95, 0.88, 0.55], 0.1, 0.1, col);
        c.beam([0, 0.82, 0], [i ? 0.55 : -0.55, 0.92, -0.3], 0.14, 0.14, P.dark);
        c.beam([0, 1.12, 0], [i ? -0.9 : 0.9, 0.93, 0.52], 0.02, 0.02, P.dark);
        c.push().move(i ? -1.0 : 1.0, 0.72, 0.58);
        c.drum(0, 0.14, 0, 0.17, 0.08, P.dark, 'x');
        c.pop();
      },
      (o, t, load) => {
        o.position.z = Math.sin(t * 0.1 * (0.25 + load) + i * 2.4) * 2.3;
      },
    );
  }
  if (up('dome')) {
    const roof = '#d6dcdb';
    for (const x of [-1.68, 0, 1.68]) {
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI;
        const c = ((i + 1) / n) * Math.PI;
        const A: V3 = [x - Math.cos(a) * 0.76, 0.15 + Math.sin(a) * 1.05, -0.7];
        const C: V3 = [x - Math.cos(c) * 0.76, 0.15 + Math.sin(c) * 1.05, -0.7];
        quadStrip(b, A, C, -3.35, 1.9, i % 2 ? roof : '#c6cecd');
      }
    }
  } else b.puff([0, 0.7, 0], 'dust', 3, { size: 0.8, spread: 2.2 });
  b.lamp([-2.3, 0.9, 3.2], '#ffe2a8', 0.8);
  b.lamp([2.3, 0.9, -3.2], '#ffe2a8', 0.8);
};
/** z방향으로 뻗은 띠(아치 지붕 조각) */
function quadStrip(b: B, a: V3, c: V3, z0: number, z1: number, hex: string) {
  b.quadPts([a[0], a[1], z1], [a[0], a[1], z0], [c[0], c[1], z0], [c[0], c[1], z1], hex);
  b.quadPts([a[0], a[1], z0], [a[0], a[1], z1], [c[0], c[1], z1], [c[0], c[1], z0], '#8f9997');
}

const scrapyard: ModelFn = (b) => {
  b.pad(3, 4, '#a49c8c');
  for (let i = 0; i < 6; i++) b.box(-1.42, 0.05, -1.65 + i * 0.66, 0.08, 0.62, 0.62, i % 2 ? '#8d98a0' : '#7c8890');
  for (let i = 0; i < 4; i++) b.box(-1.05 + i * 0.7, 0.05, -1.92, 0.66, 0.62, 0.08, i % 2 ? '#8d98a0' : '#7c8890');
  b.pile({ mat: 'scrap', at: [-0.75, 0.05, -1.1], size: [1.15, 0.85, 1.35], color: '#87898b', kind: 'scrap' });
  b.pile({ mat: 'scrap', at: [-0.75, 0.05, 0.5], size: [1.15, 0.7, 1.45], color: '#8b6a55', kind: 'scrap' });
  b.pile({ mat: 'scrap', at: [0.6, 0.05, -1.0], size: [1.0, 0.6, 1.2], color: '#6f7a80', kind: 'scrap' });
  runway(b, -1.2, 1.25, -1.6, 1.6, 1.15, P.steel);
  b.part(
    [0, 1.2, 0],
    (c) => {
      c.box(0, 0, -0.08, 2.5, 0.1, 0.06, P.yellow);
      c.box(0, 0, 0.08, 2.5, 0.1, 0.06, P.yellow);
      c.box(-0.4, 0.1, 0, 0.24, 0.12, 0.24, P.red);
      c.beam([-0.4, 0, 0], [-0.4, -0.42, 0], 0.014, 0.014, P.dark);
      c.cyl(-0.4, -0.5, 0, 0.17, 0.17, 0.07, P.dark, 10);
    },
    (o, t, load) => {
      o.position.z = Math.sin(t * 0.4 * (0.25 + load)) * 1.2;
    },
  );
  for (let i = 0; i < 3; i++) {
    const bx = 0.55 + (i % 2) * 0.55;
    const bz = 0.55 + i * 0.5;
    b.lathe(bx, 0.05, bz, [[0.14, 0], [0.2, 0.08, P.red], [0.21, 0.38, P.red], [0.21, 0.4, '#8b8f94']], P.red, 10);
    b.box(bx, 0.44, bz, 0.16, 0.05, 0.12, '#6f7a80');
    b.box(bx + 0.06, 0.44, bz - 0.06, 0.1, 0.07, 0.1, '#8b5a44');
  }
  b.box(1.15, 0.05, -0.2, 0.36, 0.34, 0.4, P.cream, P.brick);
  b.lamp([1.25, 1.2, 1.6], '#ffe2a8', 0.8);
};

const warehouse: ModelFn = (b) => {
  b.pad(3, 5);
  shedWithMonitor(b, -0.45, 0, 1.95, 0.78, 4.7, '#a9b7ad', P.greenD);
  for (let i = 0; i < 5; i++) {
    const z = -1.85 + i * 0.92;
    b.box(0.53, 0.05, z, 0.04, 0.48, 0.52, i % 2 ? '#d8d2c2' : '#c9c2b0');
    b.box(0.55, 0.05, z, 0.05, 0.05, 0.6, P.yellow);
  }
  b.strip(0.525, 0.6, 0, 4.1, 0.09, 'x+', 10);
  b.strip(-0.45, 0.3, 2.35, 1.4, 0.2, 'z+', 4);
  b.pile({ mat: 'product', at: [1.08, 0.05, -1.05], size: [0.62, 0.42, 2.5], color: '#78848e', kind: 'coils' });
  b.box(1.02, 0.05, 1.35, 0.3, 0.2, 0.78, '#d9d4c6', '#c1bbab');
  b.box(1.02, 0.05, 1.87, 0.28, 0.26, 0.22, P.blue, P.blueD);
  b.lamp([0.7, 0.7, 2.2], '#ffe2a8', 0.8);
};

// ───────────────────────── 제선 ─────────────────────────

const sinter: ModelFn = (b, up) => {
  b.pad(3, 7);
  // 배합·장입동
  b.box(-0.5, 0.05, -2.85, 1.35, 1.55, 1.0, '#b98a63', '#8a5a3d');
  b.strips(-0.5, 1.2, -2.85, 1.35, 1.0, 0.14, 5, 3);
  b.box(-0.5, 1.6, -2.85, 0.6, 0.3, 0.5, '#9c7452', P.rust);
  b.gallery([1.25, 0.25, -0.9], [0.0, 1.45, -2.7], '#8f7a66', '#c4a27f', 0.22);
  // 소결기 본체: 지붕 일부를 열어 대차를 보인다
  b.box(-0.95, 0.05, -0.55, 0.45, 1.0, 3.6, '#c39a72', '#8a5a3d');
  b.strip(-0.72, 0.62, -0.55, 3.3, 0.12, 'x+', 12);
  b.box(-0.28, 0.05, -0.55, 0.86, 0.42, 3.6, '#6d6259', '#4a4540');
  for (let i = 0; i < 9; i++) b.cyl(-0.28, 0.02, -2.15 + i * 0.4, 0.05, 0.16, 0.42, P.steel, 6);
  b.hot(() => {
    b.box(-0.28, 0.47, -1.95, 0.62, 0.06, 0.6, P.hotY);
    b.box(-0.28, 0.47, -1.25, 0.62, 0.05, 0.75, P.hot);
    b.box(-0.28, 0.47, -0.5, 0.62, 0.045, 0.7, P.hotR);
  });
  b.box(-0.28, 0.47, 0.55, 0.62, 0.05, 1.35, '#7b3a28');
  b.box(-0.28, 0.6, -2.0, 0.8, 0.28, 0.42, P.steel, P.dark); // 점화로
  b.pipe([[-0.6, 0.95, -2.0], [-0.28, 0.95, -2.0], [-0.28, 0.85, -2.0]], 0.05, P.gas);
  runway(b, -0.72, 0.22, -2.2, 1.3, 1.12);
  crane(b, -0.72, 0.22, -2.0, 1.1, 1.12, 0.2);
  // 주배풍관 → 전기집진기 → 연돌
  b.pipe([[0.42, 0.34, 1.2], [0.42, 0.34, -1.9], [0.95, 0.34, -2.1]], 0.15, P.pipe, 9);
  b.box(0.98, 0.42, -1.75, 0.72, 0.72, 0.95, '#aeb8bc', '#7f8b91');
  for (const s of [-0.25, 0.25]) b.cyl(0.98, 0.08, -1.75 + s, 0.04, 0.25, 0.36, P.steelL, 4);
  b.box(0.98, 0.05, -2.62, 0.55, 0.4, 0.45, P.blueL, P.blueD);
  b.stack(1.12, -3.12, 0.13, 3.3);
  b.puff([1.12, 3.42, -3.12], 'smoke', 7, { size: 0.5, cut: 'scr' });
  // 환상 냉각기
  const cz = 2.35;
  b.cyl(0.1, 0.05, cz, 1.02, 1.02, 0.28, '#847a6e', 22, '#6d655b');
  b.cyl(0.1, 0.33, cz, 0.55, 0.55, 0.1, '#b9b4a6', 18, P.conc);
  b.hot(() => {
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 1.15 + i * 0.27;
      b.box(0.1 + Math.cos(a) * 0.78, 0.33, cz + Math.sin(a) * 0.78, 0.2, 0.04, 0.2, i < 2 ? P.hot : i < 4 ? P.hotR : '#a8371d');
    }
  });
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 0.35 + i * 0.33;
    b.box(0.1 + Math.cos(a) * 0.78, 0.33, cz + Math.sin(a) * 0.78, 0.2, 0.035, 0.2, '#7b3a28');
  }
  b.box(-0.3, 0.33, 1.42, 0.7, 0.5, 0.4, P.steel, P.dark);
  b.puff([0.1, 0.55, cz], 'steam', 3, { size: 0.55, spread: 0.7 });
  b.puff([-0.3, 0.95, 1.4], 'dust', 3.5, { size: 0.5, cut: 'bag' });
  b.box(1.1, 0.05, 2.95, 0.6, 0.9, 0.7, '#c39a72', '#8a5a3d');
  b.beam([0.75, 0.35, 2.6], [1.1, 0.75, 2.95], 0.16, 0.12, P.steelL, P.blueL);
  if (up('bag')) {
    baghouse(b, 1.05, 0.35, 0.6, 1.0, 1.1);
    b.pipe([[-0.3, 0.75, 1.5], [0.5, 0.95, 1.2], [1.05, 0.95, 0.75]], 0.07, P.blueL);
  }
  if (up('scr')) {
    b.box(1.02, 0.05, -0.72, 0.62, 1.7, 0.6, '#d7dbd6', '#8fa3a0');
    b.box(1.02, 1.75, -0.72, 0.4, 0.14, 0.4, P.teal);
    b.pipe([[1.02, 1.6, -1.0], [1.02, 1.6, -1.4], [1.02, 1.15, -1.5]], 0.1, P.pipe);
  }
  b.lamp([-0.28, 0.6, -1.6], '#ff8a3c', 1.4);
};

const coke: ModelFn = (b, up) => {
  b.pad(3, 8, '#a19a8b');
  const X = -0.15;
  // 코크스로 본체 두 뱅크
  for (const zc of [-1.9, 1.9]) {
    const L = 2.7;
    b.box(X, 0.05, zc, 0.9, 0.72, L, '#6d5145', '#7f7566');
    b.box(X, 0.77, zc, 1.0, 0.04, L + 0.06, '#8d8372');
    const n = 15;
    for (let i = 0; i < n; i++) {
      const z = zc - L / 2 + (L * (i + 0.5)) / n;
      b.box(X + 0.47, 0.14, z, 0.05, 0.54, 0.09, i % 5 === 2 ? '#a5532f' : '#423832');
      b.box(X - 0.47, 0.14, z, 0.05, 0.54, 0.09, '#423832');
      b.box(X - 0.36, 0.81, z, 0.035, 0.18, 0.035, '#9a8f7d');
      if (i % 3 === 0) b.cyl(X + 0.12, 0.81, z, 0.03, 0.03, 0.02, P.dark, 6);
    }
    b.pipe([[X - 0.36, 1.03, zc - L / 2], [X - 0.36, 1.03, zc + L / 2]], 0.07, P.gas, 8);
    b.puff([X, 0.95, zc], 'dust', 2.5, { size: 0.5, spread: 1, cut: 'bag' });
  }
  // 석탄탑
  b.box(X, 0.05, 0, 1.0, 1.95, 0.85, P.conc, P.concD);
  b.box(X, 2.0, 0, 0.7, 0.3, 0.6, P.cream, P.brick);
  b.strips(X, 1.5, 0, 1.0, 0.85, 0.12, 4, 3);
  b.gallery([-1.35, 0.3, -2.6], [X - 0.3, 2.05, -0.1], '#8a8378', '#c1b7a3', 0.2);
  // 장입차
  b.part(
    [X, 0.81, 1.4],
    (c) => {
      c.box(0, 0.04, 0, 0.82, 0.14, 0.3, P.yellow);
      for (const x of [-0.24, 0, 0.24]) c.cyl(x, 0.18, 0, 0.06, 0.11, 0.14, P.steelL, 8);
    },
    (o, t, load) => {
      o.position.z = Math.sin(t * 0.18 * (0.2 + load)) * 2.6;
    },
  );
  // 압출기
  for (const s of [-0.93, -1.2]) b.box(s, 0.05, 0, 0.03, 0.03, 7.4, P.rail);
  b.part(
    [-1.06, 0.08, -1.2],
    (c) => {
      c.box(0, 0.04, 0, 0.42, 0.5, 0.62, P.red, '#93321f');
      c.beam([-0.36, 0.34, 0], [0.36, 0.34, 0], 0.07, 0.2, P.dark);
      c.box(-0.06, 0.54, 0.16, 0.2, 0.16, 0.2, P.white);
    },
    (o, t, load) => {
      o.position.z = Math.sin(t * 0.13 * (0.2 + load) + 1) * 2.6;
    },
  );
  // 소화차 궤도와 적열 코크스
  for (const s of [0.52, 0.72]) b.box(s, 0.05, 0.2, 0.03, 0.03, 7.4, P.rail);
  b.part(
    [0.62, 0.08, 0],
    (c) => {
      c.box(0, 0.03, 0, 0.26, 0.16, 0.62, P.steel);
      c.hot(() => c.box(0, 0.19, 0, 0.2, 0.05, 0.54, P.hot));
      c.box(0, 0.03, 0.46, 0.22, 0.24, 0.24, P.blue, P.blueD);
    },
    (o, t, load) => {
      const k = (t * 0.06 * (0.15 + load)) % 1;
      o.position.z = k < 0.5 ? -2.8 + k * 12 : 3.2 - (k - 0.5) * 12;
    },
  );
  // 소화탑
  b.box(0.95, 0.05, 3.45, 0.8, 1.35, 0.72, '#8b6a4d', '#5b4736');
  b.box(0.95, 1.4, 3.45, 0.62, 0.32, 0.55, '#7b5d43', P.dark);
  b.puff([0.95, 1.8, 3.45], 'steam', up('cdq') ? 1.5 : 12, { size: 0.75, rise: 1.3 });
  // 코크스 와프
  b.beam([0.95, 0.32, 0.4], [1.3, 0.1, 0.4], 2.4, 0.04, '#6b6660', '#57534e');
  b.hot(() => b.box(X + 0.5, 0.14, 1.35, 0.03, 0.54, 0.1, P.hot));
  b.stack(-1.2, -3.55, 0.13, 3.0);
  b.puff([-1.2, 3.1, -3.55], 'smoke', 4, { size: 0.4 });
  // 화성공장
  for (let i = 0; i < 3; i++) b.tank(-1.18, 0.05, 1.7 + i * 0.62, 0.22, 0.45 + (i % 2) * 0.2, P.silver, '#b5bab9', 12);
  b.cyl(-1.2, 0.05, 3.55, 0.12, 0.12, 1.35, P.silver, 10);
  b.pipe([[X - 0.36, 1.03, 3.2], [-0.75, 1.03, 3.4], [-1.2, 1.2, 3.55]], 0.06, P.gas);
  if (up('cdq')) {
    b.frame(1.08, 0.05, -2.9, 0.6, 2.2, 0.75, 4, P.steel);
    b.cyl(1.08, 0.3, -2.9, 0.22, 0.22, 1.5, '#a8b2b7', 12);
    b.box(1.08, 2.1, -2.9, 0.75, 0.22, 0.85, P.yellow, P.steelL);
    b.box(1.08, 0.05, -2.1, 0.55, 1.05, 0.6, P.teal, P.tealD);
    b.hot(() => b.box(1.08, 1.82, -2.9, 0.2, 0.05, 0.2, P.hot));
  }
  if (up('bag')) baghouse(b, 1.12, -1.15, 0.5, 0.8, 0.95);
  b.lamp([0.62, 0.35, 0.6], '#ff8a3c', 1.2);
};

/** 고로 본체(5×5 기준) */
const blast: ModelFn = (b, up) => {
  b.pad(5, 5);
  const cx = 0.25;
  const cz = -0.15;
  // 주상(cast house): 앞쪽은 지붕을 열어 출선통을 보인다
  b.box(cx, 0.05, cz + 0.2, 2.7, 0.5, 2.5, P.concD, '#8f897c');
  b.box(cx - 1.02, 0.55, cz + 0.1, 0.62, 0.72, 2.1, '#6f8ea2', P.blueD);
  b.strip(cx - 0.71, 0.95, cz + 0.1, 1.9, 0.12, 'x+', 7);
  b.strip(cx - 1.02, 0.95, cz + 1.15, 0.5, 0.12, 'z+', 2);
  for (const x of [cx - 0.68, cx + 1.3]) for (const z of [cz + 1.4, cz + 0.5]) b.box(x, 0.55, z, 0.06, 0.95, 0.06, P.steel);
  b.box(cx + 0.31, 1.5, cz + 1.4, 2.05, 0.07, 0.08, P.yellow);
  // 출선통과 쇳물
  b.box(cx + 0.35, 0.55, cz + 1.05, 0.26, 0.04, 0.85, '#5b5148');
  b.hot(() => {
    b.box(cx + 0.35, 0.575, cz + 1.0, 0.11, 0.025, 0.82, P.hotY);
    b.box(cx + 0.75, 0.57, cz + 1.3, 0.75, 0.025, 0.08, P.hot);
    b.beam([cx + 1.12, 0.57, cz + 1.32], [cx + 1.18, 0.36, cz + 1.62], 0.07, 0.05, P.hotY);
    b.box(cx + 0.24, 0.57, cz + 0.72, 0.4, 0.02, 0.07, P.hot);
  });
  b.puff([cx + 0.4, 0.75, cz + 1.0], 'spark', 9, { size: 0.09 });
  b.puff([cx + 0.6, 1.0, cz + 1.0], 'dust', 3, { size: 0.45 });
  // 용선 레일과 토페도카
  b.box(cx + 0.7, 0.05, 1.7, 3.4, 0.02, 0.04, P.rail);
  b.box(cx + 0.7, 0.05, 1.52, 3.4, 0.02, 0.04, P.rail);
  b.part(
    [cx + 1.15, 0.05, 1.61],
    (c) => {
      c.rotY(Math.PI / 2);
      torpedo(c);
    },
    (o, t, load) => {
      const k = (t * 0.05 * (0.1 + load)) % 1;
      o.position.x = cx + 1.15 + (k > 0.85 ? (k - 0.85) * 4 : k < 0.15 ? -(0.15 - k) * 4 : 0);
    },
  );
  // 노체
  const y0 = 0.5;
  b.lathe(
    cx,
    y0,
    cz,
    [
      [0.6, 0],
      [0.6, 0.3, '#56616a'],
      [0.62, 0.34, P.yellow],
      [0.71, 0.62, '#7c4f3c'],
      [0.74, 0.8, '#95604a'],
      [0.7, 0.98, '#8a5743'],
      [0.52, 2.1, '#a06a50'],
      [0.47, 2.36, '#7d8a92'],
      [0.28, 2.66, '#66727b'],
      [0.24, 2.8, '#66727b'],
    ],
    '#56616a',
    18,
  );
  for (let i = 0; i < 5; i++) {
    const h = 1.1 + i * 0.22;
    const r = 0.7 - ((h - 0.98) / 1.12) * 0.18 + 0.012;
    b.lathe(cx, y0 + h, cz, [[r, 0], [r - 0.006, 0.03]], '#6e4636', 18);
  }
  // 환상관과 풍구
  const n = 16;
  const ring: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    ring.push([cx + Math.cos(a) * 0.93, y0 + 0.72, cz + Math.sin(a) * 0.93]);
  }
  for (let i = 0; i < n; i++) b.pipe([ring[i], ring[i + 1]], 0.075, '#b5673a', 7);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.beam([cx + Math.cos(a) * 0.9, y0 + 0.66, cz + Math.sin(a) * 0.9], [cx + Math.cos(a) * 0.63, y0 + 0.4, cz + Math.sin(a) * 0.63], 0.04, 0.04, P.steelL);
  }
  b.hot(() => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.box(cx + Math.cos(a) * 0.625, y0 + 0.37, cz + Math.sin(a) * 0.625, 0.05, 0.05, 0.05, P.hotY);
    }
  });
  // 노체 철골과 작업대
  b.frame(cx, y0, cz, 1.62, 2.95, 1.62, 3, P.steel, 0.055, true);
  ringDeck(b, cx, y0 + 2.93, cz, 1.62, 0.8);
  b.box(cx - 0.55, y0 + 1.94, cz, 0.5, 0.03, 1.62, '#5c666e');
  b.box(cx, y0 + 1.94, cz - 0.55, 1.62, 0.03, 0.5, '#5c666e');
  // 노정: 상승관 4본 → 하강관 → 제진기
  const top = y0 + 3.95;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pipe([[cx + sx * 0.2, y0 + 2.6, cz + sz * 0.2], [cx + sx * 0.36, y0 + 3.15, cz + sz * 0.36], [cx, top, cz]], 0.065, P.silver, 7);
  b.box(cx, y0 + 2.8, cz, 0.36, 0.42, 0.36, P.dark, P.steelL);
  b.lathe(cx, y0 + 3.2, cz, [[0.08, 0], [0.2, 0.16], [0.2, 0.36]], P.steelL, 10);
  b.cyl(cx - 0.12, top, cz, 0.035, 0.035, 0.35, P.steel, 6);
  b.puff([cx - 0.12, top + 0.38, cz], 'flame', 12, { size: 0.4, flare: true });
  const dx = 1.95;
  const dz = -1.55;
  b.pipe([[cx, top, cz], [cx + 0.4, top + 0.02, cz - 0.3], [dx, 2.55, dz]], 0.12, P.silver, 9);
  b.lathe(dx, 0.75, dz, [[0.06, 0], [0.36, 0.38, P.silver], [0.36, 1.25, P.silver], [0.13, 1.7, P.silver]], P.silver, 14);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(dx + sx * 0.28, 0.05, dz + sz * 0.28, 0.05, 1.05, 0.05, P.steel);
  b.pipe([[dx, 2.0, dz], [dx, 1.95, dz + 0.62], [dx, 1.6, dz + 0.95]], 0.09, P.silver);
  b.tank(dx, 0.05, dz + 1.05, 0.26, 1.35, '#aeb9bd', P.silver, 12); // 벤투리 스크러버
  // 스킵 경사교
  const s0: V3 = [cx - 0.02, 0.15, -2.42];
  const s1: V3 = [cx - 0.02, y0 + 3.5, cz - 0.24];
  for (const s of [-0.16, 0.16]) b.beam([s0[0] + s, s0[1], s0[2]], [s1[0] + s, s1[1], s1[2]], 0.05, 0.12, P.steel);
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    b.box(s0[0], s0[1] + (s1[1] - s0[1]) * t, s0[2] + (s1[2] - s0[2]) * t, 0.34, 0.03, 0.03, P.steel);
  }
  for (const k of [0, 1])
    b.part(
      [s0[0] + (k ? 0.075 : -0.075), 0, 0],
      (c) => c.box(0, 0, 0, 0.11, 0.13, 0.17, P.red, k ? '#4a4540' : '#7b3a28'),
      (o, t, load) => {
        const q = 0.5 - 0.5 * Math.cos((t * 0.5 * load + k * Math.PI) % (Math.PI * 2));
        o.position.y = s0[1] + 0.05 + (s1[1] - s0[1]) * q;
        o.position.z = s0[2] + (s1[2] - s0[2]) * q;
      },
    );
  b.box(cx - 0.7, 0.05, -2.15, 1.0, 0.75, 0.5, '#b98a63', '#8a5a3d'); // 저광조
  // 열풍로 4기
  for (let i = 0; i < 4; i++) {
    const z = -1.75 + i * 0.84;
    b.cyl(-1.98, 0.05, z, 0.32, 0.32, 1.95, '#d9d7cd', 16);
    b.dome(-1.98, 2.0, z, 0.35, '#c8c6bb', 16, 0.95);
    b.lathe(-1.98, 1.96, z, [[0.36, 0], [0.36, 0.06]], P.red, 16);
    b.lathe(-1.98, 0.9, z, [[0.33, 0], [0.33, 0.035]], P.steelL, 16);
    b.pipe([[-1.66, 0.95, z], [-1.42, 0.95, z]], 0.06, '#b5673a');
  }
  b.pipe([[-1.42, 0.95, -1.9], [-1.42, 0.95, 1.05], [cx - 0.9, y0 + 0.72, cz + 0.2]], 0.1, '#b5673a', 8);
  b.stack(-1.98, 1.95, 0.12, 3.0, '#c9c5bb');
  b.puff([-1.98, 3.1, 1.95], 'smoke', 2.5, { size: 0.35 });
  b.box(-1.15, 0.05, 1.95, 1.0, 0.6, 0.7, P.blueL, P.blueD); // 송풍기실
  b.strips(-1.15, 0.35, 1.95, 1.0, 0.7, 0.12, 5, 3);
  if (up('pci')) {
    for (const s of [0, 0.42]) {
      b.cyl(2.0 - s, 0.45, 2.1, 0.17, 0.17, 0.85, P.white, 12);
      b.cyl(2.0 - s, 0.2, 2.1, 0.05, 0.17, 0.26, P.steelL, 12);
      b.cyl(2.0 - s, 1.3, 2.1, 0.17, 0.05, 0.12, P.steelL, 12);
    }
    b.pipe([[1.58, 0.5, 2.1], [1.2, 1.05, 1.6], [cx + 0.75, 1.1, cz + 0.5]], 0.025, P.dark);
  }
  if (up('trt')) {
    b.box(2.0, 0.05, 0.42, 0.62, 0.55, 0.75, P.teal, P.tealD);
    b.drum(2.0, 0.72, 0.42, 0.14, 0.5, P.silver, 'z');
  }
  if (up('ggbs')) {
    b.cyl(-0.35, 0.05, 1.95, 0.24, 0.24, 0.5, '#8ea9b3', 12, P.water);
    b.cyl(-0.35, 0.55, 1.95, 0.14, 0.1, 1.0, P.silver, 10);
    b.puff([-0.35, 1.6, 1.95], 'steam', 7, { size: 0.5 });
  }
  if (up('bell')) b.lathe(cx, y0 + 3.55, cz, [[0.2, 0], [0.26, 0.05], [0.26, 0.14]], P.yellow, 12);
  b.lamp([cx + 0.4, 0.8, cz + 1.1], '#ff8a3c', 2.4);
  b.lamp([cx, 3.2, cz], '#ffd9a0', 1.2);
};
/** 노체를 두르는 발판 */
function ringDeck(b: B, x: number, y: number, z: number, w: number, hole: number) {
  const t = (w - hole) / 2;
  const c = '#5c666e';
  b.box(x, y, z + (w - t) / 2, w, 0.03, t, c);
  b.box(x, y, z - (w - t) / 2, w, 0.03, t, c);
  b.box(x + (w - t) / 2, y, z, t, 0.03, hole, c);
  b.box(x - (w - t) / 2, y, z, t, 0.03, hole, c);
  for (const s of [-1, 1]) {
    b.box(x, y + 0.1, z + (s * w) / 2, w, 0.015, 0.015, P.yellow);
    b.box(x + (s * w) / 2, y + 0.1, z, 0.015, 0.015, w, P.yellow);
  }
}
const bf1: ModelFn = blast;
const bf2: ModelFn = (b, up) => {
  b.push().scale(1.2);
  blast(b, up);
  b.pop();
};

const dri: ModelFn = (b, up) => {
  b.pad(4, 4);
  const x = -0.7;
  const z = -0.5;
  b.frame(x, 0.05, z, 1.35, 4.3, 1.35, 5, P.steel, 0.055, true);
  b.lathe(x, 0.75, z, [[0.1, 0], [0.42, 0.75, '#7d8b93'], [0.44, 1.0, P.yellow], [0.44, 2.35, '#9aa8af'], [0.3, 2.75, '#7d8b93'], [0.16, 2.95]], '#7d8b93', 16);
  b.box(x, 3.75, z, 0.7, 0.45, 0.7, P.cream, P.brick);
  ringDeck(b, x, 3.62, z, 1.35, 0.8);
  b.box(x - 0.48, 1.75, z, 0.38, 0.03, 1.35, '#5c666e');
  // 승강 컨베이어
  b.gallery([1.75, 0.3, -1.75], [x + 0.35, 4.05, z - 0.1], '#7d8790', '#b8bfc4', 0.2);
  // 가스 개질로
  b.box(1.1, 0.05, 0.0, 1.35, 1.0, 1.5, '#b79a72', '#8c7350');
  b.hot(() => {
    for (let i = 0; i < 6; i++) b.box(1.78, 0.32, -0.6 + i * 0.24, 0.02, 0.1, 0.1, P.hot);
  });
  for (let i = 0; i < 5; i++) b.cyl(0.62 + i * 0.24, 1.05, 0.0, 0.05, 0.05, 0.35, P.silver, 8);
  b.pipe([[0.6, 1.4, 0], [1.6, 1.4, 0]], 0.09, P.silver);
  b.pipe([[0.6, 1.4, 0], [0.1, 1.9, -0.3], [x + 0.42, 1.9, z]], 0.09, '#b5673a');
  b.pipe([[x, 3.6, z + 0.35], [x + 0.2, 3.3, z + 0.9], [0.1, 0.8, 1.2]], 0.09, P.silver);
  b.stack(1.65, -1.05, 0.1, 2.6, '#c9c5bb');
  b.puff([1.65, 2.7, -1.05], 'smoke', up('h2') ? 0.6 : 2.5, { size: 0.35 });
  // 스크러버·압축기
  b.tank(0.1, 0.05, 1.3, 0.24, 1.0, P.silver, '#b5bab9', 12);
  b.puff([0.1, 1.3, 1.3], 'steam', 2.5, { size: 0.35 });
  b.box(1.15, 0.05, 1.4, 1.1, 0.5, 0.7, P.blueL, P.blueD);
  b.strips(1.15, 0.28, 1.4, 1.1, 0.7, 0.1, 5, 3);
  // DRI 저장조
  for (let i = 0; i < 2; i++) {
    b.cyl(-1.35 + i * 0.7, 0.45, 1.35, 0.28, 0.28, 0.85, '#8f9aa0', 14);
    b.cyl(-1.35 + i * 0.7, 0.12, 1.35, 0.08, 0.28, 0.34, P.steelL, 14);
    b.cyl(-1.35 + i * 0.7, 1.3, 1.35, 0.28, 0.06, 0.16, P.steelL, 14);
  }
  b.gallery([x, 0.4, z + 0.3], [-1.0, 1.4, 1.35], '#7d8790', '#b8bfc4', 0.16);
  if (up('h2')) {
    b.push().move(-1.5, 0.05, -1.6);
    for (let i = 0; i < 3; i++) b.drum(0.1, 0.2 + i * 0.0, i * 0.34, 0.14, 0.7, '#e7f1f3', 'x');
    b.pop();
    b.pipe([[-1.2, 0.5, -1.3], [x - 0.3, 1.4, z - 0.3]], 0.05, '#66b7c9');
    b.box(-1.55, 0.4, -0.55, 0.3, 0.3, 0.04, '#66b7c9');
  }
  b.lamp([1.8, 0.4, 0], '#ff9a4c', 1);
};

// ───────────────────────── 제강 ─────────────────────────

const bof: ModelFn = (b, up) => {
  b.pad(4, 5);
  const wall = '#6f8fa3';
  const roof = P.blueD;
  // 정련·연와동(뒤) + 전로동(중앙, 가장 높음)
  b.shed(-0.2, 0.05, -1.75, 3.3, 1.45, 1.2, 0.22, wall, roof, 'x');
  b.strips(-0.2, 0.9, -1.75, 3.3, 1.2, 0.16, 11, 4);
  b.box(-0.75, 0.05, -0.45, 2.2, 2.6, 1.45, wall, '#547388');
  b.box(-0.75, 2.65, -0.45, 1.5, 0.55, 1.0, '#7f9db0', roof);
  b.strips(-0.75, 2.2, -0.45, 2.2, 1.45, 0.16, 8, 5);
  b.strips(-0.75, 1.55, -0.45, 2.2, 1.45, 0.16, 8, 5);
  b.box(-0.75, 1.2, 0.285, 2.2, 0.07, 0.03, P.yellow);
  // 전로 앞 개방부
  b.box(0.0, 0.05, 1.15, 3.7, 0.42, 1.75, P.concD, '#7f8177');
  b.box(-0.35, 0.47, 0.31, 1.15, 0.95, 0.05, '#23282c'); // 노 뒤 어두운 개구부
  for (const x of [-1.0, 0.3]) b.box(x, 0.47, 0.72, 0.16, 0.62, 0.36, P.steel);
  b.part(
    [-0.35, 1.1, 0.8],
    (c) => {
      c.pipe([[-0.66, 0, 0], [0.66, 0, 0]], 0.08, P.steelL, 8);
      c.lathe(0, -0.5, 0, [[0.24, 0], [0.42, 0.16, '#5b5148'], [0.47, 0.24, '#8a5743'], [0.47, 0.6, '#8a5743'], [0.28, 0.98, '#6a4a3f'], [0.26, 1.02, P.dark]], '#5b5148', 16);
      c.lathe(0, -0.05, 0, [[0.5, 0], [0.5, 0.11]], P.yellow, 16);
      c.hot(() => c.cyl(0, 0.525, 0, 0.22, 0.22, 0.012, P.hotY, 14));
    },
    (o, t, load) => {
      // 취련(직립) → 출강(앞으로 기울임) → 복귀
      const k = (t * 0.045 * (load > 0.02 ? 0.5 + load : 0)) % 1;
      const tilt = k < 0.62 ? 0 : k < 0.72 ? (k - 0.62) * 10 : k < 0.86 ? 1 : k < 0.96 ? 1 - (k - 0.86) * 10 : 0;
      o.rotation.x = tilt * 1.35;
    },
  );
  // 산소 랜스와 후드
  b.pipe([[-0.35, 1.78, 0.78], [-0.35, 2.05, 0.72], [-0.35, 2.75, 0.25]], 0.22, P.silver, 10);
  b.beam([-0.35, 1.6, 0.95], [-0.35, 3.1, 0.95], 0.035, 0.035, P.water);
  b.puff([-0.35, 1.7, 0.95], 'spark', 14, { size: 0.09, spread: 0.2 });
  b.puff([-0.35, 1.9, 1.05], 'smoke', 4, { size: 0.5, cut: 'bag' });
  // 용선·스크랩 장입 크레인
  runway(b, -1.8, 1.8, 0.45, 2.0, 1.75);
  crane(b, -1.8, 1.8, 0.5, 1.95, 1.75, 0.35);
  ladle(b, 0.95, 0.47, 1.3, 0.24);
  b.lathe(1.45, 0.47, 0.75, [[0.12, 0], [0.19, 0.06, P.red], [0.2, 0.3, P.red]], P.red, 10);
  // 수강 대차
  b.part(
    [-0.35, 0.47, 1.6],
    (c) => {
      c.box(0, 0, 0, 0.5, 0.07, 0.5, P.dark);
      ladle(c, 0, 0.06, 0, 0.22);
    },
    (o, t, load) => {
      o.position.z = 1.6 + Math.sin(t * 0.2 * (0.2 + load)) * 0.18;
    },
  );
  // 배가스 연돌(미회수 시 불꽃)
  b.stack(1.35, -0.75, 0.1, 3.9, '#b9bfc0');
  b.pipe([[0.35, 2.4, -0.6], [1.0, 2.4, -0.75], [1.3, 1.8, -0.75]], 0.11, P.silver);
  if (up('ldg')) {
    gasHolder(b, 1.5, 0.05, 0.36, 0.95, '#cfa14a');
  } else b.puff([1.35, 4.05, -0.75], 'flame', 9, { size: 0.32 });
  if (up('hmpt')) {
    b.box(1.45, 0.47, 1.75, 0.5, 0.75, 0.4, P.cream, P.brick);
    b.lathe(1.45, 1.22, 1.75, [[0.05, 0], [0.13, 0.1], [0.13, 0.4]], P.white, 10);
  }
  if (up('combi')) b.pipe([[-1.75, 0.75, 0.5], [-0.9, 0.75, 0.62]], 0.03, '#66b7c9');
  if (up('bag')) {
    baghouse(b, -1.62, 1.55, 0.55, 1.4, 1.15);
    b.pipe([[-1.62, 1.1, 0.9], [-1.62, 1.95, 0.6], [-1.2, 2.1, 0.32]], 0.1, P.blueL);
  }
  b.lamp([-0.35, 1.5, 0.95], '#ff9a3c', 2.4);
  b.lamp([0.95, 0.9, 1.3], '#ffb45a', 1);
};

const eaf: ModelFn = (b, up) => {
  b.pad(4, 4);
  b.shed(0, 0.05, -1.15, 3.7, 1.55, 1.45, 0.26, '#a3826a', '#7c4a34', 'x');
  b.strips(0, 1.1, -1.15, 3.7, 1.45, 0.16, 12, 4);
  b.box(0, 1.76, -1.15, 2.6, 0.16, 0.3, P.dark, '#7c4a34');
  b.box(-0.1, 0.05, 0.75, 3.5, 0.32, 1.9, P.concD, '#7f8177');
  // 노체
  const x = -0.35;
  const z = 0.55;
  b.box(x, 0.37, z, 1.3, 0.12, 1.1, P.steel);
  b.lathe(x, 0.42, z, [[0.36, 0], [0.5, 0.14, '#5b5148'], [0.52, 0.18, P.yellow], [0.52, 0.5, '#7b878f'], [0.54, 0.54, P.steelL]], '#5b5148', 18);
  b.hot(() => b.cyl(x, 0.93, z, 0.47, 0.47, 0.015, P.hot, 18));
  b.part(
    [x, 0.98, z],
    (c) => {
      c.lathe(0, 0, 0, [[0.53, 0], [0.42, 0.1, P.steelL], [0.17, 0.17, '#8d5c44']], P.steelL, 18);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const ex = Math.cos(a) * 0.1;
        const ez = Math.sin(a) * 0.1;
        c.cyl(ex, -0.02, ez, 0.038, 0.038, 0.85, '#2a2d30', 8);
        c.hot(() => c.cyl(ex, 0.14, ez, 0.041, 0.041, 0.1, P.hotR, 8));
        c.beam([ex, 0.72, ez], [-0.75, 0.72, ez * 1.6], 0.05, 0.06, P.steelL);
      }
      c.box(-0.78, -0.45, 0, 0.12, 1.25, 0.42, P.steel);
    },
    (o, t, load) => {
      o.position.y = 0.98 + (load > 0.02 ? Math.sin(t * 9) * 0.006 + Math.sin(t * 0.4) * 0.02 : 0.12);
    },
  );
  b.puff([x, 1.15, z], 'spark', 20, { size: 0.1, spread: 0.35 });
  b.puff([x, 1.45, z], 'smoke', 6, { size: 0.6, cut: 'bag' });
  b.box(x - 1.15, 0.37, z, 0.55, 0.75, 0.9, '#8b979f', P.dark); // 변압기실
  // 스크랩 버킷 크레인
  runway(b, -1.8, 1.75, -0.3, 1.75, 1.85);
  b.part(
    [0.9, 1.93, 0.6],
    (c) => {
      c.box(-0.9, 0, -0.08, 3.6, 0.1, 0.06, P.yellow);
      c.box(-0.9, 0, 0.08, 3.6, 0.1, 0.06, P.yellow);
      c.beam([0, 0, 0], [0, -0.45, 0], 0.02, 0.02, P.dark);
      c.lathe(0, -0.95, 0, [[0.14, 0], [0.27, 0.12, P.red], [0.29, 0.48, P.red]], P.red, 12);
      c.cyl(0, -0.5, 0, 0.27, 0.27, 0.04, '#8b8f94', 10);
    },
    (o, t, load) => {
      o.position.z = 0.75 + Math.sin(t * 0.25 * (0.3 + load)) * 0.6;
    },
  );
  ladle(b, 0.75, 0.37, 1.3, 0.21);
  // 집진 덕트와 연돌
  b.pipe([[x, 1.1, z - 0.4], [x, 1.7, z - 0.55], [0.8, 1.95, -0.35], [1.6, 1.2, -0.1]], 0.12, P.pipe, 9);
  b.stack(1.7, -1.75, 0.09, 2.5, '#c9c5bb');
  b.puff([1.7, 2.6, -1.75], 'smoke', 2, { size: 0.35, cut: 'bag' });
  if (up('bag')) baghouse(b, 1.6, 0.15, 0.55, 1.1, 1.25);
  else b.tank(1.6, 0.05, 0.1, 0.24, 0.95, P.pipe, P.silver, 12);
  if (up('preheat')) {
    b.box(x + 0.62, 1.05, z - 0.55, 0.42, 1.15, 0.42, '#b5673a', P.rust);
    b.hot(() => b.box(x + 0.62, 1.4, z - 0.335, 0.24, 0.3, 0.02, P.hotR));
  }
  if (up('hotdri')) b.gallery([1.75, 0.5, -0.6], [x + 0.2, 1.75, z - 0.1], '#b5673a', '#d08a55', 0.14);
  b.lamp([x, 1.25, z], '#ffb04a', 2.2);
};

const lf: ModelFn = (b) => {
  b.pad(2, 2);
  b.box(-0.45, 0.05, -0.55, 0.85, 1.1, 0.7, '#7f9db0', P.blueD);
  b.strips(-0.45, 0.75, -0.55, 0.85, 0.7, 0.12, 4, 3);
  b.frame(0.15, 0.05, 0.3, 1.15, 1.35, 1.0, 1, P.steel, 0.05, true);
  b.box(0.15, 0.05, 0.3, 0.62, 0.08, 1.2, P.dark);
  ladle(b, 0.15, 0.13, 0.3, 0.29);
  b.part(
    [0.15, 0.72, 0.3],
    (c) => {
      c.lathe(0, 0, 0, [[0.31, 0], [0.12, 0.13, P.steelL]], P.steelL, 12);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        c.cyl(Math.cos(a) * 0.075, 0.02, Math.sin(a) * 0.075, 0.03, 0.03, 0.72, '#2a2d30', 8);
        c.beam([Math.cos(a) * 0.075, 0.62, Math.sin(a) * 0.075], [-0.58, 0.62, Math.sin(a) * 0.14], 0.04, 0.05, P.steelL);
      }
    },
    (o, t, load) => {
      o.position.y = 0.72 + (load > 0.02 ? Math.sin(t * 8) * 0.004 : 0.14);
    },
  );
  for (let i = 0; i < 4; i++) b.cyl(-0.75 + i * 0.26, 1.42, -0.2, 0.04, 0.12, 0.3, P.white, 4);
  b.box(-0.35, 1.38, -0.2, 1.15, 0.05, 0.35, P.steel);
  b.puff([0.15, 1.0, 0.3], 'smoke', 2, { size: 0.3 });
  b.lamp([0.15, 0.7, 0.35], '#ffb04a', 1.3);
};

const rh: ModelFn = (b) => {
  b.pad(2, 2);
  b.frame(0.1, 0.05, 0.15, 1.2, 2.55, 1.15, 2, P.steel, 0.055, true);
  b.box(0.1, 0.05, 0.25, 0.6, 0.07, 1.4, P.dark);
  ladle(b, 0.1, 0.12, 0.15, 0.3);
  b.part(
    [0.1, 0.62, 0.15],
    (c) => {
      for (const s of [-0.1, 0.1]) c.cyl(s, 0, 0, 0.06, 0.06, 0.28, '#8d5c44', 8);
      c.lathe(0, 0.26, 0, [[0.24, 0], [0.26, 0.05, P.yellow], [0.26, 0.95, '#a9b3b8'], [0.12, 1.15, '#a9b3b8']], P.steel, 14);
    },
    (o, t, load) => {
      o.position.y = 0.62 + (load > 0.02 ? 0 : 0.2) + Math.sin(t * 0.7) * 0.01;
    },
  );
  b.hot(() => b.box(0.1, 1.15, 0.42, 0.1, 0.1, 0.02, P.hotY));
  b.pipe([[0.1, 1.98, 0.15], [0.1, 2.25, 0.15], [-0.6, 2.25, -0.4], [-0.75, 1.4, -0.65]], 0.11, P.silver, 9);
  ringDeck(b, 0.1, 1.95, 0.15, 1.2, 0.7);
  for (let i = 0; i < 3; i++) b.cyl(-0.78 + i * 0.24, 0.05, -0.72, 0.08, 0.08, 1.35 - i * 0.22, P.teal, 10);
  b.puff([-0.6, 1.5, -0.72], 'steam', 5, { size: 0.35 });
  b.box(0.62, 0.05, -0.68, 0.55, 0.65, 0.45, '#7f9db0', P.blueD);
  b.strips(0.62, 0.35, -0.68, 0.55, 0.45, 0.12, 3, 2);
  b.lamp([0.1, 0.75, 0.45], '#ffb04a', 1.3);
};

/** 연주기 공통: 턴디시·만곡부·수평부 */
function caster(b: B, zc: number, ys: number[], w: number, R: number, runOut: number, hot2: (z: number) => string) {
  const y0 = 0.3;
  const yTop = y0 + R;
  const steps = 9;
  for (const x of ys) {
    let prev: V3 | null = null;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2);
      const p: V3 = [x, yTop - Math.sin(a) * R, zc + (1 - Math.cos(a)) * R];
      if (prev) {
        const q = prev;
        b.hot(() => b.beam(q, p, w, 0.045, i < 4 ? P.hotY : i < 7 ? P.hot : P.hotR));
        // 가이드 롤
        const nx = Math.cos(a - 0.09);
        const ny = Math.sin(a - 0.09);
        const c: V3 = [x, yTop - ny * R, zc + (1 - nx) * R];
        for (const s of [-1, 1]) {
          const off = 0.055 * s;
          b.beam([c[0] - w / 2 - 0.05, c[1] + off * ny, c[2] + off * nx * -1], [c[0] + w / 2 + 0.05, c[1] + off * ny, c[2] + off * nx * -1], 0.035, 0.035, P.steelL);
        }
      }
      prev = p;
    }
    // 수평부
    const z1 = zc + R;
    b.hot(() => b.box(x, y0 - 0.02, z1 + runOut * 0.2, w, 0.045, runOut * 0.4, P.hotR));
    b.hot(() => b.box(x, y0 - 0.02, z1 + runOut * 0.6, w, 0.045, runOut * 0.36, hot2(0.5)));
  }
}

const ccm_b: ModelFn = (b, up) => {
  b.pad(3, 4);
  b.box(0, 0.05, -1.45, 2.7, 1.2, 0.85, '#7f9db0', '#5d7a8d');
  b.strips(0, 0.75, -1.45, 2.7, 0.85, 0.14, 9, 3);
  b.deck(0, 1.28, -1.05, 2.7, 1.5);
  for (const x of [-1.25, 1.25]) b.box(x, 0.05, -0.4, 0.07, 1.23, 0.07, P.steel);
  const xs = [-0.65, -0.39, -0.13, 0.13, 0.39, 0.65];
  caster(b, -0.78, xs, 0.075, 0.95, 1.6, () => '#c9421c');
  b.box(0, 1.36, -0.78, 1.65, 0.16, 0.26, P.yellow, P.dark); // 턴디시
  b.hot(() => b.box(0, 1.525, -0.78, 1.45, 0.012, 0.14, P.hotY));
  b.part(
    [0, 1.33, -1.32],
    (c) => {
      c.cyl(0, 0, 0, 0.16, 0.13, 0.32, P.steel, 12);
      c.beam([-0.72, 0.34, 0], [0.72, 0.34, 0], 0.16, 0.1, P.yellow);
      ladle(c, -0.66, 0.3, 0, 0.2);
      ladle(c, 0.66, 0.3, 0, 0.2);
    },
    (o, t, load) => {
      o.rotation.y = Math.floor(t * 0.05 * (load > 0.02 ? 1 : 0)) * Math.PI + smooth((t * 0.05 * (load > 0.02 ? 1 : 0)) % 1, 0.85) * Math.PI;
    },
  );
  // 냉각대
  table(b, 0, 0.28, 0.25, 1.85, 1.6);
  b.pile({ mat: 'billet', at: [1.15, 0.05, 1.1], size: [0.45, 0.4, 1.3], color: '#8a5a44', kind: 'slabs' });
  for (const s of [-1, 1]) b.box(s * 0.95, 0.05, 1.1, 0.05, 0.5, 1.7, P.steel);
  b.puff([0, 0.6, 0.0], 'steam', 6, { size: 0.4, spread: 0.6 });
  if (up('ems')) for (const x of [-0.95, 0.95]) b.box(x, 0.85, -0.7, 0.16, 0.24, 0.3, P.teal);
  if (up('hispeed')) b.box(0, 1.2, -0.62, 1.7, 0.08, 0.06, P.red);
  b.lamp([0, 0.6, 0.1], '#ff9a3c', 1.8);
};
const smooth = (x: number, from: number) => {
  if (x < from) return 0;
  const k = (x - from) / (1 - from);
  return k * k * (3 - 2 * k);
};

const ccm_s: ModelFn = (b, up) => {
  b.pad(3, 6);
  b.box(-0.05, 0.05, -2.45, 2.7, 1.5, 0.9, '#7f9db0', '#5d7a8d');
  b.strips(-0.05, 0.95, -2.45, 2.7, 0.9, 0.16, 9, 3);
  b.box(-0.05, 1.55, -2.55, 1.6, 0.4, 0.6, '#8fb0c2', P.blueD);
  b.deck(-0.05, 1.58, -1.95, 2.7, 1.8);
  for (const x of [-1.32, 1.22]) for (const z of [-1.1]) b.box(x, 0.05, z, 0.08, 1.53, 0.08, P.steel);
  caster(b, -1.65, [-0.45, 0.45], 0.62, 1.28, 2.4, () => '#d24a1e');
  b.box(0, 1.68, -1.65, 1.75, 0.2, 0.34, P.yellow, P.dark);
  b.hot(() => b.box(0, 1.885, -1.65, 1.5, 0.012, 0.18, P.hotY));
  b.part(
    [0, 1.63, -2.25],
    (c) => {
      c.cyl(0, 0, 0, 0.2, 0.16, 0.36, P.steel, 12);
      c.beam([-0.85, 0.4, 0], [0.85, 0.4, 0], 0.2, 0.12, P.yellow);
      ladle(c, -0.78, 0.35, 0, 0.26);
      ladle(c, 0.78, 0.35, 0, 0.26);
    },
    (o, t, load) => {
      const k = t * 0.04 * (load > 0.02 ? 1 : 0);
      o.rotation.y = Math.floor(k) * Math.PI + smooth(k % 1, 0.85) * Math.PI;
    },
  );
  table(b, 0, 0.28, -0.3, 2.1, 1.62);
  // 토치절단 불꽃
  for (const x of [-0.45, 0.45]) {
    b.box(x, 0.36, 0.72, 0.8, 0.08, 0.12, P.steelL);
    b.puff([x, 0.36, 0.72], 'spark', 6, { size: 0.07, spread: 0.3 });
  }
  // 절단된 슬래브 이동
  for (const [i, x] of [-0.45, 0.45].entries())
    b.part(
      [x, 0.3, 1.3],
      (c) => c.hot(() => c.box(0, 0, 0, 0.6, 0.05, 0.6, P.hotR)),
      (o, t, load) => {
        const k = (t * 0.09 * load + i * 0.5) % 1;
        o.position.z = 0.85 + k * 1.15;
      },
    );
  b.pile({ mat: 'slab', at: [-0.7, 0.05, 2.52], size: [1.2, 0.5, 0.75], color: '#8a5a44', kind: 'slabs' });
  b.pile({ mat: 'slab', at: [0.7, 0.05, 2.52], size: [1.2, 0.5, 0.75], color: '#7d5241', kind: 'slabs' });
  for (const s of [-1.1, 1.1]) b.box(s, 0.05, 0.9, 0.05, 0.42, 2.4, P.steel);
  b.puff([0, 0.75, -0.6], 'steam', 10, { size: 0.55, spread: 0.7 });
  if (up('ems')) for (const x of [-1.0, 1.0]) b.box(x, 0.35, -0.55, 0.2, 0.3, 0.5, P.teal);
  if (up('hispeed')) b.box(0, 1.47, -1.45, 1.8, 0.1, 0.07, P.red);
  b.lamp([0, 0.8, -0.7], '#ff9a3c', 2.2);
  b.lamp([0, 0.5, 1.2], '#ff7a2c', 1.2);
};

// ───────────────────────── 압연 ─────────────────────────

/** 이동하는 적열 소재 */
function hotBar(b: B, x: number, y: number, z0: number, z1: number, w: number, h: number, len: number, speed: number, phase: number, hex: string) {
  b.part(
    [x, y, z0],
    (c) => c.hot(() => c.box(0, 0, 0, w, h, len, hex)),
    (o, t, load) => {
      const k = (t * speed * load + phase) % 1;
      o.position.z = z0 + len / 2 + k * (z1 - z0 - len);
      o.visible = load > 0.02;
    },
  );
}
/** 가열로 */
function furnace(b: B, x: number, z: number, w: number, d: number, n: number) {
  b.box(x, 0.05, z, w, 0.62, d, '#9a6a4f', '#7a5340');
  b.box(x, 0.67, z, w * 0.94, 0.06, d * 0.9, P.steel);
  for (let i = 0; i < n; i++) {
    const px = x - w / 2 + (w * (i + 0.5)) / n;
    b.stack(px, z - d / 2 + 0.16, 0.075, 1.75, '#c9c5bb', true, 0.05);
    b.puff([px, 1.85, z - d / 2 + 0.16], 'smoke', 1.3, { size: 0.28 });
    b.hot(() => b.box(px, 0.2, z + d / 2 + 0.012, (w / n) * 0.62, 0.16, 0.02, P.hot));
    b.pipe([[px, 0.73, z + d * 0.3], [px, 0.9, z + d * 0.1], [px, 0.73, z - d * 0.15]], 0.035, P.gas);
  }
}

const barmill: ModelFn = (b, up) => {
  b.pad(3, 8);
  shedWithMonitor(b, -0.85, 0.35, 1.15, 0.85, 7.0, '#9db3a6', P.tealD);
  b.strip(-0.27, 0.55, 0.35, 6.4, 0.13, 'x+', 16);
  furnace(b, 0.45, -3.3, 1.3, 1.1, 2);
  table(b, 0.4, 0.26, -2.7, 0.4, 0.26);
  for (let i = 0; i < 7; i++) stand(b, 0.4, -2.25 + i * 0.36, 0.42, i < 3 ? 0.62 : 0.5, i % 2 ? P.teal : '#3f7a72');
  b.box(0.95, 0.05, -1.2, 0.32, 0.34, 2.7, '#7f9db0', P.blueD); // 구동 모터열
  hotBar(b, 0.4, 0.27, -2.75, 0.55, 0.07, 0.05, 1.6, 0.35, 0, P.hot);
  // 템프코어 수냉
  b.box(0.4, 0.05, 0.62, 0.36, 0.42, 0.6, P.water, '#7cc0d8');
  b.puff([0.4, 0.55, 0.65], 'steam', 7, { size: 0.4 });
  // 냉각상: 붉은 철근이 식어 간다
  b.box(0.45, 0.05, 2.25, 1.7, 0.16, 2.35, '#59626a', '#6d767d');
  const n = 14;
  for (let i = 0; i < n; i++) {
    const x = -0.32 + (i / (n - 1)) * 1.54;
    const f = i / (n - 1);
    if (f < 0.45) b.hot(() => b.box(x, 0.22, 2.25, 0.045, 0.035, 2.2, f < 0.15 ? P.hot : f < 0.3 ? P.hotR : '#a8371d'));
    else b.box(x, 0.22, 2.25, 0.045, 0.035, 2.2, f < 0.6 ? '#6f3a2a' : '#6a5a50');
  }
  for (let i = 0; i < 3; i++) b.box(0.0 + i * 0.4, 0.05, 3.68, 0.3, 0.16, 0.42, '#7a6858', '#8d7a68');
  if (up('hcr')) b.box(1.3, 0.05, -3.2, 0.14, 0.4, 1.2, '#b5673a', P.rust);
  runway(b, 0.0, 1.35, -2.2, 0.4, 0.95, P.steelL);
  b.lamp([0.4, 0.4, -1.2], '#ff9a3c', 1.4);
  b.lamp([0.2, 0.4, 2.2], '#ff7a2c', 1.4);
};

const hsm: ModelFn = (b, up) => {
  b.pad(4, 14);
  // 모터실·전기실 쪽 건물
  shedWithMonitor(b, -1.15, 0.6, 1.5, 1.15, 12.2, '#8fb3ad', P.tealD);
  b.strip(-0.39, 0.72, 0.6, 11.4, 0.16, 'x+', 26);
  b.strip(-0.39, 0.38, 0.6, 11.4, 0.12, 'x+', 26);
  const X = 0.75;
  furnace(b, X, -5.9, 2.1, 1.6, 3);
  b.box(-1.15, 0.05, -6.2, 1.4, 0.75, 1.1, '#9db3a6', P.tealD);
  table(b, X, 0.26, -5.0, 4.0, 0.62);
  // 조압연
  stand(b, X, -4.1, 0.9, 1.0, P.teal);
  stand(b, X, -3.1, 0.9, 1.05, P.teal);
  hotBar(b, X, 0.27, -5.0, -2.2, 0.5, 0.06, 0.9, 0.22, 0.2, P.hotY);
  // 크롭시어·디스케일러
  b.box(X, 0.05, -1.95, 0.9, 0.55, 0.22, P.water, '#7cc0d8');
  b.puff([X, 0.7, -1.95], 'steam', 6, { size: 0.45 });
  // 사상압연 7스탠드
  for (let i = 0; i < 7; i++) stand(b, X, -1.4 + i * 0.42, 0.86, 0.98, i % 2 ? '#3f7a72' : P.teal);
  b.box(X, 1.03, -0.14, 0.3, 0.06, 2.8, P.yellow);
  b.hot(() => {
    b.box(X, 0.28, -0.35, 0.46, 0.022, 2.6, P.hot);
    b.box(X, 0.28, 1.45, 0.46, 0.018, 0.9, P.hotR);
  });
  hotBar(b, X, 0.285, -1.8, 3.9, 0.46, 0.014, 1.2, 0.4, 0, P.hotY);
  // 런아웃테이블 층류냉각
  for (let i = 0; i < 9; i++) {
    const z = 1.75 + i * 0.22;
    b.box(X, 0.72, z, 0.72, 0.05, 0.07, '#7cc0d8');
    for (const s of [-0.38, 0.38]) b.box(X + s, 0.05, z, 0.03, 0.7, 0.03, P.steel);
  }
  b.puff([X, 0.5, 2.6], 'steam', 14, { size: 0.55, spread: 0.9 });
  // 권취기
  for (const z of [4.05, 4.5]) {
    b.box(X, 0.05, z, 0.95, 0.35, 0.36, P.yellow, P.dark);
    b.hot(() => b.drum(X, 0.5, z, 0.13, 0.46, P.hotR, 'x'));
  }
  // 코일 야드
  b.pile({ mat: 'hrc', at: [0.65, 0.05, 5.85], size: [2.3, 0.6, 1.9], color: '#6f7c86', kind: 'coils' });
  runway(b, -0.35, 1.85, -4.6, 6.7, 1.5, P.steelL);
  crane(b, -0.35, 1.85, 4.7, 6.6, 1.5, 0.3);
  crane(b, -0.35, 1.85, -3.6, 1.2, 1.5, 0.14, 1.4);
  if (up('hcr')) b.box(1.86, 0.05, -5.9, 0.16, 0.5, 1.6, '#b5673a', P.rust);
  if (up('agc')) for (let i = 0; i < 7; i++) b.box(X + 0.5, 0.98, -1.4 + i * 0.42, 0.1, 0.1, 0.1, P.red);
  if (up('l2')) {
    b.box(1.6, 0.05, 3.2, 0.5, 0.65, 0.7, P.white, P.blueD);
    b.strips(1.6, 0.4, 3.2, 0.5, 0.7, 0.14, 3, 4);
  }
  b.lamp([X, 0.5, -4.6], '#ff9a3c', 1.6);
  b.lamp([X, 0.5, -0.2], '#ff9a3c', 1.8);
  b.lamp([X, 0.5, 4.2], '#ff7a2c', 1.2);
};

const plate: ModelFn = (b, up) => {
  b.pad(4, 11);
  shedWithMonitor(b, -1.15, 0.4, 1.5, 1.15, 9.6, '#a8b28f', '#63703f');
  b.strip(-0.39, 0.7, 0.4, 9.0, 0.16, 'x+', 20);
  const X = 0.75;
  furnace(b, X, -4.55, 2.0, 1.4, 2);
  b.box(-1.15, 0.05, -4.85, 1.4, 0.7, 0.9, '#a8b28f', '#63703f');
  table(b, X, 0.26, -3.8, 1.9, 1.05);
  stand(b, X, -2.5, 1.25, 1.35, '#8a9457');
  stand(b, X, -1.1, 1.25, 1.35, '#8a9457');
  b.part(
    [X, 0.28, -1.8],
    (c) => c.hot(() => c.box(0, 0, 0, 0.9, 0.05, 1.0, P.hot)),
    (o, t, load) => {
      // 가역압연: 왕복
      o.position.z = -1.8 + Math.sin(t * 1.1 * (0.2 + load)) * 0.95;
      o.visible = load > 0.02;
    },
  );
  b.puff([X, 0.7, -1.8], 'steam', 5, { size: 0.5, spread: 0.6 });
  if (up('acc')) {
    for (let i = 0; i < 5; i++) {
      const z = 0.1 + i * 0.26;
      b.box(X, 0.7, z, 1.2, 0.08, 0.12, '#7cc0d8');
      for (const s of [-0.62, 0.62]) b.box(X + s, 0.05, z, 0.04, 0.68, 0.04, P.steel);
    }
    b.puff([X, 0.5, 0.6], 'steam', 9, { size: 0.5, spread: 0.6 });
  }
  hotBar(b, X, 0.27, -0.3, 1.9, 0.9, 0.03, 0.9, 0.25, 0.3, P.hotR);
  // 냉각상
  b.box(X, 0.05, 3.35, 2.1, 0.18, 2.6, '#59626a', '#6d767d');
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++) {
      const z = 2.45 + i * 0.86;
      const x = X - 0.52 + j * 1.04;
      if (i === 0 && j === 0) b.hot(() => b.box(x, 0.24, z, 0.9, 0.03, 0.74, '#c9421c'));
      else if (i + j === 1) b.box(x, 0.24, z, 0.9, 0.03, 0.74, '#7b3a28');
      else b.box(x, 0.24, z, 0.9, 0.03, 0.74, i > 1 ? '#77808a' : '#6b6a69');
    }
  b.pile({ mat: 'plate', at: [X, 0.05, 5.05], size: [2.0, 0.45, 0.62], color: '#77808a', kind: 'slabs' });
  runway(b, -0.35, 1.85, -3.6, 5.2, 1.6, P.steelL);
  crane(b, -0.35, 1.85, 2.0, 5.0, 1.6, 0.25);
  if (up('hcr')) b.box(1.86, 0.05, -4.55, 0.16, 0.5, 1.4, '#b5673a', P.rust);
  b.lamp([X, 0.5, -1.8], '#ff9a3c', 1.9);
};

const crm: ModelFn = (b, up) => {
  b.pad(4, 9);
  shedWithMonitor(b, -1.1, 0, 1.6, 1.15, 8.6, '#c3cdd2', '#5a7f96');
  b.strip(-0.29, 0.72, 0, 8.1, 0.18, 'x+', 20);
  b.strip(-0.29, 0.36, 0, 8.1, 0.14, 'x+', 20);
  const X = 0.75;
  // 산세조
  for (let i = 0; i < 4; i++) {
    const z = -3.75 + i * 0.52;
    b.box(X, 0.05, z, 0.95, 0.42, 0.46, '#7c9a6b', '#93b37f');
    b.box(X, 0.47, z, 0.5, 0.05, 0.34, '#b7cf9f');
  }
  b.puff([X, 0.6, -3.0], 'steam', 3, { size: 0.35, spread: 0.6 });
  b.tank(1.65, 0.05, -3.6, 0.19, 0.85, '#8fb37a', '#a9c796', 10);
  b.tank(1.65, 0.05, -3.1, 0.19, 0.85, '#8fb37a', '#a9c796', 10);
  // 냉간압연 5스탠드
  table(b, X, 0.26, -1.6, 1.0, 0.5, P.steelL);
  for (let i = 0; i < 5; i++) stand(b, X, -1.35 + i * 0.44, 0.88, 1.05, i % 2 ? P.blue : '#3f6c8a');
  b.box(X, 0.285, -0.4, 0.5, 0.012, 2.6, '#c9d6df');
  coil(b, X, 0.95, 0.19, 0.5, '#aebac4');
  // 소둔로
  b.box(X, 0.05, 2.45, 1.0, 1.75, 1.75, '#b98a63', '#8a6a4f');
  for (let i = 0; i < 5; i++) b.box(X + 0.51, 0.3, 1.75 + i * 0.35, 0.04, 1.3, 0.07, P.steel);
  b.hot(() => {
    for (let i = 0; i < 4; i++) b.box(X + 0.515, 0.6, 1.92 + i * 0.35, 0.02, 0.6, 0.07, '#e86a2c');
  });
  b.stack(1.6, 2.4, 0.07, 2.3, '#c9c5bb');
  b.puff([1.6, 2.4, 2.4], 'smoke', 1, { size: 0.25 });
  b.pile({ mat: 'crc', at: [0.75, 0.05, 3.95], size: [2.0, 0.55, 0.85], color: '#a9b6c2', kind: 'coils' });
  runway(b, -0.25, 1.85, -1.7, 1.3, 1.5, P.steelL);
  crane(b, -0.25, 1.85, -1.5, 1.2, 1.5, 0.25);
  if (up('cal')) {
    b.box(X, 1.8, 2.45, 0.7, 0.4, 1.2, '#cdb08a', P.rust);
    b.box(1.65, 0.05, 1.4, 0.4, 0.8, 0.5, P.teal, P.tealD);
  }
  if (up('agc')) for (let i = 0; i < 5; i++) b.box(X + 0.5, 1.03, -1.35 + i * 0.44, 0.1, 0.1, 0.1, P.red);
  b.lamp([1.35, 0.9, 2.4], '#ffa65a', 1.2);
};

const cgl: ModelFn = (b, up) => {
  b.pad(3, 8);
  shedWithMonitor(b, -0.85, 0, 1.15, 1.0, 7.6, '#c9cfc7', '#5e8a80');
  b.strip(-0.27, 0.6, 0, 7.1, 0.16, 'x+', 18);
  const X = 0.5;
  coil(b, X, -3.55, 0.2, 0.42, '#aebac4');
  // 입측 루퍼
  b.frame(X, 0.05, -2.75, 0.7, 1.7, 0.8, 3, P.steel, 0.045);
  for (let i = 0; i < 4; i++) b.box(X, 0.25, -3.02 + i * 0.18, 0.42, 1.35, 0.012, '#c9d6df');
  // 소둔로
  b.box(X, 0.05, -1.25, 0.95, 1.35, 1.6, '#b98a63', '#8a6a4f');
  b.hot(() => {
    for (let i = 0; i < 4; i++) b.box(X + 0.485, 0.45, -1.8 + i * 0.36, 0.02, 0.55, 0.07, '#e86a2c');
  });
  b.stack(1.25, -1.6, 0.06, 1.9, '#c9c5bb');
  // 도금욕과 냉각탑
  b.box(X, 0.05, 0.1, 0.85, 0.4, 0.75, P.steel, P.dark);
  b.hot(() => b.box(X, 0.455, 0.1, 0.68, 0.012, 0.58, '#ffcf9a'));
  b.box(X, 0.62, 0.1, 0.7, 0.06, 0.2, P.yellow); // 에어나이프
  b.frame(X, 0.05, 0.6, 0.85, 2.85, 1.25, 5, P.steel, 0.05);
  b.box(X, 0.46, 0.1, 0.44, 2.35, 0.012, '#dfe8ec');
  b.box(X, 2.8, 0.55, 0.44, 0.012, 0.9, '#dfe8ec');
  b.box(X, 0.5, 1.0, 0.44, 2.3, 0.012, '#dfe8ec');
  b.box(X, 2.9, 0.6, 1.0, 0.12, 1.4, '#7fb0a6', '#5e8a80');
  for (let i = 0; i < 4; i++) b.box(X, 1.0 + i * 0.45, 0.27, 0.6, 0.22, 0.1, '#8fb0c2');
  b.puff([X, 0.7, 0.1], 'smoke', 1.5, { size: 0.25 });
  if (up('ga')) {
    b.box(X, 0.8, 0.1, 0.62, 0.42, 0.26, '#d08a55', P.rust);
    b.hot(() => b.box(X + 0.315, 0.9, 0.1, 0.012, 0.2, 0.14, P.hot));
  }
  // 스킨패스·출측
  stand(b, X, 1.75, 0.7, 0.75, '#3f7a72');
  b.box(X, 0.29, 2.3, 0.44, 0.012, 1.0, '#dfe8ec');
  coil(b, X, 2.9, 0.2, 0.42, '#d3dee5');
  b.pile({ mat: 'gi', at: [0.55, 0.05, 3.55], size: [1.5, 0.45, 0.62], color: '#c9d6df', kind: 'coils' });
  b.lamp([X, 0.6, 0.1], '#ffcf9a', 1.1);
};

// ───────────────────────── 유틸리티 ─────────────────────────

const substation: ModelFn = (b) => {
  b.pad(2, 3, '#a9a698');
  for (const z of [-1.05, -0.2]) {
    for (const x of [-0.7, 0.7]) b.box(x, 0.05, z, 0.06, 1.25, 0.06, P.silver);
    b.beam([-0.75, 1.27, z], [0.75, 1.27, z], 0.07, 0.07, P.silver);
    for (const x of [-0.4, 0, 0.4]) b.cyl(x, 0.98, z, 0.03, 0.03, 0.27, '#8d5c44', 6);
  }
  for (const x of [-0.4, 0, 0.4]) b.beam([x, 0.98, -1.05], [x, 0.98, -0.2], 0.014, 0.014, P.dark);
  for (const x of [-0.45, 0.45]) {
    b.box(x, 0.05, 0.55, 0.48, 0.42, 0.5, '#7b8f86', '#66786f');
    for (let i = 0; i < 4; i++) b.box(x + 0.27, 0.12, 0.38 + i * 0.11, 0.05, 0.28, 0.04, '#5c6d65');
    for (const s of [-0.13, 0, 0.13]) b.cyl(x + s, 0.47, 0.5, 0.025, 0.02, 0.22, '#8d5c44', 6);
    b.drum(x, 0.62, 0.72, 0.07, 0.36, '#7b8f86', 'x');
  }
  b.box(0, 0.05, 1.18, 1.3, 0.42, 0.42, P.cream, P.brick);
  b.strip(0, 0.24, 1.39, 1.1, 0.12, 'z+', 4);
  for (const [x, z, w, d] of [[0, -1.45, 1.9, 0.02], [0, 1.45, 1.9, 0.02], [-0.95, 0, 0.02, 2.9], [0.95, 0, 0.02, 2.9]]) b.box(x, 0.16, z, w, 0.02, d, P.steelL);
  b.lamp([0, 0.6, 1.3], '#ffe2a8', 0.7);
};

const asu: ModelFn = (b) => {
  b.pad(3, 3);
  b.box(-0.65, 0.05, -0.6, 0.75, 2.75, 0.75, P.white, P.silver); // 콜드박스
  for (let i = 1; i < 6; i++) b.box(-0.65, i * 0.46, -0.6, 0.78, 0.025, 0.78, P.steelL);
  b.box(-0.05, 0.05, -0.75, 0.42, 1.7, 0.42, P.white, P.silver);
  b.cyl(0.4, 0.05, -1.05, 0.16, 0.16, 1.0, P.silver, 12);
  b.cyl(0.78, 0.05, -1.05, 0.16, 0.16, 1.0, P.silver, 12);
  b.box(0.75, 0.05, 0.05, 1.05, 0.65, 1.1, P.blueL, P.blueD);
  b.strips(0.75, 0.36, 0.05, 1.05, 1.1, 0.14, 5, 5);
  b.tank(-0.95, 0.05, 0.85, 0.36, 0.75, P.white, '#dfe3e1', 16);
  b.tank(-0.15, 0.05, 1.0, 0.3, 0.6, P.white, '#dfe3e1', 16);
  b.lathe(-0.95, 0.4, 0.85, [[0.37, 0], [0.37, 0.1]], P.water, 16);
  b.lathe(-0.15, 0.32, 1.0, [[0.31, 0], [0.31, 0.09]], P.teal, 16);
  b.pipe([[-0.65, 2.5, -0.2], [-0.65, 2.5, 0.1], [-0.65, 0.4, 0.2], [0.3, 0.4, 0.2]], 0.05, '#66b7c9');
  b.puff([-0.65, 2.85, -0.6], 'steam', 3, { size: 0.35 });
  b.puff([0.8, 0.85, 1.1], 'steam', 2, { size: 0.35 });
  b.box(0.8, 0.05, 1.1, 0.7, 0.4, 0.5, '#b7a98c', P.steel);
  b.lamp([0.75, 0.6, 0.7], '#ffe2a8', 0.7);
};

const power: ModelFn = (b, up) => {
  b.pad(3, 4);
  b.box(-0.55, 0.05, -0.85, 1.15, 2.05, 1.25, '#8b7f9a', '#6b6079');
  b.strips(-0.55, 1.55, -0.85, 1.15, 1.25, 0.16, 5, 5);
  b.strips(-0.55, 0.9, -0.85, 1.15, 1.25, 0.16, 5, 5);
  b.shed(-0.45, 0.05, 0.85, 1.55, 0.85, 1.6, 0.2, '#a79cb5', '#6b6079', 'z');
  b.strip(0.33, 0.45, 0.85, 1.4, 0.18, 'x+', 6);
  b.strip(-0.45, 0.45, 1.65, 1.3, 0.18, 'z+', 5);
  b.stack(0.55, -1.35, 0.15, 3.35);
  b.puff([0.55, 3.45, -1.35], 'smoke', 5, { size: 0.5 });
  b.pipe([[0.05, 1.2, -1.0], [0.55, 1.2, -1.35]], 0.12, P.pipe);
  gasHolder(b, 0.95, 0.25, 0.42, 1.1, '#c7a24a');
  b.pipe([[0.95, 0.5, 0.65], [0.95, 0.5, 1.2], [0.33, 0.5, 1.2]], 0.07, P.gas);
  // 냉각탑
  for (const z of [1.25, 1.72]) {
    b.box(1.05, 0.05, z, 0.6, 0.45, 0.42, '#b7a98c', P.steel);
    b.cyl(1.05, 0.5, z, 0.16, 0.18, 0.1, P.steelL, 10, P.dark);
    b.puff([1.05, 0.7, z], 'steam', 4, { size: 0.4 });
  }
  if (up('gtcc')) {
    b.box(-1.25, 0.05, 0.75, 0.24, 0.6, 1.2, P.silver, P.steelL);
    b.stack(-1.25, -1.55, 0.1, 2.3, P.silver, false);
    b.box(-0.45, 1.1, 0.4, 0.5, 0.32, 0.5, P.silver, P.steelL);
  }
  b.lamp([-0.5, 1.2, 0.0], '#ffe2a8', 0.9);
};

const electrolyser: ModelFn = (b) => {
  b.pad(3, 4, '#c3c9c4');
  for (let i = 0; i < 4; i++) {
    const z = -1.45 + i * 0.66;
    b.box(-0.45, 0.05, z, 1.6, 0.52, 0.44, P.white, '#dfe9ea');
    b.box(-0.45, 0.2, z + 0.225, 1.5, 0.1, 0.012, '#4fb0c6');
    for (let k = 0; k < 4; k++) b.cyl(-0.95 + k * 0.34, 0.57, z, 0.045, 0.045, 0.08, P.steelL, 8);
    b.pipe([[0.35, 0.42, z], [0.65, 0.42, z]], 0.03, '#4fb0c6');
  }
  b.pipe([[0.65, 0.42, -1.5], [0.65, 0.42, 0.7], [0.8, 0.42, 1.1]], 0.05, '#4fb0c6');
  b.ball(0.9, 0.28, 1.35, 0.4, '#eef4f4', 16);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.9 + sx * 0.28, 0.05, 1.35 + sz * 0.28, 0.05, 0.45, 0.05, P.steelL);
  b.tank(1.1, 0.05, -1.4, 0.24, 0.9, '#cfe0e4', '#b9d3da', 14);
  b.tank(1.1, 0.05, -0.8, 0.24, 0.9, '#cfe0e4', '#b9d3da', 14);
  b.box(-0.6, 0.05, 1.45, 1.1, 0.5, 0.6, P.blueL, P.blueD);
  b.strips(-0.6, 0.28, 1.45, 1.1, 0.6, 0.12, 5, 3);
  b.puff([-0.2, 0.75, -0.6], 'steam', 2.5, { size: 0.3, spread: 0.7 });
  b.lamp([0.9, 0.9, 1.35], '#c9f1ff', 0.8);
};

const ccus: ModelFn = (b) => {
  b.pad(3, 3);
  b.cyl(-0.75, 0.05, -0.65, 0.34, 0.34, 3.15, '#9fb8a9', 18);
  b.dome(-0.75, 3.2, -0.65, 0.34, '#8aa696', 18, 0.5);
  for (let i = 1; i < 6; i++) b.lathe(-0.75, i * 0.52, -0.65, [[0.355, 0], [0.355, 0.03]], P.steel, 18);
  b.cyl(0.2, 0.05, -0.85, 0.2, 0.2, 2.4, '#b9c9bd', 14);
  b.dome(0.2, 2.45, -0.85, 0.2, '#a3b7a8', 14, 0.5);
  b.frame(0.2, 0.05, -0.85, 0.65, 2.2, 0.65, 4, P.steel, 0.04);
  b.pipe([[-0.42, 2.6, -0.65], [0.2, 2.6, -0.85]], 0.05, '#d28b3f');
  b.pipe([[-0.42, 0.5, -0.65], [0.0, 0.5, -0.4], [0.2, 0.7, -0.65]], 0.05, '#4fb0c6');
  b.pipe([[1.35, 0.6, -1.2], [1.35, 0.6, 0.2], [-0.75, 0.6, 0.2], [-0.75, 0.6, -0.35]], 0.1, P.pipe);
  b.box(0.85, 0.05, 0.9, 0.95, 0.55, 0.75, '#a9c0b0', P.greenD);
  b.strips(0.85, 0.3, 0.9, 0.95, 0.75, 0.12, 4, 3);
  for (let i = 0; i < 3; i++) b.drum(-0.75, 0.24, 0.55 + i * 0.34, 0.15, 0.95, P.white, 'x');
  b.puff([-0.75, 3.45, -0.65], 'steam', 5, { size: 0.45 });
  b.lamp([0.85, 0.6, 1.3], '#ffe2a8', 0.7);
};

// ───────────────────────── 지원시설 ─────────────────────────

const office: ModelFn = (b) => {
  b.pad(2, 3, '#cbc6b8');
  b.box(-0.2, 0.05, -0.45, 1.25, 1.85, 1.5, '#5e8199', '#d9d4c6');
  for (let i = 0; i < 6; i++) b.box(-0.2, 0.32 + i * 0.28, -0.45, 1.28, 0.045, 1.53, P.white);
  b.strips(-0.2, 0.42, -0.45, 1.25, 1.5, 0.14, 6, 7);
  b.strips(-0.2, 0.98, -0.45, 1.25, 1.5, 0.14, 6, 7);
  b.strips(-0.2, 1.54, -0.45, 1.25, 1.5, 0.14, 6, 7);
  b.box(-0.2, 1.9, -0.45, 0.45, 0.16, 0.5, P.steelL);
  b.cyl(0.05, 2.06, -0.3, 0.012, 0.012, 0.42, P.white, 6);
  b.box(0.2, 0.05, 0.85, 1.35, 0.42, 0.85, P.white, '#d9d4c6');
  b.strip(0.2, 0.18, 1.275, 1.2, 0.18, 'z+', 5);
  b.strip(0.875, 0.18, 0.85, 0.7, 0.18, 'x+', 3);
  b.box(0.2, 0.47, 1.2, 0.7, 0.05, 0.4, P.red);
  for (const x of [-0.75, -0.75]) for (const z of [0.7, 1.1]) b.ball(x, 0.05, z, 0.12, P.green, 8);
  b.part(
    [0.05, 2.38, -0.3],
    (c) => c.box(0.13, 0, 0, 0.24, 0.13, 0.012, P.red),
    (o, t) => {
      o.rotation.y = Math.sin(t * 1.8) * 0.25;
    },
  );
  b.lamp([0.2, 0.4, 1.4], '#ffe2a8', 0.8);
};

const rnd: ModelFn = (b) => {
  b.pad(3, 3, '#cbc6b8');
  b.box(-0.55, 0.05, -0.55, 1.5, 0.95, 1.5, P.white, '#d9d4c6');
  b.strips(-0.55, 0.26, -0.55, 1.5, 1.5, 0.18, 6, 6);
  b.strips(-0.55, 0.64, -0.55, 1.5, 1.5, 0.18, 6, 6);
  b.box(0.55, 0.05, 0.3, 1.2, 0.62, 1.55, '#8fb0c2', P.blueD);
  b.strips(0.55, 0.28, 0.3, 1.2, 1.55, 0.18, 5, 6);
  b.lathe(0.75, 0.67, -0.05, [[0.36, 0], [0.34, 0.12], [0.24, 0.26], [0.0, 0.34]], '#a9c6d3', 14);
  for (let i = 0; i < 3; i++) b.beam([-1.05 + i * 0.42, 1.02, -0.75], [-1.05 + i * 0.42, 1.2, -0.35], 0.34, 0.02, '#2f4d66', '#3f6687');
  b.part(
    [-0.2, 1.0, -0.95],
    (c) => {
      c.cyl(0, 0, 0, 0.03, 0.03, 0.28, P.steelL, 6);
      c.lathe(0, 0.26, 0, [[0.03, 0], [0.18, 0.08], [0.2, 0.1]], P.white, 12);
    },
    (o, t) => {
      o.rotation.y = t * 0.3;
    },
  );
  for (const [x, z] of [[-1.1, 0.75], [-0.6, 0.95], [-1.1, 1.2]]) b.ball(x, 0.05, z, 0.13, P.green, 8);
  b.box(-0.45, 0.05, 1.05, 0.9, 0.012, 0.35, '#8fae7c');
  b.lamp([0.55, 0.5, 1.2], '#ffe2a8', 0.8);
};

const maint: ModelFn = (b) => {
  b.pad(2, 3);
  b.shed(-0.15, 0.05, -0.35, 1.45, 0.72, 1.9, 0.2, '#d0a24c', '#8a5f22', 'z');
  for (let i = 0; i < 2; i++) b.box(0.585, 0.05, -0.85 + i * 0.85, 0.03, 0.52, 0.62, '#e9dcc0');
  b.strip(-0.15, 0.4, 0.6, 1.2, 0.14, 'z+', 4);
  b.box(-0.45, 0.05, 1.05, 0.7, 0.45, 0.5, P.white, P.steelL);
  b.strips(-0.45, 0.24, 1.05, 0.7, 0.5, 0.12, 3, 2);
  b.box(0.55, 0.05, 1.1, 0.26, 0.18, 0.48, P.red, '#93321f');
  b.box(0.55, 0.23, 0.95, 0.24, 0.12, 0.18, P.white);
  b.beam([0.55, 0.3, 1.2], [0.75, 0.75, 0.75], 0.05, 0.05, P.yellow);
  b.lamp([0.7, 0.6, 0], '#ffe2a8', 0.7);
};

const safety: ModelFn = (b) => {
  b.pad(2, 2, '#cbc6b8');
  b.box(-0.15, 0.05, -0.2, 1.35, 0.72, 1.15, P.white, '#dfe8dc');
  b.strips(-0.15, 0.3, -0.2, 1.35, 1.15, 0.2, 5, 4);
  b.box(-0.15, 0.78, -0.2, 0.12, 0.5, 0.42, '#2f8f5b');
  b.box(-0.15, 0.95, -0.2, 0.13, 0.15, 0.72, '#2f8f5b');
  b.box(0.5, 0.05, 0.66, 0.26, 0.24, 0.5, P.white, P.white);
  b.box(0.5, 0.29, 0.6, 0.18, 0.05, 0.08, P.red);
  b.box(0.5, 0.13, 0.66, 0.27, 0.05, 0.51, '#2f8f5b');
  b.lamp([0.4, 0.6, 0.5], '#d9ffe4', 0.7);
};

const canteen: ModelFn = (b) => {
  b.pad(2, 2, '#cbc6b8');
  b.shed(-0.2, 0.05, -0.3, 1.35, 0.5, 1.1, 0.24, '#e3c9a0', '#b0482f', 'x');
  b.strips(-0.2, 0.24, -0.3, 1.35, 1.1, 0.18, 5, 4);
  b.box(-0.55, 0.62, -0.55, 0.14, 0.42, 0.14, P.brick, P.dark);
  b.puff([-0.55, 1.08, -0.55], 'steam', 1.5, { size: 0.22 });
  for (const [x, z, c] of [[0.15, 0.68, P.red], [0.62, 0.45, P.yellow], [-0.45, 0.7, P.teal]] as const) {
    b.cyl(x, 0.05, z, 0.015, 0.015, 0.34, P.white, 6);
    b.cyl(x, 0.34, z, 0.2, 0.01, 0.1, c, 8);
    b.cyl(x, 0.18, z, 0.1, 0.1, 0.015, P.white, 8);
  }
  b.lamp([0, 0.5, 0.4], '#ffd9a0', 0.8);
};

// ───────────────────────── 조경 ─────────────────────────

export const LEAF: Record<1 | 2 | 3, string> = { 1: '#4c7747', 2: '#6d9a4a', 3: '#f0b7c6' };
/** 나무. 인스턴스 색을 곱해 쓸 때는 leaf를 흰색으로 준다 */
export function treeGeo(b: B, kind: 1 | 2 | 3, leaf: string = LEAF[kind]) {
  if (kind === 1) {
    b.cyl(0, 0, 0, 0.05, 0.04, 0.2, '#6b4a34', 6);
    b.cyl(0, 0.16, 0, 0.27, 0.03, 0.42, leaf, 7);
    b.cyl(0, 0.4, 0, 0.21, 0.02, 0.36, leaf, 7);
    b.cyl(0, 0.62, 0, 0.14, 0.0, 0.28, leaf, 7);
  } else if (kind === 2) {
    b.cyl(0, 0, 0, 0.055, 0.04, 0.28, '#6b4a34', 6);
    b.ball(0, 0.2, 0, 0.27, leaf, 7);
    b.ball(0.12, 0.33, 0.07, 0.17, leaf, 6);
  } else {
    b.cyl(0, 0, 0, 0.05, 0.035, 0.26, '#5b4436', 6);
    b.ball(0, 0.2, 0, 0.23, leaf, 7);
    b.ball(0.14, 0.28, -0.05, 0.15, leaf, 6);
    b.ball(-0.12, 0.28, 0.1, 0.15, leaf, 6);
  }
}
const bed: ModelFn = (b) => {
  b.box(0, 0, 0, 0.86, 0.08, 0.86, '#a08a68', '#5f7d46');
  const r = seeded(7);
  const cols = ['#e2574c', '#f2c14e', '#f6f1e4', '#d977a8'];
  for (let i = 0; i < 22; i++) b.box(-0.36 + r() * 0.72, 0.08, -0.36 + r() * 0.72, 0.07, 0.05 + r() * 0.05, 0.07, cols[i % 4]);
};
const fountain: ModelFn = (b) => {
  b.pad(2, 2, '#d2ccbd');
  b.cyl(0, 0.05, 0, 0.62, 0.62, 0.14, P.white, 20, P.water);
  b.cyl(0, 0.05, 0, 0.12, 0.08, 0.36, P.white, 10);
  b.cyl(0, 0.4, 0, 0.1, 0.24, 0.06, P.white, 14, P.water);
  b.puff([0, 0.5, 0], 'steam', 9, { size: 0.16, rise: 0.5, spread: 0.08 });
  for (const s of [-0.8, 0.8]) for (const q of [-0.8, 0.8]) b.ball(s, 0.05, q, 0.13, P.green, 8);
  for (const s of [-0.78, 0.78]) b.box(s, 0.05, 0, 0.12, 0.09, 0.42, '#8a6a4f');
  b.lamp([0, 0.4, 0], '#c9f1ff', 0.6);
};
const monument: ModelFn = (b) => {
  b.pad(2, 2, '#d2ccbd');
  b.box(0, 0.05, 0, 1.1, 0.16, 1.1, P.concD, P.conc);
  b.lathe(0, 0.21, 0, [[0.3, 0], [0.3, 0.12], [0.37, 0.34, P.rust], [0.38, 0.44, P.rust], [0.25, 1.05, '#7d5443'], [0.17, 1.22, P.dark], [0.17, 1.32, P.dark]], P.rust, 14);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.beam([Math.cos(a) * 0.52, 0.42, Math.sin(a) * 0.52], [Math.cos(a) * 0.31, 0.32, Math.sin(a) * 0.31], 0.05, 0.05, '#b5673a');
  }
  b.hot(() => b.box(0, 0.24, 0.31, 0.14, 0.12, 0.02, P.hot));
  b.box(0, 0.05, 0.75, 0.5, 0.18, 0.08, P.white);
  for (const s of [-0.75, 0.75]) b.ball(s, 0.05, 0.7, 0.13, P.green, 8);
  b.lamp([0, 0.5, 0.6], '#ff9a4c', 0.9);
};

export const MODEL: Record<FacType, ModelFn> = {
  port,
  yard,
  scrapyard,
  warehouse,
  sinter,
  coke,
  bf1,
  bf2,
  dri,
  bof,
  eaf,
  lf,
  rh,
  ccm_b,
  ccm_s,
  barmill,
  hsm,
  plate,
  crm,
  cgl,
  substation,
  asu,
  power,
  electrolyser,
  ccus,
  office,
  rnd,
  maint,
  safety,
  canteen,
  tree1: (b) => treeGeo(b, 1),
  tree2: (b) => treeGeo(b, 2),
  tree3: (b) => treeGeo(b, 3),
  garden: bed,
  fountain,
  monument,
};

// ───────────────────────── 이동체 ─────────────────────────

export type VehKind = 'truck' | 'torpedo' | 'slabcar' | 'scraptruck' | 'coiltruck' | 'van' | 'bus';
export function vehicle(b: B, k: VehKind) {
  const wheels = (z: number[]) => z.forEach((q) => b.box(0, 0, q, 0.2, 0.06, 0.07, '#23272b'));
  if (k === 'torpedo') return torpedo(b);
  if (k === 'truck' || k === 'scraptruck' || k === 'coiltruck') {
    wheels([-0.2, 0.02, 0.24]);
    b.box(0, 0.05, 0.02, 0.18, 0.03, 0.62, P.dark);
    const cab = k === 'truck' ? P.blue : k === 'scraptruck' ? P.red : P.teal;
    b.box(0, 0.06, 0.25, 0.18, 0.17, 0.14, cab, cab);
    b.strip(0, 0.14, 0.32, 0.15, 0.06, 'z+', 1);
    if (k === 'truck') b.box(0, 0.08, -0.08, 0.17, 0.11, 0.42, '#7a6858', '#8d6a55');
    if (k === 'scraptruck') b.box(0, 0.08, -0.08, 0.18, 0.14, 0.42, '#6f7a80', '#8b8f94');
    if (k === 'coiltruck') for (const z of [-0.2, 0.02]) b.drum(0, 0.155, z, 0.075, 0.14, '#9aa7b1', 'x');
  }
  if (k === 'slabcar') {
    wheels([-0.22, 0, 0.22]);
    b.box(0, 0.05, 0, 0.22, 0.05, 0.6, P.yellow);
    b.hot(() => b.box(0, 0.1, -0.04, 0.17, 0.06, 0.42, P.hotR));
    b.box(0, 0.1, 0.27, 0.2, 0.12, 0.08, P.yellow);
  }
  if (k === 'van') {
    wheels([-0.1, 0.1]);
    b.box(0, 0.04, 0, 0.16, 0.14, 0.32, P.red, '#93321f');
    b.box(0, 0.18, -0.03, 0.05, 0.03, 0.05, '#ffcf4a');
  }
  if (k === 'bus') {
    wheels([-0.18, 0.18]);
    b.box(0, 0.04, 0, 0.18, 0.2, 0.52, '#f0c64a', P.white);
    b.strip(0.09, 0.14, 0, 0.44, 0.07, 'x+', 5);
    b.strip(-0.09, 0.14, 0, 0.44, 0.07, 'x-', 5);
  }
}
