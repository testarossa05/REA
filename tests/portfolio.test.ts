// 제품 포트폴리오: 빠진 설비가 없는지, 효과 계산이 게임 공정식과 맞는지, 엑셀 표가 오가며 깨지지 않는지 확인한다
import { describe, expect, it } from 'vitest';
import { ITEM, ITEMS, STAGES, itemOfFac, itemOfUp, itemsOfTech } from '../src/content/portfolio';
import { WIKI_BY } from '../src/content/wiki';
import { clean, decode, products, readTable, toCsv, toTsv } from '../src/game/products';
import type { Book } from '../src/game/products';
import { CASES, effect } from '../src/sim/effect';
import { DEFS } from '../src/sim/facilities';
import { TECHS } from '../src/sim/techs';

describe('항목표', () => {
  it('id가 겹치지 않고 모든 공정 단계에 항목이 있다', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const s of STAGES) expect(ITEMS.some((i) => i.stage === s.id), s.id).toBe(true);
    // 화면이 앞 설비에 붙여 보이므로 같은 단계끼리 모여 있어야 한다
    const order = ITEMS.map((i) => i.stage).filter((s, n, a) => s !== a[n - 1]);
    expect(order).toEqual(STAGES.map((s) => s.id));
  });
  it('공정 설비와 업그레이드가 빠짐없이 한 번씩 들어 있다', () => {
    for (const d of DEFS) {
      if (d.process) expect(itemOfFac(d.id), d.id).toBeTruthy();
      for (const u of d.upgrades) {
        const id = itemOfUp(d.id, u.id);
        expect(id, `${d.id}.${u.id}`).toBeTruthy();
        expect(ITEMS.filter((i) => i.up === u.id && i.hosts.includes(d.id)).length, `${d.id}.${u.id}`).toBe(1);
      }
    }
  });
  it('모든 기술이 항목 하나 이상과 이어지고 백과 링크가 살아 있다', () => {
    for (const t of TECHS) expect(itemsOfTech(t.id).length, t.id).toBeGreaterThan(0);
    for (const i of ITEMS) if (i.wiki) expect(WIKI_BY[i.wiki], i.id).toBeTruthy();
  });
});

describe('도입 효과', () => {
  it('요소기술과 디지털 항목마다 비교표가 있고 대상이 맞는다', () => {
    for (const i of ITEMS) {
      const c = CASES[i.id];
      if (i.kind === '설비') {
        expect(c, i.id).toBeUndefined();
        continue;
      }
      expect(c, i.id).toBeTruthy();
      expect(i.hosts, i.id).toContain(c.type);
      expect(c.up, i.id).toBe(i.up);
      if (!i.up) expect(c.tech, i.id).toBe(i.tech);
    }
    for (const id in CASES) expect(ITEM[id], id).toBeTruthy();
  });
  it('값이 모두 유효하고, 항목마다 좋아지는 지표가 하나 이상 있다', () => {
    for (const id in CASES) {
      const rows = effect(id);
      for (const r of rows) {
        expect(Number.isFinite(r.a) && Number.isFinite(r.b), `${id} ${r.name}`).toBe(true);
        expect(r.a.toFixed(r.d), `${id} ${r.name}`).not.toBe(r.b.toFixed(r.d)); // 화면에서 차이가 0으로 보이는 줄이 없게
      }
      expect(rows.some((r) => r.good === 1), id).toBe(true);
    }
  });
  it('설비 설명에 적힌 효과와 계산값이 같다', () => {
    const diff = (id: string, name: string) => {
      const r = effect(id).find((k) => k.name === name)!;
      return r.b - r.a;
    };
    expect(diff('cdq', '회수 전력')).toBeCloseTo(140);
    expect(diff('trt', '회수 전력')).toBeCloseTo(35);
    expect(diff('preheat', '전기로 전력')).toBeCloseTo(-60);
    expect(diff('hotdri', '전기로 전력')).toBeCloseTo(-120);
    expect(diff('gtcc', '발전효율')).toBeCloseTo(9);
    expect(diff('bag', '비산먼지(없을 때 100)')).toBeCloseTo(-60);
    expect(diff('dome', '비산먼지')).toBeCloseTo(-85);
    expect(diff('scr', '황산화물·질소산화물(없을 때 100)')).toBeCloseTo(-65);
    expect(diff('pdm', '돌발고장')).toBeCloseTo(-40);
    expect(diff('ai', '돌발상황(없을 때 100)')).toBeCloseTo(-25);
  });
});

