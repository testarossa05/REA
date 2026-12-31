// 게임 화면: 카메라, 조명, 설비 표시, 물류, 입자, 선택·배치 표시
import * as THREE from 'three';
import { DEF, footprint } from '../sim/facilities';
import { STORAGE } from '../sim/sim';
import type { Sim } from '../sim/sim';
import { dateOf } from '../sim/state';
import type { FacType, Facility } from '../sim/types';
import { H, W, buildable, cells, idx } from '../sim/world';
import type { Cell } from '../sim/world';
import { B, seeded, toObject } from './builder';
import type { Emitter, Pile } from './builder';
import { drawPile, makeMats, setGlow } from './materials';
import { MODEL, treeGeo } from './models';
import { Glows, Particles } from './particles';
import { railMask, roadModel } from './roads';
import { makeTerrain } from './terrain';
import { Crowd, FLOW_COLOR, Fleet, FlowView, Harbor, hotMetalPaths, routes } from './traffic';
import type { FlowLine } from './traffic';

export type Tod = 'day' | 'dusk' | 'night' | 'cycle';
export interface ViewOpts {
  shadow: 0 | 1 | 2;
  tod: Tod;
  particles: number; // 0..1
  pixelRatio: number;
}

const ELEV = (33 * Math.PI) / 180;

type IconKind = 'road' | 'power' | 'gas' | 'in' | 'out' | 'broken' | 'maint' | 'reline' | 'off' | 'up' | `b${number}`;

interface Prefab {
  model: B;
  body: THREE.Group;
  parts: { o: THREE.Group; at: THREE.Vector3; m: THREE.Matrix4; move: (o: THREE.Object3D, t: number, load: number) => void }[];
}

class FacView {
  group = new THREE.Group();
  parts: { o: THREE.Object3D; move: Prefab['parts'][number]['move'] }[] = [];
  glow: THREE.Mesh[] = [];
  emit: { e: Emitter; p: THREE.Vector3; acc: number }[] = [];
  piles: { p: Pile; mesh: THREE.Mesh | null; fill: number }[] = [];
  lamps: { at: [number, number, number]; color: string; size: number }[] = [];
  icon: THREE.Sprite | null = null;
  iconKind: IconKind | '' = '';
  hot = true;
  /** 건설 현장 모습으로 표시 중 */
  site = false;
  load = 0;
  pop = 1;
  center = new THREE.Vector3();
  box = new THREE.Box3();
  constructor(
    public f: Facility,
    public key: string,
  ) {}
}

