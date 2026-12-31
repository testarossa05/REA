// 게임 진행: 시간, 입력, 창, 도구, 알림. 화면(UI)과 시뮬레이션을 잇는다.
import { audio } from '../audio/audio';
import { INCIDENT, answerIncident, pickIncident } from '../content/incidents';
import type { IncidentDef, IncidentOption } from '../content/incidents';
import { itemOfFac } from '../content/portfolio';
import { stepsOf } from '../content/tutorial';
import { GameScene } from '../render/scene';
import type { Tod } from '../render/scene';
import { HAUL } from '../sim/econ';
import { DEF, footprint } from '../sim/facilities';
import { FRAMED, loadFrom, pack, readPref, saveTo, unpack, writePref } from '../sim/save';
import type { Slot } from '../sim/save';
import { SCENARIOS, checkGoals, scenarioOf } from '../sim/scenarios';
import { DT, HM_DROP, ROAD_COST, Sim } from '../sim/sim';
import type { Fx } from '../sim/sim';
import type { FacType, Facility, NewsItem } from '../sim/types';
import { SEA_X, World, buildable, idx, roadLine } from '../sim/world';
import type { Cell } from '../sim/world';
import { num, won } from '../ui/format';
import { products, toCsv, toTsv } from './products';

export type Rot = 0 | 1 | 2 | 3;
export type Tool = { kind: 'none' } | { kind: 'build'; type: FacType; rot: Rot } | { kind: 'road' } | { kind: 'doze' };
export type Speed = 1 | 3 | 8;
export type Gfx = 'auto' | 'high' | 'normal' | 'low';

export interface Prefs {
  ui: number;
  sfx: number;
  amb: number;
  gfx: Gfx;
  tod: Tod;
  labels: boolean;
  autosave: boolean;
  autoRoad: boolean;
  pos: Record<string, [number, number]>;
}
const PREFS: Prefs = { ui: 1, sfx: 0.6, amb: 0.35, gfx: 'auto', tod: 'day', labels: false, autosave: true, autoRoad: true, pos: {} };

export interface Win {
  id: string;
  x: number;
  y: number;
  tab: string;
  arg: string;
  n: number;
}
export interface Toast {
  id: number;
  kind: NewsItem['kind'];
  text: string;
  fac?: number;
  until: number;
}
export type Modal =
  | { kind: 'incident' }
  | { kind: 'result'; def: IncidentDef; option: IncidentOption }
  | { kind: 'confirm'; title: string; text: string; yes: string; danger?: boolean; run: () => void }
  | { kind: 'end'; won: boolean }
  | { kind: 'help' };

/** 배치 중 커서 옆에 띄우는 설명 */
export interface Hint {
  x: number;
  y: number;
  title: string;
  cost: string;
  ok: boolean;
  why: string;
  lines: string[];
}

interface Float {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  born: number;
}

export const DAY_SEC = 1.5; // 1배속에서 하루가 지나는 시간(초)

/** 창 크기(rem)와 기본 위치 */
export const WINDEF: Record<string, { w: number; at: 'l' | 'r' | 'c'; tab?: string }> = {
  build: { w: 51, at: 'l', tab: 'raw' },
  fac: { w: 42, at: 'r', tab: 'main' },
  flow: { w: 77, at: 'c' },
  orders: { w: 54, at: 'c', tab: 'offer' },
  market: { w: 56, at: 'c', tab: 'steel' },
  buy: { w: 55, at: 'c' },
  finance: { w: 54, at: 'c', tab: 'pl' },
  energy: { w: 52, at: 'c', tab: 'gas' },
  research: { w: 58, at: 'c' },
  staff: { w: 36, at: 'c' },
  plan: { w: 50, at: 'c', tab: 'plan' },
  wiki: { w: 66, at: 'c' },
  portfolio: { w: 67, at: 'c', tab: 'map' },
  goals: { w: 36, at: 'r' },
  news: { w: 36, at: 'r' },
  advice: { w: 38, at: 'r' },
  settings: { w: 36, at: 'c', tab: 'save' },
  map: { w: 26, at: 'r' },
};

/** 클립보드에 복사한다. 새 API가 막힌 틀에서는 옛 방식으로 한 번 더 시도한다 */
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const a = document.createElement('textarea');
    a.value = text;
    a.style.cssText = 'position:fixed;opacity:0';
    document.body.append(a);
    a.select();
    const ok = document.execCommand('copy');
    a.remove();
    return ok;
  }
}

class Game {
  sim: Sim | null = null;
  scene!: GameScene;
  private ctx!: CanvasRenderingContext2D;
  screen: 'title' | 'play' = 'title';
  speed: Speed = 1;
  paused = false;
  tool: Tool = { kind: 'none' };
  wins: Win[] = [];
  toasts: Toast[] = [];
  modal: Modal | null = null;
  hint: Hint | null = null;
  prefs: Prefs = readPref('main', PREFS);
  error = '';
  /** 이번 판에서 열어 본 창·행동(튜토리얼 판정) */
  seen = new Set<string>();
  fps = 60;
  private quality: Exclude<Gfx, 'auto'> = 'high';
  private slow = 0;
  private subs = new Set<() => void>();
  private floats: Float[] = [];
  private acc = 0;
  private last = 0;
  private clock = 0;
  private beatAt = 0;
  private seq = 1;
  private keys = new Set<string>();
  private w = 1;
  private h = 1;
  private cur: { px: number; py: number; tile: Cell } | null = null;
  private ghostKey = '';
  private ghostRoad: Cell[] = [];
  private dragFrom: Cell | null = null;
  private frames = 0;

