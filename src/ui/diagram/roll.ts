// 압연·후처리 단면도와 원리 그림
import { FAMILY } from '../../sim/materials';
import { CRM_WIN, HSM_WIN, PLATE_WIN } from '../../sim/recipes';
import type { FlatFamily } from '../../sim/types';
import { COL, cl, fmt, heat, lerp, rnd } from './draw';
import type { Dia, G, P } from './draw';

/** 4단 압연기 한 대 */
function stand(g: G, x: number, y: number, s: number, gap: number, spin: number) {
  const wr = 9 * s;
  const br = 19 * s;
  g.rect(x - 15 * s, y - gap - wr * 2 - br * 2 - 7, 30 * s, 2 * (gap + wr * 2 + br * 2 + 7), null, '#51616d', 3 * s);
  for (const d of [-1, 1]) {
    const by = y + d * (gap + wr * 2 + br);
    const wy = y + d * (gap + wr);
    g.circle(x, by, br, COL.steelD, COL.steel, 1.6);
    g.circle(x, wy, wr, '#c4ccd2', '#3c4852', 1.4);
    for (const [cy, r, k] of [
      [by, br, 0.5],
      [wy, wr, 1],
    ] as const) {
      const a = g.t * spin * k * (cy === wy ? d : -d);
      g.line([[x, cy], [x + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8]], cy === wy ? '#5d6a75' : '#a9b5be', 1.6);
    }
  }
}
/** 회전 이송 롤 */
function table(g: G, x0: number, x1: number, y: number, step = 14) {
  for (let x = x0; x <= x1; x += step) g.circle(x, y, 3.6, COL.steelD, COL.steel, 1);
}
/** 결정립: 가로 늘임 배율 sx, 크기 r */
function grains(g: G, x: number, y: number, w: number, h: number, r: number, sx: number, color: string, seed = 0, edge = '#2b353d') {
  g.clip(`M${x} ${y}h${w}v${h}h${-w}z`, () => {
    g.rect(x, y, w, h, edge);
    const px = r * 1.75 * sx;
    const py = (r * 1.52) / Math.sqrt(sx);
    let k = seed;
    for (let j = -1; j * py < h + py; j++)
      for (let i = -1; i * px < w + px; i++) {
        k++;
        const cx = x + (i + (j % 2 ? 0.5 : 0)) * px;
        const cy = y + j * py;
        const pts: P[] = [];
        for (let a = 0; a < 6; a++) {
          const an = (a / 6) * Math.PI * 2 + Math.PI / 6;
          const q = 0.94 + (rnd(k * 7 + a) - 0.5) * 0.2;
          pts.push([cx + Math.cos(an) * r * sx * q, cy + (Math.sin(an) * r * q) / Math.sqrt(sx)]);
        }
        g.poly(pts, color, edge, 1.3);
        const c = g.c;
        c.globalAlpha = rnd(k + 3) * 0.16;
        g.poly(pts, rnd(k) > 0.5 ? '#fff' : '#000');
        c.globalAlpha = 1;
      }
  });
  g.rect(x, y, w, h, null, COL.line, 1.2);
}

const flat = (f: string): FlatFamily => (f === 'RB' ? 'CQ' : (f as FlatFamily));

