# 기준값과 근거

게임에 쓰인 공정 계수, 설비 제원, 가격과 그 근거입니다. 이 문서는 `tools/refdoc.ts`가 게임 코드에서 만듭니다. 직접 고치지 말고 코드를 고친 뒤 `npm run docs`를 실행하세요.

## 1. 근거 등급

| 등급 | 뜻 | 업무에 쓸 때 |
| --- | --- | --- |
| A | 보고서·논문·특허·업체 문서에 같은 값이나 범위가 실린 것을 확인함. **검색 결과에 나온 발췌로만 확인했고 원문 전체는 대조하지 못함** | 7장의 링크에서 원문을 확인하고 사용 |
| B | 일반적으로 알려진 공학 지식이나 계산값. 이 작업에서 출처를 확인하지 못함 | 별도 근거를 찾은 뒤 사용 |
| C | 게임을 위해 정한 값 | 사용하지 않음 |

실제 설계, 견적, 조업, 투자 판단의 근거로 쓰지 마세요.

## 2. 확인하지 못한 값

널리 쓰이는 값이지만 출처를 찾지 못했습니다. 게임에서는 B나 C로 다룹니다.

- 슬래브 권장 과열도 20~30℃와 응고상수
- 대형 고로가 요구하는 CSR 65% 이상, 슬래그 염기도와 원단위
- 라인파이프강의 용강 수소 한계 2ppm 이하
- DR급 펠릿의 철 품위 67%
- 코크스로 가열 연료 3.3GJ/t
- 산업용 전력 단가 16.5만원/MWh, 냉연·도금·후판의 기준가격
- 출하 운임, 판매관리비율, 계획정비 비용
- 국내 작업장 일산화탄소 노출기준의 고시 원문
- 제4차 배출권 계획기간의 철강 업종 무상할당 계수

## 3. 공정 모델

식은 주 생산물 1t 기준입니다. 원본은 `src/sim/recipes.ts`입니다.

### 소결

| 항목 | 게임의 식 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| 원단위 | 분철광석 0.92t, 부원료 0.03 + 0.05 × (염기도 − 0.2)t, 전력 40kWh/t | B |  |
| 품질 만점 구간 | 염기도 1.8~2.1(가중치 45%), 분코크스 48~54kg/t(35%), 속도 60~100%(20%) | C | 출처의 분코크스 범위는 41~65kg/t |
| 생산성 | 유효면적 330㎡로 나눈 값 | A | 32~42t/㎡·일 |

### 코크스

| 항목 | 게임의 식 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| 석탄 원단위 | 1.32t/t(회수율 75.8%) | B |  |
| COG 발생 | 425N㎥/t = 7.6GJ/t | A | 약 420N㎥/t |
| 가열 연료 | 3.3GJ/t | B | 확인하지 못함 |
| 열간강도 CSR | 48 + 0.26 × 강점탄% + 최대 3(건류 19~24시간) + 2(CDQ) − 0.04 × (100 − 설비상태) | C | 시험법과 적용 범위만 확인 |
| CDQ 발전 | 140kWh/t | A | 113~145kWh/t |

### 고로

| 항목 | 게임의 식 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| 풍구앞 화염온도 | 1,489 + 0.82 × 열풍온도 − 5.705 × 15 + 52.8 × 산소부화% − 18.1 × 미분탄비 ÷ 12.67. 적정 2,080~2,320℃ | B | 교과서에 실린 경험식의 꼴이며 원문과 대조하지 못함 |
| 코크스비 | 490 − 0.15 × (열풍온도 − 1,100) − 0.9 × 미분탄비 + 원료품질·노황·노열 보정. 최소 235kg/t | B | 코크스비 286~320, 미분탄 170~220kg/t |
| 출선비 | 2.28t/㎥·일 × 풍량 × 산소 1%p당 3.2% × 원료품질·노황 보정 | A | 국내 6,000㎥ 고로 2.4~2.5 |
| 필요한 CSR | 2,500㎥ 64%, 5,000㎥ 68% | B | 확인하지 못함 |
| 슬래그 | 295kg/t(펠릿 20%일 때) | B | 장입 예의 343kg/t보다 낮음 |
| 고로가스 | 5.1GJ/t(연료비 495kg/t일 때) | B |  |
| TRT | 35kWh/t | A | 15~60kWh/t |
| 직접배출 | 코크스 × 3.19 + 미분탄 × 2.93 − 용선에 남는 탄소 0.165tCO₂/t | B | 탄소수지로 계산 |
| 노체수명 | 개수비는 건설비의 40%, 공사 40일 | C | 개수 주기 약 15년 |

### 직접환원

