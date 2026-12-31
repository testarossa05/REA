import type { Sim } from '../../sim/sim';
import type { FacType, Facility } from '../../sim/types';
export const DIAGRAMS: Record<string, { name: string; note: string }> = {};
export const diagramOf = (_t: FacType): string => '';
export const Diagram = (_p: { id: string; f?: Facility; sim: Sim }) => null;