  // ─────────────── 구독 ───────────────
  sub(f: () => void) {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  emit() {
    for (const f of this.subs) f();
  }

  // ─────────────── 시작 ───────────────
  mount(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
    this.scene = new GameScene(canvas);
    this.ctx = overlay.getContext('2d')!;
    const fit = () => {
      this.w = canvas.clientWidth;
      this.h = canvas.clientHeight;
      this.scene.resize(this.w, this.h);
      const r = Math.min(2, devicePixelRatio || 1);
      overlay.width = Math.round(this.w * r);
      overlay.height = Math.round(this.h * r);
      this.ctx.setTransform(r, 0, 0, r, 0, 0);
      this.clampWins();
    };
    fit();
    new ResizeObserver(fit).observe(canvas);
    this.applyPrefs();
    this.bind(canvas);
    this.toTitle();
    // 창을 바로 닫거나 새로 고쳐도 진행이 남게 한다
    addEventListener('pagehide', () => this.autosave());
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  /** 게임을 떠날 때 자동 저장 칸에 남긴다. 파산한 게임은 남기지 않는다 */
  private autosave() {
    if (this.sim && this.screen === 'play' && this.prefs.autosave && this.sim.s.won !== -1) saveTo('auto', this.sim);
  }

  /** 첫 화면: 돌아가는 제철소를 배경으로 보여 준다 */
  toTitle() {
    this.autosave();
    this.screen = 'title';
    this.wins = [];
    this.toasts = [];
    this.modal = null;
    this.setTool({ kind: 'none' });
    const demo = SCENARIOS.find((s) => s.id === 'tour')!.make();
    demo.s.flags.incidents = 0;
    for (let i = 0; i < 120; i++) demo.step();
    demo.fx.length = 0;
    this.sim = demo;
    this.scene.attach(demo);
    this.scene.focus(36, 28, 13, true);
    this.emit();
  }
  newGame(id: string) {
    const sim = scenarioOf(id).make();
    this.play(sim);
    const start: Record<string, [number, number, number]> = { tour: [32, 30, 15], green: [32, 30, 15], integrated: [38, 32, 17], mini: [20, 28, 14], sandbox: [32, 32, 18] };
    this.scene.focus(...(start[id] ?? [32, 32, 16]), true);
    if (id === 'integrated' || id === 'sandbox') this.open('build');
    else this.open('goals');
    this.tutMin = false;
    this.tutStep?.enter?.(this);
    sim.news('info', `${scenarioOf(id).name}을 시작합니다`);
  }
  play(sim: Sim) {
    sim.pickIncident = pickIncident;
    sim.checkGoals = checkGoals;
    this.sim = sim;
    this.scene.attach(sim);
    this.scene.selected = null;
    this.screen = 'play';
    this.paused = false;
    this.speed = 1;
    this.acc = 0;
    this.modal = sim.s.incident ? { kind: 'incident' } : null;
    this.wins = [];
    this.toasts = [];
    this.floats = [];
    this.seen.clear();
    this.setTool({ kind: 'none' });
    this.applyPrefs();
    this.emit();
  }
  load(slot: Slot) {
    try {
      this.play(loadFrom(slot));
      this.scene.focus(32, 31, 16, true);
      this.say('good', '저장된 게임을 불러왔습니다');
    } catch (e) {
      this.error = (e as Error).message;
      this.emit();
    }
  }
  loadText(text: string) {
    try {
      this.play(unpack(text));
      this.scene.focus(32, 31, 16, true);
      this.say('good', '파일에서 게임을 불러왔습니다');
    } catch (e) {
      this.error = (e as Error).message;
      this.emit();
    }
  }
  save(slot: Slot) {
    if (!this.sim) return;
    const why = saveTo(slot, this.sim);
    this.say(why ? 'bad' : 'good', why || (slot === 'auto' ? '자동 저장했습니다' : `${slot}번 칸에 저장했습니다`));
  }
  async exportFile() {
    if (!this.sim) return;
    const text = pack(this.sim);
    await this.give(`steel-tycoon-${this.sim.s.scenario}-${Math.floor(this.sim.s.t)}일.json`, text, 'application/json', text, '저장 내용을 복사했습니다. 메모장에 붙여 .json 파일로 저장하세요');
  }
  /** 제품명을 채울 엑셀용 표 */
  async exportProducts() {
    await this.give('스틸타이쿤-제품명.csv', toCsv(products.book), 'text/csv', toTsv(products.book), '표를 복사했습니다. 엑셀에 붙여 채운 뒤 CSV로 저장하세요');
  }
  /** 글을 파일로 준다. 웹 페이지 틀 안에서는 내려받기가 막혀 있어 clip을 클립보드에 복사한다 */
  private async give(name: string, text: string, type: string, clip: string, copied: string) {
    const d = window.steelDesktop;
    if (d) {
      try {
        if (await d.saveFile(name, text)) this.say('good', '파일로 저장했습니다');
      } catch {
        this.say('bad', '파일로 저장하지 못했습니다. 같은 파일을 엑셀에서 열어 두었다면 닫고 다시 해 보세요');
      }
      return;
    }
    if (FRAMED) {
      if (await copy(clip)) this.say('good', copied);
      else this.say('bad', '이 환경에서는 복사할 수 없습니다');
      return;
    }
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type }));
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch {
      this.say('bad', '이 환경에서는 파일로 내보낼 수 없습니다');
    }
  }

  quit() {
    this.autosave();
    void window.steelDesktop?.quit();
  }

  // ─────────────── 환경설정 ───────────────
  setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
    this.prefs = { ...this.prefs, [k]: v };
    writePref('main', this.prefs);
    this.applyPrefs();
    this.emit();
  }
  private applyPrefs() {
    const p = this.prefs;
    document.documentElement.style.setProperty('--ui', String(p.ui));
    audio.volume(p.sfx, p.amb);
    if (p.gfx !== 'auto') this.quality = p.gfx;
    const dpr = devicePixelRatio || 1;
    const q = this.quality;
    this.scene.opts = {
      tod: p.tod,
      shadow: q === 'high' ? 2 : q === 'normal' ? 1 : 0,
      particles: q === 'high' ? 1 : q === 'normal' ? 0.7 : 0.35,
      pixelRatio: q === 'high' ? Math.min(2, dpr) : q === 'normal' ? Math.min(1.5, dpr) : Math.min(1, dpr),
    };
    this.scene.applyOpts();
  }
  get qualityName() {
    return { high: '높음', normal: '보통', low: '낮음' }[this.quality];
  }

  // ─────────────── 창 ───────────────
  open(id: string, o: { tab?: string; arg?: string } = {}) {
    const d = WINDEF[id];
    if (!d) return;
    this.seen.add(id);
    if (o.tab) this.seen.add(`${id}:${o.tab}`);
    const has = this.wins.find((w) => w.id === id);
    if (has) {
      if (o.tab) has.tab = o.tab;
      if (o.arg !== undefined) has.arg = o.arg;
      this.front(id);
      return;
    }
    const rem = 13 * this.prefs.ui;
    const ww = Math.min(d.w * rem, this.w - 16);
    const saved = this.prefs.pos[id];
    const n = this.wins.length % 5;
    // 안내 상자가 왼쪽 아래에 있는 동안은 창을 오른쪽에 붙여 지도와 안내를 가리지 않게 한다
    const beside = this.w - ww - 14 >= 29.7 * rem;
    const at = this.tutStep && (beside || ww < this.w * 0.62) ? 'r' : d.at;
    let x = at === 'l' ? 14 : at === 'r' ? this.w - ww - 14 : (this.w - ww) / 2 + n * 14;
    let y = 84 + (at === 'c' ? n * 16 : 0);
    if (saved) [x, y] = saved;
    this.wins = [...this.wins, { id, x, y, tab: o.tab ?? d.tab ?? '', arg: o.arg ?? '', n: this.seq++ }];
    this.clampWins();
    audio.play('open');
    this.emit();
  }
  openFac(id: number, tab?: string) {
    this.scene.selected = id;
    this.open('fac', { arg: String(id), tab });
  }
  openWiki(id: string) {
    this.open('wiki', { arg: id });
  }
  openItem(id: string) {
    this.open('portfolio', { tab: 'map', arg: id });
  }
  close(id: string) {
    this.wins = this.wins.filter((w) => w.id !== id);
    if (id === 'fac') this.scene.selected = null;
    if (id === 'build' && this.tool.kind === 'build') this.setTool({ kind: 'none' });
    audio.play('close');
    this.emit();
  }
  toggle(id: string) {
    const top = this.wins[this.wins.length - 1];
    if (top?.id === id) this.close(id);
    else this.open(id);
  }
  front(id: string) {
    const w = this.wins.find((k) => k.id === id);
    if (!w) return;
    this.wins = [...this.wins.filter((k) => k !== w), w];
    this.emit();
  }
  setTab(id: string, tab: string) {
    const w = this.wins.find((k) => k.id === id);
    if (!w) return;
    w.tab = tab;
    this.seen.add(`${id}:${tab}`);
    audio.play('click');
    this.emit();
  }
  moveWin(id: string, x: number, y: number, done: boolean) {
    const w = this.wins.find((k) => k.id === id);
    if (!w) return;
    w.x = Math.max(-200, Math.min(this.w - 70, x));
    w.y = Math.max(0, Math.min(this.h - 44, y));
    if (done) {
      this.prefs.pos = { ...this.prefs.pos, [id]: [w.x, w.y] };
      writePref('main', this.prefs);
    }
  }
  private clampWins() {
    const rem = 13 * this.prefs.ui;
    for (const w of this.wins) {
      const ww = Math.min((WINDEF[w.id]?.w ?? 30) * rem, this.w - 16);
      w.x = Math.max(4, Math.min(this.w - ww - 4, w.x));
      w.y = Math.max(4, Math.min(this.h - 120, w.y));
    }
  }

  // ─────────────── 알림 ───────────────
  say(kind: Toast['kind'], text: string, fac?: number) {
    this.toasts = [...this.toasts.slice(-3), { id: this.seq++, kind, text, fac, until: this.clock + (kind === 'bad' ? 9 : 6) }];
    if (kind === 'bad') audio.play('error');
    this.emit();
  }
  dropToast(id: number) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
    this.emit();
  }
  confirm(title: string, text: string, yes: string, run: () => void, danger = false) {
    this.modal = { kind: 'confirm', title, text, yes, run, danger };
    audio.play('open');
    this.emit();
  }
  closeModal() {
    this.modal = null;
    this.emit();
  }
  answer(i: number) {
    if (!this.sim) return;
    const r = answerIncident(this.sim, i);
    if (!r) return this.closeModal();
    audio.play(r.option.grade === 2 ? 'good' : r.option.grade === 1 ? 'click' : 'error');
    this.modal = { kind: 'result', def: r.def, option: r.option };
    this.emit();
  }

  // ─────────────── 시간 ───────────────
  setSpeed(v: Speed | 0) {
    if (v === 0) this.paused = !this.paused;
    else {
      this.speed = v;
      this.paused = false;
      this.seen.add('speed');
    }
    audio.play('click');
    this.emit();
  }
  get running() {
    return !!this.sim && this.sim.s.won !== -1 && !this.modal && !this.paused;
  }

  private loop = (now: number) => {
    requestAnimationFrame(this.loop);
    const raw = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(0.1, Math.max(0, raw));
    this.clock += dt;
    this.frames++;
    this.fps += (1 / Math.max(0.004, raw) - this.fps) * 0.05;
    this.autoQuality(raw);
    const sim = this.sim;
    let dtDay = 0;
    if (sim && this.running) {
      const sp = this.screen === 'title' ? 1 : this.speed;
      this.acc += (dt * sp) / DAY_SEC;
      let n = 0;
      const won = sim.s.won;
      while (this.acc >= DT && n < 30) {
        sim.step(DT);
        this.acc -= DT;
        dtDay += DT;
        n++;
        if (sim.s.incident || sim.s.won !== won) break;
      }
      if (n >= 30) this.acc = 0;
      this.consume(sim);
    }
    if (this.screen === 'title') {
      this.scene.panBy(-dt * 9, dt * 1.2);
      if (this.scene.target.x > 46) this.scene.focus(18, 36, 13, true);
    } else this.keyPan(dt);
    this.scene.frame(dt, dtDay, this.running ? (this.screen === 'title' ? 1 : this.speed) : 0);
    this.drawOverlay();
    if (this.toasts.length && this.toasts.some((t) => t.until < this.clock)) {
      this.toasts = this.toasts.filter((t) => t.until >= this.clock);
      this.beatAt = 0;
    }
    if (this.clock >= this.beatAt) {
      this.beatAt = this.clock + 0.2;
      this.beat();
    }
  };
  private autoQuality(raw: number) {
    if (this.prefs.gfx !== 'auto' || this.screen !== 'play' || document.hidden || raw > 0.6) return;
    // 3초 넘게 26fps 아래면 한 단계 낮춘다
    this.slow = raw > 1 / 26 ? this.slow + raw : Math.max(0, this.slow - raw * 0.7);
    if (this.slow > 3 && this.quality !== 'low') {
      this.slow = 0;
      this.quality = this.quality === 'high' ? 'normal' : 'low';
      this.applyPrefs();
    }
  }
  private beat() {
    if (this.sim && this.screen === 'play') {
      this.tutorial();
      audio.mood(this.sim, this.running, this.scene.zoom);
    }
    this.emit();
  }

  /** 시뮬레이션이 남긴 사건을 화면·소리로 바꾼다 */
  private consume(sim: Sim) {
    const list = sim.fx.splice(0);
    if (this.screen === 'title') return;
    for (const e of list) this.react(sim, e);
    if (sim.s.won === -1 && this.modal?.kind !== 'end') {
      this.modal = { kind: 'end', won: false };
      audio.play('error');
      this.emit();
      return;
    }
    if (sim.s.incident && !this.modal) {
      this.modal = { kind: 'incident' };
      const f = sim.s.incident.fac;
      if (f !== null) {
        this.scene.selected = f;
        this.scene.focusFac(f, Math.min(this.scene.zoom, 9));
      }
      audio.play('alarm');
      this.emit();
    }
  }
  private react(sim: Sim, e: Fx) {
    const f = e.fac !== undefined ? sim.fac(e.fac) : undefined;
    const at = (text: string, color: string) => {
      if (!f) return;
      const [w, d] = footprint(f.type, f.rot);
      this.floats.push({ x: f.x + w / 2, y: DEF[f.type].height * 0.7 + 0.6, z: f.y + d / 2, text, color, born: this.clock });
    };
    switch (e.kind) {
      case 'place':
        if (e.amount) at(won(e.amount), '#ffb9a8');
        break;
      case 'built':
        audio.play('built');
        if (f) this.say('good', `${sim.nameOf(f)} 준공`, f.id);
        break;
      case 'upgrade':
        audio.play('built');
        break;
      case 'broken':
        audio.play('broken');
        if (f) this.say('bad', `${sim.nameOf(f)} 고장`, f.id);
        break;
      case 'fixed':
        audio.play('fixed');
        break;
      case 'order':
        audio.play('order');
        break;
      case 'late':
        audio.play('error');
        break;
      case 'tech':
        audio.play('good');
        this.say('tech', `연구 완료: ${e.text}`);
        break;
      case 'money': {
        audio.play('money');
        const wh = sim.live('warehouse')[0];
        if (wh && e.amount) {
          const [w, d] = footprint(wh.type, wh.rot);
          this.floats.push({ x: wh.x + w / 2, y: 2, z: wh.y + d / 2, text: `+${won(e.amount)}`, color: '#c9ffb4', born: this.clock });
        }
        break;
      }
      case 'goal':
        audio.play('fanfare');
        if (e.text === 'ALL') this.modal = { kind: 'end', won: true };
        else this.say('good', `목표 달성: ${e.text}`);
        break;
      case 'month':
        if (this.prefs.autosave) saveTo('auto', sim);
        break;
    }
  }

  // ─────────────── 튜토리얼 ───────────────
  get tutStep() {
    const s = this.sim?.s;
    if (!s || s.tut < 0) return null;
    return stepsOf(s.scenario)[s.tut] ?? null;
  }
  tutNext(skip = false) {
    const s = this.sim?.s;
    if (!s) return;
    const n = stepsOf(s.scenario).length;
    s.tut = skip || s.tut + 1 >= n ? -1 : s.tut + 1;
    this.tutMin = false;
    if (s.tut >= 0) {
      this.tutStep?.enter?.(this);
      audio.play('order');
    }
    this.emit();
  }
  /** 안내 상자 접기 */
  tutMin = false;
  private tutorial() {
    const st = this.tutStep;
    // 견학·건설 안내 중에는 돌발상황이 끼어들지 않게 미룬다
    if (st?.calm && this.sim) this.sim.s.incCool = Math.max(this.sim.s.incCool, 15);
    if (st?.done && !this.modal && st.done(this)) this.tutNext();
  }

  // ─────────────── 도구 ───────────────
  setTool(t: Tool) {
    this.tool = t;
    this.hint = null;
    this.ghostKey = '';
    this.ghostRoad = [];
    this.dragFrom = null;
    this.scene.clearGhost();
    this.scene.showGrid(t.kind !== 'none');
    if (t.kind !== 'none') this.scene.hovered = null;
    this.moved();
    this.emit();
  }
  startBuild(type: FacType) {
    const same = this.tool.kind === 'build' && this.tool.type === type;
    this.setTool(same ? { kind: 'none' } : { kind: 'build', type, rot: this.tool.kind === 'build' && type !== 'port' ? this.tool.rot : 0 });
    audio.play('click');
  }
  rotateTool() {
    if (this.tool.kind !== 'build' || this.tool.type === 'port') return;
    this.tool = { ...this.tool, rot: ((this.tool.rot + 1) % 4) as Rot };
    this.ghostKey = '';
    audio.play('click');
    this.moved();
  }

  private anchor(type: FacType, rot: number): Cell | null {
    if (!this.cur) return null;
    const g = this.scene.groundAt(this.cur.px, this.cur.py);
    const [w, d] = footprint(type, rot);
    const y = Math.round(g.z - d / 2);
    return type === 'port' ? { x: SEA_X - w, y } : { x: Math.round(g.x - w / 2), y };
  }

  /** 커서 위치에 맞춰 배치 미리보기를 다시 계산한다 */
  private moved() {
    const sim = this.sim;
    const c = this.cur;
    if (!sim || !c || this.screen !== 'play') return;
    const t = this.tool;
    if (t.kind === 'build') {
      const a = this.anchor(t.type, t.rot)!;
      const key = `${t.type}|${a.x},${a.y},${t.rot}|${sim.w.version}`;
      if (key !== this.ghostKey) {
        this.ghostKey = key;
        this.hint = this.placeHint(sim, t.type, a, t.rot);
      }
      if (this.hint) {
        this.hint.x = c.px;
        this.hint.y = c.py;
      }
    } else if (t.kind === 'road') {
      const list = this.dragFrom ? roadLine(this.dragFrom.x, this.dragFrom.y, c.tile.x, c.tile.y) : [c.tile];
      const ok = list.filter((k) => sim.w.roadOk(k.x, k.y));
      this.scene.paint(list.map((k) => ({ ...k, c: sim.w.road[idx(k.x, k.y)] ? '#cfd6dc' : sim.w.roadOk(k.x, k.y) ? '#58d07a' : '#ff3b2a' })));
      this.hint = {
        x: c.px,
        y: c.py,
        title: '도로·구내철도',
        cost: won(ok.length * ROAD_COST, 1),
        ok: ok.length > 0,
        why: ok.length ? '' : buildable(c.tile.x, c.tile.y) ? '' : '도로를 놓을 수 없는 자리입니다',
        lines: this.dragFrom ? [`${ok.length}칸`] : ['누른 채로 끌면 ㄱ자로 이어집니다'],
      };
    } else if (t.kind === 'doze') {
      const p = this.scene.pick(c.px, c.py);
      const f = p.fac !== null ? sim.fac(p.fac) : undefined;
      const list = this.dragFrom ? roadLine(this.dragFrom.x, this.dragFrom.y, c.tile.x, c.tile.y) : [c.tile];
      const roads = list.filter((k) => sim.w.road[idx(k.x, k.y)] && !(k.y === 34 && k.x < 4));
      this.scene.hovered = f && !this.dragFrom ? f.id : null;
      this.scene.paint(this.dragFrom || !f ? list.map((k) => ({ ...k, c: sim.w.road[idx(k.x, k.y)] ? '#ff7a3a' : '#c9b6a4' })) : []);
      this.hint = {
        x: c.px,
        y: c.py,
        title: f && !this.dragFrom ? `${sim.nameOf(f)} 철거` : '도로 철거',
        cost: f && !this.dragFrom ? `회수 ${won(sim.refundOf(f), 1)}` : `회수 ${won(roads.length * ROAD_COST * 0.5, 1)}`,
        ok: !!f || roads.length > 0,
        why: '',
        lines: f && !this.dragFrom ? ['착공 직후가 아니면 고철값만 돌려받습니다'] : [`${roads.length}칸`],
      };
    } else {
      this.scene.hovered = this.scene.pick(c.px, c.py).fac;
    }
  }

  private placeHint(sim: Sim, type: FacType, a: Cell, rot: Rot): Hint {
    const d = DEF[type];
    const r = sim.w.canPlace(type, a.x, a.y, rot);
    const lines: string[] = [];
    let ok = r.ok;
    let why = r.why;
    this.ghostRoad = [];
    let cost = d.cost;
    if (r.ok && d.cat !== 'scenery') {
      const fake = { id: -1, type, x: a.x, y: a.y, rot, state: 'run', upgrades: [] as string[] } as unknown as Facility;
      let plan: Cell[] | null = [];
      if (!sim.w.access(fake).length) {
        // 새 설비가 차지할 자리는 길로 쓰지 못한다
        const probe = new World({ ...sim.s, facs: [...sim.s.facs.map((f) => ({ ...f })), fake] });
        plan = probe.autoRoad(fake);
        if (plan === null) lines.push('도로를 이을 길이 없습니다');
        else if (this.prefs.autoRoad) {
          this.ghostRoad = plan;
          cost += plan.length * ROAD_COST;
          lines.push(`도로 ${plan.length}칸 자동 연결 (+${won(plan.length * ROAD_COST, 1)})`);
        } else lines.push(`도로까지 ${plan.length}칸 떨어져 있습니다`);
      } else lines.push('도로에 맞닿아 있습니다');
      lines.push(...this.effects(sim, fake, plan ?? []));
    } else if (d.green) lines.push(`녹지 점수 +${d.green}`);
    const money = sim.why(type) || (!sim.canAfford(cost) ? '자금 부족' : '');
    if (ok && money) {
      ok = false;
      why = money;
    }
    this.scene.setGhost(type, a.x, a.y, rot, ok, r.bad, this.ghostRoad);
    return { x: 0, y: 0, title: d.name, cost: won(cost, cost < 10 ? 1 : 0), ok, why, lines };
  }

  /** 이 자리에 지었을 때 거리로 인해 생기는 효과를 미리 계산한다 */
  private effects(sim: Sim, f: Facility, plan: Cell[]): string[] {
    const s = sim.s;
    const w = new World({ ...s, road: [...s.road, ...plan.map((c) => idx(c.x, c.y))], facs: [...s.facs.map((k) => ({ ...k })), f] });
    const near = (types: FacType[]) => {
      let best = -1;
      for (const k of s.facs) {
        if (!types.includes(k.type)) continue;
        const n = w.dist(k, f);
        if (n >= 0 && (best < 0 || n < best)) best = n;
      }
      return best;
    };
    const out: string[] = [];
    const t = f.type;
    const hot = (n: number) => out.push(`${t === 'bof' || t === 'eaf' ? '고로' : '전로'}까지 ${n}칸: 용선이 ${num(n * HM_DROP)}℃ 식습니다`);
    if (t === 'bof') {
      const n = near(['bf1', 'bf2']);
      if (n >= 0) hot(n);
    }
    if (t === 'bf1' || t === 'bf2') {
      const n = near(['bof']);
      if (n >= 0) hot(n);
      const y = near(['sinter', 'coke']);
      if (y >= 0) out.push(`소결·코크스까지 ${y}칸 (운반비 ${num(y * HAUL * 10000)}원/t)`);
    }
    if (t === 'hsm' || t === 'plate' || t === 'barmill') {
      const n = near([t === 'barmill' ? 'ccm_b' : 'ccm_s']);
      if (n >= 0) out.push(`연주기까지 ${n}칸: 직송하면 약 ${num(Math.max(250, 720 - 14 * n))}℃로 장입`);
    }
    if (t === 'ccm_s' || t === 'ccm_b') {
      const n = near(['bof', 'eaf']);
      if (n >= 0) out.push(`제강공장까지 ${n}칸 (운반비 ${num(n * HAUL * 10000)}원/t)`);
      const h = near(t === 'ccm_b' ? ['barmill'] : ['hsm', 'plate']);
      if (h >= 0) out.push(`압연까지 ${h}칸: 직송하면 약 ${num(Math.max(250, 720 - 14 * h))}℃로 장입`);
    }
    if (t === 'sinter' || t === 'coke') {
      const n = near(['yard']);
      if (n >= 0) out.push(`원료야드까지 ${n}칸 (운반비 ${num(n * HAUL * 10000)}원/t)`);
    }
    if (t === 'lf' || t === 'rh') {
      const n = near(['bof', 'eaf']);
      if (n >= 0) out.push(`제강공장까지 ${n}칸`);
    }
    const e = DEF[t].env;
    if (e && e.dust + e.gas > 6) {
      const td = w.townDist(f);
      const k = Math.round((0.22 + 0.78 / (1 + (td / 17) ** 2)) * 100);
      out.push(`주거지역까지 ${num(td)}칸: 민원 영향 ${k}%`);
    }
    return out;
  }

  private click(px: number, py: number, shift: boolean) {
    const sim = this.sim;
    if (!sim || this.screen !== 'play') return;
    const t = this.tool;
    if (t.kind === 'build') {
      const a = this.anchor(t.type, t.rot)!;
      const h = this.hint;
      if (h && !h.ok) {
        this.say('warn', h.why);
        audio.play('error');
        return;
      }
      const road = this.ghostRoad;
      const r = sim.place(t.type, a.x, a.y, t.rot);
      if (!r.ok) {
        this.say('warn', r.why);
        audio.play('error');
        return;
      }
      if (road.length) sim.addRoad(road);
      this.seen.add(`built:${t.type}`);
      audio.play('place');
      this.consume(sim);
      const cat = DEF[t.type].cat;
      this.ghostKey = '';
      if (cat !== 'scenery' && !shift) this.setTool({ kind: 'none' });
      else this.moved();
      this.emit();
      return;
    }
    if (t.kind === 'doze') return;
    const p = this.scene.pick(px, py);
    if (p.fac !== null) {
      audio.play('click');
      this.openFac(p.fac);
    } else {
      this.scene.selected = null;
      this.emit();
    }
  }
  private dropRoad(sim: Sim, a: Cell, b: Cell) {
    const list = roadLine(a.x, a.y, b.x, b.y);
    if (this.tool.kind === 'road') {
      const r = sim.addRoad(list);
      if (r.n) {
        audio.play('road');
        this.seen.add('road');
      } else if (r.why) {
        audio.play('error');
        this.say('warn', r.why);
      }
    } else {
      const f = a.x === b.x && a.y === b.y && this.cur ? this.scene.pick(this.cur.px, this.cur.py).fac : null;
      if (f !== null) this.askDemolish(f);
      else {
        let n = 0;
        for (const c of list) if (sim.removeRoad(c.x, c.y)) n++;
        if (n) audio.play('demolish');
      }
    }
    this.moved();
    this.emit();
  }
  askDemolish(id: number) {
    const sim = this.sim;
    const f = sim?.fac(id);
    if (!sim || !f) return;
    const run = () => {
      sim.demolish(id);
      audio.play('demolish');
      this.wins = this.wins.filter((w) => !(w.id === 'fac' && w.arg === String(id)));
      this.scene.selected = null;
      sim.fx.length = 0;
      this.emit();
    };
    if (DEF[f.type].cat === 'scenery') run();
    else
      this.confirm(
        `${sim.nameOf(f)} 철거`,
        `지금 철거하면 ${won(sim.refundOf(f), 1)}을 돌려받습니다. 투자한 금액은 ${won(f.capex)}이며, 진행 중인 생산은 멈춥니다.`,
        '철거',
        run,
        true,
      );
  }

  // ─────────────── 입력 ───────────────
  private bind(el: HTMLCanvasElement) {
    const pts = new Map<number, { x: number; y: number }>();
    let mode: '' | 'pan' | 'maybe' | 'line' | 'pinch' = '';
    let sx = 0;
    let sy = 0;
    let moved = false;
    let pinch = 0;
    let btn = 0;
    const pos = (e: PointerEvent | WheelEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const track = (x: number, y: number) => {
      this.cur = { px: x, py: y, tile: this.scene.pick(x, y).tile };
      this.moved();
    };
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      audio.unlock();
      if (this.screen !== 'play' || this.modal) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      el.setPointerCapture(e.pointerId);
      const p = pos(e);
      pts.set(e.pointerId, p);
      btn = e.button;
      sx = p.x;
      sy = p.y;
      moved = false;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
        mode = 'pinch';
        this.dragFrom = null;
        return;
      }
      track(p.x, p.y);
      if (e.button === 0 && (this.tool.kind === 'road' || this.tool.kind === 'doze')) {
        this.dragFrom = { ...this.cur!.tile };
        mode = 'line';
      } else mode = e.button === 0 ? 'maybe' : 'pan';
    });
    el.addEventListener('pointermove', (e) => {
      const p = pos(e);
      const was = pts.get(e.pointerId);
      if (was) pts.set(e.pointerId, p);
      if (mode === 'pinch' && pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) this.scene.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch / d);
        pinch = d;
        if (was) this.scene.panBy((p.x - was.x) / 2, (p.y - was.y) / 2);
        moved = true;
        return;
      }
      if (was && Math.hypot(p.x - sx, p.y - sy) > 5) moved = true;
      if (was && moved && (mode === 'pan' || mode === 'maybe')) {
        this.scene.panBy(p.x - was.x, p.y - was.y);
        el.style.cursor = 'grabbing';
        this.seen.add('pan');
        if (this.tool.kind === 'build') track(p.x, p.y);
        return;
      }
      track(p.x, p.y);
      el.style.cursor = this.tool.kind !== 'none' ? 'crosshair' : this.scene.hovered !== null ? 'pointer' : 'default';
      this.emitHint();
    });
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      const p = pos(e);
      el.style.cursor = 'default';
      if (mode === 'pinch') {
        if (!pts.size) mode = '';
        return;
      }
      if (mode === 'line' && this.dragFrom && this.sim) {
        const a = this.dragFrom;
        const b = this.cur?.tile ?? a;
        this.dragFrom = null;
        this.dropRoad(this.sim, a, b);
      } else if (!moved && btn === 0 && e.type === 'pointerup') {
        track(p.x, p.y);
        this.click(p.x, p.y, e.shiftKey);
      } else if (!moved && btn === 2) this.cancel();
      mode = '';
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', () => {
      if (pts.size) return;
      this.cur = null;
      this.scene.hovered = null;
      if (this.tool.kind !== 'none') {
        this.scene.clearGhost();
        this.ghostKey = '';
      }
      if (this.hint) {
        this.hint = null;
        this.emit();
      }
    });
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.screen !== 'play') return;
        const p = pos(e);
        const k = e.deltaMode === 1 ? 24 : 1;
        this.scene.zoomAt(p.x, p.y, Math.exp(Math.max(-90, Math.min(90, e.deltaY * k)) * 0.0022));
        this.seen.add('zoom');
      },
      { passive: false },
    );
    window.addEventListener('keydown', (e) => this.key(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }
  private emitHint() {
    if (this.hint) this.emit();
  }
  /** Esc·우클릭: 도구 해제 → 맨 앞 창 닫기 */
  cancel() {
    if (this.modal) {
      if (this.modal.kind === 'confirm' || this.modal.kind === 'help' || this.modal.kind === 'result') this.closeModal();
      return;
    }
    if (this.tool.kind !== 'none') {
      this.setTool({ kind: 'none' });
      audio.play('close');
    } else if (this.wins.length) this.close(this.wins[this.wins.length - 1].id);
  }
  private key(e: KeyboardEvent) {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') && (el as HTMLInputElement).type !== 'range') return;
    if (e.ctrlKey || e.metaKey || e.altKey || this.screen !== 'play') return;
    if (e.code === 'Escape') return this.cancel();
    if (this.modal) return;
    if (el?.tagName === 'INPUT' && e.code.startsWith('Arrow')) return;
    this.keys.add(e.code);
    const act: Record<string, () => void> = {
      Space: () => this.setSpeed(0),
      Digit1: () => this.setSpeed(1),
      Digit2: () => this.setSpeed(3),
      Digit3: () => this.setSpeed(8),
      KeyQ: () => this.scene.rotate(-1),
      KeyE: () => this.scene.rotate(1),
      KeyR: () => this.rotateTool(),
      KeyB: () => this.toggle('build'),
      KeyT: () => this.setTool(this.tool.kind === 'road' ? { kind: 'none' } : { kind: 'road' }),
      KeyX: () => this.setTool(this.tool.kind === 'doze' ? { kind: 'none' } : { kind: 'doze' }),
      KeyF: () => this.toggle('flow'),
      KeyO: () => this.toggle('orders'),
      KeyM: () => this.toggle('map'),
      KeyP: () => this.toggle('portfolio'),
      KeyL: () => this.setPref('labels', !this.prefs.labels),
      KeyG: () => this.toggleFlow(),
    };
    const f = act[e.code];
    if (!f) return;
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat && !e.code.startsWith('Arrow')) return;
    f();
  }
  toggleFlow() {
    this.scene.flowOn = !this.scene.flowOn;
    if (this.scene.flowOn) this.seen.add('flowview');
    audio.play('click');
    this.emit();
  }
  private keyPan(dt: number) {
    const k = this.keys;
    if (!k.size || this.modal) return;
    const v = 700 * dt;
    let x = 0;
    let y = 0;
    if (k.has('ArrowLeft') || k.has('KeyA')) x += v;
    if (k.has('ArrowRight') || k.has('KeyD')) x -= v;
    if (k.has('ArrowUp') || k.has('KeyW')) y += v;
    if (k.has('ArrowDown') || k.has('KeyS')) y -= v;
    if (x || y) {
      this.scene.panBy(x, y);
      this.seen.add('pan');
      if (this.cur) this.moved();
    }
  }

  // ─────────────── 화면 위 글자 ───────────────
  private drawOverlay() {
    const c = this.ctx;
    c.clearRect(0, 0, this.w, this.h);
    const sim = this.sim;
    if (!sim || this.screen !== 'play') return;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const rem = 13 * this.prefs.ui;
    if (this.prefs.labels || this.scene.flowOn) {
      c.font = `700 ${Math.round(rem * 0.92)}px "Plex KR", "Malgun Gothic", sans-serif`;
      for (const f of sim.s.facs) {
        const d = DEF[f.type];
        if (d.cat === 'scenery') continue;
        const [w, dp] = footprint(f.type, f.rot);
        const [x, y] = this.scene.project(f.x + w / 2, d.height * 0.4, f.y + dp / 2);
        if (x < -80 || y < -20 || x > this.w + 80 || y > this.h + 20) continue;
        const own = products.of(itemOfFac(f.type));
        const t = own ? `${sim.nameOf(f)} · ${own.name}` : sim.nameOf(f);
        const tw = c.measureText(t).width;
        c.fillStyle = 'rgba(24,31,38,.82)';
        c.beginPath();
        c.roundRect(x - tw / 2 - 7, y - rem * 0.75, tw + 14, rem * 1.5, 3);
        c.fill();
        c.fillStyle = f.state === 'broken' ? '#ffb3a3' : f.state !== 'run' ? '#ffe09a' : '#fff';
        c.fillText(t, x, y + 1);
      }
    }
    if (this.floats.length) {
      this.floats = this.floats.filter((f) => this.clock - f.born < 2.2);
      c.font = `700 ${Math.round(rem * 1.25)}px "Plex KR", "Malgun Gothic", sans-serif`;
      c.lineWidth = 4;
      c.lineJoin = 'round';
      for (const f of this.floats) {
        const k = (this.clock - f.born) / 2.2;
        const [x, y] = this.scene.project(f.x, f.y + k * 1.4, f.z);
        c.globalAlpha = Math.min(1, (1 - k) * 2.2);
        c.strokeStyle = 'rgba(16,22,28,.85)';
        c.strokeText(f.text, x, y);
        c.fillStyle = f.color;
        c.fillText(f.text, x, y);
      }
      c.globalAlpha = 1;
    }
  }

  get stats() {
    return { frames: this.frames, fps: Math.round(this.fps), quality: this.quality, ...this.scene.stats };
  }
  incidentDef() {
    const i = this.sim?.s.incident;
    return i ? INCIDENT[i.id] : null;
  }
}

export const game = new Game();
export type GameApi = Game;

declare global {
  interface Window {
    steelDesktop?: {
      platform: string;
      saveFile: (name: string, text: string) => Promise<boolean>;
      toggleFullscreen: () => Promise<void>;
      quit: () => Promise<void>;
    };
  }
}
