// 강종계획·품질 창
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { specTable } from '../../sim/advice';
import { FAMILIES, FAMILY } from '../../sim/materials';
import type { Family } from '../../sim/types';
import { Seg } from '../charts';
import { num, pct } from '../format';
import { Btn, Sec, Slider, WikiLink, Window } from '../kit';

export function PlanWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const s = sim.s;
  const share = sim.planShare();
  return (
    <Window
      w={w}
      title="강종계획·품질"
      tabs={[
        { id: 'plan', name: '생산계획' },
        { id: 'spec', name: '성분과 규격' },
      ]}
    >
      {w.tab === 'plan' ? (
        <>
          <div class="row">
            <Btn on={s.plan.auto} onClick={() => (s.plan.auto = true)}>
              자동
            </Btn>
            <Btn
              on={!s.plan.auto}
              onClick={() => {
                // 지금 비중에서 이어서 조절하도록 값을 옮긴다
                if (s.plan.auto) for (const k of FAMILIES) s.plan.share[k] = Math.round(share[k] * 100);
                s.plan.auto = false;
              }}
            >
              직접 정하기
            </Btn>
            <span class="sub">{s.plan.auto ? '계약 물량과 납기에 맞춰 고급강 비중을 정하고, 나머지는 범용강으로 채웁니다.' : '슬라이더 값의 비율대로 용강을 나눕니다.'}</span>
          </div>
          <Sec>지금 적용되는 비중</Sec>
          <Seg fmt={(v) => pct(v)} parts={FAMILIES.map((k) => ({ name: FAMILY[k].name, v: share[k], color: FAMILY[k].color }))} />
          <table class="t" style={{ marginTop: '.8rem' }}>
            <thead>
              <tr>
                <th>강종</th>
                <th>용도</th>
                <th>필요한 정련</th>
                <th style={{ width: '13rem' }}>비중</th>
              </tr>
            </thead>
            <tbody>
              {FAMILIES.map((k: Family) => {
                const why = sim.feasible(k);
                const f = FAMILY[k];
                return (
                  <tr key={k}>
                    <td>
                      <i class="dot" style={{ background: f.color }} /> <b>{f.name}</b>
                    </td>
                    <td class="sub">{f.use}</td>
                    <td>{f.needRH && f.needLF ? 'LF + RH' : f.needRH ? 'RH' : f.needLF ? 'LF' : '필수 아님'}</td>
                    <td>
                      {why ? (
                        <span class="sub">{why}</span>
                      ) : s.plan.auto ? (
                        <b class="n">{pct(share[k])}</b>
                      ) : (
                        <div class="row">
                          <Slider id={`share-${k}`} label={`${f.name} 비중`} v={s.plan.share[k]} min={0} max={100} step={5} onInput={(v) => (s.plan.share[k] = v)} />
                          <span class="n" style={{ width: '3rem' }}>
                            {pct(share[k])}
                          </span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p style={{ marginTop: '.6rem' }}>
            고급강은 값이 비싸지만 정련시간이 길고, 시장이 작아 주문 없이 많이 만들면 헐값에 팔리거나 재고로 쌓입니다. <WikiLink id="quality">강종과 품질 읽기</WikiLink>
          </p>
        </>
      ) : (
        <Spec />
      )}
    </Window>
  );
}

const EL: { k: 'C' | 'P' | 'S' | 'Cu' | 'N' | 'H'; name: string; d: number }[] = [
  { k: 'C', name: 'C %', d: 4 },
  { k: 'P', name: 'P %', d: 4 },
  { k: 'S', name: 'S %', d: 4 },
  { k: 'Cu', name: 'Cu %', d: 3 },
  { k: 'N', name: 'N ppm', d: 0 },
  { k: 'H', name: 'H ppm', d: 1 },
];

function Spec() {
  const sim = game.sim!;
  const rows = specTable(sim);
  return (
    <>
      <p class="sub">주편(슬래브·빌릿)의 평균 성분입니다. 지금 만들지 않는 강종은 현재 조업조건으로 만들었을 때의 예상 성분을 보여 줍니다. 상한을 넘으면 붉게 표시하며, 그 상태로는 계약 물량을 출하할 수 없습니다.</p>
      <table class="t" style={{ marginTop: '.5rem' }}>
        <thead>
          <tr>
            <th>강종</th>
            {EL.map((e) => (
              <th key={e.k} class="r">
                {e.name}
              </th>
            ))}
            <th class="r">품질</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.k}>
              <td>
                <i class="dot" style={{ background: r.info.color }} /> <b>{r.info.name}</b>
                {!r.has && <div class="sub">{r.plan ? '예상 성분' : sim.feasible(r.k) || '용강 없음'}</div>}
              </td>
              {EL.map((e) => {
                const lim = r.info.spec[e.k];
                const v = r.attr[e.k];
                const show = r.has || r.plan;
                const bad = show && lim !== undefined && v !== undefined && v > lim * 1.0001;
                return (
                  <td key={e.k} class="r n">
                    <div class={bad ? 'bad' : ''}>{show && v !== undefined ? <b>{num(v, e.d)}</b> : '-'}</div>
                    <div class="sub">{lim !== undefined ? `≤ ${num(lim, e.d > 3 ? 3 : e.d)}` : ''}</div>
                  </td>
                );
              })}
              <td class="r n">{r.has ? num(r.attr.q ?? 0) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Sec>어느 공정이 잡나</Sec>
      <table class="t">
        <tbody>
          <tr>
            <td>
              <b>인(P)</b>
            </td>
            <td>전로에서 산화 정련으로 잡습니다. 온도가 낮고 생석회가 많을수록 잘 빠집니다.</td>
          </tr>
          <tr>
            <td>
              <b>황(S)</b>
            </td>
            <td>용선예비처리와 LF의 환원성 슬래그로 잡습니다. 전로에서는 거의 줄지 않습니다.</td>
          </tr>
          <tr>
            <td>
              <b>구리(Cu)</b>
            </td>
            <td>정련으로 없앨 수 없습니다. 스크랩 등급을 올리거나 용선·DRI로 희석합니다.</td>
          </tr>
          <tr>
            <td>
              <b>질소(N)</b>
            </td>
            <td>전기로 아크가 공기를 끌어들여 늘어납니다. CO 기포가 많은 조업과 RH로 줄입니다.</td>
          </tr>
          <tr>
            <td>
              <b>탄소·수소(C·H)</b>
            </td>
            <td>극저탄소와 저수소는 진공(RH)에서만 만들 수 있습니다.</td>
          </tr>
        </tbody>
      </table>
    </>
  );
}
