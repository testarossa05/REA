import { render } from 'preact';
import { App } from './ui/app';
import { game } from './game/game';
import './ui/style.css';

declare global {
  interface Window {
    __steelSmoke?: () => Record<string, unknown>;
    __game?: typeof game;
  }
}

render(<App />, document.getElementById('app')!);

/** 빌드 검증용: 프레임·시뮬레이션·그래픽이 살아 있는지 알려준다 */
window.__steelSmoke = () => {
  if (!game.scene) return { ok: false, frames: 0 };
  const st = game.stats;
  const s = game.sim?.s;
  return {
    ok: st.frames > 20 && st.calls > 5 && st.tris > 1000 && !!s && s.t > 0,
    ...st,
    screen: game.screen,
    scenario: s?.scenario,
    day: s ? Math.round(s.t * 10) / 10 : null,
    facilities: s?.facs.length ?? 0,
    crude: Math.round(s?.flows.crude ?? 0),
    error: game.error,
  };
};
window.__game = game;

// ?play=<시나리오>로 열면 첫 화면을 건너뛴다(빌드 검증과 화면 캡처용)
const q = new URLSearchParams(location.search);
const play = q.get('play');
if (play) setTimeout(() => game.newGame(play), 60);