// ───────────────────────── 열연 ─────────────────────────
const hsm: Dia = {
  name: '열간압연 라인',
  note: '두께 250mm 슬래브가 1km 안팎의 라인을 지나 몇 mm 코일이 됩니다. 두께는 압연기가, 재질은 온도가 정합니다. 아래 그래프의 초록 띠에 맞추세요.',
  parts: [
    ['가열로', '슬래브를 1,200℃ 안팎으로 달굽니다. 뜨거운 채로 넣으면(열편장입) 연료가 크게 줄어듭니다.'],
    ['조압연', '여러 번 눌러 두께 30~45mm의 바를 만듭니다. 높은 온도라 결정이 눌렸다가 다시 고르게 자랍니다(재결정).'],
    ['사상압연', '6~7대가 동시에 물고 잡아당기며 누릅니다. 마지막 스탠드를 나올 때 온도가 FDT입니다.'],
    ['런아웃 테이블', '물 커튼으로 급히 식힙니다. 오스테나이트가 페라이트 등으로 바뀌는 자리입니다.'],
    ['권취기', '감는 순간의 온도가 CT입니다. 코일은 며칠에 걸쳐 천천히 식으므로 석출물이 여기서 자랍니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const k = flat(v.fam);
    const W = HSM_WIN[k];
    const auto = v.up.has('l2');
    const fdt = auto ? (W.fdt[0] + W.fdt[1]) / 2 : (v.p[`fdt_${k}`] ?? 870);
    const ct = auto ? (W.ct[0] + W.ct[1]) / 2 : (v.p[`ct_${k}`] ?? 600);
    const rht = v.p.rht ?? 1210;
    const y = 122;
    g.rect(0, 178, 640, 6, COL.floor);
    // 가열로
    g.brick('M8 78H118V166H8Z M18 88H118V146H18Z');
    g.rect(18, 88, 100, 58, '#4a2a20');
    g.glow(66, 112, 70, '#ff8a2a', 0.7);
    for (let i = 0; i < 5; i++) {
      const x = 22 + ((i * 24 + t * 4) % 108);
      if (x < 104) g.rect(x, y - 9, 13, 18, heat(lerp(v.k.chargeT ?? 60, rht, cl((x - 18) / 84))), 'rgba(60,20,8,.7)', 1);
    }
    for (let i = 0; i < 4; i++) g.poly([[28 + i * 24, 88], [38 + i * 24, 88], [33 + i * 24, 100 + Math.sin(t * 17 + i) * 4]], '#ffd27a');
    // 띠
    table(g, 126, 236, y + 13);
    table(g, 428, 560, y + 7, 11);
    const seg: [number, number, number, number, number, number][] = [
      [118, 160, 9, 9, rht, rht - 40],
      [160, 200, 6.4, 6.4, rht - 70, rht - 100],
      [200, 250, 4.6, 4.4, 1080, 1030],
      [250, 412, 4.2, 1.5, 1020, fdt],
      [412, 566, 1.5, 1.5, fdt, ct],
    ];
    for (const [a, b, h1, h2, T1, T2] of seg) {
      const c = g.c;
      c.fillStyle = g.grad(a, 0, b, 0, [
        [0, heat(T1)],
        [0.5, heat((T1 + T2) / 2)],
        [1, heat(T2)],
      ]) as never;
      c.beginPath();
      c.moveTo(a, y - h1);
      c.lineTo(b, y - h2);
      c.lineTo(b, y + h2);
      c.lineTo(a, y + h1);
      c.fill();
    }
    stand(g, 158, y, 1, 6, 3);
    stand(g, 201, y, 1, 5, 4);
    for (let i = 0; i < 7; i++) stand(g, 258 + i * 25, y, 0.63, 3.6 - i * 0.34, 5 + i * 1.6);
    // 냉각
    const wet = cl((fdt - ct) / 420);
    for (let i = 0; i < 11; i++) {
      const x = 440 + i * 11;
      g.rect(x - 2, 82, 5, 9, COL.steel);
      if (i / 11 < wet + 0.12) g.flow([[x, 90], [x, y - 3]], COL.water, 90, 8, 1.9);
    }
    g.rect(434, 76, 126, 7, COL.steelD, COL.steel, 1);
    // 권취
    const r = 13 + ((t * 2.2) % 14);
    g.path(`M560 ${y}Q592 ${y} 598 ${y + 20}`, null, heat(ct), 3);
    g.circle(598, y + 34, r, heat(ct, 1), '#3c2018', 1.5);
    for (let i = 5; i < r; i += 3.4) g.circle(598, y + 34, i, null, 'rgba(0,0,0,.35)', 1);
    g.mark(1, 66, 62);
    g.mark(2, 180, 48);
    g.mark(3, 333, 70);
    g.mark(4, 497, 60);
    g.mark(5, 622, 116);
    // 온도 그래프
    const gx = 58;
    const gw = 566;
    const gy = 214;
    const gh = 134;
    const Y = (T: number) => gy + gh - ((T - 400) / 900) * gh;
    const X = (x: number) => gx + ((x - 100) / 510) * gw;
    g.rect(gx, gy, gw, gh, '#17242e', COL.line, 1.2);
    for (const T of [500, 700, 900, 1100, 1300]) {
      g.line([[gx, Y(T)], [gx + gw, Y(T)]], 'rgba(255,255,255,.1)', 1);
      g.text(`${fmt(T)}`, gx - 6, Y(T), { size: 13.5, align: 'right', color: COL.text2 });
    }
    const xF = X(412);
    const xC = X(572);
    g.rect(xF - 22, Y(W.fdt[1]), 44, Y(W.fdt[0]) - Y(W.fdt[1]), 'rgba(10,172,35,.5)', '#58d07a', 1.4);
    g.rect(xC - 22, Y(W.ct[1]), 44, Y(W.ct[0]) - Y(W.ct[1]), 'rgba(10,172,35,.5)', '#58d07a', 1.4);
    const pts: P[] = [
      [X(100), Y(rht)],
      [X(130), Y(rht - 20)],
      [X(200), Y(1085)],
      [X(250), Y(1025)],
      [xF, Y(fdt)],
      [X(440), Y(fdt - 18)],
      [X(440 + 120 * Math.max(0.2, wet)), Y(ct + 6)],
      [xC, Y(ct)],
      [gx + gw, Y(ct - 8)],
    ];
    g.line(pts, '#ff9a55', 3);
    const okF = fdt >= W.fdt[0] && fdt <= W.fdt[1];
    const okC = ct >= W.ct[0] && ct <= W.ct[1];
    g.circle(xF, Y(fdt), 5.5, okF ? '#58d07a' : '#ff6a55', '#fff', 1.6);
    g.circle(xC, Y(ct), 5.5, okC ? '#58d07a' : '#ff6a55', '#fff', 1.6);
    g.text(`FDT ${fmt(fdt)}℃`, xF - 28, Y(fdt) + 17, { size: 15, bold: true, align: 'right', color: okF ? '#8fe6a6' : '#ff9b8a' });
    g.text(`CT ${fmt(ct)}℃`, xC - 28, Y(ct) + 19, { size: 15, bold: true, align: 'right', color: okC ? '#8fe6a6' : '#ff9b8a' });
    g.text(`${fmt(rht)}℃`, X(104), Y(rht) + 17, { size: 14.5, color: '#ffc99a' });
    g.text(`온도(℃), ${FAMILY[k].name} 기준`, gx + 8, gy + gh - 13, { size: 14.5, color: COL.text2 });
    g.text(`가열로 연료 ${fmt(v.k.reheat, 2)} GJ/t   장입온도 ${fmt(v.k.chargeT)}℃   재질 적중률 ${fmt(v.k[`mech_${k}`] ?? v.k.mechQ)}점`, 320, 376, { size: 15.5, align: 'center', color: COL.accent });
  },
};

// ───────────────────────── 후판 ─────────────────────────
const plate: Dia = {
  name: '후판 제어압연과 가속냉각',
  note: '같은 성분이라도 언제 누르고 얼마나 빨리 식히느냐에 따라 강도와 인성이 달라집니다. 합금을 덜 쓰고 강해지므로 용접도 쉬워집니다. 이것이 TMCP입니다.',
  parts: [
    ['가열', '필요 이상 달구면 결정립이 커집니다. TMCP에서는 온도를 낮게 잡습니다.'],
    ['재결정역 압연', '높은 온도에서 누르면 결정이 깨졌다가 고르게 다시 자랍니다.'],
    ['온도 대기', '재결정이 멈추는 온도(Tnr) 아래로 내려갈 때까지 기다립니다. 생산성을 깎는 시간입니다.'],
    ['미재결정역 압연', '결정이 납작하게 눌린 채 남습니다. 변태할 때 씨앗이 될 자리가 많아져 페라이트가 잘아집니다.'],
    ['가속냉각', '물로 빠르게 식혀 변태를 낮은 온도에서 일으킵니다. 베이나이트·침상 페라이트가 생깁니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const k = (['HS', 'LP', 'CQ'].includes(v.fam) ? v.fam : 'CQ') as 'CQ' | 'HS' | 'LP';
    const W = PLATE_WIN[k];
    const fdt = v.p[`fdt_${k}`] ?? 880;
    const acc = v.up.has('acc') ? (v.p[`acc_${k}`] ?? 0) : 0;
    const rht = v.p.rht ?? 1160;
    const y = 84;
    // 왕복 압연
    g.rect(0, 122, 640, 5, COL.floor);
    table(g, 60, 420, y + 13);
    const ph = (t * 0.32) % 2;
    const pos = ph < 1 ? ph : 2 - ph;
    const px = lerp(70, 262, pos);
    g.rect(px, y - 6, 128, 12, heat(980), 'rgba(80,24,8,.6)', 1);
    stand(g, 230, y, 0.82, 7, ph < 1 ? 4 : -4);
    g.arrow(ph < 1 ? [300, 26] : [160, 26], ph < 1 ? [350, 26] : [110, 26], COL.text2, 3);
    // 가속냉각 설비
    g.rect(440, 40, 140, 12, COL.steelD, COL.steel, 1.4);
    g.rect(440, 108, 140, 8, COL.steelD, COL.steel, 1.4);
    g.rect(430, y - 5, 160, 10, heat(acc > 0 ? 640 : 760), 'rgba(80,24,8,.6)', 1);
    if (acc > 0)
      for (let i = 0; i < 12; i++) {
        g.flow([[448 + i * 11, 52], [448 + i * 11, y - 7]], COL.water, 60 + acc * 3, 9, 2);
        g.flow([[448 + i * 11, 106], [448 + i * 11, y + 7]], COL.water, 60 + acc * 2, 9, 1.8);
      }
    g.text(v.up.has('acc') ? '가속냉각(ACC)' : '공랭(ACC 없음)', 510, 26, { size: 15, align: 'center', bold: true });
    // 온도-시간
    const gx = 54;
    const gy = 146;
    const gw = 396;
    const gh = 208;
    const Y = (T: number) => gy + gh - ((T - 350) / 900) * gh;
    g.rect(gx, gy, gw, gh, '#17242e', COL.line, 1.2);
    g.rect(gx, Y(960), gw, Y(770) - Y(960), 'rgba(106,76,226,.2)');
    g.line([[gx, Y(960)], [gx + gw, Y(960)]], '#b9a4ff', 1.3, [6, 4]);
    g.line([[gx, Y(770)], [gx + gw, Y(770)]], '#7fd0ff', 1.3, [6, 4]);
    g.text('재결정 정지온도 Tnr', gx + gw - 6, Y(960) - 10, { size: 13.5, align: 'right', color: '#cdbfff' });
    g.text('변태 시작 Ar₃', gx + gw - 6, Y(770) + 11, { size: 13.5, align: 'right', color: '#a5dcff' });
    const path: P[] = [[gx + 6, Y(rht)], [gx + 30, Y(rht - 20)]];
    let T = rht - 25;
    for (let i = 0; i < 4; i++) {
      path.push([gx + 38 + i * 15, Y(T)]);
      T -= 22;
      path.push([gx + 44 + i * 15, Y(T)]);
    }
    const p2: P[] = [...path];
    const xh = gx + 104;
    const hold = Math.max(fdt + 45, Math.min(T - 5, k === 'CQ' ? T : 930));
    p2.push([xh, Y(T)], [xh + 62, Y(hold)]);
    for (let i = 0; i < 4; i++) {
      p2.push([xh + 70 + i * 15, Y(lerp(hold, fdt, (i + 0.4) / 4))]);
      p2.push([xh + 78 + i * 15, Y(lerp(hold, fdt, (i + 1) / 4))]);
    }
    const xe = xh + 126;
    p2.push([xe, Y(fdt)]);
    g.line(p2, '#ff9a55', 2.8);
    for (let i = 0; i < 4; i++) {
      g.circle(gx + 44 + i * 15, Y(rht - 47 - i * 22), 4, '#ffd23f', '#16222b', 1);
      g.circle(xh + 78 + i * 15, Y(lerp(hold, fdt, (i + 1) / 4)), 4, '#ffd23f', '#16222b', 1);
    }
    // 냉각 곡선: 공랭과 가속냉각
    const cool = (rate: number): P[] => {
      const out: P[] = [];
      const stop = 520;
      for (let i = 0; i <= 40; i++) {
        const s = i * 4;
        const f = rate > 0 ? Math.max(stop - s * 0.25, fdt - s * (1.3 + rate * 0.42)) : fdt - s * 1.25 * Math.exp(-s / 520);
        if (xe + s < gx + gw) out.push([xe + s, Y(Math.max(360, f))]);
      }
      return out;
    };
    g.line(cool(0), acc > 0 ? 'rgba(255,154,85,.4)' : '#ff9a55', 2.4, acc > 0 ? [5, 4] : undefined);
    if (acc > 0) g.line(cool(acc), COL.water, 3);
    const ok = fdt >= W.fdt[0] && fdt <= W.fdt[1];
    g.circle(xe, Y(fdt), 6, ok ? '#58d07a' : '#ff6a55', '#fff', 1.6);
    g.text(`마무리 ${fmt(fdt)}℃`, xe - 4, Y(fdt) + 21, { size: 15, bold: true, align: 'right', color: ok ? '#8fe6a6' : '#ff9b8a' });
    g.text(`온도-시간, ${FAMILY[k].name} (목표 ${W.fdt[0]}~${W.fdt[1]}℃)`, gx + 8, gy + gh - 13, { size: 14, color: COL.text2 });
    for (const T2 of [400, 600, 800, 1000, 1200]) g.text(fmt(T2), gx - 6, Y(T2), { size: 13, align: 'right', color: COL.text2 });
    // 조직
    const fine = cl((960 - fdt) / 190) * 0.6 + cl(acc / 20) * 0.5;
    g.text('압연 직후', 512, 150, { size: 14.5, align: 'center' });
    grains(g, 462, 160, 100, 58, 12, 1 + cl((960 - fdt) / 200) * 1.7, '#c98a5a', 3);
    g.text('식은 뒤 조직', 512, 238, { size: 14.5, align: 'center' });
    grains(g, 462, 248, 100, 74, lerp(13, 4.4, cl(fine)), 1, '#aab6bf', 11);
    g.arrow([574, 190], [574, 286], COL.text2, 3);
    g.text('변태', 584, 238, { size: 14, color: COL.text2 });
    g.text(`냉각속도 ${acc > 0 ? `${fmt(acc)}℃/s` : '공랭'}`, 512, 338, { size: 14.5, align: 'center', color: COL.accent });
    g.text(`재질 적중률 ${fmt(v.k[`mech_${k}`] ?? v.k.mechQ)}점   가열로 연료 ${fmt(v.k.reheat, 2)} GJ/t`, 320, 380, { size: 15.5, align: 'center', color: COL.accent });
    g.mark(1, gx + 18, Y(rht) + 24);
    g.mark(2, gx + 92, Y(rht - 40));
    g.mark(3, xh + 40, Y((T + hold) / 2) - 17);
    g.mark(4, xh + 112, Y(hold) - 14);
    g.mark(5, Math.min(gx + gw - 60, xe + 58), acc > 0 ? Y(480) : Y(fdt - 90) - 4);
  },
};

// ───────────────────────── 냉연 ─────────────────────────
const crm: Dia = {
  name: '냉간압연과 소둔',
  note: '상온에서 누르면 매끈하고 얇아지지만 딱딱해집니다. 다시 가열해 새 결정을 만들어야(재결정) 자동차 문짝처럼 깊게 찍어 낼 수 있습니다.',
  parts: [
    ['산세', '열연 때 생긴 산화 스케일을 염산으로 녹입니다. 남으면 표면 흠이 됩니다.'],
    ['연속 냉간압연', '4~6대가 줄지어 누릅니다. 결정이 길게 늘어나고 전위가 쌓여 딱딱해집니다.'],
    ['소둔', '재결정온도 위로 가열하면 변형되지 않은 새 결정이 자라 부드러워집니다.'],
    ['조질압연과 권취', '1% 안팎만 살짝 눌러 항복점 연신을 없애고 표면을 다듬습니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const k = v.fam === 'IF' ? 'IF' : 'CQ';
    const W = CRM_WIN[k];
    const red = v.p[`red_${k}`] ?? 65;
    const ann = v.p[`ann_${k}`] ?? 730;
    const y = 112;
    const h0 = 5.4;
    const h1 = h0 * (1 - red / 100);
    g.rect(0, 186, 640, 5, COL.floor);
    // 되감기, 산세
    g.circle(26, y + 22, 22, '#8b7f78', '#3c2a24', 1.5);
    for (let i = 6; i < 22; i += 4) g.circle(26, y + 22, i, null, 'rgba(0,0,0,.35)', 1);
    g.line([[26, y], [70, y], [80, y + 18], [150, y + 18], [160, y], [196, y]], '#8d6f62', 5.4);
    g.rect(72, y + 6, 86, 34, 'rgba(188,222,120,.4)', COL.steel, 1.6);
    for (let i = 0; i < 14; i++) g.circle(78 + rnd(i) * 74, y + 36 - ((t * 16 + rnd(i + 4) * 26) % 26), 1.8, 'rgba(240,255,210,.8)');
    // 압연기
    for (let i = 0; i < 5; i++) {
      const a = lerp(h0, h1, i / 5);
      const b = lerp(h0, h1, (i + 1) / 5);
      const x = 212 + i * 36;
      g.poly([[x - 18, y - a], [x + 18, y - b], [x + 18, y + b], [x - 18, y + a]], '#c3ccd3');
      stand(g, x, y, 0.9, b, 5 + i * 3);
    }
    // 소둔로: 위아래로 오가며 가열
    g.brick('M404 48H536V178H404Z M412 56H528V170H412Z');
    g.rect(412, 56, 116, 114, '#3b2620');
    g.glow(470, 112, 80, '#ff8a2a', 0.5);
    const loop: P[] = [[374, y], [412, y]];
    for (let i = 0; i < 5; i++) loop.push([424 + i * 23, i % 2 ? 162 : 66], [424 + i * 23, i % 2 ? 66 : 162]);
    loop.push([536, 66], [548, y], [586, y]);
    g.line(loop, heat(ann), 3);
    g.flow(loop, 'rgba(255,255,255,.7)', 60, 22, 1.8);
    for (let i = 0; i < 5; i++) for (const yy of [64, 164]) g.circle(424 + i * 23, yy, 4, COL.steel, '#3c4852', 1);
    stand(g, 566, y, 0.8, h1, 14);
    const r = 14 + ((t * 2) % 12);
    g.circle(606, y + 26, r, '#c3ccd3', '#3c4852', 1.4);
    for (let i = 5; i < r; i += 4) g.circle(606, y + 26, i, null, 'rgba(0,0,0,.25)', 1);
    g.line([[586, y], [606, y + 26 - r]], '#c3ccd3', 3);
    g.mark(1, 114, y - 12);
    g.mark(2, 284, 40);
    g.mark(3, 470, 34);
    g.mark(4, 598, 74);
    // 조직 변화
    const okR = red >= W.red[0] && red <= W.red[1];
    const rex = cl((ann - (k === 'IF' ? 740 : 640)) / 60);
    const over = cl((ann - W.ann[1]) / 60);
    const by = 226;
    g.text('열연 조직', 98, by - 14, { size: 15, align: 'center' });
    grains(g, 28, by, 140, 92, 12, 1, '#aab6bf', 5);
    g.text(`압하 ${fmt(red)}%`, 320, by - 14, { size: 15, align: 'center', color: okR ? '#8fe6a6' : '#ff9b8a', bold: true });
    grains(g, 250, by, 140, 92, 12, 1 + (red / 100) * 3.4, '#93a1ad', 9);
    g.text(`소둔 ${fmt(ann)}℃`, 542, by - 14, { size: 15, align: 'center', color: ann >= W.ann[0] && ann <= W.ann[1] ? '#8fe6a6' : '#ff9b8a', bold: true });
    if (rex > 0.98) grains(g, 472, by, 140, 92, lerp(11, 19, over), 1, '#b9c5cd', 21);
    else {
      // 덜 재결정된 조직: 늘어난 결정과 새 결정이 섞인다
      grains(g, 472, by, 140, 92, 12, 1 + (red / 100) * 3.4, '#93a1ad', 9);
      for (let i = 0; i < 34 * rex; i++) g.circle(478 + rnd(i) * 128, by + 6 + rnd(i + 8) * 80, 7, '#dbe4ea', '#2b353d', 1.2);
    }
    g.arrow([176, by + 46], [242, by + 46], COL.text2, 3);
    g.arrow([398, by + 46], [464, by + 46], COL.text2, 3);
    g.text('딱딱해짐', 320, by + 108, { size: 14.5, align: 'center', color: COL.text2 });
    g.text(rex < 0.98 ? '재결정이 덜 끝남' : over > 0.2 ? '결정립이 너무 큼' : '부드러워짐', 542, by + 108, { size: 14.5, align: 'center', color: COL.text2 });
    g.text(`${FAMILY[k].name} 권장: 압하율 ${W.red[0]}~${W.red[1]}%, 소둔 ${W.ann[0]}~${W.ann[1]}℃   재질 적중률 ${fmt(v.k[`mech_${k}`] ?? v.k.mechQ)}점`, 320, 374, { size: 15, align: 'center', color: COL.accent });
  },
};

// ───────────────────────── 도금 ─────────────────────────
const cgl: Dia = {
  name: '용융아연도금 단면',
  note: '아연은 철보다 먼저 녹슬어 철을 지킵니다(희생방식). 흠집이 나도 옆의 아연이 대신 부식되는 것이 페인트와 다른 점입니다.',
  parts: [
    ['소둔로 출측', '환원 분위기에서 표면 산화막을 없애고 도금욕 온도 가까이로 맞춥니다.'],
    ['스나우트', '공기와 닿지 않게 강판을 욕 속으로 이끄는 통로입니다.'],
    ['도금욕', '460℃ 안팎의 녹은 아연입니다. 알루미늄을 0.2% 안팎 넣어 두꺼운 합금층이 생기지 않게 합니다.'],
    ['에어나이프', '공기나 질소를 뿜어 묻은 아연을 깎아 냅니다. 압력과 거리로 부착량을 맞춥니다.'],
    ['합금화로', '다시 500℃ 안팎으로 가열해 아연과 철을 섞습니다(GA). 용접과 도장이 잘됩니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const pot = v.p.pot ?? 460;
    const coat = v.p.coat ?? 140;
    const ga = v.up.has('ga');
    g.rect(0, 384, 640, 16, COL.floor);
    // 소둔로
    g.brick('M10 60H120V230H10Z M20 70H110V220H20Z');
    g.rect(20, 70, 90, 150, '#3b2620');
    g.glow(66, 150, 70, '#ff8a2a', 0.55);
    // 욕
    g.brick('M130 262H372V372H130Z M144 262H358V356H144Z');
    g.rect(144, 276, 214, 80, '#aebac3');
    for (let i = 0; i < 20; i++) g.rect(150 + rnd(i) * 196, 280 + rnd(i + 8) * 70, 16 + rnd(i) * 20, 1.4, `rgba(255,255,255,${0.2 + 0.25 * Math.sin(t * 2 + i)})`);
    if (pot > 467) for (let i = 0; i < 26; i++) g.circle(150 + rnd(i) * 200, 340 + rnd(i + 5) * 14, 2.6, '#5d6a75');
    const strip: P[] = [[34, 80], [34, 210], [58, 210], [58, 80], [84, 80], [84, 190], [128, 206], [222, 318]];
    // 스나우트
    g.poly([[108, 184], [116, 170], [206, 268], [206, 290], [190, 290]], COL.steelD, COL.steel, 1.6);
    g.line(strip, heat(700), 3.4);
    g.line([[128, 206], [216, 312]], '#d0d7dc', 3.4);
    // 싱크롤
    g.circle(238, 322, 21, '#7b8893', '#3c4852', 2);
    g.line([[238, 322], [238 + Math.cos(-t * 3) * 17, 322 + Math.sin(-t * 3) * 17]], '#3c4852', 2);
    g.circle(270, 292, 6, '#7b8893', '#3c4852', 1.4);
    const up: P[] = [[238, 343], [259, 322], [262, 292], [262, 30], [420, 30], [420, 150]];
    g.path('M222 336Q238 350 253 336', null, '#e4eaee', 3.4);
    g.line([[259, 322], [262, 292], [262, 238]], '#e4eaee', 7);
    g.line([[262, 238], [262, 30], [420, 30], [420, 170]], ga ? '#a9b2b8' : '#e4eaee', 4.4);
    g.flow(up, 'rgba(90,110,125,.75)', 60, 20, 1.8);
    for (const [x, y] of [
      [270, 30],
      [412, 30],
    ] as P[])
      g.circle(x, y + 9, 9, COL.steel, '#3c4852', 1.6);
    // 에어나이프
    for (const s of [-1, 1]) {
      g.poly([[262 + s * 44, 226], [262 + s * 44, 246], [262 + s * 14, 238], [262 + s * 14, 235]], COL.copper, '#5b3a20', 1.4);
      g.flow([[262 + s * 14, 236], [262 + s * 4, 236]], '#dff3ff', 60, 5, 1.8);
      for (let i = 0; i < 4; i++) g.circle(262 + s * (6 + rnd(i) * 4), 242 + ((t * 40 + i * 9) % 32), 1.6, '#e4eaee');
    }
    // 합금화로
    if (ga) {
      g.brick('M232 90H292V190H232Z M246 90H278V190H246Z');
      g.glow(262, 140, 44, '#ff9a3a', 0.65);
    } else g.rect(238, 96, 48, 88, null, COL.line, 1.4);
    g.text(ga ? '합금화 처리' : '합금화로 없음', 300, 142, { size: 14.5, color: ga ? COL.text : COL.text2 });
    g.circle(420, 196, 24, '#dfe5e9', '#3c4852', 1.6);
    for (let i = 6; i < 24; i += 4) g.circle(420, 196, i, null, 'rgba(0,0,0,.25)', 1);
    g.mark(1, 66, 44);
    g.mark(2, 150, 210, [162, 234]);
    g.mark(3, 318, 306);
    g.mark(4, 326, 238, [302, 238]);
    g.mark(5, 214, 140, [234, 140]);
    // 피막 단면
    const px = 470;
    const py = 86;
    g.text('한쪽 면 피막 단면', px + 74, py - 14, { size: 15, align: 'center', bold: true });
    g.rect(px, py, 148, 118, '#13202a', COL.line, 1.2);
    const um = coat / 2 / 7.14; // 한쪽 면 두께 ㎛
    const th = cl(um / 22) * 74;
    g.rect(px + 1, py + 84, 146, 33, '#76848f');
    g.text('강판', px + 10, py + 101, { size: 14 });
    if (ga) {
      grains(g, px + 1, py + 84 - th, 146, th, 5, 1, '#9aa39a', 4);
      g.text('Zn-Fe 합금', px + 10, py + 84 - th / 2, { size: 14 });
    } else {
      g.rect(px + 1, py + 84 - th, 146, th, '#dbe4ea');
      g.rect(px + 1, py + 80, 146, 4, '#8f7f55');
      if (th > 20) g.text('Zn', px + 10, py + 80 - th / 2 + 2, { size: 14, color: '#22303a', halo: false });
    }
    g.text(`${fmt(um, 1)}㎛`, px + 140, py + 84 - th - 11, { size: 15, bold: true, align: 'right', color: COL.accent });
    g.tag(470, 222, '도금욕 온도', `${fmt(pot)}℃`, { w: 148, bad: pot < 453 || pot > 467 });
    g.tag(470, 270, '부착량(양면)', `${fmt(coat)} g/㎡`, { w: 148 });
    g.tag(470, 318, '아연 원단위', `${fmt(v.k.znKg, 1)} kg/t`, { w: 148 });
  },
};

// ───────────────────────── 철근 ─────────────────────────
const barmill: Dia = {
  name: '철근압연과 템프코어',
  note: '합금을 더 넣지 않고 물로 겉만 급히 식혀 강도를 냅니다. 속에 남은 열이 다시 배어 나와 겉을 뜨임하므로 강하면서도 잘 구부러집니다.',
  parts: [
    ['가열로', '빌릿을 다시 달굽니다. 연주기에서 바로 가져오면 연료를 절반 가까이 줄입니다.'],
    ['연속 압연', '수평·수직 롤을 번갈아 지나며 사각에서 타원, 원으로 바뀝니다. 마지막 롤이 마디를 새깁니다.'],
    ['수냉관(템프코어)', '1초 남짓 고압수를 뿌립니다. 표면만 마르텐사이트로 바뀝니다.'],
    ['냉각대', '속의 열로 표면이 600℃ 안팎까지 되데워져 소려(뜨임) 마르텐사이트가 됩니다.'],
  ],
  draw(g, v) {
    const { t } = g;
    const q = v.p.quench ?? 50;
    const rht = v.p.rht ?? 1100;
    const y = 96;
    g.rect(0, 150, 640, 5, COL.floor);
    g.brick('M8 56H100V138H8Z M18 66H100V120H18Z');
    g.rect(18, 66, 82, 54, '#4a2a20');
    g.glow(60, 92, 60, '#ff8a2a', 0.7);
    for (let i = 0; i < 4; i++) {
      const x = 22 + ((i * 22 + t * 4) % 84);
      if (x < 88) g.rect(x, y - 6, 12, 12, heat(lerp(v.k.chargeT ?? 60, rht, cl((x - 18) / 70))), 'rgba(60,20,8,.7)', 1);
    }
    g.poly([[100, y - 6], [368, y - 2.4], [368, y + 2.4], [100, y + 6]], heat(1060));
    for (let i = 0; i < 9; i++) {
      const x = 128 + i * 28;
      const h = 6 - i * 0.42;
      if (i % 2) {
        // 수직 롤(위에서 본 단면을 옆으로 눕혀 표현)
        g.rect(x - 6, y - 22, 12, 44, '#aeb8c0', '#3c4852', 1.4, 3);
        g.line([[x, y - 22], [x, y + 22]], '#5d6a75', 1.4, [5, 4], -t * 30);
      } else
        for (const s of [-1, 1]) {
          g.circle(x, y + s * (h + 13), 13, '#c4ccd2', '#3c4852', 1.5);
          const a = t * (4 + i) * s;
          g.line([[x, y + s * (h + 13)], [x + Math.cos(a) * 10, y + s * (h + 13) + Math.sin(a) * 10]], '#5d6a75', 1.6);
        }
    }
    // 수냉관
    g.rect(376, y - 17, 92, 34, 'rgba(99,188,236,.35)', COL.water, 1.6, 4);
    g.line([[368, y], [470, y]], heat(960), 5);
    for (let i = 0; i < 8; i++)
      for (const s of [-1, 1]) g.flow([[386 + i * 11, y + s * 26], [386 + i * 11, y + s * 4]], COL.water, 30 + q, 8, 1.4 + q / 60);
    g.line([[470, y], [500, y]], heat(740), 5);
    // 냉각대
    for (let i = 0; i < 8; i++) {
      const T = 690 - i * 75;
      g.line([[508 + i * 14, y - 26], [508 + i * 14, y + 26]], T > 480 ? heat(T) : '#7e8891', 5);
    }
    g.mark(1, 54, 40);
    g.mark(2, 240, 44);
    g.mark(3, 422, 48);
    g.mark(4, 560, 48);
    // 단면
    const cx = 116;
    const cy = 266;
    const R = 66;
    // 표면이 Ms(약 350℃) 아래로 내려가야 마르텐사이트 층이 생긴다
    const Tmin = q < 50 ? 950 - 650 * (q / 50) ** 0.6 : 300 - (q - 50) * 3;
    const ring = R * (0.05 + 0.24 * cl(q / 100)) * cl((400 - Tmin) / 60);
    g.text('철근 단면 조직', cx, 184, { size: 15, align: 'center', bold: true });
    g.circle(cx, cy, R, '#5b4a94', '#2b353d', 2);
    g.circle(cx, cy, R - ring, '#8f8fb8', '#2b353d', 1);
    g.circle(cx, cy, R - ring - 6, '#b9c5cd', '#2b353d', 1);
    for (let i = 0; i < 70; i++) {
      const a = rnd(i) * 6.28;
      const r = Math.sqrt(rnd(i + 9)) * (R - ring - 10);
      g.circle(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3 + rnd(i + 4) * 2, i % 3 ? '#d5dde2' : '#7d8992');
    }
    g.line([[cx + R - ring / 2, cy - 8], [cx + R + 26, cy - 34]], COL.text, 1.4);
    g.text(ring > 1 ? '소려 마르텐사이트' : '마르텐사이트 없음', cx + R + 30, cy - 38, { size: 14.5 });
    g.line([[cx + 14, cy + 20], [cx + R + 26, cy + 34]], COL.text, 1.4);
    g.text('페라이트·펄라이트', cx + R + 30, cy + 36, { size: 14.5 });
    // 표면·중심 온도
    const gx = 372;
    const gy = 194;
    const gw = 248;
    const gh = 130;
    const surf = (u: number) => {
      const m = Tmin;
      if (u < 0.12) return 950;
      if (u < 0.34) return lerp(950, m, 1 - (1 - (u - 0.12) / 0.22) ** 2);
      const eq = 690 - q * 1.3;
      return u < 0.6 ? lerp(m, eq, 1 - (1 - (u - 0.34) / 0.26) ** 2.4) : eq - (u - 0.6) * 230;
    };
    const core = (u: number) => (u < 0.12 ? 960 : u < 0.6 ? lerp(960, 700 - q * 1.3, ((u - 0.12) / 0.48) ** 1.2) : 700 - q * 1.3 - (u - 0.6) * 230);
    g.plot(gx, gy, gw, gh, {
      title: '표면과 중심의 온도',
      xl: '시간',
      curves: [
        { f: (u) => core(u) / 1050, color: '#ff9a55', name: '중심' },
        { f: (u) => surf(u) / 1050, color: '#7fd0ff' },
        { f: () => 350 / 1050, color: '#b9a4ff', dash: [5, 4], lw: 1.3 },
      ],
      at: (t * 0.14) % 1.1,
    });
    g.text('표면', gx + 66, gy + gh * 0.72, { size: 14, color: '#7fd0ff', align: 'right' });
    g.text('Ms', gx + gw - 6, gy + gh - (350 / 1050) * (gh - 6) - 13, { size: 13.5, color: '#cdbfff', align: 'right' });
    g.text(`수냉강도 ${fmt(q)}%   재질 적중률 ${fmt(v.k.mechQ)}점   가열로 연료 ${fmt(v.k.reheat, 2)} GJ/t`, 320, 376, { size: 15.5, align: 'center', color: COL.accent });
  },
};

// ───────────────────────── 압연 원리 ─────────────────────────
const bite: Dia = {
  name: '롤 틈에서 일어나는 일',
  note: '롤과 판 사이 마찰이 판을 끌고 들어갑니다. 판은 눌리며 빨라지므로 입구에서는 롤보다 느리고 출구에서는 빠릅니다. 속도가 같은 지점이 중립점입니다.',
  parts: [
    ['입측', '두꺼운 판이 롤보다 느리게 들어갑니다. 마찰력이 앞으로 당깁니다.'],
    ['중립점', '판과 롤의 속도가 같은 자리입니다. 압력이 가장 높아 마찰언덕의 꼭대기가 됩니다.'],
    ['출측', '얇아진 판이 롤보다 조금 빠르게 나갑니다(선진). 마찰력은 뒤로 당깁니다.'],
    ['접촉호', '길이 L ≈ √(RΔh). 롤이 클수록, 많이 누를수록 길어지고 하중도 커집니다.'],
  ],
  draw(g) {
    const { t } = g;
    const cx = 320;
    const y = 178;
    const R = 176;
    const h1 = 44;
    const h2 = 20;
    const gapY = h2;
    const ang = Math.acos(1 - (h1 - h2) / R);
    const xi = cx - R * Math.sin(ang);
    const roll = (s: number) => {
      const cy = y + s * (gapY + R);
      g.circle(cx, cy, R, '#7b8893', '#3c4852', 3);
      g.circle(cx, cy, R - 10, null, '#93a1ac', 2);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + t * 0.5 * -s;
        g.line([[cx + Math.cos(a) * (R - 16), cy + Math.sin(a) * (R - 16)], [cx + Math.cos(a) * (R - 40), cy + Math.sin(a) * (R - 40)]], '#5d6a75', 4);
      }
    };
    g.clip('M0 0H640V296H0Z', () => {
      roll(-1);
      roll(1);
      const top: P[] = [[0, y - h1]];
      const bot: P[] = [[0, y + h1]];
      for (let i = 0; i <= 24; i++) {
        const a = ang * (1 - i / 24);
        const hh = gapY + R * (1 - Math.cos(a));
        top.push([cx - R * Math.sin(a), y - hh]);
        bot.push([cx - R * Math.sin(a), y + hh]);
      }
      top.push([640, y - h2]);
      bot.push([640, y + h2]);
      g.poly([...top, ...bot.reverse()], '#e08a3a', '#7a3a12', 1.5);
      // 함께 늘어나는 격자
      const vel = (x: number) => (x < xi ? 1 : x > cx ? h1 / h2 : h1 / (gapY + R * (1 - Math.cos(Math.asin((cx - x) / R)))));
      const pos: number[] = [];
      let x = -40;
      let guard = 0;
      while (x < 660 && guard++ < 60) {
        pos.push(x);
        x += 24 * vel(x);
      }
      const ph = (t * 0.9) % 1;
      for (let i = 0; i < pos.length - 1; i++) {
        const xx = lerp(pos[i], pos[i + 1], ph);
        const hh = xx < xi ? h1 : xx > cx ? h2 : gapY + R * (1 - Math.cos(Math.asin((cx - xx) / R)));
        g.line([[xx, y - hh + 1], [xx, y + hh - 1]], 'rgba(90,36,10,.55)', 1.6);
      }
    });
    const xn = lerp(xi, cx, 0.66);
    // 마찰 방향
    g.arrow([xi + 6, y - h1 - 2], [xi + 40, y - h1 + 10], '#ffffff', 3, 10);
    g.arrow([cx + 6, y - h2 - 5], [cx - 20, y - h2 - 5], '#ffffff', 3, 10);
    g.line([[xn, y - 62], [xn, y + 62]], '#ffd23f', 2, [5, 4]);
    // 압력 분포(마찰언덕)
    g.rect(120, 304, 400, 78, '#17242e', COL.line, 1.2);
    const pr: P[] = [];
    for (let i = 0; i <= 50; i++) {
      const u = i / 50;
      const un = 0.66;
      const p = u < un ? Math.exp((u / un) * 0.95) : Math.exp(((1 - u) / (1 - un)) * 0.95);
      pr.push([180 + u * 280, 378 - ((p - 0.2) / 2.5) * 66]);
    }
    g.poly([[180, 380], ...pr, [460, 380]], 'rgba(255,154,85,.4)', '#ff9a55', 2);
    g.text('접촉압력(마찰언덕)', 128, 317, { size: 14.5, color: COL.text2 });
    g.mark(1, 60, y);
    g.mark(2, xn, y - 76);
    g.mark(3, 570, y);
    g.mark(4, cx + 84, 262, [cx - 6, y + h2 + 4]);
  },
};

// ───────────────────────── 철-탄소 상태도 ─────────────────────────
const fec: Dia = {
  name: '철-탄소 상태도',
  note: '강을 다루는 온도는 모두 이 그림에서 나옵니다. 탄소가 적으면 강, 2%를 넘으면 주철입니다. 값은 교과서의 대표값입니다.',
  parts: [
    ['용선', '고로에서 나온 쇳물은 탄소 4~4.5%로 공정점 근처입니다. 1,150℃에서도 녹아 있어 다루기 쉽지만 굳으면 깨지기 쉽습니다.'],
    ['용강', '탄소를 줄일수록 녹는 온도가 올라갑니다. 제강 온도가 1,600℃를 넘어야 하는 까닭입니다.'],
    ['오스테나이트(γ)', '열간압연을 하는 영역입니다. 무르고 잘 늘어나며 탄소를 많이 녹입니다.'],
    ['페라이트(α)', '상온의 철입니다. 부드럽고 탄소를 거의 녹이지 못해 남는 탄소가 시멘타이트(Fe₃C)로 나옵니다.'],
    ['공석점', '0.77% C, 727℃. 천천히 식히면 얇은 층이 번갈아 쌓인 펄라이트가 됩니다. 빨리 식히면 마르텐사이트가 됩니다.'],
  ],
  draw(g) {
    const { t } = g;
    const gx = 74;
    const gy = 22;
    const gw = 540;
    const gh = 326;
    const X = (c: number) => gx + (c / 5) * gw;
    const Y = (T: number) => gy + gh - ((T - 500) / 1100) * gh;
    g.rect(gx, gy, gw, gh, '#17242e', COL.line, 1.2);
    // 상 영역
    g.poly([[X(0), Y(1538)], [X(0), gy], [X(5), gy], [X(5), Y(1320)], [X(4.3), Y(1148)], [X(3), Y(1290)], [X(1.6), Y(1420)], [X(0.53), Y(1495)]], 'rgba(255,190,90,.32)');
    g.poly([[X(0), Y(1394)], [X(0.17), Y(1495)], [X(0.8), Y(1370)], [X(1.5), Y(1255)], [X(2.11), Y(1148)], [X(1.5), Y(965)], [X(0.77), Y(727)], [X(0.4), Y(800)], [X(0), Y(912)]], 'rgba(244,114,48,.34)');
    g.poly([[X(0), Y(912)], [X(0.022), Y(727)], [X(0), Y(500)]], '#7fd0ff', '#7fd0ff', 3);
    const L = '#e8eef2';
    g.line([[X(0), Y(1538)], [X(0.53), Y(1495)], [X(1.6), Y(1420)], [X(3), Y(1290)], [X(4.3), Y(1148)], [X(5), Y(1320)]], L, 2.2);
    g.line([[X(0.17), Y(1495)], [X(0.8), Y(1370)], [X(1.5), Y(1255)], [X(2.11), Y(1148)]], L, 2);
    g.line([[X(2.11), Y(1148)], [X(5), Y(1148)]], L, 2);
    g.line([[X(0), Y(912)], [X(0.4), Y(800)], [X(0.77), Y(727)], [X(1.5), Y(965)], [X(2.11), Y(1148)]], L, 2);
    g.line([[X(0.022), Y(727)], [X(5), Y(727)]], L, 2);
    g.line([[X(0.1), Y(1495)], [X(0.53), Y(1495)]], L, 1.6);
    g.line([[X(0), Y(1394)], [X(0.17), Y(1495)]], L, 1.6);
    for (const T of [600, 800, 1000, 1200, 1400, 1600]) if (T < 1600) g.text(fmt(T), gx - 7, Y(T), { size: 13.5, align: 'right', color: COL.text2 });
    g.text('℃', gx - 7, gy + 4, { size: 13.5, align: 'right', color: COL.text2 });
    for (let c = 0; c <= 5; c++) g.text(`${c}`, X(c), gy + gh + 13, { size: 13.5, align: 'center', color: COL.text2 });
    g.text('탄소 %', gx + gw / 2, gy + gh + 32, { size: 14.5, align: 'center', color: COL.text2 });
    g.text('액체', X(2.7), Y(1480), { size: 17, bold: true, align: 'center' });
    g.text('γ + 액체', X(2.1), Y(1262), { size: 14.5, align: 'center' });
    g.text('γ + Fe₃C', X(3), Y(930), { size: 15, align: 'center' });
    g.text('α + Fe₃C (펄라이트 포함)', X(2.6), Y(610), { size: 15, align: 'center' });
    g.text('1,148℃', X(4.96), Y(1148) + 12, { size: 13.5, align: 'right', color: COL.text2 });
    g.text('727℃', X(4.96), Y(727) + 12, { size: 13.5, align: 'right', color: COL.text2 });
    // 취련 경로와 냉각 경로
    const k = (t * 0.12) % 1;
    const path: P[] = [[X(4.3), Y(1350)], [X(3), Y(1430)], [X(1.4), Y(1540)], [X(0.12), Y(1585)]];
    g.line(path, '#ffd23f', 2, [6, 4], -t * 18);
    const i = Math.min(2, Math.floor(k * 3));
    const u = k * 3 - i;
    g.circle(lerp(path[i][0], path[i + 1][0], u), lerp(path[i][1], path[i + 1][1], u), 5.5, '#ffd23f', '#16222b', 1.5);
    g.text('전로 취련', X(2.35), Y(1545), { size: 14.5, color: '#ffd23f', align: 'center' });
    g.mark(1, X(4.3), Y(1350));
    g.mark(2, X(0.35), Y(1566));
    g.mark(3, X(0.62), Y(1120));
    g.mark(4, X(0.34), Y(640), [X(0.02), Y(690)]);
    g.mark(5, X(1.12), Y(680), [X(0.77), Y(727)]);
  },
};

// ───────────────────────── 부생가스 ─────────────────────────
const energy: Dia = {
  name: '부생가스와 전력 흐름',
  note: '일관제철소는 태우고 남은 가스를 다시 연료로 씁니다. 숫자는 지금 우리 공장의 하루 열량(TJ)입니다. 남는 가스를 발전소로 보내지 못하면 태워 버려야 합니다.',
  parts: [
    ['고로가스 BFG', '양은 가장 많지만 열량이 낮습니다(약 3.4MJ/Nm³). 열풍로와 코크스로에서 먼저 씁니다.'],
    ['코크스로가스 COG', '수소와 메탄이 많아 열량이 높습니다(약 18MJ/Nm³). 가열로에 알맞습니다.'],
    ['전로가스 LDG', 'CO가 주성분입니다(약 8~9MJ/Nm³). 회수 설비가 있어야 모을 수 있습니다.'],
    ['발전소', '쓰고 남은 가스로 증기를 만들어 전기를 얻습니다.'],
    ['방산', '쓸 곳이 없는 가스는 안전을 위해 태웁니다. 연료비를 태우는 셈입니다.'],
  ],
  draw(g, v) {
    const e = v.sim.s.en;
    const TJ = (x: number) => x / 1000;
    const ngUse = TJ(e.ng);
    const src: [string, number, string, number][] = [
      ['BFG', TJ(e.bfg), '#7f93a3', 60],
      ['COG', TJ(e.cog), '#e0b050', 150],
      ['LDG', TJ(e.ldg), '#f08a4a', 232],
      ['천연가스', ngUse, '#63bcec', 300],
    ];
    const need = TJ(e.low + e.high);
    const tot = Math.max(1, src.reduce((a, s) => a + s[1], 0));
    const W = (x: number) => (x > 0.01 ? Math.max(2.5, (x / tot) * 120) : 0);
    // 가스관
    const hx = 262;
    const hy = 184;
    let acc = -W(tot) / 2;
    for (const [n, q, c, y] of src) {
      const w = W(q);
      if (w > 0) {
        const ty = hy + acc + w / 2;
        g.path(`M118 ${y}C186 ${y} 190 ${ty} ${hx} ${ty}`, null, c, w);
        g.flow([[118, y], [160, y], [205, (y + ty) / 2], [hx, ty]], 'rgba(255,255,255,.75)', 60, 24, 2.2);
        acc += w;
      }
      g.rect(14, y - 25, 104, 50, '#2c3d4a', c, 2.4, 3);
      g.text(n, 66, y - 9, { size: 15.5, bold: true, align: 'center' });
      g.text(`${fmt(q, 1)} TJ`, 66, y + 11, { size: 15, align: 'center', color: COL.accent });
    }
    g.rect(hx, hy - 66, 26, 132, '#3c4f5d', COL.steel, 2, 4);
    g.text('가스 홀더', hx + 13, hy - 82, { size: 15, align: 'center', bold: true });
    const out: [string, number, string, number][] = [
      ['공정 연료', Math.min(need, tot), '#c98a5a', 66],
      ['발전소', TJ(e.toPower), '#4fbf8a', 178],
      ['방산', TJ(e.flare), '#ff6a55', 290],
    ];
    acc = -W(tot) / 2;
    for (const [n, q, c, y] of out) {
      const w = W(q);
      if (w > 0) {
        const sy = hy + acc + w / 2;
        g.path(`M${hx + 26} ${sy}C350 ${sy} 350 ${y} 414 ${y}`, null, c, w);
        g.flow([[hx + 26, sy], [330, sy], [370, y], [414, y]], 'rgba(255,255,255,.75)', 60, 24, 2.2);
        acc += w;
      }
      g.rect(414, y - 25, 104, 50, '#2c3d4a', c, 2.4, 3);
      g.text(n, 466, y - 9, { size: 15.5, bold: true, align: 'center' });
      g.text(`${fmt(q, 1)} TJ`, 466, y + 11, { size: 15, align: 'center', color: COL.accent });
    }
    if (e.flare > 50) for (let i = 0; i < 5; i++) g.poly([[532 + i * 7, 300], [540 + i * 7, 300], [536 + i * 7, 276 + Math.sin(g.t * 15 + i) * 7]], '#ffb347');
    // 전기
    g.arrow([518, 178], [548, 178], '#ffd23f', 5, 12);
    g.rect(550, 150, 82, 56, '#2c3d4a', '#ffd23f', 2, 3);
    g.text('자가발전', 591, 166, { size: 14.5, align: 'center' });
    g.text(`${fmt(e.gen)} MW`, 591, 188, { size: 16, bold: true, align: 'center', color: COL.accent });
    g.text(`공장 사용 전력 ${fmt(e.demand)} MW, 그중 자가발전 ${fmt(e.demand > 0 ? Math.min(100, (e.gen / e.demand) * 100) : 0)}%`, 320, 368, { size: 16, align: 'center', color: COL.accent });
    g.mark(1, 14, 32);
    g.mark(2, 14, 122);
    g.mark(3, 14, 204);
    g.mark(4, 414, 150);
    g.mark(5, 414, 262);
  },
};

export const ROLL: Record<string, Dia> = { hsm, plate, crm, cgl, barmill, bite, fec, energy };
