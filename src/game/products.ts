// 이용자가 채우는 제품명. 이 PC에만 보관하고 세이브 파일에는 넣지 않는다
import { ITEM, ITEMS, STAGES, hostNames } from '../content/portfolio';
import type { StageId } from '../content/portfolio';
import { readPref, writePref } from '../sim/save';

export interface Product {
  name: string;
  /** 한 줄 설명 */
  note: string;
  /** 제품 페이지(https) */
  url: string;
}
/** 게임 설비와 짝이 없는 제품. 공정 단계에만 붙인다 */
export interface Extra extends Product {
  stage: StageId;
}
export interface Book {
  names: Record<string, Product>;
  extra: Extra[];
}

const MAX = { name: 60, note: 200, url: 2000, extra: 200 };
const text = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
export const isUrl = (v: string) => /^https?:\/\/[^\s<>"']+$/i.test(v);

function tidy(p: Partial<Product> | undefined): Product | null {
  const name = text(p?.name, MAX.name);
  if (!name) return null;
  const url = text(p?.url, MAX.url);
  return { name, note: text(p?.note, MAX.note), url: isUrl(url) ? url : '' };
}
/** 바깥에서 온 값은 아는 항목만 남기고 길이와 주소를 다듬는다 */
export function clean(b: Partial<Book> | null | undefined): Book {
  const names: Book['names'] = {};
  for (const i of ITEMS) {
    const p = tidy(b?.names?.[i.id]);
    if (p) names[i.id] = p;
  }
  const extra: Extra[] = [];
  for (const e of Array.isArray(b?.extra) ? b.extra : []) {
    const p = tidy(e);
    if (p && STAGES.some((s) => s.id === e.stage) && extra.length < MAX.extra) extra.push({ ...p, stage: e.stage });
  }
  return { names, extra };
}

class Products {
  book: Book = clean(readPref<Partial<Book>>('products', {}));
  /** 통째로 바뀔 때마다 하나씩 는다. 입력칸을 새로 그리는 열쇠로 쓴다 */
  rev = 0;

  of(id: string | undefined): Product | null {
    return (id && this.book.names[id]) || null;
  }
  extras(stage: StageId) {
    return this.book.extra.filter((e) => e.stage === stage);
  }
  get count() {
    return Object.keys(this.book.names).length + this.book.extra.length;
  }
  /** 이름을 비우면 등록을 지운다 */
  set(id: string, p: Partial<Product>) {
    if (!ITEM[id]) return;
    const next = tidy({ ...this.book.names[id], ...p });
    const names = { ...this.book.names };
    if (next) names[id] = next;
    else delete names[id];
    this.book = { ...this.book, names };
    this.save();
  }
  setExtra(list: Extra[]) {
    this.book = clean({ ...this.book, extra: list });
    this.save();
  }
  replace(b: Partial<Book>) {
    this.book = clean(b);
    this.rev++;
    this.save();
  }
  private save() {
    writePref('products', this.book);
  }
}
export const products = new Products();

// ─────────────── 엑셀 표 ───────────────
const HEAD = ['항목ID', '공정', '구분', '게임 이름', '붙는 설비', '자사 제품명', '한 줄 설명', '제품 페이지'] as const;
const SPARE = 10;
const stageName = (id: StageId) => STAGES.find((s) => s.id === id)!.name;

function rows(b: Book): string[][] {
  const out: string[][] = [[...HEAD]];
  for (const i of ITEMS) {
    const p = b.names[i.id];
    out.push([i.id, stageName(i.stage), i.kind, i.name, i.up || i.kind === '디지털' ? hostNames(i) : '', p?.name ?? '', p?.note ?? '', p?.url ?? '']);
  }
  for (const e of b.extra) out.push(['', stageName(e.stage), '게임에 없는 제품', '', '', e.name, e.note, e.url]);
  for (let n = b.extra.length; n < SPARE; n++) out.push(['', '', '게임에 없는 제품', '', '', '', '', '']);
  return out;
}
/** 엑셀이 한글을 바로 알아보도록 앞에 BOM을 붙인 CSV */
export function toCsv(b: Book) {
  const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return `\uFEFF${rows(b)
    .map((r) => r.map(cell).join(','))
    .join('\r\n')}\r\n`;
}
/** 복사해서 엑셀 칸에 바로 붙일 수 있는 탭 구분 표 */
export const toTsv = (b: Book) =>
  rows(b)
    .map((r) => r.join('\t'))
    .join('\n');

/** 따옴표 안의 쉼표와 줄바꿈을 지키며 칸으로 나눈다 */
function split(t: string): string[][] {
  const first = t.slice(0, t.search(/[\r\n]|$/));
  const n = (c: string) => first.split(c).length;
  const sep = n('\t') > n(',') ? '\t' : n(';') > n(',') ? ';' : ',';
  const out: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (t[i + 1] === '"') cell += t[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      out.push([...row, cell]);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) out.push([...row, cell]);
  return out;
}

export interface Read {
  book: Book;
  named: number;
  extra: number;
  /** 뺐거나 옮겨 넣어 이용자가 확인할 줄과 이유 */
  skipped: string[];
}
/** 채워 온 표를 읽는다. 칸 순서가 바뀌거나 다른 칸이 끼어 있어도 제목으로 찾는다 */
export function readTable(t: string): Read {
  const table = split(t.replace(/^\uFEFF/, ''));
  const key = (v: string) => v.replace(/\s/g, '');
  const at = table.findIndex((r) => r.some((c) => key(c) === '항목ID') && r.some((c) => key(c) === '자사제품명'));
  if (at < 0) throw new Error('「항목ID」와 「자사 제품명」 칸을 찾지 못했습니다. 이 창에서 내보낸 표를 채워 주세요.');
  const col = Object.fromEntries(HEAD.map((h) => [h, table[at].findIndex((c) => key(c) === key(h))])) as Record<(typeof HEAD)[number], number>;
  const raw: Book = { names: {}, extra: [] };
  const skipped: string[] = [];
  table.slice(at + 1).forEach((r, n) => {
    const get = (h: (typeof HEAD)[number]) => (col[h] < 0 ? '' : (r[col[h]] ?? '').trim());
    const p = { name: get('자사 제품명'), note: get('한 줄 설명'), url: get('제품 페이지') };
    if (!p.name) return;
    const line = `${at + n + 2}번째 줄 「${p.name.slice(0, 20)}」`;
    const id = get('항목ID');
    if (p.url && !isUrl(p.url)) skipped.push(`${line}: 주소가 http로 시작하지 않아 주소만 뺐습니다`);
    if (p.name.length > MAX.name || p.note.length > MAX.note) skipped.push(`${line}: 길이 제한(제품명 ${MAX.name}자, 설명 ${MAX.note}자)을 넘어 뒤를 잘랐습니다`);
    if (id) {
      if (!ITEM[id]) skipped.push(`${line}: 항목ID 「${id.slice(0, 20)}」가 게임에 없습니다`);
      else if (raw.names[id]) {
        // 한 항목에 제품이 둘 이상이면 뒤의 것도 같은 공정에 남긴다
        raw.extra.push({ ...p, stage: ITEM[id].stage });
        skipped.push(`${line}: 「${ITEM[id].name}」에 이미 제품이 있어 「게임에 없는 자사 제품」에 넣었습니다`);
      } else raw.names[id] = p;
      return;
    }
    const s = STAGES.find((k) => key(k.name) === key(get('공정')));
    if (s) raw.extra.push({ ...p, stage: s.id });
    else skipped.push(`${line}: 공정 칸이 표 위쪽의 공정 이름과 다릅니다`);
  });
  const book = clean(raw);
  if (raw.extra.length > MAX.extra) skipped.push(`게임에 없는 제품은 ${MAX.extra}개까지 넣을 수 있어 ${raw.extra.length - MAX.extra}개를 뺐습니다`);
  return { book, named: Object.keys(book.names).length, extra: book.extra.length, skipped };
}

/** 엑셀이 저장하는 세 가지 형식(UTF-8, 유니코드 텍스트, 한국어 ANSI)을 구분해 글로 바꾼다 */
export function decode(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('euc-kr').decode(buf);
  }
}
