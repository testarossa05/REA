// 에너지·탄소 창: 부생가스 수지, 전력·산소, CO2 원단위와 탄소비용
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { NG_CO2 } from '../../sim/sim';
import type { Sim } from '../../sim/sim';
import { HBars, Line, Seg } from '../charts';
import { num, pct, won } from '../format';
import { Meter, Sec, WikiLink, Window } from '../kit';

export function EnergyWin({ w }: { w: Win }) {
  const sim = game.sim!;
  return (
    <Window
      w={w}
      title="에너지·탄소"
      tabs={[
        { id: 'gas', name: '부생가스' },
        { id: 'elec', name: '전력·산소' },
        { id: 'co2', name: '탄소' },
      ]}
    >
      {w.tab === 'gas' && <Gas sim={sim} />}
      {w.tab === 'elec' && <Elec sim={sim} />}
      {w.tab === 'co2' && <Carbon sim={sim} />}
    </Window>
  );
}

const gj = (v: number) => `${num(v)}GJ/일`;

function Gas({ sim }: { sim: Sim }) {
  const e = sim.s.en;
  const made = e.bfg + e.cog + e.ldg;
  const sell = sim.price('gas');
  // 발생가스 가운데 공정(열풍로·가열로)에서 쓴 양 = 발생 − 발전 − 방산
  const used = Math.max(0, made - e.toPower - e.flare);
  return (
    <>
      <Sec note={`합계 ${gj(made)}`}>어디서 나오나</Sec>
      <Seg
        fmt={gj}
        parts={[
          { name: '고로가스 BFG', v: e.bfg, color: '#257de0' },
          { name: '코크스로가스 COG', v: e.cog, color: '#f47230' },
          { name: '전로가스 LDG', v: e.ldg, color: '#00b894' },
        ]}
      />
      {made < 1 && <p class="sub">고로와 코크스공장, 전로가 돌면 부생가스가 나옵니다. 전기로만 있는 공장은 천연가스를 사서 씁니다.</p>}
      <Sec>어디에 쓰나</Sec>
      <Seg
        fmt={gj}
        parts={[
          { name: '공정 연료', v: used, color: '#257de0' },
          { name: '발전', v: e.toPower, color: '#f47230' },
          { name: '방산(태워 버림)', v: e.flare, color: '#ec4647' },
        ]}
      />
      <table class="t" style={{ marginTop: '.9rem' }}>
        <tbody>
          <tr>
            <td data-tip="열풍로와 보일러처럼 열량이 낮아도 되는 곳">저열량 연료 수요</td>
            <td class="r n">{gj(e.low)}</td>
          </tr>
          <tr>
            <td data-tip="코크스로 가열, 소결 점화, 압연 가열로처럼 높은 온도가 필요한 곳">고열량 연료 수요</td>
            <td class="r n">{gj(e.high)}</td>
          </tr>
          <tr>
            <td>모자라서 산 천연가스</td>
            <td class="r n">
              {gj(e.ng)} <span class="sub">({won((e.ng * sell * 30) / 10000, 1)}/월)</span>
            </td>
          </tr>
          <tr>
            <td>방산가스를 전기로 바꾼다면</td>
            <td class="r n">
              약 {num((e.flare * 0.37) / 86.4)}MW{' '}
              <span class="sub">({won((((e.flare * 0.37) / 86.4) * 24 * 30 * sim.price('power')) / 10000, 1)}/월)</span>
            </td>
          </tr>
        </tbody>
      </table>
      <p style={{ marginTop: '.7rem' }}>
        고로가스는 열량이 천연가스의 10분의 1쯤이라 멀리 보내기 어렵지만 양이 많습니다. 먼저 공정에서 쓰고, 남는 가스는 발전소에서 전기로 바꿉니다. <WikiLink id="energy">에너지 수지 읽기</WikiLink>
      </p>
    </>
  );
}

function Elec({ sim }: { sim: Sim }) {
  const e = sim.s.en;
  const crude = sim.s.flows.crude ?? 0;
  const mw = sim.s.facs
    .map((f) => {
      const r = sim.rec.get(f.id);
      return { name: sim.nameOf(f), v: r?.kwh ? (r.kwh * f.rate) / 24000 : (f.kpi.mw && f.type !== 'power' && f.type !== 'substation' ? f.kpi.mw : 0) };
    })
    .filter((r) => r.v > 0.5)
    .sort((a, b) => b.v - a.v)
    .slice(0, 9);
  return (
    <>
      <Sec note={`사용 ${num(e.demand)}MW`}>전력은 어디서 오나</Sec>
      <Seg
        fmt={(v) => `${num(v)}MW`}
        parts={[
          { name: '한전 수전', v: e.grid, color: '#257de0' },
          { name: '자가발전(부생가스·TRT·CDQ)', v: Math.min(e.gen, e.demand), color: '#f47230' },
        ]}
      />
      {e.gen > e.demand && <p class="sub">남는 {num(e.gen - e.demand)}MW는 되팔고 있습니다.</p>}
      <div class="row" style={{ marginTop: '.7rem' }}>
        <span style={{ width: '6rem' }}>수전 용량</span>
        <div class="grow">
          <Meter v={e.grid} max={e.gridCap} tone={e.grid > e.gridCap * 0.95 ? 'bad' : 'c1'} />
        </div>
        <span class="n">
          {num(e.grid)} / {num(e.gridCap)}MW
        </span>
      </div>
      <div class="row">
        <span style={{ width: '6rem' }}>산소 능력</span>
        <div class="grow">
          <Meter v={e.o2} max={e.o2Cap} tone={e.o2 > e.o2Cap * 0.95 ? 'bad' : 'c1'} />
        </div>
        <span class="n">
          {num(e.o2)} / {num(e.o2Cap)}천Nm³/일
        </span>
      </div>
      {e.h2 > 0.1 && (
        <div class="row">
          <span style={{ width: '6rem' }}>수소 능력</span>
          <div class="grow">
            <Meter v={e.h2} max={e.h2Cap} tone={e.h2 > e.h2Cap * 0.95 ? 'bad' : 'c1'} />
          </div>
          <span class="n">
            {num(e.h2)} / {num(e.h2Cap)}t/일
          </span>
        </div>
      )}
      <p class="sub">
        산소공장 없이도 액체산소를 하루 15만Nm³까지 사 올 수 있지만 비쌉니다. 전력 원단위 <b class="n">{num(crude > 50 ? (e.demand * 24000) / crude : 0)}kWh/t</b>
      </p>
      <Sec note="현재 사용전력">전기를 많이 쓰는 설비</Sec>
      {mw.length ? <HBars rows={mw} fmt={(v) => `${num(v, 1)}MW`} w={20} /> : <p class="sub">가동 중인 설비가 없습니다</p>}
    </>
  );
}

