// 연구 창: 기술 계통과 연구비 배분
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { itemsOfTech } from '../../content/portfolio';
import { RND_FUND } from '../../sim/sim';
import { TECH, TECHS, TECH_CATS } from '../../sim/techs';
import { num, won } from '../format';
import { Btn, Meter, WikiLink, Window } from '../kit';
import { Own } from '../own';

export function ResearchWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const s = sim.s;
  const now = s.techNow ? TECH[s.techNow] : null;
  const speed = s.staff.res * RND_FUND[s.techFund].speed;
  const cur = TECH[w.arg] ?? now ?? TECHS.find((t) => sim.canResearch(t.id)) ?? TECHS[0];
  const cost = s.staff.res * 0.008 + (now ? RND_FUND[s.techFund].cost : 0) * (s.staff.res / 10);
  const days = (id: string) => (speed > 0 ? Math.ceil((TECH[id].pts - (s.techPts[id] ?? 0)) / speed) : Infinity);
  return (
    <Window w={w} title="연구개발">
      <div class="row wrap sp" style={{ marginBottom: '.6rem' }}>
        <span>
          연구원 <b class="n">{s.staff.res}</b>명 · 하루 <b class="n">{num(speed, 1)}</b>점 · 월 {won(cost * 30, 1)}
        </span>
        <span class="row">
          연구비
          {RND_FUND.map((f, i) => (
            <Btn key={f.name} cls="sm" on={s.techFund === i} onClick={() => (s.techFund = i)}>
              {f.name}
            </Btn>
          ))}
          <Btn cls="sm" onClick={() => game.open('staff')}>
            연구원 채용
          </Btn>
        </span>
      </div>
      {!sim.has('rnd') && <p class="note b">기술연구소를 지어야 연구원을 뽑을 수 있습니다. 「건설 → 지원·후생」에 있습니다.</p>}
      {now ? (
        <div class="note" style={{ margin: '.5rem 0' }}>
          <div class="row sp">
            <b>연구 중: {now.name}</b>
            <span class="n">
              {num(s.techPts[now.id] ?? 0)} / {num(now.pts)}점{speed > 0 ? ` · 약 ${days(now.id)}일 남음` : ''}
            </span>
          </div>
          <Meter v={s.techPts[now.id] ?? 0} max={now.pts} tone="c2" />
        </div>
      ) : (
        sim.has('rnd') && <p class="note b">진행 중인 연구가 없습니다. 아래에서 과제를 고르세요.</p>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,minmax(0,1fr))', gap: '.6rem', marginTop: '.6rem' }}>
        {TECH_CATS.map((c) => (
          <div key={c.id}>
            <b class="sub">{c.name}</b>
            {TECHS.filter((t) => t.cat === c.id).map((t) => {
              const done = sim.tech(t.id);
              const ok = sim.canResearch(t.id);
              const run = s.techNow === t.id;
              return (
                <button
                  key={t.id}
                  data-id={`tech-${t.id}`}
                  class={`btn bev ${cur.id === t.id ? 'on' : ''}`}
                  style={{ display: 'block', width: '100%', textAlign: 'left', padding: '.25rem .5rem', marginTop: '.3rem', background: done ? '#dff2df' : run ? '#fdeec6' : ok ? undefined : 'transparent' }}
                  onClick={() => ((w.arg = t.id), game.emit())}
                >
                  <span style={{ display: 'block', lineHeight: 1.3 }}>{t.name}</span>
                  <span class="sub n">{done ? '완료' : run ? '연구 중' : ok ? `${num(t.pts)}점` : `선행: ${t.need.filter((n) => !sim.tech(n)).map((n) => TECH[n].name).join(', ')}`}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div class="note" style={{ marginTop: '.8rem' }}>
        <div class="row sp">
          <span class="row wrap">
            <b>{cur.name}</b>
            {itemsOfTech(cur.id).map((id) => (
              <Own key={id} id={id} />
            ))}
          </span>
          {cur.wiki && <WikiLink id={cur.wiki}>백과에서 원리 보기</WikiLink>}
        </div>
        <p>{cur.desc}</p>
        <div class="row" style={{ marginTop: '.4rem' }}>
          {sim.tech(cur.id) ? (
            <span class="good">이미 확보한 기술입니다</span>
          ) : (
            <Btn cls="go" id="research-go" disabled={!sim.canResearch(cur.id) || s.techNow === cur.id} onClick={() => ((s.techNow = cur.id), game.seen.add('research:go'))}>
              {s.techNow === cur.id ? '연구 중' : '이 과제 연구하기'}
            </Btn>
          )}
          {!sim.tech(cur.id) && (
            <span class="sub">
              필요 {num(cur.pts)}점{speed > 0 ? `, 지금 속도로 약 ${days(cur.id)}일` : ''}. 과제를 바꿔도 쌓인 점수는 남습니다.
            </span>
          )}
        </div>
      </div>
      <p class="sub" style={{ marginTop: '.5rem' }}>
        백과 글을 읽고 확인문제를 맞히거나 돌발상황에 잘 대처하면 현장 노하우로 연구점수가 더해집니다.
      </p>
    </Window>
  );
}
