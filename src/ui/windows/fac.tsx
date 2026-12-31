// 설비 창: 개요, 조업, 단면도, 정비, 업그레이드
import { useState } from 'preact/hooks';
import { WIKI_OF } from '../../content/links';
import { itemOfFac, itemOfUp } from '../../content/portfolio';
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { limitText } from '../../sim/advice';
import { DEF, isProcess } from '../../sim/facilities';
import { FAMILY, MAT } from '../../sim/materials';
import { COEF, CRM_WIN, HSM_WIN, KPI, PLATE_WIN, has } from '../../sim/recipes';
import { STORAGE } from '../../sim/sim';
import type { Sim } from '../../sim/sim';
import { TECH } from '../../sim/techs';
import { emission } from '../../sim/rating';
import type { Facility, FlatFamily, Mat, ParamDef } from '../../sim/types';
import { DIAGRAMS, Diagram, diagramOf } from '../diagram/diagram';
import { num, pct, won } from '../format';
import { Btn, Meter, Sec, Slider, WikiLink, Window, tone } from '../kit';
import { Own } from '../own';
import { Spark } from '../charts';

/** 상태 점 색 */
export function lamp(f: Facility): string {
  if (f.state === 'broken' || !f.connected || f.limit === 'power') return '#dc3c3d';
  if (f.state !== 'run' || !f.enabled) return '#fbb315';
  if (f.limit.startsWith('in:') && f.util < 0.3) return '#fbb315';
  return f.util > 0.02 || DEF[f.type].cap === 0 ? '#0aac23' : '#9c927e';
}

export function FacWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const f = sim.fac(Number(w.arg));
  if (!f) {
    return (
      <Window w={w} title="설비">
        <p>철거된 설비입니다.</p>
      </Window>
    );
  }
  const d = DEF[f.type];
  const dia = diagramOf(f.type);
  const tabs = [{ id: 'main', name: '개요' }];
  if (d.params.length) tabs.push({ id: 'tune', name: '조업' });
  if (dia) tabs.push({ id: 'cut', name: '단면도' });
  if (isProcess(f.type) && !STORAGE.has(f.type)) tabs.push({ id: 'maint', name: '정비' });
  if (d.upgrades.length) tabs.push({ id: 'up', name: '업그레이드' });
  const tab = tabs.some((t) => t.id === w.tab) ? w.tab : 'main';
  w.tab = tab;
  return (
    <Window w={w} title={sim.nameOf(f)} tabs={tabs}>
      {tab === 'main' && <Main sim={sim} f={f} />}
      {tab === 'tune' && <Tune sim={sim} f={f} />}
      {tab === 'cut' && dia && (
        <div class="col">
          <Diagram id={dia} f={f} sim={sim} />
          <p class="sub">{DIAGRAMS[dia].note}</p>
        </div>
      )}
      {tab === 'maint' && <Maint sim={sim} f={f} />}
      {tab === 'up' && <Up sim={sim} f={f} />}
    </Window>
  );
}

export function KpiRow({ k, v }: { k: string; v: number }) {
  const d = KPI[k];
  if (!d || !Number.isFinite(v)) return null;
  const inn = !d.ref || (v >= d.ref[0] - 1e-9 && v <= d.ref[1] + 1e-9);
  return (
    <tr data-tip={d.help}>
      <td>{d.name}</td>
      <td class={`r n ${d.ref ? (inn ? 'good' : 'warn') : ''}`}>
        <b>{num(v, d.d)}</b> {d.unit}
      </td>
      <td class="r sub n">{d.ref ? `참고 ${num(d.ref[0], d.d)}~${num(d.ref[1], d.d)}` : ''}</td>
    </tr>
  );
}