export class GameScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 420);
  readonly mats = makeMats();
  private hemi = new THREE.HemisphereLight('#dfefff', '#8b8468', 1.7);
  private sun = new THREE.DirectionalLight('#fff1d6', 2.6);
  private terrain = makeTerrain(this.mats);
  private world = new THREE.Group();
  private roads: THREE.Group | null = null;
  private roadLamps: { at: [number, number, number]; color: string; size: number }[] = [];
  private trees: THREE.InstancedMesh[] = [];
  private treeSeason = -1;
  private views = new Map<number, FacView>();
  private prefabs = new Map<string, Prefab>();
  private conveyors: THREE.Group | null = null;
  private fleet = new Fleet(this.mats);
  private crowd = new Crowd(this.mats);
  private harbor = new Harbor(this.mats);
  private flows = new FlowView();
  private parts = new Particles();
  private glows = new Glows();
  private icons = new Map<string, THREE.SpriteMaterial>();
  private grid: THREE.LineSegments;
  private tiles: THREE.InstancedMesh;
  private ghost: { key: string; o: THREE.Group } | null = null;
  private ghostMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.78 });
  private sel = brackets('#ffd23f');
  private hov = brackets('#ffffff');
  private sim: Sim | null = null;
  private roadVer = -1;
  private routeAt = 0;
  private syncAt = 0;
  private lampDirty = true;
  /** 애니메이션 시계(초) */
  private t = 0;
  private real = 0;
  // 카메라
  target = new THREE.Vector3(30, 0, 33);
  zoom = 15;
  private az = 0;
  private azGoal = 0;
  private goal: { x: number; z: number; zoom: number } | null = null;
  private w = 1;
  private h = 1;
  private night = 0;
  opts: ViewOpts = { shadow: 2, tod: 'day', particles: 1, pixelRatio: 1 };
  selected: number | null = null;
  hovered: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color('#5fa3b8');
    this.scene.add(this.hemi, this.sun, this.sun.target, this.terrain.group, this.world);
    this.sun.castShadow = true;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.bias = -0.0004;
    this.world.add(this.fleet.group, this.crowd.group, this.harbor.group, this.flows.mesh, this.parts.points, this.glows.points);
    // 격자
    const p: number[] = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (!buildable(x, y)) continue;
        p.push(x, 0.02, y, x + 1, 0.02, y, x, 0.02, y, x, 0.02, y + 1);
      }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.grid = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: '#2d3b2a', transparent: true, opacity: 0.2 }));
    this.grid.visible = false;
    const q = new THREE.PlaneGeometry(0.94, 0.94);
    q.rotateX(-Math.PI / 2);
    this.tiles = new THREE.InstancedMesh(q, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }), 420);
    this.tiles.frustumCulled = false;
    this.tiles.count = 0;
    this.tiles.renderOrder = 2;
    this.tiles.setColorAt(0, new THREE.Color('#fff'));
    this.world.add(this.grid, this.tiles, this.sel, this.hov);
    this.sel.visible = this.hov.visible = false;
    this.makeTrees();
    this.applyOpts();
  }

  // ─────────────── 설정 ───────────────
  applyOpts() {
    const o = this.opts;
    this.renderer.setPixelRatio(o.pixelRatio);
    this.renderer.shadowMap.enabled = o.shadow > 0;
    this.sun.castShadow = o.shadow > 0;
    const n = o.shadow === 2 ? 3072 : 1536;
    if (this.sun.shadow.mapSize.x !== n) {
      this.sun.shadow.mapSize.set(n, n);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.renderer.setSize(this.w, this.h, false);
  }
  resize(w: number, h: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.renderer.setSize(this.w, this.h, false);
  }
  /** 월드 1타일의 화면 픽셀 수 */
  get ppu() {
    return this.h / (2 * this.zoom);
  }

  attach(sim: Sim) {
    this.sim = sim;
    for (const v of this.views.values()) this.drop(v);
    this.views.clear();
    this.roadVer = -1;
    this.routeAt = 0;
    this.treeSeason = -1;
    this.parts.clear();
    this.harbor.clear();
    this.selected = this.hovered = null;
    this.clearGhost();
    this.sync(true);
  }

  // ─────────────── 카메라 ───────────────
  private dir(out = new THREE.Vector3()) {
    const a = Math.PI / 4 + this.az;
    return out.set(Math.cos(a) * Math.cos(ELEV), Math.sin(ELEV), Math.sin(a) * Math.cos(ELEV));
  }
  private clampTarget() {
    this.target.x = Math.max(-6, Math.min(W + 6, this.target.x));
    this.target.z = Math.max(-6, Math.min(H + 6, this.target.z));
  }
  panBy(dx: number, dy: number) {
    const a = Math.PI / 4 + this.az;
    const k = 1 / this.ppu;
    // 화면 오른쪽 = (sin a, -cos a), 화면 아래 = (cos a, sin a)/sin(고도)
    const rx = Math.sin(a);
    const rz = -Math.cos(a);
    const f = k / Math.sin(ELEV);
    this.target.x += -dx * k * rx - dy * f * Math.cos(a);
    this.target.z += -dx * k * rz - dy * f * Math.sin(a);
    this.goal = null;
    this.clampTarget();
    this.updateCam();
  }
  zoomAt(px: number, py: number, factor: number) {
    const a = this.groundAt(px, py);
    this.zoom = Math.max(3.2, Math.min(34, this.zoom * factor));
    this.updateCam();
    const b = this.groundAt(px, py);
    this.target.x += a.x - b.x;
    this.target.z += a.z - b.z;
    this.goal = null;
    this.clampTarget();
    this.updateCam();
  }
  rotate(d: 1 | -1) {
    this.azGoal += (d * Math.PI) / 2;
  }
  get quarter() {
    return (((Math.round(this.azGoal / (Math.PI / 2)) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
  }
  focus(x: number, z: number, zoom = this.zoom, instant = false) {
    if (instant) {
      this.target.set(x, 0, z);
      this.zoom = zoom;
      this.goal = null;
      this.updateCam();
    } else this.goal = { x, z, zoom };
  }
  focusFac(id: number, zoom?: number) {
    const f = this.sim?.fac(id);
    if (!f) return;
    const [w, d] = footprint(f.type, f.rot);
    this.focus(f.x + w / 2, f.y + d / 2, zoom ?? Math.min(this.zoom, 9));
  }
  private updateCam() {
    const d = this.dir();
    this.cam.position.copy(this.target).addScaledVector(d, 170);
    this.cam.lookAt(this.target);
    const a = this.w / this.h;
    this.cam.left = -this.zoom * a;
    this.cam.right = this.zoom * a;
    this.cam.top = this.zoom;
    this.cam.bottom = -this.zoom;
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
  }
  project(x: number, y: number, z: number): [number, number] {
    const v = tmpA.set(x, y, z).project(this.cam);
    return [((v.x + 1) / 2) * this.w, ((1 - v.y) / 2) * this.h];
  }
  private ray(px: number, py: number) {
    ray.setFromCamera(tmp2.set((px / this.w) * 2 - 1, 1 - (py / this.h) * 2), this.cam);
    return ray.ray;
  }
  groundAt(px: number, py: number): { x: number; z: number } {
    const r = this.ray(px, py);
    const k = -r.origin.y / r.direction.y;
    return { x: r.origin.x + r.direction.x * k, z: r.origin.z + r.direction.z * k };
  }
  pick(px: number, py: number): { fac: number | null; tile: Cell } {
    const g = this.groundAt(px, py);
    const tile = { x: Math.floor(g.x), y: Math.floor(g.z) };
    const r = this.ray(px, py);
    let best: number | null = null;
    let bd = Infinity;
    for (const v of this.views.values()) {
      const p = r.intersectBox(v.box, tmpB);
      if (!p) continue;
      const d = p.distanceToSquared(r.origin);
      if (d < bd) {
        bd = d;
        best = v.f.id;
      }
    }
    return { fac: best, tile };
  }

  // ─────────────── 모델 준비 ───────────────
  private prefab(key: string, make: (b: B) => void): Prefab {
    const hit = this.prefabs.get(key);
    if (hit) return hit;
    const model = new B();
    make(model);
    const p: Prefab = {
      model,
      body: toObject(model, this.mats),
      parts: model.parts.map((k) => ({ o: toObject(k.geo, this.mats), at: new THREE.Vector3(...k.at), m: k.m, move: k.move })),
    };
    this.prefabs.set(key, p);
    return p;
  }
  private facPrefab(type: FacType, ups: string[]) {
    return this.prefab(`${type}|${[...ups].sort().join()}`, (b) => MODEL[type](b, (u) => ups.includes(u)));
  }

  private viewKey(f: Facility) {
    const d = DEF[f.type];
    const st = f.state === 'building' ? `b${Math.floor((1 - f.left / Math.max(1, d.days)) * 5)}` : f.state === 'reline' ? 'r' : 'n';
    return `${f.type}|${f.x},${f.y},${f.rot}|${f.upgrades.join()}|${st}|${f.upgrading ? 'u' : ''}`;
  }

  private build(f: Facility, key: string): FacView {
    const v = new FacView(f, key);
    const d = DEF[f.type];
    const [w, dp] = footprint(f.type, f.rot);
    const site = f.state === 'building' && d.days > 0;
    v.site = site;
    const pre = site
      ? this.prefab(`site|${d.size.join()}|${d.height}|${key.split('|')[3]}`, (b) => siteModel(b, d.size[0], d.size[1], d.height, 1 - f.left / d.days))
      : this.facPrefab(f.type, f.upgrades);
    v.group.add(pre.body.clone());
    for (const p of pre.parts) {
      const h = new THREE.Group();
      h.applyMatrix4(p.m);
      const o = p.o.clone();
      o.position.copy(p.at);
      h.add(o);
      v.group.add(h);
      v.parts.push({ o, move: p.move });
    }
    if (!site && (f.state === 'reline' || f.upgrading)) {
      const sc = this.prefab(`scaf|${d.size.join()}|${d.height}|${f.state === 'reline'}`, (b) => scaffold(b, d.size[0], d.size[1], d.height, f.state === 'reline'));
      v.group.add(sc.body.clone());
    }
    v.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material === this.mats.glow) v.glow.push(o);
    });
    // 부두는 항상 바다를 향한다
    v.group.rotation.y = f.type === 'port' ? 0 : (-f.rot * Math.PI) / 2;
    v.group.position.set(f.x + w / 2, 0, f.y + dp / 2);
    v.group.updateMatrixWorld(true);
    v.center.copy(v.group.position);
    v.box.set(new THREE.Vector3(f.x + 0.05, 0, f.y + 0.05), new THREE.Vector3(f.x + w - 0.05, site ? 0.6 : Math.max(0.3, d.height * 0.72), f.y + dp - 0.05));
    const at = (p: [number, number, number]) => new THREE.Vector3(...p).applyMatrix4(v.group.matrixWorld);
    v.emit = pre.model.emit.map((e) => ({ e, p: at(e.at), acc: Math.random() }));
    v.piles = pre.model.piles.map((p) => ({ p, mesh: null, fill: -1 }));
    v.lamps = pre.model.lamps.map((l) => {
      const p = at(l.at);
      return { at: [p.x, p.y, p.z], color: l.color, size: l.size };
    });
    this.world.add(v.group);
    return v;
  }

  // ─────────────── 상태 동기화 ───────────────
  private sync(force = false) {
    const sim = this.sim;
    if (!sim) return;
    const s = sim.s;
    if (this.roadVer !== sim.w.version || force) {
      this.roadVer = sim.w.version;
      this.rebuildRoads(sim);
      this.placeTrees(sim);
      this.rebuildConveyors(sim);
      this.routeAt = 0;
      this.lampDirty = true;
    }
    const seen = new Set<number>();
    for (const f of s.facs) {
      seen.add(f.id);
      const key = this.viewKey(f);
      let v = this.views.get(f.id);
      if (!v || v.key !== key || v.f !== f) {
        const was = v;
        if (v) this.drop(v);
        v = this.build(f, key);
        // 준공 순간 살짝 튀어 오른다
        if (was && was.site && !v.site) {
          v.pop = 0;
          this.burst(v);
        } else if (!was && !force) v.pop = 0.35;
        this.views.set(f.id, v);
        this.lampDirty = true;
      }
      this.updateIcon(v);
      this.updatePiles(sim, v);
      const run = f.state === 'run' && f.enabled;
      const hot = run && (f.util > 0.02 || DEF[f.type].cap === 0);
      if (hot !== v.hot) {
        v.hot = hot;
        for (const m of v.glow) m.material = hot ? this.mats.glow : this.mats.cold;
        this.lampDirty = true;
      }
      v.load = run ? Math.min(1, f.util) : 0;
      if (run && (DEF[f.type].cap === 0 || STORAGE.has(f.type))) v.load = 0.6;
    }
    for (const [id, v] of this.views)
      if (!seen.has(id)) {
        this.burst(v);
        this.drop(v);
        this.views.delete(id);
        if (this.selected === id) this.selected = null;
        if (this.hovered === id) this.hovered = null;
        this.lampDirty = true;
      }
    const m = dateOf(s).m;
    if (m !== this.treeSeason) {
      this.treeSeason = m;
      this.tintTrees(m);
    }
    if (this.lampDirty) {
      this.lampDirty = false;
      const l = [...this.terrain.lamps, ...this.roadLamps];
      for (const v of this.views.values()) if (v.hot || DEF[v.f.type].cat !== 'iron') l.push(...v.lamps);
      this.glows.set(l);
    }
  }
  /** 모델과 그 위에 띄운 상태 표시를 함께 치운다 */
  private drop(v: FacView) {
    this.world.remove(v.group);
    if (v.icon) this.world.remove(v.icon);
    v.icon = null;
    for (const p of v.piles) p.mesh?.geometry.dispose();
  }
  private burst(v: FacView) {
    const [w, d] = footprint(v.f.type, v.f.rot);
    const n = Math.min(60, 12 + w * d * 2);
    for (let i = 0; i < n; i++) this.parts.spawn('dust', v.f.x + Math.random() * w, 0.1, v.f.y + Math.random() * d, { size: 0.7 });
  }

  private updatePiles(sim: Sim, v: FacView) {
    for (const p of v.piles) {
      const fill = pileFill(sim, p.p.mat, v.f);
      if (Math.abs(fill - p.fill) < 0.035 && !(fill === 0 && p.fill > 0)) continue;
      p.fill = fill;
      const b = new B();
      drawPile(b, p.p, fill);
      if (p.mesh) {
        p.mesh.geometry.dispose();
        v.group.remove(p.mesh);
        p.mesh = null;
      }
      const g = b.solid.build();
      if (!g) continue;
      p.mesh = new THREE.Mesh(g, this.mats.solid);
      p.mesh.castShadow = p.mesh.receiveShadow = true;
      p.mesh.position.set(...p.p.at);
      v.group.add(p.mesh);
    }
  }

  private updateIcon(v: FacView) {
    const f = v.f;
    let k: IconKind | '' = '';
    if (DEF[f.type].cat !== 'scenery') {
      if (f.state === 'building') k = `b${Math.floor((1 - f.left / Math.max(1, DEF[f.type].days)) * 20) * 5}`;
      else if (f.state === 'broken') k = 'broken';
      else if (f.state === 'maint') k = 'maint';
      else if (f.state === 'reline') k = 'reline';
      else if (!f.connected) k = 'road';
      else if (!f.enabled) k = 'off';
      else if (f.limit === 'power') k = 'power';
      else if (f.limit === 'o2' || f.limit === 'h2') k = 'gas';
      // 하류가 상류보다 큰 것은 정상이므로, 크게 굶거나 막힐 때만 알린다
      else if (f.limit.startsWith('in:') && f.util < 0.3) k = 'in';
      else if ((f.limit.startsWith('out:') || f.limit === 'full') && f.util < 0.25) k = 'out';
      else if (f.upgrading) k = 'up';
    }
    if (k === v.iconKind) return;
    v.iconKind = k;
    if (v.icon) {
      this.world.remove(v.icon);
      v.icon = null;
    }
    if (!k) return;
    v.icon = new THREE.Sprite(this.iconMat(k));
    v.icon.renderOrder = 10;
    v.icon.position.set(v.center.x, DEF[f.type].height * (f.state === 'building' ? 0.4 : 0.85) + 0.5, v.center.z);
    this.world.add(v.icon);
  }
  private iconMat(k: IconKind) {
    let m = this.icons.get(k);
    if (!m) {
      const t = new THREE.CanvasTexture(drawIcon(k));
      t.colorSpace = THREE.SRGBColorSpace;
      m = new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true });
      this.icons.set(k, m);
    }
    return m;
  }

  private rebuildRoads(sim: Sim) {
    if (this.roads) {
      this.world.remove(this.roads);
      this.roads.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    }
    const b = roadModel(sim.w, railMask(hotMetalPaths(sim)));
    this.roads = toObject(b, this.mats, false);
    this.roadLamps = b.lamps;
    this.world.add(this.roads);
  }

  // 원료 컨베이어: 야드·소결·코크스·고로를 잇는 고가 갤러리
  private rebuildConveyors(sim: Sim) {
    if (this.conveyors) {
      this.world.remove(this.conveyors);
      this.conveyors.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    }
    const b = new B();
    for (const [a, c] of conveyorPairs(sim)) {
      const pts = conveyorRoute(sim, a, c);
      for (let i = 1; i < pts.length; i++) {
        const [p, q] = [pts[i - 1], pts[i]];
        b.beam(p, q, 0.2, 0.16, '#8d979e', '#c3c9cb');
        const L = Math.hypot(q[0] - p[0], q[2] - p[2]);
        const n = Math.floor(L / 1.5);
        for (let k = 1; k <= n; k++) {
          const u = k / (n + 1);
          const x = p[0] + (q[0] - p[0]) * u;
          const z = p[2] + (q[2] - p[2]) * u;
          b.box(x, 0, z, 0.06, p[1] + (q[1] - p[1]) * u - 0.08, 0.06, '#707b83');
        }
      }
      if (pts.length > 2) b.box(pts[1][0], 0, pts[1][2], 0.36, pts[1][1] + 0.2, 0.36, '#8fa3ae', '#5f7886');
    }
    this.conveyors = toObject(b, this.mats);
    this.world.add(this.conveyors);
  }

  // ─────────────── 나무 ───────────────
  private treePos: { x: number; y: number; z: number; s: number; r: number; k: number; j: number }[][] = [[], [], []];
  private makeTrees() {
    for (const k of [1, 2, 3] as const) {
      const b = new B();
      treeGeo(b, k, '#ffffff');
      const g = (toObject(b, this.mats).children[0] as THREE.Mesh).geometry;
      const im = new THREE.InstancedMesh(g, this.mats.solid, 2600);
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.count = 0;
      im.setColorAt(0, new THREE.Color('#fff'));
      this.trees.push(im);
      this.world.add(im);
    }
  }
  private placeTrees(sim: Sim) {
    const out: (typeof this.treePos)[number][] = [[], [], []];
    for (const i of sim.s.trees) {
      const x = i % W;
      const y = (i / W) | 0;
      const r = seeded(i * 97 + 13);
      const n = r() < 0.45 ? 2 : 1;
      for (let j = 0; j < n; j++) {
        const k = r() < 0.55 ? 0 : r() < 0.8 ? 1 : 2;
        out[k].push({ x: x + 0.2 + r() * 0.6, y: 0, z: y + 0.2 + r() * 0.6, s: 0.8 + r() * 0.55, r: r() * 6.28, k, j: r() });
      }
    }
    const r = seeded(3);
    for (const t of this.terrain.farTrees) out[t.k - 1].push({ x: t.x, y: t.y, z: t.z, s: t.s, r: r() * 6, k: t.k - 1, j: r() });
    this.treePos = out;
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    out.forEach((l, k) => {
      const im = this.trees[k];
      im.count = Math.min(2600, l.length);
      l.slice(0, 2600).forEach((t, i) => {
        M.compose(tmpA.set(t.x, t.y, t.z), Q.setFromAxisAngle(UP, t.r), tmpB.set(t.s, t.s, t.s));
        im.setMatrixAt(i, M);
      });
      im.instanceMatrix.needsUpdate = true;
    });
    this.treeSeason = -1;
  }
  /** 계절에 따라 활엽수 색을 바꾼다 */
  private tintTrees(m: number) {
    const zel = m <= 2 || m === 12 ? ['#9a8a6a', '#8d7f63'] : m <= 4 ? ['#9dbd5c', '#8bb052'] : m <= 9 ? ['#6d9a4a', '#5f8c44'] : ['#d08a3a', '#c4603a'];
    const che = m === 4 ? ['#f3bccb', '#f7d3dc'] : m <= 3 || m === 12 ? ['#a08c78', '#94826f'] : m <= 9 ? ['#7aa356', '#6c964c'] : ['#c9683c', '#b9503a'];
    const pal = [['#4c7747', '#3f6b40'], zel, che];
    const c = new THREE.Color();
    const d = new THREE.Color();
    this.treePos.forEach((l, k) => {
      const im = this.trees[k];
      l.slice(0, 2600).forEach((t, i) => im.setColorAt(i, c.set(pal[k][0]).lerp(d.set(pal[k][1]), t.j)));
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    });
  }

  // ─────────────── 배치 표시 ───────────────
  showGrid(on: boolean) {
    this.grid.visible = on;
  }
  setGhost(type: FacType, x: number, y: number, rot: number, ok: boolean, bad: Cell[], road: Cell[]) {
    const key = `${type}`;
    if (this.ghost?.key !== key) {
      this.clearGhost();
      const o = this.facPrefab(type, []).body.clone();
      const pre = this.facPrefab(type, []);
      for (const p of pre.parts) {
        const h = new THREE.Group();
        h.applyMatrix4(p.m);
        const c = p.o.clone();
        c.position.copy(p.at);
        h.add(c);
        o.add(h);
      }
      o.traverse((k) => {
        if (k instanceof THREE.Mesh) {
          k.material = this.ghostMat;
          k.castShadow = false;
        }
      });
      this.ghost = { key, o };
      this.world.add(o);
    }
    const [w, d] = footprint(type, rot);
    this.ghost!.o.position.set(x + w / 2, 0.04, y + d / 2);
    this.ghost!.o.rotation.y = type === 'port' ? 0 : (-rot * Math.PI) / 2;
    this.ghostMat.color.set(ok ? '#d8ffe0' : '#ff8d7d');
    const set = new Set(bad.map((c) => idx(c.x, c.y)));
    this.paint([
      ...cells(type, x, y, rot).map((c) => ({ ...c, c: ok ? '#58d07a' : set.has(idx(c.x, c.y)) ? '#ff3b2a' : '#ffb03a' })),
      ...road.map((c) => ({ ...c, c: '#4aa8ff' })),
    ]);
  }
  /** 타일 칠하기(도로 계획, 철거 범위) */
  paint(list: { x: number; y: number; c: string }[]) {
    const M = new THREE.Matrix4();
    const c = new THREE.Color();
    const n = Math.min(420, list.length);
    for (let i = 0; i < n; i++) {
      this.tiles.setMatrixAt(i, M.makeTranslation(list[i].x + 0.5, 0.06, list[i].y + 0.5));
      this.tiles.setColorAt(i, c.set(list[i].c));
    }
    this.tiles.count = n;
    this.tiles.instanceMatrix.needsUpdate = true;
    if (this.tiles.instanceColor) this.tiles.instanceColor.needsUpdate = true;
  }
  clearGhost() {
    if (this.ghost) this.world.remove(this.ghost.o);
    this.ghost = null;
    this.tiles.count = 0;
  }
  private frameOn(o: THREE.Group, id: number | null) {
    const f = id === null ? undefined : this.sim?.fac(id);
    o.visible = !!f;
    if (!f) return;
    const [w, d] = footprint(f.type, f.rot);
    o.position.set(f.x + w / 2, 0.07, f.y + d / 2);
    o.children.forEach((c, i) => {
      const sx = i % 2 ? 1 : -1;
      const sz = i < 2 ? -1 : 1;
      c.position.set((sx * w) / 2, 0, (sz * d) / 2);
      c.scale.set(-sx, 1, -sz);
    });
  }

  // ─────────────── 물류 보기 ───────────────
  get flowOn() {
    return this.flows.mesh.visible;
  }
  set flowOn(v: boolean) {
    this.flows.mesh.visible = v;
    this.routeAt = 0;
  }

  // ─────────────── 프레임 ───────────────
  frame(dt: number, dtDay: number, speed: number) {
    const sim = this.sim;
    this.real += dt;
    const vis = speed <= 0 ? 0 : speed <= 1 ? 1 : speed <= 3 ? 1.7 : 2.6;
    const da = dt * vis;
    this.t += da;
    // 카메라 이동
    if (this.goal) {
      const k = 1 - Math.exp(-dt * 6);
      this.target.x += (this.goal.x - this.target.x) * k;
      this.target.z += (this.goal.z - this.target.z) * k;
      this.zoom += (this.goal.zoom - this.zoom) * k;
      if (Math.abs(this.goal.x - this.target.x) + Math.abs(this.goal.z - this.target.z) + Math.abs(this.goal.zoom - this.zoom) < 0.02) this.goal = null;
    }
    this.az += (this.azGoal - this.az) * (1 - Math.exp(-dt * 9));
    if (Math.abs(this.azGoal - this.az) < 0.001) this.az = this.azGoal;
    this.updateCam();
    this.light(dt);

    if (sim) {
      this.syncAt -= dt;
      if (this.syncAt <= 0 || this.roadVer !== sim.w.version) {
        this.syncAt = 0.2;
        this.sync();
      }
      this.routeAt -= dt;
      if (this.routeAt <= 0) {
        this.routeAt = 2;
        this.fleet.setRoutes(routes(sim));
        const staff = sim.s.facs.reduce((a, f) => a + (f.state === 'building' ? 40 : DEF[f.type].staff), 0);
        this.crowd.setCount(sim, Math.round(staff / 14));
        if (this.flowOn) this.flows.set(flowLines(sim));
      }
      this.fleet.update(da);
      this.crowd.update(sim, da, this.t);
      this.harbor.update(sim, Math.min(0.5, dtDay), this.t);
      const lim = this.zoom * Math.max(1, this.w / this.h) * 1.25 + 3;
      for (const v of this.views.values()) {
        if (v.pop < 1) {
          v.pop = Math.min(1, v.pop + dt * 2.4);
          const k = v.pop;
          v.group.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.12 * (1 - k) - (1 - k) * (1 - k) * 0.35);
        }
        for (const p of v.parts) p.move(p.o, this.t + v.f.id * 1.7, v.load);
        if (v.icon) {
          const k = 30 / this.ppu;
          v.icon.scale.set(k, k, 1);
          v.icon.position.y = DEF[v.f.type].height * (v.f.state === 'building' ? 0.4 : 0.85) + 0.5 + Math.sin(this.real * 3) * 0.06;
        }
        if (da > 0 && this.opts.particles > 0 && Math.hypot(v.center.x - this.target.x, v.center.z - this.target.z) < lim * 1.3) this.emit(sim, v, da);
      }
    }
    this.terrain.update(this.real);
    this.flows.update(this.real);
    this.parts.update(da, this.ppu * this.opts.pixelRatio, this.night);
    this.glows.update(this.ppu * this.opts.pixelRatio, this.night);
    this.frameOn(this.sel, this.selected);
    this.frameOn(this.hov, this.hovered === this.selected ? null : this.hovered);
    const pulse = 1 + Math.sin(this.real * 5) * 0.012;
    this.sel.scale.set(pulse, 1, pulse);
    this.renderer.render(this.scene, this.cam);
  }

  private emit(sim: Sim, v: FacView, dt: number) {
    const f = v.f;
    const en = sim.s.en;
    const q = this.opts.particles * Math.min(1, 12 / this.zoom + 0.25);
    if (f.state === 'broken') {
      if (Math.random() < dt * 7 * q) this.parts.spawn('smoke', v.center.x, DEF[f.type].height * 0.5, v.center.z, { size: 0.6, spread: 0.7 });
      if (Math.random() < dt * 5 * q) this.parts.spawn('spark', v.center.x, DEF[f.type].height * 0.4, v.center.z, { spread: 0.8 });
      return;
    }
    if (f.state === 'building') {
      if (Math.random() < dt * 1.6 * q) this.parts.spawn('dust', v.center.x, 0.1, v.center.z, { size: 0.4, spread: Math.min(...DEF[f.type].size) });
      if (Math.random() < dt * 2.2 * q) this.parts.spawn('spark', v.center.x + (Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 0.6, v.center.z + (Math.random() - 0.5) * 1.2, { size: 0.07 });
      return;
    }
    for (const e of v.emit) {
      let r = e.e.rate * (v.load > 0.02 ? 0.35 + 0.65 * v.load : DEF[f.type].cap === 0 && f.state === 'run' ? 0.6 : 0);
      if (e.e.flare) {
        const tot = en.bfg + en.cog + en.ldg;
        r = tot > 0 && v.load > 0.02 ? e.e.rate * Math.min(1, (en.flare / tot) * 3) : 0;
        if (r < 0.8) r = 0;
      }
      if (e.e.cut && f.upgrades.includes(e.e.cut)) r *= 0.12;
      e.acc += r * dt * q;
      while (e.acc >= 1) {
        e.acc -= 1;
        this.parts.spawn(e.e.kind, e.p.x, e.p.y, e.p.z, { size: e.e.size, spread: e.e.spread, rise: e.e.rise });
      }
    }
  }

  // ─────────────── 조명 ───────────────
  private light(dt: number) {
    const o = this.opts.tod;
    const cyc = (this.real / 300) % 1;
    const goal = o === 'day' ? 0 : o === 'dusk' ? 0.5 : o === 'night' ? 1 : cyc < 0.5 ? 0 : cyc < 0.62 ? (cyc - 0.5) / 0.12 : cyc < 0.88 ? 1 : 1 - (cyc - 0.88) / 0.12;
    this.night += (goal - this.night) * (1 - Math.exp(-dt * 2.5));
    if (Math.abs(goal - this.night) < 0.002) this.night = goal;
    const n = this.night;
    const pick = (a: string, b: string, c: string) => (n < 0.5 ? c1.set(a).lerp(c2.set(b), n * 2) : c1.set(b).lerp(c2.set(c), n * 2 - 1));
    const num = (a: number, b: number, c: number) => (n < 0.5 ? a + (b - a) * n * 2 : b + (c - b) * (n * 2 - 1));
    this.hemi.color.copy(pick('#dfefff', '#ffd9c2', '#5d78b8'));
    this.hemi.groundColor.copy(pick('#8b8468', '#7a6660', '#2c3348'));
    this.hemi.intensity = num(1.75, 1.35, 0.95);
    this.sun.color.copy(pick('#fff1d6', '#ffa566', '#8fb0ff'));
    this.sun.intensity = num(2.6, 2.3, 0.75);
    (this.scene.background as THREE.Color).copy(pick('#5fa3b8', '#8f7f8c', '#101a30'));
    setGlow(this.mats, Math.max(0, n * 1.6 - 0.35));
    // 태양은 카메라와 함께 돌아 항상 화면 왼쪽 위에서 비춘다
    const a = Math.PI / 4 + this.az + (n > 0.1 && n < 0.9 ? 1.15 : 0.95);
    const el = num(0.95, 0.55, 0.9);
    const d = tmpA.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const view = Math.min(46, this.zoom * Math.hypot(1.15, this.w / this.h) + 3);
    const cam = this.sun.shadow.camera;
    cam.left = -view;
    cam.right = view;
    cam.top = view;
    cam.bottom = -view;
    cam.near = 1;
    cam.far = 220;
    cam.updateProjectionMatrix();
    // 그림자가 떨리지 않도록 텍셀 단위로 맞춘다
    const step = (view * 2) / this.sun.shadow.mapSize.x;
    const tx = Math.round(this.target.x / step) * step;
    const tz = Math.round(this.target.z / step) * step;
    this.sun.target.position.set(tx, 0, tz);
    this.sun.position.set(tx + d.x * 110, d.y * 110, tz + d.z * 110);
  }

  // ─────────────── 썸네일·저장용 그림 ───────────────
  private thumbs = new Map<string, string>();
  private tr: THREE.WebGLRenderer | null = null;
  thumb(type: FacType, ups: string[] = []): string {
    const key = `${type}|${ups.join()}`;
    const hit = this.thumbs.get(key);
    if (hit) return hit;
    const d = DEF[type];
    if (!this.tr) {
      this.tr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      this.tr.setSize(208, 156);
    }
    const mats = makeMats();
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight('#e6f2ff', '#94896a', 1.9));
    const sun = new THREE.DirectionalLight('#fff1d6', 2.7);
    sun.position.set(-4, 12, 8);
    sc.add(sun);
    const b = new B();
    MODEL[type](b, (u) => ups.includes(u));
    const g = toObject(b, mats, false);
    for (const p of b.parts) {
      const h = new THREE.Group();
      h.applyMatrix4(p.m);
      const o = toObject(p.geo, mats, false);
      o.position.set(...p.at);
      p.move(o, 3.3, 0.8);
      h.add(o);
      g.add(h);
    }
    for (const p of b.piles) {
      const k = new B();
      drawPile(k, p, 0.7);
      const o = toObject(k, mats, false);
      o.position.set(...p.at);
      g.add(o);
    }
    sc.add(g);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    const c = new THREE.Vector3(0, d.height * 0.42, 0);
    cam.position.set(1, 0.86, 1).normalize().multiplyScalar(40).add(c);
    cam.lookAt(c);
    const half = Math.max((d.size[0] + d.size[1]) * 0.375, (d.height * 0.86 + (d.size[0] + d.size[1]) * 0.37) * 0.66) + 0.12;
    Object.assign(cam, { left: -half, right: half, top: half * 0.75, bottom: -half * 0.75 });
    cam.updateProjectionMatrix();
    this.tr.render(sc, cam);
    const url = this.tr.domElement.toDataURL('image/png');
    sc.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    this.thumbs.set(key, url);
    return url;
  }
  /** 썸네일을 다 만들면 보조 컨텍스트를 놓아 준다 */
  releaseThumbs() {
    this.tr?.dispose();
    this.tr?.forceContextLoss();
    this.tr = null;
  }
  capture(): string {
    this.renderer.render(this.scene, this.cam);
    return this.renderer.domElement.toDataURL('image/png');
  }
  get stats() {
    return { calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, particles: this.parts.count };
  }
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmp2 = new THREE.Vector2();
const UP = new THREE.Vector3(0, 1, 0);
const ray = new THREE.Raycaster();
const c1 = new THREE.Color();
const c2 = new THREE.Color();