| 항목 | 게임의 식 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| DR급 펠릿 | 1.42t/t | A | 1.42t/t |
| 천연가스 | 10GJ/t × (1 − 수소비율) | A | 2.35~2.5Gcal/t(9.8~10.5GJ/t) |
| 수소 | 54kg/t × 수소비율 | B | Fe₂O₃ 환원의 화학량론 값. 발표자료는 약 650N㎥/t(약 58kg) |
| 전력 | 100 + 620 × 수소비율 kWh/t | C | 천연가스 조업은 73~120kWh/t |
| 금속화율 | 1%p 올리면 능력 −4.5% | C | 범위 91~96% |

### 전로

| 항목 | 게임의 식 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| 스크랩 한계 | 22 + 13 × ([Si] − 0.45) + 0.05 × (용선온도 − 1,360) − 0.06 × (출강온도 − 1,655) + 1(복합취련). 5~34% | C | 방향은 열수지, 계수는 게임값 |
| 산소 | 53N㎥/t-용선 | A | 약 48N㎥/t |
| Tap-to-Tap | 37분 | A | 약 40분 |
| LDG 회수 | 0.82GJ/t-용선 | A | 0.54~0.92GJ/t |
| 종점 [P] | 용선 [P] × 0.155 × exp(−(생석회 − 45)/38) × exp((출강온도 − 1,655)/75) | C |  |

### 전기로

| 항목 | 게임의 식 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| 전력 | 392 + DRI비율 × 135 − 용선비율 × 330 − 3.3 × (산소 − 32) − 60 × 스크랩비율(예열) − 120 × DRI비율(열간장입) kWh/t | A | 우수 300~400, 보통 400~450. DRI 10%마다 약 +14.5. 열간장입 28~105 |
| 전극 | 1.25 × (투입전력/95)^1.6 kg/t | B | 신형 설비 0.7~1.2kg/t |
| Tap-to-Tap | 48분 × 투입전력·전력원단위 보정 | B | 신형 설비 32~42분 |
| 산소와 실수율 | 산소 1N㎥마다 실수율 −0.06%p, 42N㎥를 넘으면 −0.25%p 추가 | C | 산소 32~36N㎥/t |
| 질소 | 82 − 48 × DRI비율 − 40 × 용선비율 ppm | B |  |

### 정련

| 항목 | 게임의 식 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| LF 탈황 | [S] × exp(−분/21), 최소 0.0008% | C | 특허 예(55분에 최대 80%)보다 빠르게 잡음 |
| RH 탈탄 | 13 + 380 × exp(−분/5.6) ppm | A | 10torr 이하에서 약 20분에 50ppm 이하 |
| RH 탈수소 | 0.9 + ([H] − 0.9) × exp(−분/9) ppm | B | 확인하지 못함 |
| 처리능력 | 히트 × 1,440 ÷ (처리시간 + 10분) × 0.92 | C |  |

### 연속주조

| 항목 | 게임의 식 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| 주조속도 | 기준 슬래브 1.4, 빌릿 3.0m/분. 한계 1.6, 3.6(고속주조 +0.35, +0.6) | B |  |
| 과열도 | 24℃를 넘으면 내부품질, 18℃ 아래면 표면품질, 16℃ 아래면 노즐막힘 | B | 과열도와 등축정의 방향만 확인. 권장 구간 20~30℃는 확인하지 못함 |
| 응고껍질 | K × √(0.8m ÷ 주조속도). K는 슬래브 21, 빌릿 25mm/√분 | B | 확인하지 못함 |
| 브레이크아웃 | 속도와 과열도가 함께 높을 때 지수로 증가 | C |  |

### 압연과 후처리

| 항목 | 게임의 식 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| 열연 가열로 | 1.28GJ/t × (추출온도 − 장입온도) ÷ 1,185 | A | 신형 약 1.3~1.4GJ/t |
| 열편장입 온도 | (720 − 14 × 거리, 최소 250℃) × 신선도. 보온설비가 없으면 상온 | C | 연료 절감 25~40% |
| 실수율 | 열연 97.3%, 후판 91.5%, 철근 96.8%, 냉연 94.5% | B |  |
| 철근 수냉 | 수냉강도 45~70%, 재가열 1,040~1,150℃ | C | 복열 500~700℃ |
| 도금 | 욕온 455~465℃, 아연 = 도금량 ÷ 6,280 × 1.08(판두께 0.8mm) | B | 도금욕 Al 농도는 백과에만 실음 |

### 에너지와 탄소

| 항목 | 게임의 식 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| 가스 쓰임 | 고로가스는 열풍로·코크스로, COG·LDG는 가열로. 남으면 발전(37%, 복합발전 46%), 그래도 남으면 방산 | B | 발열량 COG 17.9~18, BFG 3.37~3.59MJ/N㎥ |
| 산소공장 | 0.5kWh/N㎥ | B |  |
| 수전해 | 52kWh/kg | A | 알칼라인 평균 약 52kWh/kg |
| 전력 배출계수 | 0.41tCO₂/MWh, 해마다 −2.5% | A | 2023년 0.4173. 감소율은 게임값 |
| 천연가스 배출계수 | 0.0561tCO₂/GJ | B | 이번에 출처를 대조하지 못함 |
| 배출권 | 3만원/t에서 시작 | A | 2026년 8월 29,450~30,100원 |
| 무상할당 | 직접배출만 대상. 시나리오마다 톤당 할당량과 연간 감소율을 정함 | C |  |
| 탄소비용 전가 | 고로재 초과배출 비용의 50%가 철강값에 얹힘. 원단위 1.2t/t 아래면 톤당 최대 6만원 웃돈 | C | 저탄소강 문턱의 정의만 확인 |

