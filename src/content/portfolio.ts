// 제품 포트폴리오: 게임의 설비와 요소기술을 공정 순서로 묶은 목록
// 특정 회사의 제품명은 여기 적지 않는다. 이용자가 자기 PC에서 채운다(src/game/products.ts)
import { DEF } from '../sim/facilities';
import { TECH } from '../sim/techs';
import type { FacType } from '../sim/types';
import { WIKI_OF } from './links';

export type StageId = 'raw' | 'iron' | 'steel' | 'cast' | 'roll' | 'cold' | 'energy' | 'auto';
export type Kind = '설비' | '요소기술' | '디지털';

/** 앞의 여섯은 물건이 지나가는 순서이고, 뒤의 둘(wide)은 모든 공정에 걸친다 */
export const STAGES: { id: StageId; name: string; role: string; wide?: boolean }[] = [
  { id: 'raw', name: '원료·물류', role: '원료를 들여와 쌓아 두고, 다 만든 제품을 내보낸다' },
  { id: 'iron', name: '제선', role: '철광석에서 산소를 떼어내 쇳물이나 환원철을 만든다' },
  { id: 'steel', name: '제강', role: '쇳물의 탄소와 불순물을 낮추거나 스크랩을 녹여 용강을 만든다' },
  { id: 'cast', name: '정련·연주', role: '용강의 성분과 온도를 맞춰 슬래브와 빌릿으로 굳힌다' },
  { id: 'roll', name: '열간압연', role: '달군 반제품을 눌러 코일, 후판, 철근으로 만든다' },
  { id: 'cold', name: '냉연·도금', role: '더 얇고 매끈하게 압연하고, 녹을 막는 피막을 입힌다' },
  { id: 'energy', name: '에너지·환경', role: '전기·산소·수소를 대고, 먼지와 배출을 줄인다', wide: true },
  { id: 'auto', name: '자동화·정비', role: '조업조건을 자동으로 맞추고, 고장을 미리 막는다', wide: true },
];

export interface Item {
  /** 엑셀 표와 짝을 맞추는 이름표. 한 번 정하면 바꾸지 않는다 */
  id: string;
  stage: StageId;
  kind: Kind;
  name: string;
  desc: string;
  /** 이 항목이거나 이 항목을 붙이는 설비 */
  hosts: FacType[];
  /** 요소기술이면 업그레이드 id */
  up?: string;
  /** 필요한 기술. 디지털 항목은 기술 자체가 제품이다 */
  tech?: string;
  wiki?: string;
}

const short = (t: FacType) => DEF[t].name.replace(/\s*\(.*\)/, '');

const fac = (id: string, stage: StageId, ...hosts: FacType[]): Item => {
  const d = DEF[hosts[0]];
  return { id, stage, kind: '설비', name: hosts.length > 1 ? short(hosts[0]) : d.name, desc: d.desc, hosts, tech: d.tech, wiki: WIKI_OF[hosts[0]] };
};
const up = (id: string, stage: StageId, uid: string, hosts: FacType[], o: { kind?: Kind; desc?: string } = {}): Item => {
  const u = DEF[hosts[0]].upgrades.find((k) => k.id === uid)!;
  return { id, stage, kind: o.kind ?? '요소기술', name: u.name, desc: o.desc ?? u.desc, hosts, up: uid, tech: u.tech, wiki: u.tech && TECH[u.tech].wiki };
};
const soft = (id: string, tech: string, hosts: FacType[]): Item => ({ id, stage: 'auto', kind: '디지털', name: TECH[tech].name, desc: TECH[tech].desc, hosts, tech, wiki: TECH[tech].wiki });

