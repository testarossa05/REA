// 철강 백과 목차
import { BIZ_WIKI, REF_WIKI } from './wiki/biz';
import { GREEN_WIKI } from './wiki/green';
import { IRON_WIKI, START } from './wiki/iron';
import { ROLL_WIKI } from './wiki/roll';
import { STEEL_WIKI } from './wiki/steel';
import type { Article } from './wiki/types';

export type { Article } from './wiki/types';

export const WIKI_CATS = [
  { id: 'start', name: '시작하기' },
  { id: 'iron', name: '제선' },
  { id: 'steel', name: '제강·연주' },
  { id: 'roll', name: '압연·제품' },
  { id: 'green', name: '에너지·환경' },
  { id: 'biz', name: '경영·안전' },
  { id: 'ref', name: '자료' },
];

export const WIKI: Article[] = [...START, ...IRON_WIKI, ...STEEL_WIKI, ...ROLL_WIKI, ...GREEN_WIKI, ...BIZ_WIKI, ...REF_WIKI];
export const WIKI_BY: Record<string, Article> = Object.fromEntries(WIKI.map((a) => [a.id, a]));
