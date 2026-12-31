// 숫자·금액 표기
export const num = (v: number, d = 0) => {
  if (!Number.isFinite(v)) return '-';
  const r = Math.abs(v) < 0.5 * 10 ** -d ? 0 : v;
  return r.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
};
/** 억원 단위 금액. 1조 이상이면 조·억으로 나눈다 */
export const won = (v: number, d?: number) => {
  const a = Math.abs(v);
  const sign = v < 0 && a >= 0.05 ? '−' : '';
  if (a >= 10000) {
    const jo = Math.floor(a / 10000);
    const uk = Math.round(a - jo * 10000);
    return uk ? `${sign}${num(jo)}조 ${num(uk)}억원` : `${sign}${num(jo)}조원`;
  }
  return `${sign}${num(a, d ?? (a < 10 && a > 0 ? 1 : 0))}억원`;
};
export const signed = (v: number, d = 0) => (v > 0 ? `+${num(v, d)}` : num(v, d));
export const pct = (v: number, d = 0) => `${num(v * 100, d)}%`;
/** 큰 물량: 1만 t 이상은 만t로 */
export const tons = (v: number) => (Math.abs(v) >= 100000 ? `${num(v / 10000, 1)}만t` : `${num(v)}t`);
/** 조사 붙이기: 받침 유무로 고른다 */
export function josa(word: string, pair: '이/가' | '을/를' | '은/는' | '으로/로' | '과/와') {
  const c = word.charCodeAt(word.length - 1);
  const [a, b] = pair.split('/');
  if (c < 0xac00 || c > 0xd7a3) return `${word}${b}`;
  const j = (c - 0xac00) % 28;
  if (pair === '으로/로') return `${word}${j === 0 || j === 8 ? b : a}`;
  return `${word}${j ? a : b}`;
}
