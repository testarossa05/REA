// 개발용: 시나리오를 불러와 장면만 그린다. 예) /dev/view.html?s=tour&days=60&x=30&z=30&zoom=14&tod=night
import { GameScene } from '../src/render/scene';
import type { Tod } from '../src/render/scene';
import { SCENARIOS } from '../src/sim/scenarios';

const q = new URLSearchParams(location.search);
const sc = SCENARIOS.find((s) => s.id === (q.get('s') ?? 'tour'))!;
const sim = sc.make();
for (let i = 0; i < Number(q.get('days') ?? 20) * 10; i++) sim.step();
const g = new GameScene(document.getElementById('c') as HTMLCanvasElement);
g.opts.tod = (q.get('tod') ?? 'day') as Tod;
g.applyOpts();
g.resize(innerWidth, innerHeight);
g.attach(sim);
g.focus(Number(q.get('x') ?? 30), Number(q.get('z') ?? 33), Number(q.get('zoom') ?? 15), true);
if (q.get('flow')) g.flowOn = true;
if (q.get('grid')) g.showGrid(true);
for (let i = 0; i < Number(q.get('rot') ?? 0); i++) g.rotate(1);
const warm = Number(q.get('warm') ?? 60);
let acc = 0;
for (let i = 0; i < warm; i++) {
  acc += 0.05;
  g.frame(0.05, 0.03, 1);
}
Object.assign(window, { g, sim, acc });
document.title = 'ready';