/** 설비 바로 뒤에 그 설비에 붙는 요소기술이 온다. 화면의 들여쓰기도 이 순서를 따른다 */
export const ITEMS: Item[] = [
  fac('port', 'raw', 'port'),
  fac('yard', 'raw', 'yard'),
  up('dome', 'raw', 'dome', ['yard']),
  fac('scrapyard', 'raw', 'scrapyard'),
  fac('warehouse', 'raw', 'warehouse'),

  fac('sinter', 'iron', 'sinter'),
  fac('coke', 'iron', 'coke'),
  up('cdq', 'iron', 'cdq', ['coke']),
  fac('bf', 'iron', 'bf1', 'bf2'),
  up('pci', 'iron', 'pci', ['bf1', 'bf2']),
  up('bell', 'iron', 'bell', ['bf1', 'bf2']),
  up('trt', 'iron', 'trt', ['bf1', 'bf2']),
  up('ggbs', 'iron', 'ggbs', ['bf1', 'bf2']),
  fac('dri', 'iron', 'dri'),
  up('h2', 'iron', 'h2', ['dri']),

  fac('bof', 'steel', 'bof'),
  up('hmpt', 'steel', 'hmpt', ['bof']),
  up('combi', 'steel', 'combi', ['bof']),
  up('ldg', 'steel', 'ldg', ['bof']),
  fac('eaf', 'steel', 'eaf'),
  up('preheat', 'steel', 'preheat', ['eaf']),
  up('hotdri', 'steel', 'hotdri', ['eaf']),

  fac('lf', 'cast', 'lf'),
  fac('rh', 'cast', 'rh'),
  fac('ccm_b', 'cast', 'ccm_b'),
  up('ems_b', 'cast', 'ems', ['ccm_b']),
  up('hispeed_b', 'cast', 'hispeed', ['ccm_b']),
  fac('ccm_s', 'cast', 'ccm_s'),
  up('ems_s', 'cast', 'ems', ['ccm_s']),
  up('hispeed_s', 'cast', 'hispeed', ['ccm_s']),

  fac('barmill', 'roll', 'barmill'),
  up('hcr_b', 'roll', 'hcr', ['barmill']),
  fac('hsm', 'roll', 'hsm'),
  up('agc', 'roll', 'agc', ['hsm']),
  up('hcr', 'roll', 'hcr', ['hsm', 'plate']),
  fac('plate', 'roll', 'plate'),
  up('acc', 'roll', 'acc', ['plate']),

  fac('crm', 'cold', 'crm'),
  up('cal', 'cold', 'cal', ['crm']),
  up('agc_c', 'cold', 'agc', ['crm']),
  fac('cgl', 'cold', 'cgl'),
  up('ga', 'cold', 'ga', ['cgl']),

  fac('substation', 'energy', 'substation'),
  fac('asu', 'energy', 'asu'),
  fac('power', 'energy', 'power'),
  up('gtcc', 'energy', 'gtcc', ['power']),
  fac('electrolyser', 'energy', 'electrolyser'),
  fac('ccus', 'energy', 'ccus'),
  up('bag', 'energy', 'bag', ['sinter', 'coke', 'bof', 'eaf'], { desc: '소결·코크스·전로·전기로에서 새어 나오는 먼지를 백필터로 걸러 비산먼지를 60% 줄인다. 전력이 조금 더 든다.' }),
  up('scr', 'energy', 'scr', ['sinter']),

  up('l2', 'auto', 'l2', ['hsm'], { kind: '디지털' }),
  soft('pdm', 't_pdm', ['maint']),
  soft('ai', 't_ai', ['bf1', 'bf2']),
  fac('maint', 'auto', 'maint'),
];

export const ITEM: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

/** 요소기술이 붙는 설비의 이름. 엑셀 표와 상세 화면에 쓴다 */
export const hostNames = (i: Item) => [...new Set(i.hosts.map(short))].join(', ');

const byFac = new Map<FacType, string>();
const byUp = new Map<string, string>();
const byTech = new Map<string, string[]>();
const byWiki = new Map<string, string[]>();
const push = (m: Map<string, string[]>, k: string | undefined, id: string) => k && m.set(k, [...(m.get(k) ?? []), id]);
for (const i of ITEMS) {
  if (i.kind === '설비') for (const h of i.hosts) byFac.set(h, i.id);
  if (i.up) for (const h of i.hosts) byUp.set(`${h}.${i.up}`, i.id);
  push(byTech, i.tech, i.id);
  push(byWiki, i.wiki, i.id);
}
// 대형 고로 기술처럼 두 번째 설비에만 걸린 기술도 같은 항목으로 잇는다
for (const i of ITEMS) if (i.kind === '설비') for (const h of i.hosts.slice(1)) push(byTech, DEF[h].tech, i.id);

export const itemOfFac = (t: FacType) => byFac.get(t);
export const itemOfUp = (t: FacType, uid: string) => byUp.get(`${t}.${uid}`);
export const itemsOfTech = (t: string) => byTech.get(t) ?? [];
export const itemsOfWiki = (a: string) => byWiki.get(a) ?? [];
