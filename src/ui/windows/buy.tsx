// 원료구매 창: 목표 재고일수, 발주, 운송 현황, 스크랩 등급
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { MAT, RAWS, SCRAP_GRADES } from '../../sim/materials';
import type { RawMat } from '../../sim/types';
import { num, won } from '../format';
import { Btn, Check, Meter, Sec, Slider, Window } from '../kit';

export function BuyWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const s = sim.s;
  const list = RAWS.filter((m) => sim.expected(m) > 0 || sim.stock(m) > 1 || sim.inTransit(m) > 0);
  const bulk = sim.capOf('bulk');
  return (
    <Window w={w} title="원료구매">
      <p class="sub">
        재고가 목표일수 아래로 내려가면 자동으로 발주합니다. 재고가 많으면 가격이 급등해도 버틸 수 있지만 그만큼 돈이 묶입니다.
        {sim.byShip ? ' 부두가 있어 벌크선으로 싸게 들여옵니다(운송 12일).' : ' 부두가 없어 철광석과 석탄에 육상운임 3만원/t이 더 붙습니다(운송 4일).'}
      </p>
      {bulk > 0 && (
        <div class="row" style={{ margin: '.5rem 0' }}>
          <span>원료야드</span>
          <div class="grow">
            <Meter v={sim.used('bulk')} max={bulk} tone={sim.used('bulk') > bulk * 0.92 ? 'bad' : 'c1'} />
          </div>
          <span class="n">
            {num(sim.used('bulk') / 10000, 1)} / {num(bulk / 10000)}만t
          </span>
        </div>
      )}
      <table class="t">
        <thead>
          <tr>
            <th>원료</th>
            <th class="r">재고</th>
            <th class="r">사용</th>
            <th class="r">남은 일수</th>
            <th class="r">운송 중</th>
            <th class="r">도착가</th>
            <th style={{ width: '11rem' }}>목표 재고일수</th>
            <th>자동</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((m) => {
            const use = s.flows[`c:${m}`] ?? 0;
            const exp = sim.expected(m);
            const days = exp > 0 ? sim.stock(m) / Math.max(use, exp) : Infinity;
            const b = s.buy[m];
            return (
              <tr key={m}>
                <td>
                  <i class="dot" style={{ background: MAT[m].color }} /> {MAT[m].name}
                </td>
                <td class="r n">{num(sim.stock(m))}t</td>
                <td class="r n">{num(use)}t/일</td>
                <td class={`r n ${days < 3 ? 'bad' : days < 7 ? 'warn' : ''}`}>{Number.isFinite(days) ? num(days, 1) : '-'}</td>
                <td class="r n">{num(sim.inTransit(m))}t</td>
                <td class="r n">{num(sim.landed(m), 1)}</td>
                <td>
                  <div class="row">
                    <Slider label={`${MAT[m].name} 목표 재고일수`} v={b.days} min={5} max={60} step={1} onInput={(v) => (b.days = v)} />
                    <span class="n" style={{ width: '3rem', whiteSpace: 'nowrap' }}>
                      {b.days}일
                    </span>
                  </div>
                </td>
                <td>
                  <Check v={b.auto} onChange={(v) => (b.auto = v)}>
                    {''}
                  </Check>
                </td>
                <td>
                  <Btn
                    cls="sm"
                    tip={`${num(Math.max(1000, exp * 10))}t을 지금 시세로 발주합니다. 약 ${won((Math.max(1000, exp * 10) * sim.landed(m)) / 10000)}, ${sim.leadDays(m)}일 뒤 도착`}
                    onClick={() => {
                      const q = sim.order(m as RawMat, Math.max(1000, exp * 10));
                      game.say(q ? 'info' : 'warn', q ? `${MAT[m].name} ${num(q)}t을 발주했습니다` : '저장할 공간이 없습니다');
                    }}
                  >
                    발주
                  </Btn>
                </td>
              </tr>
            );
          })}
          {!list.length && (
            <tr>
              <td colSpan={9} class="sub">
                원료를 쓰는 설비를 지으면 여기에 나타납니다
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <Sec note="도착하면 대금을 치릅니다">운송 중 {num(s.ships.length)}건 · 미지급 {won(sim.committed())}</Sec>
      <div class="row wrap" style={{ gap: '.25rem .5rem' }}>
        {[...s.ships]
          .sort((a, b) => a.eta - b.eta)
          .slice(0, 14)
          .map((k, i) => (
            <span key={i} class="chip n">
              {MAT[k.mat].name} {num(k.qty)}t {k.eta > s.t ? `${Math.ceil(k.eta - s.t)}일 뒤` : '하역 중'}
            </span>
          ))}
        {!s.ships.length && <span class="sub">운송 중인 원료가 없습니다</span>}
      </div>
      <Sec note="혼입원소(Cu)는 정련으로 없앨 수 없습니다">철스크랩 등급</Sec>
      <div class="col" style={{ gap: '.35rem' }}>
        {SCRAP_GRADES.map((g, i) => (
          <label key={g.name} class="ck">
            <input
              type="radio"
              name="scrap"
              checked={s.scrapGrade === i}
              onChange={() => {
                s.scrapGrade = i;
                sim.dirty = true;
                game.emit();
              }}
            />
            <span>
              <b>{g.name}</b>{' '}
              <span class="sub">
                Cu {num(g.cu, 2)}%, 실수율 {num(g.yld * 100, 1)}%, {g.add ? `+${g.add}만원/t` : '기준가격'}. {g.desc}
              </span>
            </span>
          </label>
        ))}
      </div>
    </Window>
  );
}
