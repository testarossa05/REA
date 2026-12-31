// 공정흐름도: 원료에서 제품까지의 물질흐름을 한눈에 본다
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { bottleneck, limitText } from '../../sim/advice';
import { DEF } from '../../sim/facilities';
import { FLAT } from '../../sim/materials';
import type { Sim } from '../../sim/sim';
import type { FacType, Mat } from '../../sim/types';
import { num, pct } from '../format';
import { Meter, WikiLink, Window } from '../kit';
import { lamp } from './fac';

interface N {
  id: string;
  name: string;
  x: number;
  y: number;
  k: string;
  types: FacType[];
}
const K = { raw: '#8c4a35', iron: '#c2511c', steel: '#d79a22', roll: '#4d6a80', out: '#3f7350' };
const NW = 7.6;
const NH = 4.7;
const NODES: N[] = [
  { id: 'yard', name: '원료야드', x: 0, y: 12.6, k: K.raw, types: ['yard'] },
  { id: 'scrapyard', name: '스크랩야드', x: 0, y: 27.6, k: K.raw, types: ['scrapyard'] },
  { id: 'coke', name: '코크스공장', x: 10.9, y: 3.4, k: K.iron, types: ['coke'] },
  { id: 'sinter', name: '소결공장', x: 10.9, y: 12.6, k: K.iron, types: ['sinter'] },
  { id: 'dri', name: '환원로(DRI)', x: 10.9, y: 21.6, k: K.iron, types: ['dri'] },
  { id: 'bf', name: '고로', x: 21.8, y: 8, k: K.iron, types: ['bf1', 'bf2'] },
  { id: 'bof', name: '전로', x: 32.7, y: 8, k: K.steel, types: ['bof'] },
  { id: 'eaf', name: '전기로', x: 32.7, y: 24.6, k: K.steel, types: ['eaf'] },
  { id: 'lf', name: '정련 LF', x: 32.7, y: 14.6, k: K.steel, types: ['lf'] },
  { id: 'rh', name: '진공 RH', x: 32.7, y: 1.2, k: K.steel, types: ['rh'] },
  { id: 'ccm_s', name: '슬래브 연주', x: 43.6, y: 8, k: K.steel, types: ['ccm_s'] },
  { id: 'ccm_b', name: '빌릿 연주', x: 43.6, y: 24.6, k: K.steel, types: ['ccm_b'] },
  { id: 'hsm', name: '열간압연', x: 54.5, y: 8, k: K.roll, types: ['hsm'] },
  { id: 'plate', name: '후판', x: 54.5, y: 1.2, k: K.roll, types: ['plate'] },
  { id: 'barmill', name: '철근압연', x: 54.5, y: 24.6, k: K.roll, types: ['barmill'] },
  { id: 'crm', name: '냉간압연', x: 54.5, y: 14.8, k: K.roll, types: ['crm'] },
  { id: 'cgl', name: '용융도금', x: 54.5, y: 19.7, k: K.roll, types: ['cgl'] },
  { id: 'out', name: '제품창고', x: 65.4, y: 12.6, k: K.out, types: ['warehouse'] },
];
const AT = Object.fromEntries(NODES.map((n) => [n.id, n]));

