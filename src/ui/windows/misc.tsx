// 목표, 소식, 현장 의견, 미니맵, 설정 창
import { useEffect, useRef, useState } from 'preact/hooks';
import { LICENSES } from '../../content/licenses';
import { WIKI } from '../../content/wiki';
import { game } from '../../game/game';
import type { Gfx, Win } from '../../game/game';
import { advise } from '../../sim/advice';
import { DEF } from '../../sim/facilities';
import { EXPORT, SLOTS, metas, wipe } from '../../sim/save';
import type { Slot } from '../../sim/save';
import { goalDone, scenarioOf } from '../../sim/scenarios';
import { dateStr } from '../../sim/state';
import { H, W, cells, isSea, isTown } from '../../sim/world';
import { num, won } from '../format';
import { Btn, Check, Meter, Sec, Slider, WikiLink, Window } from '../kit';

export function GoalsWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const s = sim.s;
  const sc = scenarioOf(s.scenario);
  const r = s.rating;
  const read = WIKI.filter((a) => s.know[`wiki_${a.id}`]).length;
  const quiz = WIKI.filter((a) => s.know[`quiz_${a.id}`]).length;
  const left = sc.years ? sc.years * 365 - s.t : 0;
  return (
    <Window w={w} title={sc.name}>
      <p>{sc.brief}</p>
      {sc.goals.length > 0 && (
        <>
          <Sec note={sc.years ? (left > 0 ? `권장 기한 ${sc.years}년, ${num(left / 365, 1)}년 남음` : `권장 기한 ${sc.years}년이 지났습니다`) : ''}>목표</Sec>
          <div class="col">
            {sc.goals.map((g) => {
              const done = s.goalsDone.includes(g.id);
              const v = g.cur(sim);
              const show = Number.isFinite(v) && Math.abs(v) < 99990 && v !== 999;
              return (
                <div key={g.id}>
                  <div class="row sp">
                    <span>
                      {done ? <b class="good">달성 </b> : ''}
                      {g.text}
                    </span>
                    <span class="n">
                      <b>{show ? num(v, g.d ?? 0) : '-'}</b> / {num(g.target, g.d ?? 0)} {g.unit}
                      {g.down ? ' 이하' : ''}
                    </span>
                  </div>
                  <Meter v={done || goalDone(g, sim) ? 1 : g.down ? (show ? g.target / Math.max(g.target, v) : 0) : v / g.target} tone={done ? 'good' : 'c2'} />
                </div>
              );
            })}
          </div>
          <p class="sub" style={{ marginTop: '.4rem' }}>
            {sc.together ? '모든 목표를 같은 시점에 만족해야 합니다. 조건이 깨지면 달성 표시도 풀립니다.' : '한 번 달성한 목표는 유지됩니다.'} 기한은 참고용이며 지나도 계속할 수 있습니다.
          </p>
        </>
      )}
      <Sec note="1000점 만점">
        회사 평점 <b class="n">{num(r.total)}</b>
      </Sec>
      {(
        [
          ['고객', r.cust, '납기와 품질을 지키면 쌓이는 고객 신뢰'],
          ['환경', r.env, '먼지·배가스·소음과 주거지역 영향'],
          ['안전', r.safe, '안전 인력, 설비상태, 직원 사기'],
          ['기술', r.tech, '확보한 기술과 제품 품질'],
          ['재무', r.fin, '최근 3개월 이익률'],
        ] as const
      ).map(([n, v, t]) => (
        <div class="row" key={n} data-tip={t}>
          <span style={{ width: '3rem' }}>{n}</span>
          <div class="grow">
            <Meter v={v} max={200} tone={v < 80 ? 'bad' : v < 120 ? 'warn' : 'good'} />
          </div>
          <span class="n" style={{ width: '4.6rem', textAlign: 'right' }}>
            {num(v)} / 200
          </span>
        </div>
      ))}
      <Sec>학습 기록</Sec>
      <div class="row wrap" style={{ gap: '.2rem 1.4rem' }}>
        <span>
          읽은 백과 <b class="n">{read}</b> / {WIKI.length}
        </span>
        <span>
          맞힌 문제 <b class="n">{quiz}</b> / {WIKI.filter((a) => a.quiz).length}
        </span>
        <span>
          돌발상황 최선의 판단 <b class="n">{s.incRight}</b> / {s.incTotal}
        </span>
      </div>
      <p class="sub">이 시나리오에서 배우는 것: {sc.learn.join(', ')}</p>
      <div class="row" style={{ marginTop: '.6rem' }}>
        <Btn icon="book" onClick={() => game.open('wiki')}>
          철강 백과
        </Btn>
        <Btn onClick={() => game.open('advice')}>현장 의견</Btn>
      </div>
    </Window>
  );
}

