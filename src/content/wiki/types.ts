export interface Article {
  id: string;
  cat: string;
  title: string;
  /** 첫머리 요약 */
  lead: string;
  /** 단면도 id */
  dia?: string;
  /** ##제목, - 목록, = 식, |표|, **굵게**, [[id|링크]] */
  body: string;
  quiz?: { q: string; a: string[]; ok: number; why: string };
}
