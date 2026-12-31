// 차트: 선, 가로막대, 구간막대. 값은 말풍선과 표 보기로도 읽을 수 있다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Btn } from './kit';
import { num } from './format';

export interface Series {
  name: string;
  color: string;
  data: number[];
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, set] = useState(420);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(() => set(Math.max(160, el.clientWidth)));
    o.observe(el);
    set(Math.max(160, el.clientWidth));
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}

/** 보기 좋은 눈금 간격 */
export function ticks(lo: number, hi: number, n = 4): number[] {
  const span = hi - lo || 1;
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const k = [1, 2, 2.5, 5, 10].find((m) => m * p >= raw)! * p;
  const out: number[] = [];
  for (let v = Math.ceil(lo / k) * k; v <= hi + k * 0.001; v += k) out.push(Math.abs(v) < k * 1e-6 ? 0 : v);
  return out;
}

export function Line({
  series,
  label,
  h = 150,
  fmt,
  axis,
  zero,
  refs = [],
  table,
}: {
  series: Series[];
  /** i번째 점의 가로축 이름 */
  label: (i: number) => string;
  h?: number;
  fmt: (v: number) => string;
  axis?: (v: number) => string;
  zero?: boolean;
  refs?: { v: number; name: string }[];
  /** 표 보기 단추 */
  table?: boolean;
}) {
  const [ref, w] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const [tab, setTab] = useState(false);
  const n = Math.max(...series.map((s) => s.data.length), 0);
  const all = series.flatMap((s) => s.data).concat(refs.map((r) => r.v));
  if (n < 2)
    return (
      <div class="chart sub" ref={ref}>
        아직 기록이 부족합니다. 두 번 이상 기록되면 그래프가 나타납니다.
      </div>
    );
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  if (zero) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
  if (!zero || lo < 0) lo -= pad;
  hi += pad;
  const ax = axis ?? fmt;
  const ys = ticks(lo, hi, h > 110 ? 4 : 2);
  const L = Math.max(...ys.map((v) => ax(v).length)) * 7 + 10;
  const R = 14;
  const T = 10;
  const Bm = 20;
  const X = (i: number) => L + ((w - L - R) * i) / (n - 1);
  const Y = (v: number) => T + (h - T - Bm) * (1 - (v - lo) / (hi - lo));
  const pick = (e: PointerEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - L) / (w - L - R)) * (n - 1)))));
  };
  const every = Math.max(1, Math.round((n - 1) / Math.max(2, Math.floor((w - L) / 90))));
  const xs: number[] = [];
  for (let i = n - 1; i >= 0; i -= every) xs.unshift(i);
  return (
    <div class="chart" ref={ref}>
      <div class="row sp">
        {series.length > 1 ? (
          <div class="leg">
            {series.map((s) => (
              <span key={s.name} style={{ '--k': s.color } as never}>
                {s.name}
              </span>
            ))}
          </div>
        ) : (
          <span />
        )}
        {table && (
          <Btn cls="sm" on={tab} onClick={() => setTab(!tab)}>
            {tab ? '그래프로' : '표로'}
          </Btn>
        )}
      </div>
      {tab ? (
        <div style={{ maxHeight: '18rem', overflow: 'auto' }}>
          <table class="t">
            <thead>
              <tr>
                <th>시점</th>
                {series.map((s) => (
                  <th key={s.name} class="r">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...Array(n)].map((_, k) => {
                const i = n - 1 - k;
                return (
                  <tr key={i}>
                    <td>{label(i)}</td>
                    {series.map((s) => (
                      <td key={s.name} class="r n">
                        {fmt(s.data[i])}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} onPointerMove={pick as never} onPointerLeave={() => setAt(null)} role="img" aria-label={series.map((s) => `${s.name} ${fmt(s.data[s.data.length - 1])}`).join(', ')}>
            {ys.map((v) => (
              <g key={v}>
                <line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke={v === 0 && lo < 0 ? '#a5977a' : '#e6dcc5'} />
                <text x={L - 6} y={Y(v) + 4} text-anchor="end" class="n">
                  {ax(v)}
                </text>
              </g>
            ))}
            {xs.map((i) => (
              <text key={i} x={X(i)} y={h - 4} text-anchor={i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}>
                {label(i)}
              </text>
            ))}
            {refs.map((r) => (
              <g key={r.name}>
                <line x1={L} x2={w - R} y1={Y(r.v)} y2={Y(r.v)} stroke="#685f50" stroke-width="1.5" stroke-dasharray="6 4" />
                <text x={w - R} y={Y(r.v) - 5} text-anchor="end">
                  {r.name} {fmt(r.v)}
                </text>
              </g>
            ))}
            {series.map((s) => (
              <polyline key={s.name} points={s.data.map((v, i) => `${X(i + n - s.data.length).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')} fill="none" stroke={s.color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
            ))}
            {series.map((s) => (
              <circle key={s.name} cx={X(n - 1)} cy={Y(s.data[s.data.length - 1])} r="4" fill={s.color} stroke="#fbf6ea" stroke-width="2" />
            ))}
            {at !== null && (
              <g>
                <line x1={X(at)} x2={X(at)} y1={T} y2={h - Bm} stroke="#26221c" stroke-width="1" />
                {series.map((s) => {
                  const v = s.data[at - (n - s.data.length)];
                  return v === undefined ? null : <circle key={s.name} cx={X(at)} cy={Y(v)} r="4.5" fill={s.color} stroke="#fbf6ea" stroke-width="2" />;
                })}
              </g>
            )}
          </svg>
          {at !== null && (
            <div class="ctip" style={X(at) > w * 0.55 ? { right: `${w - X(at) + 10}px` } : { left: `${X(at) + 10}px` }}>
              {label(at)}
              {series.map((s) => {
                const v = s.data[at - (n - s.data.length)];
                return v === undefined ? null : (
                  <div key={s.name}>
                    {series.length > 1 && <em style={{ '--k': s.color } as never} />}
                    <b>{fmt(v)}</b> {series.length > 1 ? s.name : ''}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** 순위 비교용 가로막대. 한 색만 쓴다. */
export function HBars({ rows, fmt, color = 'var(--c1)', w = 16 }: { rows: { name: string; v: number; tip?: string }[]; fmt: (v: number) => string; color?: string; w?: number }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.v)), 1e-9);
  return (
    <div class="hb">
      {rows.map((r) => [
        <span key={`${r.name}n`}>{r.name}</span>,
        <div key={`${r.name}b`} class="bar1" data-tip={r.tip} style={{ '--k': color } as never}>
          <i style={{ width: `${(Math.abs(r.v) / max) * w}rem`, minWidth: r.v ? '2px' : 0 }} />
          <span>{fmt(r.v)}</span>
        </div>,
      ])}
    </div>
  );
}

const INK: Record<string, string> = { '#f2a600': '#0b0b0b', '#fbb315': '#0b0b0b' };
/** 하나의 전체를 나눈 구간막대. 좁은 구간의 값은 범례와 말풍선으로 읽는다. */
export function Seg({ parts, fmt }: { parts: { name: string; v: number; color: string }[]; fmt: (v: number) => string }) {
  const [ref, w] = useWidth();
  const list = parts.filter((p) => p.v > 0);
  const sum = list.reduce((a, p) => a + p.v, 0);
  if (sum <= 0) return <div ref={ref} class="sub">해당 없음</div>;
  return (
    <div ref={ref}>
      <div class="seg" role="img" aria-label={list.map((p) => `${p.name} ${fmt(p.v)} ${num((p.v / sum) * 100)}%`).join(', ')}>
        {list.map((p) => {
          const share = p.v / sum;
          return (
            <div key={p.name} style={{ flex: `${p.v} 0 0`, '--k': p.color, '--t': INK[p.color] ?? '#fff' } as never} data-tip={`${p.name} ${fmt(p.v)} (${num(share * 100)}%)`}>
              {share * w > 42 ? `${num(share * 100)}%` : ''}
            </div>
          );
        })}
      </div>
      <div class="leg box" style={{ display: 'flex', flexWrap: 'wrap', gap: '.1rem 1rem', marginTop: '.35rem' }}>
        {list.map((p) => (
          <span key={p.name} style={{ '--k': p.color } as never}>
            {p.name} <span class="sub">{fmt(p.v)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function Spark({ data, w = 90, h = 22, color = '#257de0' }: { data: number[]; w?: number; h?: number; color?: string }) {
  if (data.length < 2) return <svg width={w} height={h} />;
  const lo = Math.min(...data);
  const hi = Math.max(...data);
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * (w - 6) + 1).toFixed(1)},${(h - 4 - ((v - lo) / (hi - lo || 1)) * (h - 8)).toFixed(1)}`);
  const [x, y] = pts[pts.length - 1].split(',');
  return (
    <svg width={w} height={h} aria-hidden="true" style={{ display: 'block' }}>
      <polyline points={pts.join(' ')} fill="none" stroke="#9c927e" stroke-width="1.5" stroke-linejoin="round" />
      <circle cx={x} cy={y} r="2.6" fill={color} />
    </svg>
  );
}