const NK: Record<string, string> = { good: 'g', warn: 'y', bad: 'b' };
const NN: Record<string, string> = { info: '알림', good: '성과', warn: '주의', bad: '문제', market: '시장', tech: '연구', order: '수주' };
export function NewsWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const list = sim.s.news.slice(0, 80);
  return (
    <Window w={w} title="소식">
      <table class="t">
        <tbody>
          {list.map((n, i) => (
            <tr key={`${n.day}${i}`} class={n.fac !== undefined ? 'pick' : ''} onClick={() => n.fac !== undefined && sim.fac(n.fac) && (game.openFac(n.fac), game.scene.focusFac(n.fac, 8))}>
              <td class="n sub" style={{ whiteSpace: 'nowrap' }}>
                {dateStr(sim.s, n.day)}
              </td>
              <td>
                <span class={`chip ${NK[n.kind] ?? ''}`}>{NN[n.kind]}</span>
              </td>
              <td>{n.text}</td>
            </tr>
          ))}
          {!list.length && (
            <tr>
              <td class="sub">아직 소식이 없습니다</td>
            </tr>
          )}
        </tbody>
      </table>
    </Window>
  );
}

const SEV = { 3: ['멈춤', 'b'], 2: ['손실', 'y'], 1: ['개선', ''] } as const;
export function AdviceWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const list = advise(sim);
  return (
    <Window w={w} title="현장 의견">
      {!list.length && <p>지금은 특별히 손볼 곳이 없습니다. 연구를 진행하거나 새 투자를 검토해 보세요.</p>}
      <div class="col" style={{ gap: '.5rem' }}>
        {list.slice(0, 14).map((a, i) => (
          <div key={i} class={`note ${a.sev === 3 ? 'b' : ''}`}>
            <div>
              <span class={`chip ${SEV[a.sev][1]}`}>{SEV[a.sev][0]}</span> <b>{a.team}팀</b> {a.text}
            </div>
            <div class="sub">{a.todo}</div>
            <div class="row" style={{ marginTop: '.25rem' }}>
              {a.fac !== undefined && (
                <Btn
                  cls="sm"
                  onClick={() => {
                    game.openFac(a.fac!);
                    game.scene.focusFac(a.fac!, 8);
                  }}
                >
                  설비 보기
                </Btn>
              )}
              {a.win && (
                <Btn cls="sm" onClick={() => game.open(a.win!)}>
                  창 열기
                </Btn>
              )}
              {a.wiki && <WikiLink id={a.wiki}>왜 그런가</WikiLink>}
            </div>
          </div>
        ))}
      </div>
    </Window>
  );
}

const CC: Record<string, string> = { raw: '#a85a3e', iron: '#ff7a2a', steel: '#ffc23d', roll: '#6fb0e8', util: '#8fe0c8', support: '#f1ead8', scenery: '#4f8a3c' };
export function MapWin({ w }: { w: Win }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const inv = useRef<DOMMatrix>(new DOMMatrix());
  const sim = game.sim!;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const S = 460;
    cv.width = S;
    cv.height = S * 0.62;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#20303c';
    c.fillRect(0, 0, cv.width, cv.height);
    // 본 화면과 같은 방향으로 보이도록 화면 축에서 변환을 구한다
    const [ox, oy] = game.scene.project(0, 0, 0);
    const [ax, ay] = game.scene.project(1, 0, 0);
    const [bx, by] = game.scene.project(0, 0, 1);
    const k = (S / (W * 1.03)) / (Math.abs(ax - ox) + Math.abs(bx - ox));
    const a = (ax - ox) * k;
    const b = (ay - oy) * k;
    const d = (bx - ox) * k;
    const e = (by - oy) * k;
    const m = new DOMMatrix([a, b, d, e, S / 2 - (a + d) * (W / 2), cv.height / 2 - (b + e) * (H / 2)]);
    inv.current = m.inverse();
    c.setTransform(m);
    c.fillStyle = '#86a96a';
    c.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (isSea(x, y)) c.fillStyle = '#3f8ba8';
        else if (isTown(x, y)) c.fillStyle = '#c9b99a';
        else continue;
        c.fillRect(x, y, 1.05, 1.05);
      }
    c.fillStyle = '#5d8a48';
    for (const t of sim.s.trees) c.fillRect(t % W, Math.floor(t / W), 1, 1);
    c.fillStyle = '#d5dade';
    for (const t of sim.s.road) c.fillRect(t % W, Math.floor(t / W), 1.05, 1.05);
    for (const f of sim.s.facs) {
      c.fillStyle = f.state === 'broken' ? '#ff3b2a' : CC[DEF[f.type].cat];
      for (const p of cells(f.type, f.x, f.y, f.rot)) c.fillRect(p.x, p.y, 1.05, 1.05);
    }
    // 지금 보이는 범위
    const el = game.scene;
    const vw = innerWidth;
    const vh = innerHeight;
    const pts = [el.groundAt(0, 0), el.groundAt(vw, 0), el.groundAt(vw, vh), el.groundAt(0, vh)];
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p.x, p.z) : c.moveTo(p.x, p.z)));
    c.closePath();
    c.resetTransform();
    c.lineWidth = 2.5;
    c.strokeStyle = '#fff';
    c.stroke();
  });
  const go = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const p = inv.current.transformPoint({ x: ((e.clientX - r.left) / r.width) * ref.current!.width, y: ((e.clientY - r.top) / r.height) * ref.current!.height });
    game.scene.focus(Math.max(0, Math.min(W, p.x)), Math.max(0, Math.min(H, p.y)));
  };
  return (
    <Window w={w} title="지도" flush>
      <canvas ref={ref} style={{ width: '100%', display: 'block', cursor: 'pointer' }} onPointerDown={go} onPointerMove={(e) => e.buttons && go(e)} />
    </Window>
  );
}

