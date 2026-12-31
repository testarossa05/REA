// 비용 기준. 근거와 등급(A/B/C)은 docs/REFERENCE_DATA.md에 정리한다
import type { FacDef } from './types';

/** 직원 1인당 인건비, 억원/년. 급여 1억원에 사회보험·복리후생 20%를 더한 가정 */
export const WAGE_YEAR = 1.2;
/** 억원/인·일 */
export const WAGE = WAGE_YEAR / 365;
/** 구내 운반비, 만원/t·칸 */
export const HAUL = 0.03;
/** 출하 운임, 만원/t */
export const FREIGHT = 2;
/** 판매관리비, 매출 대비 */
export const SGA = 0.025;
/** 계획정비 1회 비용, 투자비 대비 */
export const MAINT = 0.009;

/** 설비 하나가 쉬어도 나가는 돈(억원/일): 인건비와 보험·용역비. 감가상각은 뺀 값이다 */
export const dayFixed = (d: FacDef) => d.staff * WAGE + d.fixed * 0.35;
