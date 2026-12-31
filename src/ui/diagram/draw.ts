// 단면도용 2D 그리기 도구. 가상 해상도 640×400 위에 그리고 실제 크기로 늘려 쓴다.
import type { Sim } from '../../sim/sim';
import type { Family } from '../../sim/types';

export const VW = 640;
export const VH = 400;
export type P = [number, number];
type C2 = CanvasRenderingContext2D;

/** 그림에 넘기는 현재 조업값 */
export interface V {
  p: Record<string, number>;
  k: Record<string, number>;
  up: Set<string>;
  sim: Sim;
  /** 지금 가장 많이 만드는 강종 */
  fam: Family;
}
export interface Dia {
  name: string;
  /** 그림 아래 한 줄 설명 */
  note: string;
  /** 번호 순서대로: 이름, 설명 */
  parts: [string, string][];
  draw: (g: G, v: V) => void;
}

export const COL = {
  bg: '#1f2d38',
  floor: '#2c3d4a',
  steel: '#8b98a3',
  steelD: '#5d6a75',
  brick: '#a9745a',
  brickD: '#8a5a44',
  copper: '#cf8a52',
  water: '#63bcec',
  coal: '#22262c',
  coke: '#565c66',
  ore: '#94452f',
  slag: '#ffab3d',
  slagC: '#b08a68',
  text: '#f6f1e4',
  text2: '#b7c5cf',
  gas: '#a9bfce',
  o2: '#c9e8ff',
  h2: '#7fe3ff',
  accent: '#ffd48a',
  line: '#49606f',
};

const HEAT: [number, number, number, number][] = [
  [500, 78, 86, 95],
  [650, 92, 34, 26],
  [800, 158, 42, 20],
  [900, 200, 60, 22],
  [1000, 228, 88, 26],
  [1100, 244, 122, 36],
  [1200, 255, 158, 50],
  [1300, 255, 190, 78],
  [1400, 255, 212, 112],
  [1500, 255, 231, 158],
  [1600, 255, 243, 205],
  [2000, 255, 255, 255],
];
/** 온도(℃)에 따른 강재 색(실제 가열색에 가깝게) */
export function heat(T: number, a = 1): string {
  let i = 1;
  while (i < HEAT.length - 1 && HEAT[i][0] < T) i++;
  const p = HEAT[i - 1];
  const q = HEAT[i];
  const k = Math.max(0, Math.min(1, (T - p[0]) / (q[0] - p[0])));
  const m = (n: number) => Math.round(p[n] + (q[n] - p[n]) * k);
  return `rgba(${m(1)},${m(2)},${m(3)},${a})`;
}
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const cl = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
/** 번호로 정해지는 의사난수(매 프레임 같은 값) */
export const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const fmt = (v: number, d = 0) => (Number.isFinite(v) ? v.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '-');

export class G {
  marks: P[] = [];
  hot = -1;
  t = 0;
  private hatchPat: CanvasPattern | null = null;
  constructor(public c: C2) {
    const h = document.createElement('canvas');
    h.width = h.height = 16;
    const k = h.getContext('2d')!;
    k.fillStyle = COL.brick;
    k.fillRect(0, 0, 16, 16);
    k.strokeStyle = COL.brickD;
    k.lineWidth = 2;
    k.beginPath();
    for (let i = -16; i <= 16; i += 8) {
      k.moveTo(i, 16);
      k.lineTo(i + 16, 0);
    }
    k.stroke();
    this.hatchPat = c.createPattern(h, 'repeat');
    if (this.hatchPat) this.hatchPat.setTransform(new DOMMatrix().scale(0.5));
  }
  begin(t: number, hot: number) {
    this.t = t;
    this.hot = hot;
    this.marks = [];
    const c = this.c;
    c.fillStyle = COL.bg;
    c.fillRect(0, 0, VW, VH);
    c.lineJoin = 'round';
    c.lineCap = 'butt';
  }

