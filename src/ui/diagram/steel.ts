// 제강·연주 공정 단면도: 전로, 전기로, LF, RH, 연속주조
import { lfS, rhC, rhH } from '../../sim/recipes';
import { COL, cl, fmt, heat, lerp, rnd } from './draw';
import type { Dia, G, P } from './draw';

// ───────────────────────── 전로 ─────────────────────────
/** 취련 진행(0~1)에 따른 성분·온도의 정성 곡선 */
const blowC = (u: number) => (u < 0.18 ? 4.5 - 1.6 * u : u < 0.82 ? 4.21 - ((u - 0.18) / 0.64) * 3.7 : 0.51 * Math.exp(-(u - 0.82) / 0.07) + 0.03);
const blowSi = (u: number, si: number) => si * Math.exp(-u / 0.075);
const blowP = (u: number) => 0.105 * (u < 0.3 ? 1 - 1.3 * u : u < 0.65 ? 0.61 + 0.2 * (u - 0.3) : 0.68 * Math.exp(-(u - 0.65) / 0.17) + 0.02);

const bof: Dia = {
  name: '전로 단면',
  note: '외부 연료가 없습니다. 산소가 탄소·규소·철을 태우는 열만으로 1,350℃의 용선이 15~20분 만에 1,650℃의 강이 됩니다. 남는 열은 스크랩을 녹여 씁니다.',
  parts: [
    ['산소 랜스', '순도 99.5% 이상의 산소를 초음속으로 붑니다. 물로 식히는 구리 노즐입니다.'],
    ['화점', '산소가 쇳물을 때리는 자리로 2,000℃를 넘습니다. 탄소가 CO로 바뀌며 끓어오릅니다.'],
    ['슬래그', '생석회와 산화물이 녹은 층입니다. 염기도가 높고 온도가 낮을수록 인을 잘 붙잡습니다.'],
    ['용강', '탄소 4.5%에서 0.04% 안팎까지 내려갑니다. 말기에는 탄소 대신 철이 타기 시작합니다.'],
    ['전로가스', 'CO가 주성분입니다. 태우지 않고 모으면 연료가 됩니다(LDG 회수).'],
    ['저취 풍구', '바닥에서 아르곤·질소를 불어 젓습니다. 슬래그와 쇳물이 평형에 가까워집니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const combi = v.up.has('combi');
    const tap = v.p.tap ?? 1655;
    const lack = v.k.heatLack ?? 0;
    const u = (t * 0.075) % 1.12;
    const p = cl(u);
    const T = lerp(1350, tap - lack * 4, p);
    const cx = 170;
    g.rect(0, 384, 640, 16, COL.floor);
    const inner = `M${cx - 44} 92L${cx - 88} 150V300Q${cx - 80} 346 ${cx} 350Q${cx + 80} 346 ${cx + 88} 300V150L${cx + 44} 92Z`;
    const shell = `M${cx - 56} 84L${cx - 110} 146V304Q${cx - 100} 370 ${cx} 372Q${cx + 100} 370 ${cx + 110} 304V146L${cx + 56} 84Z`;
    // 트러니언 링
    g.rect(cx - 136, 210, 272, 26, COL.steelD, COL.steel, 2, 4);
    g.path(shell, COL.steelD, '#3c4852', 2);
    g.brick(`M${cx - 53} 88L${cx - 105} 148V303Q${cx - 96} 366 ${cx} 368Q${cx + 96} 366 ${cx + 105} 303V148L${cx + 53} 88Z ${inner}`);
    const boil = 0.35 + 0.65 * Math.sin(Math.PI * cl((p - 0.08) / 0.84));
    const lv = 262;
    g.clip(inner, () => {
      g.rect(60, 80, 230, 300, '#30241f');
      g.glow(cx, 240, 130, '#ff9a3a', 0.35 + 0.3 * boil);
      // 거품 슬래그: 탈탄이 왕성할 때 가장 부푼다
      const foam = 18 + 58 * boil;
      const wave = (x: number, k: number) => lv - k + Math.sin(x * 0.09 + t * 5) * 3 + Math.sin(x * 0.17 - t * 7) * 2;
      const top: P[] = [];
      for (let x = 60; x <= 290; x += 6) top.push([x, wave(x, foam)]);
      g.poly([...top, [290, 380], [60, 380]], '#e8842a');
      for (let i = 0; i < 70; i++) {
        const y = lv - foam + 8 + ((rnd(i + 9) * foam + t * -14) % foam + foam) % foam;
        g.circle(80 + rnd(i) * 180, y, 2 + rnd(i + 3) * 4, 'rgba(255,206,130,.55)', 'rgba(150,70,20,.5)', 0.8);
      }
      // 용강과 화점
      const cav = 24 + 12 * boil;
      const c = heat(T);
      g.path(`M60 ${lv}H${cx - 34}Q${cx - 22} ${lv + 2} ${cx - 16} ${lv + cav}Q${cx} ${lv + cav + 12} ${cx + 16} ${lv + cav}Q${cx + 22} ${lv + 2} ${cx + 34} ${lv}H290V380H60Z`, c);
      g.glow(cx, lv + cav, 44, '#ffffff', 0.9);
      for (let i = 0; i < 44; i++) {
        const k = (t * (0.7 + rnd(i) * 0.6) + rnd(i + 20)) % 1;
        const a = -Math.PI / 2 + (rnd(i + 40) - 0.5) * 2.5;
        g.circle(cx + Math.cos(a) * 100 * k * boil, lv + 16 + Math.sin(a) * 92 * k * boil + 60 * k * k, 2, '#ffe9b0');
      }
      // CO 기포
      for (let i = 0; i < 40; i++) {
        const y = 346 - ((t * 60 + rnd(i) * 86) % 86);
        g.circle(cx - 80 + rnd(i + 60) * 160, y, 1.5 + rnd(i) * 2, 'rgba(255,255,255,.55)');
      }
      if (combi)
        for (const bx of [cx - 46, cx - 16, cx + 16, cx + 46]) g.flow([[bx, 352], [bx, 266]], '#bfe9ff', 80, 12, 2.6);
    });
    if (combi) for (const bx of [cx - 46, cx - 16, cx + 16, cx + 46]) g.rect(bx - 3, 348, 6, 26, '#bfe9ff', '#3c4852', 1);
    // 랜스와 제트
    const tip = 196;
    g.rect(cx - 7, 0, 14, tip, COL.copper, '#5b3a20', 1.4);
    g.rect(cx - 2.5, 0, 5, tip - 6, '#dff0fb');
    for (const s of [-1, 1]) g.poly([[cx + s * 4, tip], [cx + s * 20, lv + 30], [cx + s * 6, lv + 36]], 'rgba(214,238,255,.55)');
    // 후드와 배가스
    g.poly([[cx - 74, 78], [cx - 50, 30], [cx - 50, 0], [cx - 62, 0], [cx - 62, 26], [cx - 86, 74]], COL.steel, '#3c4852');
    g.poly([[cx + 74, 78], [cx + 50, 30], [cx + 50, 0], [cx + 62, 0], [cx + 62, 26], [cx + 86, 74]], COL.steel, '#3c4852');
    for (const s of [-1, 1]) g.flow([[cx + s * 24, 110], [cx + s * 30, 60], [cx + s * 34, 2]], '#ffc27a', 80 * boil, 15, 3);
    g.mark(1, cx + 26, 150, [cx + 7, 150]);
    g.mark(2, cx, lv + 36);
    g.mark(3, cx - 60, lv - 14);
    g.mark(4, cx + 52, 310);
    g.mark(5, cx + 100, 40, [cx + 36, 40]);
    g.mark(6, cx + 78, 382, [cx + 46, 362]);
    // 성분·온도 변화
    const si = v.k.hmCharge ? (v.sim.attr('hotmetal').Si ?? 0.45) : 0.45;
    g.plot(330, 36, 288, 150, {
      title: '취련 중 성분과 온도',
      curves: [
        { f: (x) => blowC(x) / 4.7, color: '#ffd23f', name: 'C', nu: 0.24 },
        { f: (x) => blowSi(x, si) / 1, color: '#7fd0ff' },
        { f: (x) => blowP(x) / 0.13, color: '#ff8fb0', dash: [6, 3], name: 'P', nu: 0.7 },
        { f: (x) => 0.1 + 0.82 * lerp(0, 1, x), color: '#ff7a3a' },
      ],
      at: p,
      atName: `취련 ${fmt(p * 100)}%`,
    });
    g.text('Si', 352, 150, { size: 14, color: '#7fd0ff' });
    g.text('온도', 596, 62, { size: 14, color: '#ff9a66', align: 'center' });
    g.tag(330, 222, '탄소', `${fmt(blowC(p), 2)} %`, { w: 90 });
    g.tag(428, 222, '온도', `${fmt(T)}℃`, { w: 92 });
    g.tag(528, 222, '산소', `${fmt(v.k.bofO2)} Nm³/t`, { w: 106 });
    g.tag(330, 272, '스크랩 / 한계', `${fmt(v.p.scrap)} / ${fmt(v.k.scrapMax, 1)} %`, { w: 140, bad: lack > 0.1 });
    g.tag(478, 272, '종점 [P]', `${fmt(v.k.endP, 4)} %`, { w: 110 });
    // 열수지 막대
    const max = v.k.scrapMax ?? 20;
    const sc = v.p.scrap ?? 15;
    g.text('용선이 가진 열로 녹일 수 있는 스크랩', 330, 334, { size: 14.5, color: COL.text2 });
    g.rect(330, 346, 288, 16, '#17242e', COL.line);
    g.rect(331, 347, 286 * cl(max / 34), 14, 'rgba(255,154,58,.5)');
    g.rect(331, 350, 286 * cl(sc / 34), 8, lack > 0 ? '#ff6a55' : '#dbe3e8');
    if (lack > 0) g.text('열 부족: 재취련이 필요합니다', 474, 375, { size: 14.5, bold: true, align: 'center', color: '#ff9b8a' });
  },
};

// ───────────────────────── 전기로 ─────────────────────────
const eaf: Dia = {
  name: '전기로 단면',
  note: '흑연 전극과 쇳물 사이의 아크(약 3,000℃ 이상)로 고철을 녹입니다. 슬래그를 거품처럼 부풀려 아크를 덮으면 열이 벽으로 새지 않습니다.',
  parts: [
    ['흑연 전극', '세 개의 전극에 3상 교류를 흘립니다. 타고 부러지며 소모되는 원가 항목입니다.'],
    ['아크', '번개 같은 방전입니다. 전력을 높이면 빨리 녹지만 벽과 전극이 상합니다.'],
    ['거품 슬래그', '탄소와 산소를 불어 만든 CO 기포로 슬래그를 부풀립니다. 아크를 감싸 열효율을 높이고 공기를 막아 질소 흡수도 줄입니다.'],
    ['스크랩', '등급에 따라 구리·주석 같은 혼입원소가 달라집니다. 정련으로 없앨 수 없습니다.'],
    ['용강과 남은 탕', '출강 뒤에도 일부를 남겨 두면(hot heel) 다음 번 용해가 빨라집니다.'],
    ['산소·탄소 취입', '산화열이 전력을 대신합니다. 지나치면 철이 탑니다.'],
    ['노저 출강구', '슬래그가 섞이지 않게 바닥 구멍으로 쏟습니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const pw = v.p.power ?? 95;
    const o2 = v.p.o2 ?? 32;
    const d = (v.p.dri ?? 0) / 100;
    const u = (t * 0.06 * (pw / 95)) % 1.1;
    const p = cl(u);
    const cx = 230;
    g.rect(0, 384, 640, 16, COL.floor);
    const inner = `M${cx - 150} 120V262Q${cx - 128} 330 ${cx - 40} 334H${cx + 96}Q${cx + 128} 334 ${cx + 150} 300V120Z`;
    // 껍데기: 아래 내화물, 위 수냉패널
    g.path(`M${cx - 172} 112V270Q${cx - 146} 358 ${cx - 40} 362H${cx + 110}Q${cx + 160} 360 ${cx + 178} 306V112Z`, COL.steelD, '#3c4852', 2);
    g.brick(`M${cx - 168} 250V270Q${cx - 142} 354 ${cx - 40} 358H${cx + 108}Q${cx + 156} 356 ${cx + 174} 306V250Z ${inner}`);
    for (let i = 0; i < 7; i++) {
      g.rect(cx - 168, 118 + i * 18, 16, 16, '#4a8fb8', '#22485e', 1.2);
      g.rect(cx + 152, 118 + i * 18, 20, 16, '#4a8fb8', '#22485e', 1.2);
    }
    const bath = 300 - 34 * p;
    const foam = 10 + 34 * cl((p - 0.35) / 0.3) * cl(o2 / 34, 0.5, 1.2);
    const arcs: P[] = [];
    g.clip(inner, () => {
      g.rect(60, 110, 340, 240, '#2c2220');
      g.glow(cx, 230, 170, '#ff9a3a', 0.35);
      // 스크랩 더미
      const heap = cl(1 - p * 1.45);
      if (heap > 0) {
        for (let i = 0; i < 240; i++) {
          const x = cx - 148 + rnd(i) * 296;
          const pit = Math.exp(-(((x - cx) / 62) ** 2)) * 80 * (1 - heap * 0.7);
          const top = 150 + (1 - heap) * 150 + pit;
          const y = top + rnd(i + 300) * (330 - top);
          if (y > bath + 6) continue;
          const near = Math.hypot(x - cx, y - 250) < 90 ? 750 : 250;
          g.at(x, y, rnd(i + 5) * 6, () => g.rect(-7, -2.5, 14 * (0.5 + rnd(i + 8)), 5, near > 500 ? heat(near + rnd(i) * 250) : ['#7c858d', '#6b5b52', '#596773', '#8a6f5c'][i % 4], 'rgba(15,15,18,.6)', 0.8));
        }
      }
      // 거품 슬래그와 용강
      const w: P[] = [];
      for (let x = 70; x <= 396; x += 8) w.push([x, bath - foam + Math.sin(x * 0.1 + t * 4) * 3]);
      g.poly([...w, [396, 360], [70, 360]], '#d8792a');
      for (let i = 0; i < 60; i++) g.circle(cx - 140 + rnd(i) * 280, bath - rnd(i + 2) * foam, 2 + rnd(i + 4) * 3.4, 'rgba(255,205,130,.5)', 'rgba(140,66,20,.5)', 0.8);
      g.rect(60, bath, 340, 100, heat(1560 + 60 * p));
    });
    // 전극과 아크
    for (let i = -1; i <= 1; i++) {
      const ex = cx + i * 46;
      const tip = bath - foam * 0.35 - 20 + Math.sin(t * 13 + i * 2) * 2;
      g.rect(ex - 11, -4, 22, tip + 4, '#3a3e45', '#191c20', 1.6);
      g.c.fillStyle = g.grad(0, tip - 46, 0, tip, [
        [0, 'rgba(255,120,40,0)'],
        [1, 'rgba(255,190,110,.95)'],
      ]) as never;
      g.c.fillRect(ex - 11, tip - 46, 22, 46);
      const zig: P[] = [[ex, tip]];
      for (let k = 1; k <= 4; k++) zig.push([ex + (rnd(Math.floor(t * 24) + k * 7 + i * 31) - 0.5) * 16, tip + k * 5.4]);
      g.line(zig, '#eaf4ff', 3.4);
      g.glow(ex, tip + 12, 34 + (pw - 80) * 0.5, '#bfdcff', 0.95);
      arcs.push([ex, tip + 14]);
    }
    // 지붕과 배가스
    g.path(`M${cx - 176} 112Q${cx} 58 ${cx + 180} 112L${cx + 172} 122Q${cx} 72 ${cx - 168} 122Z`, '#4a8fb8', '#22485e', 1.6);
    for (let i = -1; i <= 1; i++) g.rect(cx + i * 46 - 15, 74 + Math.abs(i) * 3, 30, 14, COL.brick, '#6d4634', 1);
    g.path(`M${cx - 116} 96V44H${cx - 200}`, null, COL.steel, 20);
    g.path(`M${cx - 116} 96V44H${cx - 200}`, null, '#3a2a26', 12);
    g.flow([[cx - 116, 110], [cx - 116, 44], [cx - 200, 44]], '#ffc27a', 60, 15, 3);
    // 취입 랜스
    g.line([[cx + 214, 214], [cx + 140, bath - 12]], COL.copper, 8);
    g.flow([[cx + 214, 214], [cx + 140, bath - 12], [cx + 104, bath + 4]], COL.o2, 110, 11, 2.5);
    // DRI 연속장입
    if (d > 0) {
      g.path(`M${cx + 128} 16L${cx + 92} 92`, null, COL.steel, 12);
      for (let i = 0; i < 12; i++) {
        const k = (t * 1.1 + i / 12) % 1;
        g.circle(lerp(cx + 128, cx + 30, k), lerp(16, bath - foam, k ** 1.4), 3.4, '#8b929a', '#33383e', 0.8);
      }
      g.text(`DRI ${fmt(d * 100)}%`, cx + 142, 20, { size: 15, bold: true });
    }
    // 노저 출강
    g.rect(cx + 124, 330, 14, 34, '#3a2a26', '#6d4634', 1);
    g.mark(1, cx + 46, 30);
    g.mark(2, cx - 24, bath - foam - 18, arcs[1]);
    g.mark(3, cx - 118, bath - foam * 0.6);
    if (p < 0.5) g.mark(4, cx - 104, 224);
    else g.mark(4, cx - 146, 176);
    g.mark(5, cx, 318);
    g.mark(6, cx + 226, 206);
    g.mark(7, cx + 176, 374, [cx + 132, 360]);
    const x = 502;
    g.tag(x, 14, '전력', `${fmt(v.k.eafKwh)} kWh/t`);
    g.tag(x, 62, 'Tap-to-Tap', `${fmt(v.k.ttt)} 분`);
    g.tag(x, 110, '산소', `${fmt(o2)} Nm³/t`);
    g.tag(x, 158, '전극 소모', `${fmt(v.k.electrode, 2)} kg/t`, { bad: (v.k.electrode ?? 1) > 1.6 });
    g.tag(x, 252, '실수율', `${fmt(v.k.eafYield, 1)} %`);
    g.tag(x, 300, '용강 [Cu]', `${fmt(v.k.tapCu, 3)} %`);
    g.text(p < 0.35 ? '장입·천공기' : p < 0.75 ? '용해기' : '정련·승온기', 508, 364, { size: 16, bold: true, color: COL.accent });
  },
};

// ───────────────────────── 래들 공통 ─────────────────────────
function ladle(g: G, cx: number, y0: number, y1: number, w: number, T: number, level: number, body: () => void) {
  const k = 0.88;
  const inn = `M${cx - w} ${y0}L${cx - w * k} ${y1}H${cx + w * k}L${cx + w} ${y0}Z`;
  g.poly([[cx - w - 18, y0 - 4], [cx - w * k - 16, y1 + 20], [cx + w * k + 16, y1 + 20], [cx + w + 18, y0 - 4]], COL.steelD, '#3c4852', 2);
  g.brick(`M${cx - w - 14} ${y0}L${cx - w * k - 12} ${y1 + 16}H${cx + w * k + 12}L${cx + w + 14} ${y0}Z ${inn}`);
  g.clip(inn, () => {
    g.rect(cx - w, y0, w * 2, y1 - y0, '#33241f');
    g.rect(cx - w, level, w * 2, y1 - level + 4, heat(T));
    body();
  });
}

const lf: Dia = {
  name: '래들정련로 단면',
  note: '전로·전기로에서 받은 쇳물을 그릇째 데우고 저으며 황을 빼고 성분을 맞춥니다. 산소가 없는 흰 슬래그가 황을 빨아들입니다.',
  parts: [
    ['전극', '짧은 아크로 분당 3~5℃씩 데웁니다. 연주가 원하는 온도와 시간에 맞추는 완충 역할을 합니다.'],
    ['환원성 슬래그', 'CaO-Al₂O₃계 흰 슬래그입니다. [S] + (CaO) → (CaS) + [O]. 용강 속 산소가 낮아야 반응이 오른쪽으로 갑니다.'],
    ['아르곤 교반', '바닥 마개로 아르곤을 불어 젓습니다. 반응할 면을 늘리고 개재물을 띄워 올립니다.'],
    ['합금 투입', '망간, 규소, 니오븀 등을 넣어 목표 성분을 맞춥니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const time = v.p.time ?? 32;
    const cx = 170;
    g.rect(0, 384, 640, 16, COL.floor);
    const u = (t * 3.2) % (time * 1.08);
    const now = Math.min(time, u);
    ladle(g, cx, 120, 338, 104, 1600, 176, () => {
      // 슬래그: 처리할수록 밝아진다
      const k = now / 65;
      const c = `rgb(${lerp(196, 240, k)},${lerp(140, 226, k)},${lerp(84, 190, k)})`;
      g.poly([[cx - 110, 158], [cx - 46, 156], [cx - 38, 176], [cx - 110, 176]], c);
      g.poly([[cx + 6, 156], [cx + 110, 158], [cx + 110, 176], [cx + 2, 176]], c);
      // 기포 기둥과 순환류
      for (let i = 0; i < 70; i++) {
        const y = 338 - ((t * 90 + rnd(i) * 180) % 180);
        const r = (338 - y) / 180;
        g.circle(cx - 20 + (rnd(i + 5) - 0.5) * (10 + 44 * r), y, 2 + r * 3, 'rgba(255,255,255,.75)');
      }
      const loop: P[] = [[cx + 8, 200], [cx + 70, 206], [cx + 84, 260], [cx + 64, 316], [cx + 8, 322]];
      g.flow(loop, 'rgba(190,80,20,.8)', 40, 18, 2.6);
      g.flow(loop.map(([x, y]) => [2 * (cx - 20) - x, y] as P), 'rgba(190,80,20,.8)', 40, 18, 2.6);
    });
    // 다공질 마개
    g.poly([[cx - 28, 338], [cx - 12, 338], [cx - 15, 358], [cx - 25, 358]], '#d9c3a8', '#6d4634');
    g.path(`M${cx - 20} 358V376H${cx - 96}`, null, COL.steel, 5);
    g.flow([[cx - 96, 376], [cx - 20, 376], [cx - 20, 342]], '#bfe9ff', 50, 12, 2.4);
    g.text('Ar', cx - 118, 376, { size: 15, bold: true, color: '#bfe9ff' });
    // 뚜껑과 전극
    g.path(`M${cx - 124} 116Q${cx} 78 ${cx + 124} 116V126H${cx - 124}Z`, '#4a8fb8', '#22485e', 1.6);
    for (let i = -1; i <= 1; i++) {
      const ex = cx + 44 + i * 26;
      g.rect(ex - 7, 6, 14, 144, '#3a3e45', '#191c20', 1.4);
      g.glow(ex, 156, 20, '#bfdcff', 0.8 + 0.2 * Math.sin(t * 24 + i));
    }
    // 합금 슈트
    g.poly([[cx - 128, 34], [cx - 92, 34], [cx - 62, 104], [cx - 78, 104]], COL.steel, '#3c4852');
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.7 + i / 6) % 1;
      g.circle(lerp(cx - 108, cx - 54, k), lerp(36, 158, k), 3, '#d8dee3', '#33383e', 0.8);
    }
    g.mark(1, cx + 44, 40);
    g.mark(2, cx + 84, 166);
    g.mark(3, cx - 20, 262);
    g.mark(4, cx - 128, 62, [cx - 104, 62]);
    const S0 = v.sim.stock('raw_bof') > 1 ? (v.sim.attr('raw_bof').S ?? 0.02) : v.sim.stock('raw_eaf') > 1 ? (v.sim.attr('raw_eaf').S ?? 0.035) : 0.03;
    const mx = Math.max(0.02, S0) * 1.1;
    g.plot(350, 46, 270, 190, {
      title: '처리시간과 황 농도',
      curves: [{ f: (x) => lfS(S0, x * 65) / mx, color: '#ffd23f', name: '[S]', nu: 0.12 }],
      at: now / 65,
      atName: `${fmt(now)}분`,
    });
    for (const [lim, name] of [
      [0.01, 'IF강 0.010%'],
      [0.002, 'API강 0.002%'],
    ] as const) {
      const y = 236 - (lim / mx) * 184 - 3;
      g.line([[350, y], [620, y]], '#7fd0ff', 1.2, [5, 4]);
      g.text(name, 616, y - 9, { size: 13.5, align: 'right', color: '#9fdcff' });
    }
    g.tag(350, 276, '처리시간 설정', `${fmt(time)} 분`);
    g.tag(488, 276, '처리 전 [S]', `${fmt(S0, 4)} %`);
    g.tag(350, 326, '처리 후 [S]', `${fmt(lfS(S0, time), 4)} %`);
    g.tag(488, 326, 'LF 부하율', `${fmt(v.k.lfLoad ?? 0)} %`, { bad: (v.k.lfLoad ?? 0) > 95 });
  },
};

const rh: Dia = {
  name: 'RH 진공탈가스 단면',
  note: '압력을 대기압의 1,000분의 1 안팎까지 낮추면 쇳물 속 탄소와 산소가 CO로 빠져나갑니다. 공기 중에서는 만들 수 없는 30ppm 이하의 극저탄소강이 여기서 나옵니다.',
  parts: [
    ['진공조', '진공 펌프로 수 torr 아래까지 낮춥니다. 쇳물이 관을 따라 1.4m쯤 빨려 올라옵니다.'],
    ['상승관', '아르곤을 불어 쇳물을 가볍게 해 끌어올립니다.'],
    ['하강관', '가스를 뺀 무거운 쇳물이 되돌아 내려갑니다. 분당 100톤이 넘게 돕니다.'],
    ['탈탄 반응', '[C] + [O] → CO↑. 압력이 낮을수록 더 낮은 탄소까지 갑니다. 수소와 질소도 함께 빠집니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const time = v.p.time ?? 24;
    const cx = 178;
    const now = Math.min(time, (t * 2.4) % (time * 1.08));
    g.rect(0, 384, 640, 16, COL.floor);
    ladle(g, cx, 236, 362, 116, 1590, 256, () => {
      g.poly([[cx - 120, 248], [cx + 120, 248], [cx + 120, 257], [cx - 120, 257]], '#d9a066');
      const loop: P[] = [[cx + 42, 280], [cx + 40, 336], [cx - 10, 348], [cx - 60, 340], [cx - 44, 284]];
      g.flow(loop, 'rgba(190,80,20,.85)', 52, 16, 3);
    });
    // 진공조
    const inn = `M${cx - 70} 26V176H${cx - 60}V280H${cx - 28}V186H${cx + 28}V280H${cx + 60}V176H${cx + 70}V26Q${cx} 6 ${cx - 70} 26Z`;
    g.path(`M${cx - 92} 24V190H${cx - 78}V284H${cx - 14}V204H${cx + 14}V284H${cx + 78}V190H${cx + 92}V24Q${cx} -8 ${cx - 92} 24Z`, COL.steelD, '#3c4852', 2);
    g.brick(`M${cx - 88} 26V188H${cx - 75}V284H${cx - 17}V200H${cx + 17}V284H${cx + 75}V188H${cx + 88}V26Q${cx} -2 ${cx - 88} 26Z ${inn}`);
    g.clip(inn, () => {
      g.rect(cx - 80, 0, 160, 290, '#30241f');
      g.glow(cx, 170, 100, '#ff9a3a', 0.45);
      const w: P[] = [];
      for (let x = -76; x <= 76; x += 6) w.push([cx + x, 148 + Math.sin(x * 0.12 + t * 6) * 3 + Math.sin(x * 0.23 - t * 9) * 2 - (x < -20 ? 7 : 0)]);
      g.poly([...w, [cx + 80, 300], [cx - 80, 300]], heat(1585));
      // 튀는 방울과 CO
      for (let i = 0; i < 36; i++) {
        const k = (t * (0.8 + rnd(i)) + rnd(i + 3)) % 1;
        const x = cx - 44 + (rnd(i + 9) - 0.4) * 84 * k;
        g.circle(x, 146 - 60 * k + 70 * k * k, 2, '#ffe0a0');
      }
      for (let i = 0; i < 26; i++) g.circle(cx - 60 + rnd(i) * 120, 140 - ((t * 46 + rnd(i + 8) * 110) % 110), 2 + rnd(i), 'rgba(235,240,245,.55)');
      for (let i = 0; i < 34; i++) {
        const y = 280 - ((t * 110 + rnd(i) * 130) % 130);
        g.circle(cx - 58 + rnd(i + 4) * 28, y, 2.4, 'rgba(255,255,255,.85)');
      }
    });
    g.arrow([cx - 44, 268], [cx - 44, 206], '#8a2f10', 4, 12);
    g.arrow([cx + 44, 206], [cx + 44, 270], '#8a2f10', 4, 12);
    // 아르곤, 배기
    g.path(`M${cx - 130} 226H${cx - 62}`, null, COL.steel, 5);
    g.flow([[cx - 130, 226], [cx - 60, 226]], '#bfe9ff', 50, 12, 2.4);
    g.text('Ar', cx - 152, 226, { size: 15, bold: true, color: '#bfe9ff' });
    g.path(`M${cx + 70} 52H${cx + 134}V120`, null, COL.steel, 18);
    g.path(`M${cx + 66} 52H${cx + 134}V120`, null, '#22303a', 11);
    g.flow([[cx + 60, 52], [cx + 134, 52], [cx + 134, 122]], '#dfe9ef', 80, 14, 2.6);
    g.text('진공 펌프', cx + 134, 136, { size: 14.5, align: 'center' });
    g.mark(1, cx, 52);
    g.mark(2, cx - 104, 252, [cx - 50, 246]);
    g.mark(3, cx + 104, 252, [cx + 50, 246]);
    g.mark(4, cx + 8, 118);
    const C = (m: number) => rhC(m) * 10000;
    g.plot(350, 46, 270, 190, {
      title: '진공 처리시간과 탄소',
      curves: [
        { f: (x) => C(x * 40) / 400, color: '#ffd23f', name: '[C]', nu: 0.03 },
        { f: (x) => rhH(4, x * 40) / 5, color: '#7fd0ff', dash: [6, 3], name: '[H]', nu: 0.5 },
      ],
      at: now / 40,
      atName: `${fmt(now, 1)}분`,
    });
    const y30 = 236 - (30 / 400) * 184 - 3;
    g.line([[350, y30], [620, y30]], '#58d07a', 1.2, [5, 4]);
    g.text('IF강 목표 30ppm', 616, y30 - 9, { size: 13.5, align: 'right', color: '#8fe6a6' });
    g.tag(350, 276, '처리시간 설정', `${fmt(time)} 분`);
    g.tag(488, 276, '지금 탄소', `${fmt(C(now))} ppm`);
    g.tag(350, 326, '처리 후 탄소', `${fmt(C(time))} ppm`, { bad: C(time) > 30 });
    g.tag(488, 326, '처리 후 수소', `${fmt(rhH(4, time), 1)} ppm`);
  },
};

// ───────────────────────── 연속주조 ─────────────────────────
/** 주형에서 절단기까지의 주편 중심선 */
function strand(): P[] {
  const pts: P[] = [];
  const x0 = 196;
  const y0 = 122;
  const R = 196;
  for (let y = 0; y <= 34; y += 6) pts.push([x0, y0 + y]);
  for (let a = 0; a <= 90; a += 4) {
    const r = (a * Math.PI) / 180;
    pts.push([x0 + R - Math.cos(r) * R, y0 + 34 + Math.sin(r) * R]);
  }
  for (let x = 12; x <= 196; x += 10) pts.push([x0 + R + x, y0 + 34 + R]);
  return pts;
}
const LINE = strand();
const SLEN = (() => {
  const l = [0];
  for (let i = 1; i < LINE.length; i++) l.push(l[i - 1] + Math.hypot(LINE[i][0] - LINE[i - 1][0], LINE[i][1] - LINE[i - 1][1]));
  return l;
})();

/** 주조기 길이(m), 두께 절반(mm), 응고상수(mm/√분): 일반 공학지식 수준의 대표값 */
export const CASTER = { slab: { L: 38, half: 125, K: 27 }, billet: { L: 26, half: 75, K: 29 } };
/** 속까지 굳는 데 필요한 길이(m) */
export const metalLen = (slab: boolean, v: number) => {
  const c = slab ? CASTER.slab : CASTER.billet;
  return v * (c.half / c.K) ** 2;
};

function drawCaster(slab: boolean): Dia['draw'] {
  return (g, v) => {
    const { t } = g;
    const sp = v.p.speed ?? (slab ? 1.3 : 3);
    const sh = v.p.sh ?? 28;
    const M = slab ? CASTER.slab : CASTER.billet;
    const ml = metalLen(slab, sp);
    const W = slab ? 15 : 10; // 그림상 반두께
    const tot = SLEN[SLEN.length - 1];
    const end = tot * 0.93; // 절단기 위치
    const crater = (ml / M.L) * end;
    g.rect(0, 384, 640, 16, COL.floor);
    // 래들, 턴디시
    const L: P[] = [[150, 4], [242, 4], [236, 46], [156, 46]];
    g.poly(L, COL.steelD, '#3c4852', 2);
    g.poly([[156, 10], [236, 10], [231, 42], [161, 42]], heat(1580));
    g.rect(193, 46, 7, 18, '#d9c3a8', '#6d4634', 1);
    g.poly([[132, 62], [262, 62], [252, 98], [142, 98]], COL.brick, '#6d4634', 1.5);
    g.poly([[140, 68], [254, 68], [247, 92], [147, 92]], heat(1500 + sh * 2));
    g.rect(192, 92, 8, 40, '#d9c3a8', '#6d4634', 1);
    // 주형(진동)
    const os = Math.sin(t * 11) * 1.6;
    for (const s of [-1, 1]) g.rect(196 + (s > 0 ? W : -W - 13), 108 + os, 13, 40, COL.copper, '#5b3a20', 1.5);
    // 주편: 겉은 굳은 껍질, 속은 쇳물
    const N = LINE.length;
    const nrm = (i: number): P => {
      const a = LINE[Math.max(0, i - 1)];
      const b = LINE[Math.min(N - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    };
    for (let i = 0; i < N - 1; i++) {
      if (SLEN[i] > end) break;
      const [a, b] = [nrm(i), nrm(i + 1)];
      const T = lerp(1350, 900, SLEN[i] / end);
      const q = (w1: number, w2: number): P[] => [
        [LINE[i][0] + a[0] * w1, LINE[i][1] + a[1] * w1],
        [LINE[i + 1][0] + b[0] * w2, LINE[i + 1][1] + b[1] * w2],
        [LINE[i + 1][0] - b[0] * w2, LINE[i + 1][1] - b[1] * w2],
        [LINE[i][0] - a[0] * w1, LINE[i][1] - a[1] * w1],
      ];
      g.poly(q(W, W), heat(T), heat(T), 1);
      const k = (s: number) => W * (1 - Math.sqrt(cl(s / crater)));
      if (SLEN[i] < crater) g.poly(q(Math.max(0.1, k(SLEN[i])), Math.max(0.1, k(SLEN[i + 1]))), '#fffbe6', '#fffbe6', 0.6);
    }
    // 롤과 살수
    for (let i = 7; i < N - 2; i += 1) {
      if (SLEN[i] > end - 26) break;
      const n = nrm(i);
      for (const s of [-1, 1]) {
        const x = LINE[i][0] + n[0] * s * (W + 6.5);
        const y = LINE[i][1] + n[1] * s * (W + 6.5);
        if (i % 2) g.circle(x, y, 5.4, COL.steel, '#3c4852', 1.4);
        else if (SLEN[i] < tot * 0.66) {
          const ox = LINE[i][0] + n[0] * s * (W + 17);
          const oy = LINE[i][1] + n[1] * s * (W + 17);
          g.poly([[ox, oy], [LINE[i][0] + n[0] * s * W + n[1] * 5, LINE[i][1] + n[1] * s * W - n[0] * 5], [LINE[i][0] + n[0] * s * W - n[1] * 5, LINE[i][1] + n[1] * s * W + n[0] * 5]], `rgba(120,200,240,${0.45 + 0.25 * Math.sin(t * 30 + i)})`);
        }
      }
    }
    // 절단기와 잘린 주편
    const ex = LINE[N - 1][0];
    const ey = LINE[N - 1][1];
    const cutX = 196 + 196 + 160;
    g.rect(cutX - 5, ey - 46, 10, 26, COL.steelD, COL.steel, 1.5);
    g.poly([[cutX - 3, ey - 20], [cutX + 3, ey - 20], [cutX, ey + W + 4]], '#9fe0ff');
    g.glow(cutX, ey, 22, '#bfe6ff', 0.9);
    const mv = (t * sp * (slab ? 9 : 4)) % 80;
    g.rect(cutX + 4 + mv, ey - W, Math.min(80, 636 - cutX - mv), W * 2, heat(880), '#5a2a14', 1);
    void ex;
    // 액심 끝
    const ci = SLEN.findIndex((s) => s >= Math.min(crater, end - 2));
    const cp = LINE[Math.max(1, ci)];
    const over = crater > end * 0.97;
    g.mark(1, 270, 26, [236, 26]);
    g.mark(2, 280, 80, [252, 80]);
    g.mark(3, 150, 128, [184 - W, 128]);
    g.mark(4, 150, 236, [LINE[16][0] - W, LINE[16][1] + 6]);
    g.mark(5, Math.min(cp[0] + 4, cutX - 34), cp[1] - 42, [cp[0], cp[1]]);
    g.mark(6, cutX + 34, ey - 42, [cutX + 4, ey - 34]);
    // 주형 확대
    const zx = 60;
    const zy = 196;
    g.rect(8, 116, 112, 172, '#17242e', COL.line, 1.4, 4);
    const shell = v.k.shell ?? 18;
    const grow = (y: number) => (shell / 30) * 26 * Math.sqrt(cl((y - 138) / 132));
    g.rect(14, 124 + os, 12, 146, COL.copper, '#5b3a20', 1.2);
    g.rect(102, 124 + os, 12, 146, COL.copper, '#5b3a20', 1.2);
    g.rect(26, 138, 76, 146, '#fff3cf');
    for (const s of [0, 1]) {
      const pts: P[] = [];
      for (let y = 138; y <= 284; y += 6) pts.push([s ? 102 - grow(y) : 26 + grow(y), y]);
      g.poly([...pts, [s ? 102 : 26, 284], [s ? 102 : 26, 138]], heat(1250));
    }
    g.rect(26, 130, 76, 9, '#b7a58c');
    g.rect(zx - 1, 118, 10, 56, '#d9c3a8', '#6d4634', 1);
    g.flow([[zx + 4, 172], [zx + 28, 190], [zx + 30, 222]], '#e07a20', 40, 14, 2.2);
    g.flow([[zx + 4, 172], [zx - 20, 190], [zx - 22, 222]], '#e07a20', 40, 14, 2.2);
    if (v.up.has('ems')) for (const x of [4, 116]) g.rect(x, zy + 20, 9, 40, '#6a4ce2', '#d8d0ff', 1.2);
    g.text('주형 확대', 64, 300, { size: 14.5, align: 'center', color: COL.text2 });
    // 계기
    g.tag(330, 14, '주조속도', `${fmt(sp, 2)} m/분`, { w: 110 });
    g.tag(446, 14, '과열도', `${fmt(sh)}℃`, { w: 84, bad: sh < 15 || sh > 38 });
    g.tag(536, 14, '출구 껍질', `${fmt(shell, 1)} mm`, { w: 96, bad: shell < (slab ? 13.5 : 11.6) });
    g.tag(330, 62, '속까지 굳는 길이', `${fmt(ml, 1)} m`, { w: 146, bad: over });
    g.tag(482, 62, '절단기까지 거리', `${fmt(M.L)} m`, { w: 150 });
    g.tag(330, 110, '내부품질(편석)', `${fmt(v.k.innerQ)} 점`, { w: 146, bad: (v.k.innerQ ?? 90) < 65 });
    g.tag(482, 110, '브레이크아웃 위험', fmt(v.k.breakout ?? 0, 2), { w: 150, bad: (v.k.breakout ?? 0) > 1 });
    if (over) g.text('절단기까지 속이 굳지 않습니다', 632, 178, { size: 16, bold: true, align: 'right', color: '#ff9b8a' });
  };
}
const CASTPARTS: [string, string][] = [
  ['래들', '한 그릇을 다 부으면 다음 래들로 갈아 끼웁니다. 끊기지 않게 이어 붓는 것이 연연주입니다.'],
  ['턴디시', '쇳물을 잠시 담아 나누어 줍니다. 여기 온도에서 액상선을 뺀 값이 과열도입니다.'],
  ['주형', '물로 식히는 구리 틀입니다. 위아래로 떨며 달라붙지 않게 합니다. 여기서 나올 때 껍질이 충분히 두꺼워야 터지지 않습니다.'],
  ['2차 냉각', '롤 사이로 물을 뿌려 겉에서부터 굳힙니다. 껍질 두께는 시간의 제곱근에 비례합니다(d = K√t).'],
  ['액심 끝', '속까지 다 굳는 자리입니다. 빨리 뽑을수록 뒤로 밀려납니다. 이 근처에서 가볍게 누르면(경압하) 중심편석이 줄어듭니다.'],
  ['절단기', '함께 움직이는 불꽃으로 원하는 길이로 자릅니다.'],
];
const ccm_s: Dia = {
  name: '슬래브 연속주조기 단면',
  note: '두께 250mm 슬래브를 휘어진 롤 사이로 끌어내리며 굳힙니다. 하얀 부분이 아직 굳지 않은 속입니다. 주조속도를 올려 액심이 어디까지 밀리는지 보세요.',
  parts: CASTPARTS,
  draw: drawCaster(true),
};
const ccm_b: Dia = {
  name: '빌릿 연속주조기 단면',
  note: '150mm 각 빌릿은 얇아서 슬래브보다 두 배 이상 빨리 뽑습니다. 여러 가닥을 나란히 주조해 생산량을 맞춥니다.',
  parts: CASTPARTS,
  draw: drawCaster(false),
};

export const STEEL: Record<string, Dia> = { bof, eaf, lf, rh, ccm_s, ccm_b };
