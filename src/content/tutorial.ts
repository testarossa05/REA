// 안내(튜토리얼): 미니밀은 짓는 순서대로, 일관제철소는 공정을 견학한 뒤 조업을 고치는 순서로 이끈다
import type { GameApi } from '../game/game';
import { offer } from '../sim/orders';
import { scenarioOf } from '../sim/scenarios';
import type { FacType, ProductMat } from '../sim/types';

export interface Step {
  title: string;
  text: string;
  /** 해야 할 일. 끝났는지는 done이 판단한다 */
  todo?: string;
  /** 강조할 도구막대 단추 */
  hot?: string;
  wiki?: string;
  /** 견학 단계: 돌발상황이 끼어들지 않는다 */
  calm?: boolean;
  enter?: (g: GameApi) => void;
  done?: (g: GameApi) => boolean;
}

const has = (t: FacType) => (g: GameApi) => g.sim!.list(t).length > 0;
const par = (t: FacType, k: string, a: number, b: number) => (g: GameApi) => g.sim!.list(t).some((f) => f.params[k] >= a - 1e-6 && f.params[k] <= b + 1e-6);
const seen = (k: string) => (g: GameApi) => g.seen.has(k);
const shut = (g: GameApi, ...ids: string[]) => ids.forEach((id) => g.close(id));
const build = (tab: string) => (g: GameApi) => {
  shut(g, 'goals');
  g.open('build', { tab });
};
/** 설비로 화면을 옮기고 창을 연다 */
const show =
  (t: FacType, tab = 'cut', close: string[] = ['goals', 'build', 'energy', 'flow']) =>
  (g: GameApi) => {
    const f = g.sim!.list(t)[0];
    shut(g, ...close);
    if (!f) return;
    g.openFac(f.id, tab);
    g.scene.focusFac(f.id, 8.5);
  };
const running = (g: GameApi, t: FacType) => g.sim!.live(t).some((f) => f.state === 'run' && f.rate > 200);
/** 계약한 주문이 하나라도 있으면 참 */
const signed = (g: GameApi) => g.sim!.s.orders.some((o) => !['offer', 'expired', 'declined'].includes(o.status));
/** 검토할 견적이 없으면 하나 만들어 둔다 */
const ensureOffer = (m: ProductMat) => (g: GameApi) => {
  const sim = g.sim!;
  if (!signed(g) && !sim.s.orders.some((o) => o.status === 'offer' && o.mat === m)) offer(sim, m);
};
const goalLine = (id: string) => {
  const sc = scenarioOf(id);
  return `${sc.years}년 안에 ${sc.goals.map((g) => `${g.text} ${g.target.toLocaleString()}${g.unit}${g.down ? ' 이하' : ''}`).join(', ')}입니다.`;
};