function edges(sim: Sim) {
  const fl = sim.s.flows;
  const v = (k: string) => fl[k] ?? 0;
  const rate = (...t: FacType[]) => sim.list(...t).reduce((a, f) => a + f.rate, 0);
  const raw = (m: string) => v(`c:${m}`);
  const hsmIn = rate('hsm');
  const cr = rate('crm');
  const gl = rate('cgl');
  const bofScrap = sim.list('bof').reduce((a, f) => a + f.rate * (sim.rec.get(f.id)?.in.scrap ?? 0), 0);
  const bofSlab = Math.min(rate('bof'), rate('ccm_s'));
  const bofBillet = Math.min(rate('bof') - bofSlab, Math.max(0, rate('ccm_b') - rate('eaf')));
  const eafSlab = Math.max(0, rate('ccm_s') - bofSlab);
  return [
    { a: 'yard', b: 'sinter', q: raw('ore'), t: '분광' },
    { a: 'yard', b: 'coke', q: raw('coal'), t: '원료탄' },
    { a: 'yard', b: 'dri', q: raw('drpellet'), t: 'DR펠릿' },
    { a: 'coke', b: 'bf', q: raw('coke') - rate('sinter') * 0.05, t: '코크스' },
    { a: 'sinter', b: 'bf', q: raw('sinter'), t: '소결광' },
    { a: 'bf', b: 'bof', q: raw('hotmetal'), t: '용선' },
    { a: 'scrapyard', b: 'eaf', q: Math.max(0, raw('scrap') - bofScrap), t: '스크랩' },
    { a: 'dri', b: 'eaf', q: raw('dri'), t: 'DRI' },
    { a: 'scrapyard', b: 'bof', q: bofScrap, t: '' },
    { a: 'bof', b: 'ccm_s', q: bofSlab, t: '용강' },
    { a: 'bof', b: 'ccm_b', q: bofBillet > 60 ? bofBillet : 0, t: '' },
    { a: 'eaf', b: 'ccm_b', q: Math.min(rate('eaf'), rate('ccm_b')), t: '용강' },
    { a: 'eaf', b: 'ccm_s', q: Math.min(eafSlab, rate('eaf')), t: '' },
    { a: 'ccm_s', b: 'hsm', q: hsmIn, t: '슬래브' },
    { a: 'ccm_s', b: 'plate', q: rate('plate'), t: '' },
    { a: 'ccm_b', b: 'barmill', q: rate('barmill'), t: '빌릿' },
    { a: 'hsm', b: 'crm', q: cr, t: '' },
    { a: 'crm', b: 'cgl', q: gl, t: '' },
    { a: 'hsm', b: 'out', q: Math.max(0, hsmIn - cr), t: '열연' },
    { a: 'plate', b: 'out', q: rate('plate'), t: '후판' },
    { a: 'crm', b: 'out', q: Math.max(0, cr - gl), t: '냉연' },
    { a: 'cgl', b: 'out', q: gl, t: '도금' },
    { a: 'barmill', b: 'out', q: rate('barmill'), t: '철근' },
  ];
}

