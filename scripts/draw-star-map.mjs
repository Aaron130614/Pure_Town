#!/usr/bin/env node
// 星港镇地图生成器：3000×2000 港口小镇（岛屿 + 街区 + 街道 + 码头 + 车站 + 灯塔广场 + 公园）。
// 用法：node scripts/draw-star-map.mjs  → public/assets/ai-town-map.svg
// 全部由矩形/路径拼成，无外链；建筑调用 public/buildings.js 的像素画。
import { writeFileSync } from 'node:fs';
import { buildingSvg } from '../public/buildings.js';

const O = [];
const add = (s) => O.push(s);
const R = (x, y, w, h, fill, extra = '') => add(`<rect x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" width="${(+w).toFixed(1)}" height="${(+h).toFixed(1)}" fill="${fill}"${extra}/>`);
const P = (d, fill, extra = '') => add(`<path d="${d}" fill="${fill}"${extra}/>`);
const C = (x, y, r, fill, extra = '') => add(`<circle cx="${(+x).toFixed(1)}" cy="${(+y).toFixed(1)}" r="${r}" fill="${fill}"${extra}/>`);
let seed = 20261231;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

const SEA = '#58aec0', WAVE = '#86cfd8', WAVE2 = '#4596aa', SAND = '#ecd9a6', SANDD = '#d8c08a', GRASS = '#86b862', GRASSD = '#74a855', GRASSL = '#9cc672';
const PATH = '#d8c9a6', PATHD = '#8f7f5e', PATHP = '#ece0c2';
const LEAF = ['#3f7d4c', '#4f9455', '#67b066', '#2f6b45'];
const FCOL = ['#f39aa6', '#f7cd5f', '#fff8ea', '#e88ec9', '#8fd0e8'];
const A = { home: [587.5, 625], studio: [1225, 562.5], market: [2100, 587.5], cafe: [2600, 975], plaza: [1537.5, 1087.5], station: [2375, 1400], park: [650, 1350], dock: [1600, 1662.5] };

// ---------- 海 ----------
R(0, 0, 3000, 2000, SEA);
for (let row = 0; row < 15; row++) {
  const y = 70 + row * 132;
  for (let i = 0; i < 11; i++) {
    const x = 50 + ((row * 173 + i * 271) % 2820);
    R(x, y, 70, 8, WAVE); R(x + 38, y + 20, 42, 5, WAVE2); R(x + 180, y + 8, 52, 6, WAVE2);
  }
}
for (let i = 0; i < 50; i++) R(20 + rnd() * 2940, 20 + rnd() * 1960, 5, 5, '#c8eef1');
const gull = (x, y, s = 1) => P(`M ${x - 13 * s} ${y} q ${6.5 * s} -8${s} ${13 * s} 0 q ${6.5 * s} -8${s} ${13 * s} 0`, 'none', ` stroke="#f8f4e6" stroke-width="${3 * s}" stroke-linecap="round"`);
gull(360, 150, 1.3); gull(520, 210, 1); gull(2300, 170, 1.2); gull(2620, 250, 0.9); gull(1100, 130, 1); gull(1600, 100, 0.9); gull(2750, 420, 0.8);
for (const [x, y, r] of [[180, 320, 70], [2820, 1750, 90], [220, 1800, 80]]) { C(x, y, r, '#8fbf6a'); C(x, y, r, 'none', ' stroke="#e7d3a2" stroke-width="18"'); C(x - 10, y - 10, r * 0.45, '#7cae58'); }
const boat = (x, y, s = 1, flip = 1) => {
  add(`<g transform="translate(${x} ${y}) scale(${s * flip} ${s})">`);
  P('M -60 0 L 54 0 L 40 24 L -42 24 Z', '#f2e6c8', ' stroke="#7a5438" stroke-width="4"'); R(-46, 4, 80, 7, '#b9824e'); R(-3, -70, 6, 72, '#7a5438');
  P('M -2 -66 L 44 -8 L -2 -8 Z', '#fff8ea', ' stroke="#c9b58a" stroke-width="2"'); P('M 3 -60 L 3 -12 L -34 -12 Z', '#e8c167', ' stroke="#b4924a" stroke-width="2"'); R(-54, -16, 22, 10, '#c25b3f'); R(-54, -16, 22, 3, '#f7cd5f');
  add('</g>');
};
boat(1980, 1880, 1.15, 1); boat(880, 1880, 1, -1); boat(380, 1480, 0.9, 1); boat(2620, 1700, 1, -1); boat(150, 900, 0.75, 1);
for (const [x, y] of [[1370, 1820], [1760, 1880], [2470, 1600], [420, 1730]]) { R(x - 9, y - 16, 18, 24, '#e05b4a'); R(x - 9, y - 16, 18, 8, '#f7cd5f'); R(x - 3, y - 25, 6, 11, '#8a5b36'); }
for (let x = 2700; x < 2990; x += 34) { R(x, 1580, 28, 22, '#9a9482'); R(x, 1576, 28, 7, '#c2bca8'); }

