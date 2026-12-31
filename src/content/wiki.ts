export interface Article { id: string; cat: string; title: string; lead: string; dia?: string; body: string; quiz?: { q: string; a: string[]; ok: number; why: string } }
export const WIKI_CATS = [{ id: 'a', name: '개요' }];
export const WIKI: Article[] = [{ id: 'flow', cat: 'a', title: '흐름', lead: '', body: '본문' }];
export const WIKI_BY: Record<string, Article> = Object.fromEntries(WIKI.map((a) => [a.id, a]));