export function FlowWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const bn = bottleneck(sim);
  const E = edges(sim);
  const max = Math.max(4000, ...E.map((e) => e.q));
  const stockOf: Record<string, string> = {
    yard: `${num(sim.used('bulk') / 10000, 1)}만t 저장`,
    scrapyard: `${num(sim.stock('scrap'))}t 저장`,
    out: `${num(sim.used('product'))}t 저장`,
  };
  const wip: Record<string, string> = {
    coke: `코크스 재고 ${num(sim.stock('coke'))}t`,
    sinter: `소결광 재고 ${num(sim.stock('sinter'))}t`,
    bf: `용선 대기 ${num(sim.stock('hotmetal'))}t`,
    ccm_s: `슬래브 재고 ${num(FLAT.reduce((a, k) => a + sim.stock(`slab_${k}` as Mat), 0))}t`,
    ccm_b: `빌릿 재고 ${num(sim.stock('billet'))}t`,
  };
  return (
    <Window w={w} title="공정흐름도">
      {bn ? (
        <div class="note" style={{ marginBottom: '.7rem' }}>
          <b>{bn.text}</b> {bn.todo}. <WikiLink id="flow">병목이론 읽기</WikiLink>
        </div>
      ) : (
        <p class="sub" style={{ marginBottom: '.7rem' }}>
          선이 굵을수록 물량이 많습니다. 숫자는 최근 4일 평균(t/일)입니다. 설비를 누르면 그 자리로 이동합니다.
        </p>
      )}
      <div class="flow">
        <svg viewBox="0 0 73 38.5" aria-hidden="true">
          {E.map((e) => {
            const a = AT[e.a];
            const b = AT[e.b];
            const on = e.q > 20;
            const x1 = a.x + NW;
            const y1 = a.y + NH / 2;
            const x2 = b.x;
            const y2 = b.y + NH / 2;
            const down = a.x === b.x;
            // 전로로 가는 스크랩은 제선 공정 아래로 돌려 그려 겹치지 않게 한다
            const round = e.a === 'scrapyard' && e.b === 'bof';
            const p = round
              ? `M${x1} ${y1 + 0.9}H29.6Q31 ${y1 + 0.9} 31 ${y1 - 0.5}V${b.y + NH + 0.2}Q31 ${b.y + NH - 1.2} ${b.x} ${b.y + NH - 1.2}`
              : down ? `M${a.x + NW - 1} ${a.y + NH}L${b.x + NW - 1} ${b.y}` : `M${x1} ${y1}C${x1 + 1.3} ${y1} ${x2 - 1.3} ${y2} ${x2} ${y2}`;
            return <path key={e.a + e.b} d={p} fill="none" stroke={on ? '#f47230' : '#d9ceb3'} stroke-width={on ? 0.14 + (e.q / max) * 0.62 : 0.12} stroke-dasharray={on ? undefined : '.5 .4'} />;
          })}
        </svg>
        {E.filter((e) => e.q > 20 && e.t).map((e) => {
          const a = AT[e.a];
          const b = AT[e.b];
          return (
            <span
              key={e.a + e.b}
              class="n"
              style={{
                position: 'absolute',
                left: `${(a.x + NW + b.x) / 2}rem`,
                top: `${(a.y + b.y + NH) / 2}rem`,
                transform: 'translate(-50%,-50%)',
                background: 'var(--paper)',
                fontSize: '.85rem',
                lineHeight: 1.15,
                textAlign: 'center',
                padding: '0 .1rem',
              }}
            >
              {e.t}
              <br />
              {num(e.q)}
            </span>
          );
        })}
        {NODES.map((n) => {
          const fs = sim.list(...n.types);
          const rate = fs.reduce((a, f) => a + f.rate, 0);
          const cap = fs.reduce((a, f) => a + (f.state === 'building' ? 0 : (sim.rec.get(f.id)?.cap ?? DEF[f.type].cap)), 0);
          const f = fs[0];
          const store = stockOf[n.id];
          return (
            <button
              key={n.id}
              class={`node bev ${fs.length ? '' : 'off'}`}
              style={{ left: `${n.x}rem`, top: `${n.y}rem`, width: `${NW}rem`, height: `${NH}rem`, '--k': n.k } as never}
              data-tip={fs.length ? `${fs.map((k) => `${sim.nameOf(k)}: ${limitText(sim, k)}`).join('\n')}${wip[n.id] ? `\n${wip[n.id]}` : ''}` : '아직 짓지 않은 공정입니다'}
              onClick={() => {
                if (f) {
                  game.openFac(f.id);
                  game.scene.focusFac(f.id, 8);
                } else {
                  game.open('build', { tab: DEF[n.types[0]].cat, arg: n.types[0] });
                }
              }}
            >
              <b>
                {f && <i class="dot" style={{ background: lamp(f) }} />} {n.name}
                {fs.length > 1 ? ` ×${fs.length}` : ''}
              </b>
              {!fs.length ? (
                <div class="v">미건설</div>
              ) : store ? (
                <div class="v n">{store}</div>
              ) : (
                <>
                  <div class="v n">
                    {num(rate)} <span class="sub">t/일</span>
                  </div>
                  <Meter v={cap > 0 ? rate / cap : 0} tone="c1" tip={`능력 대비 ${pct(cap > 0 ? rate / cap : 0)}`} />
                </>
              )}
            </button>
          );
        })}
        <Summary sim={sim} />
      </div>
    </Window>
  );
}

/** 아래쪽 요약: 조강 1t에 든 원료·에너지·배출 */
function Summary({ sim }: { sim: Sim }) {
  const fl = sim.s.flows;
  const crude = fl.crude ?? 0;
  const per = (m: string) => (crude > 50 ? ((fl[`c:${m}`] ?? 0) / crude) * 1000 : 0);
  const en = sim.s.en;
  const rows = [
    ['철광석·펠릿', per('ore') + per('pellet') + per('drpellet'), 'kg'],
    ['석탄(원료탄·PCI)', per('coal') + per('pci'), 'kg'],
    ['철스크랩', per('scrap'), 'kg'],
    ['부원료', per('flux'), 'kg'],
    ['전력', crude > 50 ? (en.demand * 24000) / crude : 0, 'kWh'],
    ['산소', crude > 50 ? (en.o2 * 1000) / crude : 0, 'Nm³'],
    ['CO₂ 배출', crude > 50 ? (en.co2 / crude) * 1000 : 0, 'kg'],
  ] as const;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, borderTop: '1px solid var(--line)', paddingTop: '.5rem' }}>
      <b>조강 1t을 만드는 데 들어간 양</b> <span class="sub">(현재 조강생산 {num(crude)} t/일)</span>
      <div class="row wrap" style={{ gap: '.2rem 1.7rem', marginTop: '.15rem' }}>
        {rows.map(([n, v, u]) => (
          <span key={n}>
            {n}{' '}
            <b class="n">
              {num(v)}
              {u}
            </b>
          </span>
        ))}
      </div>
    </div>
  );
}
