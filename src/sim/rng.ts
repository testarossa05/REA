// 재현 가능한 난수(mulberry32). 상태를 SimState에 두어 세이브/테스트에서 같은 결과를 낸다.
export interface HasRng {
  rng: number;
}

export function rand(s: HasRng): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const range = (s: HasRng, a: number, b: number) => a + rand(s) * (b - a);
export const chance = (s: HasRng, p: number) => rand(s) < p;
export const pick = <T>(s: HasRng, arr: readonly T[]): T => arr[Math.floor(rand(s) * arr.length)];

/** 평균 0, 표준편차 1 정규난수 */
export function gauss(s: HasRng): number {
  let u = 0;
  while (u === 0) u = rand(s);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand(s));
}

export function weighted<T>(s: HasRng, items: { v: T; w: number }[]): T | null {
  const sum = items.reduce((a, b) => a + b.w, 0);
  if (sum <= 0) return null;
  let r = rand(s) * sum;
  for (const it of items) {
    r -= it.w;
    if (r <= 0) return it.v;
  }
  return items[items.length - 1].v;
}