// ---------- 岛 ----------
const ISLAND = 'M 475 412.5 C 700 225, 1025 150, 1400 162.5 C 1775 175, 2125 250, 2400 412.5 C 2625 550, 2787.5 775, 2825 1050 C 2850 1287.5, 2750 1525, 2500 1687.5 C 2225 1825, 1875 1850, 1625 1800 C 1350 1750, 1075 1812.5, 775 1750 C 500 1687.5, 312.5 1475, 275 1250 C 237.5 1000, 262.5 650, 475 412.5 Z';
P(ISLAND, '#d8c08a');
add(`<g transform="translate(1544 1080) scale(0.972) translate(-1544 -1080)">`); P(ISLAND, SAND); add('</g>');
add(`<g transform="translate(1544 1080) scale(0.94) translate(-1544 -1080)">`); P(ISLAND, GRASS); add('</g>');
for (let i = 0; i < 180; i++) { const x = 330 + rnd() * 2340, y = 250 + rnd() * 1450; if (((x - 1544) / 1160) ** 2 + ((y - 1080) / 720) ** 2 > 0.94) continue; R(x, y, 12 + rnd() * 32, 4 + rnd() * 5, pick([GRASSD, GRASSL, '#7fb05c', '#8fbe6a'])); }
for (let i = 0; i < 90; i++) { const a = rnd() * Math.PI * 2; R(1544 + Math.cos(a) * (1245 + rnd() * 18) * 0.985, 1080 + Math.sin(a) * (805 + rnd() * 18) * 0.985, 7, 5, pick(['#f6e8c2', '#c8ae78', '#fff3d4'])); }

// ---------- 街道 ----------
const pierEnd = [1600, 1980];
const streetSegs = [['home', 'studio'], ['studio', 'market'], ['market', 'cafe'], ['market', 'plaza'], ['home', 'plaza'], ['home', 'park'], ['park', 'dock'], ['plaza', 'dock'], ['plaza', 'station'], ['station', 'dock'], ['dock', 'pier']];
const extras = [[[380, 735], [2880, 735]], [[1225, 735], [1225, 1087.5]], [[2100, 735], [2100, 1330]], [[850, 735], [850, 1280]], [[1537.5, 735], [1537.5, 975]], [[2600, 760], [2600, 975]], [[850, 1280], [650, 1350]], [[2100, 1330], [2375, 1400]], [[2600, 735], [2600, 1100]]];
const segs = [...streetSegs.map(([a, b]) => [A[a], b === 'pier' ? pierEnd : A[b]]), ...extras];
for (const [p1, p2] of segs) {
  add(`<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="${PATHD}" stroke-width="62" stroke-linecap="round"/>`);
  add(`<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="${PATH}" stroke-width="50" stroke-linecap="round"/>`);
}
for (const [p1, p2] of segs) {
  const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); const n = Math.max(1, Math.floor(L / 34));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; const x = p1[0] + (p2[0] - p1[0]) * t, y = p1[1] + (p2[1] - p1[1]) * t;
    R(x - 12 + (i % 2 ? 8 : -8), y - 6, 20, 10, pick([PATHP, '#cbb98f', '#e6d8b6'])); R(x + 4 + (i % 2 ? 8 : -8), y + 8, 18, 8, pick(['#cbb98f', PATHP]));
  }
}
const distSeg = (px, py, p1, p2) => { const dx = p2[0] - p1[0], dy = p2[1] - p1[1], l = dx * dx + dy * dy || 1; let t = ((px - p1[0]) * dx + (py - p1[1]) * dy) / l; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - (p1[0] + dx * t), py - (p1[1] + dy * t)); };
const nearStreet = (x, y, d = 44) => segs.some(([a, b]) => distSeg(x, y, a, b) < d);

