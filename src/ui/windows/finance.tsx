// 재무 창: 손익계산서, 원가구성, 추이, 차입
import { useState } from 'preact/hooks';
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import type { Sim } from '../../sim/sim';
import { COST_KEYS, COST_NAME, REV_KEYS, REV_NAME, ebitda, netIncome, opIncome, sumCost, sumRev } from '../../sim/state';
import type { Ledger, MonthRecord } from '../../sim/types';
import { HBars, Line } from '../charts';
import { num, pct, won } from '../format';
import { Btn, Check, Meter, Sec, WikiLink, Window } from '../kit';

export function FinanceWin({ w }: { w: Win }) {
  const sim = game.sim!;
  return (
    <Window
      w={w}
      title="재무"
      tabs={[
        { id: 'pl', name: '손익' },
        { id: 'cost', name: '원가구성' },
        { id: 'trend', name: '추이' },
        { id: 'loan', name: '자금·차입' },
      ]}
    >
      {w.tab === 'pl' && <PL sim={sim} />}
      {w.tab === 'cost' && <Cost sim={sim} />}
      {w.tab === 'trend' && <Trend sim={sim} />}
      {w.tab === 'loan' && <Loan sim={sim} />}
    </Window>
  );
}

function PL({ sim }: { sim: Sim }) {
  const last = sim.s.months[sim.s.months.length - 1]?.led;
  const cols: { name: string; l: Ledger | undefined }[] = [
    { name: '이번 달', l: sim.s.led },
    { name: '지난달', l: last },
    { name: '최근 12개월', l: sim.s.months.length ? sim.recent(12) : undefined },
  ];
  const row = (name: string, f: (l: Ledger) => number, cls = '', tip = '') => (
    <tr class={cls} key={name}>
      <td data-tip={tip || undefined}>{name}</td>
      {cols.map((c) => {
        const v = c.l ? f(c.l) : NaN;
        return (
          <td key={c.name} class={`r n ${cls === 'sum' && v < -0.05 ? 'bad' : ''}`}>
            {num(v, 1)}
          </td>
        );
      })}
    </tr>
  );
  const rate = (f: (l: Ledger) => number) => (l: Ledger) => (sumRev(l) > 0.5 ? (f(l) / sumRev(l)) * 100 : NaN);
  return (
    <>
      <table class="t">
        <thead>
          <tr>
            <th>단위: 억원</th>
            {cols.map((c) => (
              <th key={c.name} class="r">
                {c.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {REV_KEYS.filter((k) => cols.some((c) => c.l && Math.abs(c.l.rev[k]) > 0.05)).map((k) => row(REV_NAME[k], (l) => l.rev[k]))}
          {row('매출', sumRev, 'sum')}
          {COST_KEYS.filter((k) => cols.some((c) => c.l && Math.abs(c.l.cost[k]) > 0.05)).map((k) => row(COST_NAME[k], (l) => -l.cost[k]))}
          {row('EBITDA', ebitda, 'sum', '이자·세금·감가상각을 빼기 전 이익. 설비투자를 감당할 힘을 보여 줍니다.')}
          {row('감가상각', (l) => -l.dep, '', '투자비를 20년에 나누어 비용으로 잡습니다. 현금은 나가지 않습니다.')}
          {row('영업이익', opIncome, 'sum')}
          {row('이자', (l) => -l.interest)}
          {row('세전이익', netIncome, 'sum')}
          {row('영업이익률 %', rate(opIncome), '')}
        </tbody>
      </table>
      <Sec>조강 1t당</Sec>
      <table class="t">
        <tbody>
          {row('조강생산 천t', (l) => l.crude / 1000)}
          {row('매출 만원/t', (l) => (l.crude > 1000 ? (sumRev(l) * 10000) / l.crude : NaN))}
          {row('현금원가 만원/t', (l) => (l.crude > 1000 ? (sumCost(l) * 10000) / l.crude : NaN))}
          {row('EBITDA 만원/t', (l) => (l.crude > 1000 ? (ebitda(l) * 10000) / l.crude : NaN))}
        </tbody>
      </table>
      <p class="sub" style={{ marginTop: '.5rem' }}>
        원료비는 매입할 때가 아니라 쓸 때 비용으로 잡힙니다. 그래서 이익이 나도 재고를 늘리면 현금은 줄 수 있습니다. 게임의 이익률은 진행 속도를 위해 실제 업계 평균보다 높게 잡았습니다.
      </p>
    </>
  );
}

function Cost({ sim }: { sim: Sim }) {
  const l = sim.s.months.length ? sim.recent(3) : sim.s.led;
  const all = sumCost(l) + l.dep;
  const rows = [...COST_KEYS.map((k) => ({ name: COST_NAME[k], v: l.cost[k] })), { name: '감가상각', v: l.dep }].filter((r) => r.v > 0.05).sort((a, b) => b.v - a.v);
  const per = l.crude > 500 ? 10000 / l.crude : 0;
  return (
    <>
      <Sec note={sim.s.months.length ? '최근 3개월 합계' : '이번 달'}>무엇에 돈을 쓰고 있나</Sec>
      {rows.length ? <HBars rows={rows} fmt={(v) => `${won(v)} (${pct(v / all)}${per ? `, ${num(v * per, 1)}만원/t` : ''})`} w={17} /> : <p class="sub">아직 지출이 없습니다</p>}
      <p style={{ marginTop: '.9rem' }}>
        철강업은 원료비 비중이 커서 <b>원단위</b>(제품 1t에 드는 양)와 <b>실수율</b>을 조금만 개선해도 이익이 크게 달라집니다.{' '}
        {sim.list('bf1', 'bf2').length
          ? '고로 제철소의 에너지는 대부분 석탄이라 원료비에 들어 있습니다. 부생가스로 전기와 열을 대신하면 사는 전기와 가스가 줄어 에너지 항목이 작아집니다.'
          : '전기로 공장은 전력이 그다음으로 큽니다. 스크랩 예열이나 산소 취입으로 전력 원단위를 낮추는 것이 대표적인 방법입니다.'}
      </p>
      <p style={{ marginTop: '.4rem' }}>
        <WikiLink id="market">스프레드와 원가 읽기</WikiLink>
      </p>
    </>
  );
}

function Trend({ sim }: { sim: Sim }) {
  const [n, setN] = useState(24);
  const ms = sim.s.months.slice(-n);
  const base = sim.s.startYear * 12;
  const label = (i: number) => {
    const k = base + ms[i].m;
    return `${String(Math.floor(k / 12)).slice(2)}.${String((k % 12) + 1).padStart(2, '0')}`;
  };
  const one = (name: string, f: (m: MonthRecord) => number, fmt: (v: number) => string, zero = false) => (
    <div key={name}>
      <b>{name}</b>
      <Line series={[{ name, color: '#257de0', data: ms.map(f) }]} label={label} h={118} fmt={fmt} axis={(v) => num(v, Math.abs(v) < 10 && v % 1 ? 1 : 0)} zero={zero} />
    </div>
  );
  return (
    <>
      <div class="row" style={{ marginBottom: '.5rem' }}>
        <span class="sub">기간</span>
        {[12, 24, 60, 240].map((k) => (
          <Btn key={k} cls="sm" on={n === k} onClick={() => setN(k)}>
            {k === 240 ? '전체' : `${k / 12}년`}
          </Btn>
        ))}
      </div>
      <Line
        series={[
          { name: '매출', color: '#257de0', data: ms.map((m) => m.rev) },
          { name: '영업이익', color: '#f47230', data: ms.map((m) => m.op) },
        ]}
        label={label}
        h={170}
        fmt={(v) => won(v)}
        axis={(v) => num(v)}
        zero
        table
      />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.8rem 1.4rem', marginTop: '.9rem' }}>
        {one('현금 (억원)', (m) => m.cash, (v) => won(v))}
        {one('차입금 (억원)', (m) => m.loan, (v) => won(v), true)}
        {one('조강생산 (천t/월)', (m) => m.crude / 1000, (v) => `${num(v, 1)}천t`, true)}
        {one('CO₂ 원단위 (t/t)', (m) => (m.crude > 500 ? m.co2 / m.crude : 0), (v) => `${num(v, 2)}t/t`, true)}
      </div>
    </>
  );
}

function Loan({ sim }: { sim: Sim }) {
  const s = sim.s;
  if (s.flags.freeMoney) return <p>자유 건설에서는 자금이 무제한입니다.</p>;
  const room = Math.max(0, s.credit - s.loan);
  const step = [100, 500, 1000];
  return (
    <>
      <table class="t">
        <tbody>
          <tr>
            <td>현금</td>
            <td class={`r n ${s.cash < 0 ? 'bad' : ''}`}>
              <b>{won(s.cash)}</b>
            </td>
          </tr>
          <tr>
            <td>차입금</td>
            <td class="r n">
              <b>{won(s.loan)}</b>
            </td>
          </tr>
          <tr>
            <td>차입 한도</td>
            <td class="r n">{won(s.credit)}</td>
          </tr>
          <tr>
            <td>이자율</td>
            <td class="r n">
              연 {num(s.rate * 100, 1)}% (월 약 {won((s.loan * s.rate) / 12, 1)})
            </td>
          </tr>
          <tr>
            <td>도착하면 치를 원료대금</td>
            <td class="r n">{won(sim.committed())}</td>
          </tr>
        </tbody>
      </table>
      <div style={{ margin: '.7rem 0' }}>
        <Meter v={s.loan} max={s.credit} tone={s.loan > s.credit * 0.85 ? 'bad' : 'c1'} />
        <p class="sub">한도의 {pct(s.credit ? s.loan / s.credit : 0)} 사용</p>
      </div>
      <div class="row wrap">
        <span style={{ width: '3rem' }}>빌리기</span>
        {step.map((v) => (
          <Btn key={v} id={`borrow-${v}`} disabled={room < 1} onClick={() => sim.borrow(Math.min(v, room))}>
            {num(v)}억원
          </Btn>
        ))}
      </div>
      <div class="row wrap" style={{ marginTop: '.4rem' }}>
        <span style={{ width: '3rem' }}>갚기</span>
        {step.map((v) => (
          <Btn key={v} disabled={s.loan < 1 || s.cash < Math.min(v, s.loan)} onClick={() => sim.repay(Math.min(v, s.loan))}>
            {num(v)}억원
          </Btn>
        ))}
        <Btn disabled={s.loan < 1 || s.cash < s.loan} onClick={() => sim.repay(s.loan)}>
          모두
        </Btn>
      </div>
      <p style={{ marginTop: '.8rem' }}>
        <Check v={!!s.flags.autoLoan} onChange={(v) => (s.flags.autoLoan = v ? 1 : 0)}>
          현금이 모자라면 자동으로 빌리기
        </Check>
      </p>
      <p class="sub">현금이 60일 넘게 마이너스이면 법정관리로 게임이 끝납니다.</p>
    </>
  );
}
