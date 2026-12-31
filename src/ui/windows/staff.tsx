// 인력·평점 창
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { WAGE_YEAR } from '../../sim/econ';
import { greenScore, staffTotal } from '../../sim/rating';
import { num, won } from '../format';
import { Btn, Meter, Sec, WikiLink, Window, tone } from '../kit';

const KIND = [
  { id: 'mech', name: '정비팀', cost: 0.9, need: '정비센터', type: 'maint', desc: '한 팀(10명)이 고장 한 건을 맡습니다. 팀이 없으면 외주를 기다려야 해 오래 멈춥니다.' },
  { id: 'safety', name: '안전관리자', cost: 0.3, need: '안전보건센터', type: 'safety', desc: '인원 260명당 1명이 있어야 안전 평가가 오릅니다. 안전은 돌발상황 빈도를 줄입니다.' },
  { id: 'env', name: '환경관리자', cost: 0.3, need: '안전보건센터', type: 'safety', desc: '집진·살수·민원 대응으로 환경부하를 줄입니다.' },
  { id: 'res', name: '연구원', cost: 0.24, need: '기술연구소', type: 'rnd', desc: '연구 과제를 진행합니다.' },
] as const;

export function StaffWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const s = sim.s;
  const total = staffTotal(sim);
  const need = Math.max(1, Math.ceil(total / 260));
  const canteen = sim.list('canteen').filter((f) => f.state !== 'building').length;
  return (
    <Window w={w} title="인력">
      <p>
        전체 인원 <b class="n">{num(total)}</b>명. 조업인원은 설비를 지으면 자동으로 배치되고 1명에 연 {won(WAGE_YEAR, 1)}이 듭니다. 아래 인력만 직접 정하며, 비용에는 급여와 함께 교육·점검·시험에 쓰는 활동비가 들어 있습니다.
      </p>
      <div class="col" style={{ marginTop: '.7rem' }}>
        {KIND.map((k) => {
          const cap = sim.staffCap(k.id);
          const n = s.staff[k.id];
          return (
            <div key={k.id} class="note">
              <div class="row sp">
                <span>
                  <b>{k.name}</b>{' '}
                  <span class="sub">
                    1{k.id === 'mech' ? '팀' : '명'}당 월 {won(k.cost, 2)}
                    {k.id === 'safety' ? ` · 권장 ${need}명` : ''}
                  </span>
                </span>
                <span class="row">
                  <Btn cls="sm" disabled={n <= 0} onClick={() => sim.hire(k.id, -1)}>
                    −
                  </Btn>
                  <b class="n" style={{ minWidth: '3.4rem', textAlign: 'center' }}>
                    {n} / {cap}
                  </b>
                  <Btn cls="sm" id={`hire-${k.id}`} disabled={n >= cap} onClick={() => sim.hire(k.id, 1)}>
                    +
                  </Btn>
                </span>
              </div>
              <p class="sub">
                {k.desc}{' '}
                {cap === 0 && (
                  <button type="button" class="link" onClick={() => game.open('build', { tab: 'support', arg: k.type })}>
                    {k.need}가 필요합니다
                  </button>
                )}
              </p>
            </div>
          );
        })}
      </div>
      <Sec>평가</Sec>
      {(
        [
          ['안전', s.safeScore, 'safety', '안전관리자, 설비상태, 직원 사기로 정해집니다'],
          ['환경', s.envScore, 'env', '먼지·배가스·소음에서 거리와 녹지, 저감설비 효과를 뺀 값입니다'],
          ['직원 사기', s.morale, 'safety', `구내식당 ${canteen}곳이 ${num(Math.min(total, canteen * 450))}명을 맡고, 녹지 점수는 ${num(greenScore(sim))}점입니다`],
        ] as const
      ).map(([n, v, wiki, d]) => (
        <div key={n} style={{ marginBottom: '.5rem' }}>
          <div class="row">
            <span style={{ width: '5rem' }}>{n}</span>
            <div class="grow">
              <Meter v={v} max={100} tone={tone(v, 45, 62)} />
            </div>
            <b class="n">{num(v)}</b>
          </div>
          <p class="sub">
            {d}. <WikiLink id={wiki}>더 읽기</WikiLink>
          </p>
        </div>
      ))}
    </Window>
  );
}
