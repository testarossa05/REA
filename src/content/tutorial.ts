import type { GameApi } from '../game/game';
export interface Step { title: string; text: string; todo?: string; hot?: string; wiki?: string; enter?: (g: GameApi) => void; done?: (g: GameApi) => boolean }
export const stepsOf = (_id: string): Step[] => [];