/** 선택 표시: 네 모서리 꺾쇠 */
function brackets(hex: string) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: hex, depthTest: false, transparent: true, side: THREE.DoubleSide });
  const sh = new THREE.Shape();
  sh.moveTo(-0.08, -0.08);
  sh.lineTo(0.75, -0.08);
  sh.lineTo(0.75, 0.05);
  sh.lineTo(0.05, 0.05);
  sh.lineTo(0.05, 0.75);
  sh.lineTo(-0.08, 0.75);
  const geo = new THREE.ShapeGeometry(sh);
  geo.rotateX(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const k = new THREE.Mesh(geo, m);
    k.renderOrder = 7;
    g.add(k);
  }
  return g;
}

/** 재고 더미가 얼마나 차 있는가(0..1) */
function pileFill(sim: Sim, mat: string, f: Facility): number {
  if (f.state === 'building') return 0;
  const s = sim.s.stock;
  if (mat === 'product') return sim.used('product') / Math.max(1, sim.capOf('product'));
  if (mat === 'slab') return sim.used('slab') / Math.max(1, sim.capOf('slab'));
  if (mat === 'billet') return (s.billet ?? 0) / Math.max(1, sim.capOf('billet'));
  if (mat === 'scrap') return (s.scrap ?? 0) / Math.max(1, sim.capOf('scrap'));
  const sum = (p: string) => Object.keys(s).reduce((a, k) => a + (k.startsWith(p) ? s[k] : 0), 0);
  if (mat === 'hrc' || mat === 'plate' || mat === 'crc' || mat === 'gi') return Math.min(1, sum(`${mat}_`) / 16000);
  // 야드 원료: 품목별 구획 크기를 고려한다
  const share = mat === 'ore' || mat === 'coal' ? 0.42 : mat === 'pellet' ? 0.2 : 0.12;
  return Math.min(1, (s[mat] ?? 0) / Math.max(1, sim.capOf('bulk') * share));
}