### 강종 규격(C)

실제 규격이 아니라 강종 사이의 차이를 보여 주려고 정한 대표값입니다. 구리 상한은 A 자료의 제품별 한계(IF 0.03, 드로잉 0.06, 구조용 0.12, 철근 0.4%)와 견줄 수 있습니다.

| 강종 | 용도 | P % | S % | Cu % | N ppm | 그 밖 | 정련 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 철근용강 | 건설용 철근(SD400·SD500) | 0.045 | 0.045 | 0.4 | 130 |  | 필수 아님 |
| 일반강 | 일반구조용 열연·건재용 냉연/도금 | 0.03 | 0.025 | 0.15 | 100 |  | 필수 아님 |
| 고강도 구조용강 | 조선용 후판·고강도 열연 | 0.02 | 0.008 | 0.15 | 70 |  | LF |
| 라인파이프강 | 송유관·가스관용 열연/후판(API X70급) | 0.01 | 0.002 | 0.12 | 50 | H 2ppm | LF + RH |
| 극저탄소강(IF) | 자동차 외판용 냉연·도금 | 0.015 | 0.01 | 0.04 | 40 | C 0.003% | RH |

### 압연 적정 구간

열연 일반강 구간은 A 자료(마무리 860℃ 이상, 권취 550~750℃)와 겹치고, 나머지는 B입니다.

| 공정 | 강종 | 첫째 조건 | 둘째 조건 |
| --- | --- | --- | --- |
| 열연 | 일반강 | 마무리 850~900℃ | 권취 560~650℃ |
| 열연 | 고강도 구조용강 | 마무리 830~880℃ | 권취 520~600℃ |
| 열연 | 라인파이프강 | 마무리 780~840℃ | 권취 480~580℃ |
| 열연 | 극저탄소강(IF) | 마무리 900~935℃ | 권취 650~720℃ |
| 후판 | 일반강 | 마무리 850~940℃ | 공랭 |
| 후판 | 고강도 구조용강 | 마무리 780~850℃ | 가속냉각 8~15℃/초 |
| 후판 | 라인파이프강 | 마무리 750~820℃ | 가속냉각 15~25℃/초 |
| 냉연 | 일반강 | 압하율 55~75% | 소둔 680~760℃ |
| 냉연 | 극저탄소강(IF) | 압하율 72~82% | 소둔 790~850℃ |

### 철스크랩 등급(B)

| 등급 | 구리 % | 실수율 % | 값 가산 만원/t |
| --- | --- | --- | --- |
| 일반(노폐·중량 혼합) | 0.3 | 90.5 | 0 |
| 혼합(중량 + 생철) | 0.16 | 92 | 3 |
| 고급(생철·신다찌) | 0.07 | 93.5 | 7 |

## 4. 설비 제원(C)

투자비와 공사 기간은 게임 진행 속도에 맞춘 값이며 실제 설비 가격이 아닙니다. 1칸은 약 30m입니다.

### 원료·물류

| 설비 | 투자비 억원 | 공사일 | 크기 | 능력 | 인원 | 필요 기술 |
| --- | --- | --- | --- | --- | --- | --- |
| 원료부두 | 600 | 25 | 3×6 | 45,000 t/일 하역 | 80 |  |
| 원료야드 | 250 | 15 | 5×7 | 400,000 t 저장 | 40 |  |
| 스크랩야드 | 60 | 8 | 3×4 | 70,000 t 저장 | 30 |  |
| 제품창고·출하장 | 80 | 10 | 3×5 | 60,000 t 저장 | 40 |  |

### 제선

| 설비 | 투자비 억원 | 공사일 | 크기 | 능력 | 인원 | 필요 기술 |
| --- | --- | --- | --- | --- | --- | --- |
| 소결공장 | 1,500 | 40 | 3×7 | 11,500 t/일 | 120 |  |
| 코크스공장 | 2,400 | 45 | 3×8 | 4,200 t/일 | 200 |  |
| 고로 (중형 2,500㎥) | 3,000 | 55 | 5×5 | 5,700 t/일 용선 | 180 |  |
| 고로 (대형 5,000㎥) | 5,500 | 75 | 6×6 | 11,500 t/일 용선 | 220 | 대형 고로 |
| 샤프트 환원로(DRI) | 2,600 | 45 | 4×4 | 5,600 t/일 DRI | 100 | 직접환원(DRI) |