// ---------- 建筑矩形 / 排除区 ----------
const anchored = [
  { kind: 'house', x: 587.5, y: 700, sc: 2.6, style: 'wood' },
  { kind: 'studio', x: 1225, y: 645, sc: 2.6875, style: 'modern' },
  { kind: 'store', x: 2100, y: 660, sc: 2.75, style: 'pastel' },
  { kind: 'cafe', x: 2600, y: 1030, sc: 2.875, style: 'cute' },
  { kind: 'workshop', x: 2375, y: 1470, sc: 2.4375, style: 'brick' },
  { kind: 'workshop', x: 1478, y: 1730, sc: 1.4375, style: 'wood' }
];
const rectOf = (x, y, sc) => ({ x: x - 80 * sc, y: y - 110 * sc, w: 160 * sc, h: 110 * sc });
const bRects = anchored.map((a) => rectOf(a.x, a.y, a.sc));
const fixedZones = [[1537.5, 1087.5, 235], [650, 1350, 235], [1600, 1662.5, 215], [2375, 1400, 260], [2100, 587.5, 255], [2600, 975, 225], [587.5, 625, 235], [1225, 562.5, 235]];
const hitRect = (r, x, y, pad = 30) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
const blocked = (x, y, pad = 40) => fixedZones.some(([zx, zy, zr]) => Math.hypot(x - zx, y - zy) < zr) || bRects.some((r) => hitRect(r, x, y, pad));
const insideLand = (x, y, rx = 1120, ry = 700) => ((x - 1544) / rx) ** 2 + ((y - 1080) / ry) ** 2 < 0.9;

