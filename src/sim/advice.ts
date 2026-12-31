// 현장 의견: 지금 무엇이 막고 있고 무엇을 하면 되는지 팀별로 알려준다
import { DEF } from './facilities';
import { FAMILIES, FAMILY, FLAT, MAT, RAWS } from './materials';
import type { Sim } from './sim';
import { STORAGE } from './sim';
import type { FacType, Facility, Mat } from './types';

export type Team = '생산' | '제선' | '제강' | '압연' | '품질' | '에너지' | '정비' | '영업' | '구매' | '재무' | '환경안전' | '연구';

export interface Advice {
  /** 3 멈춤, 2 손실, 1 개선 기회 */
  sev: 1 | 2 | 3;
  team: Team;
  text: string;
  todo: string;
  fac?: number;
  wiki?: string;
  win?: string; // 열어 볼 창
}

const teamOf = (t: FacType): Team => {
  const c = DEF[t].cat;
  return c === 'iron' ? '제선' : c === 'steel' ? '제강' : c === 'roll' ? '압연' : c === 'util' ? '에너지' : '생산';
};

/** 이 재료를 만들어 주는 설비 */
export const MAKER: Record<string, FacType[]> = {
  sinter: ['sinter'],
  coke: ['coke'],
  hotmetal: ['bf1', 'bf2'],
  dri: ['dri'],
  billet: ['ccm_b'],
  steel_RB: ['eaf', 'bof'],
};
const makerOf = (m: string): FacType[] =>
  MAKER[m] ?? (m.startsWith('steel_') ? ['bof', 'eaf'] : m.startsWith('slab_') ? ['ccm_s'] : m.startsWith('hrc_') ? ['hsm'] : m.startsWith('crc_') ? ['crm'] : []);

export function limitText(sim: Sim, f: Facility): string {
  const l = f.limit;
  if (f.upgrading && l === 'ok') return '가동 중 · 업그레이드 공사';
  if (l === 'ok') return '정상 가동';
  if (l === 'off') return '사용자가 정지시킴';
  if (l === 'noroad') return '도로가 연결되지 않음';
  if (l === 'building') return `건설 중 (${Math.ceil(f.left)}일 남음)`;
  if (l === 'broken') return f.repairTeam ? `수리 중 (약 ${Math.ceil(f.left)}일)` : '고장 · 외주 수리 대기';
  if (l === 'maint') return `정기수리 중 (${Math.ceil(f.left)}일 남음)`;
  if (l === 'reline') return `개수 공사 중 (${Math.ceil(f.left)}일 남음)`;
  if (l === 'power') return '전력 부족으로 감속';
  if (l === 'o2') return '산소 부족으로 감속';
  if (l === 'h2') return '수소 부족으로 감속';
  if (l === 'full') return '능력 한계까지 가동';
  if (l.startsWith('in:')) return `원료 부족: ${MAT[l.slice(3)]?.name ?? l.slice(3)}`;
  if (l.startsWith('out:')) return `저장공간 부족: ${MAT[l.slice(4)]?.name ?? l.slice(4)}`;
  void sim;
  return l;
}

export const FIX: Record<string, string> = {
  P: '전로 생석회를 늘리고 출강온도를 낮추거나, 용선예비처리를 설치하세요',
  S: 'LF 처리시간을 늘리거나 용선예비처리를 설치하세요',
  Cu: '스크랩 등급을 올리거나 배합비를 낮추고, 전기로라면 DRI·용선을 섞으세요',
  N: '전기로에 DRI·용선을 섞거나 RH 처리시간을 늘리세요',
  C: 'RH 처리시간을 늘리세요(20분 이상)',
  H: 'RH 처리시간을 늘리세요',
  q: '연주 과열도·속도와 압연 온도를 작업표준에 맞추고, 전자교반·경압하 같은 설비 고도화를 검토하세요',
};

