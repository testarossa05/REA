// 돌발상황: 현장에서 실제로 마주치는 판단 문제. 선택지마다 결과와 이유를 설명한다.
import { MAT } from '../sim/materials';
import { COEF, clamp, has } from '../sim/recipes';
import { chance, weighted } from '../sim/rng';
import type { Sim } from '../sim/sim';
import type { FacType, Facility } from '../sim/types';

export interface IncidentOption {
  label: string;
  /** 정답 여부: 2 최선, 1 무난, 0 잘못 */
  grade: 0 | 1 | 2;
  result: string;
  run: (sim: Sim, f: Facility) => void;
}

export interface IncidentDef {
  id: string;
  title: string;
  kind: 'tech' | 'biz';
  /** 대상 설비(없으면 회사 전체 사건) */
  at?: FacType[];
  /** 발생 가중치. 0이면 발생하지 않는다 */
  w: (sim: Sim, f: Facility | null) => number;
  text: string;
  /** 판단에 쓸 단서 */
  clue: string;
  options: IncidentOption[];
  lesson: string;
  wiki: string;
}

const cash = (sim: Sim, v: number, k: 'maint' | 'penalty' | 'other' = 'maint') => sim.pay(k, v);
const slow = (f: Facility, v: number, days: number) => {
  f.derate = Math.max(f.derate, v);
  f.derateLeft = Math.max(f.derateLeft, days);
};
const wear = (f: Facility, v: number) => {
  f.cond = clamp(f.cond - v, 5, 100);
};
const trust = (sim: Sim, v: number) => {
  sim.s.trust = clamp(sim.s.trust + v, 0, 100);
};
const safe = (sim: Sim, v: number) => {
  sim.s.safeScore = clamp(sim.s.safeScore + v, 0, 100);
};
const env = (sim: Sim, v: number) => {
  sim.s.envScore = clamp(sim.s.envScore + v, 0, 100);
};
const morale = (sim: Sim, v: number) => {
  sim.s.morale = clamp(sim.s.morale + v, 0, 100);
};
const rk = (sim: Sim, f: Facility | null) => (f ? (sim.rec.get(f.id)?.risk ?? 1) : 1);
const running = (f: Facility | null) => !!f && f.state === 'run' && f.util > 0.2;

