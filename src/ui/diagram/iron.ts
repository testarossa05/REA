// 제선 공정 단면도: 소결, 코크스, 고로, 환원로
import { COL, cl, fmt, heat, lerp, rnd } from './draw';
import type { Dia, P } from './draw';

// ───────────────────────── 고로 ─────────────────────────
/** 고로 안쪽 반폭(위→아래) */
const BFP: [number, number][] = [
  [62, 58],
  [92, 60],
  [212, 100],
  [236, 100],
  [282, 84],
  [292, 84],
  [372, 84],
];
const bfHalf = (y: number) => {
  for (let i = 1; i < BFP.length; i++) if (y <= BFP[i][0]) return lerp(BFP[i - 1][1], BFP[i][1], cl((y - BFP[i - 1][0]) / (BFP[i][0] - BFP[i - 1][0])));
  return 84;
};
const CX = 232;
const side = (s: number, d: number): P[] => BFP.map(([y, w]) => [CX + s * (w + d), y]);
const outline = (d: number) => {
  const l = side(-1, d);
  const r = side(1, d).reverse();
  return `M${[...l, ...r].map((p) => p.join(' ')).join('L')}Z`;
};

const bf: Dia = {
  name: '고로 단면',
  note: '위에서 넣은 광석과 코크스가 6~8시간에 걸쳐 내려오는 동안, 아래에서 분 열풍이 만든 가스는 몇 초 만에 위로 빠져나갑니다. 이 맞흐름이 열과 환원력을 주고받습니다.',
  parts: [
    ['장입장치', '코크스와 광석을 번갈아 층층이 넣습니다. 무료종 장치는 회전 슈트로 반경방향 분포를 조절해 가운데로 가스가 잘 빠지게 합니다.'],
    ['괴상대', '아직 고체인 구간입니다. 올라오는 CO·H₂ 가스가 산화철의 산소를 떼어 냅니다(간접환원).'],
    ['연화융착대', '1,200~1,400℃에서 광석이 물러 붙는 구간입니다. 가스는 녹지 않는 코크스 층(코크스 슬릿)으로만 지나갑니다. 코크스 강도가 중요한 까닭입니다.'],
    ['적하대와 노심', '녹은 철과 슬래그가 코크스 틈으로 방울져 떨어지며 탄소와 규소를 흡수합니다.'],
    ['풍구와 연소대', '열풍이 코크스와 미분탄을 태워 2,000℃가 넘는 CO 가스를 만듭니다. 이 온도가 화염온도(RAFT)입니다.'],
    ['노상', '무거운 용선 위에 슬래그가 뜹니다. 출선구를 뚫어 번갈아 빼냅니다.'],
    ['노정가스', '일을 마친 가스입니다. CO가 20% 남짓 남아 있어 먼지를 거른 뒤 연료로 씁니다(고로가스 BFG).'],
  ],
  draw(g, v) {
    const { t } = g;
    const pci = v.up.has('pci') ? (v.p.pci ?? 0) : 0;
    const raft = v.k.raft ?? 2300;
    const bell = v.up.has('bell');
    g.rect(0, 384, 640, 16, COL.floor);
    // 몸체: 철피 → 냉각/내화물 → 내부
    g.path(outline(17), COL.steelD, '#3c4852', 2);
    g.brick(`${outline(13)}${outline(0)}`);
    g.clip(outline(0), () => {
      g.rect(120, 50, 230, 330, '#2b2e33');
      // 장입물층: 코크스와 광석이 번갈아 V자로 내려온다
      const h = 13;
      const off = (t * 5) % (h * 2);
      for (let i = -2; i < 22; i++) {
        const y0 = 66 + i * h + off;
        const ore = (((i % 2) + 2) % 2) === 0;
        for (let s = -1; s <= 1; s += 2) {
          const q = (y: number): P[] => [
            [CX, y + 9],
            [CX + s * 110, y - 5],
            [CX + s * 110, y + h - 5],
            [CX, y + h + 9],
          ];
          const T = lerp(180, 1380, cl((y0 - 66) / 175));
          if (y0 > 250) continue;
          g.poly(q(y0), ore ? (T > 1150 ? heat(T - 60) : COL.ore) : T > 1000 ? '#6d4a3f' : COL.coke);
          if (ore && T > 1150) {
            const c = g.c;
            c.globalAlpha = 0.5;
            g.poly(q(y0), '#ffb14a');
            c.globalAlpha = 1;
          }
        }
      }
      // 융착대 아래는 코크스만 남는다
      g.path(`M${CX - 110} 262Q${CX - 60} 236 ${CX} 206Q${CX + 60} 236 ${CX + 110} 262V400H${CX - 110}Z`, '#5a3d35');
      for (let i = 0; i < 150; i++) {
        const x = CX - 100 + rnd(i) * 200;
        const y = 214 + rnd(i + 500) * 160;
        if (y < 206 + Math.abs(x - CX) * 0.52) continue;
        g.circle(x, y, 3.4 + rnd(i + 90) * 2, rnd(i + 7) > 0.5 ? '#6e4a3e' : '#4b3a37');
      }
      // 노심(죽은 코크스)
      g.path(`M${CX - 62} 352Q${CX} 236 ${CX + 62} 352Z`, 'rgba(40,40,46,.75)');
      // 떨어지는 쇳물 방울
      for (let i = 0; i < 46; i++) {
        const x = CX - 88 + rnd(i + 30) * 176;
        const top = 218 + Math.abs(x - CX) * 0.5;
        const y = top + ((t * (26 + rnd(i) * 20) + rnd(i + 11) * 130) % (346 - top));
        g.circle(x, y, 1.9, i % 3 ? '#ffd27a' : '#ffa33d');
      }
      // 노상: 슬래그와 용선. 출선 주기에 따라 수위가 오르내린다
      const lv = 344 - 7 * Math.sin(t * 0.5);
      g.rect(120, lv - 13, 230, 60, '#ff9d2e');
      g.rect(120, lv + 2, 230, 60, heat(1500));
      // 연소대
      for (const s of [-1, 1]) {
        const x = CX + s * 60;
        const f = 0.9 + 0.1 * Math.sin(t * 21 + s);
        g.glow(x, 288, 46, '#ffcf7a', 0.95 * f);
        g.path(`M${CX + s * 90} 292Q${CX + s * 80} 266 ${CX + s * 50} 274Q${CX + s * 34} 288 ${CX + s * 52} 300Q${CX + s * 78} 308 ${CX + s * 90} 292Z`, raft > 2330 ? '#ffffff' : raft < 2060 ? '#ffd27a' : '#fff3cf');
        if (pci > 0) for (let i = 0; i < 5; i++) g.circle(CX + s * (86 - ((t * 60 + i * 9) % 38)), 290 + Math.sin(i * 2 + t * 9) * 4, 1.8, '#33302c');
      }
    });
    // 올라가는 가스
    for (const s of [-1, 0, 1])
      g.flow(
        [
          [CX + s * 60, 262],
          [CX + s * 46, 200],
          [CX + s * 34, 120],
          [CX + s * 24, 72],
        ],
        'rgba(214,232,244,.75)',
        s ? 62 : 78,
        26,
        2.2,
      );
    // 풍구와 환상관
    for (const s of [-1, 1]) {
      g.rect(CX + (s > 0 ? 82 : -122), 286, 40, 11, COL.copper, '#5b3a20');
      g.circle(CX + s * 134, 278, 15, COL.steelD, COL.steel, 2.5);
      g.line([[CX + s * 128, 290], [CX + s * 118, 292]], COL.steel, 8);
      g.flow([[CX + s * 134, 278], [CX + s * 122, 291], [CX + s * 84, 291]], '#ffb36b', 46, 13, 2.4);
    }
    // 출선구와 대탕도
    g.poly([[CX + 84, 346], [CX + 112, 356], [CX + 112, 363], [CX + 84, 354]], heat(1500));
    g.poly([[CX + 112, 352], [CX + 208, 368], [CX + 208, 384], [CX + 112, 368]], COL.brick, '#6d4634');
    g.poly([[CX + 112, 356], [CX + 204, 371], [CX + 204, 377], [CX + 112, 364]], heat(1480));
    g.glow(CX + 150, 366, 42, '#ff9a3a', 0.45);
    // 노정: 장입장치와 상승관
    g.poly([[CX - 62, 62], [CX - 26, 40], [CX + 26, 40], [CX + 62, 62]], COL.steelD, '#3c4852');
    if (bell) {
      g.poly([[CX - 20, 6], [CX + 20, 6], [CX + 10, 34], [CX - 10, 34]], COL.steel, '#3c4852');
      g.at(CX, 46, Math.sin(t * 1.4) * 0.75, () => g.rect(-3.5, 0, 7, 26, '#d8dee3', '#3c4852'));
    } else {
      const d = Math.max(0, Math.sin(t * 0.9)) * 7;
      g.poly([[CX - 26, 8], [CX + 26, 8], [CX + 18, 38], [CX - 18, 38]], COL.steel, '#3c4852');
      g.poly([[CX, 34 + d], [CX + 21, 52 + d], [CX - 21, 52 + d]], '#d8dee3', '#3c4852');
    }
    g.path(`M${CX - 50} 56L${CX - 84} 24V8H${CX - 72}V20L${CX - 40} 50Z`, COL.steel, '#3c4852');
    g.path(`M${CX + 50} 56L${CX + 84} 24V8H${CX + 72}V20L${CX + 40} 50Z`, COL.steel, '#3c4852');
    g.flow([[CX - 45, 52], [CX - 78, 22], [CX - 78, 2]], '#dfe9ef', 34, 12, 2.2);
    g.flow([[CX + 45, 52], [CX + 78, 22], [CX + 78, 2]], '#dfe9ef', 34, 12, 2.2);
    // 온도 눈금
    const T: [number, string][] = [
      [76, '200℃'],
      [150, '700℃'],
      [208, '1,200℃'],
      [250, '1,400℃'],
      [291, `${fmt(raft)}℃`],
      [350, `${fmt(v.k.hmT ?? 1500)}℃`],
    ];
    for (const [y, s] of T) {
      g.line([[64, y], [CX - bfHalf(y) - 18, y]], 'rgba(255,255,255,.28)', 1, [3, 3]);
      g.text(s, 60, y, { size: 14.5, align: 'right', color: '#ffc99a' });
    }
    g.mark(1, CX + 42, 18);
    g.mark(2, CX + 10, 122);
    g.mark(3, CX + 66, 226);
    g.mark(4, CX, 296);
    g.mark(5, CX - 112, 316, [CX - 70, 292]);
    g.mark(6, CX - 40, 356);
    g.mark(7, CX - 104, 34, [CX - 80, 24]);
    // 계기
    const x = 494;
    const w = 134;
    g.tag(x, 14, '코크스비', `${fmt(v.k.cokeRate)} kg/t`, { w });
    g.tag(x, 62, '미분탄비', `${fmt(pci)} kg/t`, { w });
    g.tag(x, 110, '열풍온도', `${fmt(v.p.temp)}℃`, { w });
    g.tag(x, 158, '산소부화', `${fmt(v.p.o2, 1)} %`, { w });
    g.tag(x, 206, '화염온도', `${fmt(raft)}℃`, { w, bad: raft > 2320 || raft < 2080 });
    g.tag(x, 254, '노황 안정도', `${fmt(v.k.stab)} 점`, { w, bad: (v.k.stab ?? 100) < 70 });
    g.tag(x, 302, '용선 [Si]', `${fmt(v.k.hmSi, 2)} %`, { w });
    g.tag(x, 350, '출선비', `${fmt(v.k.bfProd, 2)} t/㎥·일`, { w });
  },
};

