// 화면 전체: 도구모음, 상태줄, 창, 대화상자, 첫 화면
import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import { audio } from '../audio/audio';
import { INCIDENT } from '../content/incidents';
import { stepsOf } from '../content/tutorial';
import { game } from '../game/game';
import type { Win } from '../game/game';
import { advise } from '../sim/advice';
import { metas } from '../sim/save';
import { SCENARIOS, scenarioOf } from '../sim/scenarios';
import { dateStr, sumRev, opIncome } from '../sim/state';
import { num, signed, won } from './format';
import { Icon } from './icons';
import { Btn, Tips, WikiLink } from './kit';
import { BuildWin } from './windows/build';
import { BuyWin } from './windows/buy';
import { EnergyWin } from './windows/energy';
import { FacWin } from './windows/fac';
import { FinanceWin } from './windows/finance';
import { FlowWin } from './windows/flow';
import { MarketWin } from './windows/market';
import { AdviceWin, GoalsWin, KeyTable, MapWin, NewsWin, SettingsWin } from './windows/misc';
import { OrdersWin } from './windows/orders';
import { PlanWin } from './windows/plan';
import { PortfolioWin } from './windows/portfolio';
import { ResearchWin } from './windows/research';
import { StaffWin } from './windows/staff';
import { WikiWin } from './windows/wiki';

const VIEW: Record<string, (p: { w: Win }) => preact.JSX.Element> = {
  build: BuildWin,
  fac: FacWin,
  flow: FlowWin,
  orders: OrdersWin,
  market: MarketWin,
  buy: BuyWin,
  finance: FinanceWin,
  energy: EnergyWin,
  research: ResearchWin,
  staff: StaffWin,
  plan: PlanWin,
  wiki: WikiWin,
  portfolio: PortfolioWin,
  goals: GoalsWin,
  news: NewsWin,
  advice: AdviceWin,
  settings: SettingsWin,
  map: MapWin,
};

export function App() {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const cv = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const [fail, setFail] = useState('');
  useEffect(() => {
    // 여러 번 바뀌어도 한 프레임에 한 번만 그린다
    let on = false;
    const off = game.sub(() => {
      if (on) return;
      on = true;
      queueMicrotask(() => {
        on = false;
        tick(0);
      });
    });
    try {
      game.mount(cv.current!, over.current!);
    } catch (e) {
      setFail(String((e as Error).message || e));
    }
    return off;
  }, []);
  return (
    <div class="game">
      <canvas ref={cv} class="view" />
      <canvas ref={over} class="over" />
      {fail ? (
        <div class="veil">
          <div class="dlg bev">
            <div class="top">화면을 만들 수 없습니다</div>
            <div class="pane">
              <p>이 게임은 WebGL이 필요합니다. 그래픽 드라이버를 업데이트하거나, 브라우저 설정에서 「하드웨어 가속」을 켠 뒤 다시 열어 주세요.</p>
              <p class="sub">{fail}</p>
            </div>
          </div>
        </div>
      ) : !game.sim ? null : game.screen === 'title' ? (
        <Title />
      ) : (
        <Play />
      )}
      <Tips />
    </div>
  );
}

function Tb({ id, icon, name, on, tip, run, n, b, small, pulse }: { id: string; icon: string; name: string; on?: boolean; tip: string; run: () => void; n?: number; b?: string; small?: boolean; pulse?: boolean }) {
  return (
    <button
      type="button"
      class={`tb bev ${on ? 'on' : ''} ${small ? 's' : ''} ${pulse ? 'pulse' : ''}`}
      style={b ? ({ '--b': b } as never) : undefined}
      data-id={`tb-${id}`}
      data-tip={tip}
      aria-label={name}
      onClick={(e) => {
        audio.unlock();
        (e.currentTarget as HTMLElement).blur();
        run();
      }}
    >
      <Icon id={icon} />
      <span>{name}</span>
      {!!n && <i>{n > 9 ? '9+' : n}</i>}
    </button>
  );
}

