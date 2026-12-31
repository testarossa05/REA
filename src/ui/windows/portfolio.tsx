// 제품 포트폴리오 창: 제품이 공정 어디에 들어가고 무엇을 바꾸는지 본다
import { useEffect, useRef, useState } from 'preact/hooks';
import { ITEM, ITEMS, STAGES, hostNames } from '../../content/portfolio';
import type { Item, StageId } from '../../content/portfolio';
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { decode, isUrl, products, readTable } from '../../game/products';
import type { Product } from '../../game/products';
import { CASES, effect } from '../../sim/effect';
import { DEF } from '../../sim/facilities';
import { has } from '../../sim/recipes';
import { FRAMED, KEPT } from '../../sim/save';
import type { Sim } from '../../sim/sim';
import { TECH } from '../../sim/techs';
import { josa, num, signed, won } from '../format';
import { Btn, Check, Sec, WikiLink, Window } from '../kit';
import { Own } from '../own';

export function PortfolioWin({ w }: { w: Win }) {
  return (
    <Window
      w={w}
      title="제품 포트폴리오"
      tabs={[
        { id: 'map', name: '공정별 보기' },
        { id: 'names', name: '제품명 넣기' },
      ]}
    >
      {w.tab === 'names' ? <Names key={products.rev} /> : <Line w={w} />}
    </Window>
  );
}

// ─────────────── 공정별 보기 ───────────────

/** 바로 앞 설비에 붙는 요소기술이면 한 칸 들여 보인다 */
const under = (n: number) => {
  const i = ITEMS[n];
  if (i.kind === '설비') return false;
  let k = n;
  while (k >= 0 && ITEMS[k].kind !== '설비') k--;
  return k >= 0 && ITEMS[k].stage === i.stage && ITEMS[k].hosts.some((h) => i.hosts.includes(h));
};
const ownIn = (s: StageId) => ITEMS.filter((i) => i.stage === s && products.of(i.id)).length + products.extras(s).length;

function Line({ w }: { w: Win }) {
  const sim = game.sim!;
  const [mineOnly, setOnly] = useState(false);
  const only = mineOnly && products.count > 0;
  const cur = ITEM[w.arg] ?? ITEM.bf;
  const stage = STAGES.find((s) => s.id === cur.stage)!;
  const all = ITEMS.filter((i) => i.stage === stage.id);
  const list = only ? all.filter((i) => products.of(i.id)) : all;
  const extra = products.extras(stage.id);
  const show = list.includes(cur) ? cur : list[0];
  return (
    <>
      <div class="line" role="tablist" aria-label="공정 단계">
        {STAGES.map((s) => {
          const n = ownIn(s.id);
          return (
            <button key={s.id} type="button" role="tab" aria-selected={s === stage} class={`${s === stage ? 'on' : ''} ${s.wide ? 'wide' : ''}`} data-id={`pf-stage-${s.id}`} onClick={() => game.openItem(ITEMS.find((i) => i.stage === s.id)!.id)}>
              <b>{s.name}</b>
              <small>{n ? `자사 제품 ${n}` : `${ITEMS.filter((i) => i.stage === s.id).length}종`}</small>
            </button>
          );
        })}
      </div>
      <div class="row sp" style={{ margin: '.5rem 0 .6rem' }}>
        <span class="sub">
          <b>{stage.name}</b> {stage.role}
        </span>
        {products.count > 0 ? (
          <Check v={only} onChange={setOnly}>
            자사 제품만
          </Check>
        ) : (
          <button type="button" class="link nw" onClick={() => game.setTab('portfolio', 'names')}>
            자사 제품명 넣기
          </button>
        )}
      </div>
      <div class="pf">
        <nav>
          {list.map((i) => {
            const sub = !only && under(ITEMS.indexOf(i));
            const at = place(sim, i);
            return (
              <button key={i.id} type="button" class={`${i === show ? 'on' : ''} ${sub ? 'sub1' : ''}`} data-id={`pf-${i.id}`} onClick={() => game.openItem(i.id)}>
                {!sub && <img src={game.scene.thumb(i.hosts[0], i.up ? [i.up] : [])} alt="" draggable={false} />}
                <span class="grow">
                  <Own id={i.id} plain />
                  <span class="nm">
                    {i.name}
                    {!sub && i.kind !== '설비' && <small> {i.kind}</small>}
                  </span>
                </span>
                <i class={`dot ${at.dot}`} data-tip={STATE[at.dot]} />
              </button>
            );
          })}
          {!list.length && !extra.length && <p class="sub" style={{ padding: '.6rem' }}>이 공정에는 등록한 자사 제품이 없습니다.</p>}
          {extra.length > 0 && <h3>게임에 없는 자사 제품</h3>}
          {extra.map((e, n) => (
            <div key={n} class="ex">
              <span class="own">{e.name}</span>
              {e.note && <p class="sub">{e.note}</p>}
              {e.url && <Page url={e.url} />}
            </div>
          ))}
          <p class="key">
            {(Object.keys(STATE) as Place['dot'][]).map((k) => (
              <span key={k}>
                <i class={`dot ${k}`} /> {STATE[k]}
              </span>
            ))}
          </p>
        </nav>
        {show ? <Detail key={`${show.id}${products.rev}`} sim={sim} i={show} /> : <div />}
      </div>
    </>
  );
}

