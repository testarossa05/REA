// 수주 창: 견적 검토, 계약 관리, 납기와 지체상금
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { FAMILY, MAT } from '../../sim/materials';
import { accept, decline, producible, routeOf, specFail } from '../../sim/orders';
import type { Sim } from '../../sim/sim';
import { YIELD_TO_STEEL } from '../../sim/sim';
import { dateStr } from '../../sim/state';
import type { Mat, Order } from '../../sim/types';
import { num, pct, signed, won } from '../format';
import { Btn, Check, Meter, WikiLink, Window } from '../kit';

const value = (o: Order) => (o.qty * o.price) / 10000;

/** 규격 여유와 라인능력으로 본 납기 가능성 */
function judge(sim: Sim, o: Order) {
  const why = producible(sim, o.mat);
  if (why) return { tone: 'b', text: `지금은 만들 수 없음: ${why}` };
  const a = sim.attr(o.mat);
  const have = sim.stock(o.mat);
  const made = (sim.s.totals.mats[o.mat] ?? 0) > 0 || have > 1 || (sim.s.flows[`p:${o.mat}`] ?? 0) > 5;
  const line = sim.live(routeOf(o.mat)).reduce((x, f) => x + (sim.rec.get(f.id)?.cap ?? 0), 0);
  const steel = sim.live('bof', 'eaf').reduce((x, f) => x + f.rate, 0);
  // 같은 강종의 기존 계약 물량까지 합쳐 하루에 얼마나 만들어야 하는지 본다
  const other = sim.s.orders.filter((k) => k.status === 'active' && k.id !== o.id && k.family === o.family).reduce((x, k) => x + Math.max(0, k.qty - k.done), 0);
  const days = Math.max(1, o.due - sim.s.t - 6);
  const need = Math.max(0, o.qty + other - have) / days;
  const cap = Math.min(line, (steel || line) / YIELD_TO_STEEL(o.mat));
  if (made) {
    const bad = specFail(a, o.family);
    if (bad.length) return { tone: 'b', text: `현재 생산품이 규격 초과: ${bad.join('·')}` };
    if ((a.q ?? 80) < o.minQ) return { tone: 'y', text: `현재 품질 ${num(a.q ?? 0)}점, 요구 ${o.minQ}점` };
  }
  if (need > cap) return { tone: 'b', text: `납기 불가: 하루 ${num(need)}t이 필요한데 능력은 ${num(cap)}t` };
  if (need > cap * 0.6) return { tone: 'y', text: `빠듯함: 하루 ${num(need)}t 필요 (능력의 ${pct(need / cap)})` };
  if (!made) return { tone: 'y', text: '아직 만들어 본 적 없는 제품. 규격 충족 여부는 생산해 봐야 앎' };
  return { tone: 'g', text: `가능: 하루 ${num(need)}t 필요 (능력의 ${pct(cap ? need / cap : 0)})` };
}

function Head({ o, sim }: { o: Order; sim: Sim }) {
  const spot = sim.price(o.mat);
  const g = o.price / spot - 1;
  return (
    <>
      <div class="row sp">
        <b style={{ fontSize: '1.08rem' }}>
          {o.customer} <i class="dot" style={{ background: FAMILY[o.family].color }} /> {MAT[o.mat].name}
        </b>
        <span class="sub">{o.note}</span>
      </div>
      <div class="row wrap n" style={{ gap: '.1rem 1.3rem' }}>
        <span>
          <b>{num(o.qty)}t</b> × {num(o.price, 1)}만원 = <b>{won(value(o))}</b>
        </span>
        <span class={g >= 0 ? 'good' : 'bad'}>스팟 대비 {signed(g * 100, 1)}%</span>
        <span>납기 {dateStr(sim.s, o.due)} ({o.due >= sim.s.t ? `D−${Math.ceil(o.due - sim.s.t)}` : `${Math.floor(sim.s.t - o.due)}일 지남`})</span>
        <span>요구 품질 {o.minQ}점</span>
        <span data-tip={`납기를 넘기면 남은 물량 금액의 ${o.ld}%를 매일 물어냅니다. 계약금액의 ${o.ldCap}%를 넘으면 계약이 해지됩니다.\n하루 약 ${won((value(o) * o.ld) / 100, 2)}, 한도 ${won((value(o) * o.ldCap) / 100, 1)}`}>
          지체상금 {num(o.ld, 2)}%/일, 한도 {o.ldCap}%
        </span>
      </div>
    </>
  );
}