describe('제품명 표', () => {
  const book: Book = {
    names: {
      bf: { name: '제품 가', note: '쉼표, "따옴표"가 든 설명', url: 'https://example.com/a' },
      pci: { name: '제품 나', note: '', url: '' },
    },
    extra: [{ stage: 'roll', name: '제품 다', note: '게임에 없는 것', url: '' }],
  };
  const bytes = (...n: number[]) => new Uint8Array(n).buffer;

  it('내보낸 CSV와 탭 표를 다시 읽으면 그대로다', () => {
    for (const t of [toCsv(book), toTsv(book)]) {
      const r = readTable(t);
      expect(r.book).toEqual(clean(book));
      expect([r.named, r.extra, r.skipped.length]).toEqual([2, 1, 0]);
    }
    expect(toCsv(book).charCodeAt(0)).toBe(0xfeff);
  });
  it('빈 양식에는 모든 항목이 있고, 읽어도 이름이 생기지 않는다', () => {
    const t = toCsv({ names: {}, extra: [] });
    for (const i of ITEMS) expect(t).toContain(`\r\n${i.id},`);
    expect(readTable(t).named).toBe(0);
  });
  it('엑셀에서 칸 순서를 바꾸거나 칸을 지워도 제목으로 찾는다', () => {
    const r = readTable('메모,자사 제품명,항목ID\n무시,제품 라,eaf\n,,lf\n');
    expect(r.book.names).toEqual({ eaf: { name: '제품 라', note: '', url: '' } });
  });
  it('틀린 줄은 이유를 알려 주고 나머지는 읽는다', () => {
    const r = readTable('항목ID;공정;자사 제품명;제품 페이지\nzzz;제선;제품 마;\n;없는공정;제품 바;\nbof;제강;제품 사;javascript:alert(1)\n;압 연;제품 아;\n;열간압연;제품 자;http://example.com\n');
    expect(r.named).toBe(1);
    expect(r.book.names.bof.url).toBe('');
    expect(r.extra).toBe(1);
    expect(r.skipped.length).toBe(4);
    expect(() => readTable('이름,값\n1,2')).toThrow('항목ID');
    // 한 항목에 제품이 둘이면 뒤의 것도 버리지 않고 같은 공정에 남긴다
    const two = readTable('항목ID,자사 제품명\nems_s,제품 차\nems_s,제품 카\n');
    expect(two.book.names.ems_s.name).toBe('제품 차');
    expect(two.book.extra).toEqual([{ stage: ITEM.ems_s.stage, name: '제품 카', note: '', url: '' }]);
    expect(two.skipped.length).toBe(1);
    // 잘라 넣었거나 개수를 넘겨 뺀 것도 알려 준다
    const long = readTable(`항목ID,공정,자사 제품명\nbf,제선,${'가'.repeat(61)}\n${',제강,제품 타\n'.repeat(201)}`);
    expect(long.book.names.bf.name.length).toBe(60);
    expect(long.extra).toBe(200);
    expect(long.skipped.length).toBe(2);
  });
  it('엑셀이 저장하는 세 가지 글자 형식을 읽는다', () => {
    expect(decode(new TextEncoder().encode('\uFEFF가,나').buffer as ArrayBuffer)).toBe('가,나');
    expect(decode(bytes(0xb0, 0xa1, 0x2c, 0xb3, 0xaa))).toBe('가,나'); // 한국어 ANSI(CP949)
    expect(decode(bytes(0xff, 0xfe, 0x00, 0xac, 0x09, 0x00, 0x98, 0xb0))).toBe('가\t나'); // 유니코드 텍스트
  });
  it('저장된 값이 망가져 있어도 아는 것만 남긴다', () => {
    const bad = { names: { bf: { name: '  긴\n이름  ' }, nope: { name: 'x' }, eaf: { name: 3 } }, extra: [{ stage: 'x', name: 'y' }, null] } as unknown as Book;
    expect(clean(bad)).toEqual({ names: { bf: { name: '긴 이름', note: '', url: '' } }, extra: [] });
    expect(clean(null)).toEqual({ names: {}, extra: [] });
  });
  it('이름을 비우면 등록이 지워진다', () => {
    products.set('rh', { name: '제품 차', note: '설명' });
    expect(products.of('rh')?.note).toBe('설명');
    products.set('rh', { name: '제품 카' });
    expect(products.of('rh')).toEqual({ name: '제품 카', note: '설명', url: '' });
    products.set('rh', { name: ' ' });
    expect(products.of('rh')).toBeNull();
    expect(products.count).toBe(0);
  });
});