function Carbon({ sim }: { sim: Sim }) {
  const s = sim.s;
  const e = s.en;
  const crude = s.flows.crude ?? 0;
  const now = crude > 100 ? (s.flows['e:co2'] ?? 0) / crude : 0;
  const direct = Math.max(0, e.co2 - e.co2s2);
  const net = now > 0 ? (now * direct) / Math.max(1, e.co2) - sim.freeAlloc() : 0;
  const ms = s.months.slice(-36);
  const base = s.startYear * 12;
  // worldsteel 2024년 실적(CO2, 조강 1t당)
  const rows = [
    { name: '우리 공장', v: now },
    { name: '고로-전로 평균', v: 2.34 },
    { name: 'DRI-전기로 평균', v: 1.47 },
    { name: '스크랩-전기로 평균', v: 0.69 },
  ];
  return (
    <>
      <Sec note="조강 1t당 CO₂, 직접배출 + 구매전력">공정별 배출량과 비교</Sec>
      <HBars rows={rows} fmt={(v) => `${num(v, 2)}t`} w={22} />
      <p class="sub">비교값은 세계철강협회(worldsteel) 2024년 실적입니다. 집계 경계가 게임과 완전히 같지는 않습니다.</p>
      <table class="t" style={{ marginTop: '.7rem' }}>
        <tbody>
          <tr>
            <td>직접배출 (Scope 1)</td>
            <td class="r n">{num(direct)}t/일</td>
          </tr>
          <tr>
            <td>구매전력 (Scope 2)</td>
            <td class="r n">{num(e.co2s2)}t/일</td>
          </tr>
          {e.captured > 1 && (
            <tr>
              <td>포집·저장한 양</td>
              <td class="r n">−{num(e.captured)}t/일</td>
            </tr>
          )}
          <tr>
            <td>천연가스 사용분</td>
            <td class="r n">{num(e.ng * NG_CO2)}t/일</td>
          </tr>
          <tr>
            <td data-tip="정부가 공짜로 나눠 주는 배출권. 이만큼은 비용이 들지 않습니다.">무상할당</td>
            <td class="r n">조강 1t당 {num(sim.freeAlloc(), 2)}t{s.carbon.cut ? `, 해마다 ${pct(s.carbon.cut)} 감소` : ''}</td>
          </tr>
          <tr>
            <td>배출권 가격</td>
            <td class="r n">{num(s.carbon.price, 2)}만원/t</td>
          </tr>
          <tr class="sum">
            <td>{net >= 0 ? '탄소비용' : '남는 배출권 판매'}</td>
            <td class={`r n ${net > 0 ? 'bad' : 'good'}`}>
              조강 1t당 {num(Math.abs(net) * s.carbon.price * (net < 0 ? 0.7 : 1), 2)}만원 ({won((Math.abs(net) * crude * 30 * s.carbon.price * (net < 0 ? 0.7 : 1)) / 10000, 1)}/월)
            </td>
          </tr>
        </tbody>
      </table>
      <Sec>CO₂ 원단위 추이</Sec>
      <Line
        series={[{ name: 'CO₂ 원단위', color: '#257de0', data: ms.map((m) => (m.crude > 500 ? m.co2 / m.crude : 0)) }]}
        label={(i) => {
          const k = base + ms[i].m;
          return `${String(Math.floor(k / 12)).slice(2)}.${String((k % 12) + 1).padStart(2, '0')}`;
        }}
        h={150}
        fmt={(v) => `${num(v, 2)}t/t`}
        axis={(v) => num(v, 1)}
        zero
        refs={[{ v: 2.34, name: '고로-전로 평균' }]}
      />
      <p style={{ marginTop: '.5rem' }}>
        <WikiLink id="co2">CO₂는 왜 나오고 어떻게 줄이나</WikiLink> <span class="sub">누적 배출 {num(s.totals.co2 / 10000, 1)}만t{s.totals.crude > 1000 ? `, 평균 ${num(s.totals.co2 / s.totals.crude, 2)}t/t` : ''}, 방산 비중 {pct(e.bfg + e.cog + e.ldg > 1 ? e.flare / (e.bfg + e.cog + e.ldg) : 0)}</span>
      </p>
    </>
  );
}