function Main({ sim, f }: { sim: Sim; f: Facility }) {
  const d = DEF[f.type];
  const r = sim.rec.get(f.id);
  const cap = r?.cap ?? d.cap;
  const prod = isProcess(f.type) && !STORAGE.has(f.type) && d.cap > 0;
  const kp = Object.entries(f.kpi).filter(([k]) => KPI[k]);
  const e = emission(sim, f);
  return (
    <>
      <div class="row" style={{ alignItems: 'flex-start' }}>
        <img src={game.scene.thumb(f.type, f.upgrades)} alt="" style={{ width: '9.5rem', flex: 'none' }} />
        <div class="grow">
          <p>
            <i class="dot" style={{ background: lamp(f) }} /> <b>{limitText(sim, f)}</b>
          </p>
          <p class="sub">{d.desc}</p>
          <Own id={itemOfFac(f.type)} />
        </div>
      </div>
      {f.state === 'building' && <Meter v={1 - f.left / Math.max(1, d.days)} tone="c2" />}
      {prod && f.state !== 'building' && (
        <>
          <Sec note={`최근 60회 기록`}>생산</Sec>
          <div class="row">
            <div class="grow">
              <div class="row sp">
                <span>
                  <b class="n" style={{ fontSize: '1.35rem' }}>
                    {num(f.rate)}
                  </b>{' '}
                  {d.capUnit.replace('용강', '').replace('용선', '').replace('DRI', '').trim()}
                </span>
                <span class="sub n">
                  현재 조건의 능력 {num(cap)} · 가동률 {pct(f.util)}
                </span>
              </div>
              <Meter v={f.util} tone="c1" />
            </div>
            <Spark data={f.utilHist} />
          </div>
        </>
      )}
      {r && (Object.keys(r.in).length > 0 || Object.keys(r.out).length > 0) && f.state !== 'building' && (
        <table class="t" style={{ marginTop: '.6rem' }}>
          <thead>
            <tr>
              <th>들어가는 것</th>
              <th class="r">원단위</th>
              <th class="r">재고</th>
              <th>나오는 것</th>
              <th class="r">원단위</th>
            </tr>
          </thead>
          <tbody>
            {[...Array(Math.max(Object.keys(r.in).length, Object.keys(r.out).length))].map((_, i) => {
              const a = Object.keys(r.in)[i];
              const b = Object.keys(r.out)[i];
              return (
                <tr key={i}>
                  <td>{a ? MAT[a].name : ''}</td>
                  <td class="r n">{a ? `${num(r.in[a] * 1000)}kg/t` : ''}</td>
                  <td class={`r n ${a && f.limit === `in:${a}` ? 'bad' : ''}`}>{a ? `${num(sim.stock(a as Mat))}t` : ''}</td>
                  <td>{b ? MAT[b].name : ''}</td>
                  <td class="r n">{b ? `${num(r.out[b] * 1000)}kg/t` : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {f.type === 'yard' && <Stocks sim={sim} keys={['ore', 'pellet', 'drpellet', 'coal', 'pci']} store="bulk" />}
      {f.type === 'scrapyard' && <Stocks sim={sim} keys={['scrap']} store="scrap" />}
      {f.type === 'warehouse' && <Stocks sim={sim} keys={Object.keys(MAT).filter((m) => MAT[m].group === 'product')} store="product" />}
      {kp.length > 0 && (
        <>
          <Sec note="참고 범위는 실조업 대표값">조업 지표</Sec>
          <table class="t">
            <tbody>
              {kp.map(([k, v]) => (
                <KpiRow key={k} k={k} v={v} />
              ))}
            </tbody>
          </table>
        </>
      )}
      {e.dust + e.gas + e.noise > 0.1 && (
        <p class="sub" style={{ marginTop: '.6rem' }}>
          환경부하: 비산먼지 {num(e.dust, 1)}, SOx·NOx {num(e.gas, 1)}, 소음 {num(e.noise, 1)} (게임 지수)
        </p>
      )}
      <div class="row wrap" style={{ marginTop: '.9rem' }}>
        {prod && f.state !== 'building' && (
          <Btn icon="power" on={!f.enabled} onClick={() => (f.enabled = !f.enabled)} tip={f.type.startsWith('bf') ? '고로를 멈추면(휴풍) 노열이 식어 다시 올리는 데 시간이 걸립니다' : '가동을 멈추거나 다시 시작합니다'}>
            {f.enabled ? '가동 정지' : '가동 시작'}
          </Btn>
        )}
        {!f.connected && (
          <Btn
            cls="go"
            onClick={() => {
              const r2 = sim.autoRoad(f.id);
              game.say(r2.n ? 'good' : 'warn', r2.n ? `도로 ${r2.n}칸을 놓았습니다 (${won(r2.cost, 1)})` : r2.why);
            }}
          >
            도로 자동 연결
          </Btn>
        )}
        <Btn icon="goto" onClick={() => game.scene.focusFac(f.id, 7)}>
          위치로
        </Btn>
        {WIKI_OF[f.type] && (
          <Btn icon="book" onClick={() => game.openWiki(WIKI_OF[f.type]!)}>
            백과
          </Btn>
        )}
        {f.type === 'rnd' && <Btn onClick={() => game.open('research')}>연구 과제</Btn>}
        {(f.type === 'maint' || f.type === 'safety' || f.type === 'rnd') && <Btn onClick={() => game.open('staff')}>인력 배치</Btn>}
        <span class="grow" />
        <Btn icon="trash" onClick={() => game.askDemolish(f.id)}>
          철거
        </Btn>
      </div>
    </>
  );
}

function Stocks({ sim, keys, store }: { sim: Sim; keys: string[]; store: string }) {
  const cap = sim.capOf(store);
  const list = keys.filter((k) => sim.stock(k as Mat) > 0.5);
  return (
    <>
      <Sec note={`${num(sim.used(store))} / ${num(cap)}t`}>보관 중인 물량 (같은 저장시설 합산)</Sec>
      <Meter v={sim.used(store)} max={cap} tone={sim.used(store) > cap * 0.92 ? 'bad' : 'c1'} />
      <table class="t" style={{ marginTop: '.4rem' }}>
        <tbody>
          {list.map((k) => (
            <tr key={k}>
              <td>
                <i class="dot" style={{ background: MAT[k].color }} /> {MAT[k].name}
              </td>
              <td class="r n">{num(sim.stock(k as Mat))}t</td>
            </tr>
          ))}
          {!list.length && (
            <tr>
              <td class="sub">비어 있습니다</td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}

/** 강종별 권장 범위(작업표준) */
function band(f: Facility, p: ParamDef): [number, number] | undefined {
  const k = p.family as FlatFamily | undefined;
  if (k && f.type === 'hsm') return p.id.startsWith('fdt') ? HSM_WIN[k].fdt : HSM_WIN[k].ct;
  if (k && f.type === 'plate') {
    const s = PLATE_WIN[k as 'CQ' | 'HS' | 'LP'];
    return p.id.startsWith('fdt') ? s.fdt : (s.acc ?? undefined);
  }
  if (k && f.type === 'crm') {
    const s = CRM_WIN[k as 'CQ' | 'IF'];
    return p.id.startsWith('red') ? s.red : s.ann;
  }
  const fix: Record<string, [number, number]> = {
    'sinter.basicity': [1.8, 2.1],
    'sinter.breeze': [48, 54],
    'coke.time': [19, 24],
    'ccm_s.sh': [20, 30],
    'ccm_b.sh': [20, 30],
    'barmill.quench': [45, 70],
    'cgl.pot': [455, 465],
  };
  return fix[`${f.type}.${p.id}`];
}

function Tune({ sim, f }: { sim: Sim; f: Facility }) {
  const d = DEF[f.type];
  const fams = [...new Set(d.params.map((p) => p.family).filter(Boolean))] as FlatFamily[];
  const [fam, setFam] = useState<FlatFamily>(fams[0] ?? 'CQ');
  const auto = f.type === 'hsm' && has(f, 'l2');
  const show = d.params.filter((p) => !p.family || p.family === fam);
  const kp = Object.entries(f.kpi).filter(([k]) => KPI[k] && (!k.startsWith('mech_') || k === `mech_${fam}`));
  const r = sim.rec.get(f.id);
  return (
    <>
      {fams.length > 0 && (
        <div class="row" style={{ marginBottom: '.6rem' }}>
          <span class="sub">강종별 작업표준</span>
          {fams.map((k) => (
            <Btn key={k} cls="sm" on={fam === k} onClick={() => setFam(k)}>
              <i class="dot" style={{ background: FAMILY[k].color }} /> {FAMILY[k].name}
            </Btn>
          ))}
        </div>
      )}
      {auto && <p class="note g">Level-2 자동설정이 강종별 온도를 표준에 맞추고 있습니다. 아래 온도 슬라이더는 적용되지 않습니다.</p>}
      <div class="col">
        {show.map((p) => {
          const lock = p.needUpgrade && !has(f, p.needUpgrade) ? d.upgrades.find((u) => u.id === p.needUpgrade)?.name : '';
          const dec = p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0;
          return (
            <div key={p.id}>
              <div class="row sp">
                <b>{p.family ? p.name.split(' · ')[0] : p.name}</b>
                <span>
                  {lock ? (
                    <span class="sub">업그레이드 「{lock}」 필요</span>
                  ) : (
                    <b class="n" style={{ fontSize: '1.15rem' }}>
                      {num(f.params[p.id], dec)} {p.unit}
                    </b>
                  )}
                </span>
              </div>
              <Slider
                id={`p-${p.id}`}
                label={p.name}
                v={f.params[p.id]}
                min={p.min}
                max={p.max}
                step={p.step}
                band={band(f, p)}
                disabled={!!lock || (auto && !!p.family)}
                onInput={(v) => {
                  sim.setParam(f.id, p.id, v);
                  game.seen.add(`tune:${f.type}`);
                  game.seen.add(`tune:${f.type}.${p.id}`);
                }}
              />
              <p class="sub">{p.tip}</p>
            </div>
          );
        })}
      </div>
      <Sec note="조건을 바꾸면 바로 계산됩니다">예상 결과</Sec>
      <table class="t">
        <tbody>
          {r && DEF[f.type].cap > 0 && f.type !== 'lf' && f.type !== 'rh' && (
            <tr>
              <td>이 조건의 능력</td>
              <td class="r n">
                <b>{num(r.cap)}</b> {d.capUnit}
              </td>
              <td />
            </tr>
          )}
          {kp.map(([k, v]) => (
            <KpiRow key={k} k={k} v={v} />
          ))}
        </tbody>
      </table>
    </>
  );
}

const EVERY = [0, 60, 90, 120, 180, 270, 365];
function Maint({ sim, f }: { sim: Sim; f: Facility }) {
  const bf = f.type === 'bf1' || f.type === 'bf2';
  const stress = sim.rec.get(f.id)?.stress ?? 1;
  const calm = 1.25 - sim.s.morale / 260;
  // 시뮬레이션과 같은 식으로 앞으로 30일 고장확률을 계산한다
  const day = 0.0021 * Math.exp((80 - f.cond) / 14) * stress * (sim.tech('t_pdm') ? COEF.pdm : 1) * calm;
  const p30 = f.util > 0.02 ? 1 - Math.pow(1 - Math.min(1, day), 30) : 0;
  const busy = f.state !== 'run';
  return (
    <>
      <Sec note={`마지막 수리 후 ${num(f.sinceMaint)}일`}>설비 상태</Sec>
      <div class="row">
        <div class="grow">
          <Meter v={f.cond} max={100} tone={tone(f.cond, 50, 72)} />
        </div>
        <b class="n">{num(f.cond)}%</b>
      </div>
      <p class="sub">
        앞으로 30일 안에 고장 날 확률 <b class={p30 > 0.3 ? 'bad' : p30 > 0.15 ? 'warn' : 'good'}>{pct(p30)}</b>. 상태가 나쁠수록 능력과 품질도 떨어집니다.
        {stress > 1.05 && ` 지금 조업조건은 설비에 평소의 ${num(stress, 2)}배 부담을 줍니다.`}
      </p>
      <div class="row wrap" style={{ marginTop: '.6rem' }}>
        <Btn cls="go" disabled={busy} onClick={() => sim.startMaint(f.id)}>
          정기수리 실시
        </Btn>
        <span class="sub">
          {num(sim.maintDays(f), 1)}일 정지, {won(sim.maintCost(f), 1)}
        </span>
      </div>
      <label class="row" style={{ marginTop: '.6rem' }}>
        자동 정기수리 주기
        <select
          class="sel"
          value={String(f.maintEvery)}
          onChange={(e) => {
            f.maintEvery = Number((e.target as HTMLSelectElement).value);
            game.emit();
          }}
        >
          {EVERY.map((v) => (
            <option key={v} value={String(v)}>
              {v ? `${v}일마다` : '하지 않음'}
            </option>
          ))}
        </select>
      </label>
      {bf && (
        <>
          <Sec>노체 수명과 노열</Sec>
          <div class="row">
            <span style={{ width: '5.5rem' }}>노체 수명</span>
            <div class="grow">
              <Meter v={f.lining} max={100} tone={tone(f.lining, 15, 35)} />
            </div>
            <b class="n">{num(f.lining)}%</b>
          </div>
          <div class="row">
            <span style={{ width: '5.5rem' }}>노열</span>
            <div class="grow">
              <Meter v={f.heat} max={100} tone={tone(f.heat, 40, 75)} />
            </div>
            <b class="n">{num(f.heat)}%</b>
          </div>
          <p class="sub">내화벽돌은 조업하는 만큼 닳습니다. 수명이 다하면 노를 비우고 벽돌을 새로 쌓는 개수 공사가 필요합니다. 공사 중에는 용선이 끊기므로 슬래브를 미리 쌓아 두세요.</p>
          <div class="row" style={{ marginTop: '.5rem' }}>
            <Btn
              cls="no"
              disabled={f.state === 'building' || f.state === 'reline' || !sim.canAfford(sim.relineCost(f))}
              onClick={() => game.confirm('고로 개수 공사', `40일 동안 고로를 멈추고 ${won(sim.relineCost(f))}을 들여 내화물을 새로 쌓습니다. 하류 공정에 쓸 슬래브 재고가 충분한지 확인하세요.`, '개수 시작', () => sim.startReline(f.id), true)}
            >
              개수 공사
            </Btn>
            <span class="sub">40일, {won(sim.relineCost(f))}</span>
          </div>
        </>
      )}
      <p style={{ marginTop: '.8rem' }}>
        <WikiLink id="maint">설비관리와 예지보전 읽기</WikiLink>
      </p>
    </>
  );
}

function Up({ sim, f }: { sim: Sim; f: Facility }) {
  const d = DEF[f.type];
  return (
    <div class="col">
      {d.upgrades.map((u) => {
        const own = has(f, u.id);
        const now = f.upgrading?.id === u.id;
        const why = sim.upgradeWhy(f, u.id);
        const tech = u.tech && !sim.tech(u.tech) ? u.tech : '';
        return (
          <div key={u.id} class={`note ${own ? 'g' : ''}`}>
            <div class="row sp">
              <span class="row">
                <b>{u.name}</b>
                <Own id={itemOfUp(f.type, u.id)} />
              </span>
              <span class="sub n">{own ? '설치 완료' : now ? `공사 중 ${Math.ceil(f.upgrading!.left)}일` : `${won(u.cost)} · ${u.days}일`}</span>
            </div>
            <p>
              {u.desc}{' '}
              <button type="button" class="link" onClick={() => game.openItem(itemOfUp(f.type, u.id)!)}>
                효과 견주기
              </button>
            </p>
            {now && <Meter v={1 - f.upgrading!.left / u.days} tone="c2" />}
            {!own && !now && (
              <div class="row" style={{ marginTop: '.35rem' }}>
                <Btn cls="go sm" id={`up-${u.id}`} disabled={!!why} onClick={() => sim.upgrade(f.id, u.id) && game.say('info', `${u.name} 공사를 시작했습니다`, f.id)}>
                  설치
                </Btn>
                {why && <span class="sub">{why}</span>}
                {tech && (
                  <Btn cls="sm" onClick={() => game.open('research')}>
                    「{TECH[tech].name}」 연구하기
                  </Btn>
                )}
              </div>
            )}
          </div>
        );
      })}
      <p class="sub">공사 중에도 설비는 계속 가동합니다. 설치한 장치는 지도의 설비 모습에도 나타납니다.</p>
    </div>
  );
}