export function OrdersWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const s = sim.s;
  const offers = s.orders.filter((o) => o.status === 'offer');
  const act = s.orders.filter((o) => o.status === 'active').sort((a, b) => a.due - b.due);
  const past = s.orders.filter((o) => o.status === 'done' || o.status === 'late' || o.status === 'failed');
  return (
    <Window
      w={w}
      title="수주"
      tabs={[
        { id: 'offer', name: `견적 요청 ${offers.length}` },
        { id: 'act', name: `진행 중 ${act.length}` },
        { id: 'past', name: '지난 계약' },
      ]}
    >
      <div class="row" style={{ marginBottom: '.7rem' }} data-tip="납기를 지키면 오르고, 늦거나 품질이 모자라면 떨어집니다. 신뢰가 높을수록 견적 요청이 자주 옵니다.">
        <span>고객 신뢰</span>
        <div class="grow">
          <Meter v={s.trust} max={100} tone={s.trust < 35 ? 'bad' : s.trust < 50 ? 'warn' : 'good'} />
        </div>
        <b class="n">{num(s.trust)}</b>
        <WikiLink id="contract">계약과 지체상금 읽기</WikiLink>
      </div>
      <div class="col">
        {w.tab === 'offer' && !offers.length && <p class="sub">들어온 견적 요청이 없습니다. 본사 사무동을 짓고 고객 신뢰를 높이면 요청이 늘어납니다. 주문이 없어도 완제품은 스팟 시장에서 자동으로 팔립니다.</p>}
        {w.tab === 'offer' &&
          offers.map((o) => {
            const j = judge(sim, o);
            return (
              <div key={o.id} class="note">
                <Head o={o} sim={sim} />
                <div class="row sp" style={{ marginTop: '.4rem' }}>
                  <span class={`chip ${j.tone}`}>{j.text}</span>
                  <span class="row">
                    <span class="sub">{Math.max(0, Math.ceil(o.day + 14 - s.t))}일 뒤 만료</span>
                    <Btn
                      cls="go sm"
                      id="accept"
                      onClick={() => {
                        accept(sim, o.id);
                        game.seen.add('accept');
                      }}
                    >
                      계약
                    </Btn>
                    <Btn cls="sm" onClick={() => decline(sim, o.id)}>
                      거절
                    </Btn>
                  </span>
                </div>
              </div>
            );
          })}
        {w.tab === 'act' && !act.length && <p class="sub">진행 중인 계약이 없습니다.</p>}
        {w.tab === 'act' &&
          act.map((o) => {
            const late = s.t > o.due;
            const speed = s.flows[`p:${o.mat}`] ?? 0;
            const left = o.qty - o.done;
            const eta = speed > 5 ? left / speed : Infinity;
            return (
              <div key={o.id} class={`note ${late ? 'b' : ''}`}>
                <Head o={o} sim={sim} />
                <div class="row" style={{ margin: '.35rem 0' }}>
                  <div class="grow">
                    <Meter v={o.done} max={o.qty} tone={late ? 'bad' : 'good'} />
                  </div>
                  <span class="n">
                    {num(o.done)} / {num(o.qty)}t ({pct(o.done / o.qty)})
                  </span>
                </div>
                <div class="row sp">
                  <span class="sub">
                    제품재고 {num(sim.stock(o.mat as Mat))}t · 생산 {num(speed)}t/일
                    {Number.isFinite(eta) && ` · 이 속도면 약 ${Math.ceil(eta)}일 뒤 완료`}
                    {o.penalty > 0 && <b class="bad"> · 누적 지체상금 {won(o.penalty, 1)}</b>}
                  </span>
                  <Check
                    v={o.concession}
                    onChange={(v) => {
                      o.concession = v;
                    }}
                  >
                    <span data-tip="규격이나 품질이 모자란 제품을 10% 깎아 출하합니다. 납기는 지키지만 고객 신뢰가 떨어집니다.">특채 출하 (10% 할인)</span>
                  </Check>
                </div>
                {o.block && (
                  <p class="bad">
                    <b>출하 보류</b> {o.block}
                  </p>
                )}
              </div>
            );
          })}
        {w.tab === 'act' && act.length > 0 && (
          <div class="row">
            <Btn onClick={() => game.open('plan')}>강종계획 조정</Btn>
            <span class="sub">자동 계획은 납기와 남은 물량에 맞춰 고급강 비중을 스스로 정합니다.</span>
          </div>
        )}
        {w.tab === 'past' && (
          <table class="t">
            <thead>
              <tr>
                <th>고객</th>
                <th>제품</th>
                <th class="r">물량</th>
                <th class="r">금액</th>
                <th>결과</th>
              </tr>
            </thead>
            <tbody>
              {past.map((o) => (
                <tr key={o.id}>
                  <td>{o.customer}</td>
                  <td>{MAT[o.mat].name}</td>
                  <td class="r n">{num(o.qty)}t</td>
                  <td class="r n">{won(value(o))}</td>
                  <td class={o.status === 'done' ? 'good' : o.status === 'late' ? 'warn' : 'bad'}>
                    {o.status === 'done' ? '납기 준수' : o.status === 'late' ? `지연 납품, 지체상금 ${won(o.penalty, 1)}` : `계약 해지, 지체상금 ${won(o.penalty, 1)}`}
                  </td>
                </tr>
              ))}
              {!past.length && (
                <tr>
                  <td colSpan={5} class="sub">
                    끝난 계약이 없습니다
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </Window>
  );
}