### 제강·연주

| 설비 | 투자비 억원 | 공사일 | 크기 | 능력 | 인원 | 필요 기술 |
| --- | --- | --- | --- | --- | --- | --- |
| 전로공장 (300톤) | 1,900 | 40 | 4×5 | 10,700 t/일 용강 | 180 |  |
| 전기로공장 (130톤) | 650 | 28 | 4×4 | 3,600 t/일 용강 | 120 |  |
| 래들정련로(LF) | 110 | 10 | 2×2 | 8,000 t/일 | 25 |  |
| 진공탈가스(RH) | 260 | 15 | 2×2 | 9,000 t/일 | 30 | RH 진공탈가스 |
| 빌릿 연속주조기 | 320 | 18 | 3×4 | 3,900 t/일 | 50 |  |
| 슬래브 연속주조기 | 1,100 | 28 | 3×6 | 10,700 t/일 | 80 |  |

### 압연·후처리

| 설비 | 투자비 억원 | 공사일 | 크기 | 능력 | 인원 | 필요 기술 |
| --- | --- | --- | --- | --- | --- | --- |
| 철근압연공장 | 750 | 28 | 3×8 | 3,300 t/일 | 90 |  |
| 열간압연공장(HSM) | 4,200 | 55 | 4×14 | 13,000 t/일 | 250 |  |
| 후판공장 | 3,000 | 48 | 4×11 | 5,200 t/일 | 200 |  |
| 냉연공장(PL-TCM·CAL) | 2,400 | 42 | 4×9 | 5,000 t/일 | 180 |  |
| 용융아연도금공장(CGL) | 1,000 | 28 | 3×8 | 2,200 t/일 | 70 |  |

### 유틸리티

| 설비 | 투자비 억원 | 공사일 | 크기 | 능력 | 인원 | 필요 기술 |
| --- | --- | --- | --- | --- | --- | --- |
| 수전변전소 | 150 | 8 | 2×3 | 250 MW 수전 | 6 |  |
| 산소공장(ASU) | 500 | 18 | 3×3 | 1,000 kNm³/일 | 20 |  |
| 부생가스 발전소 | 1,000 | 28 | 3×4 | 220 MW | 50 |  |
| 수전해 수소공장 | 900 | 22 | 3×4 | 92 t/일 H₂ | 15 | 수전해 |
| CO₂ 포집설비(CCUS) | 1,200 | 28 | 3×3 | 3,500 t/일 CO₂ | 20 | CO₂ 포집 |

### 지원시설

| 설비 | 투자비 억원 | 공사일 | 크기 | 능력 | 인원 | 필요 기술 |
| --- | --- | --- | --- | --- | --- | --- |
| 본사·통합관제센터 | 120 | 12 | 2×3 |  | 60 |  |
| 기술연구소 | 150 | 14 | 3×3 | 10 명 수용 | 10 |  |
| 정비센터 | 60 | 8 | 2×3 | 4 팀 수용 | 4 |  |
| 안전보건센터 | 40 | 6 | 2×2 | 6 명 수용 | 4 |  |
| 구내식당 | 25 | 6 | 2×2 |  | 8 |  |

### 조경

| 설비 | 투자비 억원 | 공사일 | 크기 | 능력 | 인원 | 필요 기술 |
| --- | --- | --- | --- | --- | --- | --- |
| 소나무 | 0.3 | 0 | 1×1 |  |  |  |
| 느티나무 | 0.4 | 0 | 1×1 |  |  |  |
| 벚나무 | 0.5 | 0 | 1×1 |  |  |  |
| 화단 | 0.3 | 0 | 1×1 |  |  |  |
| 분수광장 | 6 | 2 | 2×2 |  |  |  |
| 용광로 조형물 | 15 | 3 | 2×2 |  |  |  |

## 5. 가격과 비용

기준가격에 약 4년 주기의 경기(철강재 ±13%), 시장 사건, 내 판매량에 따른 하락(최대 −35%)이 더해져 매일 바뀝니다. 열연과 철근의 기준가격은 2026년 국내 유통가(열연 80만~93만원, 철근 81만원 선)를 참고해 잡았고, 나머지 제품은 확인하지 못해 가격차를 가정했습니다.