const MINI: Step[] = [
  {
    title: '전기로 제강공장을 짓습니다',
    text: '고철을 녹여 철근을 만드는 공장입니다. 고로 없이 전기로만 쓰는 작은 제철소를 미니밀이라고 부릅니다.\n쇳물이 지나는 순서는 스크랩야드, 전기로, 연속주조기, 압연공장, 제품창고입니다. 이 순서대로 하나씩 짓습니다.',
    wiki: 'route',
    calm: true,
  },
  {
    title: '지도 움직이기',
    text: '지도를 누른 채 끌면 화면이 움직이고, 휠을 굴리면 커지거나 작아집니다. Q와 E는 지도를 돌립니다.\n왼쪽 끝 도로가 정문입니다. 모든 설비는 정문에서 이어진 도로에 닿아 있어야 돌아갑니다.',
    todo: '지도를 끌어서 옮겨 보세요',
    calm: true,
    done: (g) => g.seen.has('pan') || g.seen.has('zoom'),
  },
  {
    title: '전기부터 끌어옵니다',
    text: '전기로는 쇳물 1톤을 만드는 데 전기를 약 400kWh 씁니다. 그래서 수전변전소가 먼저입니다.\n건설 창에서 수전변전소를 고르고 정문 근처 도로 옆을 클릭하세요. 도로와 떨어진 자리면 도로가 자동으로 이어집니다.',
    todo: '수전변전소 짓기',
    hot: 'build',
    wiki: 'energy',
    calm: true,
    enter: build('util'),
    done: has('substation'),
  },
  {
    title: '고철을 쌓을 자리',
    text: '전기로의 원료는 고철(스크랩)입니다. 고철에 섞인 구리는 녹여도 빠지지 않아서, 어떤 고철을 쓰느냐가 품질을 정합니다.\n스크랩야드를 지어 두면 전기로가 완공될 무렵부터 고철을 자동으로 사들입니다.',
    todo: '스크랩야드 짓기',
    hot: 'build',
    wiki: 'scrap',
    calm: true,
    enter: build('raw'),
    done: has('scrapyard'),
  },
  {
    title: '전기로',
    text: '굵은 흑연 전극에서 나오는 아크열로 고철을 녹입니다. 한 번에 130톤씩, 하루에 스무 번 넘게 되풀이합니다.\n스크랩야드와 가까울수록 운반비가 적게 듭니다. 자리를 고를 때 커서 옆에 거리에 따른 차이가 나옵니다.',
    todo: '전기로공장 짓기',
    hot: 'build',
    wiki: 'eaf',
    calm: true,
    enter: build('steel'),
    done: has('eaf'),
  },
  {
    title: '연속주조기',
    text: '쇳물은 굳어야 압연할 수 있습니다. 빌릿 연속주조기는 쇳물을 가로세로 150mm 막대로 쉬지 않고 굳힙니다. 이 막대가 빌릿입니다.\n전기로 가까이에 두세요.',
    todo: '빌릿 연속주조기 짓기',
    hot: 'build',
    wiki: 'ccm',
    calm: true,
    enter: build('steel'),
    done: has('ccm_b'),
  },
  {
    title: '철근압연공장',
    text: '빌릿을 약 1,100℃로 다시 데워 롤 사이로 여러 번 통과시키면 철근이 됩니다.\n공장이 3×8칸으로 깁니다. R 키로 돌려 도로 옆에 맞추고, 연주기와 가까이 두세요. 나중에 뜨거운 빌릿을 바로 넣어 연료를 아낄 수 있습니다.',
    todo: '철근압연공장 짓기',
    hot: 'build',
    wiki: 'barmill',
    calm: true,
    enter: build('roll'),
    done: has('barmill'),
  },
  {
    title: '제품창고',
    text: '완성된 철근은 창고에 쌓였다가 트럭으로 나갑니다. 창고가 없거나 가득 차면 압연공장이 멈춥니다.',
    todo: '제품창고·출하장 짓기',
    hot: 'build',
    calm: true,
    enter: build('raw'),
    done: has('warehouse'),
  },
  {
    title: '공사 기다리기',
    text: '전기로와 압연공장 공사는 약 한 달이 걸립니다. 위쪽의 3배, 8배 단추로 시간을 빨리 돌리세요.\n기다리는 동안 「현장 의견」을 눌러 보세요. 빠진 설비나 끊긴 도로를 알려 줍니다.',
    todo: '전기로, 연주기, 압연공장이 모두 돌 때까지 기다리기',
    hot: 'speed',
    calm: true,
    enter: (g) => g.close('build'),
    done: (g) => (['eaf', 'ccm_b', 'barmill'] as FacType[]).every((t) => running(g, t)),
  },
  {
    title: '첫 쇳물',
    text: '쇳물이 나오기 시작했습니다. 오른쪽 단면도에서 전극과 산소 랜스, 쇳물을 붓는 구멍이 어디에 있는지 보세요.\n그림 속 숫자는 이 전기로의 지금 조업 값입니다. 지도에서 설비를 클릭하면 언제든 볼 수 있습니다.',
    wiki: 'eaf',
    calm: true,
    enter: show('eaf'),
  },
  {
    title: '과열도 맞추기',
    text: '과열도는 쇳물이 굳기 시작하는 온도보다 얼마나 더 뜨거운지를 나타냅니다. 높으면 불순물이 가운데로 몰리고, 낮으면 노즐이 막힙니다.\n지금은 28℃로 조금 높습니다.',
    todo: '연주기 「조업」 탭에서 과열도를 16~24℃로 맞추기',
    wiki: 'ccm',
    enter: show('ccm_b', 'tune'),
    done: par('ccm_b', 'sh', 16, 24),
  },
  {
    title: '고철 등급과 값',
    text: '이 공장 원가에서 가장 큰 몫은 고철입니다. 구매 창에서 재고와 고철 등급을 봅니다. 등급이 높으면 구리가 적고 쇳물도 더 나오지만 비쌉니다.\n철근은 구리 허용치가 넉넉해서 가장 싼 등급으로도 만들 수 있습니다.',
    todo: '구매 창 열어 보기',
    hot: 'buy',
    wiki: 'scrap',
    enter: (g) => g.close('fac'),
    done: seen('buy'),
  },
  {
    title: '주문 받기',
    text: '주문이 없어도 철근은 시장에서 팔립니다. 주문은 값이 더 좋지만, 늦으면 하루마다 지체상금을 냅니다.\n하루 생산량과 남은 날짜를 곱해 물량을 맞출 수 있는지 셈한 뒤 받으세요.',
    todo: '수주 창에서 견적 하나를 골라 계약하기',
    hot: 'orders',
    wiki: 'contract',
    enter: (g) => {
      shut(g, 'buy', 'fac');
      ensureOffer('rebar')(g);
    },
    done: signed,
  },
  {
    title: '정비팀 뽑기',
    text: '설비는 쓰는 만큼 닳고, 상태가 나쁠수록 고장 확률이 빠르게 커집니다. 갑자기 멈추면 미리 고칠 때보다 오래, 비싸게 섭니다.\n건설 창의 지원시설에서 정비센터를 짓고, 완공되면 인력 창에서 정비팀을 뽑으세요. 정비 주기는 설비 창의 「정비」 탭에서 정합니다.',
    todo: '정비센터를 짓고 정비팀 한 팀 이상 뽑기',
    hot: 'staff',
    wiki: 'maint',
    enter: (g) => {
      shut(g, 'orders');
      if (!has('maint')(g)) g.open('build', { tab: 'support' });
    },
    done: (g) => g.sim!.live('maint').length > 0 && g.sim!.s.staff.mech > 0,
  },
  {
    title: '돈이 어디로 가나',
    text: '재무 창의 원가 탭에서 쇳물 1톤에 든 돈을 항목별로 봅니다. 고철이 가장 크고 전력이 그다음입니다.\n철근값에서 고철값을 뺀 차이가 이 사업의 이익을 좌우합니다. 이 차이를 스프레드라고 하고, 시장 창에서 흐름을 볼 수 있습니다.',
    todo: '재무 창에서 원가 탭 열기',
    hot: 'finance',
    wiki: 'cost',
    enter: (g) => shut(g, 'build', 'staff', 'fac'),
    done: seen('finance:cost'),
  },
  {
    title: '기술 연구',
    text: '연구소를 지으면 새 기술을 개발합니다. 스크랩 예열이나 빌릿 열간직송처럼 에너지를 줄이는 기술부터 살펴보세요.\n백과를 읽거나 문제를 맞혀도 연구 점수가 쌓입니다.',
    todo: '연구 창 열어 보기',
    hot: 'research',
    enter: (g) => shut(g, 'finance'),
    done: seen('research'),
  },
  {
    title: '이제 직접 운영합니다',
    text: `목표는 ${goalLine('mini')}\n막히면 「현장 의견」을 보세요. 지금 이익을 가장 많이 깎는 곳부터 알려 줍니다. 저장은 왼쪽 위 「메뉴」에 있습니다.`,
    hot: 'advice',
    enter: (g) => {
      g.close('research');
      g.open('goals');
    },
  },
];