// ---------- 街区填充建筑 ----------
const fillerKinds = ['house', 'house', 'house', 'store', 'store', 'workshop', 'studio', 'library', 'house', 'cafe', 'house', 'garden', 'house', 'store'];
const fillers = [];
for (const gap of [120, 90, 60]) {
  for (let gy = 310; gy < 1700 && fillers.length < 14; gy += 132) {
    for (let gx = 360; gx < 2700 && fillers.length < 14; gx += 168) {
      const x = gx + (Math.round(gy / 132) % 2 ? 82 : 0) + (rnd() - 0.5) * 44;
      const y = gy + (rnd() - 0.5) * 44;
      if (!insideLand(x, y, 1060, 650)) continue;
      if (blocked(x, y, 50) || nearStreet(x, y, gap)) continue;
      if (fillers.some((f) => Math.hypot(f.x - x, f.y - y) < 200)) continue;
      fillers.push({ x, y, kind: pick(fillerKinds), sc: 1.42 + rnd() * 0.28, style: pick(['cute', 'modern', 'wood', 'brick', 'pastel', 'classic', 'forest', '']) });
    }
  }
  if (fillers.length >= 10) break;
}
const allRects = [...bRects, ...fillers.map((f) => rectOf(f.x, f.y, f.sc))];
const spriteAt = (kind, x, y, sc, style = '', name = '') => {
  const inner = buildingSvg(kind, { name, style }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  return `<g transform="translate(${(x - 80 * sc).toFixed(1)} ${(y - 110 * sc).toFixed(1)}) scale(${sc})">${inner}</g>`;
};

// ---------- 广场 / 灯塔 ----------
add('<g>');
C(1537.5, 1087.5, 206, '#b8a98a'); C(1537.5, 1087.5, 192, '#e6dcc6'); C(1537.5, 1087.5, 162, '#d8cdb4'); C(1537.5, 1087.5, 104, '#efe6d2');
for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; R(1537.5 + Math.cos(a) * 178 - 8, 1087.5 + Math.sin(a) * 178 - 5, 16, 9, '#c2b594'); }
R(1507, 930, 62, 190, '#f5efe0'); R(1507, 930, 62, 190, 'none', ' stroke="#3a3340" stroke-width="5"');
for (let i = 0; i < 5; i++) R(1511, 950 + i * 36, 54, 18, '#d95f52');
R(1500, 906, 76, 24, '#3f4a5c'); R(1502, 900, 72, 9, '#2d2530');
R(1516, 850, 44, 56, '#2d2530'); R(1520, 854, 36, 46, '#ffe08a'); R(1535, 854, 4, 46, '#2d2530'); R(1533, 868, 8, 8, '#fff8ea');
P('M 1506 850 L 1537.5 822 L 1569 850 Z', '#c25b3f', ' stroke="#7a3020" stroke-width="4"'); R(1534, 812, 7, 14, '#3a3340'); C(1537.5, 812, 6, '#f7cd5f');
R(1482, 1120, 112, 16, '#b7ae98'); R(1492, 1136, 92, 9, '#9a917c');
C(1770, 1120, 62, '#b7ae98'); C(1770, 1120, 54, '#e3dac6'); C(1770, 1120, 40, '#9fd8e4'); C(1770, 1120, 20, '#c8eef1'); R(1766, 1060, 8, 60, '#d9d2c0'); C(1770, 1050, 14, '#f5efe0'); R(1728, 1074, 84, 8, '#e3dac6');
R(1380, 1000, 62, 42, '#7a5438'); R(1384, 1004, 54, 32, '#f2e6c8'); R(1388, 1008, 20, 18, '#fff8ea'); R(1412, 1008, 22, 10, '#bfe3e4'); R(1412, 1022, 18, 8, '#f39aa6'); R(1382, 1042, 5, 22, '#6b4327'); R(1432, 1042, 5, 22, '#6b4327');
const bench = (x, y, flip = 1) => { add(`<g transform="translate(${x} ${y}) scale(${flip} 1)">`); R(-40, -20, 80, 8, '#a56e47'); R(-40, -10, 80, 8, '#b9824e'); R(-35, -2, 6, 16, '#7a5438'); R(29, -2, 6, 16, '#7a5438'); R(-40, -26, 82, 5, '#8a5b36'); add('</g>'); };
const lamp = (x, y, s = 1) => { add(`<g transform="translate(${x} ${y}) scale(${s})">`); R(-3, -50, 6, 50, '#3a3340'); R(-11, -70, 22, 20, '#34465f'); R(-8, -66, 16, 13, '#ffe08a'); R(-13, -74, 26, 6, '#3a3340'); R(-15, -52, 30, 5, '#3a3340'); add('</g>'); };
for (const [x, y] of [[1380, 1210], [1690, 1210], [1380, 960], [1700, 960], [1537.5, 1270]]) lamp(x, y, 0.95);
bench(1360, 1180); bench(1720, 1180, -1); bench(1537.5, 1300);
for (const [x, y] of [[1320, 1080], [1750, 1080], [1537.5, 930]]) { R(x - 30, y, 60, 16, '#8a5b36'); for (let i = 0; i < 6; i++) { R(x - 26 + i * 10, y - 12, 8, 12, pick(['#f39aa6', '#f7cd5f', '#fff8ea'])); R(x - 25 + i * 10, y - 15, 6, 6, '#4f9455'); } }
add('</g>');