/** 건설 현장 */
function siteModel(b: B, w: number, d: number, h: number, prog: number) {
  b.box(0, 0, 0, w - 0.06, 0.04, d - 0.06, '#8d7756', '#b0966c');
  // 가설 울타리
  const n = Math.max(2, Math.round(w / 0.5));
  const m = Math.max(2, Math.round(d / 0.5));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) b.box(-w / 2 + (w * (i + 0.5)) / n, 0.04, s * (d / 2 - 0.06), (w / n) * 0.96, 0.2, 0.03, i % 2 ? '#f0b43a' : '#ece8de');
  for (let i = 0; i < m; i++) for (const s of [-1, 1]) b.box(s * (w / 2 - 0.06), 0.04, -d / 2 + (d * (i + 0.5)) / m, 0.03, 0.2, (d / m) * 0.96, i % 2 ? '#f0b43a' : '#ece8de');
  const F = Math.max(1, Math.round((h * 0.75) / 0.5));
  const k = Math.max(0, Math.min(F, Math.ceil(prog * F)));
  if (w > 1.5) {
    const fw = w * 0.62;
    const fd = d * 0.74;
    b.box(0, 0.04, 0, fw + 0.1, 0.08, fd + 0.1, '#b9b4a6');
    if (k > 0) {
      const nx = Math.max(1, Math.round(fd / 1.4));
      for (let i = 0; i < nx; i++) b.frame(0, 0.1, -fd / 2 + (fd * (i + 0.5)) / nx, fw, k * 0.5, (fd / nx) * 0.98, k, '#c2632b', 0.06, true);
      for (let i = 1; i <= k; i++) b.box(0, i * 0.5 + 0.06, 0, fw * 0.9, 0.03, fd * 0.9, '#a9a498');
    }
    // 타워크레인
    const cx = -w / 2 + 0.34;
    const cz = -d / 2 + 0.34;
    const ch = h * 0.75 + 1.1;
    b.beam([cx, 0.04, cz], [cx, ch, cz], 0.09, 0.09, '#f0b43a');
    b.part(
      [cx, ch, cz],
      (c) => {
        const L = Math.min(3.2, Math.max(w, d) * 0.7);
        c.beam([-0.6, 0.06, 0], [L, 0.06, 0], 0.07, 0.07, '#f0b43a');
        c.box(-0.5, -0.08, 0, 0.24, 0.16, 0.16, '#8f8b80');
        c.box(0, 0.05, 0, 0.13, 0.26, 0.13, '#ece8de');
        c.beam([0, 0.42, 0], [L * 0.8, 0.1, 0], 0.015, 0.015, '#343b41');
        c.beam([L * 0.7, 0, 0], [L * 0.7, -0.9, 0], 0.014, 0.014, '#343b41');
        c.box(L * 0.7, -1.0, 0, 0.3, 0.08, 0.1, '#c2632b');
      },
      (o, t) => {
        o.rotation.y = -0.8 + Math.sin(t * 0.35) * 0.9;
      },
    );
    for (let i = 0; i < 3; i++) b.box(w / 2 - 0.42, 0.04 + i * 0.05, d / 2 - 0.6, 0.4, 0.045, 0.7, '#8d6a4b');
  }
}
/** 보수·증설 비계 */
function scaffold(b: B, w: number, d: number, h: number, full: boolean) {
  if (full) b.frame(0.0, 0.05, 0, w * 0.62, h * 0.72, d * 0.62, Math.max(2, Math.round(h * 0.72 / 0.6)), '#d9b04a', 0.035);
  else b.frame(w / 2 - 0.35, 0.05, d / 2 - 0.5, 0.45, Math.max(0.5, h * 0.3), 0.7, 2, '#d9b04a', 0.03);
  for (let i = 0; i < 4; i++) b.cyl(-w / 2 + 0.2 + i * 0.22, 0.04, d / 2 - 0.12, 0.045, 0.01, 0.13, '#ff7a2c', 6);
}