export const INCIDENTS: IncidentDef[] = [
  // ───────────── 기술 ─────────────
  {
    id: 'hang',
    title: '고로 걸림(Hanging)',
    kind: 'tech',
    at: ['bf1', 'bf2'],
    w: (sim, f) => (running(f) ? 1.2 * rk(sim, f) : 0),
    text: '장입물이 내려오지 않는다. 풍압이 평소보다 0.4bar 올랐고 노정가스 온도 편차가 커졌다. 장입물이 아치처럼 얽혀 노벽에 걸린 것으로 보인다.',
    clue: '풍압 상승은 가스 통로가 막혔다는 신호다. 노 하부에서는 코크스가 계속 타서 빈 공간이 커지고 있다.',
    options: [
      {
        label: '풍량을 급히 줄였다 되살려(감풍) 장입물을 떨어뜨린다',
        grade: 2,
        result: '감풍으로 가스 압력이 빠지자 걸려 있던 장입물이 한꺼번에 내려앉았다. 이후 풍량을 단계적으로 회복했다.',
        run: (_s, f) => slow(f, 0.35, 1.5),
      },
      {
        label: '풍량을 더 올려 밀어붙인다',
        grade: 0,
        result: '풍압이 한계를 넘었다. 장입물이 갑자기 무너지며(slip) 찬 원료가 노 하부로 쏟아졌고 노열이 크게 떨어졌다.',
        run: (_s, f) => {
          f.heat = clamp(f.heat - 38, 15, 100);
          wear(f, 9);
          slow(f, 0.5, 4);
        },
      },
      {
        label: '조업 조건을 유지하며 지켜본다',
        grade: 0,
        result: '걸림이 길어지며 빈 공간이 커졌다가 결국 크게 무너졌다. 풍구 두 개가 녹은 쇳물에 손상됐다.',
        run: (sim, f) => {
          f.heat = clamp(f.heat - 22, 15, 100);
          cash(sim, 14);
          slow(f, 0.4, 3);
        },
      },
    ],
    lesson: '걸림은 통기성 문제다. 먼저 풍량을 줄여 상향 가스력을 낮추고, 원인(코크스 강도, 소결광 분율, 과도한 풍량·화염온도)을 찾아 고친다.',
    wiki: 'bf',
  },
  {
    id: 'chill',
    title: '고로 노열 저하',
    kind: 'tech',
    at: ['bf1', 'bf2'],
    w: (sim, f) => (running(f) ? 0.7 * rk(sim, f) + (f!.kpi.raft < 2100 ? 1.5 : 0) : 0),
    text: '최근 출선 세 번 연속으로 용선 온도가 1,500℃에서 1,455℃까지 떨어졌고 [Si]도 0.2%로 낮아졌다. 슬래그가 끈적해져 출재가 더디다.',
    clue: '용선 온도와 [Si]가 함께 내려가면 노 하부의 열이 모자란 것이다. 노열은 반응이 느려 6~8시간 뒤에야 효과가 나타난다.',
    options: [
      {
        label: '코크스비를 올리고 풍량을 줄여 장입물이 천천히 내려오게 한다',
        grade: 2,
        result: '추가 코크스가 하부에 도달한 반나절 뒤부터 용선 온도가 회복됐다. 생산은 조금 줄었지만 노 상태는 안정됐다.',
        run: (_s, f) => slow(f, 0.2, 2),
      },
      {
        label: '물량이 급하니 풍량을 더 올린다',
        grade: 0,
        result: '장입물이 더 빨리 내려와 환원이 덜 된 원료가 하부에서 열을 빼앗았다. 용선이 굳기 시작해 풍구를 막고 겨우 살렸다.',
        run: (sim, f) => {
          f.heat = clamp(f.heat - 45, 12, 100);
          cash(sim, 20);
          slow(f, 0.5, 5);
        },
      },
      {
        label: '열풍온도만 조금 올린다',
        grade: 1,
        result: '방향은 맞지만 폭이 부족했다. 이틀에 걸쳐 천천히 회복됐다.',
        run: (_s, f) => {
          f.heat = clamp(f.heat - 10, 20, 100);
          slow(f, 0.25, 3);
        },
      },
    ],
    lesson: '노열 관리는 뒤늦게 반응하는 큰 배를 모는 것과 같다. 온도·[Si] 추세를 보고 미리, 충분히 움직인다.',
    wiki: 'bf',
  },
  {
    id: 'tuyere',
    title: '풍구 파손 의심',
    kind: 'tech',
    at: ['bf1', 'bf2'],
    w: (sim, f) => (running(f) ? 0.6 * rk(sim, f) : 0),
    text: '냉각수 배출량이 급수량보다 시간당 1.8톤 적고, 노정가스의 수소 농도가 갑자기 올랐다.',
    clue: '냉각수가 노 안으로 새면 물이 분해되어 수소가 된다. 그만큼 노열도 빼앗긴다.',
    options: [
      {
        label: '계획에 없던 휴풍을 잡아 새는 풍구를 교체한다',
        grade: 2,
        result: '8시간 휴풍으로 풍구 한 개를 교체했다. 생산 손실은 있었지만 노냉 사고를 막았다.',
        run: (sim, f) => {
          cash(sim, 6);
          slow(f, 0.6, 1);
        },
      },
      {
        label: '해당 풍구의 급수를 조이고 다음 정기휴풍까지 버틴다',
        grade: 1,
        result: '누수는 줄었지만 풍구가 타들어가 결국 며칠 뒤 멈춰야 했다.',
        run: (sim, f) => {
          cash(sim, 12);
          f.heat = clamp(f.heat - 12, 20, 100);
          slow(f, 0.4, 3);
        },
      },
      {
        label: '계기 오차로 보고 넘긴다',
        grade: 0,
        result: '밤사이 다량의 물이 노 안으로 들어가 노열이 급락했다. 긴급 휴풍과 복구에 큰 비용이 들었다.',
        run: (sim, f) => {
          f.heat = clamp(f.heat - 45, 12, 100);
          cash(sim, 35);
          sim.breakdown(f, 3);
          safe(sim, -6);
        },
      },
    ],
    lesson: '급수·배수 유량차와 노정가스 H₂는 풍구 누수의 대표 지표다. 서로 다른 두 신호가 같은 방향을 가리키면 계기 오차가 아니다.',
    wiki: 'bf',
  },
  {
    id: 'cokepush',
    title: '코크스 압출 저항 상승',
    kind: 'tech',
    at: ['coke'],
    w: (_s, f) => (running(f) ? 0.8 + (f!.params.time < 18 ? 1.5 : 0) : 0),
    text: '압출기 부하전류가 평소보다 30% 높다. 코크스가 탄화실 벽에서 잘 떨어지지 않는다.',
    clue: '덜 익은 코크스는 수축이 부족해 벽에 붙는다. 무리하게 밀면 규석 벽돌이 무너진다.',
    options: [
      {
        label: '해당 탄화실의 건류시간을 늘려 충분히 수축시킨 뒤 민다',
        grade: 2,
        result: '두 시간 더 구운 뒤 문제없이 밀려 나왔다. 벽체도 무사하다.',
        run: (_s, f) => slow(f, 0.15, 2),
      },
      {
        label: '압출력을 최대로 올려 밀어낸다',
        grade: 0,
        result: '벽돌이 밀려 균열이 생겼다. 인접 탄화실까지 가스가 새어 장기 보수에 들어갔다.',
        run: (sim, f) => {
          wear(f, 18);
          cash(sim, 28);
          slow(f, 0.3, 12);
          env(sim, -5);
        },
      },
      {
        label: '문을 열고 사람이 긁어낸다',
        grade: 0,
        result: '고열 작업 중 화상 재해가 발생했다. 안전보건 당국의 점검이 이어졌다.',
        run: (sim, f) => {
          safe(sim, -14);
          morale(sim, -8);
          cash(sim, 10, 'penalty');
          slow(f, 0.3, 4);
        },
      },
    ],
    lesson: '코크스로는 한 번 세우면 30~40년을 쓴다. 벽체를 상하게 하는 무리한 압출이 가장 비싼 실수다.',
    wiki: 'coke',
  },
  {
    id: 'sinterfine',
    title: '소결광 분율 증가',
    kind: 'tech',
    at: ['sinter'],
    w: (sim, f) => (running(f) ? 0.5 + Math.max(0, 85 - (sim.rec.get(f!.id)?.kpi.sinterQ ?? 85)) * 0.08 : 0),
    text: '고로에서 연락이 왔다. 소결광에 5mm 이하 가루가 늘어 통기성이 나빠졌다고 한다. 장마로 원료야드의 수분이 높다.',
    clue: '원료 수분이 높으면 의사입자가 무너지고, 화염전선이 바닥까지 닿지 않아 덜 구워진다.',
    options: [
      {
        label: '대차 속도를 낮추고 생석회를 늘려 조립을 강화한다',
        grade: 2,
        result: '생석회가 수분을 잡으며 입자를 키웠다. 속도를 늦춘 만큼 끝까지 구워져 강도가 회복됐다.',
        run: (_s, f) => slow(f, 0.12, 3),
      },
      {
        label: '분코크스만 크게 늘린다',
        grade: 1,
        result: '강도는 조금 올랐지만 FeO가 늘어 환원성이 떨어졌다. 고로 코크스비가 며칠 올랐다.',
        run: (sim) => cash(sim, 8, 'other'),
      },
      {
        label: '고로에서 알아서 체질하도록 둔다',
        grade: 0,
        result: '체로 걸러낸 반광이 되돌아와 소결 생산이 줄고 고로는 통기성 악화로 감풍했다.',
        run: (sim, f) => {
          slow(f, 0.3, 5);
          for (const b of sim.list('bf1', 'bf2')) if (b.state === 'run') slow(b, 0.15, 4);
        },
      },
    ],
    lesson: '소결은 고로의 예비처리다. 앞 공정의 작은 품질 저하가 뒤 공정에서는 몇 배의 손실로 돌아온다.',
    wiki: 'sinter',
  },
  {
    id: 'slop',
    title: '전로 슬로핑(Slopping)',
    kind: 'tech',
    at: ['bof'],
    w: (sim, f) => (running(f) ? 1.0 * rk(sim, f) : 0),
    text: '취련 6분째, 거품이 부푼 슬래그가 노구 위로 넘치려 한다. 오늘 용선은 [Si]가 높았다.',
    clue: '산소 랜스가 높으면 FeO가 쌓여 슬래그가 묽어지고, 뒤늦게 탄소와 한꺼번에 반응해 폭발적으로 거품이 인다.',
    options: [
      {
        label: '랜스를 내려 강하게 불고 산소 유량을 잠시 줄인다',
        grade: 2,
        result: '강한 제트가 슬래그의 FeO를 소모하며 거품이 가라앉았다. 쇳물 손실 없이 취련을 마쳤다.',
        run: (_s, f) => slow(f, 0.05, 1),
      },
      {
        label: '랜스를 올려 부드럽게 분다',
        grade: 0,
        result: 'FeO가 더 쌓여 거품이 폭발적으로 늘었다. 수십 톤의 슬래그와 쇳물이 노 밖으로 넘쳤다.',
        run: (sim, f) => {
          cash(sim, 18);
          env(sim, -7);
          safe(sim, -6);
          slow(f, 0.4, 2);
        },
      },
      {
        label: '취련을 멈추고 노를 기울여 슬래그를 뺀다',
        grade: 1,
        result: '넘치지는 않았지만 온도가 떨어져 재취련을 했다. 한 시간 가까이 밀렸다.',
        run: (sim, f) => {
          cash(sim, 4, 'other');
          slow(f, 0.2, 1.5);
        },
      },
    ],
    lesson: '슬로핑은 슬래그 속 FeO가 쌓였다가 한꺼번에 터지는 현상이다. 용선 [Si]가 높을수록 슬래그가 많아 위험하므로 예비처리로 낮추는 것이 근본 대책이다.',
    wiki: 'bof',
  },
  {
    id: 'blowback',
    title: '종점 인(P) 미달',
    kind: 'tech',
    at: ['bof'],
    w: (sim, f) => (running(f) ? 0.7 + (has(f!, 'hmpt') ? 0 : 0.4) + (sim.planShare().LP > 0.05 ? 0.6 : 0) : 0),
    text: '고급강 히트의 종점 분석 결과 [P]가 0.021%로 규격(0.010%)을 넘었다. 온도는 1,685℃로 높게 나왔다.',
    clue: '탈인은 온도가 낮고, 염기도와 FeO가 높을수록 잘 된다.',
    options: [
      {
        label: '냉각재로 온도를 내리고 생석회를 더 넣어 재취련한다',
        grade: 2,
        result: '온도를 1,650℃로 낮추고 고염기도 슬래그를 만들자 [P]가 규격 안으로 들어왔다.',
        run: (sim, f) => {
          cash(sim, 2, 'other');
          slow(f, 0.08, 1);
        },
      },
      {
        label: '산소만 더 불어 태운다',
        grade: 0,
        result: '온도가 더 올라 인이 슬래그에서 쇳물로 되돌아갔다(복인). 철 손실만 늘고 히트는 일반강으로 격하됐다.',
        run: (sim, f) => {
          cash(sim, 12, 'other');
          wear(f, 3);
          trust(sim, -1);
        },
      },
      {
        label: '일반강으로 강종을 바꿔 출강한다',
        grade: 1,
        result: '규격이 느슨한 일반강으로 돌렸다. 손실은 작지만 고급강 납기가 빠듯해졌다.',
        run: (sim) => cash(sim, 4, 'other'),
      },
    ],
    lesson: '탈탄은 고온이, 탈인은 저온이 유리하다. 두 요구가 충돌하기 때문에 전로 앞에서 인을 미리 빼는 용선예비처리가 생겨났다.',
    wiki: 'bof',
  },
  {
    id: 'electrode',
    title: '전극 절손',
    kind: 'tech',
    at: ['eaf'],
    w: (sim, f) => (running(f) ? 1.1 * rk(sim, f) : 0),
    text: '용해 초기에 굉음과 함께 2번 전극이 부러졌다. 부러진 2톤짜리 흑연이 스크랩 더미에 박혀 있다.',
    clue: '무너진 대형 스크랩이 전극을 쳤거나, 비전도성 물질 위로 전극이 내려가 눌렸을 때 부러진다.',
    options: [
      {
        label: '전원을 차단하고 크레인으로 꺼낸 뒤 장입 순서를 바꾼다(대형 스크랩은 아래로)',
        grade: 2,
        result: '한 시간 만에 복구했다. 이후 가벼운 스크랩을 위에 올려 전극이 부드럽게 파고들게 했다.',
        run: (sim, f) => {
          cash(sim, 3);
          slow(f, 0.12, 1);
        },
      },
      {
        label: '부러진 채로 통전해 녹여 버린다',
        grade: 0,
        result: '흑연이 녹지 않고 떠다니며 탄소가 급등했다. 성분을 맞추느라 산소를 퍼부어 실수율까지 나빠졌다.',
        run: (sim, f) => {
          cash(sim, 9, 'other');
          slow(f, 0.3, 2);
          wear(f, 4);
        },
      },
      {
        label: '작업자가 노 위로 올라가 직접 끌어낸다',
        grade: 0,
        result: '노 상부 작업 중 추락 위험 상황이 발생해 작업중지 명령을 받았다.',
        run: (sim, f) => {
          safe(sim, -12);
          cash(sim, 8, 'penalty');
          sim.breakdown(f, 2);
        },
      },
    ],
    lesson: '전극비는 전기로 가공비에서 큰 몫을 차지한다. 장입 배치(무거운 것은 가운데 아래, 가벼운 것은 위)와 전극 승강 제어가 절손을 막는다.',
    wiki: 'eaf',
  },
  {
    id: 'wetscrap',
    title: '젖은 스크랩 반입',
    kind: 'tech',
    at: ['eaf', 'bof'],
    w: (_s, f) => (running(f) ? 0.7 : 0),
    text: '집중호우 뒤 들어온 압축 스크랩에서 물이 떨어진다. 장입 시간이 다가오고 있다.',
    clue: '쇳물 속에 갇힌 물은 순식간에 1,700배 부피의 수증기로 팽창한다.',
    options: [
      {
        label: '반입을 보류하고 건조·선별한 뒤 다른 스크랩으로 대체한다',
        grade: 2,
        result: '재고 스크랩으로 바꿔 조업을 이어갔다. 젖은 물량은 납품업체에 품질 이의를 제기했다.',
        run: (sim) => {
          cash(sim, 1.5, 'other');
          safe(sim, 2);
        },
      },
      {
        label: '일정이 급하니 그대로 장입한다',
        grade: 0,
        result: '수증기 폭발로 쇳물이 튀어 집진 덕트와 운전실 창이 파손됐다. 부상자가 나왔다.',
        run: (sim, f) => {
          safe(sim, -18);
          morale(sim, -10);
          cash(sim, 30, 'penalty');
          sim.breakdown(f, 4);
        },
      },
      {
        label: '양을 반으로 나눠 두 번에 넣는다',
        grade: 0,
        result: '작은 폭발이 두 번 일어났다. 다행히 다친 사람은 없었지만 노체가 상했다.',
        run: (sim, f) => {
          safe(sim, -8);
          wear(f, 8);
          cash(sim, 8);
        },
      },
    ],
    lesson: '제강에서 물은 가장 위험한 이물질이다. 밀폐된 캔·압축괴·적설은 장입 전에 반드시 걸러낸다.',
    wiki: 'safety',
  },
  {
    id: 'breakout',
    title: '브레이크아웃 경보',
    kind: 'tech',
    at: ['ccm_s', 'ccm_b'],
    w: (sim, f) => (running(f) ? 0.8 * rk(sim, f) : 0),
    text: '몰드 열전대의 온도 분포가 V자 모양으로 아래로 번지고 있다. 껍질이 몰드 벽에 들러붙어(sticking) 찢어지기 직전이다.',
    clue: '찢어진 자리가 몰드 출구에 닿기 전에 새 껍질이 자랄 시간을 벌어야 한다.',
    options: [
      {
        label: '즉시 주조속도를 크게 낮춰 응고껍질이 아물 시간을 준다',
        grade: 2,
        result: '속도를 0.3m/분까지 낮추자 찢어진 곳이 다시 굳었다. 해당 구간만 잘라내고 정상속도로 복귀했다.',
        run: (_s, f) => slow(f, 0.12, 1),
      },
      {
        label: '속도를 유지하고 몰드파우더를 더 넣는다',
        grade: 0,
        result: '찢어진 껍질 사이로 쇳물이 터져 나와 세그먼트 롤을 뒤덮었다. 굳은 쇳덩이를 산소로 잘라내는 데 며칠이 걸렸다.',
        run: (sim, f) => {
          cash(sim, 40);
          wear(f, 15);
          sim.breakdown(f, 5, `${sim.nameOf(f)} 브레이크아웃 발생`);
          safe(sim, -5);
        },
      },
      {
        label: '주조를 완전히 멈춘다',
        grade: 1,
        result: '터지지는 않았지만 연연주가 끊겼다. 턴디시와 남은 용강을 버리고 다시 준비했다.',
        run: (sim, f) => {
          cash(sim, 9, 'other');
          slow(f, 0.5, 1);
        },
      },
    ],
    lesson: '들러붙은 껍질은 몰드 상부에서 찢어져 아래로 내려온다. 브레이크아웃 예지시스템은 이 온도 패턴을 잡아 자동으로 감속한다.',
    wiki: 'ccm',
  },
  {
    id: 'nozzle',
    title: '침지노즐 막힘',
    kind: 'tech',
    at: ['ccm_s', 'ccm_b'],
    w: (sim, f) => (running(f) ? 0.7 + (f!.params.sh < 20 ? 1.2 : 0) + (sim.planShare().IF > 0.05 ? 0.4 : 0) : 0),
    text: '스토퍼 개도가 계속 커지는데 탕면은 내려간다. 침지노즐 안벽에 알루미나가 달라붙어 막히고 있다.',
    clue: '탈산 생성물 Al₂O₃는 고체로 남아 내화물에 붙는다. Ca을 넣으면 액상 개재물로 바뀐다.',
    options: [
      {
        label: '노즐을 교체하고 다음 히트부터 Ca 처리를 한다',
        grade: 2,
        result: '빠른 교환장치로 노즐을 바꿨다. 칼슘 처리로 개재물이 액상이 되면서 막힘이 사라졌다.',
        run: (sim, f) => {
          cash(sim, 2, 'other');
          slow(f, 0.08, 1);
        },
      },
      {
        label: '과열도를 크게 올려 녹여 낸다',
        grade: 0,
        result: '알루미나는 2,000℃가 넘어야 녹는다. 막힘은 그대로인데 중심편석과 브레이크아웃 위험만 커졌다.',
        run: (sim, f) => {
          cash(sim, 7, 'other');
          slow(f, 0.2, 3);
          trust(sim, -1);
        },
      },
      {
        label: '산소로 노즐을 불어 뚫는다',
        grade: 1,
        result: '막힘은 뚫렸지만 떨어져 나온 개재물이 슬래브에 들어가 일부가 불량 판정을 받았다.',
        run: (sim) => cash(sim, 6, 'other'),
      },
    ],
    lesson: '용강 청정도는 제강부터 연주까지 이어지는 싸움이다. 개재물은 없애는 것만큼 모양과 상태를 바꾸는 것이 중요하다.',
    wiki: 'ccm',
  },
  {
    id: 'cobble',
    title: '열연 꼬임(Cobble)',
    kind: 'tech',
    at: ['hsm', 'barmill'],
    w: (sim, f) => (running(f) ? 0.8 * rk(sim, f) : 0),
    text: '사상압연 5번 스탠드에서 판이 옆으로 치우치며 접혀 설비 사이에 뒤엉켰다. 뒤따르는 바가 이미 가열로를 나왔다.',
    clue: '한쪽 롤갭이 좁으면 그쪽이 더 늘어나 판이 반대쪽으로 쏠린다.',
    options: [
      {
        label: '라인을 세우고 잔재를 제거한 뒤 롤 레벨링과 온도 편차를 점검한다',
        grade: 2,
        result: '두 시간 만에 재개했다. 좌우 롤갭 차이 0.05mm를 바로잡은 뒤로 같은 문제가 없다.',
        run: (sim, f) => {
          cash(sim, 4);
          slow(f, 0.15, 1);
        },
      },
      {
        label: '뒤따르는 바를 통과시켜 밀어낸다',
        grade: 0,
        result: '두 장이 겹쳐 물리며 작업롤이 부러졌다. 롤 교체와 감속기 점검에 며칠이 걸렸다.',
        run: (sim, f) => {
          cash(sim, 24);
          sim.breakdown(f, 3);
        },
      },
      {
        label: '압연속도를 낮춰 계속한다',
        grade: 1,
        result: '속도를 낮춘 만큼 판이 식어 온도 불량이 이어졌다. 반나절 뒤 결국 세우고 점검했다.',
        run: (sim, f) => {
          cash(sim, 6, 'other');
          slow(f, 0.3, 2);
        },
      },
    ],
    lesson: '압연에서 문제가 보이면 뒤 소재부터 멈춘다. 사행(판 쏠림)은 롤갭 좌우 차이와 폭방향 온도 편차에서 온다.',
    wiki: 'hsm',
  },
  {
    id: 'rollmark',
    title: '냉연 표면 롤마크',
    kind: 'tech',
    at: ['crm', 'cgl'],
    w: (_s, f) => (running(f) ? 0.8 : 0),
    text: '자동차사로 나갈 코일에서 1.9m 간격으로 반복되는 옅은 자국이 발견됐다.',
    clue: '반복 간격 = π × 롤 지름. 1.9m면 지름 약 605mm인 롤이다.',
    options: [
      {
        label: '간격으로 원인 롤을 특정해 교체하고, 해당 구간 코일을 격리한다',
        grade: 2,
        result: '조질압연기 작업롤에서 작은 흠을 찾았다. 결함 코일은 건재용으로 돌리고 고객에게 먼저 알렸다.',
        run: (sim, f) => {
          cash(sim, 3, 'other');
          trust(sim, 1.5);
          slow(f, 0.1, 1);
        },
      },
      {
        label: '육안으로 잘 안 보이니 그대로 출하한다',
        grade: 0,
        result: '도장 후 자국이 드러났다. 고객 라인이 멈췄고 클레임과 대책회의가 이어졌다.',
        run: (sim) => {
          cash(sim, 30, 'penalty');
          trust(sim, -10);
        },
      },
      {
        label: '모든 롤을 교체한다',
        grade: 1,
        result: '문제는 사라졌지만 원인을 모른 채 하루를 세웠다.',
        run: (sim, f) => {
          cash(sim, 8);
          slow(f, 0.6, 1);
        },
      },
    ],
    lesson: '주기성 결함은 간격이 곧 범인의 지름이다. 원인을 좁혀야 정지시간과 비용이 줄어든다.',
    wiki: 'crm',
  },
  {
    id: 'dross',
    title: '도금욕 드로스 급증',
    kind: 'tech',
    at: ['cgl'],
    w: (_s, f) => (running(f) ? 0.7 + (f!.params.pot > 466 ? 1.4 : 0) : 0),
    text: '도금욕 바닥과 표면에 찌꺼기가 늘고 강판에 좁쌀 같은 돌기가 붙는다.',
    clue: '욕 온도가 오르내리면 철의 용해도가 바뀌어 Fe-Zn·Fe-Al 화합물이 석출된다. 욕 중 Al 농도도 영향을 준다.',
    options: [
      {
        label: '욕 온도를 460℃로 안정시키고 Al 농도를 맞춘 뒤 부유 드로스를 걷어낸다',
        grade: 2,
        result: '석출이 멈추고 표면이 깨끗해졌다. 아연 손실도 줄었다.',
        run: (sim, f) => {
          cash(sim, 2, 'other');
          slow(f, 0.1, 1);
        },
      },
      {
        label: '온도를 480℃로 올려 녹인다',
        grade: 0,
        result: '잠시 줄어드는 듯했지만 강판에서 녹아 나온 철이 늘어 식을 때 더 많이 석출됐다. 포트롤도 침식됐다.',
        run: (sim, f) => {
          cash(sim, 11);
          wear(f, 9);
          trust(sim, -2);
        },
      },
      {
        label: '부착량을 늘려 돌기를 덮는다',
        grade: 0,
        result: '돌기는 그대로 드러났고 아연값만 더 들었다.',
        run: (sim) => {
          cash(sim, 9, 'other');
          trust(sim, -2);
        },
      },
    ],
    lesson: '도금욕은 온도보다 온도의 안정이 중요하다. 용해도 변화가 드로스를 만든다.',
    wiki: 'cgl',
  },
  {
    id: 'gasleak',
    title: '일산화탄소(CO) 누출 경보',
    kind: 'tech',
    at: ['bf1', 'bf2', 'bof', 'power', 'coke'],
    w: (sim, f) => (running(f) ? 0.35 + Math.max(0, 75 - f!.cond) * 0.03 + (sim.s.staff.safety < 2 ? 0.4 : 0) : 0),
    text: '가스 배관 플랜지 부근 감지기가 CO 180ppm을 가리킨다. 정비 작업자 두 명이 근처에 있다.',
    clue: 'CO는 색도 냄새도 없다. 고로가스의 20% 이상이 CO다. 1,000ppm을 넘으면 한두 시간 안에 의식을 잃을 수 있다.',
    options: [
      {
        label: '작업자를 바람이 불어오는 쪽으로 대피시키고, 공기호흡기를 갖춘 팀이 차단·퍼지한다',
        grade: 2,
        result: '인원 확인 후 배관을 차단하고 질소로 치환했다. 노후 개스킷이 원인이었다.',
        run: (sim, f) => {
          cash(sim, 3);
          safe(sim, 4);
          slow(f, 0.2, 1);
        },
      },
      {
        label: '작업자에게 빨리 조이고 나오라고 지시한다',
        grade: 0,
        result: '작업자가 현장에서 쓰러졌다. 구조하러 들어간 동료까지 중독되는 2차 재해로 번졌다.',
        run: (sim, f) => {
          safe(sim, -22);
          morale(sim, -14);
          cash(sim, 45, 'penalty');
          sim.breakdown(f, 4);
        },
      },
      {
        label: '환기 팬을 돌리고 농도를 지켜본다',
        grade: 1,
        result: '농도는 내려갔지만 누출은 계속됐다. 다음 근무조가 다시 경보를 받고 차단했다.',
        run: (sim, f) => {
          safe(sim, -4);
          slow(f, 0.3, 2);
        },
      },
    ],
    lesson: '가스 사고는 구조자가 더 많이 다친다. 대피 → 확인 → 보호구 → 차단 순서를 지킨다.',
    wiki: 'safety',
  },
  {
    id: 'h2crack',
    title: '후판 수소 균열 의심',
    kind: 'tech',
    at: ['plate'],
    w: (sim, f) => (running(f) ? 0.4 + (sim.has('rh') ? 0 : 0.6) : 0),
    text: '초음파 탐상에서 두꺼운 후판의 중심부에 미세한 반사가 잡혔다. 압연한 지 이틀이 지났다.',
    clue: '강 속에 갇힌 수소는 시간이 지나 중심편석부에 모여 압력을 만든다(지연균열).',
    options: [
      {
        label: '서랭 야드에 겹쳐 쌓아 천천히 식히고, RH 탈수소와 경압하 조건을 재점검한다',
        grade: 2,
        result: '겹쳐 쌓은 판에서 수소가 천천히 빠져나갔다. 이후 물량에서는 반사가 사라졌다.',
        run: (sim) => {
          cash(sim, 3, 'other');
          trust(sim, 0.5);
        },
      },
      {
        label: '표면을 갈아내고 출하한다',
        grade: 0,
        result: '결함은 표면이 아니라 중심부에 있었다. 조선소 용접 중 층상균열이 발견돼 전량 반품됐다.',
        run: (sim) => {
          cash(sim, 32, 'penalty');
          trust(sim, -9);
        },
      },
      {
        label: '전량 스크랩 처리한다',
        grade: 1,
        result: '안전한 선택이지만 비쌌다. 원인도 그대로 남았다.',
        run: (sim) => cash(sim, 16, 'other'),
      },
    ],
    lesson: '수소는 ppm 단위에서도 두꺼운 강판을 망친다. RH 탈가스, 중심편석 저감, 서랭이 한 묶음의 대책이다.',
    wiki: 'plate',
  },

  // ───────────── 경영 ─────────────
  {
    id: 'claim',
    title: '고객 품질 클레임',
    kind: 'biz',
    w: (sim) => (sim.s.totals.sold > 20000 ? 0.9 : 0),
    text: '고객사가 용접부 균열을 이유로 납품 물량 전체의 교환과 라인 정지 손실 보상을 요구해 왔다. 사진 몇 장 말고는 근거자료가 없다.',
    clue: '계약의 보증 조항은 보통 하자 물량의 교환으로 책임을 한정하고, 간접손실은 제외한다.',
    options: [
      {
        label: '접수를 확인하고 시편 확보와 공동 조사를 제안한다. 책임 여부는 판정 뒤로 미룬다',
        grade: 2,
        result: '공동 분석 결과 일부는 용접조건 문제로 밝혀졌다. 하자가 확인된 물량만 교환하고 재발방지대책을 냈다.',
        run: (sim) => {
          cash(sim, 5, 'penalty');
          trust(sim, 2.5);
        },
      },
      {
        label: '관계를 위해 전액 보상을 약속한다',
        grade: 0,
        result: '원인도 모른 채 책임을 인정한 셈이 됐다. 간접손실 청구까지 이어졌다.',
        run: (sim) => {
          cash(sim, 38, 'penalty');
          trust(sim, 1);
        },
      },
      {
        label: '우리 책임이 아니라며 거절한다',
        grade: 0,
        result: '고객은 다른 제철소로 물량을 돌렸다. 업계에 소문도 났다.',
        run: (sim) => trust(sim, -11),
      },
    ],
    lesson: '클레임 초기 대응의 핵심은 사실 확보와 권리 유보다. 책임을 인정하지도 부정하지도 않으면서 신속히 조사한다.',
    wiki: 'contract',
  },
  {
    id: 'dust',
    title: '비산먼지 주민 민원',
    kind: 'biz',
    w: (sim) => (sim.s.envScore < 72 && sim.s.facs.some((f) => f.type === 'yard' || f.type === 'eaf') ? 0.6 + (72 - sim.s.envScore) * 0.04 : 0),
    text: '강풍이 분 다음 날, 주민들이 베란다에 쌓인 먼지 사진을 들고 찾아왔다. 지역 언론도 취재를 시작했다.',
    clue: '측정자료가 없으면 논의가 감정싸움이 된다.',
    options: [
      {
        label: '공동 측정을 제안하고 살수·표면경화제·방풍림 등 단기대책과 투자계획을 공개한다',
        grade: 2,
        result: '주민대표와 측정지점을 함께 정했다. 실제 농도와 저감 일정이 공개되자 분위기가 누그러졌다.',
        run: (sim) => {
          cash(sim, 6, 'other');
          env(sim, 9);
        },
      },
      {
        label: '법적 기준 이내라는 보도자료만 낸다',
        grade: 0,
        result: '틀린 말은 아니었지만 불신만 커졌다. 지자체가 특별점검에 나섰다.',
        run: (sim) => {
          env(sim, -10);
          cash(sim, 8, 'penalty');
        },
      },
      {
        label: '세차비와 위로금을 지급한다',
        grade: 1,
        result: '당장은 조용해졌지만 바람이 불 때마다 같은 일이 반복됐다.',
        run: (sim) => {
          cash(sim, 9, 'other');
          env(sim, 2);
        },
      },
    ],
    lesson: '환경 갈등은 배출량만큼이나 신뢰의 문제다. 근본 대책은 원료야드 밀폐화와 집진 강화다.',
    wiki: 'env',
  },
  {
    id: 'powercut',
    title: '전력 수요조절 요청',
    kind: 'biz',
    w: (sim) => (sim.s.en.grid > 40 ? 0.9 : 0),
    text: '한파로 전력 예비율이 떨어졌다. 전력거래소가 내일 저녁 네 시간 부하 감축을 요청하고 감축량에 보상을 제시했다.',
    clue: '전기로와 정련로는 멈췄다 켜기 쉽지만, 고로·코크스로·연주는 갑자기 세울 수 없다.',
    options: [
      {
        label: '전기로 용해 일정을 심야로 옮기고 연속공정은 유지한다',
        grade: 2,
        result: '감축 보상금을 받았고 생산 손실도 거의 없었다.',
        run: (sim) => {
          sim.earn('byprod', 8);
          for (const f of sim.list('eaf')) if (f.state === 'run') slow(f, 0.12, 1);
        },
      },
      {
        label: '모든 설비를 일괄 정지한다',
        grade: 0,
        result: '보상금보다 훨씬 큰 재가동 손실이 났다. 고로 노열도 떨어졌다.',
        run: (sim) => {
          for (const f of sim.s.facs) if (f.state === 'run') slow(f, 0.6, 2);
          for (const f of sim.list('bf1', 'bf2')) f.heat = clamp(f.heat - 20, 15, 100);
        },
      },
      {
        label: '생산이 우선이니 거절한다',
        grade: 1,
        result: '생산은 그대로였지만 최대수요 요금이 크게 나왔다.',
        run: (sim) => cash(sim, 7, 'other'),
      },
    ],
    lesson: '제철소의 전력은 원가이자 협상 카드다. 어떤 부하를 옮길 수 있는지 아는 것이 에너지 관리의 출발점이다.',
    wiki: 'energy',
  },
  {
    id: 'orespot',
    title: '철광석 가격 급등 전망',
    kind: 'biz',
    w: (sim) => (sim.list('yard').length > 0 && sim.expected('ore') > 500 ? 0.7 : 0),
    text: '구매팀 보고: 주요 광산 지역에 사이클론이 접근 중이다. 석 달 치를 지금 사 두자는 의견이 나왔다.',
    clue: '재고는 공짜가 아니다. 야드 여유, 현금, 보관 중 품질 저하, 그리고 예측이 빗나갈 가능성을 함께 봐야 한다.',
    options: [
      {
        label: '가격 상한을 정한 계약으로 필요량의 일부만 고정하고 나머지는 시세로 산다',
        grade: 2,
        result: '가격이 올랐을 때 부담을 덜면서도 내렸을 때 손해를 제한했다.',
        run: (sim) => {
          cash(sim, 4, 'other');
          sim.s.market.mult.ore = { v: 1.05, left: 30 };
        },
      },
      {
        label: '차입해서라도 석 달 치를 한꺼번에 산다',
        grade: 0,
        result: '사이클론은 비껴갔다. 비싸게 산 광석이 야드를 메웠고 운전자금이 묶였다.',
        run: (sim) => {
          cash(sim, 22, 'other');
          sim.s.market.mult.ore = { v: 0.92, left: 40 };
        },
      },
      {
        label: '전망은 전망일 뿐, 평소대로 산다',
        grade: 1,
        result: '한 달가량 비싸게 샀지만 무리한 재고도 없었다.',
        run: (sim) => {
          sim.s.market.mult.ore = { v: 1.14, left: 45 };
        },
      },
    ],
    lesson: '원료 구매는 맞히기가 아니라 위험을 나누는 일이다. 고정가·지수연동·재고를 섞어 변동폭을 줄인다.',
    wiki: 'market',
  },
  {
    id: 'ldclaim',
    title: '대형 고객의 납기 단축 요구',
    kind: 'biz',
    w: (sim) => (sim.s.orders.some((o) => o.status === 'active' && o.done < o.qty * 0.7) ? 0.8 : 0),
    text: '주요 고객이 공사 일정이 당겨졌다며 계약 납기를 2주 앞당겨 달라고 한다. 추가 비용 이야기는 없다.',
    clue: '납기 단축은 계약 변경이다. 특근, 생산순서 조정, 다른 고객의 지연 위험이 모두 비용이다.',
    options: [
      {
        label: '분할 납품안을 제시하고, 단축 물량의 할증과 다른 조건을 서면 변경계약으로 정리한다',
        grade: 2,
        result: '급한 물량부터 먼저 보내고 할증을 받았다. 변경 내용은 서면으로 남겼다.',
        run: (sim) => {
          sim.earn('byprod', 6);
          trust(sim, 2);
        },
      },
      {
        label: '구두로 "최선을 다하겠다"고 답한다',
        grade: 0,
        result: '고객은 약속으로 받아들였다. 2주 뒤 지체 책임을 두고 다툼이 벌어졌다.',
        run: (sim) => {
          trust(sim, -7);
          cash(sim, 9, 'penalty');
        },
      },
      {
        label: '계약서대로 하겠다고 거절한다',
        grade: 1,
        result: '문제는 없었지만 고객은 아쉬워했다.',
        run: (sim) => trust(sim, -1.5),
      },
    ],
    lesson: '범위나 일정이 바뀌면 가격과 책임도 함께 바뀌어야 한다. 선의의 구두 약속이 분쟁의 시작이 되는 경우가 많다.',
    wiki: 'contract',
  },
  {
    id: 'cbam',
    title: '탄소 데이터 제출 요구',
    kind: 'biz',
    w: (sim) => (sim.s.totals.sold > 60000 ? 0.6 : 0),
    text: '유럽 수출 고객이 제품의 내재배출량 자료를 요구한다. 자료가 없으면 불리한 기본값을 적용하겠다고 한다.',
    clue: '실측 배출량이 기본값보다 낮으면 자료를 만드는 비용보다 이득이 크다.',
    options: [
      {
        label: '공정별 탄소수지로 배출량을 산정하고 제3자 검증을 받아 제출한다',
        grade: 2,
        result: '실제 배출량이 기본값보다 낮게 나와 고객의 부담이 줄었다. 장기계약 논의도 시작됐다.',
        run: (sim) => {
          cash(sim, 4, 'other');
          trust(sim, 4);
          sim.s.know.co2report = 1;
        },
      },
      {
        label: '업계 평균값을 그대로 써서 보낸다',
        grade: 0,
        result: '검증 단계에서 근거가 없다는 이유로 반려됐다. 신뢰를 잃었다.',
        run: (sim) => {
          trust(sim, -6);
          cash(sim, 6, 'penalty');
        },
      },
      {
        label: '유럽 물량을 포기하고 내수로 돌린다',
        grade: 1,
        result: '당장의 부담은 피했지만 수익성 좋은 시장 하나를 잃었다.',
        run: (sim) => trust(sim, -2),
      },
    ],
    lesson: '이제 철강 제품에는 가격표와 함께 탄소표가 붙는다. 투입 탄소와 산출 탄소의 차이로 배출량을 구하는 탄소수지법이 기본이다.',
    wiki: 'co2',
  },
  {
    id: 'union',
    title: '교대근무 개편 갈등',
    kind: 'biz',
    w: (sim) => (sim.s.morale < 70 && sim.s.facs.length > 8 ? 0.5 + (70 - sim.s.morale) * 0.03 : 0),
    text: '현장에서 피로 누적을 이유로 교대제 개편을 요구한다. 회사는 인건비 증가가 걱정이다.',
    clue: '피로는 사고와 설비 오조작 확률을 높인다. 비용은 인건비만이 아니다.',
    options: [
      {
        label: '한 개 공장에서 시범 운영하고 재해율·생산성 데이터를 함께 평가한다',
        grade: 2,
        result: '석 달 시범 결과 아차사고가 줄고 가동률이 올랐다. 단계적 확대에 합의했다.',
        run: (sim) => {
          cash(sim, 5, 'other');
          morale(sim, 14);
          safe(sim, 6);
        },
      },
      {
        label: '비용을 이유로 논의를 거부한다',
        grade: 0,
        result: '준법투쟁으로 일주일간 생산이 크게 줄었다.',
        run: (sim) => {
          morale(sim, -14);
          for (const f of sim.s.facs) if (f.state === 'run') slow(f, 0.25, 6);
        },
      },
      {
        label: '일시금을 지급하고 마무리한다',
        grade: 1,
        result: '불만은 잠시 가라앉았지만 피로 문제는 남았다.',
        run: (sim) => {
          cash(sim, 14, 'other');
          morale(sim, 5);
        },
      },
    ],
    lesson: '조직 갈등도 공정 문제처럼 다룰 수 있다. 가설을 세우고 작게 시험한 뒤 데이터로 결정한다.',
    wiki: 'safety',
  },
];

