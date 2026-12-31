// 철강 백과 창
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { bonusResearch } from '../../content/incidents';
import { ITEM, itemsOfWiki } from '../../content/portfolio';
import { WIKI, WIKI_BY, WIKI_CATS } from '../../content/wiki';
import type { Article } from '../../content/wiki';
import { audio } from '../../audio/audio';
import { game } from '../../game/game';
import type { Win } from '../../game/game';
import { products } from '../../game/products';
import { Diagram } from '../diagram/diagram';
import { Btn, Window } from '../kit';
import { Own } from '../own';

/** 굵게(**), 링크([[id|글자]], [[https://…|글자]])만 해석한다 */
function inline(t: string): ComponentChildren[] {
  return t.split(/(\*\*.+?\*\*|\[\[.+?\]\])/g).map((p, i) => {
    if (p.startsWith('**')) return <b key={i}>{p.slice(2, -2)}</b>;
    if (p.startsWith('[[')) {
      const [id, name] = p.slice(2, -2).split('|');
      if (id.startsWith('https://'))
        return (
          <a key={i} class="link" href={id} target="_blank" rel="noopener noreferrer">
            {name ?? id}
          </a>
        );
      return (
        <button key={i} type="button" class="link" onClick={() => game.openWiki(id)}>
          {name ?? WIKI_BY[id]?.title ?? id}
        </button>
      );
    }
    return p;
  });
}

/** 줄 머리표(##, -, =, |)로 문단 종류를 구분하는 짧은 문법 */
export function Body({ text }: { text: string }) {
  const out: ComponentChildren[] = [];
  const lines = text.trim().split('\n');
  let i = 0;
  while (i < lines.length) {
    const l = lines[i].trim();
    if (!l) {
      i++;
      continue;
    }
    if (l.startsWith('## ')) out.push(<h2 key={i}>{l.slice(3)}</h2>);
    else if (l.startsWith('- ')) {
      const items: string[] = [];
      const k = i;
      while (i < lines.length && lines[i].trim().startsWith('- ')) items.push(lines[i++].trim().slice(2));
      out.push(
        <ul key={k}>
          {items.map((t, n) => (
            <li key={n}>{inline(t)}</li>
          ))}
        </ul>,
      );
      continue;
    } else if (l.startsWith('= ')) {
      const eq: string[] = [];
      const k = i;
      while (i < lines.length && lines[i].trim().startsWith('= ')) eq.push(lines[i++].trim().slice(2));
      out.push(
        <div key={k} class="eq">
          {eq.join('\n')}
        </div>,
      );
      continue;
    } else if (l.startsWith('|')) {
      const rows: string[][] = [];
      const k = i;
      while (i < lines.length && lines[i].trim().startsWith('|'))
        rows.push(
          lines[i++]
            .trim()
            .slice(1, -1)
            .split('|')
            .map((c) => c.trim()),
        );
      out.push(
        <table key={k} class="t" style={{ margin: '.5rem 0' }}>
          <thead>
            <tr>
              {rows[0].map((c, n) => (
                <th key={n}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(1).map((r, m) => (
              <tr key={m}>
                {r.map((c, n) => (
                  <td key={n}>{inline(c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    } else out.push(<p key={i}>{inline(l)}</p>);
    i++;
  }
  return <>{out}</>;
}

function Quiz({ a }: { a: Article }) {
  const [pick, setPick] = useState<number | null>(null);
  const q = a.quiz;
  if (!q) return null;
  const sim = game.sim!;
  const solved = !!sim.s.know[`quiz_${a.id}`];
  return (
    <div class={`note ${pick === null ? '' : pick === q.ok ? 'g' : 'b'}`} style={{ marginTop: '1.4rem' }}>
      <b>확인문제{solved ? ' (맞힘)' : ''}</b>
      <p>{q.q}</p>
      <div class="col" style={{ gap: '.3rem', marginTop: '.4rem' }}>
        {q.a.map((t, i) => (
          <button
            key={i}
            type="button"
            class={`btn bev ${pick === i ? 'on' : ''}`}
            style={{ textAlign: 'left' }}
            data-id={`quiz-${i}`}
            onClick={() => {
              setPick(i);
              const ok = i === q.ok;
              audio.play(ok ? 'good' : 'error');
              if (ok && !solved && game.screen === 'play') {
                sim.s.know[`quiz_${a.id}`] = 1;
                bonusResearch(sim, 25);
                game.say('tech', '정답입니다. 연구점수 25점을 얻었습니다');
              }
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {pick !== null && (
        <p style={{ marginTop: '.5rem' }}>
          <b>{pick === q.ok ? '정답입니다.' : '다시 생각해 보세요.'}</b> {pick === q.ok ? q.why : ''}
        </p>
      )}
    </div>
  );
}

export function WikiWin({ w }: { w: Win }) {
  const sim = game.sim!;
  const a = WIKI_BY[w.arg] ?? WIKI[0];
  const box = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = 0;
    nav.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    game.seen.add(`wiki:${a.id}`);
    // 12초 이상 펼쳐 두면 읽은 것으로 기록한다
    const t = setTimeout(() => {
      if (game.sim !== sim || game.screen !== 'play' || sim.s.know[`wiki_${a.id}`]) return;
      sim.s.know[`wiki_${a.id}`] = 1;
      bonusResearch(sim, 10);
    }, 12000);
    return () => clearTimeout(t);
  }, [a.id]);
  const n = WIKI.indexOf(a);
  const mine = itemsOfWiki(a.id).filter((id) => products.of(id));
  return (
    <Window w={w} title="철강 백과" flush>
      <div class="wiki">
        <nav ref={nav}>
          {WIKI_CATS.map((c) => (
            <div key={c.id}>
              <h3>{c.name}</h3>
              {WIKI.filter((k) => k.cat === c.id).map((k) => (
                <button key={k.id} type="button" data-id={`wiki-${k.id}`} class={k.id === a.id ? 'on' : ''} onClick={() => game.openWiki(k.id)}>
                  {k.title}
                  {sim.s.know[`wiki_${k.id}`] ? <span style={{ opacity: 0.65 }}> (읽음)</span> : ''}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <article ref={box} key={a.id}>
          <h1>{a.title}</h1>
          <p class="sub">{a.lead}</p>
          {a.dia && (
            <div style={{ margin: '.8rem 0' }}>
              <Diagram id={a.dia} sim={sim} />
            </div>
          )}
          <Body text={a.body} />
          {mine.length > 0 && (
            <>
              <h2>이 공정의 자사 제품</h2>
              {mine.map((id) => (
                <p key={id}>
                  <Own id={id} /> {ITEM[id].name}
                </p>
              ))}
            </>
          )}
          <Quiz a={a} />
          <div class="row sp" style={{ marginTop: '1.2rem' }}>
            {n > 0 ? <Btn onClick={() => game.openWiki(WIKI[n - 1].id)}>이전: {WIKI[n - 1].title}</Btn> : <span />}
            {n < WIKI.length - 1 && <Btn onClick={() => game.openWiki(WIKI[n + 1].id)}>다음: {WIKI[n + 1].title}</Btn>}
          </div>
        </article>
      </div>
    </Window>
  );
}
