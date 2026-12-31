// 연구개발 과제
export type TechCat = 'iron' | 'steel' | 'roll' | 'green' | 'digital';

export interface TechDef {
  id: string;
  name: string;
  cat: TechCat;
  pts: number;
  need: string[];
  desc: string;
  /** 백과 글 연결 */
  wiki?: string;
}

export const TECH_CATS: { id: TechCat; name: string }[] = [
  { id: 'iron', name: '제선' },
  { id: 'steel', name: '제강·연주' },
  { id: 'roll', name: '압연·제품' },
  { id: 'green', name: '에너지·환경' },
  { id: 'digital', name: '디지털' },
];

export const TECHS: TechDef[] = [
  // 제선
  { id: 't_pci', name: '미분탄 취입(PCI)', cat: 'iron', pts: 350, need: [], desc: '고로 풍구로 미분탄을 불어 넣어 코크스를 대체한다. 고로 업그레이드 「미분탄 취입설비」 해금.', wiki: 'bf' },
  { id: 't_ggbs', name: '수재슬래그', cat: 'iron', pts: 250, need: [], desc: '슬래그를 급랭해 시멘트 원료로 판다. 고로 업그레이드 해금.', wiki: 'slag' },
  { id: 't_bell', name: '무료종 장입', cat: 'iron', pts: 600, need: ['t_pci'], desc: '장입물 분포제어로 가스 이용률을 높인다. 고로 업그레이드 해금.', wiki: 'bf' },
  { id: 't_trt', name: '노정압 발전(TRT)', cat: 'iron', pts: 450, need: [], desc: '노정가스 압력을 전기로 회수한다. 고로 업그레이드 해금.', wiki: 'energy' },
  { id: 't_cdq', name: '코크스 건식소화(CDQ)', cat: 'iron', pts: 700, need: ['t_trt'], desc: '적열 코크스의 현열을 전기로 회수한다. 코크스공장 업그레이드 해금.', wiki: 'coke' },
  { id: 't_bigbf', name: '대형 고로', cat: 'iron', pts: 1200, need: ['t_bell'], desc: '내용적 5,000㎥급 고로를 건설할 수 있다.', wiki: 'bf' },
  { id: 't_dri', name: '직접환원(DRI)', cat: 'iron', pts: 1000, need: [], desc: '천연가스 기반 샤프트 환원로와 DRI 열간장입을 쓸 수 있다.', wiki: 'dri' },
  { id: 't_h2', name: '수소환원', cat: 'iron', pts: 2200, need: ['t_dri', 't_elec'], desc: '환원로를 수소로 전환할 수 있다. 환원로 업그레이드 해금.', wiki: 'h2' },
  // 제강·연주
  { id: 't_ldg', name: '전로가스 회수', cat: 'steel', pts: 400, need: [], desc: 'CO가 풍부한 전로가스를 모아 연료로 쓴다. 전로 업그레이드 해금.', wiki: 'energy' },
  { id: 't_combi', name: '복합취련', cat: 'steel', pts: 450, need: [], desc: '저취 교반으로 실수율과 탈인을 개선한다. 전로 업그레이드 해금.', wiki: 'bof' },
  { id: 't_hmpt', name: '용선예비처리', cat: 'steel', pts: 700, need: ['t_combi'], desc: '전로 전 단계에서 S·P를 제거한다. 고급강의 출발점. 전로 업그레이드 해금.', wiki: 'bof' },
  { id: 't_rh', name: 'RH 진공탈가스', cat: 'steel', pts: 900, need: [], desc: '진공정련 설비를 건설할 수 있다. IF강·API강 생산의 조건.', wiki: 'rh' },
  { id: 't_ems', name: '전자교반·경압하', cat: 'steel', pts: 550, need: [], desc: '연주 중심편석을 줄인다. 연속주조기 업그레이드 해금.', wiki: 'ccm' },
  { id: 't_hispeed', name: '고속주조', cat: 'steel', pts: 900, need: ['t_ems'], desc: '한계 주조속도를 높인다. 연속주조기 업그레이드 해금.', wiki: 'ccm' },
  { id: 't_preheat', name: '스크랩 예열', cat: 'steel', pts: 500, need: [], desc: '전기로 배가스로 스크랩을 데운다. 전기로 업그레이드 해금.', wiki: 'eaf' },
  // 압연·제품
  { id: 't_hcr', name: '열편장입·직송', cat: 'roll', pts: 450, need: [], desc: '연주 주편의 열을 압연까지 가져간다. 압연공장 업그레이드 해금.', wiki: 'hsm' },
  { id: 't_agc', name: '자동두께·형상제어', cat: 'roll', pts: 650, need: [], desc: '두께·평탄도 제어로 품질과 실수율을 높인다. 압연·냉연 업그레이드 해금.', wiki: 'hsm' },
  { id: 't_tmcp', name: 'TMCP·가속냉각', cat: 'roll', pts: 800, need: ['t_hcr'], desc: '제어압연 + 가속냉각으로 강도와 인성을 함께 높인다. 후판 업그레이드 해금.', wiki: 'plate' },
  { id: 't_cal', name: '연속소둔 고도화', cat: 'roll', pts: 750, need: ['t_agc'], desc: '자동차용 냉연 품질을 확보한다. 냉연 업그레이드 해금.', wiki: 'crm' },
  { id: 't_ga', name: '합금화 용융아연도금', cat: 'roll', pts: 700, need: [], desc: '자동차용 GA 도금강판을 만든다. 도금 업그레이드 해금.', wiki: 'cgl' },
  // 에너지·환경
  { id: 't_bag', name: '고성능 집진', cat: 'green', pts: 300, need: [], desc: '백필터 집진기 업그레이드 해금.', wiki: 'env' },
  { id: 't_scr', name: '탈황·탈질', cat: 'green', pts: 450, need: ['t_bag'], desc: '소결 배가스 처리설비 업그레이드 해금.', wiki: 'env' },
  { id: 't_dome', name: '밀폐형 원료저장', cat: 'green', pts: 500, need: ['t_bag'], desc: '원료야드 지붕화 업그레이드 해금.', wiki: 'env' },
  { id: 't_gtcc', name: '부생가스 복합발전', cat: 'green', pts: 900, need: ['t_ldg'], desc: '발전효율을 크게 높인다. 발전소 업그레이드 해금.', wiki: 'energy' },
  { id: 't_elec', name: '수전해', cat: 'green', pts: 900, need: [], desc: '수소공장을 건설할 수 있다.', wiki: 'h2' },
  { id: 't_ccus', name: 'CO₂ 포집', cat: 'green', pts: 1500, need: ['t_scr'], desc: 'CO₂ 포집설비를 건설할 수 있다.', wiki: 'co2' },
  // 디지털
  { id: 't_l2', name: 'Level-2 공정제어', cat: 'digital', pts: 500, need: [], desc: '전 공정 변동 비용 2% 절감, 열연 강종별 자동설정 해금.', wiki: 'digital' },
  { id: 't_pdm', name: '예지보전', cat: 'digital', pts: 700, need: ['t_l2'], desc: '진동·온도 데이터로 고장을 미리 찾는다. 돌발고장 40% 감소.', wiki: 'digital' },
  { id: 't_ai', name: 'AI 조업 최적화', cat: 'digital', pts: 1400, need: ['t_l2', 't_pdm'], desc: '고로 노열 예측 등으로 노황 안정도 +8, 돌발상황 25% 감소.', wiki: 'digital' },
];

export const TECH: Record<string, TechDef> = Object.fromEntries(TECHS.map((t) => [t.id, t]));