const STATE = { on: '있음', can: '지금 도입 가능', no: '먼저 갖출 것이 있음' };
interface Place {
  dot: keyof typeof STATE;
  text: string;
  act?: [string, () => void];
}
/** 지금 돌리는 제철소에서 이 항목이 어떤 상태인지 */
function place(sim: Sim, i: Item): Place {
  const all = sim.list(...i.hosts);
  const lock = i.tech && !sim.tech(i.tech) ? i.tech : '';
  const study: Place['act'] = ['연구 창에서 보기', () => game.open('research', { arg: lock })];
  const build: Place['act'] = ['건설 창에서 보기', () => game.open('build', { tab: DEF[i.hosts[0]].cat, arg: i.hosts[0] })];
  if (i.kind === '설비') {
    if (all.length) return { dot: 'on', text: all.length > 1 ? `이 제철소에 ${all.length}곳 있습니다.` : '이 제철소에 있습니다.', act: ['설비 보기', () => game.openFac(all[0].id)] };
    if (lock) return { dot: 'no', text: `「${TECH[lock].name}」 기술을 확보하면 지을 수 있습니다.`, act: study };
    return { dot: 'can', text: '아직 없습니다. 지금 지을 수 있습니다.', act: build };
  }
  if (!i.up) {
    if (!lock) return { dot: 'on', text: '확보한 기술입니다. 제철소 전체에 적용되고 있습니다.' };
    return { dot: sim.canResearch(lock) ? 'can' : 'no', text: sim.canResearch(lock) ? '아직 없습니다. 지금 연구할 수 있습니다.' : `「${TECH[lock].need.filter((n) => !sim.tech(n)).map((n) => TECH[n].name).join(', ')}」 기술이 먼저 필요합니다.`, act: study };
  }
  const on = all.filter((f) => has(f, i.up!));
  if (on.length) return { dot: 'on', text: `붙일 수 있는 설비 ${all.length}곳 가운데 ${on.length}곳에 있습니다.`, act: ['설비 보기', () => game.openFac(on[0].id, 'up')] };
  const host = hostNames(i);
  if (!all.length) return { dot: 'no', text: `${host.includes(',') ? `${host} 가운데 하나가` : josa(host, '이/가')} 있어야 붙일 수 있습니다.`, act: build };
  if (lock) return { dot: 'no', text: `「${TECH[lock].name}」 기술을 확보하면 붙일 수 있습니다.`, act: study };
  return { dot: 'can', text: '아직 붙이지 않았습니다. 지금 설치할 수 있습니다.', act: ['업그레이드 열기', () => game.openFac(all[0].id, 'up')] };
}