function conveyorPairs(sim: Sim): [Facility, Facility][] {
  const out: [Facility, Facility][] = [];
  const near = (f: Facility, ts: FacType[]) => {
    let b: Facility | null = null;
    let bd = 1e9;
    for (const c of sim.list(...ts)) {
      if (c.state === 'building') continue;
      const d = Math.hypot(c.x - f.x, c.y - f.y);
      if (d < bd) {
        bd = d;
        b = c;
      }
    }
    return b;
  };
  const add = (f: Facility, ts: FacType[]) => {
    const s = near(f, ts);
    if (s) out.push([s, f]);
  };
  const done = (f: Facility) => f.state !== 'building';
  for (const f of sim.s.facs.filter(done)) {
    if (f.type === 'yard') add(f, ['port']);
    if (f.type === 'sinter' || f.type === 'coke' || f.type === 'dri') add(f, ['yard']);
    if (f.type === 'bf1' || f.type === 'bf2') {
      add(f, ['sinter']);
      add(f, ['coke']);
      add(f, ['yard']);
    }
  }
  return out;
}
/** 두 설비를 잇는 ㄱ자 고가 경로. 다른 설비 위를 덜 지나는 쪽을 고른다 */
function conveyorRoute(sim: Sim, a: Facility, b: Facility): [number, number, number][] {
  const r = (f: Facility) => {
    const [w, d] = footprint(f.type, f.rot);
    return { x0: f.x, x1: f.x + w, z0: f.y, z1: f.y + d, cx: f.x + w / 2, cz: f.y + d / 2 };
  };
  const A = r(a);
  const C = r(b);
  const clampK = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  // 서로 겹치는 구간이 있으면 직선
  const ox0 = Math.max(A.x0, C.x0) + 0.5;
  const ox1 = Math.min(A.x1, C.x1) - 0.5;
  const oz0 = Math.max(A.z0, C.z0) + 0.5;
  const oz1 = Math.min(A.z1, C.z1) - 0.5;
  const jit = ((a.id * 7 + b.id * 3) % 5) * 0.35 - 0.7;
  const y = 1.05 + ((a.id + b.id) % 3) * 0.12;
  if (ox1 >= ox0) {
    const x = clampK((ox0 + ox1) / 2 + jit, ox0, ox1);
    const down = C.cz > A.cz;
    return [
      [x, y, down ? A.z1 - 0.6 : A.z0 + 0.6],
      [x, y, down ? C.z0 + 0.6 : C.z1 - 0.6],
    ];
  }
  if (oz1 >= oz0) {
    const z = clampK((oz0 + oz1) / 2 + jit, oz0, oz1);
    const right = C.cx > A.cx;
    return [
      [right ? A.x1 - 0.6 : A.x0 + 0.6, y, z],
      [right ? C.x0 + 0.6 : C.x1 - 0.6, y, z],
    ];
  }
  const az = clampK(A.cz + jit, A.z0 + 0.5, A.z1 - 0.5);
  const ax = clampK(A.cx + jit, A.x0 + 0.5, A.x1 - 0.5);
  const cx = clampK(C.cx + jit, C.x0 + 0.5, C.x1 - 0.5);
  const cz = clampK(C.cz + jit, C.z0 + 0.5, C.z1 - 0.5);
  const o1: [number, number, number][] = [
    [C.cx > A.cx ? A.x1 - 0.6 : A.x0 + 0.6, y, az],
    [cx, y, az],
    [cx, y, C.cz > A.cz ? C.z0 + 0.6 : C.z1 - 0.6],
  ];
  const o2: [number, number, number][] = [
    [ax, y, C.cz > A.cz ? A.z1 - 0.6 : A.z0 + 0.6],
    [ax, y, cz],
    [C.cx > A.cx ? C.x0 + 0.6 : C.x1 - 0.6, y, cz],
  ];
  const hits = (p: [number, number, number][]) => {
    let n = 0;
    for (let i = 1; i < p.length; i++) {
      const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]);
      for (let s = 0; s <= L; s += 0.5) {
        const x = Math.floor(p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * s) / Math.max(L, 0.01));
        const z = Math.floor(p[i - 1][2] + ((p[i][2] - p[i - 1][2]) * s) / Math.max(L, 0.01));
        if (x < 0 || z < 0 || x >= W || z >= H) continue;
        const o = sim.w.occ[idx(x, z)];
        if (o && o !== a.id && o !== b.id) n++;
      }
    }
    return n;
  };
  return hits(o1) <= hits(o2) ? o1 : o2;
}