| 품목 | 기준가격 | 하루 소화능력 t |
| --- | --- | --- |
| 분철광석 | 14.5 만원/t |  |
| 펠릿·괴광 | 20 만원/t |  |
| DR급 펠릿 | 23 만원/t |  |
| 원료탄 | 29 만원/t |  |
| PCI탄 | 20 만원/t |  |
| 부원료(석회석) | 4.5 만원/t |  |
| 철스크랩 | 40 만원/t |  |
| 합금철 | 175 만원/t |  |
| 아연 | 410 만원/t |  |
| 산업용 전력 | 16.5 만원/MWh |  |
| 천연가스 | 1.5 만원/GJ |  |
| 구매 수소 | 650 만원/t |  |
| 탄소배출권 | 3 만원/tCO₂ |  |
| 냉선(형선) | 52 만원/t | 2,500 |
| 직접환원철(DRI) | 50 만원/t | 1,500 |
| 빌릿 | 68 만원/t | 3,500 |
| 슬래브·일반 | 66 만원/t | 9,000 |
| 슬래브·고강도 | 72 만원/t | 1,500 |
| 슬래브·API | 82 만원/t | 600 |
| 슬래브·IF | 76 만원/t | 900 |
| 슬래그 | 1.8 만원/t |  |
| 철근 | 84 만원/t | 4,200 |
| 열연코일·일반 | 86 만원/t | 9,500 |
| 열연코일·고강도 | 94 만원/t | 2,200 |
| 열연코일·API | 112 만원/t | 900 |
| 열연코일·IF | 95 만원/t | 1,500 |
| 후판·일반 | 90 만원/t | 3,000 |
| 후판·고강도 | 102 만원/t | 2,200 |
| 후판·API | 125 만원/t | 700 |
| 냉연코일·일반 | 99 만원/t | 3,600 |
| 냉연코일·IF | 116 만원/t | 2,000 |
| 도금코일·일반 | 110 만원/t | 2,400 |
| 도금코일·IF | 133 만원/t | 1,800 |

| 비용 규칙 | 값 | 등급 | 견줄 근거 |
| --- | --- | --- | --- |
| 인건비 | 1인당 연 1.2억원(급여 1억원 + 사회보험·복리 20%) | C | 포스코 2025년 1인 평균 급여 1억 1,600만원(A) |
| 구내 운반비 | 300원/t·칸 | C |  |
| 출하 운임 | 2만원/t | C |  |
| 판매관리비 | 철강재 매출의 2.5% | C |  |
| 계획정비 | 한 번에 투자비의 0.9% | C |  |
| 감가상각 | 20년 정액 | C |  |
| 스크랩 수요 압력 | 하루 6,000t 안팎부터 값이 오르고 최대 20% | C |  |

## 6. 시나리오 조건(C)

| 시나리오 | 시작 자금(차입금은 잔액/한도) | 권장 기한 | 목표 |
| --- | --- | --- | --- |
| 전기로 미니밀 창업 | 현금 2,600억원, 차입금 0/1,500억원 | 4년 | 철근 누적 판매 200만t 이상<br>전기로 전력 원단위 360kWh/t 이하<br>최근 1년 영업이익 500억원 이상<br>회사 평점 640점 이상 |
| 일관제철소 견학과 운영 | 현금 2,200억원, 차입금 3,000/9,000억원 | 5년 | 고로 코크스비 340kg/t 이하<br>최근 1년 영업이익 4,000억원 이상<br>고급강(고강도·API·IF) 누적 판매 60만t 이상<br>회사 평점 760점 이상 |
| 일관제철소 건설 | 현금 14,000억원, 차입금 0/8,000억원 | 8년 | 조강 누적 생산 1,200만t 이상<br>최근 1년 영업이익 4,500억원 이상<br>차입금 잔액 1,000억원 이하<br>회사 평점 780점 이상 |
| 탄소중립 전환 | 현금 9,000억원, 차입금 2,000/9,000억원 | 12년 | 최근 6개월 CO₂ 원단위 0.8t/t 이하<br>최근 1년 조강생산 200만t 이상<br>최근 1년 영업이익 1,500억원 이상<br>(모두 같은 시점에 만족) |
| 자유 건설 | 제한 없음 | 없음 | 없음 |

## 7. 출처(A)

검색 결과의 발췌로 확인한 목록입니다. 원문 전체를 대조하지 못했으므로 인용하기 전에 링크에서 확인하세요.

### 공정별 에너지와 CO₂