  // ── 도형 ──
  poly(pts: P[], fill: string | null, stroke?: string, lw = 1.5, open = false) {
    const c = this.c;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    if (!open) c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.stroke();
    }
  }
  path(d: string | Path2D, fill: string | CanvasGradient | null, stroke?: string, lw = 1.5) {
    const c = this.c;
    const p = typeof d === 'string' ? new Path2D(d) : d;
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.stroke(p);
    }
  }
  /** 내화물 단면(벽돌 빗금) */
  brick(d: string, stroke = '#6d4634', lw = 1.2) {
    const c = this.c;
    const p = new Path2D(d);
    c.fillStyle = this.hatchPat ?? COL.brick;
    c.fill(p, 'evenodd');
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke(p);
  }
  rect(x: number, y: number, w: number, h: number, fill: string | null, stroke?: string, lw = 1.5, r = 0) {
    const c = this.c;
    c.beginPath();
    if (r) c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.stroke();
    }
  }
  circle(x: number, y: number, r: number, fill: string | null, stroke?: string, lw = 1.5) {
    const c = this.c;
    c.beginPath();
    c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.stroke();
    }
  }
  line(pts: P[], color: string, lw = 2, dash?: number[], off = 0) {
    const c = this.c;
    c.save();
    c.strokeStyle = color;
    c.lineWidth = lw;
    if (dash) {
      c.setLineDash(dash);
      c.lineDashOffset = off;
    }
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.stroke();
    c.restore();
  }
  grad(x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
    const g = this.c.createLinearGradient(x0, y0, x1, y1);
    for (const [k, s] of stops) g.addColorStop(k, s);
    return g;
  }
  glow(x: number, y: number, r: number, color: string, a = 0.8) {
    const c = this.c;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.save();
    c.globalAlpha = a;
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }
  clip(d: string, f: () => void) {
    this.c.save();
    this.c.clip(new Path2D(d));
    f();
    this.c.restore();
  }
  at(x: number, y: number, rot: number, f: () => void, s = 1) {
    this.c.save();
    this.c.translate(x, y);
    this.c.rotate(rot);
    if (s !== 1) this.c.scale(s, s);
    f();
    this.c.restore();
  }

  // ── 흐름 ──
  arrow(a: P, b: P, color: string, lw = 3, head = 9) {
    const an = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const e: P = [b[0] - Math.cos(an) * head * 0.8, b[1] - Math.sin(an) * head * 0.8];
    this.line([a, e], color, lw);
    this.poly(
      [b, [b[0] - Math.cos(an - 0.45) * head, b[1] - Math.sin(an - 0.45) * head], [b[0] - Math.cos(an + 0.45) * head, b[1] - Math.sin(an + 0.45) * head]],
      color,
    );
  }
  /** 꺾은선을 따라 흐르는 점 */
  flow(pts: P[], color: string, speed = 40, gap = 22, r = 2.6) {
    const len: number[] = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = len[len.length - 1];
    for (let s = (this.t * speed) % gap; s < L; s += gap) {
      let i = 1;
      while (len[i] < s) i++;
      const k = (s - len[i - 1]) / Math.max(1e-6, len[i] - len[i - 1]);
      this.circle(lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k), r, color);
    }
  }

  // ── 글자 ──
  text(s: string, x: number, y: number, o: { size?: number; color?: string; align?: CanvasTextAlign; bold?: boolean; halo?: boolean } = {}) {
    const c = this.c;
    c.font = `${o.bold ? 700 : 400} ${o.size ?? 15}px "Plex KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif`;
    c.textAlign = o.align ?? 'left';
    c.textBaseline = 'middle';
    if (o.halo !== false) {
      c.strokeStyle = 'rgba(20,30,38,.85)';
      c.lineWidth = 4;
      c.strokeText(s, x, y);
    }
    c.fillStyle = o.color ?? COL.text;
    c.fillText(s, x, y);
  }
  /** 번호표. to를 주면 그 지점까지 지시선을 긋는다. */
  mark(n: number, x: number, y: number, to?: P) {
    this.marks[n] = [x, y];
    const on = this.hot === n;
    if (to) {
      this.line([[x, y], to], 'rgba(20,30,38,.8)', 4);
      this.line([[x, y], to], on ? '#ffd23f' : COL.text, 1.6);
      this.circle(to[0], to[1], 3, on ? '#ffd23f' : COL.text);
    }
    if (on) this.circle(x, y, 15 + Math.sin(this.t * 7) * 2, 'rgba(255,210,63,.35)');
    this.circle(x, y, 11.5, on ? '#ffd23f' : COL.text, '#16222b', 1.6);
    const c = this.c;
    c.font = '700 15px "Plex KR","Malgun Gothic",sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#16222b';
    c.fillText(String(n), x, y + 1);
  }
  /** 계기판 값 */
  tag(x: number, y: number, name: string, value: string, o: { w?: number; bad?: boolean } = {}) {
    const w = o.w ?? 128;
    this.rect(x, y, w, 42, '#13202a', o.bad ? '#ff7a66' : COL.line, 1.5, 3);
    this.text(name, x + 9, y + 13, { size: 13.5, color: COL.text2, halo: false });
    this.text(value, x + 9, y + 30, { size: 17, bold: true, color: o.bad ? '#ff9b8a' : COL.accent, halo: false });
  }

  // ── 작은 그래프 ──
  /** 축과 곡선. f는 0..1 → 0..1 */
  plot(x: number, y: number, w: number, h: number, o: { title: string; xl?: string; yl?: string; curves: { f: (u: number) => number; color: string; name?: string; nu?: number; dash?: number[]; lw?: number }[]; at?: number; atName?: string }) {
    this.rect(x, y, w, h, '#17242e', COL.line, 1.2);
    this.text(o.title, x + 2, y - 12, { size: 15, bold: true });
    for (const k of o.curves) {
      const pts: P[] = [];
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const q = k.f(u);
        if (Number.isFinite(q)) pts.push([x + u * w, y + h - cl(q) * (h - 6) - 3]);
      }
      this.line(pts, k.color, k.lw ?? 2.4, k.dash);
      if (k.name && pts.length) {
        const e = pts[Math.round(pts.length * (k.nu ?? 0.78))];
        this.text(k.name, e[0], e[1] - 11, { size: 14, color: k.color, align: 'center' });
      }
    }
    if (o.at !== undefined) {
      const ax = x + cl(o.at) * w;
      this.line([[ax, y + 1], [ax, y + h - 1]], '#fff', 1.3, [4, 3]);
      for (const k of o.curves) {
        const q = k.f(cl(o.at));
        if (Number.isFinite(q)) this.circle(ax, y + h - cl(q) * (h - 6) - 3, 4, k.color, '#fff', 1.4);
      }
      if (o.atName) this.text(o.atName, cl(ax, x + 28, x + w - 28), y + h + 12, { size: 14, align: 'center', color: COL.accent });
    }
    if (o.xl && !o.atName) this.text(o.xl, x + w / 2, y + h + 12, { size: 14, align: 'center', color: COL.text2 });
    if (o.yl) this.text(o.yl, x + 5, y + 11, { size: 13, color: COL.text2 });
  }
}
