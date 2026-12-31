// 단면도 점검용 페이지. ?id=bf,eaf&t=3,6,9&s=tour&days=90&set=ccm_s.speed:1.8&up=cdq
import '../src/ui/style.css';
import { G, VH, VW } from '../src/ui/diagram/draw';
import { DIAGRAMS, valuesOf } from '../src/ui/diagram/diagram';
import { SCENARIOS } from '../src/sim/scenarios';

const q = new URLSearchParams(location.search);
const ids = (q.get('id') ?? Object.keys(DIAGRAMS).join(',')).split(',');
const ts = (q.get('t') ?? '3').split(',').map(Number);
const cols = Number(q.get('c') ?? 3);
const sim = SCENARIOS.find((s) => s.id === (q.get('s') ?? 'tour'))!.make();
const days = Number(q.get('days') ?? 60);
for (let i = 0; i < days * 10; i++) sim.step();
for (const s of (q.get('set') ?? '').split(',').filter(Boolean)) {
  const [a, v] = s.split(':');
  const [type, k] = a.split('.');
  for (const f of sim.list(type as never)) f.params[k] = Number(v);
}
for (const u of (q.get('up') ?? '').split(',').filter(Boolean)) for (const f of sim.s.facs) if (!f.upgrades.includes(u)) f.upgrades.push(u);
if (q.get('set') || q.get('up')) for (let i = 0; i < 20; i++) sim.step();
const box = document.createElement('div');
box.style.cssText = `display:grid;grid-template-columns:repeat(${cols},${VW}px);gap:8px;padding:8px;font:14px 'Plex KR'`;
document.body.append(box);
void document.fonts.load('700 15px "Plex KR"').then(() => document.fonts.load('400 15px "Plex KR"')).then(() => {
  for (const id of ids)
    for (const t of ts) {
      const c = document.createElement('canvas');
      const r = devicePixelRatio;
      c.width = VW * r;
      c.height = VH * r;
      c.style.width = `${VW}px`;
      const k = c.getContext('2d')!;
      k.scale(r, r);
      const g = new G(k);
      g.begin(t, -1);
      const v = valuesOf(id, sim);
      for (const u of (q.get('v') ?? '').split(',').filter(Boolean)) {
        const [k, n] = u.split(':');
        if (n === undefined) v.up.add(k);
        else v.p[k] = v.k[k] = Number(n);
      }
      if (q.get('fam')) v.fam = q.get('fam') as never;
      DIAGRAMS[id].draw(g, v);
      box.append(c);
    }
  document.title = 'done';
});