// ---------- 公园 ----------
add('<g>');
P('M 380 1280 Q 650 1180 960 1280 Q 1050 1420 860 1500 Q 620 1560 420 1460 Q 330 1370 380 1280 Z', '#8fbe6a');
C(470, 1450, 52, '#8a5b36'); C(470, 1450, 44, '#8fd0e8'); C(470, 1450, 30, '#b6e6ee'); R(452, 1444, 26, 4, '#fff8ea'); R(490, 1462, 18, 3, '#fff8ea');
const tree = (x, y, s = 1) => { add(`<g transform="translate(${x} ${y}) scale(${s})">`); R(-7, 0, 14, 30, '#8a5b36'); R(-5, 0, 5, 30, '#a56e47'); R(-18, 5, 36, 5, '#00000018'); const cols = [pick(LEAF), pick(LEAF), pick(LEAF)]; C(-18, -14, 24, cols[0]); C(18, -14, 24, cols[1]); C(0, -32, 28, cols[2]); C(-4, -38, 17, '#79bd70'); C(15, -22, 11, '#2f6b45'); C(-20, -24, 9, '#2f6b45'); add('</g>'); };
tree(720, 1330, 1.5); tree(820, 1440, 1.2); tree(560, 1300, 1.3); tree(900, 1320, 1.1); tree(700, 1500, 1.2);
bench(560, 1420); bench(820, 1300, -1); bench(640, 1520);
add('<g transform="translate(760 1420)">'); R(-54, -32, 108, 64, '#f2e6c8'); for (let i = 0; i < 5; i++) R(-54 + i * 22, -32, 11, 64, '#d95f52'); R(-32, -16, 40, 26, '#c58a5c'); R(-26, -9, 12, 12, '#f7cd5f'); R(-10, -9, 12, 12, '#f39aa6'); R(20, -20, 14, 14, '#8a5b36'); add('</g>');
R(430, 1330, 8, 70, '#7a5438'); R(510, 1330, 8, 70, '#7a5438'); R(430, 1326, 88, 8, '#8a5b36'); R(450, 1366, 26, 6, '#e8c167'); R(450, 1366, 4, 20, '#8a5b36'); R(474, 1366, 4, 20, '#8a5b36');
for (let i = 0; i < 14; i++) { const x = 400 + rnd() * 520, y = 1330 + rnd() * 180; if (Math.hypot(x - 650, y - 1350) < 120) continue; R(x, y, 7, 7, pick(FCOL)); R(x + 2, y - 3, 6, 5, '#5e9c49'); }
add('</g>');

