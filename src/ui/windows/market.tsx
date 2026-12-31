// 시장 창: 가격 추이, 스프레드, 스팟 판매 설정
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { HIST_STEP, PREM_FROM, SCRAP_POOL, passThrough, priceName, unitOf } from '../../sim/market';
import { DEPTH, PRODUCTS, SEMI_SALE } from '../../sim/materials';
import type { Sim } from '../../sim/sim';
import { dateOf } from '../../sim/state';
import type { Mat } from '../../sim/types';
import { HBars, Line, Spark } from '../charts';
import { num, pct, signed } from '../format';
import { Check, Sec, WikiLink, Window } from '../kit';

const RAW = ['ore', 'pellet', 'coal', 'pci', 'scrap', 'alloy', 'zinc', 'power', 'gas', 'co2'];
const dec = (id: string) => (id === 'gas' || id === 'co2' ? 2 : 1);

function change(h: number[] | undefined, days: number) {
  if (!h || h.length < 2) return 0;
  const k = Math.min(h.length - 1, Math.round(days / HIST_STEP));
  return h[h.length - 1] / h[h.length - 1 - k] - 1;
}

export function MarketWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const M = sim.s.market;
  const ids = w.tab === 'raw' ? RAW : w.tab === 'semi' ? (SEMI_SALE as string[]) : (PRODUCTS as string[]);
  const cur = ids.includes(w.arg) ? w.arg : ids[w.tab === 'steel' ? 1 : 0];
  const h = M.hist[cur] ?? [];
  const last = sim.s.t;
  const label = (i: number) => {
    const d = dateOf(sim.s, last - (h.length - 1 - i) * HIST_STEP);
    return `${String(d.y).slice(2)}.${String(d.m).padStart(2, '0')}`;
  };
  return (
    <Window
      w={w}
      title="시장"
      tabs={[
        { id: 'steel', name: '철강제품' },
        { id: 'semi', name: '반제품' },
        { id: 'raw', name: '원료·에너지' },
        { id: 'spread', name: '스프레드' },
      ]}
    >
      {w.tab === 'spread' ? (
        <Spread sim={sim} />
      ) : (
        <>
          <div class="row sp">
            <b style={{ fontSize: '1.15rem' }}>{priceName(cur)}</b>
            <span class="n">
              <b style={{ fontSize: '1.25rem' }}>{num(M.price[cur], dec(cur))}</b> {unitOf(cur)}
            </span>
          </div>
          <Line series={[{ name: priceName(cur), color: '#257de0', data: h }]} label={label} h={w.tab === 'steel' ? 118 : 170} fmt={(v) => `${num(v, dec(cur))}${unitOf(cur)}`} axis={(v) => num(v, dec(cur) === 2 ? 1 : 0)} table />
          <p class="sub" style={{ margin: '.3rem 0 .6rem' }}>
            {M.cycle > 0.45 ? '지금은 호황 국면입니다.' : M.cycle < -0.45 ? '지금은 불황 국면입니다.' : '경기는 평년 수준입니다.'} 철강 가격은 약 4년 주기로 오르내리고, 원료 가격이 그 뒤를 따릅니다. <WikiLink id="market">가격을 읽는 법</WikiLink>
          </p>
          <table class="t">
            <thead>
              <tr>
                <th>품목</th>
                <th class="r">현재가</th>
                <th class="r">30일</th>
                <th class="r">1년</th>
                <th>추이</th>
                {w.tab !== 'raw' && <th class="r">재고</th>}
                {w.tab !== 'raw' && <th class="r">판매</th>}
                {w.tab !== 'raw' && <th>스팟 판매</th>}
              </tr>
            </thead>
            <tbody>
              {ids.map((id) => {
                const a = change(M.hist[id], 30);
                const b = change(M.hist[id], 365);
                const glut = M.glut[id] ?? 0;
                return (
                  <tr key={id} class={`pick ${id === cur ? 'sel' : ''}`} onClick={() => ((w.arg = id), game.emit())}>
                    <td>
                      {priceName(id)}
                      {glut > 0.02 && (
                        <span class="chip y" style={{ marginLeft: '.4rem' }} data-tip={`스팟 시장의 하루 소화능력은 약 ${num(DEPTH[id])}t입니다. 이보다 많이 팔아 내 판매가격이 ${pct(glut)} 밀렸습니다.`}>
                          공급과잉 −{pct(glut)}
                        </span>
                      )}
                      {glut < -0.01 && (
                        <span class="chip y" style={{ marginLeft: '.4rem' }} data-tip={`하루 약 ${num(SCRAP_POOL)}t을 넘게 쓰면 국내 물량이 달려 값이 오릅니다. 지금 내 수요 때문에 ${pct(-glut)} 비싸졌습니다.`}>
                          내 수요로 +{pct(-glut)}
                        </span>
                      )}
                    </td>
                    <td class="r n">{num(M.price[id], dec(id))}</td>
                    <td class="r n">{signed(a * 100, 1)}%</td>
                    <td class="r n">{signed(b * 100, 1)}%</td>
                    <td>
                      <Spark data={M.hist[id] ?? []} />
                    </td>
                    {w.tab !== 'raw' && <td class="r n">{num(sim.stock(id as Mat))}t</td>}
                    {w.tab !== 'raw' && <td class="r n">{num(sim.s.flows[`s:${id}`] ?? 0)}t/일</td>}
                    {w.tab !== 'raw' && (
                      <td onClick={(e) => e.stopPropagation()}>
                        <Check v={!!sim.s.autoSell[id]} onChange={(v) => (sim.s.autoSell[id] = v)}>
                          자동
                        </Check>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {w.tab !== 'raw' && (
            <p class="sub">
              자동 판매를 켜면 주문 출하 후 남는 물량과 다음 공정에 쓰고 남은 물량을 매일 스팟 시장에 팝니다. 규격이나 품질을 못 맞춘 고급강은 일반강 값에 팔리고, 제품창고가 75%를 넘게 차면 재고를 밀어내느라 값이 더 떨어집니다.
            </p>
          )}
          {w.tab === 'steel' && !!sim.s.carbon.pass && (
            <p class="sub">
              지금 철강값에는 고로 제철소의 탄소비용 가운데 톤당 약 {num(passThrough(sim), 1)}만원이 얹혀 있습니다. 내 제품은 원단위 {sim.intensity() < 9 ? `${num(sim.intensity(), 2)}t/t` : '집계 전이'}로 저탄소강 웃돈을{' '}
              {sim.s.carbon.bonus ? <b>톤당 {num(sim.s.carbon.bonus, 1)}만원 더 받습니다.</b> : `받지 못합니다. ${num(PREM_FROM, 1)}t/t 아래로 낮추면 붙습니다.`}
            </p>
          )}
        </>
      )}
    </Window>
  );
}

/** 제품가격에서 주원료비를 뺀 값. 원단위는 게임의 대표 조업조건을 쓴다. */
function Spread({ sim }: { sim: Sim }) {
  const p = (id: string) => sim.s.market.price[id];
  const bf = p('ore') * 1.35 + p('pellet') * 0.2 + p('coal') * 0.6 + p('pci') * 0.12 + p('scrap') * 0.15;
  const eaf = p('scrap') * 1.13;
  const rows = [
    { name: '도금코일(차체용)', v: p('gi_IF') - bf },
    { name: '후판(API)', v: p('plate_LP') - bf },
    { name: '냉연코일(차체용)', v: p('crc_IF') - bf },
    { name: '열연코일(API)', v: p('hrc_LP') - bf },
    { name: '후판(고강도)', v: p('plate_HS') - bf },
    { name: '열연코일(일반)', v: p('hrc_CQ') - bf },
    { name: '철근(전기로)', v: p('rebar') - eaf },
  ].sort((a, b) => b.v - a.v);
  return (
    <>
      <Sec note="제품가격 − 주원료비, 만원/t">스프레드</Sec>
      <HBars rows={rows} fmt={(v) => `${num(v, 1)}만원`} w={18} />
      <p style={{ marginTop: '.8rem' }}>
        지금 시세로 고로-전로 공정의 주원료비는 제품 1t당 약 <b class="n">{num(bf, 1)}만원</b>, 전기로 공정은 약 <b class="n">{num(eaf, 1)}만원</b>입니다.
      </p>
      <p class="sub">스프레드에서 에너지, 인건비, 정비, 감가상각을 내고 남는 것이 이익입니다. 고급강일수록 스프레드가 크지만 정련과 압연 조건이 까다롭습니다.</p>
      <Sec note="제품은 여럿이라도 범용재 가격이 전체를 끌고 갑니다">열연코일과 철스크랩</Sec>
      <Line
        series={[
          { name: '열연코일·일반', color: '#257de0', data: sim.s.market.hist.hrc_CQ ?? [] },
          { name: '철스크랩', color: '#f47230', data: sim.s.market.hist.scrap ?? [] },
        ]}
        label={(i) => {
          const n = (sim.s.market.hist.hrc_CQ ?? []).length;
          const d = dateOf(sim.s, sim.s.t - (n - 1 - i) * HIST_STEP);
          return `${String(d.y).slice(2)}.${String(d.m).padStart(2, '0')}`;
        }}
        h={160}
        fmt={(v) => `${num(v, 1)}만원/t`}
        axis={(v) => num(v)}
        zero
        table
      />
      <p style={{ marginTop: '.6rem' }}>
        <WikiLink id="market">가격과 스프레드 읽기</WikiLink>
      </p>
    </>
  );
}