export function advise(sim: Sim): Advice[] {
  const s = sim.s;
  const out: Advice[] = [];
  const put = (a: Advice) => out.push(a);
  const live = s.facs.filter((f) => f.state !== 'building');

  // 1. 가동을 막는 문제
  for (const f of s.facs) {
    if (!f.connected && DEF[f.type].cat !== 'scenery')
      put({ sev: 3, team: '생산', fac: f.id, text: `${sim.nameOf(f)}까지 도로가 끊겨 있습니다`, todo: '설비 창에서 「도로 자동 연결」을 누르거나 도로를 이어 주세요' });
  }
  const process = live.filter((f) => DEF[f.type].process && !STORAGE.has(f.type));
  if (process.some((f) => DEF[f.type].cat !== 'util') && !sim.live('substation').length)
    put({ sev: 3, team: '에너지', text: '수전변전소가 없어 전기를 받지 못합니다', todo: '유틸리티에서 수전변전소를 지으세요', wiki: 'energy' });
  else if (s.en.powerF < 0.98)
    put({ sev: 3, team: '에너지', text: `전력이 모자라 모든 설비가 ${Math.round(s.en.powerF * 100)}%로 감속 중입니다`, todo: '변전소나 발전소를 추가하세요', wiki: 'energy', win: 'energy' });
  if (s.en.o2F < 0.98) put({ sev: 2, team: '에너지', text: `산소가 필요량의 ${Math.round(s.en.o2F * 100)}%뿐입니다`, todo: '산소공장을 짓거나 산소부화율을 낮추세요', wiki: 'energy', win: 'energy' });

  const starved = new Set<string>();
  for (const f of process) {
    if (f.state !== 'run' || !f.enabled || !f.connected || !f.limit.startsWith('in:')) continue;
    const m = f.limit.slice(3);
    if (starved.has(m)) continue;
    starved.add(m);
    const mk = makerOf(m);
    if (mk.length && !sim.list(...mk).length)
      put({ sev: 3, team: teamOf(f.type), fac: f.id, text: `${sim.nameOf(f)}가 ${MAT[m].name}을(를) 기다립니다. 만드는 설비가 없습니다`, todo: `${DEF[mk[0]].name}을(를) 지으세요` });
    else if (RAWS.includes(m as never)) {
      const g = MAT[m].group;
      const need = g === 'bulk' ? '원료야드' : g === 'scrap' ? '스크랩야드' : '';
      const noStore = need && sim.capOf(sim.storeKey(m)) <= 0;
      put({
        sev: 3,
        team: '구매',
        fac: f.id,
        text: noStore ? `${MAT[m].name}을(를) 쌓아 둘 곳이 없습니다` : `${MAT[m].name} 재고가 바닥났습니다`,
        todo: noStore ? `${need}를 지으세요` : sim.inTransit(m) > 0 ? '운송 중입니다. 목표 재고일수를 늘리면 다음부터 끊기지 않습니다' : '구매 창에서 자동구매를 켜거나 긴급 발주하세요',
        win: 'buy',
      });
    }
  }
  for (const f of process) {
    if (!f.limit.startsWith('out:')) continue;
    const m = f.limit.slice(4);
    if (MAT[m]?.group === 'product') {
      put({ sev: 3, team: '생산', fac: f.id, text: '제품창고가 가득 차 압연이 멈췄습니다', todo: '창고를 늘리거나 시장 창에서 스팟 판매를 켜세요', win: 'market' });
      break;
    }
  }
  if (sim.pushSale() > 1.1)
    put({ sev: 2, team: '영업', text: `제품창고가 ${Math.round((sim.used('product') / sim.capOf('product')) * 100)}% 찼습니다. 재고를 밀어내느라 제값을 못 받습니다`, todo: '강종계획에서 안 팔리는 강종을 줄이거나 창고를 늘리세요', win: 'market', wiki: 'market' });
  for (const f of live) {
    if (f.state === 'broken' && !f.repairTeam)
      put({ sev: 3, team: '정비', fac: f.id, text: `${sim.nameOf(f)}이(가) 고장났는데 정비팀이 없습니다`, todo: '정비센터를 짓고 인력 창에서 정비팀을 채용하세요', win: 'staff' });
  }

  // 2. 병목
  const bn = bottleneck(sim);
  if (bn) put(bn);

  // 3. 제선 조업
  for (const f of sim.list('bf1', 'bf2')) {
    if (f.state !== 'run' || f.rate < 500) continue;
    const k = f.kpi;
    if (k.stab < 78) {
      const csr = sim.attr('coke').q ?? 65;
      const sq = sim.attr('sinter').q ?? 85;
      const need = f.type === 'bf2' ? 68 : 64;
      let why = '';
      let todo = '';
      if (k.raft > 2320) {
        why = `화염온도가 ${Math.round(k.raft)}℃로 너무 높습니다`;
        todo = '미분탄을 늘리거나 열풍온도·산소부화를 낮추세요';
      } else if (k.raft < 2080) {
        why = `화염온도가 ${Math.round(k.raft)}℃로 너무 낮습니다`;
        todo = '열풍온도·산소부화를 올리거나 미분탄을 줄이세요';
      } else if (csr < need) {
        why = `코크스 강도(CSR ${csr.toFixed(0)})가 요구치 ${need}에 못 미칩니다`;
        todo = '코크스공장의 강점탄 배합비를 올리세요';
      } else if (sq < 80) {
        why = `소결광 품질이 ${sq.toFixed(0)}점입니다`;
        todo = '소결공장의 염기도·분코크스를 조정하세요';
      } else if (f.params.blast > 100) {
        why = '풍량이 통기 한계를 넘었습니다';
        todo = '풍량을 100% 이하로 낮추세요';
      } else {
        why = '설비 상태가 나쁩니다';
        todo = '정기수리를 하거나 개수를 준비하세요';
      }
      put({ sev: 2, team: '제선', fac: f.id, text: `${sim.nameOf(f)} 노황 불안(안정도 ${Math.round(k.stab)}). ${why}`, todo, wiki: 'bf' });
    } else if (k.cokeRate > 430)
      put({ sev: 1, team: '제선', fac: f.id, text: `코크스비가 ${Math.round(k.cokeRate)}kg/t입니다`, todo: sim.tech('t_pci') ? '미분탄 취입설비를 설치하고 열풍온도와 함께 올리세요' : '미분탄 취입(PCI) 기술을 연구하세요', wiki: 'bf' });
    if (f.upgrades.includes('pci') && f.params.pci > 0 && k.pciRate < f.params.pci * 0.8)
      put({
        sev: 2,
        team: '구매',
        fac: f.id,
        text: `미분탄이 모자라 설정한 ${Math.round(f.params.pci)}kg/t 가운데 ${Math.round(k.pciRate)}kg/t만 불고 있습니다`,
        todo: sim.inTransit('pci') > 0 ? '운송 중입니다. 그때까지 코크스를 더 씁니다' : '구매 창에서 미분탄 자동구매를 켜거나 긴급 발주하세요',
        win: 'buy',
        wiki: 'bf',
      });
    if (f.lining < 25) put({ sev: 2, team: '제선', fac: f.id, text: `${sim.nameOf(f)} 노체수명이 ${Math.round(f.lining)}% 남았습니다`, todo: '슬래브를 미리 쌓아 두고 개수 시기를 잡으세요', wiki: 'bf' });
  }
  for (const f of sim.list('sinter')) {
    const q = f.kpi.sinterQ ?? 100;
    if (f.rate > 500 && q < 90) put({ sev: 1, team: '제선', fac: f.id, text: `소결광 품질이 ${Math.round(q)}점입니다`, todo: '염기도 1.8~2.1, 분코크스 48~54kg/t이 적정 범위입니다', wiki: 'sinter' });
  }
  if ((s.flows['p:pigiron'] ?? 0) > 300) put({ sev: 2, team: '제강', text: '용선이 남아 형선(냉선)으로 빠지고 있습니다', todo: '전로 능력을 늘리거나 고로 풍량을 낮추세요', wiki: 'bof' });

  // 4. 제강
  for (const f of sim.list('bof')) {
    if (f.rate < 300) continue;
    if (f.kpi.heatLack > 0.5) put({ sev: 2, team: '제강', fac: f.id, text: `스크랩이 열수지 한계(${f.kpi.scrapMax.toFixed(0)}%)를 넘어 재취련 중입니다`, todo: '스크랩 배합비를 낮추거나 고로와 전로 사이 거리를 줄이세요', wiki: 'bof' });
    else if (f.kpi.scrapMax - f.params.scrap > 5 && sim.price('scrap') < 48)
      put({ sev: 1, team: '제강', fac: f.id, text: `전로에 열 여유가 있습니다(스크랩 한계 ${f.kpi.scrapMax.toFixed(0)}%)`, todo: '스크랩을 조금 더 넣으면 같은 용선으로 강을 더 만들 수 있습니다', wiki: 'bof' });
  }
  if (sim.downgraded > 0.05) put({ sev: 2, team: '제강', text: `정련능력이 모자라 고급강의 일부가 일반강으로 격하됩니다`, todo: 'LF·RH를 늘리거나 처리시간을 조정하세요', wiki: 'lf' });
  if (sim.live('eaf').length && !sim.live('lf').length) put({ sev: 2, team: '품질', text: 'LF가 없어 전기로 용강의 황(S)과 품질이 잡히지 않습니다', todo: '래들정련로(LF)를 지으세요', wiki: 'lf' });
  for (const f of sim.list('ccm_s', 'ccm_b')) {
    if (f.rate > 300 && f.kpi.breakout > 1.2) put({ sev: 2, team: '제강', fac: f.id, text: `${sim.nameOf(f)} 브레이크아웃 위험지수 ${f.kpi.breakout.toFixed(1)}`, todo: '주조속도나 과열도를 낮추세요', wiki: 'ccm' });
    else if (f.rate > 300 && f.params.sh < 18) put({ sev: 2, team: '제강', fac: f.id, text: '과열도가 낮아 노즐이 막힐 수 있습니다', todo: '과열도를 20~30℃로 올리세요', wiki: 'ccm' });
  }

  // 5. 압연 재질
  for (const f of sim.list('hsm', 'plate', 'crm', 'cgl')) {
    if (f.rate < 100) continue;
    for (const k of FLAT) {
      const v = f.kpi[`mech_${k}`];
      if (v !== undefined && v < 80) {
        put({ sev: 2, team: '압연', fac: f.id, text: `${sim.nameOf(f)}: ${FAMILY[k].name} 재질 적중률 ${Math.round(v)}점`, todo: '조업 탭에서 이 강종의 온도·압하 조건을 작업표준에 맞추세요', wiki: f.type });
        break;
      }
    }
  }

  // 6. 주문
  for (const o of s.orders) {
    if (o.status !== 'active') continue;
    const held = sim.held(o);
    if (held) put({ sev: 2, team: '품질', text: `${o.customer} ${MAT[o.mat].name} 생산을 미루고 있습니다. ${held.text}`, todo: FIX[held.el], win: 'orders', wiki: 'quality' });
    else if (o.block) {
      const el = o.block.startsWith('규격') ? o.block.replace('규격 초과: ', '').split('·')[0] : '';
      put({ sev: 2, team: '품질', text: `${o.customer} ${MAT[o.mat].name}: ${o.block}`, todo: el ? FIX[el] : '연주·압연 조건을 다듬거나 특채(할인) 출하를 협의하세요', win: 'orders', wiki: 'quality' });
    } else if (o.due - s.t < 7 && o.done < o.qty * 0.8 && o.due > s.t)
      put({ sev: 2, team: '영업', text: `${o.customer} 납기가 ${Math.ceil(o.due - s.t)}일 남았는데 ${Math.round((o.done / o.qty) * 100)}%만 출하했습니다`, todo: '강종계획에서 해당 강종 비중을 높이세요', win: 'plan' });
  }
  const offers = s.orders.filter((o) => o.status === 'offer').length;
  const actives = s.orders.filter((o) => o.status === 'active').length;
  if (offers > 0 && actives < 2 && sim.live('barmill', 'hsm', 'plate').length)
    put({ sev: 1, team: '영업', text: `검토하지 않은 견적 요청이 ${offers}건 있습니다`, todo: '수주 창에서 조건을 보고 계약하세요. 스팟보다 값이 좋습니다', win: 'orders', wiki: 'contract' });

  // 7. 에너지·환경
  const gas = s.en.bfg + s.en.cog + s.en.ldg;
  if (gas > 3000 && s.en.flare > gas * 0.12) put({ sev: 2, team: '에너지', text: `부생가스의 ${Math.round((s.en.flare / gas) * 100)}%를 태워 버리고 있습니다`, todo: '부생가스 발전소를 지으면 전기로 바꿀 수 있습니다', wiki: 'energy', win: 'energy' });
  if (s.envScore < 55) put({ sev: 2, team: '환경안전', text: `환경 평가가 ${Math.round(s.envScore)}점입니다`, todo: '집진 강화·야드 밀폐·탈황탈질과 녹지로 부하를 줄이세요', wiki: 'env' });
  if (s.safeScore < 55 && live.length > 5) put({ sev: 2, team: '환경안전', text: `안전 평가가 ${Math.round(s.safeScore)}점입니다`, todo: '안전보건센터를 짓고 안전관리자를 배치하세요', wiki: 'safety', win: 'staff' });
  if (s.morale < 48 && live.length > 5) put({ sev: 1, team: '환경안전', text: `직원 사기가 ${Math.round(s.morale)}점입니다`, todo: '구내식당과 녹지를 늘리세요', win: 'staff' });

  // 8. 정비·재무·연구
  const worn = process.filter((f) => f.cond < 58 && f.state === 'run').sort((a, b) => a.cond - b.cond)[0];
  if (worn) put({ sev: 2, team: '정비', fac: worn.id, text: `${sim.nameOf(worn)} 설비상태 ${Math.round(worn.cond)}%`, todo: '정기수리를 실시하세요. 상태가 나쁠수록 고장이 급증합니다', wiki: 'maint' });
  if (!s.staff.mech && process.length > 3) put({ sev: 2, team: '정비', text: '정비팀이 없습니다. 고장이 나면 외주가 올 때까지 오래 멈춥니다', todo: '정비센터를 짓고 정비팀을 채용하세요', win: 'staff', wiki: 'maint' });
  if (s.cash < 0) put({ sev: 3, team: '재무', text: `현금이 부족합니다(${s.negDays}일째)`, todo: '차입하거나 재고·투자를 줄이세요', win: 'finance' });
  if (s.staff.res > 0 && !s.techNow) put({ sev: 1, team: '연구', text: '연구원이 과제를 기다리고 있습니다', todo: '연구 창에서 다음 과제를 고르세요', win: 'research' });
  return out.sort((a, b) => b.sev - a.sev);
}