// ---------- 码头 / 港口 ----------
add('<g>');
R(1534, 1780, 132, 220, '#7a4f33'); R(1540, 1780, 120, 220, '#a56e47');
for (let y = 1794; y < 1990; y += 18) { R(1540, y, 120, 3, '#7a4f33'); R(1540, y + 10, 120, 2, '#c58a5c'); }
for (const x of [1534, 1600, 1658]) R(x, 1776, 8, 224, '#6b452c');
R(1530, 1772, 140, 10, '#8a5b36'); R(1534, 1820, 6, 170, '#6b452c'); R(1654, 1820, 6, 170, '#6b452c');
for (let y = 1840; y < 1970; y += 36) { R(1534, y, 6, 7, '#c58a5c'); R(1654, y, 6, 7, '#c58a5c'); }
R(1572, 1946, 56, 30, '#3f4a5c'); R(1584, 1920, 32, 34, '#f5efe0'); R(1584, 1934, 32, 11, '#d95f52'); R(1588, 1900, 24, 20, '#34465f'); R(1593, 1905, 14, 13, '#ffe08a'); P('M 1582 1900 L 1600 1882 L 1618 1900 Z', '#c25b3f');
R(1700, 1540, 14, 110, '#3a3340'); R(1700, 1534, 104, 12, '#3a3340'); R(1798, 1546, 5, 60, '#3a3340'); R(1790, 1600, 20, 14, '#c25b3f'); P('M 1700 1540 L 1810 1518 L 1810 1534 Z', '#c9a24a');
add(spriteAt('store', 2020, 1660, 1.95, 'wood', '星港仓栈'));
add(spriteAt('workshop', 2130, 1770, 1.7, 'brick', '修船棚'));
const stall = (x, y, c1, c2) => {
  add(`<g transform="translate(${x} ${y})">`);
  R(-52, -12, 104, 12, '#8a5b36'); R(-48, -66, 96, 54, '#f2e6c8'); R(-48, -66, 96, 11, c1); R(-48, -55, 96, 5, c2);
  for (let i = 0; i < 7; i++) R(-48 + i * 14, -78, 14, 26, i % 2 ? c1 : c2); R(-48, -78, 96, 5, '#3a3340');
  R(-48, -12, 7, 50, '#7a5438'); R(41, -12, 7, 50, '#7a5438'); R(-40, -10, 80, 14, '#c58a5c');
  for (let i = 0; i < 5; i++) C(-32 + i * 16, -20, 7, pick(['#e05b4a', '#f7cd5f', '#8fd0e8', '#f39aa6']));
  add('</g>');
};
stall(1390, 1580, '#2f7f86', '#f2e6c8'); stall(1410, 1700, '#c25b3f', '#f7e6c2');
const crate = (x, y, c = '#c58a5c') => { R(x, y, 28, 24, '#8a5b36'); R(x + 2, y + 2, 24, 20, c); R(x + 2, y + 11, 24, 3, '#8a5b36'); R(x + 11, y + 2, 3, 20, '#8a5b36'); };
const barrel = (x, y) => { R(x, y, 22, 28, '#8a5b36'); R(x + 2, y + 2, 18, 24, '#b9824e'); R(x + 2, y + 8, 18, 3, '#6b4a2c'); R(x + 2, y + 17, 18, 3, '#6b4a2c'); };
crate(1480, 1660); crate(1514, 1674, '#a5744a'); barrel(1548, 1650); crate(1740, 1690, '#c99a62'); barrel(1774, 1680); crate(1460, 1760, '#c99a62'); barrel(1492, 1750);
add('</g>');

// ---------- 车站 / 铁路 ----------
add('<g>');
for (let x = 1920; x < 3000; x += 38) R(x, 1482, 22, 9, '#7a5438');
R(1900, 1485, 1100, 6, '#3a3340'); R(1900, 1502, 1100, 6, '#3a3340'); R(1900, 1481, 1100, 3, '#c9b58a'); R(1900, 1506, 1100, 3, '#c9b58a');
R(2140, 1436, 530, 48, '#d9d2c0'); R(2140, 1436, 530, 8, '#f3ecda'); R(2140, 1476, 530, 9, '#b7ae98'); R(2140, 1432, 530, 4, '#3a3340');
for (let x = 2160; x < 2640; x += 78) R(x, 1450, 28, 5, '#f7cd5f');
bench(2200, 1414); bench(2580, 1414, -1); lamp(2156, 1420, 0.95); lamp(2652, 1420, 0.95);
R(2660, 1260, 7, 96, '#3a3340'); C(2663.5, 1252, 26, '#f5efe0'); C(2663.5, 1252, 26, 'none', ' stroke="#3a3340" stroke-width="6"'); R(2662, 1236, 3, 18, '#3a3340'); R(2664, 1251, 14, 3, '#3a3340');
R(2790, 1350, 7, 70, '#3a3340'); R(2781, 1340, 25, 18, '#34465f'); C(2793.5, 1349, 7, '#7ddc7a');
add('</g>');

