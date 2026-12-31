// 저장·불러오기: 상태는 순수 JSON이라 그대로 직렬화한다
import { DEF } from './facilities';
import { TECH } from './techs';
import { Sim } from './sim';
import { SAVE_VERSION, blankEnergy, blankLedger, newState } from './state';
import type { SimState } from './types';

const PREFIX = 'steel-tycoon/';
export const SLOTS = ['auto', '1', '2', '3'] as const;
export type Slot = (typeof SLOTS)[number];

export interface SaveMeta {
  slot: Slot;
  scenario: string;
  t: number;
  startYear: number;
  cash: number;
  rating: number;
  /** 저장 시각(ms) */
  at: number;
}

interface SaveFile {
  app: 'steel-tycoon';
  v: number;
  at: number;
  state: SimState;
}

export function pack(sim: Sim, at = Date.now()): string {
  const f: SaveFile = { app: 'steel-tycoon', v: SAVE_VERSION, at, state: sim.s };
  // 소수점 자리를 줄여 저장 크기를 절반으로 낮춘다
  return JSON.stringify(f, (_k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(9)) : v));
}

/** 저장 문자열을 검사해 시뮬레이션을 되살린다. 실패하면 사용자에게 보여줄 이유를 던진다. */
export function unpack(text: string): Sim {
  let f: SaveFile;
  try {
    f = JSON.parse(text) as SaveFile;
  } catch {
    throw new Error('저장 파일을 읽을 수 없습니다. 파일이 손상되었거나 다른 형식입니다.');
  }
  if (!f || f.app !== 'steel-tycoon' || !f.state) throw new Error('스틸 타이쿤 저장 파일이 아닙니다.');
  if (f.v > SAVE_VERSION) throw new Error('더 새로운 버전에서 만든 저장 파일입니다. 게임을 업데이트해 주세요.');
  const raw = f.state;
  if (!Array.isArray(raw.facs) || !Array.isArray(raw.road) || typeof raw.t !== 'number' || !Number.isFinite(raw.t) || typeof raw.cash !== 'number' || !Number.isFinite(raw.cash))
    throw new Error('저장 파일에 필요한 정보가 빠져 있습니다.');
  // 이후 버전에서 항목이 늘어도 열리도록 기본값 위에 덮어쓴다
  const base = newState({ scenario: raw.scenario, seed: raw.seed, startYear: raw.startYear, cash: raw.cash, credit: raw.credit });
  const s: SimState = {
    ...base,
    ...raw,
    v: SAVE_VERSION,
    en: { ...blankEnergy(), ...raw.en },
    led: { ...blankLedger(), ...raw.led },
    ytd: { ...blankLedger(), ...raw.ytd },
    buy: { ...base.buy, ...raw.buy },
    staff: { ...base.staff, ...raw.staff },
    flags: { ...base.flags, ...raw.flags },
  };
  s.facs = raw.facs.filter((k) => DEF[k.type]);
  for (const k of s.facs) for (const p of DEF[k.type].params) k.params[p.id] ??= p.def;
  s.tech = raw.tech.filter((t) => TECH[t]);
  if (s.techNow && !TECH[s.techNow]) s.techNow = null;
  return new Sim(s);
}

/** 다른 페이지의 틀(iframe) 안에서는 브라우저가 내려받기를 막으므로 파일 대신 클립보드로 내보낸다 */
export const FRAMED = typeof window !== 'undefined' && window.self !== window.top;
export const EXPORT = FRAMED ? '저장 내용 복사' : '파일로 내보내기';

const store = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};
/** 적어 둔 것이 다음에 켤 때까지 남는 곳인지. 웹 페이지 틀 안에서는 지워질 수 있다고 본다 */
export const KEPT =
  !FRAMED &&
  (() => {
    try {
      const ls = store()!;
      ls.setItem(`${PREFIX}probe`, '1');
      ls.removeItem(`${PREFIX}probe`);
      return true;
    } catch {
      return false;
    }
  })();

export function saveTo(slot: Slot, sim: Sim): string {
  const ls = store();
  if (!ls) return `이 환경에서는 저장소를 쓸 수 없습니다. 「${EXPORT}」를 이용하세요.`;
  try {
    ls.setItem(PREFIX + slot, pack(sim));
    const m: SaveMeta = { slot, scenario: sim.s.scenario, t: sim.s.t, startYear: sim.s.startYear, cash: sim.s.cash, rating: sim.s.rating.total, at: Date.now() };
    ls.setItem(`${PREFIX + slot}.meta`, JSON.stringify(m));
    return '';
  } catch {
    return `저장 공간이 부족해 저장하지 못했습니다. 「${EXPORT}」를 이용하세요.`;
  }
}
export function loadFrom(slot: Slot): Sim {
  const t = store()?.getItem(PREFIX + slot);
  if (!t) throw new Error('저장된 게임이 없습니다.');
  return unpack(t);
}
export function metas(): SaveMeta[] {
  const ls = store();
  if (!ls) return [];
  const out: SaveMeta[] = [];
  for (const slot of SLOTS) {
    try {
      const t = ls.getItem(`${PREFIX + slot}.meta`);
      if (t && ls.getItem(PREFIX + slot)) out.push({ ...(JSON.parse(t) as SaveMeta), slot });
    } catch {
      /* 손상된 칸은 비어 있는 것으로 본다 */
    }
  }
  return out;
}
export function wipe(slot: Slot) {
  const ls = store();
  ls?.removeItem(PREFIX + slot);
  ls?.removeItem(`${PREFIX + slot}.meta`);
}

/** 창 배치·음량 같은 환경설정 */
export function readPref<T>(key: string, def: T): T {
  try {
    const t = store()?.getItem(`${PREFIX}pref.${key}`);
    return t ? ({ ...def, ...(JSON.parse(t) as object) } as T) : def;
  } catch {
    return def;
  }
}
export function writePref(key: string, v: unknown) {
  try {
    store()?.setItem(`${PREFIX}pref.${key}`, JSON.stringify(v));
  } catch {
    /* 설정 저장 실패는 게임 진행에 영향이 없다 */
  }
}
