// 빌드 검증용 자동 점검.
// 첫 화면 → 실제 마우스 클릭으로 견학 시나리오 시작 → 조업 → 설비 단면도 → 저장·불러오기를 차례로 확인하고
// 결과(smoke.json)와 화면(png)을 남긴 뒤 종료한다. 사용법: SteelTycoon.exe --smoke-test=<폴더>
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function smoke(win, dir) {
  const wc = win.webContents;
  const errors = [];
  const steps = [];
  let done = false;
  wc.on('console-message', (e) => {
    if (e.level === 'error') errors.push(e.message.slice(0, 400));
  });
  const js = (code) => wc.executeJavaScript(code);
  const until = async (code, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(200)) if (await js(code).catch(() => false)) return true;
    return false;
  };
  const click = async (sel) => {
    const at = await js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]})()`);
    if (!at) throw new Error(`${sel} 없음`);
    const [x, y] = at;
    wc.sendInputEvent({ type: 'mouseMove', x, y });
    wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
    await wait(300);
  };
  const shot = async (name) => fs.writeFileSync(path.join(dir, `${name}.png`), (await wc.capturePage()).toPNG());
  const step = async (name, run) => {
    const t = Date.now();
    try {
      const info = await run();
      steps.push({ name, ok: true, ms: Date.now() - t, info });
    } catch (e) {
      steps.push({ name, ok: false, ms: Date.now() - t, info: String(e && e.message ? e.message : e) });
    }
  };
  const need = (v, why) => {
    if (!v) throw new Error(why);
  };
  const finish = () => {
    if (done) return;
    done = true;
    const ok = steps.length === 5 && steps.every((s) => s.ok) && !errors.length;
    const { electron, chrome, node } = process.versions;
    const out = { ok, version: app.getVersion(), platform: process.platform, release: require('node:os').release(), electron, chrome, node, webgl: app.getGPUFeatureStatus().webgl, steps, errors };
    fs.writeFileSync(path.join(dir, 'smoke.json'), JSON.stringify(out, null, 2));
    app.exit(ok ? 0 : 1);
  };
  wc.on('render-process-gone', (_e, d) => {
    errors.push(`render-process-gone ${d.reason}`);
    finish();
  });
  wc.on('did-fail-load', (_e, code, text) => {
    errors.push(`did-fail-load ${code} ${text}`);
    finish();
  });
  setTimeout(() => {
    errors.push('시간 초과');
    finish();
  }, 150_000);

  await step('첫 화면', async () => {
    need(await until('!!window.__steelSmoke && window.__steelSmoke().ok', 60_000), '화면이 그려지지 않음');
    await shot('1-title');
    return js('window.__steelSmoke()');
  });
  await step('견학 시나리오 시작', async () => {
    await click('[data-id=scn-tour]');
    await click('[data-id=start]');
    need(await until("window.__game.screen==='play' && window.__game.sim.s.scenario==='tour'", 10_000), '시작되지 않음');
    await js('window.__game.sim.s.flags.incidents=0');
    return js('window.__steelSmoke()');
  });
  await step('조업', async () => {
    await click('[data-id=tb-s8]');
    need(await until('window.__game.sim.s.totals.crude>20000', 60_000), '조강이 생산되지 않음');
    await wait(1200);
    await shot('2-play');
    return js('(()=>{const g=window.__game,s=g.sim.s;return {day:Math.round(s.t),crude:Math.round(s.totals.crude),cash:Math.round(s.cash),fps:g.stats.fps,quality:g.stats.quality}})()');
  });
  await step('설비 단면도', async () => {
    await js("window.__game.openFac(window.__game.sim.list('bf1')[0].id,'cut')");
    need(await until("!!document.querySelector('[data-win=fac] canvas')", 5_000), '단면도 창이 열리지 않음');
    await wait(1200);
    await shot('3-furnace');
    return js("document.querySelector('[data-win=fac] h2').textContent");
  });
  await step('저장과 불러오기', async () => {
    const before = await js("(()=>{const g=window.__game;g.paused=true;g.save('1');return {t:g.sim.s.t,n:g.sim.s.facs.length,cash:g.sim.s.cash}})()");
    await js("window.__game.load('1')");
    const after = await js('(()=>{const g=window.__game;g.paused=true;return {t:g.sim.s.t,n:g.sim.s.facs.length,cash:g.sim.s.cash,error:g.error}})()');
    need(before.n > 10 && before.n === after.n && Math.abs(before.t - after.t) < 0.5, `저장 전후가 다름 ${JSON.stringify({ before, after })}`);
    await wait(800);
    await shot('4-loaded');
    return { before, after };
  });
  finish();
};