// ---------- 市集摊位 ----------
stall(2330, 700, '#2f7f86', '#f2e6c8'); stall(2450, 760, '#c25b3f', '#f7e6c2');
R(1820, 390, 7, 108, '#7a5438'); R(1930, 390, 7, 108, '#7a5438'); P('M 1820 404 L 1938 404 L 1938 436 L 1820 436 Z', '#e8c167', ' stroke="#7a5438" stroke-width="4"'); R(1842, 414, 74, 7, '#7a5438'); R(1850, 426, 58, 4, '#7a5438');

// ---------- 咖啡馆露台 ----------
add('<g>');
const table = (x, y) => { C(x, y, 21, '#fff8ea'); C(x, y, 21, 'none', ' stroke="#8a5b36" stroke-width="4"'); C(x, y, 9, '#e8c167'); R(x - 2, y + 19, 4, 20, '#7a5438'); R(x - 16, y + 37, 32, 5, '#7a5438'); R(x - 25, y - 46, 5, 48, '#b9824e'); R(x + 20, y - 46, 5, 48, '#b9824e'); P(`M ${x - 36} ${y - 46} Q ${x - 25} ${y - 74} ${x - 14} ${y - 46} L ${x + 14} ${y - 46} Q ${x + 25} ${y - 74} ${x + 36} ${y - 46} Z`, pick(['#d95f52', '#2f7f86'])); };
table(2420, 1160); table(2560, 1180); table(2700, 1160); table(2830, 1160);
for (const x of [2330, 2890]) { R(x - 14, 1120, 28, 24, '#c58a5c'); C(x, 1110, 18, '#4f9455'); C(x - 9, 1104, 11, '#67b066'); C(x + 9, 1102, 10, '#3f7d4c'); }
R(2310, 1180, 30, 38, '#3a3a3a'); R(2314, 1184, 22, 24, '#d8d2c0'); R(2315, 1188, 20, 2, '#3a3a3a'); R(2315, 1194, 14, 2, '#3a3a3a'); R(2315, 1200, 18, 2, '#3a3a3a');
add('</g>');

// ---------- 填充建筑 ----------
for (const f of fillers) {
  add(`<g data-filler="${f.kind}">${spriteAt(f.kind, f.x, f.y, f.sc, f.style, '')}</g>`);
  if (f.kind === 'house') {
    const w = 90;
    for (let i = 0; i < w; i += 16) { R(f.x - w / 2 + i, f.y + 12, 5, 20, '#b9824e'); R(f.x - w / 2 + i, f.y + 18, 5, 3, '#e3cd9c'); }
    R(f.x - w / 2 - 4, f.y + 15, w + 8, 4, '#8a5b36');
  }
}

// ---------- 锚点建筑 ----------
for (const a of anchored) add(spriteAt(a.kind, a.x, a.y, a.sc, a.style, ''));
// 公寓院子 & 自行车
for (let i = 0; i < 8; i++) { R(430 + i * 24, 742, 5, 26, '#b9824e'); R(430 + i * 24, 750, 5, 4, '#e3cd9c'); }
R(420, 748, 190, 6, '#8a5b36');
for (const x of [800, 850]) { C(x, 720, 16, 'none', ' stroke="#3a3340" stroke-width="4"'); C(x, 720, 6, '#c58a5c'); }
P('M 800 720 L 820 688 L 838 720 M 820 688 L 850 720 M 820 688 L 825 674 L 838 674', 'none', ' stroke="#3a3340" stroke-width="4" stroke-linecap="round"');