function Play() {
  const sim = game.sim!;
  const s = sim.s;
  const top = game.wins[game.wins.length - 1]?.id;
  const is = (id: string) => game.wins.some((w) => w.id === id);
  const adv = advise(sim);
  const hot = adv.filter((a) => a.sev >= 2).length;
  const offers = s.orders.filter((o) => o.status === 'offer').length;
  const st = game.tutStep;
  const wb = (id: string, icon: string, name: string, tip: string, n?: number, b?: string) => (
    <Tb key={id} id={id} icon={icon} name={name} tip={tip} on={is(id) && top === id} run={() => game.toggle(id)} n={n} b={b} pulse={st?.hot === id && !is(id)} />
  );
  return (
    <>
      <div class="bar">
        <div class="grp">
          <Tb id="menu" icon="menu" name="메뉴" tip="저장, 화면, 소리, 조작법" run={() => game.toggle('settings')} on={top === 'settings'} small />
          <Tb id="pause" icon="pause" name="정지" tip="일시정지 (Space)" on={game.paused} run={() => game.setSpeed(0)} small pulse={st?.hot === 'pause'} />
          <Tb id="s1" icon="play" name="1배" tip="보통 속도 (1)" on={!game.paused && game.speed === 1} run={() => game.setSpeed(1)} small />
          <Tb id="s3" icon="play2" name="3배" tip="빠르게 (2)" on={!game.paused && game.speed === 3} run={() => game.setSpeed(3)} small pulse={st?.hot === 'speed'} />
          <Tb id="s8" icon="play3" name="8배" tip="아주 빠르게 (3)" on={!game.paused && game.speed === 8} run={() => game.setSpeed(8)} small />
        </div>
        <div class="grp">
          <Tb id="rotl" icon="rotl" name="회전" tip="왼쪽으로 돌려 보기 (Q)" run={() => game.scene.rotate(-1)} small />
          <Tb id="rotr" icon="rotr" name="회전" tip="오른쪽으로 돌려 보기 (E)" run={() => game.scene.rotate(1)} small />
          <Tb id="flowview" icon="flowview" name="물류" tip="지도 위에 물류 흐름과 이름표 보기 (G)" on={game.scene.flowOn} run={() => game.toggleFlow()} small pulse={st?.hot === 'flowview' && !game.scene.flowOn} />
          <Tb id="label" icon="label" name="이름표" tip="설비 이름표 보기 (L)" on={game.prefs.labels} run={() => game.setPref('labels', !game.prefs.labels)} small />
          {wb('map', 'map', '지도', '전체 지도 (M)')}
        </div>
        <div class="grp">
          {wb('build', 'build', '건설', '설비, 조경 짓기 (B)', undefined, '#a8772e')}
          <Tb id="road" icon="road" name="도로" tip="도로·구내철도 놓기 (T)" on={game.tool.kind === 'road'} run={() => game.setTool(game.tool.kind === 'road' ? { kind: 'none' } : { kind: 'road' })} b="#a8772e" />
          <Tb id="doze" icon="doze" name="철거" tip="설비·도로 철거 (X)" on={game.tool.kind === 'doze'} run={() => game.setTool(game.tool.kind === 'doze' ? { kind: 'none' } : { kind: 'doze' })} b="#a8772e" />
        </div>
        <div class="grp">
          {wb('flow', 'flow', '공정흐름', '원료에서 제품까지의 물량과 병목 (F)', undefined, '#4d6a80')}
          {wb('plan', 'plan', '강종계획', '강종별 생산 비중과 성분 규격', undefined, '#4d6a80')}
          {wb('orders', 'orders', '수주', '견적 요청과 계약 (O)', offers, '#85507a')}
          {wb('market', 'market', '시장', '제품·원료 가격과 스팟 판매', undefined, '#3f7350')}
          {wb('buy', 'buy', '구매', '원료 재고와 발주', undefined, '#8a5440')}
          {wb('finance', 'finance', '재무', '손익, 원가, 차입', undefined, '#3f7350')}
          {wb('energy', 'energy', '에너지', '부생가스, 전력, 탄소', undefined, '#2c7a80')}
        </div>
        <div class="grp">
          {wb('research', 'research', '연구', '기술 개발', undefined, '#7b6bb0')}
          {wb('staff', 'staff', '인력', '정비·안전·환경·연구 인력', undefined, '#6c7a35')}
          {wb('wiki', 'wiki', '백과', '공정 원리와 용어', undefined, '#a04e3a')}
          {wb('portfolio', 'portfolio', '포트폴리오', '제품과 요소기술이 공정 어디에 들어가는지 (P)', undefined, '#2f5f9e')}
          {wb('advice', 'advice', '현장 의견', '지금 손봐야 할 곳', hot, '#b0672a')}
          {wb('goals', 'goals', '목표', '시나리오 목표와 회사 평점', undefined, '#a8772e')}
        </div>
      </div>
      {game.wins.map((w) => {
        const V = VIEW[w.id];
        return V ? <V key={w.id} w={w} /> : null;
      })}
      <Hint />
      <Tut />
      <div class="toasts" aria-live="polite">
        {game.toasts.map((t) => (
          <button
            key={t.id}
            type="button"
            class={`toast ${t.kind}`}
            onClick={() => {
              if (t.fac !== undefined && sim.fac(t.fac)) {
                game.openFac(t.fac);
                game.scene.focusFac(t.fac, 8);
              }
              game.dropToast(t.id);
            }}
          >
            {t.text}
          </button>
        ))}
      </div>
      <Foot />
      <Dialog />
    </>
  );
}

