// 움직이는 단면도 컴포넌트. 지금 조업값을 읽어 그림에 반영한다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { DEF } from '../../sim/facilities';
import { FLAT } from '../../sim/materials';
import { RECIPE } from '../../sim/recipes';
import type { Sim } from '../../sim/sim';
import type { FacType, Facility, Family } from '../../sim/types';
import { G, VH, VW } from './draw';
import type { Dia, V } from './draw';
import { IRON } from './iron';
import { ROLL } from './roll';
import { STEEL } from './steel';

export const DIAGRAMS: Record<string, Dia> = { ...IRON, ...STEEL, ...ROLL };
const OF: Partial<Record<FacType, string>> = {
  bf1: 'bf',
  bf2: 'bf',
  sinter: 'sinter',
  coke: 'coke',
  dri: 'dri',
  bof: 'bof',
  eaf: 'eaf',
  lf: 'lf',
  rh: 'rh',
  ccm_s: 'ccm_s',
  ccm_b: 'ccm_b',
  hsm: 'hsm',
  plate: 'plate',
  crm: 'crm',
  cgl: 'cgl',
  barmill: 'barmill',
  power: 'energy',
};
const TYPES: Partial<Record<string, FacType[]>> = {};
for (const [t, d] of Object.entries(OF)) (TYPES[d] ??= []).push(t as FacType);
export const diagramOf = (t: FacType): string => OF[t] ?? '';

const fakes = new Map<string, Facility>();
/** 아직 짓지 않은 설비는 표준 조업값으로 보여 준다 */
function standIn(type: FacType): Facility {
  let f = fakes.get(type);
  if (!f) {
    f = {
      id: -1,
      type,
      upgrades: [],
      params: Object.fromEntries(DEF[type].params.map((p) => [p.id, p.def])),
      cond: 95,
      lining: 95,
      heat: 100,
      connected: true,
      kpi: {},
    } as unknown as Facility;
    fakes.set(type, f);
  }
  return f;
}
export function valuesOf(id: string, sim: Sim, f?: Facility): V {
  const types = TYPES[id];
  const k = f ?? (types ? (sim.live(...types)[0] ?? standIn(types[0])) : undefined);
  let kpi = k?.kpi ?? {};
  let fam: Family = 'CQ';
  if (k) {
    if (k.id === -1) kpi = RECIPE[k.type]?.(k, sim).kpi ?? {};
    const mix = sim.mix(k);
    let best = 0;
    for (const m of [...FLAT, 'RB'] as Family[]) if ((mix[m] ?? 0) > best) [best, fam] = [mix[m]!, m];
  }
  return { p: k?.params ?? {}, k: kpi, up: new Set(k?.upgrades), sim, fam };
}

export function Diagram({ id, f, sim }: { id: string; f?: Facility; sim: Sim }) {
  const d = DIAGRAMS[id];
  const cv = useRef<HTMLCanvasElement>(null);
  const live = useRef({ sim, f });
  live.current = { sim, f };
  const hot = useRef(-1);
  const [sel, setSel] = useState(-1);
  const marks = useRef<[number, number][]>([]);
  const pick = (n: number) => {
    if (hot.current === n) return;
    hot.current = n;
    setSel(n);
  };
  useEffect(() => {
    const el = cv.current;
    if (!el || !d) return;
    const c = el.getContext('2d')!;
    const g = new G(c);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = performance.now();
    let t = 3;
    let was = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - was < 24) return; // 그림은 초당 40장이면 충분하다
      was = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!calm) t += dt;
      const w = el.clientWidth;
      if (!w) return;
      const r = Math.min(2, devicePixelRatio || 1);
      const pw = Math.round(w * r);
      const ph = Math.round((pw * VH) / VW);
      if (el.width !== pw || el.height !== ph) {
        el.width = pw;
        el.height = ph;
      }
      c.setTransform(pw / VW, 0, 0, pw / VW, 0, 0);
      g.begin(t, hot.current);
      d.draw(g, valuesOf(id, live.current.sim, live.current.f));
      marks.current = g.marks;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [id]);
  if (!d) return null;
  return (
    <figure class="figure">
      <canvas
        ref={cv}
        class="dia"
        style={{ aspectRatio: `${VW} / ${VH}` }}
        role="img"
        aria-label={`${d.name}. ${d.note}`}
        onPointerMove={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * VW;
          const y = ((e.clientY - r.top) / r.height) * VH;
          let best = -1;
          let bd = 24;
          marks.current.forEach((m, i) => {
            const q = m ? Math.hypot(m[0] - x, m[1] - y) : 99;
            if (q < bd) [bd, best] = [q, i];
          });
          pick(best);
        }}
        onPointerLeave={() => pick(-1)}
      />
      <ol class="parts">
        {d.parts.map(([n, s], i) => (
          <li key={n} class={sel === i + 1 ? 'on' : ''} onPointerEnter={() => pick(i + 1)} onPointerLeave={() => pick(-1)}>
            <b>{n}</b> {s}
          </li>
        ))}
      </ol>
    </figure>
  );
}
