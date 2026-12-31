// 건설 창: 공정 순서대로 나눈 설비 목록
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { CATEGORIES, DEF, DEFS } from '../../sim/facilities';
import { TECH } from '../../sim/techs';
import type { FacType } from '../../sim/types';
import { num, won } from '../format';
import { Icon } from '../icons';
import { Btn, Check, WikiLink, Window } from '../kit';

export const WIKI_OF: Partial<Record<FacType, string>> = {
  port: 'flow',
  yard: 'flow',
  scrapyard: 'eaf',
  warehouse: 'flow',
  sinter: 'sinter',
  coke: 'coke',
  bf1: 'bf',
  bf2: 'bf',
  dri: 'dri',
  bof: 'bof',
  eaf: 'eaf',
  lf: 'lf',
  rh: 'rh',
  ccm_b: 'ccm',
  ccm_s: 'ccm',
  barmill: 'barmill',
  hsm: 'hsm',
  plate: 'plate',
  crm: 'crm',
  cgl: 'cgl',
  substation: 'energy',
  asu: 'energy',
  power: 'energy',
  electrolyser: 'h2',
  ccus: 'co2',
  rnd: 'digital',
  maint: 'maint',
  safety: 'safety',
  office: 'contract',
};

export function BuildWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const cat = CATEGORIES.find((c) => c.id === w.tab) ?? CATEGORIES[0];
  const list = DEFS.filter((d) => d.cat === cat.id);
  const cur = game.tool.kind === 'build' ? game.tool.type : (w.arg as FacType) || null;
  const d = cur ? DEF[cur] : null;
  return (
    <Window w={w} title="건설" tabs={CATEGORIES.map((c) => ({ id: c.id, name: c.name, icon: c.id }))}>
      <div class="row sp" style={{ marginBottom: '.6rem' }}>
        <span class="sub">{cat.hint}</span>
        <Check v={game.prefs.autoRoad} onChange={(v) => game.setPref('autoRoad', v)}>
          도로 자동 연결
        </Check>
      </div>
      <div class="cards">
        {list.map((k) => {
          const lock = k.tech && !sim.tech(k.tech);
          const poor = !lock && !sim.canAfford(k.cost);
          const n = sim.list(k.id).length;
          return (
            <button
              key={k.id}
              class={`card bev ${game.tool.kind === 'build' && cur === k.id ? 'on' : ''} ${lock ? 'lock' : ''}`}
              data-id={`build-${k.id}`}
              onClick={() => {
                w.arg = k.id;
                if (lock) game.say('warn', `먼저 「${TECH[k.tech!].name}」 기술을 연구해야 합니다`);
                else game.startBuild(k.id);
                game.emit();
              }}
            >
              <img src={game.scene.thumb(k.id)} alt="" draggable={false} />
              <b>{k.name}</b>
              <span class={poor ? 'bad' : ''}>
                {lock ? `연구 필요: ${TECH[k.tech!].name}` : won(k.cost, k.cost < 10 ? 1 : 0)}
                {n > 0 && k.cat !== 'scenery' ? ` · 보유 ${n}` : ''}
              </span>
            </button>
          );
        })}
      </div>
      {d && d.cat === cat.id && (
        <div class="note" style={{ marginTop: '.8rem' }}>
          <div class="row sp">
            <b>{d.name}</b>
            {WIKI_OF[d.id] && <WikiLink id={WIKI_OF[d.id]!}>백과에서 원리 보기</WikiLink>}
          </div>
          <p>{d.desc}</p>
          {d.cat !== 'scenery' && (
            <p class="sub">
              {d.cap ? `능력 ${num(d.cap)} ${d.capUnit} · ` : ''}크기 {d.size[0]}×{d.size[1]}칸 · 공사 {d.days}일 · 고정비 {num(d.fixed * 30, 1)}억원/월 · 인원 {d.staff}명
            </p>
          )}
          {game.tool.kind === 'build' && (
            <p class="sub">
              지도에서 자리를 클릭하세요. <b>R</b> 회전, <b>Esc</b> 취소, <b>Shift+클릭</b> 연속 건설
            </p>
          )}
        </div>
      )}
      <div class="row" style={{ marginTop: '.8rem' }}>
        <Btn icon="road" on={game.tool.kind === 'road'} onClick={() => game.setTool(game.tool.kind === 'road' ? { kind: 'none' } : { kind: 'road' })}>
          도로·구내철도 놓기
        </Btn>
        <Btn icon="doze" on={game.tool.kind === 'doze'} onClick={() => game.setTool(game.tool.kind === 'doze' ? { kind: 'none' } : { kind: 'doze' })}>
          철거
        </Btn>
        {d && (
          <Btn cls="sm" onClick={() => game.rotateTool()} disabled={game.tool.kind !== 'build' || game.tool.type === 'port'}>
            회전 (R)
          </Btn>
        )}
        <span class="grow" />
        <Icon id="finance" size="1.3rem" />
        <span class="n">쓸 수 있는 돈 {won(sim.buyingPower)}</span>
      </div>
    </Window>
  );
}