/** 물류 보기: 공정 사이를 흐르는 물질 */
function flowLines(sim: Sim): FlowLine[] {
  const out: FlowLine[] = [];
  const y = 0.12;
  const road = (a: Facility | null, b: Facility | null, color: string, t: number) => {
    if (!a || !b || t < 1) return;
    const p = sim.w.path(a, b);
    if (p.length < 1) return;
    const c = (f: Facility): [number, number, number] => {
      const [w, d] = footprint(f.type, f.rot);
      return [f.x + w / 2, y, f.y + d / 2];
    };
    out.push({ pts: [c(a), ...p.map((k): [number, number, number] => [k.x + 0.5, y, k.y + 0.5]), c(b)], color, t });
  };
  const src = (m: string, f: Facility) => sim.nearestSource(m, f)?.f ?? null;
  for (const [a, b] of conveyorPairs(sim)) {
    const r = sim.rec.get(b.id);
    const coal = a.type === 'coke' || b.type === 'coke';
    const t = b.type === 'yard' ? a.rate : r ? Object.keys(r.in).reduce((q, m) => q + (sim.nearestSource(m, b)?.f.type === a.type ? r.in[m] : 0), 0) * b.rate : 0;
    if (t > 1) out.push({ pts: conveyorRoute(sim, a, b).map(([x, h, z]) => [x, h + 0.2, z] as [number, number, number]), color: coal ? FLOW_COLOR.coal : FLOW_COLOR.raw, t });
  }
  for (const f of sim.s.facs) {
    const r = sim.rec.get(f.id);
    if (!r || f.rate < 1) continue;
    for (const m in r.in) {
      const t = r.in[m] * f.rate;
      if (m === 'hotmetal') road(src(m, f), f, FLOW_COLOR.iron, t);
      else if (m === 'scrap') road(src(m, f), f, FLOW_COLOR.scrap, t);
      else if (m === 'dri') road(src(m, f), f, FLOW_COLOR.iron, t);
      else if (m === 'billet' || m.startsWith('slab_')) road(src(m, f), f, FLOW_COLOR.semi, t);
      else if (m.startsWith('steel_')) road(src(m, f), f, FLOW_COLOR.steel, t);
      else if (m.startsWith('hrc_') || m.startsWith('crc_')) road(src(m, f), f, FLOW_COLOR.product, t);
    }
    if (['barmill', 'hsm', 'plate', 'crm', 'cgl'].includes(f.type)) {
      const w = sim.live('warehouse').sort((a, b) => sim.w.dist(a, f) - sim.w.dist(b, f))[0];
      road(f, w ?? null, FLOW_COLOR.product, f.rate);
    }
  }
  // 같은 구간의 중복 표시는 합친다
  const m = new Map<string, FlowLine>();
  for (const l of out) {
    const k = `${l.color}:${l.pts[0].join()}>${l.pts[l.pts.length - 1].join()}`;
    const o = m.get(k);
    if (o) o.t += l.t;
    else m.set(k, l);
  }
  return [...m.values()];
}