const Page = ({ url }: { url: string }) => (
  <a class="link" href={url} target="_blank" rel="noopener noreferrer">
    제품 페이지
  </a>
);

function Detail({ sim, i }: { sim: Sim; i: Item }) {
  const at = place(sim, i);
  const rows = effect(i.id);
  const parts = i.kind === '설비' ? ITEMS.filter((k) => k.up && k.hosts.some((h) => i.hosts.includes(h))) : [];
  return (
    <article>
      <div class="row top">
        <img src={game.scene.thumb(i.hosts[0], i.up ? [i.up] : [])} alt="" draggable={false} />
        <div class="grow">
          <span class="sub">
            {i.kind}
            {i.up ? ` · 붙는 설비: ${hostNames(i)}` : ''}
          </span>
          <h1>{i.name}</h1>
          <Mine i={i} />
        </div>
      </div>
      <Sec note={i.wiki && <WikiLink id={i.wiki}>백과에서 원리 보기</WikiLink>}>공정에서 하는 일</Sec>
      <p>{i.desc}</p>
      {i.kind === '설비' && DEF[i.hosts[0]].cap > 0 && (
        <p class="sub">
          {i.hosts.map((h) => (
            <span key={h} style={{ display: 'block' }}>
              {i.hosts.length > 1 ? `${DEF[h].name.replace(/^.*\((.*)\)$/, '$1')}: ` : ''}능력 {num(DEF[h].cap)} {DEF[h].capUnit}, 게임 투자비 {won(DEF[h].cost)}
            </span>
          ))}
        </p>
      )}
      {rows.length > 0 && (
        <>
          <Sec note={CASES[i.id].when}>도입하면 달라지는 것</Sec>
          <table class="t">
            <thead>
              <tr>
                <th>지표</th>
                <th class="r">없을 때</th>
                <th class="r">있을 때</th>
                <th class="r">차이</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td class="r n">{num(r.a, r.d)}</td>
                  <td class="r n">
                    <b>{num(r.b, r.d)}</b> {r.unit}
                  </td>
                  <td class={`r n nw ${r.good > 0 ? 'good' : r.good < 0 ? 'warn' : 'sub'}`}>
                    {signed(r.b - r.a, r.d)}
                    {r.good > 0 ? ' 좋아짐' : r.good < 0 ? ' 부담' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p class="sub" style={{ marginTop: '.3rem' }}>게임의 공정식으로 계산한 값입니다. 특정 회사 제품의 성능이나 보증값이 아닙니다.</p>
        </>
      )}
      {parts.length > 0 && (
        <>
          <Sec>붙일 수 있는 요소기술</Sec>
          <div class="row wrap" style={{ gap: '.35rem' }}>
            {parts.map((k) => (
              <button key={k.id} type="button" class="btn bev sm" onClick={() => game.openItem(k.id)}>
                {products.of(k.id)?.name ?? k.name}
              </button>
            ))}
          </div>
        </>
      )}
      <Sec>지금 이 제철소에서는</Sec>
      <div class="row sp">
        <span>
          <i class={`dot ${at.dot}`} /> {at.text}
        </span>
        {at.act && (
          <Btn cls="sm" onClick={at.act[1]}>
            {at.act[0]}
          </Btn>
        )}
      </div>
    </article>
  );
}

/** 자사 제품 칸: 이름이 있으면 명판, 없으면 넣는 자리 */
function Mine({ i }: { i: Item }) {
  const p = products.of(i.id);
  const [edit, setEdit] = useState(false);
  if (edit) return <Edit i={i} p={p} done={() => setEdit(false)} />;
  return p ? (
    <div class="mine has">
      <b>{p.name}</b>
      {p.note && <p>{p.note}</p>}
      <div class="row">
        {p.url && <Page url={p.url} />}
        <button type="button" class="link" onClick={() => setEdit(true)}>
          고치기
        </button>
      </div>
    </div>
  ) : (
    <div class="mine row sp">
      <span class="sub">자사 제품명이 비어 있습니다</span>
      <Btn cls="sm" id="pf-edit" onClick={() => setEdit(true)}>
        제품명 넣기
      </Btn>
    </div>
  );
}

function Edit({ i, p, done }: { i: Item; p: Product | null; done: () => void }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current!.querySelector('input')!.focus(), []);
  const save = (e: Event) => {
    e.preventDefault();
    const f = new FormData(form.current!);
    const url = String(f.get('url')).trim();
    if (url && !isUrl(url)) return game.say('warn', '제품 페이지 주소는 https://로 시작해야 합니다');
    products.set(i.id, { name: String(f.get('name')), note: String(f.get('note')), url });
    done();
    game.emit();
  };
  return (
    <form ref={form} class="mine form" onSubmit={save}>
      <input class="fld" name="name" maxLength={60} placeholder="자사 제품명" aria-label="자사 제품명" defaultValue={p?.name} data-id="pf-name" />
      <input class="fld" name="note" maxLength={200} placeholder="한 줄 설명(선택)" aria-label="한 줄 설명" defaultValue={p?.note} />
      <input class="fld" name="url" maxLength={2000} placeholder="제품 페이지 https://…(선택)" aria-label="제품 페이지 주소" defaultValue={p?.url} />
      <div class="row">
        <button type="submit" class="btn bev go sm" data-id="pf-save">
          저장
        </button>
        <Btn cls="sm" onClick={done}>
          취소
        </Btn>
        {p && <span class="sub">이름을 비우고 저장하면 지워집니다</span>}
      </div>
    </form>
  );
}