const TOUR: Step[] = [
  {
    title: '일관제철소를 인수했습니다',
    text: '철광석에서 열연코일까지 한 울타리 안에서 만드는 제철소입니다. 지금도 돌아가고 있습니다.\n원료가 지나는 순서대로 여덟 곳을 둘러본 다음, 손볼 곳을 찾아 고칩니다.',
    wiki: 'route',
    calm: true,
  },
  {
    title: '견학 1. 부두와 원료야드',
    text: '철광석과 석탄은 배로 들어와 야드에 쌓입니다. 주문해서 도착하기까지 12일이 걸립니다. 그보다 적게 쌓아 두면 다음 배가 오기 전에 고로가 굶습니다.',
    wiki: 'raw',
    calm: true,
    enter: show('port', 'main'),
  },
  {
    title: '견학 2. 소결공장',
    text: '가루 철광석을 그대로 넣으면 고로 속 가스 길이 막힙니다. 그래서 석회석, 분코크스와 섞어 구워 덩어리로 만듭니다.\n단면도에서 불길이 층을 따라 위에서 아래로 내려가는 모습을 보세요.',
    wiki: 'sinter',
    calm: true,
    enter: show('sinter'),
  },
  {
    title: '견학 3. 코크스공장',
    text: '석탄을 공기 없이 하루 가까이 구우면 코크스가 됩니다. 코크스는 고로의 연료이고, 철광석에서 산소를 떼어 내는 재료입니다. 쇳물이 녹는 곳에서도 덩어리로 버티며 가스가 지날 길을 냅니다.\n이때 나온 가스는 공장 연료로 다시 씁니다.',
    wiki: 'coke',
    calm: true,
    enter: show('coke'),
  },
  {
    title: '견학 4. 고로',
    text: '위에서 소결광과 코크스를 번갈아 넣고 아래에서 1,100℃ 바람을 붑니다. 원료는 몇 시간에 걸쳐 내려오며 산소를 잃고 녹아 쇳물이 됩니다.\n이 쇳물을 용선이라고 합니다. 탄소가 4% 넘게 들어 있어 잘 깨지므로 아직 강이 아닙니다.',
    wiki: 'bf',
    calm: true,
    enter: show('bf1'),
  },
  {
    title: '견학 5. 전로',
    text: '용선에 산소를 불어 탄소를 태웁니다. 연료 없이 이 열만으로 1,650℃까지 올라갑니다. 열이 남기 때문에 고철을 넣어 식힙니다.\n고로에서 멀수록 용선이 식어서, 넣을 수 있는 고철이 줄어듭니다.',
    wiki: 'bof',
    calm: true,
    enter: show('bof'),
  },
  {
    title: '견학 6. 연속주조',
    text: '래들정련로에서 온도와 성분을 맞춘 쇳물을 두께 250mm 판으로 쉬지 않고 굳힙니다. 이 판이 슬래브입니다.\n단면도에서 겉은 굳었지만 속은 아직 액체인 구간을 보세요. 빨리 뽑을수록 이 구간이 길어집니다.',
    wiki: 'ccm',
    calm: true,
    enter: show('ccm_s'),
  },
  {
    title: '견학 7. 열연공장',
    text: '슬래브를 1,200℃ 안팎으로 데워 얇게 펴고 코일로 감습니다. 마지막으로 누를 때의 온도와 감을 때의 온도가 강도를 정합니다.\n연주기에서 오는 슬래브가 식어 있을수록 가열로 연료가 더 듭니다.',
    wiki: 'hsm',
    calm: true,
    enter: show('hsm'),
  },
  {
    title: '견학 8. 가스와 전기',
    text: '고로, 코크스로에서 나온 가스는 열풍로와 가열로, 발전소에서 태웁니다. 전로 가스는 회수 설비를 달아야 쓸 수 있습니다.\n에너지 창에서 어디서 나와 어디로 가는지 보세요. 남아서 태워 버리는 가스가 있으면 그만큼 돈을 버리는 셈입니다.',
    wiki: 'energy',
    calm: true,
    enter: (g) => {
      g.close('fac');
      g.open('energy', { tab: 'gas' });
    },
  },
  {
    title: '전체 흐름과 병목',
    text: '공정흐름도는 공정마다 하루에 얼마를 만드는지 한 장으로 보여 줍니다. 능력에 가장 가깝게 도는 곳이 병목입니다.\n병목이 아닌 설비를 키워도 최종 생산은 늘지 않습니다.',
    todo: '공정흐름 창 열기',
    hot: 'flow',
    wiki: 'flow',
    calm: true,
    enter: (g) => g.close('energy'),
    done: seen('flow'),
  },
  {
    title: '고치기 1. 소결 조건',
    text: '이제 손볼 차례입니다. 소결광이 약하면 고로 안에서 부서져 코크스를 더 먹습니다.\n염기도는 1.8~2.1, 분코크스는 48~54kg/t에서 품질이 가장 좋습니다. 슬라이더의 초록 구간이 적정 범위입니다.',
    todo: '소결공장 「조업」 탭에서 염기도와 분코크스를 초록 구간으로 옮기기',
    wiki: 'sinter',
    calm: true,
    enter: show('sinter', 'tune'),
    done: (g) => par('sinter', 'basicity', 1.8, 2.1)(g) && par('sinter', 'breeze', 48, 54)(g),
  },
  {
    title: '고치기 2. 연주 과열도',
    text: '과열도가 높으면 굳는 동안 불순물이 슬래브 가운데로 몰립니다. 이 결함은 압연해도 없어지지 않습니다.\n너무 낮추면 노즐이 막히므로 16℃ 아래로는 내리지 마세요.',
    todo: '연주기 「조업」 탭에서 과열도를 16~24℃로 맞추기',
    wiki: 'ccm',
    calm: true,
    enter: show('ccm_s', 'tune'),
    done: par('ccm_s', 'sh', 16, 24),
  },
  {
    title: '고치기 3. 전로 스크랩',
    text: '전로의 예상 결과에서 「열수지상 스크랩 한계」를 보세요. 지금 넣는 양이 한계보다 적으면 열이 남는다는 뜻입니다.\n한계 바로 아래까지 올리면 같은 용선으로 강을 더 만듭니다. 한계를 넘으면 온도가 모자라 산소를 다시 불어야 합니다.',
    todo: '스크랩 배합비를 한계보다 1~3%p 낮은 값으로 맞추기',
    wiki: 'bof',
    calm: true,
    enter: show('bof', 'tune'),
    done: (g) =>
      g.sim!.list('bof').some((f) => {
        const room = (f.kpi.scrapMax ?? 0) - f.params.scrap;
        return room >= 0.4 && room <= 3.6;
      }),
  },
  {
    title: '어떤 기술을 붙일까',
    text: '조업조건만으로 줄일 수 있는 데에는 한계가 있습니다. 더 줄이려면 설비에 요소기술을 붙입니다.\n포트폴리오 창은 공정마다 어떤 제품이 들어가고 무엇이 달라지는지 보여 줍니다. 고로 아래 요소기술을 하나씩 눌러, 코크스비를 가장 많이 줄이는 것을 찾아보세요.',
    hot: 'portfolio',
    wiki: 'bf',
    calm: true,
    enter: (g) => {
      shut(g, 'fac');
      g.openItem('bf');
    },
  },
  {
    title: '고치기 4. 코크스비',
    text: '코크스는 고로 원가에서 가장 비싼 연료입니다. 열풍온도만 올리면 바람구멍 앞이 너무 뜨거워져 고로가 불안정해집니다.\n석탄 가루(미분탄)를 함께 불면 온도를 눌러 주면서 코크스를 대신합니다. 그래서 미분탄 취입 기술이 먼저입니다.',
    todo: '연구 창에서 「미분탄 취입(PCI)」 연구 시작하기',
    hot: 'research',
    wiki: 'bf',
    calm: true,
    enter: (g) => {
      shut(g, 'fac', 'portfolio');
      if (!g.sim!.tech('t_pci') && g.sim!.s.techNow !== 't_pci') g.open('research', { arg: 't_pci' });
    },
    done: (g) => g.sim!.tech('t_pci') || g.sim!.s.techNow === 't_pci',
  },
  {
    title: '주문 받기',
    text: '들어온 견적의 규격, 물량, 납기, 지체상금을 봅니다. 고강도강은 값이 좋은 대신 성분과 온도 조건이 까다롭습니다.\n강종계획이 자동이면 받은 주문에 맞춰 강종 비중을 알아서 바꿉니다.',
    todo: '수주 창에서 견적 하나를 골라 계약하기',
    hot: 'orders',
    wiki: 'contract',
    enter: (g) => {
      g.close('research');
      ensureOffer('hrc_HS')(g);
      ensureOffer('hrc_CQ')(g);
    },
    done: signed,
  },
  {
    title: '원가 읽기',
    text: '재무 창의 원가 탭은 조강 1톤에 든 돈을 항목별로 보여 줍니다. 원료가 절반을 넘습니다.\n방금 고친 조건들이 어느 항목을 줄이는지 다음 달 실적에서 확인해 보세요.',
    todo: '재무 창에서 원가 탭 열기',
    hot: 'finance',
    wiki: 'cost',
    enter: (g) => g.close('orders'),
    done: seen('finance:cost'),
  },
  {
    title: '미분탄 설비 달기',
    text: '연구가 끝나면 고로 창의 「업그레이드」 탭에서 미분탄 취입설비를 설치하세요. 창 위의 「접기」로 이 안내를 줄여 두고 운영해도 됩니다.\n공사가 끝나면 미분탄 150kg/t 안팎, 열풍온도 1,200℃, 산소부화 3% 근처를 함께 맞춥니다. 세 값을 조금씩 번갈아 올리는 것이 안전합니다.',
    todo: '고로에 미분탄 취입설비 설치하기',
    wiki: 'bf',
    enter: show('bf1', 'up', ['finance', 'goals', 'build']),
    done: (g) => g.sim!.list('bf1', 'bf2').some((f) => f.upgrades.includes('pci') || f.upgrading?.id === 'pci'),
  },
  {
    title: '이제 직접 운영합니다',
    text: `목표는 ${goalLine('tour')}\n「현장 의견」은 지금 이익을 가장 많이 깎는 곳부터 알려 줍니다. 고로 노체수명이 줄고 있으니, 멀지 않아 개수 공사도 계획해야 합니다.`,
    hot: 'advice',
    enter: (g) => g.open('goals'),
  },
];

const STEPS: Record<string, Step[]> = { mini: MINI, tour: TOUR };
export const stepsOf = (id: string): Step[] => STEPS[id] ?? [];
