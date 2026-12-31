// 창·버튼·게이지 같은 공용 부품
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '../audio/audio';
import { WINDEF, game } from '../game/game';
import type { Win } from '../game/game';
import { Icon } from './icons';

export const WCOL: Record<string, string> = {
  build: '#a8772e',
  fac: '#4d6a80',
  flow: '#4d6a80',
  plan: '#4d6a80',
  orders: '#85507a',
  market: '#3f7350',
  finance: '#3f7350',
  buy: '#8a5440',
  energy: '#2c7a80',
  research: '#7b6bb0',
  staff: '#6c7a35',
  wiki: '#a04e3a',
  portfolio: '#2f5f9e',
  goals: '#a8772e',
  news: '#5f666d',
  advice: '#b0672a',
  settings: '#5f666d',
  map: '#5f666d',
};

export function Window({ w, title, tabs, children, flush }: { w: Win; title: string; tabs?: { id: string; name: string; icon?: string }[]; children: ComponentChildren; flush?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button') || e.button !== 0) return;
    const el = ref.current!;
    const h = e.currentTarget as HTMLElement;
    const sx = e.clientX - w.x;
    const sy = e.clientY - w.y;
    h.setPointerCapture(e.pointerId);
    const mv = (k: PointerEvent) => {
      game.moveWin(w.id, k.clientX - sx, k.clientY - sy, false);
      el.style.left = `${w.x}px`;
      el.style.top = `${w.y}px`;
    };
    const up = (k: PointerEvent) => {
      game.moveWin(w.id, k.clientX - sx, k.clientY - sy, true);
      h.removeEventListener('pointermove', mv);
      h.removeEventListener('pointerup', up);
      h.removeEventListener('pointercancel', up);
    };
    h.addEventListener('pointermove', mv);
    h.addEventListener('pointerup', up);
    h.addEventListener('pointercancel', up);
  };
  const top = game.wins[game.wins.length - 1] === w;
  return (
    <section
      ref={ref}
      class="win bev"
      data-win={w.id}
      style={{ '--w': WCOL[w.id] ?? '#5f666d', left: `${w.x}px`, top: `${w.y}px`, width: `${WINDEF[w.id].w}rem` } as never}
      onPointerDown={() => !top && game.front(w.id)}
      aria-label={title}
    >
      <header onPointerDown={down as never}>
        <h2>{title}</h2>
        <button class="bev" style={{ '--b': WCOL[w.id] } as never} onClick={() => game.close(w.id)} aria-label="창 닫기">
          <Icon id="close" />
        </button>
      </header>
      {tabs && (
        <div class="tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={w.tab === t.id} class={w.tab === t.id ? 'on' : ''} data-tab={t.id} onClick={() => game.setTab(w.id, t.id)}>
              {t.icon && <Icon id={t.icon} />}
              {t.name}
            </button>
          ))}
        </div>
      )}
      <div class={`pane${flush ? ' flush' : ''}`}>{children}</div>
    </section>
  );
}

export function Btn({
  children,
  onClick,
  cls = '',
  disabled,
  tip,
  on,
  icon,
  id,
}: {
  children?: ComponentChildren;
  onClick: () => void;
  cls?: string;
  disabled?: boolean;
  tip?: string;
  on?: boolean;
  icon?: string;
  id?: string;
}) {
  return (
    <button
      type="button"
      class={`btn bev ${cls} ${on ? 'on' : ''} ${icon ? 'ic' : ''}`}
      disabled={disabled}
      data-tip={tip}
      data-id={id}
      onClick={() => {
        audio.unlock();
        audio.play('click');
        onClick();
        game.emit();
      }}
    >
      {icon && <Icon id={icon} />}
      {children}
    </button>
  );
}