// ───────────────────────── 소결 ─────────────────────────
const sinter: Dia = {
  name: '소결기 단면',
  note: '원료층 윗면에 불을 붙이고 아래에서 공기를 빨아들이면, 얇은 불의 띠가 층을 따라 천천히 내려가며 가루 광석을 붙입니다. 완전히 녹이지 않고 겉만 살짝 녹여 붙이는 것이 핵심입니다.',
  parts: [
    ['배합원료', '분광석, 석회석, 분코크스를 섞고 물을 뿌려 작은 알갱이로 뭉칩니다. 알갱이가 고를수록 공기가 잘 통합니다.'],
    ['점화로', '표면의 분코크스에 불을 붙입니다. 그다음부터는 층 속 분코크스가 스스로 탑니다.'],
    ['연소대', '1,300℃ 안팎의 좁은 띠입니다. 이 순간 일부가 녹았다 굳으며 칼슘페라이트 결합을 만듭니다.'],
    ['풍상과 주배풍기', '층 아래를 부압으로 만들어 공기를 빨아들입니다. 소결공장 전력의 대부분을 여기서 씁니다.'],
    ['소결완료점', '불의 띠가 바닥에 닿는 자리입니다. 배기가스 온도가 가장 높습니다. 대차가 너무 빠르면 끝까지 와도 덜 구워집니다.'],
    ['파쇄와 냉각', '부수어 식힌 뒤 체로 칩니다. 작은 것은 반광으로 되돌립니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const sp = v.p.speed ?? 95;
    const br = v.p.breeze ?? 50;
    const x0 = 108;
    const x1 = 500;
    const top = 118;
    const bot = 186;
    const btp = 0.9 * (sp / 95) * cl(52 / br, 0.9, 1.12);
    const front = (u: number) => top + (bot - top) * cl(u / btp);
    g.rect(0, 384, 640, 16, COL.floor);
    // 호퍼와 원료
    g.poly([[52, 40], [122, 40], [100, 92], [78, 92]], COL.steelD, COL.steel, 2);
    g.poly([[57, 46], [117, 46], [98, 90], [80, 90]], '#6b4a3c');
    for (let i = 0; i < 30; i++) g.circle(62 + rnd(i) * 50, 50 + rnd(i + 9) * 20, 2.6, ['#94452f', '#b9b0a2', '#3d3f45'][i % 3]);
    g.circle(88, 102, 11, COL.steel, '#3c4852', 2);
    g.poly([[96, 108], [112, 120], [108, 124], [90, 112]], '#7a5445');
    // 대차 위 원료층
    g.rect(x0, top, x1 - x0, bot - top, '#6b4a3c');
    const n = 90;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const x = x0 + u * (x1 - x0);
      const w = (x1 - x0) / n + 1;
      const y = front(u);
      g.rect(x, top, w, Math.max(0, y - top), '#5d534f');
      g.c.fillStyle = g.grad(0, y - 26, 0, y + 7, [
        [0, 'rgba(200,60,22,0)'],
        [0.55, 'rgba(240,96,30,.75)'],
        [0.82, 'rgba(255,214,120,1)'],
        [1, 'rgba(255,140,50,0)'],
      ]) as never;
      if (u < btp + 0.05) g.c.fillRect(x, Math.max(top, y - 26), w, Math.min(33, bot - Math.max(top, y - 26)));
    }
    // 입자
    const mv = (t * sp * 0.16) % 14;
    for (let i = 0; i < 260; i++) {
      const x = x0 + ((rnd(i) * (x1 - x0) + mv) % (x1 - x0));
      const y = top + 4 + rnd(i + 400) * (bot - top - 8);
      const above = y < front((x - x0) / (x1 - x0)) - 12;
      g.circle(x, y, above ? 2.6 : 1.7, above ? 'rgba(40,34,32,.55)' : ['rgba(170,84,58,.8)', 'rgba(210,200,185,.6)', 'rgba(30,30,34,.7)'][i % 3]);
    }
    // 대차와 바퀴
    g.rect(x0 - 6, bot, x1 - x0 + 12, 7, COL.steel, '#3c4852');
    for (let i = 0; i < 15; i++) {
      const x = x0 + ((i * 28 + t * sp * 0.16) % (x1 - x0));
      g.circle(x, bot + 12, 5, '#2b353d', COL.steel, 2);
    }
    g.arrow([250, bot + 27], [330, bot + 27], COL.text2, 2.5);
    g.text('대차 진행', 336, bot + 27, { size: 14, color: COL.text2 });
    // 점화로
    g.brick('M122 62H190V100H122Z M130 70H182V100H130Z');
    for (let i = 0; i < 4; i++) {
      const f = 14 + Math.sin(t * 16 + i * 2) * 4;
      g.poly([[134 + i * 13, 74], [142 + i * 13, 74], [138 + i * 13, 74 + f + 20]], '#ffcf6b');
    }
    g.glow(156, 100, 46, '#ff9a3a', 0.7);
    // 풍상
    const nb = 9;
    for (let i = 0; i < nb; i++) {
      const w = (x1 - x0) / nb;
      const x = x0 + i * w;
      g.poly([[x + 2, 222], [x + w - 2, 222], [x + w * 0.62, 252], [x + w * 0.38, 252]], '#465561', COL.steel, 1.4);
      g.flow([[x + w / 2, bot + 8], [x + w / 2, 268]], 'rgba(200,220,235,.85)', 60, 16, 2);
    }
    g.rect(x0, 262, x1 - x0 + 34, 20, '#465561', COL.steel, 1.6);
    g.flow([[x0 + 10, 272], [x1 + 30, 272]], 'rgba(200,220,235,.85)', 90, 20, 2.4);
    g.circle(556, 272, 24, COL.steelD, COL.steel, 2.5);
    for (let i = 0; i < 6; i++) {
      const a = t * 9 + (i * Math.PI) / 3;
      g.line([[556, 272], [556 + Math.cos(a) * 19, 272 + Math.sin(a) * 19]], '#dbe3e8', 3);
    }
    // 위에서 들어가는 공기
    for (let i = 0; i < 9; i++) g.flow([[218 + i * 31, 78], [218 + i * 31, 114]], 'rgba(200,232,255,.9)', 34, 13, 2);
    g.text('공기', 340, 66, { size: 15, align: 'center', color: '#c9e8ff' });
    // 배출부
    g.poly([[x1, bot], [548, 214], [548, 226], [x1, bot + 12]], COL.steel, '#3c4852');
    for (let i = 0; i < 7; i++) {
      const k = (t * 0.7 + i / 7) % 1;
      g.poly(
        [
          [506 + k * 46, 172 + k * 44],
          [519 + k * 46, 168 + k * 44],
          [524 + k * 46, 181 + k * 44],
          [509 + k * 46, 186 + k * 44],
        ],
        btp > 1.02 ? '#8d5a48' : heat(700 - k * 160),
      );
    }
    // 배기가스 온도 곡선
    const gx = x0;
    const gy = 296;
    const gh = 76;
    g.rect(gx, gy, x1 - x0, gh, '#17242e', COL.line, 1.2);
    const pts: P[] = [];
    for (let i = 0; i <= 80; i++) {
      const u = i / 80;
      const q = 0.14 + 0.78 * Math.exp(-(((u - btp) / 0.1) ** 2)) + 0.1 * cl(u / btp);
      pts.push([gx + u * (x1 - x0), gy + gh - 4 - q * (gh - 12)]);
    }
    g.line(pts, '#ff9a55', 2.6);
    g.text('풍상별 배기가스 온도', gx + 8, gy + 13, { size: 14.5, color: COL.text2 });
    if (btp <= 1) {
      const bx = gx + btp * (x1 - x0);
      g.line([[bx, bot - 4], [bx, gy + gh]], '#ffd23f', 1.4, [4, 3]);
    }
    g.mark(1, 88, 66);
    g.mark(2, 156, 48);
    g.mark(3, 300, front((300 - x0) / (x1 - x0)));
    g.mark(4, 556, 236, [556, 252]);
    g.mark(5, x0 + Math.min(1, btp) * (x1 - x0), 206);
    g.mark(6, 572, 206);
    g.tag(500, 14, '소결광 품질', `${fmt(v.k.sinterQ)} 점`, { bad: (v.k.sinterQ ?? 100) < 80 });
    g.tag(500, 62, '대차 속도', `${fmt(sp)} %`, { bad: btp > 1.02 });
    g.tag(8, 344, '염기도', fmt(v.p.basicity, 2), { w: 94 });
    g.tag(8, 296, '분코크스', `${fmt(br)} kg/t`, { w: 94 });
    if (btp > 1.02) g.text('바닥까지 타기 전에 배출됩니다', 300, 226, { size: 15, bold: true, color: '#ff9b8a', align: 'center' });
  },
};

