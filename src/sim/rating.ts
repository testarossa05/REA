// 회사 평점(0~1000): 고객·환경·안전·기술·재무 각 200점
import { DEF } from './facilities';
import { FAMILY, MAT } from './materials';
import { COEF, clamp, has } from './recipes';
import type { Sim } from './sim';
import { PROD } from './sim';
import { TECHS } from './techs';
import type { Facility, Mat } from './types';

/** 설비 하나의 환경부하(저감설비·가동률 반영) */
export function emission(sim: Sim, f: Facility) {
  const e = DEF[f.type].env;
  if (!e || f.state === 'building') return { dust: 0, gas: 0, noise: 0 };
  const u = 0.25 + 0.75 * Math.min(1, f.util);
  const dust = e.dust * (has(f, 'bag') ? COEF.bag : 1) * (has(f, 'dome') ? COEF.dome : 1);
  const gas = e.gas * (has(f, 'scr') ? COEF.scr : 1);
  void sim;
  return { dust: dust * u, gas: gas * u, noise: e.noise * u };
}

export function greenScore(sim: Sim) {
  let g = 0;
  for (const f of sim.s.facs) g += DEF[f.type].green ?? 0;
  return g + sim.s.trees.length * 0.12;
}

export function pollution(sim: Sim) {
  let p = 0;
  for (const f of sim.s.facs) {
    const e = emission(sim, f);
    const sum = e.dust + e.gas + e.noise * 0.5;
    if (!sum) continue;
    const d = sim.w.townDist(f);
    p += sum * (0.22 + 0.78 / (1 + (d / 17) ** 2));
  }
  p += sim.s.en.flare / 9000;
  const green = 1 - Math.min(0.3, greenScore(sim) / 500);
  const staff = 1 - Math.min(0.2, sim.s.staff.env * 0.035);
  return p * green * staff;
}

export function staffTotal(sim: Sim) {
  const st = sim.s.staff;
  return sim.s.facs.reduce((a, f) => a + (f.state === 'building' ? 0 : DEF[f.type].staff), 0) + st.mech * 10 + st.res + st.safety + st.env;
}

export function updateRatings(sim: Sim) {
  const s = sim.s;
  const mv = (x: number, t: number, k: number) => x + (t - x) * k;
  const total = staffTotal(sim);
  s.envScore = mv(s.envScore, 100 * Math.exp(-pollution(sim) / 62), 0.03);

  const canteens = sim.s.facs.filter((f) => f.type === 'canteen' && f.state !== 'building').length;
  const cover = total > 0 ? Math.min(1, (canteens * 450) / total) : 1;
  const over = sim.s.facs.some((f) => f.util > 1.02) ? 4 : 0;
  s.morale = mv(s.morale, clamp(52 + 16 * cover + Math.min(12, greenScore(sim) / 18) + (s.safeScore - 60) * 0.2 - over, 10, 100), 0.03);

  const proc = sim.s.facs.filter((f) => DEF[f.type].process && f.state !== 'building');
  const cond = proc.length ? proc.reduce((a, f) => a + f.cond, 0) / proc.length : 100;
  const need = Math.max(1, total / 260);
  const cov = Math.min(1, s.staff.safety / need);
  const center = sim.has('safety') ? 6 : 0;
  s.safeScore = mv(s.safeScore, clamp(38 + 34 * cov + center + (cond - 70) * 0.5 + (s.morale - 60) * 0.15, 5, 100), 0.03);

  // 신뢰는 서서히 중간으로 돌아온다
  s.trust = clamp(mv(s.trust, sim.has('office') ? 55 : 50, 0.0015), 0, 100);

  let q = 0;
  let n = 0;
  for (const m of PROD) {
    const w = s.flows[`p:${m}`] ?? 0;
    if (w < 10) continue;
    q += (sim.attr(m as Mat).q ?? 80) * w;
    n += w;
  }
  const quality = n > 0 ? q / n : 60;
  const rec = sim.recent(3);
  const rev = Object.values(rec.rev).reduce((a, b) => a + b, 0);
  const cost = Object.values(rec.cost).reduce((a, b) => a + b, 0);
  const margin = rev > 1 ? (rev - cost - rec.dep - rec.interest) / rev : 0;
  const target = {
    cust: s.trust * 2,
    env: s.envScore * 2,
    safe: s.safeScore * 2,
    tech: 110 * (s.tech.length / TECHS.length) + 90 * clamp((quality - 50) / 45, 0, 1),
    fin: s.months.length < 2 ? 90 : clamp(45 + margin * 520, 0, 200),
  };
  const r = s.rating;
  for (const k of ['cust', 'env', 'safe', 'tech', 'fin'] as const) r[k] = mv(r[k], target[k], 0.06);
  r.total = Math.round(r.cust + r.env + r.safe + r.tech + r.fin);
}

export const familyName = (m: string) => FAMILY[MAT[m].family!]?.name ?? '';