// ---------- 镇门 / 路牌 ----------
R(330, 780, 8, 120, '#7a5438'); R(410, 780, 8, 120, '#7a5438'); P('M 330 792 L 418 792 L 418 832 L 330 832 Z', '#b9824e', ' stroke="#5a3d28" stroke-width="4"'); R(348, 806, 52, 8, '#fff6e0'); R(356, 820, 36, 4, '#e3cd9c');
R(1790, 940, 6, 70, '#7a5438'); R(1740, 910, 66, 20, '#f2e6c8'); R(1740, 910, 66, 4, '#8a5b36'); R(1750, 918, 44, 4, '#7a5438'); R(1760, 928, 66, 20, '#f2e6c8'); R(1760, 928, 66, 4, '#8a5b36'); R(1770, 936, 40, 4, '#7a5438');

// ---------- 树 / 灌木 / 花 / 石 ----------
let placed = 0, tries = 0;
while (placed < 78 && tries < 1800) {
  tries++;
  const x = 330 + rnd() * 2350, y = 260 + rnd() * 1500;
  if (!insideLand(x, y, 1110, 690)) continue;
  if (nearStreet(x, y, 52) || allRects.some((r) => hitRect(r, x, y, 28))) continue;
  tree(x, y, 0.8 + rnd() * 0.8); placed++;
}
for (let i = 0; i < 70; i++) {
  const x = 340 + rnd() * 2320, y = 280 + rnd() * 1460;
  if (!insideLand(x, y, 1090, 670) || nearStreet(x, y, 40) || allRects.some((r) => hitRect(r, x, y, 18))) continue;
  const s = 0.6 + rnd() * 0.5; add(`<g transform="translate(${x} ${y}) scale(${s})">`); C(-10, 0, 12, '#4f9455'); C(7, 2, 13, '#3f7d4c'); C(0, -7, 13, '#67b066'); add('</g>');
}
for (let i = 0; i < 190; i++) {
  const x = 340 + rnd() * 2320, y = 280 + rnd() * 1460;
  if (!insideLand(x, y, 1090, 670) || nearStreet(x, y, 32)) continue;
  const c = pick(FCOL); R(x, y, 7, 7, c); R(x + 2, y - 3, 7, 6, c); R(x + 5, y + 2, 7, 7, c); R(x + 4, y + 1, 3, 3, '#f7e08a');
}
for (let i = 0; i < 30; i++) {
  const x = 350 + rnd() * 2300, y = 300 + rnd() * 1400;
  if (!insideLand(x, y, 1080, 660) || nearStreet(x, y, 36) || allRects.some((r) => hitRect(r, x, y, 22))) continue;
  const w = 12 + rnd() * 18; add(`<g transform="translate(${x} ${y})">`); R(-w / 2, -w / 3, w, w * 0.8, '#9a9482'); R(-w / 2, -w / 3, w * 0.7, w * 0.3, '#c2bca8'); R(-w / 2, w / 3, w * 0.5, w * 0.3, '#777261'); add('</g>');
}
for (const [x, y] of [[610, 760], [980, 760], [1250, 760], [1540, 760], [1860, 760], [2110, 760], [2400, 760], [2700, 760], [880, 1000], [980, 1200], [2100, 1000], [2100, 1180], [2700, 900], [1450, 880], [1650, 900]]) lamp(x, y, 0.9);
for (const [fx, fy] of [[330, 1120], [360, 1180]]) for (let i = 0; i < 6; i++) { R(fx + i * 18, fy, 10, 40, pick(['#c9a24a', '#b98d3c', '#e8c167'])); R(fx + i * 18, fy + 40, 10, 5, '#8a5b36'); }

add('</svg>');
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3000 2000" width="3000" height="2000" shape-rendering="crispEdges">\n<rect width="3000" height="2000" fill="#58aec0"/>\n' + O.join('\n') + '\n';
writeFileSync('public/assets/ai-town-map.svg', svg, 'utf8');
console.log(`星港镇地图 3000×2000 已生成：${(svg.length / 1024).toFixed(1)} KB，填充建筑 ${fillers.length} 栋`);