- 2024년 조강 1톤당 CO₂와 에너지: 고로-전로 2.34t·23.88GJ, 스크랩-전기로 0.69t·9.84GJ, 직접환원-전기로 1.47t·23.30GJ, 세계 평균 1.92t·20.95GJ. [worldsteel Sustainability Indicators 2024](https://worldsteel.org/wider-sustainability/sustainability-indicators-2024-report/) (협회·공공)
- 같은 집계의 PDF. [worldsteel Sustainability Indicators 2025 PDF](https://worldsteel.org/wp-content/uploads/Sustainability-Indicators-2025.pdf) (협회·공공)
- 고로-전로 조강 1톤의 원료: 철광석 1,400kg, 석탄 800kg, 석회석 300kg, 스크랩 120kg. [worldsteel Raw Materials Fact Sheet (2018)](https://steel.org.au/getattachment/458fa31b-2586-47bb-a645-9411140863dd/WSA_fact_raw_materials_2018.pdf) (협회·공공)

### 원료와 시세

- 2026년 철광석 약 99~110달러/t, 원료탄 약 238~241달러/t, 국내 스크랩 42→48만원/t. [증권사 산업 보고서(2026-07-13)](https://stock.pstatic.net/stock-research/industry/57/20260713_industry_306204000.pdf) (시황기관)
- 2026년 12월 국내 열연 유통가 톤당 90만원 초중반. [철강금속신문(2026-12)](https://www.snmnews.com/news/articleView.html?idxno=579282) (언론)
- 중국 고로 강 1톤에 철광석 1.6t, 원료탄 0.54t을 쓰는 스프레드 계산. [Argus](https://www.argusmedia.com/ja/news-and-insights/latest-market-news/1843162-analysis-iron-ore-rally-squeezes-china-steel-margins) (시황기관)
- 용선 원가 = 1.6 × 철광석 + 0.77 × 강점탄. [Fastmarkets Ferrous Analytics (2022-10)](https://xml.metalbulletin.com/Assets/pdf/Ferrous%20analytics/FerrousAnalytics_October2022.pdf) (시황기관)
- 2026년 4월 국내 열연 유통가 톤당 93만원(연초 80만원). [뉴시스(2026-04-17)](https://mobile.newsis.com/view/NISX20260417_0003595740) (언론)
- 2026년 4월 둘째 주 국내 철근 톤당 81만원 선. [증권사 산업 보고서(2026-04-13)](https://stock.pstatic.net/stock-research/industry/57/20260413_industry_238240000.pdf) (시황기관)
- 일본·중국산 열연에 덤핑방지관세 28.16~33.43% 또는 가격인상약속을 5년간 적용하기로 의결(2026-02). [산업통상부](https://www.motir.go.kr/kor/article/ATCL3f49a5a8c/171530/view) (협회·공공)

### 철강사 경영

- 포스코 별도 2025년 매출 35조 110억원, 영업이익 1조 7,800억원, 영업이익률 5.1%. [SMM 글로벌 철강사 특집](https://news.metal.com/ko/newscontent/103877019-smm-글로벌-철강사-특집-posco-사업-실적-보고서) (시황기관)
- 포스코 2025년 말 정규직 16,299명, 1인 평균 급여 1억 1,600만원. [CEO스코어데일리(2026-04-15)](https://www.ceoscoredaily.com/page/view/2026041509492621680) (언론)

### 소결과 코크스

- 소결 분코크스 원단위, 염기도, 생산성 범위. [SAGE 소결 연구](https://journals.sagepub.com/doi/10.1177/03019233251357167) (논문)
- 소결 분코크스와 생산성. [ISIJ International 55(4)](https://www.jstage.jst.go.jp/article/isijinternational/55/4/55_758/_html/-char/en) (논문)
- 소결기 생산성 32~42 t/㎡·일 등 조업 지표. [Sinter Plant Presentation](https://www.scribd.com/doc/233109941/Sinter-Plant-Presentation-Sinter-Operation) (발표자료)
- COG 발생 300~350 N㎥/t-석탄, 코크스 회수율. [Terra Insight](https://www.terra-insight.com/insights/coke-oven-by-product-crude-tar-benzene-ammonium-sulphate-steel-plant-reconciliation/) (백과·블로그)
- COG 약 420 N㎥/t-코크스. [특허 CN103131490B](https://patents.google.com/patent/CN103131490B/en) (특허)
- CSR·CRI 시험법(200g, 1,100℃ CO₂, 2시간, 600회전). [Wikipedia: Coke strength after reaction](https://en.wikipedia.org/wiki/Coke_strength_after_reaction) (백과·블로그)
- 고로용 코크스 시험의 주 적용 대상 CRI < 33, CSR > 55. [BSI 표준 안내](https://knowledge.bsigroup.com/products/coke-determination-of-coke-reactivity-index-cri-and-coke-strength-after-reaction-csr) (협회·공공)
- CDQ 발전 113→145 kWh/t-코크스. [CDQ 발전 연구(Tech Science)](https://file.techscience.com/uploads/attached/file/20230425/20230425160141_25147.pdf) (논문)
- CDQ 115t/h 설비의 연간 순발전량 약 132,000MWh(코크스 100만 톤 기준). [Nippon Steel Engineering 발표(SEAISI)](https://www.seaisi.org/storage/event_agendas/I1g89piZm0F9rjew0FBkeyLZUC2VgrLyo1SXleNN.pdf) (업체)

### 고로

- 코크스비 286~320, PCI 170~220 kg/t, 열풍온도 1,200~1,300℃. [iFactory 고로 생산성 글](https://ifactoryapp.com/industries/steel-plant/blast-furnace-productivity-optimization-coke-rate) (업체)
- 코크스 약 300 + PCI 200 kg/t를 업계 표준으로 소개. [Modern Iron Making Part 3](https://www.scribd.com/document/467465355/Modern-Iron-Making-Part-3) (발표자료)
- 일본 평균 PCI 약 130 kg/t, 최고 기록 266 kg/t. [Nippon Steel Technical Report 94](https://www.nipponsteel.com/en/tech/report/nsc/pdf/n9402.pdf) (업체)
- 장입 예: 소결 1,039, 펠릿 251, 광석 333, 코크스 471, 슬래그 343 kg/t. [Int. J. of ISSI](https://journal.issiran.com/article_248315_71f9f4ddbc7b983fbc35dce37742fc0f.pdf) (논문)
- 국내 6,000㎥ 고로의 출선비 2.4~2.5, 연 548만~550만 톤. [뉴스핌(2013)](https://newspim.com/news/view/20130809000370) (언론)
- 고로 개수 주기 약 15년, 내용적 확대 이력. [산업일보(2013)](https://kidd.co.kr/news/166513) (언론)
- 수재슬래그 공급이 한정되어 전체 배출 감소에는 한계가 있다는 검토. [IStructE: Efficient use of GGBS](https://www.istructe.org/resources/guidance/efficient-use-of-ggbs-in-reducing-global-emissions/) (협회·공공)

### 직접환원과 수소

- 펠릿 1.42t, 천연가스 2.35~2.5Gcal, 전력 120kWh, 100% 수소 약 650 N㎥/t. [MIDREX 발표(DOE 2018)](https://www.energy.gov/sites/prod/files/2018/08/f54/fcto-h2-scale-kickoff-2018-8-chevrier.pdf) (발표자료)
- 열간장입 절감 28~105 kWh/t, 최대 650℃ 장입. [MIDREX 기술 기사](https://www.midrex.com/tech-article/getting-the-most-from-direct-reduced-iron-operational-results-of-midrex-hot-transport-hot-charging/) (업체)
- 금속화율 약 91~96%, 탄소 1.5~4.3%. [Processes 9(2) 402](https://epub.uni-bayreuth.de/5309/1/2021-processes-09-00402.pdf) (논문)
- 천연가스 약 10GJ/t, 전력 약 73kWh/t, DRI 10% 증가마다 전기로 전력 약 14.5kWh/t 증가. [EU INCITE: ENERGIRON](https://innovation-centre-for-industrial-transformation.ec.europa.eu/innovative-techniques/energiron-technology-drieaf-production-route-using-natural-gas-or-h2) (협회·공공)
- 수전해 시스템 평균 전력 알칼라인 약 52, PEM 약 54 kWh/kg(설비마다 편차가 큼). [IRENA 재생에너지 기술 혁신 지표(2022)](https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2022/Mar/IRENA_Tech_Innovation_Indicators_2022_.pdf) (협회·공공)
- 연 30만 톤 수소환원 실증설비 계획(2028년, 포항). [sidae.com 기사(2026-10)](https://www.sidae.com/article/2026100717175468144) (언론)
- 실증사업 총사업비 8,146억원(2026~2030년). [CEO스코어데일리(2026-10)](https://www.ceoscoredaily.com/page/view/2026102316450490637) (언론)

### 제강과 정련

- 전로 주기 약 40분, 산소 약 48 N㎥/t, 순도 99.5% 이상. [BOF 강의자료](https://www.scribd.com/document/387041017/52163420-Chapter-9-BOF-pdf) (발표자료)
- 전기로 전력 300~400(우수), 400~450 kWh/t, 산소 32~36 N㎥/t. [전기로 원료 배합 발표자료](https://www.slideshare.net/slideshow/influence-of-metallics-and-eaf-type-on-specific-consumptions-and-productivity/76057971) (발표자료)
- 전극 0.7~1.2 kg/t, Tap-to-Tap 32~42분. [Primetals EAF 브로슈어](https://www.primetals.com/fileadmin/user_upload/content/01_portfolio/2_steelmaking/electric-steelmaking/ELECTRIC_ARC_FURNACE.pdf) (업체)
- 미국 전기로 평균 약 440 kWh/t. [Metals 15(1) 13](https://www.mdpi.com/2075-4701/15/1/13) (논문)
- 제품별 구리 한계: IF 0.03, 딥드로잉 0.04, 드로잉 0.06, 상업용 0.10, 구조용 0.12, 철근 0.4 wt% (표의 열 대응은 발췌에서 추정). [Jin & Mishra](https://par.nsf.gov/servlets/purl/10205039) (논문)
- RH 10torr 이하에서 약 20분에 탄소 50ppm 이하. [미국 특허 5520718](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5520718) (특허)
- LF 55분에 탈황 최대 80%. [미국 특허 5472479](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5472479) (특허)
- 황 0.002% 미만과 칼슘 처리로 수소유기균열 저항성 확보. [미국 특허 4153454](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/4153454) (특허)
- 슬래브 과열도가 높을수록 등축정 비율이 줄고, 전자교반으로 되돌릴 수 있음(전기강판 현장시험). [Materials Transactions 63(2) 112](https://www.jstage.jst.go.jp/article/matertrans/63/2/63_MT-M2021185/_article/-char/en) (논문)

### 압연과 제품

- 슬래브 추출 1,200~1,250℃, 마무리 860℃ 이상, 권취 550~750℃. [미국 특허 6171416](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/6171416) (특허)
- 열연 가열·마무리·권취 온도의 다른 예. [미국 특허 11708623](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11708623) (특허)
- 재가열 1.2 MMBtu/ton 미만을 목표로 한 신형 가열로(약 1.3~1.4 GJ/t로 환산). [US DOE Better Buildings](https://betterbuildingssolutioncenter.energy.gov/showcase-projects/cleveland-cliffs-heating-steel-state-art-energy-efficient-furnaces/printpdf) (협회·공공)
- 열편장입 연료 절감 약 25~40%. [Steelonthenet: Hot charging](https://steelonthenet.com/hot-charging.html) (백과·블로그)
- 철근 수냉 뒤 복열 500~700℃. [미국 특허 11447842](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11447842) (특허)
- 템프코어로 항복강도 최대 1.5배, 인장강도 최대 1.3배, 연신율은 조금 감소. [Metals and Materials International (2020)](https://doi.org/10.1007/s12540-020-00840-4) (논문)
- 도금욕 Al: GI 0.15~0.25%, GA 0.08~0.135%(용해 Al). [미국 특허 9181612](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9181612) (특허)
- GA 도금층 철 함량 8~12%. [미국 특허 8470102](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8470102) (특허)

### 에너지

- 발열량: COG 약 17.9~18, BFG 3.37~3.59 MJ/N㎥. [UK DEFRA 가스 발열량 검토](https://uk-air.defra.gov.uk/reports/cat07/1107061136_IP_Task_9_CV_Review_Non-Standard_Gaseous_Fuels.pdf) (협회·공공)
- LDG 회수 0.54~0.92 GJ/t, 50~100 N㎥/t. [IIP: BOF heat and gas recovery](https://www.iipinetwork.org/wp-content/Ietd/content/bof-heat-and-gas-recovery.html) (협회·공공)
- TRT 15~60 kWh/t 등 절감 기술 목록. [일본철강연맹 TCL(ASEAN) v4.1](https://www.jisf.or.jp/en/activity/climate/Technologies/documents/TCL_ASEAN_BF-BOF_v.4.1_2023.pdf) (협회·공공)
- 부생가스 조성: 노정가스 CO 20~30%, 전로가스 CO 50~70%, 코크스로가스 H₂ 55~70%. [미국 특허 10697031](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10697031) (특허)

### 탄소와 안전 제도

- 국내 전력 배출계수 0.4173(2023년), 0.4541(2020~2022년 평균) tCO₂/MWh. [쿠키뉴스(2025-12)](https://www.kukinews.com/article/view/kuk202512180131) (언론)
- 국내 배출권(KAU25) 2026년 8월 20일 30,100원, 8월 말 29,450원. [더파워(2026-09)](https://www.thepowernews.co.kr/view.php?ud=202609091327375744de3f0aa1be_7) (언론)
- 제4차 계획기간(2026~2030) 772개 업체에 23억 6,299만 톤 할당. [기후에너지환경부 보도자료(2025-12)](https://www.korea.kr/briefing/pressReleaseView.do?newsId=156737066) (협회·공공)
- 발전 부문 유상할당 비율 15%에서 2030년 50%까지 단계 상향. [경향신문(2025-12)](https://www.khan.co.kr/article/202512282046015) (언론)
- CBAM 확정기간 2026-01-01 시작, 인증서 판매 2027-02-01. [법무법인 세종 뉴스레터](https://www.shinkim.com/kor/media/newsletter/3244) (언론)
- 중대재해처벌법 50인 미만 사업장 적용(2024-01-27). [뉴시스(2024-01)](https://www.newsis.com/view/NISX20240125_0002605330) (언론)
- 영국 CO 노출기준 8시간 20ppm, 15분 100ppm(EH40 4판 인용). [UK Health Security Agency 일산화탄소 자료](https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/1077807/UKHSA-incident-management-carbon-monoxide.pdf) (협회·공공)
- 무배출에 가까운 강재의 문턱: 스크랩 0%면 조강 1톤당 400kg, 100%면 50kg CO₂e(IEA 제안과 같은 값). [Climate Group SteelZero](https://www.theclimategroup.org/hubfs/SteelZero/SteelZero%20mass%20balance%20position_clean.pdf) (협회·공공)
- 무배출·저배출 철강과 시멘트 정의. [IEA(2024)](https://www.iea.org/reports/definitions-for-near-zero-and-low-emissions-steel-and-cement-and-underlying-emissions-measurement-methodologies/executive-summary) (협회·공공)
