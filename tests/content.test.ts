// 교육 콘텐츠의 참조 무결성: 끊어진 링크, 없는 단면도, 잘못된 정답 번호를 막는다
import { describe, expect, it } from 'vitest';
import { INCIDENTS } from '../src/content/incidents';
import { WIKI, WIKI_BY, WIKI_CATS } from '../src/content/wiki';
import { SOURCES } from '../src/content/wiki/sources';
import { DEFS } from '../src/sim/facilities';
import { TECHS } from '../src/sim/techs';
import { WIKI_OF } from '../src/content/links';
import { IRON } from '../src/ui/diagram/iron';
import { ROLL } from '../src/ui/diagram/roll';
import { STEEL } from '../src/ui/diagram/steel';

const ids = new Set(WIKI.map((a) => a.id));

describe('철강 백과', () => {
  it('글 id가 겹치지 않고 분류가 모두 존재한다', () => {
    expect(ids.size).toBe(WIKI.length);
    const cats = new Set(WIKI_CATS.map((c) => c.id));
    for (const a of WIKI) expect(cats.has(a.cat), a.id).toBe(true);
    for (const c of WIKI_CATS) expect(WIKI.some((a) => a.cat === c.id), c.id).toBe(true);
  });

  it('본문 링크가 모두 존재하는 글을 가리킨다', () => {
    for (const a of WIKI)
      for (const m of a.body.matchAll(/\[\[(.+?)\]\]/g)) {
        const [id] = m[1].split('|');
        if (id.startsWith('https://')) continue;
        expect(ids.has(id), `${a.id} → ${id}`).toBe(true);
      }
  });

  it('화면 곳곳의 백과 링크가 모두 존재하는 글을 가리킨다', () => {
    const src = import.meta.glob('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    let n = 0;
    for (const file in src)
      for (const m of src[file].matchAll(/WikiLink id="([\w]+)"|openWiki\('([\w]+)'\)|\bwiki: '([\w]+)'/g)) {
        n++;
        const id = m[1] ?? m[2] ?? m[3];
        expect(ids.has(id), `${file} → ${id}`).toBe(true);
      }
    expect(n).toBeGreaterThan(30);
  });

  it('표의 칸 수가 행마다 같고 표 안에 링크 표기가 없다', () => {
    for (const a of WIKI) {
      let cols = 0;
      for (const l of a.body.split('\n').map((x) => x.trim())) {
        if (!l.startsWith('|')) {
          cols = 0;
          continue;
        }
        expect(l.endsWith('|'), `${a.id}: ${l}`).toBe(true);
        expect(l.includes('[['), `${a.id}: ${l}`).toBe(false);
        const n = l.split('|').length;
        if (cols) expect(n, `${a.id}: ${l}`).toBe(cols);
        cols = n;
      }
    }
  });

  it('확인문제의 정답 번호가 보기 안에 있다', () => {
    for (const a of WIKI) {
      if (!a.quiz) continue;
      expect(a.quiz.ok).toBeGreaterThanOrEqual(0);
      expect(a.quiz.ok).toBeLessThan(a.quiz.a.length);
      expect(new Set(a.quiz.a).size).toBe(a.quiz.a.length);
      expect(a.quiz.why.length).toBeGreaterThan(5);
    }
  });

  it('정답 위치가 한쪽으로 쏠리지 않는다', () => {
    const n = [0, 0, 0];
    for (const a of WIKI) if (a.quiz) n[a.quiz.ok]++;
    const all = n[0] + n[1] + n[2];
    for (const k of n) expect(k / all).toBeLessThan(0.55);
  });

  it('단면도 id가 모두 존재한다', () => {
    const dia = new Set(Object.keys({ ...IRON, ...STEEL, ...ROLL }));
    for (const a of WIKI) if (a.dia) expect(dia.has(a.dia), a.id).toBe(true);
  });

  it('기술, 돌발상황, 설비가 가리키는 글이 모두 존재한다', () => {
    for (const t of TECHS) if (t.wiki) expect(ids.has(t.wiki), t.id).toBe(true);
    for (const i of INCIDENTS) if (i.wiki) expect(ids.has(i.wiki), i.id).toBe(true);
    for (const d of DEFS) {
      const id = WIKI_OF[d.id];
      if (d.cat !== 'scenery' && d.id !== 'canteen') expect(id && ids.has(id), d.id).toBeTruthy();
    }
  });

  it('게임 반영과 근거등급이 공정 글마다 있다', () => {
    for (const a of WIKI) {
      if (['guide', 'gloss', 'src', 'route', 'rolling', 'quality'].includes(a.id)) continue;
      expect(/## (게임 반영|게임의 적정구간)/.test(a.body), a.id).toBe(true);
    }
  });
});

describe('출처', () => {
  it('모두 https 주소이고 겹치지 않는다', () => {
    const u = SOURCES.map((s) => s.url);
    expect(new Set(u).size).toBe(u.length);
    for (const s of SOURCES) {
      expect(s.url, s.name).toMatch(/^https:\/\/\S+$/);
      expect(/[|\]]/.test(s.url + s.name + s.value), s.name).toBe(false);
    }
  });
});

describe('백과 색인', () => {
  it('WIKI_BY로 모든 글을 찾는다', () => {
    for (const a of WIKI) expect(WIKI_BY[a.id]).toBe(a);
  });
});