/** 가장 하류의 제약을 거슬러 올라가 병목 공정을 찾는다 */
export function bottleneck(sim: Sim): Advice | null {
  const chain: { t: FacType[]; name: string }[] = [
    { t: ['bf1', 'bf2'], name: '제선(고로)' },
    { t: ['bof', 'eaf'], name: '제강(전로·전기로)' },
    { t: ['ccm_b', 'ccm_s'], name: '연주' },
    { t: ['barmill', 'hsm', 'plate'], name: '압연' },
  ];
  const rows = chain
    .map((c) => {
      const fs = sim.live(...c.t).filter((f) => f.enabled);
      const cap = fs.reduce((a, f) => a + (f.state === 'run' ? (sim.rec.get(f.id)?.cap ?? 0) : 0), 0);
      const rate = fs.reduce((a, f) => a + f.rate, 0);
      return { ...c, fs, cap, rate, u: cap > 0 ? rate / cap : 0 };
    })
    .filter((r) => r.fs.length);
  if (rows.length < 2 || rows.every((r) => r.rate < 100)) return null;
  const max = rows.reduce((a, b) => (b.u > a.u ? b : a));
  const rest = rows.filter((r) => r !== max);
  const avg = rest.reduce((a, r) => a + r.u, 0) / rest.length;
  if (max.u < 0.93 || avg > 0.86) return null;
  return {
    sev: 1,
    team: '생산',
    fac: max.fs[0].id,
    text: `지금 병목은 ${max.name}입니다. 가동률 ${Math.round(max.u * 100)}%, 나머지 공정은 평균 ${Math.round(avg * 100)}%`,
    todo: '병목 공정의 능력을 늘리면 전체 생산이 늘어납니다. 다른 공정을 늘려도 소용이 없습니다',
    wiki: 'flow',
    win: 'flow',
  };
}

/** 강종별 규격 여유를 계산한다(품질 창) */
export function specTable(sim: Sim) {
  return FAMILIES.map((k) => {
    const src = k === 'RB' ? 'billet' : `slab_${k}`;
    const has = sim.stock(src as Mat) > 0 || (sim.s.flows[`p:${src}`] ?? 0) > 5;
    const fc = has ? null : sim.forecast(k);
    return { k, info: FAMILY[k], attr: fc?.at ?? sim.attr(src as Mat), has, plan: !!fc };
  });
}