export const KEYS: [string, string][] = [
  ['마우스 왼쪽 끌기 · 오른쪽 끌기 · WASD · 방향키', '화면 이동'],
  ['마우스 휠', '확대·축소'],
  ['Q / E', '화면 회전'],
  ['Space', '일시정지'],
  ['1 / 2 / 3', '속도 1배 · 3배 · 8배'],
  ['B', '건설 창'],
  ['R', '지을 설비 회전'],
  ['T / X', '도로 놓기 / 철거'],
  ['F / O / M / P', '공정흐름도 / 수주 / 지도 / 포트폴리오'],
  ['G / L', '물류 보기 / 이름표'],
  ['Esc · 오른쪽 클릭', '도구 취소, 창 닫기'],
];

export function SettingsWin({ w }: { w: Win }) {
  const p = game.prefs;
  const [, bump] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const ms = metas();
  return (
    <Window
      w={w}
      title="메뉴"
      tabs={[
        { id: 'save', name: '저장' },
        { id: 'view', name: '화면' },
        { id: 'sound', name: '소리' },
        { id: 'keys', name: '조작법' },
        { id: 'about', name: '정보' },
      ]}
    >
      {w.tab === 'save' && (
        <div class="col">
          <table class="t">
            <tbody>
              {SLOTS.map((k) => {
                const m = ms.find((x) => x.slot === k);
                return (
                  <tr key={k}>
                    <td>
                      <b>{k === 'auto' ? '자동 저장' : `${k}번 칸`}</b>
                      <div class="sub">{m ? `${scenarioOf(m.scenario).name}, ${dateStr({ startYear: m.startYear, t: m.t })}, ${won(m.cash)}` : '비어 있음'}</div>
                      {m && <div class="sub">저장한 때 {new Date(m.at).toLocaleString('ko-KR')}</div>}
                    </td>
                    <td class="r" style={{ whiteSpace: 'nowrap' }}>
                      {k !== 'auto' && (
                        <Btn cls="sm" id={`save-${k}`} onClick={() => (m ? game.confirm(`${k}번 칸에 저장`, '이 칸의 기존 저장을 덮어씁니다.', '덮어쓰기', () => game.save(k)) : game.save(k))}>
                          저장
                        </Btn>
                      )}{' '}
                      <Btn cls="sm" disabled={!m} onClick={() => game.confirm('불러오기', '지금 진행 중인 게임을 닫고 저장된 게임을 엽니다.', '불러오기', () => game.load(k as Slot))}>
                        불러오기
                      </Btn>{' '}
                      <Btn
                        cls="sm"
                        disabled={!m}
                        onClick={() =>
                          game.confirm(
                            '저장 지우기',
                            '이 칸의 저장을 지웁니다. 되돌릴 수 없습니다.',
                            '지우기',
                            () => {
                              wipe(k as Slot);
                              bump((n) => n + 1);
                            },
                            true,
                          )
                        }
                      >
                        지우기
                      </Btn>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Check v={p.autosave} onChange={(v) => game.setPref('autosave', v)}>
            매달, 그리고 게임을 나갈 때 자동 저장
          </Check>
          <div class="row wrap">
            <Btn onClick={() => void game.exportFile()}>{EXPORT}</Btn>
            <Btn onClick={() => file.current?.click()}>파일에서 불러오기</Btn>
            <input
              ref={file}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = (e.target as HTMLInputElement).files?.[0];
                if (f) void f.text().then((t) => game.loadText(t));
                (e.target as HTMLInputElement).value = '';
              }}
            />
            <span class="grow" />
            <Btn onClick={() => game.confirm('첫 화면으로', '지금 게임은 자동 저장 칸에 저장하고 첫 화면으로 돌아갑니다.', '첫 화면으로', () => game.toTitle())}>첫 화면으로</Btn>
            {window.steelDesktop && <Btn onClick={() => game.confirm('게임 종료', '자동 저장한 뒤 프로그램을 닫습니다.', '종료', () => game.quit())}>게임 종료</Btn>}
          </div>
        </div>
      )}
      {w.tab === 'view' && (
        <div class="col">
          <div>
            <div class="row sp">
              <b>글자와 창 크기</b>
              <span class="n">{Math.round(p.ui * 100)}%</span>
            </div>
            <Slider label="글자와 창 크기" v={p.ui} min={0.8} max={1.6} step={0.05} onInput={(v) => game.setPref('ui', v)} />
          </div>
          <div>
            <b>그래픽 품질</b>
            <div class="row wrap" style={{ marginTop: '.3rem' }}>
              {(
                [
                  ['auto', '자동'],
                  ['high', '높음'],
                  ['normal', '보통'],
                  ['low', '낮음'],
                ] as [Gfx, string][]
              ).map(([k, n]) => (
                <Btn key={k} cls="sm" on={p.gfx === k} onClick={() => game.setPref('gfx', k)}>
                  {n}
                </Btn>
              ))}
              <span class="sub">
                지금 {game.qualityName}, 초당 {game.stats.fps}장
              </span>
            </div>
          </div>
          <div>
            <b>시간대</b>
            <div class="row wrap" style={{ marginTop: '.3rem' }}>
              {(
                [
                  ['day', '낮'],
                  ['dusk', '해질녘'],
                  ['night', '밤'],
                  ['cycle', '자동 순환'],
                ] as const
              ).map(([k, n]) => (
                <Btn key={k} cls="sm" on={p.tod === k} onClick={() => game.setPref('tod', k)}>
                  {n}
                </Btn>
              ))}
            </div>
          </div>
          <Check v={p.labels} onChange={(v) => game.setPref('labels', v)}>
            설비 이름표 항상 보기 (L)
          </Check>
          {window.steelDesktop && <Btn onClick={() => void window.steelDesktop!.toggleFullscreen()}>전체 화면 전환 (F11)</Btn>}
        </div>
      )}
      {w.tab === 'sound' && (
        <div class="col">
          <div>
            <b>효과음</b>
            <Slider label="효과음 크기" v={p.sfx} min={0} max={1} step={0.05} onInput={(v) => game.setPref('sfx', v)} />
          </div>
          <div>
            <b>공장 소리</b>
            <Slider label="공장 소리 크기" v={p.amb} min={0} max={1} step={0.05} onInput={(v) => game.setPref('amb', v)} />
          </div>
        </div>
      )}
      {w.tab === 'keys' && <KeyTable />}
      {w.tab === 'about' && <About />}
    </Window>
  );
}

function About() {
  return (
    <div class="col">
      <div>
        <b style={{ fontSize: '1.15rem' }}>스틸 타이쿤</b> <span class="sub">{__VERSION__}</span>
        <p style={{ marginTop: '.3rem' }}>철강 공정과 산업을 익히려고 만든 제철소 경영 게임입니다. 등장하는 회사와 인물은 모두 가상입니다.</p>
        <p class="sub" style={{ marginTop: '.3rem' }}>
          공정 수치는 공개 자료의 대표 범위를 게임에 맞게 단순화했습니다. 실제 설계나 조업의 근거로 쓰지 마세요. <WikiLink id="src">출처와 가정 보기</WikiLink>
        </p>
      </div>
      <div>
        <Sec>오픈소스</Sec>
        {LICENSES.map((l) => (
          <details key={l.name} class="lic">
            <summary>
              <b>{l.name}</b> <span class="sub">{`${l.use}, ${l.kind}`}</span>
            </summary>
            <pre>{l.text}</pre>
          </details>
        ))}
      </div>
    </div>
  );
}

export function KeyTable() {
  return (
    <table class="t">
      <tbody>
        {KEYS.map(([k, v]) => (
          <tr key={k}>
            <td>
              <b>{k}</b>
            </td>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