/** 상태 아이콘 그림 */
function drawIcon(k: IconKind): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d')!;
  const bg: Record<string, string> = { road: '#c2432b', power: '#c2432b', gas: '#c2632b', in: '#d98a1f', out: '#d98a1f', broken: '#c2432b', maint: '#3f7fa8', reline: '#3f7fa8', off: '#6b7379', up: '#3f7fa8' };
  const pct = k.startsWith('b') && /^b\d+$/.test(k) ? Number(k.slice(1)) : -1;
  g.lineJoin = g.lineCap = 'round';
  g.fillStyle = '#1f2428';
  g.beginPath();
  g.arc(48, 48, 44, 0, 7);
  g.fill();
  g.fillStyle = pct >= 0 ? '#ece8de' : bg[k];
  g.beginPath();
  g.arc(48, 48, 39, 0, 7);
  g.fill();
  g.strokeStyle = g.fillStyle = '#ffffff';
  g.lineWidth = 8;
  const line = (...p: number[]) => {
    g.beginPath();
    g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.stroke();
  };
  if (pct >= 0) {
    g.fillStyle = '#e9ab2e';
    g.beginPath();
    g.moveTo(48, 48);
    g.arc(48, 48, 39, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * pct) / 100);
    g.fill();
    g.strokeStyle = '#3b3327';
    line(34, 66, 60, 34);
    g.lineWidth = 15;
    g.lineCap = 'butt';
    line(50, 25, 70, 43);
  } else if (k === 'power') {
    g.beginPath();
    g.moveTo(54, 18);
    g.lineTo(30, 52);
    g.lineTo(46, 52);
    g.lineTo(40, 78);
    g.lineTo(66, 42);
    g.lineTo(50, 42);
    g.closePath();
    g.fill();
  } else if (k === 'road') {
    line(34, 72, 42, 24);
    line(62, 72, 54, 24);
    g.lineWidth = 5;
    line(48, 66, 48, 56);
    line(48, 46, 48, 38);
    g.strokeStyle = '#ffd23f';
    g.lineWidth = 9;
    line(24, 28, 72, 68);
  } else if (k === 'gas') {
    g.font = '700 40px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('O₂', 48, 50);
  } else if (k === 'in') {
    line(26, 52, 26, 70, 70, 70, 70, 52);
    line(48, 22, 48, 54);
    line(36, 43, 48, 55, 60, 43);
  } else if (k === 'out') {
    g.fillRect(27, 50, 18, 18);
    g.fillRect(51, 50, 18, 18);
    g.fillRect(39, 28, 18, 18);
  } else if (k === 'broken' || k === 'maint') {
    line(34, 64, 56, 40);
    g.lineWidth = 7;
    g.beginPath();
    g.arc(61, 34, 11, 0.4, 4.9);
    g.stroke();
    if (k === 'broken') {
      g.strokeStyle = '#ffd23f';
      line(66, 58, 66, 66);
      line(66, 77, 66, 77.5);
    }
  } else if (k === 'reline') {
    g.lineWidth = 6;
    for (const y of [34, 48, 62]) line(28, y, 68, y);
    line(40, 34, 40, 48);
    line(56, 48, 56, 62);
  } else if (k === 'off') {
    g.fillRect(34, 30, 10, 36);
    g.fillRect(52, 30, 10, 36);
  } else if (k === 'up') {
    line(48, 70, 48, 30);
    line(32, 46, 48, 28, 64, 46);
  }
  return c;
}