function Foot() {
  const sim = game.sim!;
  const s = sim.s;
  const last = s.months[s.months.length - 1];
  const n = s.news[0];
  return (
    <footer class="foot">
      <button type="button" class="cash bev" data-id="foot-cash" onClick={() => game.toggle('finance')} data-tip="재무 창 열기">
        <b class={`n ${s.cash < 0 ? 'neg' : ''}`}>{s.flags.freeMoney ? '자금 무제한' : won(s.cash)}</b>
        <span class="n">{last ? `지난달 매출 ${num(last.rev)}, 영업이익 ${signed(last.op)}` : `이번 달 매출 ${num(sumRev(s.led))}, 영업이익 ${signed(opIncome(s.led))}`}</span>
      </button>
      <button type="button" class="tick bev" data-id="foot-news" onClick={() => game.toggle('news')} data-tip="지난 소식 보기">
        <Icon id="news" />
        <span>{n ? `${dateStr(s, n.day).slice(5)}  ${n.text}` : '공장 문을 열었습니다'}</span>
      </button>
      <button type="button" class="date bev" data-id="foot-date" onClick={() => game.toggle('goals')} data-tip="목표와 회사 평점 보기">
        <b class="n">{dateStr(s)}</b>
        <span class="n">
          평점 {num(s.rating.total)} · 조강 {num(s.flows.crude ?? 0)}t/일
        </span>
      </button>
    </footer>
  );
}

function Hint() {
  const h = game.hint;
  if (!h || game.modal) return null;
  const right = h.x > innerWidth - 340;
  const low = h.y > innerHeight - 260;
  return (
    <div class={`hint ${h.ok ? '' : 'x'}`} style={{ [right ? 'right' : 'left']: `${right ? innerWidth - h.x + 18 : h.x + 22}px`, [low ? 'bottom' : 'top']: `${low ? innerHeight - h.y + 14 : h.y + 18}px` }}>
      <div class="row sp">
        <b>{h.title}</b>
        <span class="n">{h.cost}</span>
      </div>
      {h.why && <div class="w">{h.why}</div>}
      {h.lines.map((l) => (
        <small key={l}>{l}</small>
      ))}
    </div>
  );
}

function Tut() {
  const st = game.tutStep;
  if (!st || game.modal) return null;
  const s = game.sim!.s;
  const all = stepsOf(s.scenario);
  return (
    <aside class="tut bev">
      <div class="hd">
        <span>{st.title}</span>
        <span class="n">
          {s.tut + 1} / {all.length}
          <button
            type="button"
            data-id="tut-fold"
            aria-expanded={!game.tutMin}
            onClick={() => {
              game.tutMin = !game.tutMin;
              game.emit();
            }}
          >
            {game.tutMin ? '펼치기' : '접기'}
          </button>
        </span>
      </div>
      {game.tutMin && st.todo && <div class="todo fold">{st.todo}</div>}
      <div class="pane" hidden={game.tutMin}>
        {st.text.split('\n').map((t, i) => (
          <p key={i} style={{ marginTop: i ? '.4rem' : 0 }}>
            {t}
          </p>
        ))}
        {st.wiki && (
          <p style={{ marginTop: '.4rem' }}>
            <WikiLink id={st.wiki}>백과에서 더 읽기</WikiLink>
          </p>
        )}
        {st.todo && <div class="todo">{st.todo}</div>}
        <div class="row sp" style={{ marginTop: '.8rem' }}>
          <button type="button" class="link" data-id="tut-skip" onClick={() => game.confirm('안내 끝내기', '안내를 닫고 자유롭게 진행합니다. 백과와 현장 의견은 언제든 볼 수 있습니다.', '끝내기', () => game.tutNext(true))}>
            안내 끝내기
          </button>
          <Btn cls={st.done ? '' : 'go'} id="tut-next" onClick={() => game.tutNext()}>
            {s.tut + 1 >= all.length ? '시작하기' : st.done ? '건너뛰기' : '다음'}
          </Btn>
        </div>
      </div>
    </aside>
  );
}