export function Meter({ v, max = 1, tone, mark, tip }: { v: number; max?: number; tone?: 'good' | 'warn' | 'bad' | 'c1' | 'c2' | 'c3'; mark?: number; tip?: string }) {
  const c = { good: '--good-m', warn: '--warn-m', bad: '--bad-m', c1: '--c1', c2: '--c2', c3: '--c3' }[tone ?? 'c1'];
  const p = Math.max(0, Math.min(1, max > 0 ? v / max : 0)) * 100;
  return (
    <div class="meter" style={{ '--m': `var(${c})` } as never} data-tip={tip} role="meter" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${p}%` }} />
      {mark !== undefined && <u style={{ left: `calc(${Math.max(0, Math.min(1, mark / max)) * 100}% - 1px)` }} />}
    </div>
  );
}
/** 높을수록 좋은 값의 색조 */
export const tone = (v: number, bad: number, ok: number): 'good' | 'warn' | 'bad' => (v < bad ? 'bad' : v < ok ? 'warn' : 'good');

export function Slider({
  v,
  min,
  max,
  step,
  onInput,
  disabled,
  band,
  label,
  id,
}: {
  v: number;
  min: number;
  max: number;
  step: number;
  onInput: (v: number) => void;
  disabled?: boolean;
  /** 권장 범위 */
  band?: [number, number];
  label: string;
  id?: string;
}) {
  // 손잡이 폭(1rem)만큼 양끝을 뺀 실제 이동구간에 권장 범위를 그린다
  const at = (x: number) => (Math.max(min, Math.min(max, x)) - min) / (max - min);
  return (
    <div class="track">
      <input
        type="range"
        aria-label={label}
        data-id={id}
        min={min}
        max={max}
        step={step}
        value={v}
        disabled={disabled}
        onInput={(e) => {
          onInput(Number((e.target as HTMLInputElement).value));
          game.emit();
        }}
      />
      {band && <s style={{ left: `calc(.5rem + (100% - 1rem) * ${at(band[0])})`, width: `calc((100% - 1rem) * ${at(band[1]) - at(band[0])})` }} />}
    </div>
  );
}

export function Check({ v, onChange, children, disabled }: { v: boolean; onChange: (v: boolean) => void; children: ComponentChildren; disabled?: boolean }) {
  return (
    <label class="ck">
      <input
        type="checkbox"
        checked={v}
        disabled={disabled}
        onChange={(e) => {
          audio.play('click');
          onChange((e.target as HTMLInputElement).checked);
          game.emit();
        }}
      />
      <span>{children}</span>
    </label>
  );
}

export function Sec({ children, note }: { children: ComponentChildren; note?: ComponentChildren }) {
  return (
    <h3 class="sec">
      <span>{children}</span>
      {note && <small>{note}</small>}
    </h3>
  );
}

export const WikiLink = ({ id, children }: { id: string; children: ComponentChildren }) => (
  <button type="button" class="link" onClick={() => game.openWiki(id)}>
    {children}
  </button>
);

/** data-tip 속성이 있는 요소에 말풍선을 띄운다 */
export function Tips() {
  const [t, set] = useState<{ x: number; y: number; text: string } | null>(null);
  useEffect(() => {
    let timer = 0;
    let el: HTMLElement | null = null;
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const k = (e.target as HTMLElement | null)?.closest?.('[data-tip]') as HTMLElement | null;
      if (k === el) return;
      el = k;
      clearTimeout(timer);
      set(null);
      if (!k?.dataset.tip) return;
      timer = window.setTimeout(() => {
        if (!k.isConnected || !k.dataset.tip) return;
        const r = k.getBoundingClientRect();
        set({ x: Math.min(innerWidth - 330, Math.max(6, r.left)), y: r.bottom + 6 > innerHeight - 90 ? -(innerHeight - r.top + 6) : r.bottom + 6, text: k.dataset.tip });
      }, 260);
    };
    const hide = () => {
      clearTimeout(timer);
      set(null);
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerdown', hide);
    document.addEventListener('wheel', hide, { passive: true });
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('wheel', hide);
    };
  }, []);
  if (!t) return null;
  return (
    <div class="tip" role="tooltip" style={t.y < 0 ? { left: `${t.x}px`, bottom: `${-t.y}px` } : { left: `${t.x}px`, top: `${t.y}px` }}>
      {t.text}
    </div>
  );
}