// ───────────────────────── 코크스 ─────────────────────────
const coke: Dia = {
  name: '코크스로 단면',
  note: '폭 45cm 안팎의 좁은 탄화실에 석탄을 채우고 양쪽 벽에서 가열합니다. 벽에서부터 물렁해진 층이 안쪽으로 옮겨 가다 가운데서 만나면 다 구워진 것입니다.',
  parts: [
    ['연소실', '부생가스를 태워 벽을 1,200℃ 안팎으로 유지합니다. 불꽃이 석탄에 직접 닿지 않습니다.'],
    ['석탄', '아직 데워지지 않은 가운데 부분입니다. 물기가 마르며 100℃에 오래 머뭅니다.'],
    ['연화용융층', '350~500℃에서 석탄이 물러져 기포를 품고 서로 붙습니다. 이 성질(점결성)이 있는 석탄이 원료탄입니다.'],
    ['코크스', '휘발분이 빠지고 굳은 다공질 탄소입니다. 1,000℃를 넘으면 수축해 벽에서 떨어집니다.'],
    ['상승관', '빠져나온 가스에서 타르와 벤젠을 거두고 나면 열량 높은 코크스로가스(COG)가 됩니다.'],
    ['소화', '밀어낸 코크스를 식힙니다. 물을 뿌리면 열을 버리고, 질소로 식히면(CDQ) 증기와 전기로 거둡니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const time = v.p.time ?? 19;
    const cdq = v.up.has('cdq');
    g.rect(0, 384, 640, 16, COL.floor);
    // 벽과 연소실
    const chamber = (x: number) => `M${x} 62H${x + 150}V352H${x}Z`;
    g.brick('M34 46H374V366H34Z M129 62H279V352H129Z M52 70H110V346H52Z M298 70H356V346H298Z');
    for (const x of [52, 298]) {
      g.rect(x, 70, 58, 276, '#4a2a20');
      for (let i = 0; i < 3; i++) {
        const fx = x + 13 + i * 16;
        const h = 150 + Math.sin(t * 9 + i * 2 + x) * 18;
        g.c.fillStyle = g.grad(0, 346, 0, 346 - h, [
          [0, '#fff0c0'],
          [0.35, '#ffb347'],
          [1, 'rgba(230,70,20,0)'],
        ]) as never;
        g.c.beginPath();
        g.c.ellipse(fx, 346 - h / 2, 8, h / 2, 0, 0, 7);
        g.c.fill();
      }
      g.glow(x + 29, 290, 70, '#ff8a2a', 0.6);
    }
    // 탄화실: 건류 진행도
    const cyc = (t * 0.055 * (19 / time)) % 1.12;
    const p = cl(cyc);
    const cx = 204;
    const half = 75;
    const d = half * p ** 0.75; // 벽에서 연화층까지의 거리
    g.rect(129, 62, 150, 290, COL.coal);
    g.clip(chamber(129), () => {
      for (let i = 0; i < 210; i++) g.circle(131 + rnd(i) * 146, 64 + rnd(i + 77) * 286, 2.6, rnd(i + 5) > 0.5 ? '#343a42' : '#15181c');
      for (const s of [-1, 1]) {
        const wall = cx + s * half;
        const fr = wall - s * d;
        // 코크스: 벽 쪽이 가장 뜨겁다
        g.c.fillStyle = g.grad(wall, 0, fr, 0, [
          [0, heat(1050)],
          [0.5, heat(850)],
          [1, heat(620)],
        ]) as never;
        g.c.fillRect(Math.min(wall, fr), 62, d, 290);
        // 균열
        g.c.strokeStyle = 'rgba(30,18,14,.55)';
        g.c.lineWidth = 1.4;
        for (let i = 0; i < 10; i++) {
          const y = 78 + i * 28 + rnd(i + s * 3 + 20) * 10;
          g.c.beginPath();
          g.c.moveTo(wall, y);
          g.c.lineTo(lerp(wall, fr, 0.5), y + 5 - rnd(i) * 10);
          g.c.lineTo(fr, y + 4);
          g.c.stroke();
        }
        if (p < 1) {
          g.c.fillStyle = g.grad(fr - s * 11, 0, fr + s * 6, 0, [
            [0, 'rgba(120,70,40,0)'],
            [0.5, '#c98a4a'],
            [1, 'rgba(160,80,40,.4)'],
          ]) as never;
          g.c.fillRect(Math.min(fr - s * 11, fr + s * 6), 62, 17, 290);
          for (let i = 0; i < 16; i++) g.circle(fr - s * (2 + rnd(i) * 6), 70 + ((rnd(i + 3) * 280 - t * 9) % 280 + 280) % 280, 2.1, 'rgba(255,214,150,.8)');
        }
      }
    });
    g.path(chamber(129), null, '#5a3726', 2);
    // 상승관
    g.rect(118, 40, 172, 12, COL.steelD, '#3c4852');
    g.path('M248 40V18H332V30H262V40Z', COL.steel, '#3c4852');
    g.flow([[204, 60], [250, 42], [255, 24], [334, 24]], '#ffe0a0', 40, 14, 2.6);
    g.text('COG', 338, 24, { size: 15, bold: true, color: '#ffe0a0' });
    // 온도 분포(폭 방향)
    const gx = 402;
    const gw = 224;
    const gy = 72;
    const gh = 92;
    g.rect(gx, gy, gw, gh, '#17242e', COL.line, 1.2);
    g.text('탄화실 폭 방향 온도', gx, gy - 12, { size: 15, bold: true });
    const Tm = (u: number) => {
      // 벽 1,050℃에서 가운데로 갈수록 낮다. 진행될수록 가운데가 따라 올라온다
      const m = 100 + 900 * cl((p - 0.45) / 0.55) ** 1.4;
      return m + (1050 - m) * Math.abs(2 * u - 1) ** (1.1 + 1.6 * (1 - p));
    };
    const c: P[] = [];
    for (let i = 0; i <= 50; i++) c.push([gx + (i / 50) * gw, gy + gh - 4 - (Tm(i / 50) / 1100) * (gh - 10)]);
    g.line(c, '#ff9a55', 2.6);
    const y450 = gy + gh - 4 - (425 / 1100) * (gh - 10);
    g.line([[gx, y450], [gx + gw, y450]], '#c98a4a', 1.4, [4, 3]);
    g.text('연화 시작', gx + gw / 2, y450 - 9, { size: 13.5, align: 'center', color: '#e0b080' });
    g.text(`건류 ${fmt(p * time, 1)} / ${fmt(time, 1)}시간`, gx + gw / 2, gy + gh + 13, { size: 15, align: 'center', color: COL.accent });
    // 소화 설비
    const q = cl((cyc - 0.98) / 0.14);
    if (cdq) {
      g.brick('M436 236H532V372H436Z M446 246H522V362H446Z');
      g.rect(446, 246, 76, 116, '#2b2e33');
      for (let i = 0; i < 80; i++) {
        const y = 250 + ((rnd(i + 60) * 110 + t * 6) % 110);
        g.circle(450 + rnd(i) * 68, y, 4, heat(1000 - (y - 250) * 6.5));
      }
      for (let i = 0; i < 4; i++) g.flow([[456 + i * 18, 362], [456 + i * 18, 250]], '#a8e0ff', 44, 20, 2.2);
      g.path('M532 256H566V300H602', null, COL.steel, 9);
      g.flow([[532, 256], [566, 256], [566, 300], [602, 300]], '#ffd48a', 40, 15, 2.6);
      g.rect(580, 300, 48, 46, COL.steelD, COL.steel, 2);
      g.text('보일러', 604, 323, { size: 14, align: 'center' });
      g.text('질소', 484, 380, { size: 14, align: 'center', color: '#a8e0ff' });
    } else {
      g.poly([[448, 230], [560, 230], [548, 216], [460, 216]], COL.steelD, COL.steel, 2);
      g.rect(456, 230, 96, 92, '#33424d', COL.steel, 2);
      g.poly([[462, 330], [546, 330], [538, 362], [470, 362]], COL.steelD, COL.steel, 2);
      for (let i = 0; i < 26; i++) g.circle(472 + rnd(i) * 66, 324 + rnd(i + 8) * 14, 4.4, q > 0 ? heat(1000 - q * 500) : COL.coke);
      for (let i = 0; i < 6; i++) g.flow([[466 + i * 16, 234], [466 + i * 16, 322]], COL.water, 90, 17, 2.2);
      for (let i = 0; i < 7; i++) {
        const k = (t * 0.35 + i / 7) % 1;
        g.circle(504 + Math.sin(i * 3 + t) * 22 * k, 212 - k * 14, 5 + k * 6, `rgba(230,238,243,${0.35 * (1 - k)})`);
      }
    }
    g.mark(1, 81, 100);
    g.mark(2, cx, 210);
    g.mark(3, cx - half + d, 268);
    g.mark(4, 129 + Math.max(13, d * 0.3), 150);
    g.mark(5, 290, 24);
    g.mark(6, cdq ? 484 : 576, cdq ? 224 : 270, cdq ? undefined : [552, 280]);
    g.tag(500, 6, '열간강도 CSR', `${fmt(v.k.csr, 1)} %`, { bad: (v.k.csr ?? 70) < 62, w: 132 });
  },
};

// ───────────────────────── 환원로 ─────────────────────────
const dri: Dia = {
  name: '샤프트 환원로 단면',
  note: '철광석을 녹이지 않고 고체인 채로 산소만 떼어 냅니다. 위에서 펠릿이 내려오고 아래에서 뜨거운 환원가스가 올라가는 맞흐름은 고로와 같지만, 코크스도 쇳물도 없습니다.',
  parts: [
    ['펠릿 장입', '분광을 구슬처럼 뭉쳐 구운 직접환원용 고품위 펠릿입니다. 맥석이 그대로 남으므로 철분이 높아야 합니다.'],
    ['환원대', '800~950℃ 환원가스가 산소를 떼어 냅니다. 모양은 그대로이고 속에 빈 구멍이 남습니다(해면철).'],
    ['환원가스', '천연가스를 개질한 H₂와 CO입니다. 수소 비율을 높이면 CO₂ 대신 물이 나옵니다.'],
    ['노정가스', '반응하고 남은 가스는 씻어서 다시 씁니다.'],
    ['냉각대', '식혀서 내보내거나, 뜨거운 채로 전기로에 넣어 전력을 아낍니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const h = v.up.has('h2') ? (v.p.h2 ?? 0) / 100 : 0;
    const cx = 210;
    const inner = `M${cx - 62} 66H${cx + 62}V240L${cx + 28} 340H${cx - 28}L${cx - 62} 240Z`;
    g.rect(0, 384, 640, 16, COL.floor);
    g.path(`M${cx - 80} 58H${cx + 80}V246L${cx + 42} 350H${cx - 42}L${cx - 80} 246Z`, COL.steelD, '#3c4852', 2);
    g.brick(`M${cx - 76} 62H${cx + 76}V244L${cx + 38} 346H${cx - 38}L${cx - 76} 244Z ${inner}`);
    g.clip(inner, () => {
      g.rect(100, 60, 220, 290, '#2a2a2e');
      for (let i = 0; i < 520; i++) {
        const y = 62 + ((rnd(i + 200) * 290 + t * 7) % 290);
        const k = cl((y - 70) / 160);
        // 붉은 산화철 → 회색 금속철
        const T = y < 210 ? lerp(300, 900, cl((y - 66) / 90)) : lerp(900, 120, cl((y - 240) / 80));
        const base = `rgb(${lerp(150, 112, k)},${lerp(62, 116, k)},${lerp(44, 122, k)})`;
        g.circle(cx - 62 + rnd(i) * 124, y, 4.3, base, 'rgba(20,20,24,.6)', 0.8);
        if (T > 650) g.circle(cx - 62 + rnd(i) * 124, y, 4.3, heat(T, 0.42));
      }
    });
    // 가스: 가운데 환상관에서 들어가 위로
    const gc = h > 0.5 ? COL.h2 : '#c9d6df';
    for (const s of [-1, 1]) {
      g.circle(cx + s * 96, 214, 15, COL.steelD, COL.steel, 2.5);
      g.flow([[cx + s * 96, 214], [cx + s * 60, 218], [cx + s * 34, 200], [cx + s * 24, 130], [cx + s * 18, 74]], gc, 48, 18, 2.8);
    }
    g.flow([[cx, 214], [cx, 74]], gc, 48, 18, 2.8);
    // 노정가스와 장입
    g.path(`M${cx + 62} 74H${cx + 132}V44H${cx + 236}`, null, COL.steel, 13);
    g.flow([[cx + 62, 74], [cx + 132, 74], [cx + 132, 44], [cx + 236, 44]], '#e6eef3', 50, 17, 2.8);
    g.text(h > 0.5 ? 'H₂O + H₂' : 'CO₂·H₂O + CO·H₂', cx + 142, 26, { size: 15, color: '#e6eef3' });
    g.poly([[cx - 34, 14], [cx + 34, 14], [cx + 12, 58], [cx - 12, 58]], COL.steel, '#3c4852', 2);
    for (let i = 0; i < 14; i++) g.circle(cx - 20 + rnd(i) * 40, 20 + rnd(i + 5) * 14, 4, '#96402c', '#4a221a', 0.8);
    // 가열·개질
    g.brick('M386 156H486V276H386Z M396 166H476V266H396Z');
    g.rect(396, 166, 80, 100, '#3a2620');
    g.glow(436, 236, 60, '#ff8a2a', 0.65);
    for (let i = 0; i < 4; i++) g.rect(406 + i * 17, 172, 8, 88, heat(880), '#5a2a1c', 1);
    g.path(`M386 214H${cx + 111}`, null, COL.steel, 13);
    g.flow([[386, 214], [cx + 111, 214]], gc, 50, 16, 2.8);
    g.text(h > 0 && h < 1 ? '개질·가열' : h >= 1 ? '전기 가열' : '개질로', 436, 146, { size: 15, align: 'center', bold: true });
    g.path('M436 330V276', null, COL.steel, 11);
    g.flow([[436, 334], [436, 278]], h > 0.5 ? COL.h2 : '#ffd48a', 44, 14, 2.8);
    g.text(h >= 1 ? '수소' : h > 0 ? `천연가스 ${fmt((1 - h) * 100)}%, 수소 ${fmt(h * 100)}%` : '천연가스', 436, 346, { size: 15, align: 'center' });
    // 배출
    g.poly([[cx - 28, 350], [cx + 28, 350], [cx + 20, 366], [cx - 20, 366]], COL.steel, '#3c4852');
    for (let i = 0; i < 9; i++) {
      const k = (t * 0.5 + i / 9) % 1;
      g.circle(cx + 6 + k * 116, 374 + Math.sin(i) * 2, 4.4, '#747a82', '#33383e', 0.8);
    }
    g.text('DRI', cx + 140, 374, { size: 15, bold: true });
    g.mark(1, cx + 46, 30, [cx + 20, 28]);
    g.mark(2, cx, 150);
    g.mark(3, cx + 140, 190, [cx + 140, 208]);
    g.mark(4, cx + 118, 96, [cx + 128, 78]);
    g.mark(5, cx, 292);
    g.tag(506, 92, '금속화율', `${fmt(v.k.met, 1)} %`);
    g.tag(506, 140, '수소 비율', `${fmt(h * 100)} %`);
    g.tag(506, 188, '천연가스', `${fmt(v.k.ngGJ, 1)} GJ/t`);
    g.tag(506, 236, '수소', `${fmt(v.k.h2kg)} kg/t`);
  },
};

export const IRON: Record<string, Dia> = { bf, sinter, coke, dri };