const G = [
  ['피해가 커졌습니다', 'b'],
  ['무난한 대응입니다', ''],
  ['좋은 판단입니다', 'g'],
] as const;

function Dialog() {
  const m = game.modal;
  if (!m) return null;
  const sim = game.sim!;
  if (m.kind === 'incident') {
    const i = sim.s.incident;
    const d = i && INCIDENT[i.id];
    if (!i || !d) return null;
    const f = i.fac !== null ? sim.fac(i.fac) : undefined;
    return (
      <div class="veil">
        <div class="dlg haz bev" role="alertdialog" aria-label={d.title} style={{ '--w': d.kind === 'tech' ? '#8f3a2a' : '#4d5f7d' } as never}>
          <div class="top">
            {d.title}
            <small>{f ? sim.nameOf(f) : '회사 전체'}</small>
          </div>
          <div class="pane">
            <p>{d.text}</p>
            <p class="note" style={{ marginTop: '.7rem' }}>
              <b>단서</b> {d.clue}
            </p>
            <div class="opts">
              {d.options.map((o, k) => (
                <button key={k} type="button" class="btn bev" data-id={`opt-${k}`} onClick={() => game.answer(k)}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (m.kind === 'result') {
    const [t, c] = G[m.option.grade];
    const best = m.def.options.find((o) => o.grade === 2);
    return (
      <div class="veil">
        <div class="dlg bev" role="dialog" aria-label={m.def.title} style={{ '--w': m.option.grade === 2 ? '#3f7350' : m.option.grade === 1 ? '#a8772e' : '#8f3a2a' } as never}>
          <div class="top">
            {t}
            <small>{m.def.title}</small>
          </div>
          <div class="pane">
            <p class={`note ${c}`}>{m.option.result}</p>
            {m.option.grade < 2 && best && (
              <p style={{ marginTop: '.7rem' }}>
                <b>더 나은 선택</b> {best.label}
              </p>
            )}
            <p style={{ marginTop: '.7rem' }}>
              <b>왜 그런가</b> {m.def.lesson}
            </p>
            <div class="acts">
              <Btn
                icon="book"
                onClick={() => {
                  game.closeModal();
                  game.openWiki(m.def.wiki);
                }}
              >
                백과에서 원리 보기
              </Btn>
              <Btn cls="go" id="result-ok" onClick={() => game.closeModal()}>
                조업 계속
              </Btn>
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (m.kind === 'confirm')
    return (
      <div class="veil">
        <div class="dlg bev" role="alertdialog" aria-label={m.title} style={{ width: 'min(34rem,100%)', '--w': m.danger ? '#8f3a2a' : '#59666f' } as never}>
          <div class="top">{m.title}</div>
          <div class="pane">
            <p style={{ whiteSpace: 'pre-line' }}>{m.text}</p>
            <div class="acts">
              <Btn onClick={() => game.closeModal()}>취소</Btn>
              <Btn
                cls={m.danger ? 'no' : 'go'}
                id="confirm-yes"
                onClick={() => {
                  game.closeModal();
                  m.run();
                }}
              >
                {m.yes}
              </Btn>
            </div>
          </div>
        </div>
      </div>
    );
  if (m.kind === 'help')
    return (
      <div class="veil">
        <div class="dlg bev" role="dialog" aria-label="조작법">
          <div class="top">조작법</div>
          <div class="pane">
            <KeyTable />
            <div class="acts">
              <Btn cls="go" onClick={() => game.closeModal()}>
                닫기
              </Btn>
            </div>
          </div>
        </div>
      </div>
    );
  const s = sim.s;
  const sc = scenarioOf(s.scenario);
  const avg = s.totals.crude > 1000 ? s.totals.co2 / s.totals.crude : 0;
  return (
    <div class="veil">
      <div class="dlg bev" role="dialog" aria-label="결과" style={{ '--w': m.won ? '#a8772e' : '#8f3a2a' } as never}>
        <div class="top">
          {m.won ? '모든 목표를 달성했습니다' : '법정관리에 들어갔습니다'}
          <small>
            {sc.name}, {num(s.t / 365, 1)}년 동안
          </small>
        </div>
        <div class="pane">
          <p>
            {m.won
              ? `${sc.years && s.t / 365 <= sc.years ? '권장 기한 안에 해냈습니다. ' : ''}이대로 계속 운영하거나 다른 시나리오에 도전할 수 있습니다.`
              : '현금이 60일 넘게 바닥나 회사가 채권단의 관리로 넘어갔습니다. 투자 시기와 재고, 스프레드가 나쁠 때의 자금 여유를 돌아보세요.'}
          </p>
          <table class="t" style={{ marginTop: '.8rem' }}>
            <tbody>
              {(
                [
                  ['누적 조강생산', `${num(s.totals.crude / 10000, 1)}만t`],
                  ['누적 매출', won(s.totals.rev)],
                  ['누적 영업이익', won(s.totals.op)],
                  ['조강 1t당 CO₂', `${num(avg, 2)}t`],
                  ['회사 평점', `${num(s.rating.total)}점`],
                  ['돌발상황 최선의 판단', `${s.incRight} / ${s.incTotal}`],
                ] as const
              ).map(([a, b]) => (
                <tr key={a}>
                  <td>{a}</td>
                  <td class="r n">
                    <b>{b}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div class="acts">
            <Btn onClick={() => game.toTitle()}>첫 화면으로</Btn>
            {m.won ? (
              <Btn cls="go" onClick={() => game.closeModal()}>
                계속 운영
              </Btn>
            ) : (
              <Btn cls="go" onClick={() => game.newGame(s.scenario)}>
                다시 도전
              </Btn>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Title() {
  const ms = metas();
  const last = [...ms].sort((a, b) => b.at - a.at)[0];
  const [sel, setSel] = useState('tour');
  return (
    <div class="title">
      <div class="in">
        <h1>스틸 타이쿤</h1>
        <p class="lead">
          철광석과 석탄, 고철이 강판과 철근이 되기까지. 제철소를 짓고 조업조건을 직접 만지며 철강 공정과 원가, 에너지, 탄소의 관계를 익히는 경영 게임입니다.
        </p>
        {game.error && <p class="note b">{game.error}</p>}
        {last && (
          <p style={{ marginBottom: '1rem' }}>
            <Btn cls="go" id="continue" onClick={() => game.load(last.slot)}>
              이어하기: {scenarioOf(last.scenario).name}, {dateStr({ startYear: last.startYear, t: last.t })}
            </Btn>
          </p>
        )}
        <div class="scn" role="radiogroup" aria-label="시나리오">
          {SCENARIOS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={sel === c.id}
              class={`bev ${sel === c.id ? 'on' : ''}`}
              data-id={`scn-${c.id}`}
              onClick={() => {
                audio.unlock();
                audio.play('click');
                setSel(c.id);
              }}
              onDblClick={() => game.newGame(c.id)}
            >
              <div class="h">
                {c.name}
                <small>{c.tag}</small>
              </div>
              {sel === c.id && (
                <>
                  <p>{c.brief}</p>
                  <ul>
                    {c.learn.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </>
              )}
            </button>
          ))}
        </div>
        <div class="row wrap" style={{ marginTop: '1rem' }}>
          <Btn
            cls="go"
            id="start"
            onClick={() => {
              audio.unlock();
              game.newGame(sel);
            }}
          >
            {scenarioOf(sel).name} 시작
          </Btn>
          {ms
            .filter((m) => m !== last)
            .map((m) => (
              <Btn key={m.slot} onClick={() => game.load(m.slot)}>
                {m.slot === 'auto' ? '자동 저장' : `${m.slot}번 칸`} 열기
              </Btn>
            ))}
          {window.steelDesktop && <Btn onClick={() => game.quit()}>종료</Btn>}
        </div>
        <p class="fine">
          등장하는 회사와 인물은 모두 가상입니다. 조업 지표는 공개 자료의 대표 범위를 바탕으로 게임에 맞게 단순화했으므로 실제 설계나 조업의 근거로 쓰지 마세요.
        </p>
      </div>
    </div>
  );
}