export const INCIDENT: Record<string, IncidentDef> = Object.fromEntries(INCIDENTS.map((i) => [i.id, i]));

/** 하루에 한 번 호출. 조업이 거칠수록 자주 일어난다 */
export function pickIncident(sim: Sim): { id: string; fac: number | null } | null {
  const s = sim.s;
  const active = s.facs.filter((f) => f.state === 'run' && f.util > 0.2);
  if (active.length < 3) return null;
  const avgRisk = active.reduce((a, f) => a + (sim.rec.get(f.id)?.risk ?? 1), 0) / active.length;
  const calm = (sim.tech('t_ai') ? COEF.ai : 1) * (1.2 - s.safeScore / 400);
  if (!chance(s, clamp(0.045 * avgRisk * calm, 0.01, 0.25))) return null;
  const items: { v: { id: string; fac: number | null }; w: number }[] = [];
  for (const d of INCIDENTS) {
    const seen = s.incCount[d.id] ?? 0;
    const fresh = 1 / (1 + seen * 1.2);
    if (!d.at) {
      const w = d.w(sim, null) * fresh;
      if (w > 0) items.push({ v: { id: d.id, fac: null }, w });
      continue;
    }
    for (const f of s.facs) {
      if (!d.at.includes(f.type) || f.state !== 'run') continue;
      const w = d.w(sim, f) * fresh;
      if (w > 0) items.push({ v: { id: d.id, fac: f.id }, w: w / Math.max(1, sim.list(...d.at).length) });
    }
  }
  return weighted(s, items);
}