// ─────────────── 제품명 넣기 ───────────────

/** 치는 동안에는 칸이 제 값을 지키고, 칸을 떠날 때 저장한다 */
function Field({ v, label, max, onSet, id }: { v: string; label: string; max: number; onSet: (v: string) => void; id?: string }) {
  const [t, set] = useState(v);
  return (
    <input
      class="fld"
      value={t}
      maxLength={max}
      aria-label={label}
      data-id={id}
      onInput={(e) => set(e.currentTarget.value)}
      onChange={(e) => onSet(e.currentTarget.value)}
      onKeyDown={(e) => e.key === 'Enter' && !e.isComposing && e.currentTarget.blur()}
    />
  );
}

function Names() {
  const file = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<StageId>('iron');
  const [name, setName] = useState('');
  const { names, extra } = products.book;
  const load = async (f: File) => {
    try {
      const r = readTable(decode(await f.arrayBuffer()));
      if (!r.named && !r.extra) return game.say('warn', '채워진 자사 제품명이 없습니다. 표의 「자사 제품명」 칸을 채워 주세요');
      const more = r.extra ? `, 게임에 없는 제품 ${r.extra}개` : '';
      const skip = r.skipped.length ? `\n\n확인이 필요한 줄 ${r.skipped.length}개\n${r.skipped.slice(0, 6).join('\n')}${r.skipped.length > 6 ? '\n…' : ''}` : '';
      const old = products.count ? ` 지금 있는 제품명 ${products.count}개는 이 표의 내용으로 바뀝니다.` : '';
      game.confirm('제품명 불러오기', `제품명 ${r.named}개${more}를 읽었습니다.${old}${skip}`, '불러오기', () => {
        products.replace(r.book);
        game.say('good', `제품명 ${products.count}개를 넣었습니다`);
      });
    } catch (e) {
      game.say('bad', e instanceof DOMException ? '파일을 읽지 못했습니다. 엑셀에서 열려 있으면 닫고 다시 불러오세요' : (e as Error).message);
    }
  };
  const add = () => {
    if (!name.trim()) return;
    products.setExtra([...extra, { stage, name, note: '', url: '' }]);
    setName('');
  };
  return (
    <div class="col">
      <p>
        제품명을 넣으면 이 창과 함께 건설, 업그레이드, 연구, 백과 창과 지도 이름표에 나옵니다. {KEPT ? <b>이 PC에만 저장되고</b> : <b>여기에서는 닫으면 지워질 수 있으니 아래 단추로 표를 따로 보관하세요.</b>}
        {KEPT ? ' 게임 저장 파일에는 들어가지 않습니다.' : ' 게임 저장 파일에도 들어가지 않습니다.'}
      </p>
      <div class="row wrap">
        <Btn id="pf-export" onClick={() => void game.exportProducts()}>
          {FRAMED ? '엑셀에 붙일 표 복사' : '엑셀용 표 내보내기'}
        </Btn>
        <Btn id="pf-import" onClick={() => file.current?.click()}>
          채운 표 불러오기
        </Btn>
        <input
          ref={file}
          type="file"
          accept=".csv,.txt,.tsv,text/csv,text/plain"
          hidden
          data-id="pf-file"
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            if (f) void load(f);
            e.currentTarget.value = '';
          }}
        />
        <Btn disabled={!products.count} onClick={() => game.confirm('제품명 모두 지우기', `넣어 둔 제품명 ${products.count}개를 지웁니다. 되돌릴 수 없으니 필요하면 먼저 표로 내보내세요.`, '지우기', () => products.replace({}), true)}>
          모두 지우기
        </Btn>
        <span class="grow" />
        <span class="n">
          {ITEMS.length}종 가운데 <b>{Object.keys(names).length}</b>종 입력{extra.length ? `, 게임에 없는 제품 ${extra.length}개` : ''}
        </span>
      </div>
      <p class="sub">표는 쉼표로 나뉜 CSV입니다. 엑셀에서 「자사 제품명」 칸을 채워 CSV로 저장한 뒤 불러오세요. 아래 표에 바로 적어도 됩니다.</p>
      <table class="t names">
        <thead>
          <tr>
            <th>공정</th>
            <th>게임 이름</th>
            <th>자사 제품명</th>
            <th>한 줄 설명 (제품명을 넣으면 열립니다)</th>
          </tr>
        </thead>
        <tbody>
          {ITEMS.map((i, n) => (
            <tr key={i.id}>
              <td class="sub nw">{i.stage !== ITEMS[n - 1]?.stage ? STAGES.find((s) => s.id === i.stage)!.name : ''}</td>
              <td class={under(n) ? 'in' : ''}>{i.name}</td>
              <td>
                <Field v={names[i.id]?.name ?? ''} max={60} label={`${i.name} 자사 제품명`} id={`pf-in-${i.id}`} onSet={(v) => products.set(i.id, { name: v })} />
              </td>
              <td>{names[i.id] && <Field v={names[i.id].note} max={200} label={`${i.name} 한 줄 설명`} onSet={(v) => products.set(i.id, { note: v })} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div>
        <Sec note="공정 단계에만 붙습니다">게임에 없는 자사 제품</Sec>
        {extra.map((e, n) => (
          <div key={`${n}${e.name}`} class="row" style={{ padding: '.2rem 0' }}>
            <span class="chip">{STAGES.find((s) => s.id === e.stage)!.name}</span>
            <b>{e.name}</b>
            <span class="sub grow">{e.note}</span>
            <Btn cls="sm" onClick={() => products.setExtra(extra.filter((_, k) => k !== n))}>
              지우기
            </Btn>
          </div>
        ))}
        <div class="row" style={{ marginTop: '.4rem' }}>
          <select class="sel" aria-label="공정" value={stage} onChange={(e) => setStage(e.currentTarget.value as StageId)}>
            {STAGES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input class="fld grow" value={name} maxLength={60} placeholder="제품명" aria-label="게임에 없는 자사 제품명" onInput={(e) => setName(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && !e.isComposing && (add(), game.emit())} />
          <Btn cls="sm" disabled={!name.trim()} onClick={add}>
            추가
          </Btn>
        </div>
      </div>
    </div>
  );
}
