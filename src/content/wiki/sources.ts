// 근거 A의 출처. 게임 안 「출처 목록」과 docs/REFERENCE_DATA.md가 함께 쓴다.
// 검색 결과에 인용된 발췌로 확인했으며, 원문 전체를 열어 대조하지는 못했다.
export interface Source {
  topic: string;
  value: string;
  name: string;
  url: string;
  kind: '협회·공공' | '논문' | '특허' | '업체' | '발표자료' | '언론' | '시황기관' | '백과·블로그';
}

export const SOURCES: Source[] = [
  // 공정 전체
  { topic: '공정별 에너지와 CO₂', value: '2024년 조강 1톤당 CO₂와 에너지: 고로-전로 2.34t·23.88GJ, 스크랩-전기로 0.69t·9.84GJ, 직접환원-전기로 1.47t·23.30GJ, 세계 평균 1.92t·20.95GJ', name: 'worldsteel Sustainability Indicators 2024', url: 'https://worldsteel.org/wider-sustainability/sustainability-indicators-2024-report/', kind: '협회·공공' },
  { topic: '공정별 에너지와 CO₂', value: '같은 집계의 PDF', name: 'worldsteel Sustainability Indicators 2025 PDF', url: 'https://worldsteel.org/wp-content/uploads/Sustainability-Indicators-2025.pdf', kind: '협회·공공' },
  { topic: '공정별 에너지와 CO₂', value: '고로-전로 조강 1톤의 원료: 철광석 1,400kg, 석탄 800kg, 석회석 300kg, 스크랩 120kg', name: 'worldsteel Raw Materials Fact Sheet (2018)', url: 'https://steel.org.au/getattachment/458fa31b-2586-47bb-a645-9411140863dd/WSA_fact_raw_materials_2018.pdf', kind: '협회·공공' },
  // 원료와 시세
  { topic: '원료와 시세', value: '2026년 철광석 약 99~110달러/t, 원료탄 약 238~241달러/t, 국내 스크랩 42→48만원/t', name: '증권사 산업 보고서(2026-07-13)', url: 'https://stock.pstatic.net/stock-research/industry/57/20260713_industry_306204000.pdf', kind: '시황기관' },
  { topic: '원료와 시세', value: '2026년 12월 국내 열연 유통가 톤당 90만원 초중반', name: '철강금속신문(2026-12)', url: 'https://www.snmnews.com/news/articleView.html?idxno=579282', kind: '언론' },
  { topic: '원료와 시세', value: '중국 고로 강 1톤에 철광석 1.6t, 원료탄 0.54t을 쓰는 스프레드 계산', name: 'Argus', url: 'https://www.argusmedia.com/ja/news-and-insights/latest-market-news/1843162-analysis-iron-ore-rally-squeezes-china-steel-margins', kind: '시황기관' },
  { topic: '원료와 시세', value: '용선 원가 = 1.6 × 철광석 + 0.77 × 강점탄', name: 'Fastmarkets Ferrous Analytics (2022-10)', url: 'https://xml.metalbulletin.com/Assets/pdf/Ferrous%20analytics/FerrousAnalytics_October2022.pdf', kind: '시황기관' },
  { topic: '원료와 시세', value: '2026년 4월 국내 열연 유통가 톤당 93만원(연초 80만원)', name: '뉴시스(2026-04-17)', url: 'https://mobile.newsis.com/view/NISX20260417_0003595740', kind: '언론' },
  { topic: '원료와 시세', value: '2026년 4월 둘째 주 국내 철근 톤당 81만원 선', name: '증권사 산업 보고서(2026-04-13)', url: 'https://stock.pstatic.net/stock-research/industry/57/20260413_industry_238240000.pdf', kind: '시황기관' },
  { topic: '원료와 시세', value: '일본·중국산 열연에 덤핑방지관세 28.16~33.43% 또는 가격인상약속을 5년간 적용하기로 의결(2026-02)', name: '산업통상부', url: 'https://www.motir.go.kr/kor/article/ATCL3f49a5a8c/171530/view', kind: '협회·공공' },
  // 경영
  { topic: '철강사 경영', value: '포스코 별도 2025년 매출 35조 110억원, 영업이익 1조 7,800억원, 영업이익률 5.1%', name: 'SMM 글로벌 철강사 특집', url: 'https://news.metal.com/ko/newscontent/103877019-smm-글로벌-철강사-특집-posco-사업-실적-보고서', kind: '시황기관' },
  { topic: '철강사 경영', value: '포스코 2025년 말 정규직 16,299명, 1인 평균 급여 1억 1,600만원', name: 'CEO스코어데일리(2026-04-15)', url: 'https://www.ceoscoredaily.com/page/view/2026041509492621680', kind: '언론' },
  // 소결·코크스
  { topic: '소결과 코크스', value: '소결 분코크스 원단위, 염기도, 생산성 범위', name: 'SAGE 소결 연구', url: 'https://journals.sagepub.com/doi/10.1177/03019233251357167', kind: '논문' },
  { topic: '소결과 코크스', value: '소결 분코크스와 생산성', name: 'ISIJ International 55(4)', url: 'https://www.jstage.jst.go.jp/article/isijinternational/55/4/55_758/_html/-char/en', kind: '논문' },
  { topic: '소결과 코크스', value: '소결기 생산성 32~42 t/㎡·일 등 조업 지표', name: 'Sinter Plant Presentation', url: 'https://www.scribd.com/doc/233109941/Sinter-Plant-Presentation-Sinter-Operation', kind: '발표자료' },
  { topic: '소결과 코크스', value: 'COG 발생 300~350 N㎥/t-석탄, 코크스 회수율', name: 'Terra Insight', url: 'https://www.terra-insight.com/insights/coke-oven-by-product-crude-tar-benzene-ammonium-sulphate-steel-plant-reconciliation/', kind: '백과·블로그' },
  { topic: '소결과 코크스', value: 'COG 약 420 N㎥/t-코크스', name: '특허 CN103131490B', url: 'https://patents.google.com/patent/CN103131490B/en', kind: '특허' },
  { topic: '소결과 코크스', value: 'CSR·CRI 시험법(200g, 1,100℃ CO₂, 2시간, 600회전)', name: 'Wikipedia: Coke strength after reaction', url: 'https://en.wikipedia.org/wiki/Coke_strength_after_reaction', kind: '백과·블로그' },
  { topic: '소결과 코크스', value: '고로용 코크스 시험의 주 적용 대상 CRI < 33, CSR > 55', name: 'BSI 표준 안내', url: 'https://knowledge.bsigroup.com/products/coke-determination-of-coke-reactivity-index-cri-and-coke-strength-after-reaction-csr', kind: '협회·공공' },
  { topic: '소결과 코크스', value: 'CDQ 발전 113→145 kWh/t-코크스', name: 'CDQ 발전 연구(Tech Science)', url: 'https://file.techscience.com/uploads/attached/file/20230425/20230425160141_25147.pdf', kind: '논문' },
  { topic: '소결과 코크스', value: 'CDQ 115t/h 설비의 연간 순발전량 약 132,000MWh(코크스 100만 톤 기준)', name: 'Nippon Steel Engineering 발표(SEAISI)', url: 'https://www.seaisi.org/storage/event_agendas/I1g89piZm0F9rjew0FBkeyLZUC2VgrLyo1SXleNN.pdf', kind: '업체' },
  // 고로
  { topic: '고로', value: '코크스비 286~320, PCI 170~220 kg/t, 열풍온도 1,200~1,300℃', name: 'iFactory 고로 생산성 글', url: 'https://ifactoryapp.com/industries/steel-plant/blast-furnace-productivity-optimization-coke-rate', kind: '업체' },
  { topic: '고로', value: '코크스 약 300 + PCI 200 kg/t를 업계 표준으로 소개', name: 'Modern Iron Making Part 3', url: 'https://www.scribd.com/document/467465355/Modern-Iron-Making-Part-3', kind: '발표자료' },
  { topic: '고로', value: '일본 평균 PCI 약 130 kg/t, 최고 기록 266 kg/t', name: 'Nippon Steel Technical Report 94', url: 'https://www.nipponsteel.com/en/tech/report/nsc/pdf/n9402.pdf', kind: '업체' },
  { topic: '고로', value: '장입 예: 소결 1,039, 펠릿 251, 광석 333, 코크스 471, 슬래그 343 kg/t', name: 'Int. J. of ISSI', url: 'https://journal.issiran.com/article_248315_71f9f4ddbc7b983fbc35dce37742fc0f.pdf', kind: '논문' },
  { topic: '고로', value: '국내 6,000㎥ 고로의 출선비 2.4~2.5, 연 548만~550만 톤', name: '뉴스핌(2013)', url: 'https://newspim.com/news/view/20130809000370', kind: '언론' },
  { topic: '고로', value: '고로 개수 주기 약 15년, 내용적 확대 이력', name: '산업일보(2013)', url: 'https://kidd.co.kr/news/166513', kind: '언론' },
  { topic: '고로', value: '수재슬래그 공급이 한정되어 전체 배출 감소에는 한계가 있다는 검토', name: 'IStructE: Efficient use of GGBS', url: 'https://www.istructe.org/resources/guidance/efficient-use-of-ggbs-in-reducing-global-emissions/', kind: '협회·공공' },
  // 직접환원·수소
  { topic: '직접환원과 수소', value: '펠릿 1.42t, 천연가스 2.35~2.5Gcal, 전력 120kWh, 100% 수소 약 650 N㎥/t', name: 'MIDREX 발표(DOE 2018)', url: 'https://www.energy.gov/sites/prod/files/2018/08/f54/fcto-h2-scale-kickoff-2018-8-chevrier.pdf', kind: '발표자료' },
  { topic: '직접환원과 수소', value: '열간장입 절감 28~105 kWh/t, 최대 650℃ 장입', name: 'MIDREX 기술 기사', url: 'https://www.midrex.com/tech-article/getting-the-most-from-direct-reduced-iron-operational-results-of-midrex-hot-transport-hot-charging/', kind: '업체' },
  { topic: '직접환원과 수소', value: '금속화율 약 91~96%, 탄소 1.5~4.3%', name: 'Processes 9(2) 402', url: 'https://epub.uni-bayreuth.de/5309/1/2021-processes-09-00402.pdf', kind: '논문' },
  { topic: '직접환원과 수소', value: '천연가스 약 10GJ/t, 전력 약 73kWh/t, DRI 10% 증가마다 전기로 전력 약 14.5kWh/t 증가', name: 'EU INCITE: ENERGIRON', url: 'https://innovation-centre-for-industrial-transformation.ec.europa.eu/innovative-techniques/energiron-technology-drieaf-production-route-using-natural-gas-or-h2', kind: '협회·공공' },
  { topic: '직접환원과 수소', value: '수전해 시스템 평균 전력 알칼라인 약 52, PEM 약 54 kWh/kg(설비마다 편차가 큼)', name: 'IRENA 재생에너지 기술 혁신 지표(2022)', url: 'https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2022/Mar/IRENA_Tech_Innovation_Indicators_2022_.pdf', kind: '협회·공공' },
  { topic: '직접환원과 수소', value: '연 30만 톤 수소환원 실증설비 계획(2028년, 포항)', name: 'sidae.com 기사(2026-10)', url: 'https://www.sidae.com/article/2026100717175468144', kind: '언론' },
  { topic: '직접환원과 수소', value: '실증사업 총사업비 8,146억원(2026~2030년)', name: 'CEO스코어데일리(2026-10)', url: 'https://www.ceoscoredaily.com/page/view/2026102316450490637', kind: '언론' },
  // 제강
  { topic: '제강과 정련', value: '전로 주기 약 40분, 산소 약 48 N㎥/t, 순도 99.5% 이상', name: 'BOF 강의자료', url: 'https://www.scribd.com/document/387041017/52163420-Chapter-9-BOF-pdf', kind: '발표자료' },
  { topic: '제강과 정련', value: '전기로 전력 300~400(우수), 400~450 kWh/t, 산소 32~36 N㎥/t', name: '전기로 원료 배합 발표자료', url: 'https://www.slideshare.net/slideshow/influence-of-metallics-and-eaf-type-on-specific-consumptions-and-productivity/76057971', kind: '발표자료' },
  { topic: '제강과 정련', value: '전극 0.7~1.2 kg/t, Tap-to-Tap 32~42분', name: 'Primetals EAF 브로슈어', url: 'https://www.primetals.com/fileadmin/user_upload/content/01_portfolio/2_steelmaking/electric-steelmaking/ELECTRIC_ARC_FURNACE.pdf', kind: '업체' },
  { topic: '제강과 정련', value: '미국 전기로 평균 약 440 kWh/t', name: 'Metals 15(1) 13', url: 'https://www.mdpi.com/2075-4701/15/1/13', kind: '논문' },
  { topic: '제강과 정련', value: '제품별 구리 한계: IF 0.03, 딥드로잉 0.04, 드로잉 0.06, 상업용 0.10, 구조용 0.12, 철근 0.4 wt% (표의 열 대응은 발췌에서 추정)', name: 'Jin & Mishra', url: 'https://par.nsf.gov/servlets/purl/10205039', kind: '논문' },
  { topic: '제강과 정련', value: 'RH 10torr 이하에서 약 20분에 탄소 50ppm 이하', name: '미국 특허 5520718', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5520718', kind: '특허' },
  { topic: '제강과 정련', value: 'LF 55분에 탈황 최대 80%', name: '미국 특허 5472479', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5472479', kind: '특허' },
  { topic: '제강과 정련', value: '황 0.002% 미만과 칼슘 처리로 수소유기균열 저항성 확보', name: '미국 특허 4153454', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/4153454', kind: '특허' },
  { topic: '제강과 정련', value: '슬래브 과열도가 높을수록 등축정 비율이 줄고, 전자교반으로 되돌릴 수 있음(전기강판 현장시험)', name: 'Materials Transactions 63(2) 112', url: 'https://www.jstage.jst.go.jp/article/matertrans/63/2/63_MT-M2021185/_article/-char/en', kind: '논문' },
  // 압연
  { topic: '압연과 제품', value: '슬래브 추출 1,200~1,250℃, 마무리 860℃ 이상, 권취 550~750℃', name: '미국 특허 6171416', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/6171416', kind: '특허' },
  { topic: '압연과 제품', value: '열연 가열·마무리·권취 온도의 다른 예', name: '미국 특허 11708623', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11708623', kind: '특허' },
  { topic: '압연과 제품', value: '재가열 1.2 MMBtu/ton 미만을 목표로 한 신형 가열로(약 1.3~1.4 GJ/t로 환산)', name: 'US DOE Better Buildings', url: 'https://betterbuildingssolutioncenter.energy.gov/showcase-projects/cleveland-cliffs-heating-steel-state-art-energy-efficient-furnaces/printpdf', kind: '협회·공공' },
  { topic: '압연과 제품', value: '열편장입 연료 절감 약 25~40%', name: 'Steelonthenet: Hot charging', url: 'https://steelonthenet.com/hot-charging.html', kind: '백과·블로그' },
  { topic: '압연과 제품', value: '철근 수냉 뒤 복열 500~700℃', name: '미국 특허 11447842', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11447842', kind: '특허' },
  { topic: '압연과 제품', value: '템프코어로 항복강도 최대 1.5배, 인장강도 최대 1.3배, 연신율은 조금 감소', name: 'Metals and Materials International (2020)', url: 'https://doi.org/10.1007/s12540-020-00840-4', kind: '논문' },
  { topic: '압연과 제품', value: '도금욕 Al: GI 0.15~0.25%, GA 0.08~0.135%(용해 Al)', name: '미국 특허 9181612', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9181612', kind: '특허' },
  { topic: '압연과 제품', value: 'GA 도금층 철 함량 8~12%', name: '미국 특허 8470102', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8470102', kind: '특허' },
  // 에너지
  { topic: '에너지', value: '발열량: COG 약 17.9~18, BFG 3.37~3.59 MJ/N㎥', name: 'UK DEFRA 가스 발열량 검토', url: 'https://uk-air.defra.gov.uk/reports/cat07/1107061136_IP_Task_9_CV_Review_Non-Standard_Gaseous_Fuels.pdf', kind: '협회·공공' },
  { topic: '에너지', value: 'LDG 회수 0.54~0.92 GJ/t, 50~100 N㎥/t', name: 'IIP: BOF heat and gas recovery', url: 'https://www.iipinetwork.org/wp-content/Ietd/content/bof-heat-and-gas-recovery.html', kind: '협회·공공' },
  { topic: '에너지', value: 'TRT 15~60 kWh/t 등 절감 기술 목록', name: '일본철강연맹 TCL(ASEAN) v4.1', url: 'https://www.jisf.or.jp/en/activity/climate/Technologies/documents/TCL_ASEAN_BF-BOF_v.4.1_2023.pdf', kind: '협회·공공' },
  { topic: '에너지', value: '부생가스 조성: 노정가스 CO 20~30%, 전로가스 CO 50~70%, 코크스로가스 H₂ 55~70%', name: '미국 특허 10697031', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10697031', kind: '특허' },
  // 탄소·안전
  { topic: '탄소와 안전 제도', value: '국내 전력 배출계수 0.4173(2023년), 0.4541(2020~2022년 평균) tCO₂/MWh', name: '쿠키뉴스(2025-12)', url: 'https://www.kukinews.com/article/view/kuk202512180131', kind: '언론' },
  { topic: '탄소와 안전 제도', value: '국내 배출권(KAU25) 2026년 8월 20일 30,100원, 8월 말 29,450원', name: '더파워(2026-09)', url: 'https://www.thepowernews.co.kr/view.php?ud=202609091327375744de3f0aa1be_7', kind: '언론' },
  { topic: '탄소와 안전 제도', value: '제4차 계획기간(2026~2030) 772개 업체에 23억 6,299만 톤 할당', name: '기후에너지환경부 보도자료(2025-12)', url: 'https://www.korea.kr/briefing/pressReleaseView.do?newsId=156737066', kind: '협회·공공' },
  { topic: '탄소와 안전 제도', value: '발전 부문 유상할당 비율 15%에서 2030년 50%까지 단계 상향', name: '경향신문(2025-12)', url: 'https://www.khan.co.kr/article/202512282046015', kind: '언론' },
  { topic: '탄소와 안전 제도', value: 'CBAM 확정기간 2026-01-01 시작, 인증서 판매 2027-02-01', name: '법무법인 세종 뉴스레터', url: 'https://www.shinkim.com/kor/media/newsletter/3244', kind: '언론' },
  { topic: '탄소와 안전 제도', value: '중대재해처벌법 50인 미만 사업장 적용(2024-01-27)', name: '뉴시스(2024-01)', url: 'https://www.newsis.com/view/NISX20240125_0002605330', kind: '언론' },
  { topic: '탄소와 안전 제도', value: '영국 CO 노출기준 8시간 20ppm, 15분 100ppm(EH40 4판 인용)', name: 'UK Health Security Agency 일산화탄소 자료', url: 'https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/1077807/UKHSA-incident-management-carbon-monoxide.pdf', kind: '협회·공공' },
  { topic: '탄소와 안전 제도', value: '무배출에 가까운 강재의 문턱: 스크랩 0%면 조강 1톤당 400kg, 100%면 50kg CO₂e(IEA 제안과 같은 값)', name: 'Climate Group SteelZero', url: 'https://www.theclimategroup.org/hubfs/SteelZero/SteelZero%20mass%20balance%20position_clean.pdf', kind: '협회·공공' },
  { topic: '탄소와 안전 제도', value: '무배출·저배출 철강과 시멘트 정의', name: 'IEA(2024)', url: 'https://www.iea.org/reports/definitions-for-near-zero-and-low-emissions-steel-and-cement-and-underlying-emissions-measurement-methodologies/executive-summary', kind: '협회·공공' },
];