/** 선택지를 적용하고 결과를 돌려준다 */
export function answerIncident(sim: Sim, i: number) {
  const s = sim.s;
  const a = s.incident;
  if (!a) return null;
  const d = INCIDENT[a.id];
  const o = d.options[i];
  const f = a.fac !== null ? sim.fac(a.fac) : undefined;
  const target = f ?? s.facs[0];
  if (target) o.run(sim, target);
  s.incident = null;
  s.incCount[d.id] = (s.incCount[d.id] ?? 0) + 1;
  s.incTotal++;
  if (o.grade === 2) {
    s.incRight++;
    // 좋은 판단은 현장 노하우로 쌓여 연구에 보탬이 된다
    if (!s.know[`inc_${d.id}`]) {
      s.know[`inc_${d.id}`] = 1;
      bonusResearch(sim, 40);
    }
    morale(sim, 1);
  }
  sim.news(o.grade === 2 ? 'good' : o.grade === 1 ? 'info' : 'bad', `${d.title}: ${o.grade === 2 ? '침착하게 대응했다' : o.grade === 1 ? '가까스로 넘겼다' : '피해가 커졌다'}`, a.fac ?? undefined);
  return { def: d, option: o };
}

/** 진행 중인 연구에 점수를 보탠다 */
export function bonusResearch(sim: Sim, pts: number) {
  const s = sim.s;
  if (s.techNow) s.techPts[s.techNow] = (s.techPts[s.techNow] ?? 0) + pts;
  else s.flags.bankPts = (s.flags.bankPts ?? 0) + pts;
}

export const matName = (m: string) => MAT[m]?.name ?? m;
