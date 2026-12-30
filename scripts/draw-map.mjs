#!/usr/bin/env node
/**
 * 纯纯镇 · 手绘像素风小镇地图生成器
 * ------------------------------------------------
 * 用法：  node scripts/draw-map.mjs
 * 输出：  public/assets/map.svg   （2400×1600 小镇地图）
 *         public/assets/logo.svg  （64×64 像素徽章）
 *
 * 约束：
 *  - 仅使用 Node 内置模块，不依赖任何 npm 包。
 *  - 地点锚点、门牌位置、步行节点与路线全部读取 shared/layout.mjs。
 *  - 全部画面由纯色像素块（矩形）拼成，不使用渐变、滤镜、外链图片或外链字体。
 *  - 图上的中文招牌使用系统字体（微软雅黑 / 苹方 / 思源黑体 / 黑体）兜底，不加载 Web Font。
 *
 * 画面结构（由下至上）：
 *  ground → backdrop(远景林带) → river(河道/河岸) → paths(NAV_EDGES 土路)
 *  → building-plaza → bridge → building-dock → river-decor → 5 栋建筑
 *  → building-park → decor(树木、路灯、长椅、花园、欢迎牌)
 * 每栋建筑/地点各有一个稳定的分组 id：building-<locationId>，便于 UI 与测试定位。
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAP, LOCATIONS, LOCATION_BY_ID, PLOTS, NAV_NODES, NAV_EDGES } from '../shared/layout.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const ASSET_DIR = path.join(ROOT, 'public', 'assets');

// 设计坐标仍以 1200×800 书写，成品统一按 S=2.0 输出 2400×1600（3:2）。
// 这是 1800×1200 版本的整体 4/3 等比放大：旧场景的坐标、尺寸、字号在 R()/T() 里一起放大。
// 旧 v2 精细层（草地/地块/装饰里的 raw 像素坐标）原先按 1800×1200 书写，统一经 RAWS=OUT_W/1800 映射到成品；
// 设计坐标 → 旧成品坐标的换算因子是 ARTS = S / RAWS（= 1.5），hiTree/meadowHR 等仍按旧成品像素生成细节。
const W = 1200;
const H = 800;
const S = 2.0;
const OUT_W = 2400;
const OUT_H = 1600;
const RAW_W = 1800;
const RAW_H = 1200;
const RAWS = OUT_W / RAW_W;
const ARTS = S / RAWS;
// 局部摊开：公寓与咖啡馆原本只隔 40 设计像素，是全镇最挤的一对；
// 新布局把咖啡馆整体下移 20 设计像素（= 新成品 40px，在 ±40px 内），公寓、主街、其它地点保持 ×4/3 等比。
const CAFE_SHIFT = 20;
// 兼容“旧 1800 宽 / 新 2400 宽”两种 shared/layout.mjs：数据属性始终输出成品坐标。
const LAYOUT_SCALE = OUT_W / MAP.width;
let SCALE = S;
const px2 = (v) => {
  const x = Math.round(v * 100) / 100;
  return Object.is(x, -0) ? '0' : String(x);
};
const layX = (v) => px2(v * LAYOUT_SCALE);
const layPt = (x, y) => `${layX(x)},${layX(y)}`;
const outPt = (x, y) => `${px2(x * S)},${px2(y * S)}`;

const FONT =
  "'Microsoft YaHei','PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Source Han Sans SC','SimHei',sans-serif";

/* ------------------------------------------------------------------ *
 *  调色板：暖调有限色板（Stardew 式的青草 / 陶土 / 蜂蜜色）
 * ------------------------------------------------------------------ */
const P = {
  // 草地
  grass: '#7cb25a',
  grassHi: '#8bbf66',
  grassLo: '#74a954',
  grassDk: '#65994a',
  tuftDk: '#699c4c',
  tuftLt: '#95c76d',
  // 轮廓
  outline: '#35271f',
  outlineSoft: '#4d3c2f',
  // 土路
  dirt: '#dab981',
  dirtDk: '#c79f66',
  dirtLt: '#efd4a3',
  dirtEdge: '#9a7a4c',
  // 石材
  stone: '#d9c9a8',
  stoneLt: '#ecdfc3',
  stoneMid: '#cdbb98',
  stoneDk: '#b5a17c',
  stoneEdge: '#8e7d60',
  // 水
  water: '#4f97b2',
  waterMid: '#488da8',
  waterDk: '#3d819c',
  waterDeep: '#35748f',
  waterLt: '#78c0d5',
  waterFoam: '#b9e7ef',
  riverEdge: '#2d6078',
  sand: '#d3bb8a',
  sandLt: '#e8d3a6',
  sandDk: '#b99c6d',
  // 木头
  wood: '#b9824e',
  woodLt: '#d9a36a',
  woodHi: '#edc58f',
  woodDk: '#8a5b36',
  woodDeep: '#5d422b',
  // 屋顶
  red: '#c25b3f',
  redDk: '#a34831',
  redLt: '#da7252',
  redDeep: '#7d3324',
  green: '#4e8060',
  greenDk: '#3e6b50',
  greenLt: '#63967a',
  greenDeep: '#2e5140',
  teal: '#3f7b78',
  tealDk: '#316360',
  tealLt: '#57938e',
  tealDeep: '#264d4c',
  slate: '#526b7d',
  slateDk: '#415868',
  slateLt: '#6c8799',
  slateDeep: '#2e404d',
  // 墙面
  cream: '#f2e0bb',
  creamDk: '#ddc79e',
  creamSh: '#c9b184',
  creamLt: '#fbf0d6',
  brick: '#b4674b',
  brickDk: '#98523d',
  brickLt: '#c77c5d',
  white: '#f7f2e6',
  whiteDk: '#dbd3c0',
  // 灯光
  warm: '#ffd985',
  warmLt: '#fff1b8',
  warmDk: '#e9b761',
  glow: '#ffe694',
  // 招牌
  signGreen: '#2f5a45',
  signTeal: '#2c5653',
  signNavy: '#26313f',
  signWood: '#55361f',
  signRed: '#b8443a',
  gold: '#e8c27a',
  creamText: '#ffe9b0',
  // 杂项
  roofShadow: '#000',
  foliageShadow: '#4d7f3c',
  darkGreen: '#2f5a33',
  metal: '#c9d1cf',
  metalDk: '#8e9a99',
  metalDeep: '#5f6b6c',
};

/* ------------------------------------------------------------------ *
 *  基础绘制工具
 * ------------------------------------------------------------------ */
const num = (n) => {
  const v = Math.round(n * 100) / 100;
  return Object.is(v, -0) ? '0' : String(v);
};

/**
 * 单个像素矩形（设计坐标 → 成品坐标，按 SCALE 放大）。
 * 边缘分别取整（x1/x2、y1/y2），保证原本相邻的色块放大后仍然严丝合缝。
 */
function R(x, y, w, h, fill, extra = '') {
  if (!(w > 0) || !(h > 0)) return '';
  const x1 = Math.round(x * SCALE);
  const y1 = Math.round(y * SCALE);
  const x2 = Math.round((x + w) * SCALE);
  const y2 = Math.round((y + h) * SCALE);
  if (!(x2 > x1) || !(y2 > y1)) return '';
  return `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" fill="${fill}"${extra}/>`;
}

/** 精细层像素矩形：坐标按旧 1800×1200 成品空间书写，统一经 RAWS 放大到新成品尺寸。 */
function HR(x, y, w, h, fill, extra = '') {
  const x1 = Math.round(x * RAWS);
  const y1 = Math.round(y * RAWS);
  const x2 = Math.round((x + w) * RAWS);
  const y2 = Math.round((y + h) * RAWS);
  if (!(x2 > x1) || !(y2 > y1)) return '';
  return `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" fill="${fill}"${extra}/>`;
}

/** 分组。kids 可为字符串或嵌套数组。 */
function G(id, attrs, ...kids) {
  const flat = kids.flat(Infinity).filter((s) => typeof s === 'string' && s.length > 0);
  return `<g id="${id}"${attrs ? ` ${attrs}` : ''}>\n${flat.join('\n')}\n</g>`;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 像素圆：由水平条块拼成；step 可让大圆使用 2px 颗粒。 */
function disc(cx, cy, r, fill, extra = '', step = 1) {
  if (!(r > 0)) return '';
  const s = Math.max(1, Math.round(step));
  const n = Math.floor(r / s);
  let out = '';
  for (let k = -n; k <= n; k++) {
    const ya = k * s;
    const yb = k * s + s - 1;
    const dy = Math.max(Math.abs(ya), Math.abs(yb));
    if (dy > r) continue;
    const hw = Math.floor(Math.sqrt(r * r - dy * dy) / s) * s;
    out += R(cx - hw, cy + ya, hw * 2 + s, s, fill, extra);
  }
  return out;
}

/** 像素椭圆。 */
function ellipse(cx, cy, rx, ry, fill, extra = '', step = 1) {
  if (!(rx > 0) || !(ry > 0)) return '';
  const s = Math.max(1, Math.round(step));
  const n = Math.floor(ry / s);
  let out = '';
  for (let k = -n; k <= n; k++) {
    const ya = k * s;
    const yb = k * s + s - 1;
    const dy = Math.max(Math.abs(ya), Math.abs(yb));
    if (dy > ry) continue;
    const t = dy / ry;
    const hw = Math.floor((rx * Math.sqrt(Math.max(0, 1 - t * t))) / s) * s;
    out += R(cx - hw, cy + ya, hw * 2 + s, s, fill, extra);
  }
  return out;
}

/** 像素圆环（车轮、救生圈、桶箍…）。 */
function ring(cx, cy, r, thick, fill, extra = '', step = 1) {
  const s = Math.max(1, Math.round(step));
  const n = Math.floor(r / s);
  const ri = r - thick;
  let out = '';
  for (let k = -n; k <= n; k++) {
    const ya = k * s;
    const yb = k * s + s - 1;
    const dy = Math.max(Math.abs(ya), Math.abs(yb));
    if (dy > r) continue;
    const hw = Math.floor(Math.sqrt(r * r - dy * dy) / s) * s;
    let ihw = -1;
    if (dy <= ri) ihw = Math.floor(Math.sqrt(Math.max(0, ri * ri - dy * dy)) / s) * s;
    if (ihw < 0) {
      out += R(cx - hw, cy + ya, hw * 2 + s, s, fill, extra);
    } else {
      const lw = hw - ihw;
      if (lw > 0) {
        out += R(cx - hw, cy + ya, lw, s, fill, extra);
        out += R(cx + ihw + s, cy + ya, lw, s, fill, extra);
      }
    }
  }
  return out;
}

/** 像素圆角矩形（四角用 1/4 像素圆拼出）。 */
function rr(x, y, w, h, r, fill, extra = '') {
  if (r <= 0) return R(x, y, w, h, fill, extra);
  const rad = Math.min(r, Math.floor(w / 2), Math.floor(h / 2));
  const s = rad <= 2 ? 1 : 2;
  let out = '';
  out += R(x + rad, y, w - 2 * rad, h, fill, extra);
  out += R(x, y + rad, w, h - 2 * rad, fill, extra);
  out += disc(x + rad, y + rad, rad, fill, extra, s);
  out += disc(x + w - rad - 1, y + rad, rad, fill, extra, s);
  out += disc(x + rad, y + h - rad - 1, rad, fill, extra, s);
  out += disc(x + w - rad - 1, y + h - rad - 1, rad, fill, extra, s);
  return out;
}

/**
 * 像素折线：按主轴逐列/逐行填充，中心线严格经过给定节点，
 * 边缘自然形成 1px 台阶，不使用 stroke，因此没有抗锯齿。
 */
function pixelPath(points, width, fill, extra = '') {
  const w = Math.round(width);
  const half = w / 2;
  let out = '';
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (dx === 0 && dy === 0) continue;
    if (Math.abs(dx) >= Math.abs(dy)) {
      const xa = Math.min(x1, x2);
      const xb = Math.max(x1, x2);
      for (let x = xa; x <= xb; x++) {
        const cy = y1 + ((x - x1) * dy) / dx;
        out += R(x, Math.round(cy - half), 1, w, fill, extra);
      }
    } else {
      const ya = Math.min(y1, y2);
      const yb = Math.max(y1, y2);
      for (let y = ya; y <= yb; y++) {
        const cx = x1 + ((y - y1) * dx) / dy;
        out += R(Math.round(cx - half), y, w, 1, fill, extra);
      }
    }
  }
  return out;
}

/** 以 x 为参数的水平色带：从 topFn(x) 一直填到 bottom（含）。自动合并同高区段。 */
function band(topFn, bottom, fill, x0 = 0, x1 = W - 1, extra = '') {
  let out = '';
  let start = x0;
  let prev = topFn(x0);
  for (let x = x0 + 1; x <= x1 + 1; x++) {
    const t = x <= x1 ? topFn(x) : null;
    if (t !== prev) {
      const top = Math.min(prev, bottom + 1);
      if (bottom >= top) out += R(start, top, x - start, bottom - top + 1, fill, extra);
      start = x;
      prev = t;
    }
  }
  return out;
}

/** 以 x 为参数、上下边界都变化的色带（河岸高光、草沿…）。 */
function ribbon(topFn, bottomFn, fill, x0 = 0, x1 = W - 1, extra = '') {
  let out = '';
  let start = x0;
  let pT = topFn(x0);
  let pB = bottomFn(x0);
  for (let x = x0 + 1; x <= x1 + 1; x++) {
    const t = x <= x1 ? topFn(x) : null;
    const b = x <= x1 ? bottomFn(x) : null;
    if (t !== pT || b !== pB) {
      if (pB >= pT) out += R(start, pT, x - start, pB - pT + 1, fill, extra);
      start = x;
      pT = t;
      pB = b;
    }
  }
  return out;
}

/** 阶梯三角形（松树层、屋顶山墙）。 */
function triangle(cx, apexY, baseY, halfW, fill, expand = 0) {
  let out = '';
  const span = Math.max(1, baseY - apexY);
  for (let y = apexY; y <= baseY; y++) {
    const t = (y - apexY) / span;
    const hw = Math.round(t * halfW) + expand;
    out += R(cx - hw, y, hw * 2 + 1, 1, fill);
  }
  return out;
}

/** 稀疏抖动光晕（灯下暖光），使用确定性哈希，不使用透明度渐变。 */
function ditherGlow(cx, cy, r, fill = P.glow, opacity = 0.34, cell = 2, seed = 0) {
  let out = '';
  for (let y = -r; y <= r; y += cell) {
    for (let x = -r; x <= r; x += cell) {
      const d = Math.sqrt(x * x + y * y) / r;
      if (d > 1) continue;
      const dens = d < 0.5 ? 0.8 : d < 0.8 ? 0.45 : 0.22;
      const ci = Math.round(x / cell) + 512;
      const cj = Math.round(y / cell) + 512;
      const h = (((ci * 73856093) ^ (cj * 19349663) ^ (seed * 83492791)) >>> 0) % 1000;
      if (h / 1000 < dens) out += R(cx + x, cy + y, cell, cell, fill, ` fill-opacity="${opacity}"`);
    }
  }
  return out;
}

/** 文字（系统字体兜底）。cy 为视觉中心，返回基线已换算的 <text>。字号/坐标随 SCALE 放大。 */
function T(cx, cy, str, size, fill, opts = {}) {
  const { spacing = 0, weight = '700', anchor = 'middle', extra = '' } = opts;
  const X = Math.round(cx * SCALE * 10) / 10;
  const FS = Math.round(size * SCALE * 10) / 10;
  const SP = Math.round(spacing * SCALE * 10) / 10;
  const baseline = Math.round(cy * SCALE + size * SCALE * 0.36);
  const ls = SP ? ` letter-spacing="${SP}"` : '';
  const txt = String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<text x="${X}" y="${baseline}" font-family="${FONT}" font-size="${FS}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${ls}${extra ? ` ${extra}` : ''}>${txt}</text>`;
}

/* ------------------------------------------------------------------ *
 *  可复用的小物件
 * ------------------------------------------------------------------ */

/** 暖窗 / 暗窗：外轮廓、木框、暖玻璃、十字窗棂、窗台。 */
function windowBox(x, y, w, h, opts = {}) {
  const {
    mode = 'warm',
    frame = '#6b4630',
    frameHi = '#8b5e3c',
    outer = P.outline,
    curtains = false,
    cross = true,
    sill = true,
  } = opts;
  let out = '';
  out += R(x - 2, y - 2, w + 4, h + 4, outer);
  out += R(x - 1, y - 1, w + 2, h + 2, frame);
  out += R(x, y, w, h, mode === 'warm' ? '#ffd985' : mode === 'dim' ? '#d9b982' : '#9ccfdd');
  if (mode === 'warm') {
    out += R(x, y, w, Math.max(2, Math.round(h * 0.44)), '#ffe6a4');
    out += R(x, y + h - 3, w, 3, '#efbd63');
  } else if (mode === 'dim') {
    out += R(x, y, w, Math.max(2, Math.round(h * 0.44)), '#e7cb97');
    out += R(x, y + h - 3, w, 3, '#c8a76d');
  } else {
    out += R(x, y, w, Math.max(2, Math.round(h * 0.44)), '#c6e7ee');
    out += R(x, y + h - 3, w, 3, '#7fb5c6');
  }
  // 玻璃左上角高光（阶梯）
  out += R(x + 2, y + 2, 2, Math.max(2, Math.min(5, h - 6)), mode === 'warm' ? '#fff7dd' : '#f0e6cf');
  out += R(x + 4, y + 2, 1, Math.max(1, Math.min(2, h - 6)), mode === 'warm' ? '#fff7dd' : '#f0e6cf');
  if (curtains) {
    out += R(x, y, 3, h, '#f7e9cb');
    out += R(x + 3, y, 1, h, '#e3cfa8');
    out += R(x + w - 3, y, 3, h, '#f7e9cb');
    out += R(x + w - 4, y, 1, h, '#e3cfa8');
  }
  if (cross) {
    out += R(x + Math.floor(w / 2) - 1, y, 2, h, frame);
    out += R(x, y + Math.floor(h / 2) - 1, w, 2, frame);
    // 窗棂受光侧
    out += R(x + Math.floor(w / 2) - 1, y, 1, Math.max(1, Math.floor(h / 2) - 1), frameHi);
  }
  if (sill) {
    out += R(x - 3, y + h + 2, w + 6, 4, outer);
    out += R(x - 2, y + h + 2, w + 4, 2, '#b9824e');
    out += R(x - 2, y + h + 2, w + 4, 1, '#d9a36a');
  }
  return out;
}

/** 木质花箱（放在窗下）。 */
function flowerBox(x, y, w, seed = 1, palette = ['#f39aa6', '#f7cd5f', '#fbf3dd', '#e6665d']) {
  const rnd = mulberry32(seed * 7919 + 13);
  let out = '';
  out += R(x, y, w, 7, P.outline);
  out += R(x + 1, y + 1, w - 2, 5, '#8a5b36');
  out += R(x + 1, y + 1, w - 2, 1, '#c08a52');
  // 绿叶
  for (let i = 2; i < w - 2; i += 3) {
    out += R(x + i, y + 1 + Math.floor(rnd() * 2), 3, 3, rnd() < 0.5 ? '#4f8a3f' : '#5e9c49');
  }
  // 花
  for (let i = 3; i < w - 4; i += 4 + Math.floor(rnd() * 2)) {
    const c = palette[Math.floor(rnd() * palette.length)];
    out += R(x + i, y, 2, 2, c);
    out += R(x + i + 1, y + 1, 1, 1, '#ffe27a');
  }
  return out;
}

/** 一朵小花（5×8 十字花瓣 + 花茎）。 */
function flower(x, y, color, center = '#ffe27a') {
  let out = '';
  out += R(x + 2, y + 4, 1, 4, '#4f8a3f');
  out += R(x + 1, y + 5, 2, 1, '#5e9c49');
  out += R(x + 2, y, 1, 1, color);
  out += R(x + 1, y + 1, 3, 1, color);
  out += R(x, y + 2, 5, 1, color);
  out += R(x + 1, y + 3, 3, 1, color);
  out += R(x + 2, y + 4, 1, 1, color);
  out += R(x + 2, y + 2, 1, 1, center);
  return out;
}

/** 一小簇三叶草 / 草芽（用于草地或花床）。 */
function clover(x, y, c1 = '#5e9c49', c2 = '#8cc267') {
  return R(x, y, 2, 2, c1) + R(x + 2, y - 1, 2, 2, c1) + R(x + 4, y, 2, 2, c1) + R(x + 2, y + 1, 2, 1, c2) + R(x + 2, y + 2, 1, 2, '#4f8a3f');
}

/** 花圃：石/木边框 + 泥土 + 花（用于门前、广场、公园）。 */
function flowerBed(x, y, w, h, seed = 1, opts = {}) {
  const { border = '#b3a182', soil = '#7a5b3f', stones = true } = opts;
  const rnd = mulberry32(seed * 104729 + 7);
  const colors = ['#f39aa6', '#f7cd5f', '#fbf3dd', '#e6665d', '#c9b0e8', '#f2a25c'];
  let out = '';
  out += rr(x - 3, y - 3, w + 6, h + 6, 4, P.outline);
  out += rr(x - 2, y - 2, w + 4, h + 4, 3, border);
  if (stones) {
    for (let i = 2; i < w + 2; i += 9) {
      out += R(x - 2 + i, y - 2, 1, 2, '#97876c');
      out += R(x - 2 + i, y + h - 1, 1, 2, '#97876c');
    }
  }
  out += rr(x + 2, y + 2, w - 4, h - 4, 2, soil);
  out += R(x + 4, y + 3, w - 12, 1, '#8d6a49');
  // 花与叶
  const step = opts.step ?? 9;
  for (let gy = y + 3; gy < y + h - 6; gy += 7) {
    for (let gx = x + 4; gx < x + w - 6; gx += step + Math.floor(rnd() * 3)) {
      const c = colors[Math.floor(rnd() * colors.length)];
      out += R(gx, gy + 1, 3, 3, rnd() < 0.5 ? '#4f8a3f' : '#5e9c49');
      out += R(gx + 1, gy - 1, 2, 2, c);
      out += R(gx, gy, 4, 1, c);
      out += R(gx + 1, gy, 1, 1, '#ffe27a');
    }
  }
  return out;
}

/** 草芽三叶（贴着路沿或墙角）。 */
function grassTuft(x, y, c = '#6a9d4c') {
  return R(x, y, 2, 4, c) + R(x + 3, y - 2, 2, 6, c) + R(x + 6, y + 1, 2, 3, c);
}

/** 小石头。 */
function rock(x, y, w = 8, h = 5, base = '#b9b2a2', light = '#d8d1c0', dark = '#8a8376') {
  let out = '';
  out += rr(x - 1, y - 1, w + 2, h + 2, 2, P.outline);
  out += rr(x, y, w, h, 2, base);
  out += R(x + 1, y, w - 3, 1, light);
  out += R(x + 1, y + h - 1, w - 2, 1, dark);
  return out;
}

/* ---------------------------- 树木 ---------------------------- */
const TREE_PAL = {
  outline: '#2f4f2e',
  base: '#4a843f',
  mid: '#5b9848',
  light: '#72b055',
  hi: '#93c970',
};
const TREE_PAL_FOREST = {
  outline: '#2b472b',
  base: '#42783b',
  mid: '#528c44',
  light: '#68a451',
  hi: '#86bd68',
};
const TREE_PAL_APPLE = {
  outline: '#2f4f2e',
  base: '#4e8a3f',
  mid: '#5f9e49',
  light: '#78b658',
  hi: '#9ad074',
};
const PINE_PAL = {
  outline: '#244637',
  base: '#356b50',
  dark: '#2b5a44',
  light: '#4a8663',
  hi: '#6aa37a',
};

/** 圆冠树：三团树冠叠加 + 树干 + 地面投影。groundY 为树根着地线。 */
function roundTree(cx, groundY, r, opts = {}) {
  const pal = opts.pal || TREE_PAL;
  const trunkH = opts.trunkH ?? Math.max(8, Math.round(r * 0.72));
  const blobs = opts.blobs || [
    { dx: -Math.round(r * 0.46), dy: Math.round(r * 0.28), rb: Math.round(r * 0.72) },
    { dx: Math.round(r * 0.44), dy: Math.round(r * 0.22), rb: Math.round(r * 0.68) },
    { dx: 0, dy: 0, rb: r },
  ];
  const cy = groundY - trunkH - r + Math.round(r * 0.22);
  let out = '';
  out += ellipse(cx + Math.round(r * 0.38), groundY + 2, Math.round(r * 0.95), Math.max(4, Math.round(r * 0.28)), '#3f5f30', ' fill-opacity="0.28"', 2);
  // 树干（深轮廓 + 受光面）
  out += R(cx - 5, groundY - trunkH, 11, trunkH + 3, '#3a2b20');
  out += R(cx - 3, groundY - trunkH, 7, trunkH + 2, '#6e4a2e');
  out += R(cx - 2, groundY - trunkH, 2, trunkH, '#8c623c');
  out += R(cx + 2, groundY - trunkH, 2, trunkH + 2, '#573823');
  // 根部
  out += R(cx - 7, groundY - 2, 4, 4, '#3a2b20');
  out += R(cx + 4, groundY - 2, 4, 4, '#3a2b20');
  out += R(cx - 6, groundY - 2, 3, 2, '#6e4a2e');
  out += R(cx + 4, groundY - 2, 3, 2, '#573823');
  // 树冠：轮廓 → 底色 → 中间调 → 亮部 → 高光
  for (const b of blobs) out += disc(cx + b.dx, cy + b.dy, b.rb + 2, pal.outline, '', 2);
  for (const b of blobs) out += disc(cx + b.dx, cy + b.dy, b.rb, pal.base, '', 2);
  for (const b of blobs) out += disc(cx + b.dx - 1, cy + b.dy - 2, Math.round(b.rb * 0.82), pal.mid, '', 2);
  for (const b of blobs) out += disc(cx + b.dx - Math.round(b.rb * 0.24), cy + b.dy - Math.round(b.rb * 0.3), Math.round(b.rb * 0.5), pal.light, '', 2);
  out += disc(cx - Math.round(r * 0.28), cy - Math.round(r * 0.38), Math.max(2, Math.round(r * 0.18)), pal.hi, '', 1);
  out += disc(cx + Math.round(r * 0.3), cy - Math.round(r * 0.1), Math.max(2, Math.round(r * 0.12)), pal.hi, '', 1);
  // 叶簇暗点
  const rnd = mulberry32(Math.round(cx * 131 + groundY * 17 + r * 7));
  for (let i = 0; i < Math.round(r * 0.35); i++) {
    const a = rnd() * Math.PI * 2;
    const rad = rnd() * r * 0.75;
    const px = Math.round(cx + Math.cos(a) * rad);
    const py = Math.round(cy + Math.sin(a) * rad * 0.8 + r * 0.15);
    out += R(px, py, 2, 2, rnd() < 0.5 ? pal.base : pal.mid);
  }
  if (opts.fruit) {
    for (const [fx, fy] of opts.fruit) {
      out += R(cx + fx - 1, cy + fy - 1, 4, 4, '#8c2f24');
      out += R(cx + fx, cy + fy, 3, 2, '#e2573f');
      out += R(cx + fx, cy + fy, 1, 1, '#ffb08a');
    }
  }
  return out;
}

/** 松树：三层阶梯三角 + 树干。 */
function pineTree(cx, groundY, h, opts = {}) {
  const pal = opts.pal || PINE_PAL;
  const trunkH = Math.max(7, Math.round(h * 0.16));
  const baseY = groundY - trunkH;
  const topY = Math.round(groundY - trunkH - h);
  let out = '';
  out += ellipse(cx + Math.round(h * 0.12), groundY + 2, Math.round(h * 0.28), Math.max(3, Math.round(h * 0.08)), '#3f5f30', ' fill-opacity="0.28"', 2);
  out += R(cx - 4, baseY - 3, 9, trunkH + 4, '#3a2b20');
  out += R(cx - 2, baseY - 3, 5, trunkH + 3, '#6e4a2e');
  out += R(cx + 2, baseY - 3, 2, trunkH + 3, '#573823');
  const tiers = [
    { apex: topY + Math.round(h * 0.36), base: baseY, half: Math.round(h * 0.3) },
    { apex: topY + Math.round(h * 0.18), base: baseY - Math.round(h * 0.3), half: Math.round(h * 0.245) },
    { apex: topY, base: baseY - Math.round(h * 0.55), half: Math.round(h * 0.185) },
  ];
  for (const t of tiers) {
    out += triangle(cx, t.apex, t.base, t.half + 2, pal.outline);
    out += triangle(cx, t.apex, t.base, t.half, pal.base);
    // 右半阴影
    const span = Math.max(1, t.base - t.apex);
    for (let y = t.apex + 2; y <= t.base; y++) {
      const hw = Math.round(((y - t.apex) / span) * t.half);
      if (hw > 2) out += R(cx + Math.round(hw * 0.3), y, hw - Math.round(hw * 0.3) + 1, 1, pal.dark);
    }
    // 左侧亮边与枝层高光
    for (let y = t.apex + 4; y <= t.base; y += 6) {
      const hw = Math.round(((y - t.apex) / span) * t.half);
      if (hw > 3) out += R(cx - hw + 2, y, Math.min(5, hw - 2), 2, pal.light);
    }
    out += R(cx - 1, t.base - 1, 3, 1, pal.hi);
  }
  return out;
}

/** 灌木：1~3 团像素圆。 */
function bush(cx, groundY, r, opts = {}) {
  const pal = opts.pal || TREE_PAL;
  let out = '';
  out += ellipse(cx + Math.round(r * 0.35), groundY + 1, Math.round(r * 1.05), Math.max(2, Math.round(r * 0.3)), '#3f5f30', ' fill-opacity="0.25"', 2);
  const cy = groundY - Math.round(r * 0.72);
  const blobs = opts.blobs || [
    { dx: -Math.round(r * 0.55), dy: Math.round(r * 0.12), rb: Math.round(r * 0.72) },
    { dx: Math.round(r * 0.5), dy: Math.round(r * 0.18), rb: Math.round(r * 0.66) },
    { dx: 0, dy: -Math.round(r * 0.12), rb: r },
  ];
  for (const b of blobs) out += disc(cx + b.dx, cy + b.dy, b.rb + 2, pal.outline, '', 2);
  for (const b of blobs) out += disc(cx + b.dx, cy + b.dy, b.rb, pal.base, '', 2);
  for (const b of blobs) out += disc(cx + b.dx - 1, cy + b.dy - 2, Math.round(b.rb * 0.8), pal.mid, '', 2);
  for (const b of blobs) out += disc(cx + b.dx - Math.round(b.rb * 0.2), cy + b.dy - Math.round(b.rb * 0.3), Math.round(b.rb * 0.45), pal.light, '', 2);
  out += disc(cx - Math.round(r * 0.3), cy - Math.round(r * 0.45), Math.max(1, Math.round(r * 0.16)), pal.hi, '', 1);
  if (opts.flowers) {
    const rnd = mulberry32(Math.round(cx * 13 + groundY * 7 + r));
    const colors = opts.flowers === true ? ['#f39aa6', '#fbf3dd', '#f7cd5f'] : opts.flowers;
    for (let i = 0; i < Math.max(3, Math.round(r * 0.55)); i++) {
      const a = rnd() * Math.PI * 2;
      const rad = rnd() * r * 0.8;
      const fx = Math.round(cx + Math.cos(a) * rad);
      const fy = Math.round(cy + Math.sin(a) * rad * 0.7);
      const c = colors[Math.floor(rnd() * colors.length)];
      out += R(fx, fy, 2, 2, c);
      out += R(fx, fy + 1, 1, 1, '#ffe27a');
    }
  }
  if (opts.berries) {
    const rnd = mulberry32(Math.round(cx * 17 + groundY * 5 + r + 3));
    for (let i = 0; i < Math.max(3, Math.round(r * 0.5)); i++) {
      const a = rnd() * Math.PI * 2;
      const rad = rnd() * r * 0.72;
      out += R(Math.round(cx + Math.cos(a) * rad), Math.round(cy + Math.sin(a) * rad * 0.7), 2, 2, opts.berries);
    }
  }
  return out;
}

/* ---------------------------- 灯具、长椅、小道具 ---------------------------- */

/** 路灯：灯柱 + 暖色灯罩 + 地面抖动光晕。baseY 为灯座落地点，x 为灯柱中心。 */
function lamp(x, baseY, opts = {}) {
  const { glow = true, h = 30, seed = x + baseY } = opts;
  const topY = baseY - h;
  let out = '';
  if (glow) out += ditherGlow(x, topY + 9, 17, '#ffe694', 0.32, 2, seed);
  // 底座
  out += R(x - 5, baseY - 2, 11, 3, '#2a352e');
  out += R(x - 4, baseY - 4, 9, 3, '#3b4b40');
  out += R(x - 2, baseY - 5, 5, 2, '#4f6354');
  // 灯柱
  out += R(x - 2, topY + 9, 5, h - 11, '#2a352e');
  out += R(x - 1, topY + 10, 3, h - 14, '#3b4b40');
  out += R(x, topY + 11, 1, h - 17, '#5b7462');
  // 灯架
  out += R(x - 4, topY + 8, 9, 2, '#2a352e');
  out += R(x - 3, topY + 9, 7, 2, '#3b4b40');
  // 灯罩
  out += R(x - 5, topY + 0, 11, 10, '#2a352e');
  out += R(x - 4, topY + 1, 9, 8, '#3b4b40');
  out += R(x - 3, topY + 2, 7, 6, '#ffd66b');
  out += R(x - 2, topY + 2, 5, 5, '#fff1b8');
  out += R(x - 1, topY + 3, 3, 3, '#fffbe6');
  out += R(x - 5, topY - 2, 11, 2, '#2a352e');
  out += R(x - 3, topY - 4, 7, 2, '#3b4b40');
  out += R(x - 1, topY - 6, 3, 2, '#2a352e');
  // 灯光溢出（灯罩外沿）
  out += R(x - 7, topY + 3, 2, 4, '#ffe694', ' fill-opacity="0.45"');
  out += R(x + 6, topY + 3, 2, 4, '#ffe694', ' fill-opacity="0.45"');
  return out;
}

/** 木长椅：face = 'south'（靠背在上，面向南/下）或 'north'（靠背在下）。 */
function bench(x, y, w = 30, face = 'south', opts = {}) {
  const leg = opts.leg || '#3f2d20';
  const h = 16;
  let out = '';
  out += ellipse(x + w / 2 + 3, y + h + 1, w / 2, 3, '#3f5f30', ' fill-opacity="0.28"', 1);
  // 外框架
  out += R(x, y, w, h, leg);
  if (face === 'south') {
    // 靠背
    out += R(x + 1, y + 1, w - 2, 5, '#9a663c');
    out += R(x + 2, y + 2, w - 4, 1, '#c08a52');
    out += R(x + 2, y + 4, w - 4, 1, '#7d5231');
    // 坐面
    out += R(x + 1, y + 7, w - 2, 6, '#c08a52');
    out += R(x + 2, y + 8, w - 4, 1, '#e0ab70');
    out += R(x + 2, y + 10, w - 4, 1, '#9a663c');
    out += R(x + 2, y + 12, w - 4, 1, '#8a5b36');
    // 扶手
    out += R(x, y + 5, 3, 8, '#5b4029');
    out += R(x + 1, y + 6, 1, 6, '#8a5c36');
    out += R(x + w - 3, y + 5, 3, 8, '#5b4029');
    out += R(x + w - 2, y + 6, 1, 6, '#8a5c36');
  } else {
    // 坐面
    out += R(x + 1, y + 1, w - 2, 6, '#c08a52');
    out += R(x + 2, y + 2, w - 4, 1, '#e0ab70');
    out += R(x + 2, y + 4, w - 4, 1, '#9a663c');
    out += R(x + 2, y + 6, w - 4, 1, '#8a5b36');
    // 靠背
    out += R(x + 1, y + 9, w - 2, 6, '#9a663c');
    out += R(x + 2, y + 10, w - 4, 1, '#c08a52');
    out += R(x + 2, y + 12, w - 4, 1, '#7d5231');
    // 扶手
    out += R(x, y + 2, 3, 9, '#5b4029');
    out += R(x + 1, y + 3, 1, 7, '#8a5c36');
    out += R(x + w - 3, y + 2, 3, 9, '#5b4029');
    out += R(x + w - 2, y + 3, 1, 7, '#8a5c36');
  }
  // 椅脚
  out += R(x + 2, y + h, 4, 2, leg);
  out += R(x + w - 6, y + h, 4, 2, leg);
  return out;
}

/** 立式邮筒（红色）。x 为邮筒中心，baseY 为落地点。 */
function mailbox(x, baseY, opts = {}) {
  const body = opts.body || '#c2573f';
  let out = '';
  out += R(x - 2, baseY - 18, 4, 18, '#3b2c22');
  out += R(x - 1, baseY - 18, 2, 18, '#8a5c36');
  out += R(x - 16, baseY - 29, 10, 4, '#3b2c22');
  out += R(x - 15, baseY - 28, 8, 2, '#8a5c36');
  // 箱体
  out += rr(x - 11, baseY - 40, 22, 14, 4, '#3b2c22');
  out += rr(x - 10, baseY - 39, 20, 12, 3, body);
  out += R(x - 9, baseY - 38, 18, 2, '#e08a72');
  out += R(x - 9, baseY - 30, 18, 2, '#973f2e');
  out += R(x - 6, baseY - 35, 12, 2, '#3b2c22');
  out += R(x - 5, baseY - 35, 10, 1, '#5a3a2b');
  // 小旗
  out += R(x + 11, baseY - 37, 6, 2, '#e8c04f');
  out += R(x + 15, baseY - 35, 2, 4, '#e8c04f');
  out += R(x + 11, baseY - 37, 2, 4, '#8a5c36');
  return out;
}

/** 自行车（侧视 36×22，含投影）。x/y 为左上角。 */
function bicycle(x, y, opts = {}) {
  const frame = opts.frame || '#3f8a8a';
  const frameDk = opts.frameDk || '#2e6c6c';
  let out = '';
  out += ellipse(x + 18, y + 20, 17, 3, '#3f5f30', ' fill-opacity="0.28"', 1);
  const rw = { x: x + 8, y: y + 15 };
  const fw = { x: x + 29, y: y + 15 };
  for (const w of [rw, fw]) {
    out += ring(w.x, w.y, 8, 2, '#2c2824');
    out += ring(w.x, w.y, 6, 1, '#5b5550');
    out += R(w.x, w.y - 6, 1, 13, '#8b847c');
    out += R(w.x - 6, w.y, 13, 1, '#8b847c');
    out += R(w.x - 1, w.y - 1, 3, 3, '#d9c9a8');
  }
  // 车架
  out += pixelPath([[rw.x, rw.y], [x + 13, y + 6], [x + 23, y + 6], [fw.x, fw.y]], 2, frame);
  out += pixelPath([[x + 13, y + 6], [x + 18, y + 15], [rw.x, rw.y]], 2, frame);
  out += pixelPath([[x + 23, y + 6], [x + 20, y + 15], [x + 18, y + 15]], 2, frameDk);
  // 车座、车把
  out += R(x + 10, y + 3, 8, 3, '#3b2c22');
  out += R(x + 11, y + 3, 5, 1, '#6b4a33');
  out += R(x + 22, y + 2, 6, 2, '#3b2c22');
  out += R(x + 26, y + 2, 2, 4, '#3b2c22');
  // 车篮
  out += R(x + 28, y + 7, 8, 6, '#3b2c22');
  out += R(x + 29, y + 8, 6, 4, '#c08a52');
  out += R(x + 30, y + 9, 1, 2, '#8a5b36');
  out += R(x + 32, y + 9, 1, 2, '#8a5b36');
  out += R(x + 29, y + 7, 6, 1, '#e0ab70');
  return out;
}

/** 木箱。 */
function crate(x, y, w = 20, h = 18) {
  let out = '';
  out += R(x, y, w, h, '#3b2c22');
  out += R(x + 1, y + 1, w - 2, h - 2, '#a9743f');
  out += R(x + 2, y + 2, w - 4, h - 4, '#c08a52');
  out += R(x + 2, y + 2, w - 4, 2, '#ddaa70');
  out += R(x + 2, y + h - 5, w - 4, 3, '#9a663c');
  out += pixelPath([[x + 3, y + 4], [x + w - 4, y + h - 6]], 1, '#8a5b36');
  out += pixelPath([[x + w - 4, y + 4], [x + 3, y + h - 6]], 1, '#8a5b36');
  return out;
}

/** 木桶。 */
function barrel(x, y, w = 14, h = 18) {
  let out = '';
  out += rr(x, y, w, h, 4, '#3b2c22');
  out += rr(x + 1, y + 1, w - 2, h - 2, 3, '#a9743f');
  out += R(x + 2, y + 2, w - 4, 2, '#d39c63');
  out += R(x + 4, y + 1, 2, h - 2, '#c08a52');
  out += R(x + 1, y + 4, w - 2, 2, '#6f5a45');
  out += R(x + 1, y + h - 6, w - 2, 2, '#6f5a45');
  out += R(x + w - 4, y + 2, 2, h - 4, '#8a5b36');
  return out;
}

/* ------------------------------------------------------------------ *
 *  场景 1：草地底色 + 纹理
 * ------------------------------------------------------------------ */
function buildGround() {
  const rnd = mulberry32(0xc0ffee);
  const out = [];
  out.push(R(0, 0, W, H, P.grass));

  // 大块柔和色田（低透明度，让草地有层次但不抢戏）
  const fields = ['#82b860', '#77ac56', '#86bc62', '#7eb35b', '#8ac163', '#79ae57'];
  for (let i = 0; i < 30; i++) {
    const cx = rnd() * W;
    const cy = rnd() * (H - 130);
    const rx = 44 + rnd() * 96;
    const ry = 20 + rnd() * 36;
    out.push(ellipse(cx, cy, rx, ry, fields[i % fields.length], ' fill-opacity="0.4"', 6));
  }

  // 河畔公园的修剪草坪
  out.push(rr(82, 577, 256, 118, 22, '#69a04d'));
  out.push(rr(85, 580, 250, 112, 20, '#8cc267'));
  out.push(rr(92, 587, 236, 98, 16, '#91c76d', ' fill-opacity="0.6"'));

  // 草芽：2px 宽、2~5px 高的小草簇
  const tuftCols = ['#6a9d4c', '#6fa250', '#95c76e', '#99ca72', '#649849'];
  for (let i = 0; i < 560; i++) {
    const x = Math.floor(2 + rnd() * (W - 14));
    const y = Math.floor(6 + rnd() * 680);
    if (y > 688) continue;
    if (y > 584 && y < 688 && x > 88 && x < 338) continue; // 公园草坪保持干净
    const c = tuftCols[Math.floor(rnd() * tuftCols.length)];
    const h1 = 2 + Math.floor(rnd() * 2);
    const h2 = 3 + Math.floor(rnd() * 3);
    const h3 = 2 + Math.floor(rnd() * 2);
    out.push(R(x, y + 4 - h1, 2, h1, c));
    out.push(R(x + 3, y + 5 - h2, 2, h2, c));
    out.push(R(x + 6, y + 4 - h3, 2, h3, c));
  }

  // 零星的野花（小点，不抢眼）
  const fcols = ['#f6e7a6', '#f7b7c2', '#fff6e4', '#c9b0e8'];
  for (let i = 0; i < 100; i++) {
    const x = Math.floor(8 + rnd() * (W - 18));
    const y = Math.floor(10 + rnd() * 678);
    if (y > 686) continue;
    const c = fcols[Math.floor(rnd() * fcols.length)];
    out.push(R(x, y, 2, 2, c));
    out.push(R(x + 2, y + 1, 1, 1, '#f6d36a'));
    out.push(R(x + 1, y + 2, 1, 2, '#5e9246'));
  }

  // 一些三叶草斑块
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(10 + rnd() * (W - 30));
    const y = Math.floor(12 + rnd() * 672);
    if (y > 684) continue;
    out.push(clover(x, y, '#5b9847', '#8cc267'));
  }

  return out.join('\n');
}

/* ------------------------------------------------------------------ *
 *  场景 2：河道与河岸（底部 y≈700~800）
 * ------------------------------------------------------------------ */
const riverBankTop = (x) => 701 + Math.round(1.5 * Math.sin(x / 43) + 1.0 * Math.sin(x / 17 + 1.7) + 0.6 * Math.sin(x / 8 + 0.4));
const riverWaterTop = (x) => riverBankTop(x) + 8 + (Math.sin(x / 23 + 0.4) > 0.55 ? 1 : 0);

function buildRiver() {
  const out = [];
  const rnd = mulberry32(0x51a7e);

  // 草地与沙岸之间的草沿阴影
  out.push(ribbon((x) => riverBankTop(x) - 3, (x) => riverBankTop(x) - 1, '#649548'));
  // 沙岸：上沿受光、主体、近水湿沙
  out.push(ribbon((x) => riverBankTop(x), (x) => riverBankTop(x) + 1, '#ecd8ab'));
  out.push(ribbon((x) => riverBankTop(x) + 2, riverWaterTop, '#d3bb8a'));
  out.push(ribbon((x) => riverWaterTop(x) - 4, (x) => riverWaterTop(x) - 2, '#bda173'));
  out.push(ribbon((x) => riverWaterTop(x) - 1, riverWaterTop, '#8f8a6d'));

  // 水面：浅水 → 深水色带
  out.push(band(riverWaterTop, H - 1, '#529ab5'));
  out.push(band((x) => Math.max(riverWaterTop(x) + 24, 734), H - 1, '#4a91ac'));
  out.push(band((x) => Math.max(riverWaterTop(x) + 50, 760), H - 1, '#4387a3'));
  out.push(band((x) => Math.max(riverWaterTop(x) + 76, 786), H - 1, '#3d7f9b'));
  // 岸边水线的暗影
  out.push(ribbon(riverWaterTop, (x) => riverWaterTop(x) + 1, '#34708a'));

  // 岸边泡沫碎点（只在近岸）
  for (let i = 0; i < 80; i++) {
    const x = Math.floor(6 + rnd() * (W - 20));
    const y = riverWaterTop(x) + 3 + Math.floor(rnd() * 5);
    const len = 4 + Math.floor(rnd() * 10);
    out.push(R(x, y, len, 1, rnd() < 0.5 ? '#8bcddd' : '#a9dfe9', ' fill-opacity="0.8"'));
  }

  // 水波：分层的短横线，偶有波峰
  for (let row = 0; row < 11; row++) {
    const baseY = 720 + row * 8;
    let x = 6 + Math.floor(rnd() * 40);
    while (x < W - 10) {
      const len = 7 + Math.floor(rnd() * 13);
      const y = baseY + Math.floor(rnd() * 3);
      const c = row % 3 === 0 ? '#8fd0e1' : rnd() < 0.5 ? '#7cc3d8' : '#a6dce8';
      const y2 = Math.max(y, riverWaterTop(Math.min(W - 1, x + len)) + 6);
      out.push(R(x, y2, len, 2, c));
      if (rnd() < 0.45) {
        const b = 3 + Math.floor(rnd() * 5);
        out.push(R(x + Math.floor(len * 0.3), y2 - 2, len - b - 2, 2, c));
      }
      if (rnd() < 0.6) out.push(R(x + 1, y2 + 3, Math.max(3, len - 5), 2, '#3d819c'));
      x += len + 10 + Math.floor(rnd() * 34);
    }
  }
  // 闪亮小点
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(8 + rnd() * (W - 16));
    const y = Math.floor(718 + rnd() * 78);
    out.push(R(x, y, 1 + Math.floor(rnd() * 2), 1, '#d6f1f6', ' fill-opacity="0.85"'));
  }

  return out.join('\n');
}

/* ------------------------------------------------------------------ *
 *  场景 3：步行路网（严格按 NAV_NODES / NAV_EDGES 绘制）
 * ------------------------------------------------------------------ */
// 导航节点来自 layout 的成品坐标；绘制土路时要换回设计坐标（设计坐标 × S = 成品坐标）。
function navMap() {
  return Object.fromEntries(NAV_NODES.map((n) => [n.id, { x: (n.x * LAYOUT_SCALE) / S, y: (n.y * LAYOUT_SCALE) / S }]));
}

// 用主街 / 中心主廊 / 滨河横路 / 纵向支路的关键节点推导道路类型，避免坐标被局部摊开后失去分类。
function edgeKind(nodes, a, b) {
  const A = nodes[a];
  const B = nodes[b];
  const near = (v, ref) => Math.abs(v - ref) < 0.75;
  const mainY = nodes.home?.y ?? 285;
  const centerX = nodes.plaza?.x ?? 625;
  const bottomY = nodes.leftBottom?.y ?? 560;
  if (near(A.y, mainY) && near(B.y, mainY)) return 'main';
  if (near(A.x, centerX) && near(B.x, centerX)) return 'center';
  if (near(A.y, bottomY) && near(B.y, bottomY)) return 'bottom';
  if (near(A.x, B.x)) return 'vertical';
  return 'branch';
}

const PATH_WIDTH = { main: 26, center: 26, bottom: 22, vertical: 22, branch: 18 };
const PATH_BORDER = { main: 32, center: 32, bottom: 28, vertical: 28, branch: 24 };

/** 主街石板：铺在土色底上的一排排暖色石块。 */
function mainStreetStones(x0, x1, yTop, rnd) {
  const out = [];
  const cols = ['#e6d1ad', '#dfc8a1', '#ecd9b6', '#d9c19a', '#e3cda7'];
  // 顶部石沿（受光）
  out.push(R(x0, yTop, x1 - x0 + 1, 2, '#f0d9af'));
  out.push(R(x0, yTop + 2, x1 - x0 + 1, 1, '#cba56f'));
  // 4 排石块，每排 5px，高 6px 行距（含 1px 缝）
  for (let row = 0; row < 4; row++) {
    const ry = yTop + 4 + row * 6;
    let cursor = x0 - Math.floor(rnd() * 8);
    while (cursor < x1 + 1) {
      const sw = 9 + Math.floor(rnd() * 8);
      const sx = Math.max(x0, cursor);
      const ex = Math.min(x1 + 1, cursor + sw);
      if (ex > sx) {
        const c = cols[Math.floor(rnd() * cols.length)];
        out.push(R(sx, ry, ex - sx, 5, c));
        out.push(R(sx, ry, ex - sx, 1, '#f4e3c4'));
        out.push(R(sx, ry + 4, ex - sx, 1, '#c2a67c'));
        if (ex - sx > 8 && rnd() < 0.4) out.push(R(sx + 2 + Math.floor(rnd() * 3), ry + 2, 2, 1, '#cbb287'));
      }
      cursor += sw + 1;
    }
  }
  return out;
}

function buildPaths() {
  const nodes = navMap();
  const rnd = mulberry32(0x9a7b34);
  const edges = NAV_EDGES.map(([a, b]) => ({ a, b, kind: edgeKind(nodes, a, b), pts: [[nodes[a].x, nodes[a].y], [nodes[b].x, nodes[b].y]] }));
  const borders = [];
  const surfaces = [];

  // 1) 全部外沿先画，交叉口才不会被后画的边切断
  borders.push(R(217, 269, 677, 32, P.dirtEdge)); // 主街外沿（含两端收口）
  for (const e of edges) {
    if (e.kind === 'main') continue;
    borders.push(pixelPath(e.pts, PATH_BORDER[e.kind], P.dirtEdge));
  }
  // 断头路（咖啡馆 / 便利店 / 公园 / 码头）加圆头收口
  const capTerminals = [
    ['cafe', 24],
    ['store', 24],
    ['park', 24],
    ['dock', 24],
  ];
  for (const [id] of capTerminals) {
    const n = nodes[id];
    borders.push(disc(n.x, n.y, 12, P.dirtEdge, '', 2));
  }
  // 主街两端也做成微圆角
  borders.push(disc(220, 285, 16, P.dirtEdge, '', 2));
  borders.push(disc(890, 285, 16, P.dirtEdge, '', 2));

  // 2) 主街面层：土色底 + 石板 + 亮石沿
  surfaces.push(R(220, 272, 671, 26, '#dab981'));
  surfaces.push(...mainStreetStones(220, 890, 272, rnd));
  // 主街两侧的亮边（石块之外 1px 高光）
  surfaces.push(R(220, 271, 671, 1, '#c9a877'));

  // 3) 其余土路
  for (const e of edges) {
    if (e.kind === 'main') continue;
    surfaces.push(pixelPath(e.pts, PATH_WIDTH[e.kind], P.dirt));
  }
  // 4) 断头路圆头内芯
  for (const [id] of capTerminals) {
    const n = nodes[id];
    surfaces.push(disc(n.x, n.y, 9, P.dirt, '', 2));
  }

  // 5) 土路表面细节：小石子、亮土点、偶尔的落叶
  const speckles = [];
  for (const e of edges) {
    if (e.kind === 'main') continue;
    const [x1, y1] = e.pts[0];
    const [x2, y2] = e.pts[1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    const nx = -uy;
    const ny = ux;
    const w = PATH_WIDTH[e.kind];
    const count = Math.max(2, Math.round(len / 9));
    for (let i = 0; i < count; i++) {
      const t = rnd();
      const off = (rnd() - 0.5) * (w - 6);
      const px = Math.round(x1 + ux * len * t + nx * off);
      const py = Math.round(y1 + uy * len * t + ny * off);
      const kind = rnd();
      if (kind < 0.45) speckles.push(R(px, py, 2, 2, rnd() < 0.5 ? '#e7c99b' : '#c8a26a'));
      else if (kind < 0.8) speckles.push(R(px, py, 3, 2, '#cdae7c'), R(px, py, 2, 1, '#e2c596'));
      else speckles.push(R(px, py, 1, 2, '#bfa06c'));
    }
  }
  // 主街零星小石点
  for (let i = 0; i < 26; i++) {
    const x = 224 + Math.floor(rnd() * 660);
    const y = 294 + Math.floor(rnd() * 3);
    speckles.push(R(x, y, 2, 1, '#c9a877'));
  }

  // 6) 贴着路沿的草芽（只在外沿，不侵入路面）
  const lipTufts = [];
  const tuftSpots = [
    [352, 330], [356, 388], [356, 446], [366, 502], [349, 322], [371, 418],
    [812, 336], [828, 392], [814, 448], [826, 512], [807, 470], [831, 338],
    [430, 563], [480, 552], [542, 571], [588, 551], [642, 559], [704, 572],
    [766, 552], [792, 573], [300, 551], [330, 573], [398, 571], [462, 572],
    [242, 300], [318, 301], [566, 300], [684, 300], [762, 300], [888, 300],
    [922, 300], [1014, 302], [196, 300], [240, 552], [270, 578], [236, 646],
    [326, 590], [256, 560], [896, 640], [856, 636],
  ];
  for (const [x, y] of tuftSpots) {
    lipTufts.push(grassTuft(x, y, rnd() < 0.5 ? '#6a9d4c' : '#7cb25a'));
  }

  const edgeList = edges.map((e) => `${e.a}>${e.b}`).join(' ');
  // 数据属性记录的是放大后的成品坐标（与更新后的 NAV_NODES 对齐；旧 layout 也能自动 ×1.5）。
  const layNodes = Object.fromEntries(NAV_NODES.map((n) => [n.id, { x: n.x * LAYOUT_SCALE, y: n.y * LAYOUT_SCALE }]));
  const edgeNodes = NAV_EDGES.map(
    ([a, b]) => `${a}:${px2(layNodes[a].x)},${px2(layNodes[a].y)}-${b}:${px2(layNodes[b].x)},${px2(layNodes[b].y)}`,
  ).join(' ');
  return G(
    'paths',
    `data-source="shared/layout.mjs" data-edges="${edgeList}" data-edge-coords="${edgeNodes}"`,
    `<g class="path-borders">\n${borders.join('\n')}\n</g>`,
    `<g class="path-surfaces">\n${surfaces.join('\n')}\n</g>`,
    `<g class="path-details">\n${speckles.join('\n')}\n${lipTufts.join('\n')}\n</g>`,
  );
}

/* ---------------------------- 更多小物件 ---------------------------- */

/** 菱形（四角星的基础形）。 */
function diamond(cx, cy, rx, ry, fill, extra = '') {
  let out = '';
  for (let dy = -ry; dy <= ry; dy++) {
    const hw = Math.round(rx * (1 - Math.abs(dy) / Math.max(1, ry)));
    if (hw >= 0) out += R(cx - hw, cy + dy, hw * 2 + 1, 1, fill, extra);
  }
  return out;
}

/** 盆栽：陶盆 + 小灌木 / 花。x 为盆中心，baseY 为盆底。 */
function potPlant(x, baseY, r = 8, opts = {}) {
  const potW = Math.round(r * 1.6) + 2;
  let out = '';
  out += ellipse(x + 2, baseY, potW / 2, 3, '#3f5f30', ' fill-opacity="0.28"', 1);
  out += bush(x, baseY - 11, r, opts);
  out += R(x - potW / 2 - 1, baseY - 12, potW + 2, 3, '#3b2c22');
  out += R(x - potW / 2, baseY - 10, potW, 10, '#3b2c22');
  out += R(x - potW / 2 + 1, baseY - 9, potW - 2, 8, '#b9684a');
  out += R(x - potW / 2 + 2, baseY - 9, 3, 7, '#d68a67');
  out += R(x + 1, baseY - 9, Math.max(2, potW / 2 - 2), 8, '#984f38');
  out += R(x - potW / 2 + 1, baseY - 9, potW - 2, 2, '#d68a67');
  return out;
}

/** 小鸽子（地面觅食，6×6 左右）。 */
function pigeon(x, y, flip = false) {
  const body = '#9aa1ab';
  const light = '#c0c6ce';
  const dark = '#70767f';
  let out = '';
  if (!flip) {
    out += R(x, y + 2, 3, 2, dark);
    out += R(x + 2, y + 1, 4, 3, body);
    out += R(x + 3, y, 2, 2, light);
    out += R(x + 5, y + 2, 2, 2, '#b9bfc8');
    out += R(x + 7, y + 2, 1, 1, '#f0b35a');
    out += R(x + 3, y, 1, 1, '#33302c');
    out += R(x + 3, y + 4, 1, 2, '#e08a6a');
    out += R(x + 5, y + 4, 1, 2, '#e08a6a');
    out += R(x + 2, y + 2, 2, 1, light);
  } else {
    out += R(x + 4, y + 2, 3, 2, dark);
    out += R(x + 1, y + 1, 4, 3, body);
    out += R(x + 2, y, 2, 2, light);
    out += R(x, y + 2, 2, 2, '#b9bfc8');
    out += R(x - 1, y + 2, 1, 1, '#f0b35a');
    out += R(x + 3, y, 1, 1, '#33302c');
    out += R(x + 3, y + 4, 1, 2, '#e08a6a');
    out += R(x + 1, y + 4, 1, 2, '#e08a6a');
    out += R(x + 3, y + 2, 2, 1, light);
  }
  return out;
}

/** 小橘猫（趴卧，约 17×13）。x,y 为左上角。 */
function cat(x, y, opts = {}) {
  const fur = opts.fur || '#f0a85a';
  const shade = opts.shade || '#cf8440';
  const dark = opts.dark || '#3a2a20';
  const light = opts.light || '#fff0d2';
  let out = '';
  out += ellipse(x + 9, y + 12, 8, 2, '#3f5a30', ' fill-opacity="0.28"');
  // 竖起的尾巴
  out += R(x + 13, y, 4, 8, dark);
  out += R(x + 14, y + 1, 2, 6, fur);
  out += R(x + 14, y + 1, 2, 2, light);
  out += R(x + 14, y + 5, 2, 2, shade);
  // 身体与头的外轮廓
  out += rr(x + 3, y + 4, 13, 8, 4, dark);
  out += disc(x + 5, y + 4, 5, dark);
  out += R(x + 1, y - 2, 4, 4, dark);
  out += R(x + 6, y - 2, 4, 4, dark);
  // 填色
  out += rr(x + 4, y + 5, 11, 6, 3, fur);
  out += disc(x + 5, y + 4, 4, fur);
  out += R(x + 2, y - 1, 2, 3, fur);
  out += R(x + 7, y - 1, 2, 3, fur);
  out += R(x + 2, y - 1, 1, 2, '#e89a9a');
  out += R(x + 7, y - 1, 1, 2, '#e89a9a');
  // 花纹
  out += R(x + 9, y + 5, 1, 3, shade);
  out += R(x + 12, y + 6, 1, 3, shade);
  out += R(x + 6, y + 8, 6, 1, shade);
  // 胸口白毛
  out += R(x + 3, y + 8, 3, 2, light);
  // 脸
  out += R(x + 3, y + 4, 1, 1, dark);
  out += R(x + 6, y + 4, 1, 1, dark);
  out += R(x + 5, y + 6, 1, 1, '#d47b7b');
  out += R(x + 4, y + 7, 1, 1, light);
  out += R(x + 6, y + 7, 1, 1, light);
  // 前爪
  out += R(x + 5, y + 10, 3, 2, light);
  out += R(x + 10, y + 10, 3, 2, light);
  return out;
}

/** 小蝴蝶（3×3 翅膀 + 身体）。 */
function butterfly(x, y, c1 = '#f7cd5f', c2 = '#f39aa6') {
  return R(x, y, 2, 2, c1) + R(x + 4, y, 2, 2, c1) + R(x + 1, y + 1, 1, 2, '#4d3c2f') + R(x + 4, y + 1, 1, 2, '#4d3c2f') + R(x, y + 2, 2, 2, c2) + R(x + 4, y + 2, 2, 2, c2);
}

/* ------------------------------------------------------------------ *
 *  喷泉（广场地标）
 * ------------------------------------------------------------------ */
function fountain(cx, cy) {
  const o = [];
  // 铺地上的投影
  o.push(disc(cx + 5, cy + 6, 50, '#b1a284', '', 3));
  // 外池轮廓与石沿
  o.push(disc(cx, cy, 49, '#4f4639', '', 2));
  o.push(disc(cx, cy, 46, '#e7ddc8', '', 2));
  o.push(disc(cx + 2, cy + 3, 44, '#b9ad95', '', 2));
  o.push(disc(cx, cy, 43, '#d8cdb6', '', 2));
  // 石沿接缝
  const joints = [18, 64, 110, 156, 202, 248, 294, 340];
  for (const deg of joints) {
    const a = (deg * Math.PI) / 180;
    const jx = Math.round(cx + Math.cos(a) * 43);
    const jy = Math.round(cy + Math.sin(a) * 43);
    o.push(R(jx, jy, 2, 2, '#a39880'));
  }
  // 内壁与水面
  o.push(disc(cx, cy, 39, '#4f4639', '', 2));
  o.push(disc(cx, cy, 37, '#6b6250', '', 2));
  o.push(disc(cx, cy, 36, '#59a4bf', '', 2));
  o.push(disc(cx, cy, 31, '#63b0ca', '', 2));
  o.push(disc(cx - 3, cy - 3, 26, '#6cb8d0', '', 2));
  // 水面波纹
  const waves = [
    [-18, -12, 9, 2, '#8bcddd'], [8, -18, 7, 2, '#8bcddd'], [-6, 10, 10, 2, '#7ac3d8'],
    [14, 12, 8, 2, '#8bcddd'], [-25, 3, 7, 2, '#7ac3d8'], [20, -4, 6, 2, '#a5dbe6'],
    [-11, 21, 8, 2, '#7ac3d8'], [6, 27, 7, 2, '#a5dbe6'], [-23, -17, 6, 2, '#a5dbe6'],
    [21, 21, 6, 2, '#7ac3d8'], [-30, -6, 4, 2, '#a5dbe6'],
  ];
  for (const [dx, dy, w, h, c] of waves) o.push(R(cx + dx, cy + dy, w, h, c));
  for (const [dx, dy] of [[-12, -20], [16, 4], [-4, 24], [26, 8], [-28, 14], [10, -25]]) {
    o.push(R(cx + dx, cy + dy, 2, 2, '#c6ebf2'));
  }
  // 小金鱼
  o.push(R(cx + 17, cy + 3, 5, 2, '#e8874b'), R(cx + 22, cy + 2, 2, 2, '#f3a86c'), R(cx + 18, cy + 3, 1, 1, '#ffd0a1'));
  o.push(R(cx - 25, cy + 12, 5, 2, '#e8874b'), R(cx - 28, cy + 11, 2, 2, '#f3a86c'), R(cx - 24, cy + 12, 1, 1, '#ffd0a1'));
  // 中心基座
  o.push(disc(cx + 2, cy + 3, 18, '#4f4639', '', 1));
  o.push(disc(cx, cy, 16, '#6b604d', '', 1));
  o.push(disc(cx, cy, 14, '#d9cfb8', '', 1));
  o.push(disc(cx, cy, 11, '#b8ab93', '', 1));
  // 柱身
  o.push(R(cx - 6, cy - 14, 12, 16, '#5a5040'));
  o.push(R(cx - 5, cy - 14, 10, 16, '#d9cfb8'));
  o.push(R(cx - 5, cy - 14, 2, 16, '#f0e7d4'));
  o.push(R(cx + 2, cy - 14, 3, 16, '#b3a68e'));
  // 上水盘
  o.push(disc(cx, cy - 15, 18, '#4f4639', '', 1));
  o.push(disc(cx, cy - 15, 16, '#e7ddc8', '', 1));
  o.push(disc(cx + 1, cy - 13, 14, '#bfb29a', '', 1));
  o.push(disc(cx, cy - 16, 12, '#d5cab4', '', 1));
  o.push(disc(cx, cy - 16, 10, '#6b6250', '', 1));
  o.push(disc(cx, cy - 16, 9, '#6fb9d1', '', 1));
  o.push(disc(cx - 2, cy - 18, 5, '#8fd0e0', '', 1));
  // 顶部小柱与喷头
  o.push(R(cx - 4, cy - 36, 8, 14, '#4f4639'));
  o.push(R(cx - 3, cy - 36, 6, 14, '#d9cfb8'));
  o.push(R(cx - 3, cy - 36, 2, 14, '#f0e7d4'));
  o.push(R(cx + 1, cy - 36, 2, 14, '#b3a68e'));
  o.push(disc(cx, cy - 38, 5, '#4f4639', '', 1));
  o.push(disc(cx, cy - 38, 4, '#e7ddc8', '', 1));
  o.push(disc(cx, cy - 40, 2, '#fff6e2', '', 1));
  // 水花：从顶部喷出，再沿两侧落回水池
  const spray = [
    [0, -46, 2, 6, '#c9eef4'], [-4, -44, 2, 5, '#a7ddeb'], [3, -43, 2, 5, '#c9eef4'],
    [-8, -40, 2, 4, '#a7ddeb'], [8, -40, 2, 4, '#a7ddeb'], [-12, -36, 2, 5, '#c9eef4'],
    [12, -36, 2, 5, '#c9eef4'], [-17, -30, 2, 5, '#a7ddeb'], [17, -29, 2, 5, '#a7ddeb'],
    [-20, -23, 2, 6, '#c9eef4'], [20, -21, 2, 6, '#c9eef4'], [-22, -15, 2, 7, '#a7ddeb'],
    [22, -13, 2, 6, '#a7ddeb'], [-21, -7, 2, 4, '#c9eef4'], [21, -6, 2, 4, '#c9eef4'],
    [-16, -25, 1, 2, '#e8f8fa'], [15, -26, 1, 2, '#e8f8fa'], [0, -48, 2, 2, '#e8f8fa'],
    [-15, -9, 2, 4, '#c9eef4'], [15, -9, 2, 4, '#c9eef4'],
  ];
  for (const [dx, dy, w, h, c] of spray) o.push(R(cx + dx, cy + dy, w, h, c));
  // 溅起的小水珠
  for (const [dx, dy] of [[-26, 4], [25, 6], [-21, 12], [20, 14], [-8, -30], [8, -31], [-30, -8], [29, -5]]) {
    o.push(R(cx + dx, cy + dy, 2, 2, '#e8f8fa'));
  }
  // 水面上的花瓣与小荷叶
  o.push(R(cx - 29, cy + 14, 3, 2, '#f2a8a0'), R(cx - 28, cy + 13, 2, 1, '#f7c8c0'));
  o.push(R(cx + 25, cy - 15, 3, 2, '#fbf3dd'));
  o.push(R(cx + 25, cy + 17, 3, 2, '#f2a8a0'));
  o.push(R(cx - 8, cy + 27, 3, 2, '#f7c8c0'));
  o.push(disc(cx - 21, cy + 20, 4, '#4f8c4a', '', 1));
  o.push(R(cx - 23, cy + 19, 3, 1, '#6aa85c'));
  o.push(disc(cx + 23, cy - 21, 3, '#4f8c4a', '', 1));
  o.push(R(cx + 22, cy - 22, 2, 1, '#6aa85c'));
  // 石沿受光高光
  for (const [dx, dy, w] of [[-38, -18, 6], [-26, -32, 7], [-12, -40, 5], [20, -38, 5], [32, -28, 5]]) {
    o.push(R(cx + dx, cy + dy, w, 2, '#f4ecdc'));
  }
  return o.join('\n');
}

/* ------------------------------------------------------------------ *
 *  地点：喷泉广场（building-plaza）
 * ------------------------------------------------------------------ */
function buildPlaza() {
  const loc = LOCATION_BY_ID.plaza;
  const rnd = mulberry32(0x9a2a);
  const o = [];
  // 广场投影（右下）
  o.push(rr(486, 510, 288, 12, 8, '#3c5a2d', ' fill-opacity="0.22"'));
  o.push(rr(770, 308, 10, 206, 8, '#3c5a2d', ' fill-opacity="0.2"'));
  // 外轮廓、石沿、铺地
  o.push(rr(476, 296, 298, 218, 20, '#3f382d'));
  o.push(rr(479, 299, 292, 212, 18, '#a99c80'));
  o.push(rr(482, 302, 286, 206, 16, '#cfc2a4'));
  o.push(rr(486, 306, 278, 198, 13, '#d5c8aa'));

  // 棋盘格地砖（低对比，避免抢演员）
  for (let row = 0, ty = 309; ty + 16 <= 504; ty += 16, row++) {
    for (let col = 0, tx = 489; tx + 16 <= 765; tx += 16, col++) {
      o.push(R(tx, ty, 16, 16, (row + col) % 2 ? '#d2c5a6' : '#d9cdb0'));
      o.push(R(tx, ty, 16, 1, '#c4b696'));
      o.push(R(tx, ty, 1, 16, '#c4b696'));
    }
  }
  // 四角的深色压边小方块与菱形点缀
  for (const [x, y] of [[496, 316], [752, 316], [496, 488], [752, 488]]) {
    o.push(R(x - 3, y - 3, 7, 7, '#b7aa8d'));
    o.push(diamond(x, y, 3, 3, '#d9cdb0'));
  }
  // 散布在广场上的小花瓣
  for (let i = 0; i < 26; i++) {
    const x = 492 + Math.floor(rnd() * 250);
    const y = 310 + Math.floor(rnd() * 186);
    if (x > 600 && x < 650) continue;
    o.push(R(x, y, 2 + Math.floor(rnd() * 2), 1 + Math.floor(rnd() * 2), rnd() < 0.5 ? '#f2b3aa' : '#fbf1de', ' fill-opacity="0.8"'));
  }

  // 中央步道（与 x=625 的导航主廊重合，通向喷泉广场锚点）
  o.push(R(609, 297, 32, 216, '#6f634d'));
  o.push(R(612, 300, 26, 210, '#e7d8bb'));
  o.push(R(612, 300, 2, 210, '#cdbb98'));
  o.push(R(636, 300, 2, 210, '#cdbb98'));
  o.push(R(614, 300, 1, 210, '#f4e8cf'));
  for (let y = 312; y < 508; y += 12) {
    o.push(R(614, y, 24, 1, '#d3c2a0'));
    const vx = y % 24 === 0 ? 625 : 631;
    o.push(R(vx, y, 1, 12, '#d3c2a0'));
  }
  for (const y of [330, 360, 400, 500]) {
    o.push(diamond(625, y, 4, 4, '#c8aa72'));
    o.push(diamond(625, y, 2, 2, '#efd9a8'));
  }
  // 锚点处的罗盘石徽：用 layout 的广场锚点换算回设计坐标（=625,465），而不是把成品坐标直接当设计坐标用
  const ax = (loc.x * LAYOUT_SCALE) / S;
  const ay = (loc.y * LAYOUT_SCALE) / S;
  o.push(disc(ax, ay, 13, '#6f6048', '', 1));
  o.push(disc(ax, ay, 11, '#e8d8b8', '', 1));
  o.push(disc(ax, ay, 9, '#cbb48a', '', 1));
  o.push(diamond(ax, ay, 3, 10, '#8a6b3f'));
  o.push(diamond(ax, ay, 10, 3, '#8a6b3f'));
  o.push(diamond(ax, ay, 2, 6, '#f3dfb4'));
  o.push(diamond(ax, ay, 6, 2, '#f3dfb4'));
  o.push(diamond(ax, ay, 2, 2, '#e8c27a'));

  // 花坛
  o.push(flowerBed(512, 318, 46, 14, 11));
  o.push(flowerBed(716, 316, 38, 14, 23));

  // 入口花盆（南北两侧）
  o.push(potPlant(596, 322, 7, { flowers: ['#f39aa6', '#fbf3dd', '#f7cd5f'] }));
  o.push(potPlant(654, 322, 7, { flowers: ['#f7cd5f', '#fbf3dd', '#c9b0e8'] }));
  o.push(potPlant(596, 322 + 176, 7, { flowers: ['#f7cd5f', '#f39aa6', '#fbf3dd'] }));
  o.push(potPlant(654, 322 + 176, 7, { flowers: ['#fbf3dd', '#c9b0e8', '#f7cd5f'] }));

  // 路灯（四角）
  o.push(lamp(497, 350, { h: 30, seed: 11 }));
  o.push(lamp(753, 350, { h: 30, seed: 12 }));
  o.push(lamp(497, 500, { h: 30, seed: 13 }));
  o.push(lamp(753, 500, { h: 30, seed: 14 }));

  // 长椅
  o.push(bench(504, 360, 30, 'south'));
  o.push(bench(504, 436, 30, 'south'));
  o.push(bench(664, 478, 32, 'north'));

  // 喷泉（放在步道东南侧，避开 x=625 的主廊）
  o.push(fountain(694, 404));

  // 广场石碑
  o.push(rr(490, 478, 74, 24, 3, '#4a4033'));
  o.push(rr(492, 480, 70, 20, 2, '#cfc1a2'));
  o.push(R(494, 481, 66, 2, '#ecdfc4'));
  o.push(R(492, 496, 70, 3, '#a99a7d'));
  o.push(T(527, 490, '喷泉广场', 14, '#5b4127', { spacing: 2 }));

  // 广场上的猫与鸽子
  o.push(cat(542, 350));
  o.push(pigeon(660, 448));
  o.push(pigeon(706, 458, true));
  o.push(pigeon(668, 438));
  o.push(pigeon(730, 470));
  // 一小片落叶
  o.push(R(566, 460, 3, 2, '#d99b4a'));
  o.push(R(572, 466, 2, 2, '#c9853a'));
  o.push(R(588, 414, 3, 2, '#e0a955'));

  return G(
    'building-plaza',
    `class="location landmark" data-location="plaza" data-name="${loc.name}" data-anchor="${layPt(loc.x, loc.y)}"`,
    o,
  );
}

/* ------------------------------------------------------------------ *
 *  木桥：跨河（x=625 的导航走廊在 y≈696 之后由桥面覆盖）
 * ------------------------------------------------------------------ */
function buildBridge() {
  const o = [];
  // 桥身在水面的投影
  o.push(R(659, 704, 9, 96, '#2c6078', ' fill-opacity="0.55"'));
  // 南岸 / 北岸石墩
  for (const x of [588, 646]) {
    o.push(rr(x, 692, 16, 13, 2, '#3b2c22'));
    o.push(rr(x + 2, 694, 12, 9, 2, '#c9bda2'));
    o.push(R(x + 3, 695, 10, 2, '#e4d8bd'));
    o.push(R(x + 2, 700, 12, 3, '#a3977d'));
  }
  // 桥面外沿
  o.push(R(600, 692, 51, 108, '#3b2c22'));
  o.push(R(603, 695, 45, 105, '#b9824e'));
  // 木板（横向铺板）
  const plankCols = ['#bd8652', '#b57e49', '#c6905a', '#b17a47'];
  for (let y = 695, i = 0; y < 800; y += 5, i++) {
    o.push(R(603, y, 45, 4, plankCols[i % plankCols.length]));
    o.push(R(603, y, 45, 1, '#d9a76f'));
    o.push(R(604, y + 4, 43, 1, '#7e5533'));
    // 木板错缝
    const jx = 610 + ((i * 17) % 30);
    o.push(R(jx, y, 1, 4, '#94633c'));
    // 钉子
    if (i % 2 === 0) {
      o.push(R(606, y + 2, 1, 1, '#5f4229'));
      o.push(R(644, y + 2, 1, 1, '#5f4229'));
    }
  }
  // 中间被踩亮的磨痕
  o.push(R(615, 697, 2, 101, '#d3aa76', ' fill-opacity="0.55"'));
  o.push(R(635, 697, 2, 101, '#d3aa76', ' fill-opacity="0.55"'));
  // 两侧桥帮
  o.push(R(601, 695, 2, 105, '#8a5c36'));
  o.push(R(647, 695, 2, 105, '#7c5333'));

  // 栏杆（两条）：外沿深色木 + 扶手受光面
  for (const side of ['left', 'right']) {
    const rx = side === 'left' ? 591 : 648;
    o.push(R(rx, 694, 12, 106, '#3b2c22'));
    o.push(R(rx + 2, 696, 8, 104, '#9a6a3e'));
    o.push(R(rx + (side === 'left' ? 3 : 2), 696, 2, 104, '#c9945d'));
    o.push(R(rx + (side === 'left' ? 8 : 9), 696, 2, 104, '#6d4a2e'));
    o.push(R(rx + 2, 696, 1, 104, '#e2b87e'));
  }
  // 栏杆立柱 / 柱帽
  const postYs = [696, 726, 756, 786];
  for (const py of postYs) {
    for (const px of [589, 645]) {
      o.push(rr(px, py, 15, 12, 2, '#3b2c22'));
      o.push(rr(px + 1, py + 1, 13, 10, 3, '#b9824e'));
      o.push(R(px + 2, py + 1, 11, 2, '#e0b077'));
      o.push(R(px + 2, py + 8, 11, 3, '#8a5c36'));
      o.push(R(px + 5, py + 2, 5, 2, '#f0c58c'));
      o.push(R(px + 7, py + 3, 1, 5, '#94633c'));
    }
  }
  // 桥头两端的小灯（挂在入口立柱上）
  o.push(lamp(595, 693, { h: 30, seed: 31 }));
  o.push(lamp(655, 693, { h: 30, seed: 32 }));

  return G('bridge', `data-note="bridge at x=937.5, deck y=1042.5-1200, nav node bridge at 937.5,1102.5"`, o);
}

/* ------------------------------------------------------------------ *
 *  建筑通用件
 * ------------------------------------------------------------------ */

/** 阶梯坡屋顶：屋脊 y=ridgeY，檐口 y=eaveY，屋脊半宽 ridgeHalf，檐口半宽 eaveHalf。 */
function shingleRoof(cx, ridgeY, eaveY, ridgeHalf, eaveHalf, pal, seam, cap, opts = {}) {
  const outline = opts.outline || P.outline;
  const bh = opts.bandH || 9;
  const halfAt = (y) => ridgeHalf + ((eaveHalf - ridgeHalf) * (y - ridgeY)) / (eaveY - ridgeY);
  let out = '';
  // 两侧深色轮廓
  for (let y = ridgeY; y <= eaveY; y++) {
    const half = halfAt(y);
    out += R(cx - half - 2, y, half * 2 + 5, 1, outline);
  }
  // 瓦面色带
  for (let y = ridgeY; y <= eaveY; y++) {
    const half = halfAt(y);
    const bi = Math.floor((y - ridgeY) / bh);
    out += R(cx - half, y, half * 2 + 1, 1, pal[bi % pal.length]);
  }
  // 瓦片接缝与错缝竖线
  const seamColor = seam || '#8a3a2a';
  for (let bi = 0; bi * bh <= eaveY - ridgeY; bi++) {
    const y0 = ridgeY + bi * bh;
    const half = Math.floor(halfAt(Math.min(y0 + 2, eaveY)));
    if (bi > 0) out += R(cx - half, y0, half * 2 + 1, 1, seamColor);
    const step = 12;
    const off = (bi % 2) * 6;
    const start = Math.floor(cx - half) + 3;
    for (let x = start + (((off - (start - cx)) % step) + step) % step; x <= cx + half - 4; x += step) {
      if (Math.abs(x - cx) < half - 5) out += R(x, y0 + 2, 1, Math.min(4, bh - 3), seamColor);
    }
  }
  // 屋脊压顶（默认在上端；朝北的建筑用 capAtBottom 把屋脊画在下端）
  const capY = opts.capAtBottom ? eaveY : ridgeY;
  const capHalf = opts.capAtBottom ? eaveHalf : ridgeHalf;
  if (cap) {
    out += R(cx - capHalf - 3, capY - 4, capHalf * 2 + 7, 9, outline);
    out += R(cx - capHalf - 1, capY - 2, capHalf * 2 + 3, 5, cap.deep);
    out += R(cx - capHalf + 1, capY - 2, capHalf * 2 - 1, 1, cap.light);
    out += R(cx - capHalf + 2, capY + 1, capHalf * 2 - 3, 1, cap.mid || cap.deep);
    out += R(cx - capHalf - 2, capY - 2, 4, 5, cap.deep);
    out += R(cx + capHalf - 2, capY - 2, 4, 5, cap.deep);
  }
  return out;
}

/** 门前石板路：外沿 + 受光边 + 错缝石板。从 y0 到 y1。 */
function stoneWalk(x, y0, y1, w = 20) {
  const x0 = Math.round(x - w / 2);
  let out = '';
  out += R(x0 - 2, y0, w + 4, y1 - y0, '#8e7c5f');
  out += R(x0, y0, w, y1 - y0, '#e0cfa9');
  out += R(x0, y0, 2, y1 - y0, '#f2e4c7');
  out += R(x0 + w - 2, y0, 2, y1 - y0, '#c0aa83');
  let row = 0;
  for (let y = y0 + 7; y < y1; y += 8, row++) {
    out += R(x0 + 2, y, w - 4, 1, '#bfa982');
    const jx = x0 + (row % 2 === 0 ? Math.round(w * 0.42) : Math.round(w * 0.62));
    out += R(jx, y - 7, 1, 7, '#bfa982');
  }
  return out;
}

/** 砖墙：底砖色 + 灰缝 + 错缝竖缝 + 少量明暗砖。 */
function brickWall(x, y, w, h, base, mortar, light, seed = 1) {
  const rnd = mulberry32(seed * 65537 + 3);
  let out = R(x, y, w, h, base);
  for (let ry = y + 5; ry < y + h; ry += 6) out += R(x, ry, w, 1, mortar);
  for (let ry = y, row = 0; ry < y + h; ry += 6, row++) {
    for (let bx = x + (row % 2 ? 6 : 0); bx < x + w; bx += 13) {
      out += R(bx, ry, 1, Math.min(5, y + h - ry), mortar);
    }
  }
  for (let i = 0; i < Math.round((w * h) / 230); i++) {
    const bx = x + Math.floor(rnd() * (w - 9));
    const by = y + Math.floor(rnd() * (h - 6));
    out += R(bx, by, 7, 4, rnd() < 0.5 ? light : '#a55d45', ' fill-opacity="0.5"');
  }
  return out;
}

/** 平屋顶女儿墙（便利店）。 */
function flatRoof(x, y, w, h, roof, edge, edgeDk, seed = 1) {
  const rnd = mulberry32(seed * 9176 + 1);
  let out = '';
  out += R(x - 2, y - 2, w + 4, h + 4, P.outline);
  out += R(x, y, w, h, edgeDk);
  out += R(x + 2, y + 2, w - 4, h - 4, roof);
  out += R(x + 2, y + 2, w - 4, 2, edge);
  out += R(x + 2, y + h - 5, w - 4, 3, '#7c9992');
  // 卷材接缝
  for (let rx = x + 26; rx < x + w - 12; rx += 28) out += R(rx, y + 6, 1, h - 11, '#94b0a9');
  for (let ry = y + 24; ry < y + h - 12; ry += 26) out += R(x + 5, ry, w - 10, 1, '#9ab6af');
  // 小碎石点
  for (let i = 0; i < 80; i++) {
    out += R(x + 5 + Math.floor(rnd() * (w - 12)), y + 6 + Math.floor(rnd() * (h - 12)), 1, 1, rnd() < 0.5 ? '#9ebbb4' : '#b6cfc7');
  }
  return out;
}

/* ------------------------------------------------------------------ *
 *  地点：纯纯公寓（building-home）
 * ------------------------------------------------------------------ */
function buildHome() {
  const loc = LOCATION_BY_ID.home;
  const o = [];
  // 地面投影（右、下）
  o.push(R(341, 92, 9, 144, '#3c5a2d', ' fill-opacity="0.22"'));
  o.push(R(112, 236, 238, 9, '#3c5a2d', ' fill-opacity="0.22"'));
  // 炊烟
  o.push(disc(303, 48, 4, '#e7ebe6', ' fill-opacity="0.8"', 2));
  o.push(disc(310, 39, 5, '#e7ebe6', ' fill-opacity="0.68"', 2));
  o.push(disc(318, 30, 4, '#e7ebe6', ' fill-opacity="0.55"', 2));
  // 烟囱
  o.push(R(286, 58, 24, 40, P.outline));
  o.push(R(289, 62, 18, 34, '#a85440'));
  for (let y = 68; y < 94; y += 6) o.push(R(289, y, 18, 1, '#8b4032'));
  o.push(R(291, 62, 3, 32, '#c06a50'));
  o.push(R(303, 62, 4, 32, '#8b4032'));
  o.push(R(283, 52, 30, 10, P.outline));
  o.push(R(285, 54, 26, 7, '#dfcfb0'));
  o.push(R(287, 55, 22, 2, '#f3e7cd'));
  o.push(R(285, 59, 26, 2, '#b39f7b'));
  // 主屋顶（陶土红）
  o.push(
    shingleRoof(
      220, 74, 127, 90, 126,
      ['#cb6143', '#bd563b', '#c65d40', '#b85238', '#c25b3f', '#b55037'],
      '#973e2d',
      { deep: '#7d3324', mid: '#a34831', light: '#e07a55' },
    ),
  );
  // 中央老虎窗
  o.push(triangle(214, 82, 99, 25, P.outline));
  o.push(triangle(214, 86, 97, 21, '#d06a4b'));
  o.push(R(199, 90, 30, 1, '#a34831'));
  o.push(R(204, 86, 8, 1, '#e88a67'));
  o.push(R(198, 97, 34, 29, P.outline));
  o.push(R(200, 99, 30, 25, '#f3e0bb'));
  o.push(R(200, 99, 30, 2, '#d6bd92'));
  o.push(R(203, 101, 24, 20, P.outline));
  o.push(R(205, 103, 20, 16, '#6b4630'));
  o.push(R(207, 105, 16, 12, '#ffd985'));
  o.push(R(207, 105, 16, 5, '#ffe6a4'));
  o.push(R(208, 106, 2, 4, '#fff7dd'));
  o.push(R(214, 105, 2, 12, '#6b4630'));
  o.push(R(207, 110, 16, 2, '#6b4630'));
  o.push(R(200, 120, 30, 3, P.outline));
  o.push(R(201, 120, 28, 2, '#b9824e'));
  // 檐口木封板
  o.push(R(92, 123, 256, 10, P.outline));
  o.push(R(95, 126, 250, 4, '#7d4a2f'));
  o.push(R(95, 126, 250, 1, '#b9824e'));
  o.push(R(95, 129, 250, 1, '#5e3b26'));
  // 墙体
  o.push(R(99, 131, 242, 105, P.outline));
  o.push(R(102, 134, 236, 101, '#f3e0bb'));
  o.push(R(102, 134, 236, 4, '#d9c196'));
  o.push(R(102, 138, 236, 2, '#e6cfa6'));
  // 转角木梁
  o.push(R(102, 138, 7, 89, '#b98a5c'));
  o.push(R(104, 138, 2, 89, '#d3a878'));
  o.push(R(331, 138, 7, 89, '#b98a5c'));
  o.push(R(331, 138, 2, 89, '#d3a878'));
  // 基座石条
  o.push(R(102, 226, 236, 8, '#c9b999'));
  o.push(R(102, 226, 236, 2, '#e6d8bb'));
  o.push(R(102, 232, 236, 2, '#ab9b7d'));
  for (let x = 118; x < 336; x += 22) o.push(R(x, 228, 1, 5, '#a8987a'));

  // 二层窗（两排，共 8 扇暖窗）
  const winCols = [122, 166, 250, 294];
  const row1 = ['warm', 'warm', 'warm', 'warm'];
  const row2 = ['dim', 'warm', 'warm', 'dim'];
  winCols.forEach((x, i) => o.push(windowBox(x, 140, 24, 16, { mode: row1[i], curtains: i % 2 === 0 })));
  winCols.forEach((x, i) => o.push(windowBox(x, 168, 24, 16, { mode: row2[i] })));
  o.push(flowerBox(119, 189, 32, 4));
  o.push(flowerBox(291, 189, 32, 9));

  // 一层大窗 + 灰绿百叶
  const groundWins = [
    { x: 123, mode: 'dim' },
    { x: 289, mode: 'warm' },
  ];
  for (const gw of groundWins) {
    const { x } = gw;
    for (const sx of [x - 10, x + 31]) {
      o.push(R(sx, 203, 8, 21, '#3e4a36'));
      o.push(R(sx + 1, 204, 6, 19, '#7f9a6f'));
      o.push(R(sx + 1, 204, 2, 19, '#95ae84'));
      for (let sy = 206; sy < 222; sy += 4) o.push(R(sx + 2, sy, 4, 1, '#5c7751'));
      o.push(R(sx + 3, 213, 2, 2, '#3e4a36'));
    }
    o.push(windowBox(x, 205, 28, 17, { mode: gw.mode, curtains: true }));
  }

  // 入口木门 + 亮子
  o.push(R(202, 211, 36, 27, P.outline));
  o.push(R(205, 214, 30, 22, '#7a4a2e'));
  o.push(R(208, 214, 24, 5, '#ffd985'));
  o.push(R(208, 214, 24, 2, '#ffe6a4'));
  o.push(R(216, 214, 2, 5, '#5e3a25'));
  o.push(R(224, 214, 2, 5, '#5e3a25'));
  o.push(R(207, 221, 11, 12, '#8d5a3b'));
  o.push(R(222, 221, 11, 12, '#8d5a3b'));
  o.push(R(209, 223, 7, 4, '#9f6a48'));
  o.push(R(224, 223, 7, 4, '#9f6a48'));
  o.push(R(219, 220, 2, 15, '#5e3a25'));
  o.push(R(217, 228, 2, 2, '#e8c06a'));
  o.push(R(221, 228, 2, 2, '#e8c06a'));

  // 门牌「纯纯公寓」
  o.push(R(170, 192, 100, 23, P.outline));
  o.push(R(172, 194, 96, 19, '#e3c07b'));
  o.push(R(175, 197, 90, 13, '#3e2a1d'));
  o.push(R(173, 195, 94, 1, '#f0d79e'));
  o.push(T(220, 203.4, loc.name, 15, '#ffe6a3', { spacing: 2 }));
  o.push(R(177, 198, 2, 2, '#ffd985'));
  o.push(R(261, 198, 2, 2, '#ffd985'));

  // 前院：石板路、花坛、门阶、邮筒、猫、单车、灌木、门口陶盆
  o.push(stoneWalk(220, 239, 272, 18));
  o.push(flowerBed(114, 249, 74, 16, 5));
  o.push(R(198, 236, 44, 5, P.outline));
  o.push(R(200, 236, 40, 3, '#d9c9a8'));
  o.push(R(200, 238, 40, 1, '#a8987a'));
  o.push(mailbox(262, 270));
  o.push(cat(233, 243));
  o.push(bicycle(286, 247, { frame: '#3f8a8a', frameDk: '#2e6c6c' }));
  o.push(bush(333, 266, 7, { flowers: true }));
  o.push(potPlant(193, 238, 6, { flowers: ['#f39aa6', '#fbf3dd'] }));
  o.push(potPlant(247, 238, 6, { flowers: ['#f7cd5f', '#fbf3dd'] }));

  return G(
    'building-home',
    `class="location building" data-location="home" data-name="${loc.name}" data-door="${outPt(220, 235)}" data-anchor="${layPt(loc.x, loc.y)}"`,
    o,
  );
}

/* ------------------------------------------------------------------ *
 *  招牌小图标
 * ------------------------------------------------------------------ */
function openBook(x, y) {
  let o = '';
  o += R(x + 1, y, 4, 1, '#fff7e4');
  o += R(x + 7, y, 4, 1, '#fff7e4');
  o += R(x, y + 1, 5, 7, '#fbf1de');
  o += R(x + 7, y + 1, 5, 7, '#f1e4ca');
  o += R(x + 5, y + 1, 2, 8, '#8a5b36');
  o += R(x + 1, y + 3, 3, 1, '#c9b48d');
  o += R(x + 1, y + 5, 3, 1, '#c9b48d');
  o += R(x + 8, y + 3, 3, 1, '#c9b48d');
  o += R(x + 8, y + 5, 3, 1, '#c9b48d');
  o += R(x + 5, y, 2, 1, '#6b4630');
  return o;
}

function cupIcon(x, y) {
  let o = '';
  // 热气
  o += R(x + 3, y, 2, 2, '#f7ecd2');
  o += R(x + 6, y + 2, 2, 2, '#f7ecd2');
  o += R(x + 9, y, 2, 2, '#f7ecd2');
  // 杯碟
  o += R(x + 1, y + 13, 12, 2, '#e4d3ae');
  o += R(x + 2, y + 12, 10, 1, '#c9b48d');
  // 杯身
  o += R(x + 2, y + 5, 10, 2, '#fff7e4');
  o += R(x + 3, y + 7, 8, 4, '#fff7e4');
  o += R(x + 4, y + 11, 6, 1, '#e4d3ae');
  o += R(x + 3, y + 6, 8, 1, '#b8794a');
  o += R(x + 12, y + 7, 2, 1, '#fff7e4');
  o += R(x + 13, y + 8, 1, 2, '#e4d3ae');
  o += R(x + 12, y + 10, 2, 1, '#fff7e4');
  return o;
}

/** 小铃铛（叮当便利店招牌两侧）。13×13。 */
function bellIcon(x, y) {
  let o = '';
  o += R(x + 5, y, 3, 2, '#f2d47c');
  o += R(x + 4, y + 2, 5, 2, '#f2d47c');
  o += R(x + 3, y + 4, 7, 2, '#f2d47c');
  o += R(x + 2, y + 6, 9, 3, '#f2d47c');
  o += R(x + 1, y + 9, 11, 2, '#e2bd62');
  o += R(x + 2, y + 7, 2, 2, '#ffe9a8');
  o += R(x + 6, y + 11, 3, 2, '#e2bd62');
  return o;
}

/** 便利店橱窗货架：两排商品小色块。 */
function shopShelves(x, y, w, h, seed = 1) {
  const rnd = mulberry32(seed * 4241 + 9);
  const colors = ['#e2573f', '#f2b23c', '#4f9c6e', '#4f86c6', '#f7ecd2', '#c68fcf', '#e88a4e', '#6fb7cd'];
  let out = '';
  const s1 = y + Math.round(h * 0.52);
  const s2 = y + h - 3;
  const rows = [
    { shelf: s1, top: y + 5 },
    { shelf: s2, top: s1 + 4 },
  ];
  for (const row of rows) {
    out += R(x + 2, row.shelf, w - 4, 1, '#8a5b36');
    out += R(x + 2, row.shelf - 1, w - 4, 1, '#c08a52');
    let px = x + 3;
    while (px < x + w - 5) {
      const bw = 3 + Math.floor(rnd() * 3);
      if (px + bw > x + w - 3) break;
      const maxH = row.shelf - row.top;
      const bh = Math.max(2, Math.min(maxH, 3 + Math.floor(rnd() * 5)));
      const c = colors[Math.floor(rnd() * colors.length)];
      out += R(px, row.shelf - bh, bw, bh, c);
      out += R(px, row.shelf - bh, bw, 1, '#fff3da', ' fill-opacity="0.55"');
      if (bh >= 5) out += R(px + 1, row.shelf - bh + 2, bw - 2, 1, '#fff3da', ' fill-opacity="0.35"');
      px += bw + 2;
    }
  }
  return out;
}

/** 屋顶空调外机。 */
function acUnit(x, y, w = 40, h = 28) {
  let o = '';
  o += rr(x - 2, y - 2, w + 4, h + 4, 3, P.outline);
  o += rr(x, y, w, h, 3, '#cfd7d2');
  o += R(x + 1, y + 1, w - 2, 2, '#edf2ec');
  o += R(x + 2, y + 3, w - 4, 1, '#b7c2bc');
  o += R(x + 1, y + h - 4, w - 2, 3, '#97a39f');
  const fx = x + Math.round(w * 0.3);
  const fy = y + Math.round(h * 0.55);
  const fr = Math.round(h * 0.3);
  o += disc(fx, fy, fr + 1, '#3f4b4c', '', 1);
  o += disc(fx, fy, fr, '#8d9a99', '', 1);
  o += disc(fx, fy, Math.max(2, fr - 3), '#5b6868', '', 1);
  o += R(fx - 1, fy - fr + 1, 2, fr * 2 - 1, '#b9c4c2');
  o += R(fx - fr + 1, fy - 1, fr * 2 - 1, 2, '#b9c4c2');
  o += R(fx - 1, fy - 1, 3, 3, '#d9e1de');
  const gx = x + Math.round(w * 0.58);
  for (let gy = y + 6; gy < y + h - 6; gy += 4) o += R(gx, gy, w - (gx - x) - 4, 2, '#7d8a89');
  o += R(gx, y + 5, 1, h - 10, '#b0bcb8');
  return o;
}

/* ------------------------------------------------------------------ *
 *  地点：纸页书店（building-bookstore）
 * ------------------------------------------------------------------ */
function buildBookstore() {
  const loc = LOCATION_BY_ID.bookstore;
  const o = [];
  // 投影
  o.push(R(601, 98, 9, 131, '#3c5a2d', ' fill-opacity="0.22"'));
  o.push(R(440, 225, 166, 9, '#3c5a2d', ' fill-opacity="0.22"'));
  // 炊烟与烟囱
  o.push(disc(463, 58, 3, '#e7ebe6', ' fill-opacity="0.78"', 2));
  o.push(disc(469, 50, 4, '#e7ebe6', ' fill-opacity="0.65"', 2));
  o.push(disc(475, 42, 3, '#e7ebe6', ' fill-opacity="0.52"', 2));
  o.push(R(444, 66, 20, 34, P.outline));
  o.push(R(447, 69, 14, 30, '#a85440'));
  for (let y = 75; y < 98; y += 6) o.push(R(447, y, 14, 1, '#8b4032'));
  o.push(R(449, 69, 3, 28, '#c06a50'));
  o.push(R(441, 60, 26, 10, P.outline));
  o.push(R(443, 62, 22, 7, '#dfcfb0'));
  o.push(R(445, 63, 18, 2, '#f3e7cd'));
  o.push(R(443, 67, 22, 2, '#b39f7b'));
  // 墨绿大屋顶
  o.push(
    shingleRoof(
      515, 84, 138, 58, 93,
      ['#528463', '#48775a', '#4d7e5f', '#44735a', '#4f8162', '#477659'],
      '#365c46',
      { deep: '#2e5140', mid: '#3e6b50', light: '#6d9f7e' },
    ),
  );
  // 中央交叉山墙 + 圆窗
  o.push(triangle(515, 78, 102, 38, P.outline));
  o.push(triangle(515, 82, 100, 34, '#548665'));
  o.push(R(503, 88, 25, 1, '#3c664b'));
  o.push(R(493, 93, 44, 1, '#3c664b'));
  o.push(R(499, 86, 8, 1, '#6d9f7e'));
  o.push(R(490, 91, 8, 1, '#6d9f7e'));
  o.push(R(484, 100, 62, 36, P.outline));
  o.push(R(487, 103, 56, 31, '#f2e0bc'));
  o.push(R(487, 103, 56, 2, '#d6bd92'));
  o.push(R(487, 103, 5, 31, '#8a5f3f'));
  o.push(R(538, 103, 5, 31, '#8a5f3f'));
  o.push(R(487, 131, 56, 3, '#8a5f3f'));
  o.push(disc(515, 116, 13, P.outline));
  o.push(disc(515, 116, 11, '#8a5f3f'));
  o.push(disc(515, 116, 9, '#ffd985'));
  o.push(disc(513, 114, 4, '#ffe6a4'));
  o.push(R(511, 112, 2, 4, '#fff7dd'));
  o.push(R(514, 108, 2, 17, '#6b4630'));
  o.push(R(507, 115, 17, 2, '#6b4630'));
  // 檐口木封板
  o.push(R(420, 135, 170, 9, P.outline));
  o.push(R(423, 138, 164, 4, '#7d4a2f'));
  o.push(R(423, 138, 164, 1, '#b9824e'));
  // 墙体
  o.push(R(430, 139, 170, 87, P.outline));
  o.push(R(433, 142, 164, 81, '#f2e0bc'));
  o.push(R(433, 142, 164, 3, '#d6bd92'));
  o.push(R(433, 142, 7, 81, '#7a5236'));
  o.push(R(435, 142, 2, 81, '#9a6c4a'));
  o.push(R(590, 142, 7, 81, '#7a5236'));
  o.push(R(590, 142, 2, 81, '#9a6c4a'));
  o.push(R(433, 186, 164, 5, P.outline));
  o.push(R(435, 187, 160, 3, '#7a5236'));
  o.push(R(435, 187, 160, 1, '#9a6c4a'));

  // 店招「纸页书店」
  o.push(R(436, 142, 158, 24, P.outline));
  o.push(R(439, 145, 152, 18, '#e3c07b'));
  o.push(R(442, 148, 146, 12, '#2f5a45'));
  o.push(R(440, 146, 150, 1, '#f2dca6'));
  o.push(openBook(450, 150));
  o.push(openBook(568, 150));
  o.push(T(515, 154, loc.name, 15, '#ffe9b0', { spacing: 2 }));

  // 二层三扇窗
  o.push(windowBox(451, 169, 24, 15, { mode: 'warm', curtains: true, sill: false }));
  o.push(windowBox(503, 169, 24, 15, { mode: 'warm', sill: false }));
  o.push(windowBox(555, 169, 24, 15, { mode: 'dim', curtains: true, sill: false }));

  // 一层橱窗（书脊陈列）
  o.push(windowBox(442, 198, 44, 20, { mode: 'warm', sill: true }));
  o.push(R(447, 212, 4, 6, '#c2573f'));
  o.push(R(452, 210, 3, 8, '#4f86a6'));
  o.push(R(456, 213, 4, 5, '#e3b24f'));
  o.push(R(461, 211, 3, 7, '#5e9c49'));
  o.push(R(465, 209, 4, 9, '#b77fb0'));
  o.push(R(470, 212, 4, 6, '#d0703d'));
  o.push(R(446, 215, 28, 1, '#8a5b36'));
  o.push(R(447, 212, 4, 1, '#fff3da', ' fill-opacity="0.55"'));
  o.push(R(465, 209, 4, 1, '#fff3da', ' fill-opacity="0.55"'));
  o.push(windowBox(544, 198, 44, 20, { mode: 'warm', sill: true }));
  o.push(R(548, 212, 4, 6, '#e3b24f'));
  o.push(R(553, 209, 4, 9, '#c2573f'));
  o.push(R(558, 211, 3, 7, '#4f86a6'));
  o.push(R(562, 210, 3, 8, '#5e9c49'));
  o.push(R(566, 213, 4, 5, '#f2e0bb'));
  o.push(R(571, 211, 4, 7, '#b77fb0'));
  o.push(R(577, 212, 4, 6, '#d0703d'));
  o.push(R(547, 215, 30, 1, '#8a5b36'));
  o.push(R(553, 209, 4, 1, '#fff3da', ' fill-opacity="0.55"'));
  o.push(R(571, 211, 4, 1, '#fff3da', ' fill-opacity="0.55"'));
  o.push(flowerBox(441, 221, 46, 6));
  o.push(flowerBox(543, 221, 46, 15));

  // 书店木门
  o.push(R(498, 200, 34, 27, P.outline));
  o.push(R(501, 203, 28, 22, '#7a4a2e'));
  o.push(R(504, 203, 22, 5, '#ffd985'));
  o.push(R(504, 203, 22, 2, '#ffe6a4'));
  o.push(R(511, 203, 2, 5, '#5e3a25'));
  o.push(R(519, 203, 2, 5, '#5e3a25'));
  o.push(R(504, 211, 10, 12, '#8d5a3b'));
  o.push(R(518, 211, 8, 12, '#8d5a3b'));
  o.push(R(506, 213, 6, 4, '#9f6a48'));
  o.push(R(520, 213, 4, 4, '#9f6a48'));
  o.push(R(516, 218, 2, 2, '#e8c06a'));

  // 爬山虎
  const ivy = [
    [427, 119, 5, 3], [433, 124, 5, 3], [429, 130, 6, 3], [438, 134, 5, 3], [431, 140, 6, 3],
    [435, 148, 4, 3], [432, 156, 5, 3], [438, 163, 4, 3], [433, 171, 5, 3], [430, 179, 4, 3],
    [436, 187, 5, 3], [432, 195, 5, 3], [439, 202, 4, 3], [433, 210, 5, 2],
  ];
  for (const [x, y, w, h] of ivy) {
    o.push(R(x, y, w, h, '#3f7a45'));
    o.push(R(x + 1, y, w - 2, 1, '#5a9a5b'));
    o.push(R(x, y + 1, 1, Math.max(1, h - 1), '#4f8c50'));
    o.push(R(x + w - 1, y + 1, 1, Math.max(1, h - 1), '#2f6339'));
  }

  // 前院：石板路、门阶、书车、黑猫、小黑板、盆栽、旧书堆
  o.push(stoneWalk(515, 228, 272, 18));
  o.push(R(490, 224, 50, 6, P.outline));
  o.push(R(492, 224, 46, 4, '#d9c9a8'));
  o.push(R(492, 227, 46, 1, '#a8987a'));

  // 书车
  o.push(ellipse(465, 267, 27, 4, '#3f5f30', ' fill-opacity="0.25"'));
  // 车轮
  o.push(ring(450, 262, 6, 2, '#3b2c22'));
  o.push(ring(450, 262, 3, 1, '#8a5b36'));
  o.push(R(449, 261, 3, 3, '#e0b077'));
  o.push(ring(478, 262, 6, 2, '#3b2c22'));
  o.push(ring(478, 262, 3, 1, '#8a5b36'));
  o.push(R(477, 261, 3, 3, '#e0b077'));
  // 车身
  o.push(R(440, 246, 46, 16, P.outline));
  o.push(R(442, 248, 42, 12, '#a9743f'));
  o.push(R(442, 248, 42, 2, '#d9a36a'));
  o.push(R(442, 257, 42, 3, '#8a5b36'));
  o.push(R(442, 249, 2, 9, '#c08a52'));
  o.push(R(482, 250, 2, 9, '#7c5333'));
  // 书车把手
  o.push(pixelPath([[486, 252], [493, 245]], 3, P.outline));
  o.push(pixelPath([[486, 251], [492, 245]], 1, '#c08a52'));
  // 车上的书
  const bookCols = ['#c2573f', '#4f86a6', '#e3b24f', '#5e9c49', '#b77fb0', '#f2e0bb', '#d0703d', '#3f7f8a'];
  let bx = 444;
  let bi = 0;
  while (bx < 480) {
    const bw = 3 + (bi % 2);
    const bh = 8 + ((bi * 3) % 4);
    const c = bookCols[bi % bookCols.length];
    o.push(R(bx, 247 - bh, bw, bh, '#3b2c22'));
    o.push(R(bx, 247 - bh + 1, bw - 1, bh - 1, c));
    o.push(R(bx, 247 - bh + 1, bw - 1, 1, '#fff3da', ' fill-opacity="0.55"'));
    o.push(R(bx + 1, 248, bw - 2, 1, '#3b2c22', ' fill-opacity="0.45"'));
    bx += bw + 1;
    bi++;
  }
  // 车身小招牌：旧书
  o.push(R(447, 250, 24, 10, '#3b2c22'));
  o.push(R(449, 251, 20, 8, '#2f3f3a'));
  o.push(openBook(451, 251));
  o.push(R(465, 254, 3, 1, '#f0e4c6'));
  o.push(R(465, 256, 2, 1, '#f0e4c6'));

  // 黑猫
  o.push(cat(532, 245, { fur: '#5a5a66', shade: '#3f3f4a', light: '#e8e4dc' }));
  // A 字小黑板
  o.push(R(555, 246, 26, 27, P.outline));
  o.push(R(558, 249, 20, 21, '#a9743f'));
  o.push(R(560, 251, 16, 15, '#263331'));
  o.push(openBook(562, 253));
  o.push(R(562, 262, 12, 1, '#f0e4c6'));
  o.push(R(564, 264, 8, 1, '#c9b48d'));
  o.push(R(557, 270, 4, 3, '#3b2c22'));
  o.push(R(575, 270, 4, 3, '#3b2c22'));
  // 门口旧书堆
  o.push(R(491, 267, 13, 3, '#3b2c22'));
  o.push(R(492, 265, 11, 2, '#c2573f'));
  o.push(R(492, 262, 11, 3, '#3b2c22'));
  o.push(R(493, 262, 9, 2, '#4f86a6'));
  o.push(R(493, 259, 9, 3, '#3b2c22'));
  o.push(R(494, 259, 7, 2, '#e3b24f'));
  o.push(R(494, 260, 2, 1, '#fff3da', ' fill-opacity="0.6"'));
  // 盆栽
  o.push(potPlant(589, 268, 6, { flowers: ['#f7cd5f', '#fbf3dd'] }));

  return G(
    'building-bookstore',
    `class="location building" data-location="bookstore" data-name="${loc.name}" data-door="${outPt(515, 225)}" data-anchor="${layPt(loc.x, loc.y)}"`,
    o,
  );
}

/* ------------------------------------------------------------------ *
 *  地点：铁树健身房（building-gym）
 * ------------------------------------------------------------------ */
function buildGym() {
  const loc = LOCATION_BY_ID.gym;
  const o = [];
  // 投影
  o.push(R(1001, 92, 9, 134, '#3c5a2d', ' fill-opacity="0.22"'));
  o.push(R(792, 225, 218, 9, '#3c5a2d', ' fill-opacity="0.22"'));
  // 屋顶广告牌支柱
  o.push(R(828, 84, 7, 20, P.outline));
  o.push(R(829, 85, 5, 18, '#6f4a2e'));
  o.push(R(946, 84, 7, 20, P.outline));
  o.push(R(947, 85, 5, 18, '#6f4a2e'));
  // 石板蓝屋顶
  o.push(
    shingleRoof(
      890, 96, 143, 40, 112,
      ['#567083', '#4c6577', '#587386', '#4a6274', '#536c7e', '#4d6678'],
      '#374c5b',
      { deep: '#2e404d', mid: '#415868', light: '#86a0b2' },
    ),
  );
  // 两扇天窗
  for (const sx of [830, 918]) {
    o.push(R(sx - 2, 110, 36, 18, P.outline));
    o.push(R(sx, 112, 32, 14, '#e3d3b3'));
    o.push(R(sx + 2, 114, 28, 10, '#ffd98c'));
    o.push(R(sx + 2, 114, 28, 4, '#ffe9b5'));
    o.push(R(sx + 2, 114, 3, 7, '#fff7e0'));
    o.push(R(sx + 15, 114, 2, 10, '#6b5a45'));
    o.push(R(sx + 2, 119, 28, 2, '#6b5a45'));
    o.push(R(sx, 124, 32, 2, '#b9a47e'));
  }
  // 屋顶通风帽
  o.push(disc(800, 104, 6, P.outline));
  o.push(disc(800, 104, 4, '#8e9a99'));
  o.push(disc(800, 102, 2, '#c9d1cf'));
  o.push(disc(978, 108, 5, P.outline));
  o.push(disc(978, 108, 3, '#8e9a99'));
  // 檐口
  o.push(R(773, 139, 234, 10, P.outline));
  o.push(R(776, 142, 228, 4, '#6a4a32'));
  o.push(R(776, 142, 228, 1, '#a97a4e'));

  // 屋顶大招牌「铁树健身房」
  o.push(R(803, 53, 174, 36, P.outline));
  o.push(R(806, 56, 168, 30, '#e3c07b'));
  o.push(R(809, 59, 162, 24, '#26313f'));
  o.push(R(806, 56, 168, 1, '#f2dca6'));
  const db = (x, y) => {
    let s = '';
    s += R(x, y + 2, 3, 4, '#f2d47c');
    s += R(x + 3, y, 3, 8, '#f2d47c');
    s += R(x + 6, y + 3, 5, 2, '#f2d47c');
    s += R(x + 11, y, 3, 8, '#f2d47c');
    s += R(x + 14, y + 2, 3, 4, '#f2d47c');
    s += R(x + 4, y + 5, 1, 3, '#c39a55');
    s += R(x + 12, y + 5, 1, 3, '#c39a55');
    s += R(x, y + 2, 3, 1, '#ffe9a8');
    s += R(x + 14, y + 2, 3, 1, '#ffe9a8');
    return s;
  };
  o.push(db(817, 67));
  o.push(db(947, 67));
  o.push(T(890, 71, loc.name, 15, '#ffe4a3', { spacing: 2 }));

  // 砖墙
  o.push(R(778, 145, 224, 83, P.outline));
  o.push(brickWall(781, 148, 218, 77, P.brick, '#98523d', '#c77c5d', 2));
  // 墙脚石条
  o.push(R(781, 217, 218, 8, '#c5b597'));
  o.push(R(781, 217, 218, 2, '#e2d5b9'));
  o.push(R(781, 224, 218, 1, '#9a8c72'));
  for (let x = 796; x < 998; x += 26) o.push(R(x, 219, 1, 5, '#a8987a'));

  // 暖窗两侧（钢框大窗）
  for (const wx of [804, 920]) {
    o.push(windowBox(wx, 162, 56, 32, { mode: 'warm', frame: '#33414c', frameHi: '#5b6a76', outer: '#2b241d', sill: true }));
    o.push(R(wx + 18, 162, 2, 32, '#33414c'));
    o.push(R(wx + 36, 162, 2, 32, '#33414c'));
    o.push(R(wx, 162, 56, 4, '#ffe6a4'));
    o.push(R(wx + 5, 166, 3, 11, '#fff7dd', ' fill-opacity="0.7"'));
    // 窗内运动剪影：左边跑步机，右边哑铃架
    if (wx === 804) {
      o.push(R(wx + 6, 183, 24, 3, '#8a5a3a'));
      o.push(R(wx + 8, 176, 2, 7, '#8a5a3a'));
      o.push(R(wx + 26, 179, 2, 4, '#8a5a3a'));
      o.push(R(wx + 8, 176, 22, 2, '#8a5a3a'));
      o.push(R(wx + 14, 172, 5, 4, '#8a5a3a'));
      o.push(R(wx + 15, 168, 5, 5, '#8a5a3a'));
    } else {
      o.push(R(wx + 8, 186, 30, 2, '#8a5a3a'));
      for (let i = 0; i < 3; i++) {
        o.push(R(wx + 10 + i * 10, 179, 3, 7, '#8a5a3a'));
        o.push(R(wx + 17 + i * 10, 179, 3, 7, '#8a5a3a'));
        o.push(R(wx + 13 + i * 10, 181, 4, 2, '#8a5a3a'));
      }
    }
  }

  // 门楣徽记（哑铃小匾）
  o.push(R(875, 150, 31, 20, '#2b241d'));
  o.push(R(877, 152, 27, 16, '#d7b05c'));
  o.push(R(879, 154, 23, 12, '#26313f'));
  o.push(R(882, 158, 3, 4, '#f2d47c'));
  o.push(R(885, 156, 2, 8, '#f2d47c'));
  o.push(R(887, 159, 7, 2, '#f2d47c'));
  o.push(R(894, 156, 2, 8, '#f2d47c'));
  o.push(R(896, 158, 3, 4, '#f2d47c'));

  // 壁灯两盏 + 光晕
  for (const sx of [867, 913]) {
    o.push(ditherGlow(sx, 178, 10, '#ffe694', 0.34, 2, sx));
    o.push(R(sx - 3, 172, 6, 2, '#2b241d'));
    o.push(R(sx - 3, 174, 6, 9, '#2b241d'));
    o.push(R(sx - 2, 175, 4, 7, '#ffd985'));
    o.push(R(sx - 1, 176, 2, 4, '#fff1b8'));
    o.push(R(sx - 4, 171, 8, 2, '#3a4650'));
  }

  // 玻璃双开门
  o.push(R(868, 192, 44, 35, P.outline));
  o.push(R(871, 195, 38, 30, '#35424d'));
  o.push(R(875, 199, 13, 21, '#ffd985'));
  o.push(R(892, 199, 13, 21, '#ffd985'));
  o.push(R(875, 199, 13, 6, '#ffe6a4'));
  o.push(R(892, 199, 13, 6, '#ffe6a4'));
  o.push(R(877, 201, 2, 9, '#fff7dd', ' fill-opacity="0.7"'));
  o.push(R(894, 201, 2, 9, '#fff7dd', ' fill-opacity="0.7"'));
  o.push(R(888, 195, 4, 30, '#2b3540'));
  o.push(R(885, 210, 2, 8, '#e3c98a'));
  o.push(R(893, 210, 2, 8, '#e3c98a'));
  o.push(R(871, 195, 38, 3, '#4a5a67'));

  // 门前条纹雨棚（石板灰 + 米色）
  o.push(R(858, 186, 64, 13, P.outline));
  for (let i = 0; i < 8; i++) {
    const sx = 862 + i * 7;
    const dark = i % 2 === 0;
    o.push(R(sx, 188, 7, 7, dark ? '#3e4f5d' : '#f2e0bb'));
    o.push(R(sx, 188, 7, 1, dark ? '#5b6f80' : '#fff6e2'));
    o.push(R(sx, 194, 7, 2, dark ? '#2d3b47' : '#dbc7a2'));
    o.push(R(sx + 1, 196, 5, 2, dark ? '#34434f' : '#e6d4b3'));
  }

  // 前院
  o.push(stoneWalk(890, 229, 272, 18));
  o.push(R(862, 225, 56, 5, P.outline));
  o.push(R(864, 225, 52, 3, '#cdbd9e'));
  o.push(R(864, 227, 52, 1, '#9c8d72'));
  // 哑铃架
  o.push(ellipse(821, 268, 24, 3, '#3f5f30', ' fill-opacity="0.25"'));
  o.push(R(800, 254, 44, 4, P.outline));
  o.push(R(801, 255, 42, 2, '#8a5c36'));
  o.push(R(803, 255, 42, 1, '#b9824e'));
  o.push(R(804, 258, 4, 10, P.outline));
  o.push(R(805, 258, 2, 9, '#8a5c36'));
  o.push(R(836, 258, 4, 10, P.outline));
  o.push(R(837, 258, 2, 9, '#8a5c36'));
  for (let i = 0; i < 3; i++) {
    const dx = 803 + i * 14;
    o.push(R(dx, 245, 3, 9, '#3b2c22'));
    o.push(R(dx, 246, 3, 7, '#8a9698'));
    o.push(R(dx + 2, 246, 1, 7, '#c3cdcd'));
    o.push(R(dx + 10, 245, 3, 9, '#3b2c22'));
    o.push(R(dx + 10, 246, 3, 7, '#8a9698'));
    o.push(R(dx + 12, 246, 1, 7, '#c3cdcd'));
    o.push(R(dx + 3, 248, 7, 3, '#3b2c22'));
    o.push(R(dx + 3, 249, 7, 1, '#c9b28a'));
  }
  // 门前小树
  o.push(roundTree(862, 268, 11, { trunkH: 10 }));
  // 长椅、水壶铃、盆栽
  o.push(bench(922, 250, 30, 'south'));
  o.push(disc(964, 262, 6, '#3b2c22'));
  o.push(disc(964, 262, 4, '#6f7b7d'));
  o.push(R(963, 260, 3, 2, '#9aa5a7'));
  o.push(R(962, 255, 5, 3, '#3b2c22'));
  o.push(R(963, 255, 3, 2, '#8a9698'));
  o.push(potPlant(984, 268, 7, { flowers: ['#f7cd5f', '#f39aa6'] }));
  o.push(grassTuft(908, 254, '#6a9d4c'));
  o.push(grassTuft(976, 268, '#6a9d4c'));

  return G(
    'building-gym',
    `class="location building" data-location="gym" data-name="${loc.name}" data-door="${outPt(890, 225)}" data-anchor="${layPt(loc.x, loc.y)}"`,
    o,
  );
}

/* ------------------------------------------------------------------ *
 *  地点：街角咖啡（building-cafe）—— 门朝北，面向主街
 * ------------------------------------------------------------------ */
function buildCafe() {
  const loc = LOCATION_BY_ID.cafe;
  const o = [];
  // 投影
  o.push(R(326, 360, 9, 142, '#3c5a2d', ' fill-opacity="0.22"'));
  o.push(R(105, 501, 229, 9, '#3c5a2d', ' fill-opacity="0.22"'));
  // 门前石台与门垫（雨棚下）
  o.push(R(181, 327, 58, 24, '#8a7a5e'));
  o.push(R(184, 327, 52, 24, '#e0cfa9'));
  o.push(R(184, 327, 2, 24, '#f2e4c7'));
  o.push(R(234, 327, 2, 24, '#c0aa83'));
  o.push(R(184, 338, 52, 1, '#bfa982'));
  o.push(R(191, 327, 1, 11, '#bfa982'));
  o.push(R(217, 327, 1, 11, '#bfa982'));
  o.push(R(198, 331, 24, 8, P.outline));
  o.push(R(200, 332, 20, 6, '#b9584a'));
  o.push(R(201, 333, 18, 1, '#f0c9a8'));
  o.push(R(201, 336, 18, 1, '#8f3f35'));

  // 青绿色坡屋顶（屋脊在下端）
  o.push(
    shingleRoof(
      210, 396, 496, 126, 74,
      ['#41807c', '#3a7471', '#44847f', '#38706e', '#3f7b78', '#3a7572'],
      '#2a5554',
      { deep: '#214544', mid: '#2f5f5d', light: '#6aa7a1' },
      { capAtBottom: true },
    ),
  );
  // 烟囱与炊烟
  o.push(disc(146, 446, 3, '#e7ebe6', ' fill-opacity="0.78"', 2));
  o.push(disc(142, 438, 4, '#e7ebe6', ' fill-opacity="0.62"', 2));
  o.push(disc(149, 430, 3, '#e7ebe6', ' fill-opacity="0.5"', 2));
  o.push(R(136, 458, 20, 28, P.outline));
  o.push(R(139, 461, 14, 24, '#b4674b'));
  for (let y = 466; y < 484; y += 6) o.push(R(139, y, 14, 1, '#98523d'));
  o.push(R(141, 461, 3, 22, '#c77c5d'));
  o.push(R(133, 454, 26, 8, P.outline));
  o.push(R(135, 456, 22, 4, '#dfcfb0'));
  o.push(R(136, 456, 20, 1, '#f3e7cd'));
  // 屋顶老虎窗（小阁楼窗）
  o.push(R(232, 452, 30, 30, P.outline));
  o.push(triangle(247, 440, 454, 19, P.outline));
  o.push(triangle(247, 443, 452, 15, '#d06a4b'));
  o.push(R(234, 454, 26, 26, '#f2e0bb'));
  o.push(R(238, 458, 18, 16, P.outline));
  o.push(R(240, 460, 14, 12, '#6b4630'));
  o.push(R(242, 462, 10, 8, '#ffd985'));
  o.push(R(246, 462, 2, 8, '#6b4630'));
  o.push(R(242, 466, 10, 2, '#6b4630'));
  // 天窗
  o.push(R(264, 438, 36, 22, P.outline));
  o.push(R(266, 440, 32, 18, '#e3d3b3'));
  o.push(R(268, 442, 28, 14, '#ffd98c'));
  o.push(R(268, 442, 28, 5, '#ffe9b5'));
  o.push(R(270, 444, 3, 8, '#fff7e0'));
  o.push(R(281, 442, 2, 14, '#6b5a45'));
  o.push(R(268, 449, 28, 2, '#6b5a45'));
  // 屋顶上的猫
  o.push(cat(176, 467));

  // 招牌「街角咖啡」（屋顶）
  o.push(R(160, 430, 5, 8, '#3b2c22'));
  o.push(R(275, 430, 5, 8, '#3b2c22'));
  o.push(R(142, 402, 156, 34, P.outline));
  o.push(R(146, 406, 148, 26, '#2f5a55'));
  o.push(R(148, 408, 144, 1, '#e0bd76'));
  o.push(R(148, 430, 144, 1, '#e0bd76'));
  o.push(R(148, 408, 1, 23, '#e0bd76'));
  o.push(R(291, 408, 1, 23, '#e0bd76'));
  o.push(T(214, 419, loc.name, 16, '#ffedbd', { spacing: 3 }));
  o.push(cupIcon(262, 411));

  // 檐口
  o.push(R(84, 393, 252, 7, P.outline));
  o.push(R(87, 395, 246, 3, '#7a4a2e'));
  o.push(R(87, 395, 246, 1, '#c08a52'));

  // 墙体
  o.push(R(93, 349, 234, 49, P.outline));
  o.push(R(96, 350, 228, 45, '#f2e0bc'));
  o.push(R(96, 350, 5, 45, '#8a5b36'));
  o.push(R(98, 350, 2, 45, '#b07a4c'));
  o.push(R(319, 350, 5, 45, '#8a5b36'));
  o.push(R(319, 350, 2, 45, '#b07a4c'));

  // 右侧壁灯光晕
  o.push(ditherGlow(234, 371, 11, '#ffe694', 0.32, 2, 7));

  // 两扇暖窗（三格玻璃 + 窗帘 + 花箱）
  for (const wx of [112, 246]) {
    o.push(windowBox(wx, 358, 62, 27, { mode: 'warm', frame: '#7a4a2e', curtains: true, sill: false }));
    o.push(R(wx + 20, 358, 2, 27, '#7a4a2e'));
    o.push(R(wx + 40, 358, 2, 27, '#7a4a2e'));
    o.push(R(wx + 4, 360, 2, 9, '#fff7dd', ' fill-opacity="0.65"'));
    o.push(R(wx + 26, 361, 2, 7, '#fff7dd', ' fill-opacity="0.5"'));
    // 窗内吊灯与杯子剪影
    o.push(R(wx + 29, 358, 2, 4, '#5a3a25'));
    o.push(R(wx + 26, 362, 8, 3, '#ffe9a8'));
    o.push(R(wx + 24, 365, 12, 1, '#5a3a25'));
    o.push(R(wx + 12, 378, 5, 5, '#c98f5a'));
    o.push(R(wx + 48, 377, 5, 6, '#f0d6a0'));
    o.push(R(wx + 50, 379, 1, 2, '#c98f5a'));
    o.push(flowerBox(wx - 2, 387, 66, wx));
  }

  // 墙上菜单板
  o.push(R(177, 361, 19, 27, P.outline));
  o.push(R(179, 363, 15, 23, '#a9743f'));
  o.push(R(181, 365, 11, 19, '#2f3f3a'));
  o.push(R(183, 369, 7, 2, '#f0e4c6'));
  o.push(R(183, 373, 5, 1, '#c9b48d'));
  o.push(R(183, 376, 7, 1, '#c9b48d'));
  o.push(R(183, 379, 4, 1, '#c9b48d'));
  o.push(R(184, 366, 4, 2, '#e8c27a'));

  // 右侧壁灯
  o.push(R(231, 360, 6, 2, '#2a211b'));
  o.push(R(229, 362, 10, 11, '#2a211b'));
  o.push(R(231, 364, 6, 7, '#ffd985'));
  o.push(R(232, 365, 4, 5, '#fff1b8'));
  o.push(R(230, 361, 8, 2, '#3a2a20'));
  o.push(R(233, 373, 2, 2, '#2a211b'));

  // 店门（朝北）
  o.push(R(196, 350, 28, 27, P.outline));
  o.push(R(199, 351, 22, 23, '#7a4a2e'));
  o.push(R(202, 356, 16, 10, '#ffd985'));
  o.push(R(202, 356, 16, 4, '#ffe6a4'));
  o.push(R(203, 357, 2, 5, '#fff7dd'));
  o.push(R(209, 356, 2, 10, '#5e3a25'));
  o.push(R(202, 368, 16, 5, '#8f5a38'));
  o.push(R(204, 370, 12, 1, '#a06a48'));
  o.push(R(216, 363, 2, 2, '#e8c06a'));

  // 条纹雨棚（红白）
  o.push(R(84, 339, 248, 16, P.outline));
  for (let i = 0; i < 30; i++) {
    const sx = 88 + i * 8;
    const red = i % 2 === 0;
    o.push(R(sx, 342, 8, 8, red ? '#cf5a49' : '#f8ecd4'));
    o.push(R(sx, 342, 8, 1, red ? '#e37a66' : '#fff7e6'));
    o.push(R(sx, 349, 8, 2, red ? '#a84336' : '#e2d2b4'));
    o.push(R(sx + 1, 351, 6, 3, red ? '#b84b3d' : '#e9dabd'));
    o.push(R(sx + 2, 352, 4, 1, red ? '#97382d' : '#d6c5a5'));
  }

  return G(
    'building-cafe',
    `class="location building" data-location="cafe" data-name="${loc.name}" data-door="${outPt(210, 350 + CAFE_SHIFT)}" data-anchor="${layPt(loc.x, loc.y)}"`,
    `<g transform="translate(0 ${px2(CAFE_SHIFT * S)})">${o.join('')}</g>`,
  );
}

/* ------------------------------------------------------------------ *
 *  地点：叮当便利店（building-store）—— 门朝北，面向主街
 * ------------------------------------------------------------------ */
function buildStore() {
  const loc = LOCATION_BY_ID.store;
  const o = [];
  // 投影
  o.push(R(1091, 360, 9, 142, '#3c5a2d', ' fill-opacity="0.22"'));
  o.push(R(890, 501, 209, 9, '#3c5a2d', ' fill-opacity="0.22"'));
  // 门前石台与迎宾垫
  o.push(R(954, 327, 62, 24, '#8a7a5e'));
  o.push(R(957, 327, 56, 24, '#e0cfa9'));
  o.push(R(957, 327, 2, 24, '#f2e4c7'));
  o.push(R(1011, 327, 2, 24, '#c0aa83'));
  o.push(R(957, 338, 56, 1, '#bfa982'));
  o.push(R(962, 327, 1, 11, '#bfa982'));
  o.push(R(1007, 327, 1, 11, '#bfa982'));
  o.push(R(971, 330, 28, 9, P.outline));
  o.push(R(973, 331, 24, 7, '#3f7a5a'));
  o.push(R(974, 332, 22, 1, '#cfe3cf'));
  o.push(R(974, 336, 22, 1, '#cfe3cf'));

  // 平屋顶
  o.push(flatRoof(878, 398, 214, 100, '#a7c2ba', '#c7ddd5', '#7f9d95', 3));

  // 屋顶招牌「叮当便利店」
  o.push(R(909, 395, 8, 10, '#3a2a20'));
  o.push(R(1037, 395, 8, 10, '#3a2a20'));
  o.push(R(908, 396, 154, 36, P.outline));
  o.push(R(911, 399, 148, 30, '#e2c07b'));
  o.push(R(914, 402, 142, 24, '#2c5744'));
  o.push(R(911, 399, 148, 1, '#f2dca6'));
  o.push(bellIcon(920, 407));
  o.push(bellIcon(1039, 407));
  o.push(T(985, 414, loc.name, 16, '#ffe9b0', { spacing: 2 }));

  // 竖排霓虹「24H」
  o.push(R(1064, 434, 26, 44, P.outline));
  o.push(R(1067, 437, 20, 38, '#b8443a'));
  o.push(R(1067, 437, 20, 1, '#ef8a6a'));
  o.push(R(1068, 439, 2, 34, '#d05a4a'));
  o.push(R(1067, 474, 20, 1, '#8a2f28'));
  o.push(T(1077, 445, '2', 12, '#fff0c8'));
  o.push(T(1077, 456, '4', 12, '#fff0c8'));
  o.push(T(1077, 468, 'H', 12, '#fff0c8'));

  // 屋顶设备：检修口、排气管、空调外机
  o.push(R(890, 454, 28, 24, P.outline));
  o.push(R(893, 457, 22, 18, '#93b0a8'));
  o.push(R(893, 457, 22, 3, '#b6d0c8'));
  o.push(R(900, 464, 8, 2, '#5f7b74'));
  o.push(R(896, 466, 16, 1, '#7b978f'));
  o.push(disc(940, 460, 7, P.outline));
  o.push(disc(940, 460, 5, '#c9d1cf'));
  o.push(disc(940, 458, 2, '#eef2ea'));
  o.push(disc(960, 464, 4, P.outline));
  o.push(disc(960, 464, 2, '#aeb9b5'));
  o.push(acUnit(1018, 450, 42, 30));
  o.push(R(1016, 482, 46, 3, '#6f8a84'));

  // 墙体
  o.push(R(877, 349, 216, 49, P.outline));
  o.push(R(880, 350, 210, 46, '#f4edda'));
  // 瓷砖浅缝
  for (let y = 359; y < 390; y += 9) o.push(R(880, y, 210, 1, '#e7dfc9'));
  for (let x = 892; x < 1088; x += 22) o.push(R(x, 350, 1, 40, '#ebe4d1'));

  // 两扇大橱窗（货架）
  for (const [wx, seed] of [[894, 11], [1012, 23]]) {
    o.push(windowBox(wx, 358, 64, 27, { mode: 'warm', frame: '#2f5a45', frameHi: '#4a7a63', curtains: false, cross: false, sill: true }));
    o.push(shopShelves(wx, 358, 64, 27, seed));
    o.push(R(wx + 31, 358, 2, 27, '#2f5a45'));
    o.push(R(wx + 2, 360, 2, 8, '#fff7dd', ' fill-opacity="0.55"'));
  }
  // 门两侧小海报
  o.push(R(961, 362, 7, 13, '#3a2a20'));
  o.push(R(962, 363, 5, 11, '#f4e4c2'));
  o.push(R(963, 365, 3, 3, '#e88a4e'));
  o.push(R(963, 369, 3, 1, '#4f86c6'));
  o.push(R(1003, 362, 7, 13, '#3a2a20'));
  o.push(R(1004, 363, 5, 11, '#f4e4c2'));
  o.push(R(1005, 365, 3, 2, '#4f9c6e'));
  o.push(R(1005, 368, 3, 1, '#e2573f'));
  o.push(R(1005, 370, 3, 1, '#f2b23c'));

  // 薄荷色墙裙
  o.push(R(880, 391, 210, 4, '#9ec7b0'));
  o.push(R(880, 391, 210, 1, '#c6e0cd'));
  o.push(R(880, 394, 210, 1, '#7fa891'));

  // 自动玻璃门
  o.push(R(967, 349, 36, 29, P.outline));
  o.push(R(970, 350, 30, 27, '#2f5a45'));
  o.push(R(974, 354, 10, 20, '#ffd985'));
  o.push(R(988, 354, 10, 20, '#ffd985'));
  o.push(R(974, 354, 10, 6, '#ffe6a4'));
  o.push(R(988, 354, 10, 6, '#ffe6a4'));
  o.push(R(976, 356, 2, 8, '#fff7dd', ' fill-opacity="0.7"'));
  o.push(R(990, 356, 2, 8, '#fff7dd', ' fill-opacity="0.7"'));
  o.push(R(984, 350, 4, 27, '#2f5a45'));
  o.push(R(977, 366, 4, 5, '#e2573f'));
  o.push(R(991, 364, 5, 6, '#4f86c6'));
  o.push(R(983, 362, 2, 8, '#e8d6a8'));
  o.push(R(987, 362, 2, 8, '#e8d6a8'));
  o.push(R(970, 350, 30, 2, '#4a7a63'));

  // 绿白条纹雨棚
  o.push(R(872, 339, 228, 16, P.outline));
  for (let i = 0; i < 27; i++) {
    const sx = 878 + i * 8;
    const green = i % 2 === 0;
    o.push(R(sx, 342, 8, 8, green ? '#4f9c6e' : '#f7eeda'));
    o.push(R(sx, 342, 8, 1, green ? '#6cbc8c' : '#fff8e8'));
    o.push(R(sx, 349, 8, 2, green ? '#3a7f58' : '#e0d3b8'));
    o.push(R(sx + 1, 351, 6, 3, green ? '#438a60' : '#e9dcc2'));
    o.push(R(sx + 2, 352, 4, 1, green ? '#33754f' : '#d6c7aa'));
  }

  return G(
    'building-store',
    `class="location building" data-location="store" data-name="${loc.name}" data-door="${outPt(985, 350)}" data-anchor="${layPt(loc.x, loc.y)}"`,
    o,
  );
}

/* ------------------------------------------------------------------ *
 *  河面 / 绿地小物件
 * ------------------------------------------------------------------ */
function reeds(x, baseY, count = 3, seed = 1) {
  const rnd = mulberry32(seed * 991 + 3);
  let o = '';
  for (let i = 0; i < count; i++) {
    const sx = Math.round(x + i * 5 + (rnd() - 0.5) * 2);
    const h = 11 + Math.floor(rnd() * 9);
    o += R(sx - 2, baseY - 6, 2, 6, '#4f8340');
    o += R(sx + 2, baseY - 8, 2, 8, '#6aa550');
    o += R(sx, baseY - h, 2, h, '#5a8f45');
    o += R(sx + 1, baseY - h, 1, h, '#7fb25a');
    if (rnd() < 0.7) {
      o += R(sx - 1, baseY - h - 4, 4, 7, '#5a3f27');
      o += R(sx, baseY - h - 4, 2, 6, '#a9743f');
      o += R(sx, baseY - h - 4, 1, 2, '#d9a36a');
    }
  }
  return o;
}

function lilyPad(x, y, flower = false) {
  let o = '';
  o += disc(x, y, 5, '#3f7a45', '', 1);
  o += disc(x, y - 1, 4, '#5a9a5c', '', 1);
  o += R(x + 1, y - 5, 3, 2, '#3f7a45');
  o += R(x - 2, y - 2, 2, 1, '#86c67f');
  if (flower) {
    o += R(x - 3, y - 3, 3, 3, '#f8c7d4');
    o += R(x - 2, y - 4, 2, 2, '#fff0f4');
    o += R(x - 1, y - 2, 1, 1, '#ffe27a');
  }
  return o;
}

function fishShadow(x, y, len = 12) {
  return (
    R(x, y, len, 3, '#2c6078', ' fill-opacity="0.55"') +
    R(x + len, y - 2, 4, 2, '#2c6078', ' fill-opacity="0.55"') +
    R(x + len, y + 3, 4, 2, '#2c6078', ' fill-opacity="0.55"')
  );
}

function duck(x, y, opts = {}) {
  const body = opts.body || '#f4ecd9';
  const head = opts.head || '#3f7a4a';
  let o = '';
  o += R(x - 2, y + 5, 14, 2, '#8fd0e1', ' fill-opacity="0.6"');
  o += R(x, y + 4, 10, 2, '#7cc3d8', ' fill-opacity="0.55"');
  o += R(x + 1, y + 2, 3, 2, body);
  o += R(x + 2, y + 1, 7, 4, body);
  o += R(x + 4, y + 3, 4, 1, '#d8cfba');
  o += R(x + 7, y, 3, 3, head);
  o += R(x + 8, y + 1, 1, 1, '#2f2a26');
  o += R(x + 10, y + 1, 2, 1, '#f0a040');
  return o;
}

/** 河面上的小木船（船头朝右）。cx,cy 为船中心。 */
function rowboat(cx, cy, opts = {}) {
  const hull = opts.hull || '#a9743f';
  const hullDk = opts.hullDk || '#7c5333';
  const trim = opts.trim || '#f2e0bb';
  const o = [];
  o.push(ellipse(cx + 2, cy + 6, 30, 5, '#2f6b83', ' fill-opacity="0.55"', 2));
  o.push(R(cx - 32, cy + 4, 6, 2, '#8fd0e1', ' fill-opacity="0.55"'));
  o.push(R(cx + 26, cy + 5, 7, 2, '#8fd0e1', ' fill-opacity="0.55"'));
  o.push(ellipse(cx, cy, 28, 11, P.outline, '', 1));
  o.push(ellipse(cx, cy, 26, 9, hull, '', 1));
  o.push(ellipse(cx, cy - 2, 23, 6, trim, '', 1));
  o.push(ellipse(cx, cy - 1, 20, 5, hullDk, '', 1));
  o.push(ellipse(cx, cy, 17, 3, '#c99a63', '', 1));
  // 横向坐板
  o.push(R(cx - 14, cy - 6, 5, 11, P.outline));
  o.push(R(cx - 13, cy - 5, 3, 9, '#d9a36a'));
  o.push(R(cx + 7, cy - 6, 5, 11, P.outline));
  o.push(R(cx + 8, cy - 5, 3, 9, '#d9a36a'));
  // 船头红漆
  o.push(R(cx + 22, cy - 2, 3, 3, '#b8443a'));
  // 船桨
  o.push(pixelPath([[cx - 16, cy - 3], [cx + 22, cy + 7]], 2, '#3b2c22'));
  o.push(pixelPath([[cx - 15, cy - 3], [cx + 20, cy + 6]], 1, '#e0c08c'));
  o.push(ellipse(cx + 22, cy + 7, 5, 3, '#3b2c22'));
  o.push(ellipse(cx + 22, cy + 7, 4, 2, '#d9b981'));
  return o.join('\n');
}

/** 五瓣/星形小装饰（招牌、草坪）。7×7。 */
function star(x, y, fill = '#ffe27a', shade = '#e8b85a') {
  let o = '';
  o += R(x + 3, y, 1, 2, fill);
  o += R(x, y + 2, 7, 1, fill);
  o += R(x + 1, y + 3, 5, 1, fill);
  o += R(x + 2, y + 4, 3, 1, fill);
  o += R(x + 1, y + 5, 2, 1, fill);
  o += R(x + 4, y + 5, 2, 1, fill);
  o += R(x + 1, y + 6, 1, 1, shade);
  o += R(x + 5, y + 6, 1, 1, shade);
  o += R(x + 3, y + 1, 1, 1, '#fff6d8');
  return o;
}

/** 一小簇野花：以 (x,y) 为中心。 */
function flowerCluster(x, y, n = 4, seed = 1, colors = ['#f39aa6', '#f7cd5f', '#fbf3dd', '#e6665d', '#c9b0e8', '#f2a25c']) {
  const rnd = mulberry32(seed * 31337 + 5);
  let out = '';
  for (let i = 0; i < n; i++) {
    const fx = Math.round(x + (rnd() - 0.5) * 30);
    const fy = Math.round(y + (rnd() - 0.5) * 12);
    out += flower(fx, fy, colors[Math.floor(rnd() * colors.length)]);
  }
  return out;
}

/** 小菜畦（社区菜园）。 */
function vegBed(x, y, w, h, kind = 'cabbage') {
  let o = '';
  o += R(x - 2, y - 2, w + 4, h + 4, '#3b2c22');
  o += R(x, y, w, h, '#8a5c36');
  o += R(x, y, w, 2, '#b9824e');
  o += R(x + 2, y + 3, w - 4, h - 5, '#6b4a30');
  o += R(x + 3, y + 4, w - 6, 1, '#7d5a3d');
  if (kind === 'cabbage') {
    for (let gy = y + 7; gy < y + h - 5; gy += 8) {
      for (let gx = x + 6; gx < x + w - 5; gx += 9) {
        o += disc(gx, gy, 3, '#3f7a3e', '', 1);
        o += disc(gx - 1, gy - 1, 2, '#5a9a4e', '', 1);
        o += R(gx - 1, gy - 1, 2, 1, '#8fc970');
      }
    }
  } else if (kind === 'carrot') {
    for (let gy = y + 5; gy < y + h - 4; gy += 7) {
      for (let gx = x + 5; gx < x + w - 5; gx += 8) {
        o += R(gx + 1, gy + 2, 2, 3, '#e8863f');
        o += R(gx + 1, gy + 2, 1, 1, '#ffb277');
        o += R(gx + 1, gy, 1, 3, '#4f8a3f');
        o += R(gx, gy + 1, 1, 2, '#5e9c49');
        o += R(gx + 3, gy + 1, 1, 2, '#5e9c49');
      }
    }
  } else if (kind === 'tomato') {
    for (let gy = y + 5; gy < y + h - 7; gy += 9) {
      for (let gx = x + 6; gx < x + w - 5; gx += 9) {
        o += R(gx + 1, gy + 1, 2, 8, '#7a5b3a');
        o += R(gx - 1, gy + 3, 2, 2, '#4f8a3f');
        o += R(gx + 2, gy + 4, 2, 2, '#4f8a3f');
        o += R(gx, gy + 2, 3, 3, '#e2573f');
        o += R(gx + 3, gy + 5, 2, 2, '#d94a3f');
        o += R(gx, gy + 2, 1, 1, '#ff9a80');
      }
    }
  } else {
    for (let gy = y + 7; gy < y + h - 6; gy += 9) {
      for (let gx = x + 6; gx < x + w - 5; gx += 9) {
        o += R(gx + 1, gy + 2, 1, 7, '#5a8f45');
        o += R(gx, gy + 2, 2, 2, '#4f8a3f');
        o += disc(gx + 1, gy, 3, '#f2c94c', '', 1);
        o += R(gx + 1, gy, 1, 1, '#7a5236');
        o += R(gx - 1, gy - 1, 1, 1, '#ffe27a');
      }
    }
  }
  return o;
}

/** 露天咖啡座：一张小圆桌 + 两把椅子（俯视）。 */
function bistroSet(cx, cy) {
  let o = '';
  o += ellipse(cx + 2, cy + 8, 20, 4, '#3b2c22', ' fill-opacity="0.25"');
  // 两把椅子
  for (const chx of [cx - 18, cx + 10]) {
    o += R(chx, cy - 5, 9, 12, '#3b2c22');
    o += R(chx + 1, cy - 4, 7, 6, '#a9743f');
    o += R(chx + 1, cy + 2, 7, 4, '#c08a52');
    o += R(chx + 2, cy - 3, 5, 1, '#e0ab70');
    o += R(chx + 2, cy + 3, 5, 1, '#9a663c');
  }
  // 圆桌
  o += disc(cx, cy, 10, '#3b2c22', '', 1);
  o += disc(cx, cy - 1, 8, '#f7e6c4', '', 1);
  o += disc(cx, cy - 1, 6, '#e6d0a8', '', 1);
  o += disc(cx - 2, cy - 3, 2, '#fff7e6', '', 1);
  // 咖啡杯与小花瓶
  o += R(cx - 4, cy - 2, 4, 3, '#fffbe9');
  o += R(cx - 4, cy - 2, 3, 1, '#b8794a');
  o += R(cx + 2, cy - 4, 2, 3, '#6aa85c');
  o += R(cx + 1, cy - 5, 3, 2, '#f39aa6');
  o += R(cx + 2, cy - 5, 1, 1, '#ffe27a');
  // 桌上小碟
  o += R(cx - 1, cy + 3, 4, 2, '#f0d6a0');
  return o;
}

/** 小石鸟浴盆。 */
function birdbath(cx, baseY) {
  let o = '';
  o += ellipse(cx + 2, baseY, 10, 3, '#3f5f30', ' fill-opacity="0.28"');
  o += R(cx - 6, baseY - 8, 12, 7, '#4a4033');
  o += R(cx - 4, baseY - 8, 8, 6, '#b6ad98');
  o += R(cx - 2, baseY - 15, 4, 9, '#5a5040');
  o += R(cx - 1, baseY - 15, 2, 9, '#c9c0aa');
  o += disc(cx, baseY - 19, 11, '#4a4033', '', 1);
  o += disc(cx, baseY - 19, 9, '#d9cfb8', '', 1);
  o += disc(cx + 1, baseY - 18, 8, '#b6ad98', '', 1);
  o += disc(cx, baseY - 20, 6, '#6fb9d1', '', 1);
  o += disc(cx - 2, baseY - 22, 3, '#a5dbe6', '', 1);
  // 盆沿停着的小鸟
  o += R(cx + 7, baseY - 26, 3, 2, '#8a7f6d');
  o += R(cx + 9, baseY - 28, 3, 3, '#a99c84');
  o += R(cx + 11, baseY - 27, 2, 1, '#f0a040');
  o += R(cx + 9, baseY - 27, 1, 1, '#2f2a26');
  return o;
}

/* ------------------------------------------------------------------ *
 *  地点：星光码头（building-dock）
 * ------------------------------------------------------------------ */
function buildDock() {
  const loc = LOCATION_BY_ID.dock;
  const o = [];
  // 投影：草岸 + 水面
  o.push(R(816, 640, 128, 74, '#3c5a2d', ' fill-opacity="0.22"'));
  o.push(R(848, 710, 66, 64, '#2c6078', ' fill-opacity="0.55"'));
  o.push(R(936, 704, 8, 70, '#2c6078', ' fill-opacity="0.45"'));

  // 栈桥（窄段）
  o.push(R(839, 702, 64, 68, '#3b2c22'));
  o.push(R(842, 704, 58, 64, '#b47e4a'));
  const pcols = ['#bd8652', '#b57e49', '#c6905a', '#b17a47'];
  for (let y = 704, i = 0; y < 768; y += 5, i++) {
    o.push(R(842, y, 58, 4, pcols[i % 4]));
    o.push(R(842, y, 58, 1, '#d9a76f'));
    o.push(R(842, y + 4, 58, 1, '#8a5c36'));
    const jx = 850 + ((i * 13) % 40);
    o.push(R(jx, y, 1, 4, '#94633c'));
    if (i % 2 === 0) {
      o.push(R(845, y + 2, 1, 1, '#5f4229'));
      o.push(R(897, y + 2, 1, 1, '#5f4229'));
    }
  }
  o.push(R(842, 704, 3, 64, '#8a5c36'));
  o.push(R(897, 704, 3, 64, '#7c5333'));
  o.push(R(842, 765, 58, 3, '#6d4a2e'));
  o.push(R(844, 704, 1, 60, '#d9a76f'));
  // 桥桩（伸入水里）
  for (const px of [838, 896]) {
    o.push(R(px, 760, 12, 14, '#3b2c22'));
    o.push(R(px + 1, 762, 10, 8, '#b9824e'));
    o.push(R(px + 2, 762, 8, 2, '#e0b077'));
    o.push(R(px + 2, 768, 8, 3, '#8a5c36'));
    o.push(R(px + 1, 772, 10, 3, '#2c6078', ' fill-opacity="0.6"'));
  }

  // 头平台（宽段）
  o.push(R(805, 631, 132, 76, '#3b2c22'));
  o.push(R(808, 634, 126, 70, '#b47e4a'));
  const hcols = ['#bd8652', '#b57e49', '#c6905a', '#b17a47'];
  for (let x = 808, i = 0; x < 934; x += 6, i++) {
    o.push(R(x, 634, 5, 70, hcols[i % 4]));
    o.push(R(x, 634, 1, 70, '#d9a76f'));
    o.push(R(x + 5, 634, 1, 70, '#8a5c36'));
    if (i % 2 === 0) {
      o.push(R(x + 2, 637, 1, 1, '#5f4229'));
      o.push(R(x + 2, 700, 1, 1, '#5f4229'));
    }
  }
  // 横梁
  for (const jy of [656, 684]) {
    o.push(R(808, jy, 126, 2, '#8a5c36'));
    o.push(R(808, jy, 126, 1, '#6d4a2e'));
    for (let x = 816; x < 930; x += 14) o.push(R(x, jy + 2, 1, 2, '#5f4229'));
  }
  o.push(R(808, 634, 126, 3, '#d9a76f'));
  o.push(R(808, 701, 126, 3, '#8a5c36'));
  o.push(R(808, 634, 3, 70, '#8a5c36'));
  o.push(R(931, 634, 3, 70, '#7c5333'));

  // 北侧入口矮栏（中间留出 50px 入口）
  for (const rx of [805, 897]) {
    o.push(R(rx, 628, 39, 12, '#3b2c22'));
    o.push(R(rx + 2, 630, 35, 6, '#9a6a3e'));
    o.push(R(rx + 2, 630, 35, 1, '#cf9960'));
    o.push(R(rx + 2, 635, 35, 1, '#6d4a2e'));
  }
  for (const px of [803, 835, 895, 927]) {
    o.push(rr(px, 626, 12, 12, 2, '#3b2c22'));
    o.push(rr(px + 1, 627, 10, 10, 3, '#b9824e'));
    o.push(R(px + 2, 627, 8, 2, '#e0b077'));
    o.push(R(px + 4, 629, 4, 3, '#f0c58c'));
    o.push(R(px + 2, 635, 8, 2, '#8a5c36'));
  }
  // 头平台两侧栏杆
  for (const side of [0, 1]) {
    const rx = side === 0 ? 800 : 930;
    o.push(R(rx, 640, 12, 64, '#3b2c22'));
    o.push(R(rx + (side === 0 ? 2 : 2), 642, 8, 60, '#9a6a3e'));
    o.push(R(rx + 2, 642, 2, 60, '#c9945d'));
    o.push(R(rx + 2, 642, 8, 2, '#cf9960'));
  }
  for (const py of [638, 684]) {
    for (const px of [798, 928]) {
      o.push(rr(px, py, 14, 12, 2, '#3b2c22'));
      o.push(rr(px + 1, py + 1, 12, 10, 3, '#b9824e'));
      o.push(R(px + 2, py + 1, 10, 2, '#e0b077'));
      o.push(R(px + 4, py + 3, 5, 3, '#f0c58c'));
      o.push(R(px + 2, py + 9, 10, 2, '#8a5c36'));
    }
  }
  // 窄段两侧栏杆
  for (const side of [0, 1]) {
    const rx = side === 0 ? 834 : 898;
    o.push(R(rx, 704, 10, 64, '#3b2c22'));
    o.push(R(rx + 2, 706, 6, 60, '#9a6a3e'));
    o.push(R(rx + 2, 706, 2, 60, '#c9945d'));
    o.push(R(rx + 2, 706, 6, 2, '#cf9960'));
  }
  for (const px of [833, 897]) {
    for (const py of [702, 730, 758]) {
      o.push(rr(px, py, 12, 11, 2, '#3b2c22'));
      o.push(rr(px + 1, py + 1, 10, 9, 3, '#b9824e'));
      o.push(R(px + 2, py + 1, 8, 2, '#e0b077'));
      o.push(R(px + 2, py + 8, 8, 2, '#8a5c36'));
      o.push(R(px + 4, py + 3, 4, 3, '#f0c58c'));
    }
  }

  // 码头杂物：木箱、木桶、缆绳、救生圈
  o.push(crate(906, 642, 18, 16));
  o.push(crate(910, 660, 18, 16));
  o.push(barrel(818, 666, 14, 18));
  // 缆绳卷
  o.push(ellipse(890, 686, 11, 6, '#3b2c22', '', 1));
  o.push(ellipse(890, 685, 9, 4, '#c9a36a', '', 1));
  o.push(ellipse(890, 685, 5, 2, '#3b2c22', '', 1));
  o.push(ellipse(890, 685, 3, 1, '#e0c08c', '', 1));
  o.push(R(898, 688, 9, 2, '#3b2c22'));
  o.push(R(899, 688, 7, 1, '#c9a36a'));
  // 救生圈
  o.push(ring(935, 670, 8, 2, '#3b2c22', '', 1));
  o.push(ring(935, 670, 7, 2, '#f4efe2', '', 1));
  o.push(ring(935, 670, 5, 2, '#d9584a', '', 1));
  o.push(disc(935, 670, 3, '#3b2c22', '', 1));

  // 码头木牌「星光码头」
  for (const px of [728, 812]) {
    o.push(R(px, 624, 8, 28, P.outline));
    o.push(R(px + 2, 625, 4, 26, '#8a5c36'));
    o.push(R(px + 2, 625, 1, 26, '#c08a52'));
  }
  o.push(R(717, 592, 114, 34, P.outline));
  o.push(R(720, 595, 108, 28, '#e3c07b'));
  o.push(R(723, 598, 102, 22, '#3e2a1d'));
  o.push(R(721, 596, 106, 1, '#f2dca6'));
  o.push(star(727, 605));
  o.push(star(814, 605));
  o.push(T(774, 609, loc.name, 15, '#ffe9b0', { spacing: 2 }));

  // 系在栈桥东侧的小船
  o.push(rowboat(934, 738, { hull: '#b4693f', trim: '#f2e0bb' }));
  o.push(pixelPath([[906, 732], [915, 739]], 2, '#3b2c22'));
  o.push(pixelPath([[907, 733], [914, 739]], 1, '#e0c08c'));

  // 窄段尽头的灯
  o.push(lamp(893, 752, { h: 28, seed: 51 }));

  // 木箱上的猫
  o.push(cat(911, 630));

  return G(
    'building-dock',
    `class="location landmark" data-location="dock" data-name="${loc.name}" data-anchor="${layPt(loc.x, loc.y)}" data-deck="1616,1268,252,140 1684,1408,116,128"`,
    o,
  );
}

/* ------------------------------------------------------------------ *
 *  地点：河畔公园（building-park）
 * ------------------------------------------------------------------ */
function buildPark() {
  const loc = LOCATION_BY_ID.park;
  const o = [];
  // 木牌「河畔公园」
  for (const px of [104, 170]) {
    o.push(R(px, 608, 8, 26, P.outline));
    o.push(R(px + 2, 609, 4, 24, '#8a5c36'));
    o.push(R(px + 2, 609, 1, 24, '#c08a52'));
  }
  o.push(R(96, 582, 88, 28, P.outline));
  o.push(R(99, 585, 82, 22, '#e3c07b'));
  o.push(R(102, 588, 76, 16, '#3e2a1d'));
  o.push(R(100, 586, 80, 1, '#f2dca6'));
  o.push(T(140, 596.4, loc.name, 14, '#ffe9b0', { spacing: 2 }));

  // 树木
  o.push(roundTree(104, 676, 19, { trunkH: 14 }));
  o.push(roundTree(160, 646, 10, { trunkH: 8 }));
  o.push(roundTree(316, 668, 16, { trunkH: 11 }));
  // 花圃
  o.push(flowerBed(196, 644, 46, 14, 31));
  // 长椅
  o.push(bench(138, 660, 28, 'south'));
  o.push(bench(256, 660, 32, 'south'));
  // 鸟浴盆
  o.push(birdbath(278, 650));
  // 路灯
  o.push(lamp(188, 634, { h: 30, seed: 61 }));
  // 猫
  o.push(cat(234, 664));
  // 野花、灌木
  o.push(flowerCluster(152, 640, 3, 71));
  o.push(flowerCluster(302, 636, 4, 72));
  o.push(flowerCluster(204, 684, 4, 73));
  o.push(flowerCluster(300, 686, 4, 74));
  o.push(flowerCluster(88, 646, 3, 75));
  o.push(bush(334, 630, 7, { flowers: true }));
  o.push(bush(86, 600, 7, { flowers: ['#fbf3dd', '#f7cd5f'] }));
  o.push(grassTuft(178, 682, '#6a9d4c'));
  o.push(grassTuft(240, 686, '#6a9d4c'));

  return G(
    'building-park',
    `class="location landmark" data-location="park" data-name="${loc.name}" data-anchor="${layPt(loc.x, loc.y)}" data-lawn="168,1158,504,228"`,
    o,
  );
}

/** 镇口公告栏。x,y 为板面外框左上角。 */
function noticeboard(x, y) {
  let o = '';
  for (const px of [x + 8, x + 34]) {
    o += R(px, y + 24, 6, 20, P.outline);
    o += R(px + 2, y + 25, 2, 19, '#8a5c36');
  }
  o += R(x, y, 50, 30, P.outline);
  o += R(x + 3, y + 3, 44, 24, '#a9743f');
  o += R(x + 3, y + 3, 44, 2, '#d9a36a');
  o += R(x + 7, y + 7, 36, 16, '#e8d7b4');
  o += R(x + 9, y + 9, 8, 7, '#f7e7b0');
  o += R(x + 10, y + 10, 6, 1, '#c9b48d');
  o += R(x + 10, y + 12, 5, 1, '#c9b48d');
  o += R(x + 19, y + 9, 9, 9, '#bfe0e8');
  o += R(x + 20, y + 10, 7, 1, '#7fa9b5');
  o += R(x + 20, y + 12, 5, 1, '#7fa9b5');
  o += R(x + 20, y + 14, 6, 1, '#7fa9b5');
  o += R(x + 30, y + 10, 9, 6, '#f3c1c8');
  o += R(x + 31, y + 11, 7, 1, '#d48f99');
  o += R(x + 31, y + 13, 5, 1, '#d48f99');
  o += R(x + 31, y + 18, 6, 3, '#fff7e4');
  o += R(x + 12, y + 9, 1, 1, '#d9584a');
  o += R(x + 23, y + 9, 1, 1, '#4f86c6');
  o += R(x + 34, y + 10, 1, 1, '#4f9c6e');
  return o;
}

/* ------------------------------------------------------------------ *
 *  远景林带（顶部 + 两侧，位于建筑之后）
 * ------------------------------------------------------------------ */
function buildBackdrop() {
  const o = [];
  // 左上林
  o.push(roundTree(28, 72, 23, { pal: TREE_PAL_FOREST, trunkH: 17 }));
  o.push(pineTree(60, 58, 46));
  o.push(roundTree(86, 66, 17, { pal: TREE_PAL_FOREST, trunkH: 12 }));
  o.push(pineTree(44, 68, 36));
  // 公寓背后的高树
  o.push(roundTree(126, 52, 17, { pal: TREE_PAL_FOREST, trunkH: 12 }));
  o.push(roundTree(166, 46, 19, { pal: TREE_PAL_FOREST, trunkH: 12 }));
  o.push(pineTree(206, 52, 36));
  o.push(roundTree(244, 46, 16, { pal: TREE_PAL_FOREST, trunkH: 11 }));
  // 公寓与书店之间
  o.push(roundTree(358, 62, 18, { pal: TREE_PAL_FOREST, trunkH: 13 }));
  o.push(roundTree(390, 70, 21, { pal: TREE_PAL_FOREST, trunkH: 16 }));
  o.push(pineTree(420, 64, 42));
  // 书店身后
  o.push(roundTree(508, 50, 16, { pal: TREE_PAL_FOREST, trunkH: 11 }));
  o.push(roundTree(548, 46, 19, { pal: TREE_PAL_FOREST, trunkH: 12 }));
  o.push(pineTree(582, 52, 34));
  // 书店与健身房之间
  o.push(roundTree(634, 64, 20, { pal: TREE_PAL_FOREST, trunkH: 15 }));
  o.push(roundTree(676, 70, 22, { pal: TREE_PAL_FOREST, trunkH: 16 }));
  o.push(pineTree(706, 58, 44));
  o.push(roundTree(740, 68, 19, { pal: TREE_PAL_FOREST, trunkH: 14 }));
  o.push(pineTree(770, 64, 38));
  // 右上林
  o.push(roundTree(1016, 66, 20, { pal: TREE_PAL_FOREST, trunkH: 15 }));
  o.push(pineTree(1048, 58, 44));
  o.push(roundTree(1080, 68, 22, { pal: TREE_PAL_FOREST, trunkH: 16 }));
  o.push(roundTree(1120, 60, 19, { pal: TREE_PAL_FOREST, trunkH: 14 }));
  o.push(pineTree(1152, 64, 40));
  o.push(roundTree(1184, 58, 20, { pal: TREE_PAL_FOREST, trunkH: 15 }));
  // 林下小灌木
  o.push(bush(20, 90, 10, { flowers: true }));
  o.push(bush(366, 90, 9, { flowers: true }));
  o.push(bush(752, 92, 9, { flowers: ['#fbf3dd', '#f7cd5f'] }));
  o.push(bush(1034, 94, 10, { berries: '#d94a3f' }));
  o.push(bush(1192, 100, 10, { berries: '#d94a3f' }));
  return o.join('\n');
}

/* ------------------------------------------------------------------ *
 *  河面装饰：礁石、芦苇、荷叶、鸭子、小船、鱼影
 * ------------------------------------------------------------------ */
function buildRiverDecor() {
  const o = [];
  // 岸边石块
  const rocks = [
    [150, 697, 9, 5], [364, 697, 10, 6], [534, 698, 8, 5], [776, 698, 9, 5],
    [952, 697, 9, 5], [1058, 698, 10, 5], [1188, 698, 8, 5], [72, 698, 9, 5],
  ];
  for (const [x, y, w, h] of rocks) o.push(rock(x, y, w, h));
  // 芦苇
  const reedSpots = [
    [92, 705, 4], [122, 704, 3], [300, 705, 4], [334, 704, 3], [372, 705, 3],
    [540, 704, 3], [566, 704, 3], [660, 704, 3], [684, 704, 3], [760, 704, 3],
    [788, 704, 3], [946, 704, 4], [974, 704, 3], [1114, 704, 4], [1146, 705, 3],
    [1184, 704, 4],
  ];
  reedSpots.forEach(([x, y, n], i) => o.push(reeds(x, y, n, i + 1)));
  // 荷叶
  const pads = [
    [196, 746, false], [224, 770, true], [264, 756, false], [300, 774, false], [148, 758, true],
    [322, 744, true], [350, 762, false], [404, 772, true], [526, 768, false], [548, 744, false],
    [584, 776, true], [712, 744, true], [744, 772, false], [780, 748, true], [792, 760, false],
    [972, 736, true], [1014, 744, false], [1044, 766, true], [1086, 738, false], [1132, 760, true],
    [1172, 780, false], [1186, 742, true], [1104, 790, false],
  ];
  for (const [x, y, f] of pads) o.push(lilyPad(x, y, f));
  // 鱼影
  o.push(fishShadow(294, 752, 11));
  o.push(fishShadow(530, 758, 12));
  o.push(fishShadow(714, 748, 11));
  o.push(fishShadow(1066, 752, 12));
  o.push(fishShadow(154, 780, 10));
  // 河心的小木船
  o.push(rowboat(472, 744, { hull: '#a9743f', trim: '#f2e0bb' }));
  // 鸭子
  const ducks = [
    [376, 750, { head: '#3f7a4a' }], [556, 774, { head: '#8a5a3a', body: '#e8dcc0' }],
    [700, 760, { head: '#3f7a4a' }], [1004, 760, { head: '#3f7a4a' }],
    [1130, 740, { head: '#8a5a3a', body: '#e8dcc0' }], [230, 758, { head: '#3f7a4a', body: '#f7f2e6' }],
  ];
  for (const [x, y, opts] of ducks) o.push(duck(x, y, opts));
  // 溅水小白点
  for (const [x, y] of [[468, 730], [482, 756], [930, 752], [944, 722], [560, 786], [1018, 772], [1140, 780]]) {
    o.push(R(x, y, 2, 2, '#d6f1f6', ' fill-opacity="0.8"'));
  }
  return o.join('\n');
}

/* ------------------------------------------------------------------ *
 *  全镇装饰：欢迎牌、树、长椅、路灯、露天咖啡座、菜园、野餐垫、公告栏…
 * ------------------------------------------------------------------ */
function buildDecor() {
  const o = [];

  // ---------- 镇口欢迎牌「纯纯镇」 ----------
  o.push(R(20, 284, 7, 22, P.outline));
  o.push(R(22, 284, 3, 22, '#8a5c36'));
  o.push(R(79, 284, 7, 22, P.outline));
  o.push(R(81, 284, 3, 22, '#8a5c36'));
  o.push(R(18, 304, 11, 3, P.outline));
  o.push(R(77, 304, 11, 3, P.outline));
  o.push(R(6, 246, 96, 38, P.outline));
  o.push(R(9, 249, 90, 32, '#8a5c36'));
  o.push(R(9, 249, 90, 2, '#b9824e'));
  o.push(R(13, 253, 82, 24, '#f5e6c8'));
  o.push(R(13, 253, 82, 2, '#dcc69c'));
  o.push(T(54, 265, '纯纯镇', 22, '#6b3f27', { spacing: 4 }));
  o.push(R(20, 276, 74, 2, '#d9c29a'));
  o.push(flowerCluster(40, 302, 4, 2));
  o.push(flowerCluster(70, 300, 3, 3));

  // ---------- 左侧树木 / 咖啡馆露台 ----------
  o.push(roundTree(36, 150, 19));
  o.push(pineTree(64, 160, 38));
  o.push(roundTree(26, 224, 15));
  o.push(bush(74, 238, 9, { flowers: true }));
  o.push(flowerCluster(40, 184, 4, 23));
  o.push(flowerCluster(66, 208, 3, 24));
  o.push(pineTree(20, 398, 34));
  o.push(roundTree(24, 476, 13));
  o.push(roundTree(38, 526, 19));
  o.push(bush(66, 540, 9, { flowers: true }));
  o.push(flowerCluster(52, 488, 4, 25));
  o.push(flowerCluster(14, 558, 3, 26));
  // 露天咖啡座（木平台）
  o.push(R(31, 354, 64, 82, '#3b2c22'));
  o.push(R(34, 357, 58, 76, '#b9824e'));
  for (let y = 357; y < 433; y += 6) {
    o.push(R(34, y, 58, 1, '#d9a76f'));
    o.push(R(34, y + 5, 58, 1, '#8a5b36'));
  }
  o.push(R(34, 357, 3, 76, '#cfa06a'));
  o.push(R(89, 357, 3, 76, '#8a5b36'));
  o.push(R(34, 357, 58, 2, '#e0ab70'));
  o.push(bistroSet(64, 378));
  o.push(bistroSet(64, 410));
  o.push(potPlant(42, 432, 6, { flowers: ['#f7cd5f', '#fbf3dd'] }));

  // ---------- 公寓 / 书店之间的小憩角 ----------
  o.push(roundTree(384, 158, 19));
  o.push(bush(410, 198, 9, { flowers: true }));
  o.push(bench(366, 250, 28, 'south'));
  o.push(lamp(412, 266, { h: 30, seed: 5 }));
  o.push(flowerCluster(370, 238, 3, 21));
  o.push(flowerCluster(400, 236, 3, 22));

  // ---------- 书店 / 健身房之间：公告栏 + 树 ----------
  o.push(roundTree(700, 150, 17));
  o.push(roundTree(742, 176, 16));
  o.push(pineTree(756, 208, 34));
  o.push(noticeboard(660, 224));
  o.push(lamp(648, 266, { h: 30, seed: 6 }));
  o.push(flowerCluster(728, 262, 4, 13));
  o.push(flowerCluster(760, 254, 3, 14));

  // ---------- 右侧：苹果园 + 行道树 ----------
  o.push(roundTree(1042, 136, 16, { pal: TREE_PAL_APPLE, trunkH: 12, fruit: [[-6, 4], [5, -2], [1, 9], [-11, 8]] }));
  o.push(roundTree(1090, 110, 15, { pal: TREE_PAL_APPLE, trunkH: 11, fruit: [[-5, 3], [6, 2], [0, 8], [-9, 7]] }));
  o.push(roundTree(1114, 186, 17, { pal: TREE_PAL_APPLE, trunkH: 12, fruit: [[-7, 2], [4, 6], [8, -2], [-2, 10]] }));
  o.push(roundTree(1054, 216, 14, { pal: TREE_PAL_APPLE, trunkH: 10, fruit: [[-4, 4], [5, 0], [0, 8]] }));
  o.push(roundTree(1158, 164, 19));
  o.push(pineTree(1184, 232, 34));
  o.push(bush(1056, 250, 9, { flowers: true }));
  o.push(lamp(1008, 266, { h: 30, seed: 7 }));
  o.push(flowerCluster(1020, 290, 4, 15));
  o.push(flowerCluster(1090, 288, 4, 16));
  o.push(flowerCluster(1140, 122, 3, 17));
  o.push(butterfly(1076, 176, '#f7cd5f', '#f39aa6'));

  // ---------- 主街南侧 / 小店之间的路灯 ----------
  o.push(lamp(160, 316, { h: 30, seed: 8 }));
  o.push(lamp(404, 304, { h: 30, seed: 9 }));
  o.push(lamp(790, 304, { h: 30, seed: 10 }));

  // ---------- 左中：小树 + 社区菜园 ----------
  o.push(roundTree(414, 352, 18));
  o.push(bush(446, 388, 8, { flowers: true }));
  o.push(flowerCluster(388, 392, 3, 27));
  o.push(vegBed(392, 402, 32, 24, 'cabbage'));
  o.push(vegBed(434, 402, 32, 24, 'carrot'));
  o.push(vegBed(392, 442, 32, 26, 'tomato'));
  o.push(vegBed(434, 442, 32, 26, 'flower'));
  // 菜园小标牌
  o.push(R(457, 390, 18, 12, P.outline));
  o.push(R(459, 392, 14, 8, '#f2e0bb'));
  o.push(R(462, 394, 8, 1, '#8a5b36'));
  o.push(R(462, 396, 6, 1, '#8a5b36'));
  o.push(roundTree(424, 530, 14, { trunkH: 10 }));
  o.push(flowerCluster(454, 514, 4, 28));
  o.push(flowerCluster(468, 502, 3, 29));
  o.push(flowerCluster(386, 486, 3, 30));

  // ---------- 广场与右路之间的窄绿带 ----------
  o.push(bench(842, 420, 28, 'south'));
  o.push(roundTree(856, 472, 12, { trunkH: 9 }));
  o.push(flowerCluster(858, 374, 3, 31));
  o.push(flowerCluster(862, 508, 3, 32));
  o.push(bush(852, 536, 8, { flowers: true }));
  o.push(grassTuft(844, 350, '#6a9d4c'));

  // ---------- 便利店东侧：冰柜 + 树 ----------
  // 冰柜
  o.push(ellipse(1112, 402, 19, 4, '#3f5f30', ' fill-opacity="0.25"'));
  o.push(R(1094, 360, 34, 40, P.outline));
  o.push(R(1097, 363, 28, 34, '#f7f2e6'));
  o.push(R(1097, 363, 28, 12, '#d9584a'));
  o.push(R(1097, 363, 28, 3, '#ef7c6c'));
  o.push(R(1100, 367, 22, 2, '#b83f33'));
  o.push(R(1109, 372, 5, 2, '#3a2a20'));
  o.push(R(1099, 377, 24, 18, '#e8f1f4'));
  o.push(R(1099, 377, 24, 1, '#c9d8dd'));
  o.push(T(1111, 387, '冰', 14, '#3f6a8a'));
  o.push(R(1097, 397, 28, 3, '#b9c6c6'));
  o.push(roundTree(1168, 386, 18));
  o.push(roundTree(1146, 472, 18));
  o.push(roundTree(1118, 534, 14, { trunkH: 10 }));
  o.push(pineTree(1184, 428, 34));
  o.push(flowerCluster(1102, 434, 4, 33));
  o.push(flowerCluster(1176, 520, 4, 34));
  o.push(flowerCluster(1100, 552, 3, 35));
  o.push(flowerCluster(1180, 566, 3, 36));
  o.push(butterfly(1128, 430, '#f7cd5f', '#f39aa6'));

  // ---------- 河畔草地（公园与桥之间） ----------
  o.push(roundTree(566, 668, 21));
  o.push(roundTree(396, 628, 12, { trunkH: 9 }));
  o.push(roundTree(486, 640, 16, { pal: TREE_PAL_APPLE, trunkH: 11, fruit: [[-5, 3], [5, 1], [0, 8]] }));
  o.push(bench(500, 676, 32, 'south'));
  o.push(lamp(542, 688, { h: 30, seed: 41 }));
  // 野餐垫
  o.push(R(398, 648, 36, 24, P.outline));
  o.push(R(400, 650, 32, 20, '#f5ead2'));
  for (let i = 0; i < 32; i += 8) {
    for (let j = 0; j < 20; j += 8) {
      if (((i / 8) + (j / 8)) % 2 === 0) o.push(R(400 + i, 650 + j, 8, 8, '#e9a09a'));
    }
  }
  // 野餐篮
  o.push(R(412, 638, 16, 11, P.outline));
  o.push(R(414, 640, 12, 7, '#b9824e'));
  o.push(R(416, 641, 8, 1, '#e0ab70'));
  o.push(R(416, 635, 8, 4, P.outline));
  o.push(R(417, 636, 6, 3, '#c9945d'));
  o.push(R(419, 636, 2, 1, '#f7f2e6'));
  o.push(flowerCluster(450, 618, 4, 37));
  o.push(flowerCluster(528, 638, 4, 38));
  o.push(flowerCluster(590, 692, 3, 39));
  o.push(flowerCluster(424, 690, 4, 40));
  o.push(bush(456, 684, 9, { flowers: true }));
  o.push(butterfly(436, 644, '#f7cd5f', '#f39aa6'));
  o.push(butterfly(554, 618, '#bfe0e8', '#f7cd5f'));

  // ---------- 桥与码头之间 ----------
  o.push(roundTree(702, 650, 19));
  o.push(bench(720, 674, 32, 'south'));
  o.push(lamp(762, 688, { h: 30, seed: 42 }));
  o.push(bush(772, 670, 9, { flowers: true }));
  o.push(flowerCluster(666, 606, 3, 43));
  o.push(flowerCluster(674, 690, 4, 44));
  o.push(flowerCluster(748, 646, 3, 45));
  o.push(butterfly(688, 624, '#f7cd5f', '#f39aa6'));

  // ---------- 码头以东的河岸草地 ----------
  o.push(roundTree(1004, 650, 21));
  o.push(roundTree(1158, 635, 22));
  o.push(roundTree(1100, 612, 16, { trunkH: 11 }));
  o.push(bench(1084, 676, 32, 'south'));
  o.push(lamp(1050, 688, { h: 30, seed: 46 }));
  o.push(bush(1028, 688, 9, { flowers: true }));
  o.push(flowerCluster(1068, 640, 4, 47));
  o.push(flowerCluster(1124, 664, 4, 48));
  o.push(flowerCluster(1188, 690, 3, 49));
  o.push(flowerCluster(1174, 612, 3, 50));
  o.push(butterfly(1142, 654, '#bfe0e8', '#f7cd5f'));

  // ---------- 零散花草补白 ----------
  o.push(flowerCluster(440, 592, 4, 51));
  o.push(flowerCluster(612, 590, 4, 52));
  o.push(flowerCluster(780, 596, 4, 53));
  o.push(flowerCluster(822, 586, 3, 54));
  o.push(flowerCluster(336, 542, 3, 55));
  o.push(flowerCluster(472, 534, 3, 56));
  o.push(flowerCluster(558, 534, 3, 57));
  o.push(flowerCluster(84, 570, 3, 58));
  o.push(flowerCluster(264, 568, 3, 59));
  o.push(flowerCluster(676, 576, 3, 60));
  o.push(flowerCluster(944, 604, 3, 61));
  o.push(flowerCluster(1012, 586, 3, 62));
  o.push(flowerCluster(374, 560, 3, 63));

  return G('decor', 'class="decor"', o);
}

/* ------------------------------------------------------------------ *
 *  高分辨率专用工具（内部按旧 1800×1200 成品像素书写；HR 统一经 RAWS 放大到 2400×1600）
 *  HD/HE/HRR/littleFlowerHR 通过 HR 输出，坐标同样是旧 1800×1200 空间。
 *  hiTree/hiPine/meadowHR 接收设计坐标，内部用 ARTS（=1.5）换算到旧成品空间再交给 HR。
 * ------------------------------------------------------------------ */
function HT(cx, cy, str, size, fill, opts = {}) {
  const { spacing = 0, weight = '700', anchor = 'middle', extra = '' } = opts;
  const x = cx * RAWS;
  const y = cy * RAWS;
  const fs = size * RAWS;
  const baseline = Math.round(y + fs * 0.36);
  const ls = spacing ? ` letter-spacing="${Math.round(spacing * RAWS * 10) / 10}"` : '';
  const txt = String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<text x="${Math.round(x * 10) / 10}" y="${baseline}" font-family="${FONT}" font-size="${fs}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${ls}${extra ? ` ${extra}` : ''}>${txt}</text>`;
}

/** 成品坐标像素圆（用于地块草坪、花丛、阴影等柔和形状）。 */
function HD(cx, cy, r, fill, extra = '', step = 1) {
  if (!(r > 0)) return '';
  const s = Math.max(1, Math.round(step));
  const n = Math.floor(r / s);
  let out = '';
  for (let k = -n; k <= n; k++) {
    const ya = k * s;
    const yb = k * s + s - 1;
    const dy = Math.max(Math.abs(ya), Math.abs(yb));
    if (dy > r) continue;
    const hw = Math.floor(Math.sqrt(r * r - dy * dy) / s) * s;
    out += HR(cx - hw, cy + ya, hw * 2 + s, s, fill, extra);
  }
  return out;
}

/** 成品坐标像素椭圆。 */
function HE(cx, cy, rx, ry, fill, extra = '', step = 1) {
  if (!(rx > 0) || !(ry > 0)) return '';
  const s = Math.max(1, Math.round(step));
  const n = Math.floor(ry / s);
  let out = '';
  for (let k = -n; k <= n; k++) {
    const ya = k * s;
    const yb = k * s + s - 1;
    const dy = Math.max(Math.abs(ya), Math.abs(yb));
    if (dy > ry) continue;
    const t = dy / ry;
    const hw = Math.floor((rx * Math.sqrt(Math.max(0, 1 - t * t))) / s) * s;
    out += HR(cx - hw, cy + ya, hw * 2 + s, s, fill, extra);
  }
  return out;
}

/** 成品坐标圆角矩形。 */
function HRR(x, y, w, h, r, fill, extra = '', step = 2) {
  if (!(r > 0)) return HR(x, y, w, h, fill, extra);
  const rad = Math.min(r, Math.floor(w / 2), Math.floor(h / 2));
  const s = rad <= 3 ? 1 : step;
  let out = '';
  out += HR(x + rad, y, w - 2 * rad, h, fill, extra);
  out += HR(x, y + rad, w, h - 2 * rad, fill, extra);
  out += HD(x + rad, y + rad, rad, fill, extra, s);
  out += HD(x + w - rad - 1, y + rad, rad, fill, extra, s);
  out += HD(x + rad, y + h - rad - 1, rad, fill, extra, s);
  out += HD(x + w - rad - 1, y + h - rad - 1, rad, fill, extra, s);
  return out;
}

/** 一朵成品像素小花（3×3 花冠 + 花茎）。 */
function littleFlowerHR(x, y, c, cc = '#ffe27a') {
  return (
    HR(x, y, 3, 2, c) +
    HR(x + 1, y, 1, 1, cc) +
    HR(x, y + 2, 3, 1, c) +
    HR(x + 1, y + 2, 1, 3, '#5b8f45') +
    HR(x - 1, y + 3, 1, 2, '#6aa550') +
    HR(x + 3, y + 3, 1, 2, '#4f8a40')
  );
}

/** 设计坐标 → 成品坐标的圆冠中心（与 roundTree 的树冠中心一致）。 */
function treeCrown(cx, groundY, r, opts = {}) {
  const trunkH = opts.trunkH ?? Math.max(8, Math.round(r * 0.72));
  return { x: cx, y: groundY - trunkH - r + Math.round(r * 0.22), trunkH };
}

/** 带高分辨率叶簇细节的圆冠树（成品像素级亮斑）。 */
function hiTree(cx, groundY, r, opts = {}) {
  const pal = opts.pal || TREE_PAL;
  const { x, y } = treeCrown(cx, groundY, r, opts);
  let out = roundTree(cx, groundY, r, opts);
  const rnd = mulberry32(Math.round(cx * 97 + groundY * 13 + r * 7 + 1) >>> 0);
  const X = x * ARTS;
  const Y = y * ARTS;
  const RR = r * ARTS;
  const n = Math.max(7, Math.round(r * 0.75));
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = (0.18 + rnd() * 0.58) * RR;
    const px = Math.round(X + Math.cos(a) * rad - 1);
    const py = Math.round(Y + Math.sin(a) * rad * 0.78 - 2);
    const c = rnd() < 0.36 ? pal.hi : rnd() < 0.58 ? pal.light : rnd() < 0.8 ? pal.mid : pal.base;
    out += HR(px, py, 2 + (i % 2), 2, c);
  }
  // 顶部受光叶尖
  for (let i = 0; i < 4; i++) {
    const px = Math.round(X - RR * 0.55 + rnd() * RR * 0.7);
    const py = Math.round(Y - RR * 0.62 + rnd() * RR * 0.28);
    out += HR(px, py, 3, 2, pal.hi);
    out += HR(px + 1, py - 2, 1, 2, pal.hi);
  }
  return out;
}

/** 带高分辨率松针亮斑的松树。 */
function hiPine(cx, groundY, h, opts = {}) {
  const pal = opts.pal || PINE_PAL;
  let out = pineTree(cx, groundY, h, opts);
  const rnd = mulberry32(Math.round(cx * 53 + groundY * 11 + h * 5 + 7) >>> 0);
  const X = cx * ARTS;
  const trunkH = Math.max(7, Math.round(h * 0.16));
  const YB = (groundY - trunkH) * ARTS;
  const topY = YB - h * ARTS;
  for (let i = 0; i < Math.max(8, Math.round(h * 0.42)); i++) {
    const t = 0.25 + rnd() * 0.62;
    const y = topY + t * (YB - topY);
    const hw = t * h * 0.3 * ARTS;
    const dx = (rnd() * 1.25 - 0.85) * hw;
    out += HR(X + dx, y, 2 + (i % 2), 2, rnd() < 0.5 ? pal.light : pal.hi);
  }
  return out;
}

/** 一片细碎的野花草地（设计坐标区域 → 成品像素小花）。 */
function meadowHR(bx, by, bw, bh, n, seed, colors = ['#fff4d8', '#f7cd5f', '#f39aa6', '#c9b0e8', '#fbf3dd', '#f2a25c']) {
  const rnd = mulberry32((seed * 9973 + 11) >>> 0);
  let out = '';
  const X0 = bx * ARTS;
  const Y0 = by * ARTS;
  const WW = bw * ARTS;
  const HH = bh * ARTS;
  for (let i = 0; i < n; i++) {
    const x = Math.round(X0 + rnd() * WW);
    const y = Math.round(Y0 + rnd() * HH);
    const c = colors[Math.floor(rnd() * colors.length)];
    const r = rnd();
    if (r < 0.45) out += littleFlowerHR(x, y, c, '#ffe27a');
    else if (r < 0.8) {
      out += HR(x, y + 1, 4, 2, c) + HR(x + 1, y, 2, 1, c) + HR(x + 1, y + 1, 2, 1, '#ffe27a') + HR(x + 1, y + 3, 1, 3, '#5b8f45');
    } else {
      out += HR(x, y, 2, 2, c) + HR(x + 2, y + 1, 2, 2, c) + HR(x + 1, y + 1, 1, 1, '#ffe27a') + HR(x + 1, y + 3, 1, 2, '#5b8f45');
    }
  }
  return out;
}

/** 横向木栅栏（设计坐标）。 */
function fenceX(x0, x1, y, opts = {}) {
  const c = opts.color || '#b9824e';
  const cd = opts.dark || '#8a5b36';
  const hi = opts.hi || '#e0b077';
  const o = [];
  o.push(R(x0 + 2, y + 12, x1 - x0 - 2, 4, '#3c5a2d', ' fill-opacity="0.18"'));
  for (const ry of [1, 8]) {
    o.push(R(x0, y + ry, x1 - x0, 4, P.outline));
    o.push(R(x0, y + ry + 1, x1 - x0, 2, c));
    o.push(R(x0, y + ry + 1, x1 - x0, 1, hi));
  }
  for (let px = x0; px <= x1; px += 13) {
    o.push(R(px, y - 5, 5, 19, P.outline));
    o.push(R(px + 1, y - 4, 3, 17, c));
    o.push(R(px + 1, y - 4, 1, 17, hi));
    o.push(R(px + 3, y - 4, 1, 17, cd));
    o.push(R(px + 1, y - 4, 3, 2, '#f0c58c'));
  }
  return o;
}

/** 纵向木栅栏（设计坐标）。 */
function fenceY(x, y0, y1, opts = {}) {
  const c = opts.color || '#b9824e';
  const cd = opts.dark || '#8a5b36';
  const hi = opts.hi || '#e0b077';
  const o = [];
  o.push(R(x + 11, y0, 4, y1 - y0, '#3c5a2d', ' fill-opacity="0.18"'));
  for (const rx of [1, 8]) {
    o.push(R(x + rx, y0, 4, y1 - y0, P.outline));
    o.push(R(x + rx + 1, y0, 2, y1 - y0, c));
    o.push(R(x + rx + 1, y0, 1, y1 - y0, hi));
  }
  for (let py = y0; py <= y1; py += 13) {
    o.push(R(x - 3, py, 18, 5, P.outline));
    o.push(R(x - 2, py + 1, 16, 3, c));
    o.push(R(x - 2, py + 1, 16, 1, hi));
    o.push(R(x - 2, py + 3, 16, 1, cd));
  }
  return o;
}

/* ------------------------------------------------------------------ *
 *  草地底色（旧 1800×1200 精细坐标书写，HR 统一放大到 2400×1600）
 * ------------------------------------------------------------------ */
function buildGroundV2() {
  const rnd = mulberry32(0x1800c0de);
  const o = [];
  o.push(HR(0, 0, RAW_W, RAW_H, '#7fb55a'));

  // 大块柔和色田
  const fields = ['#85bc62', '#79af56', '#8ac466', '#7db35b', '#88bf63', '#76ac54'];
  for (let i = 0; i < 42; i++) {
    const cx = rnd() * RAW_W;
    const cy = rnd() * (RAW_H - 140);
    const rx = 64 + rnd() * 150;
    const ry = 24 + rnd() * 46;
    o.push(HE(cx, cy, rx, ry, fields[i % fields.length], ' fill-opacity="0.32"', 6));
  }
  // 中层柔和草色斑块
  for (let i = 0; i < 80; i++) {
    const cx = rnd() * RAW_W;
    const cy = rnd() * (RAW_H - 150);
    o.push(HE(cx, cy, 20 + rnd() * 36, 9 + rnd() * 16, rnd() < 0.5 ? '#89c065' : '#78ae55', ' fill-opacity="0.26"', 4));
  }

  // 只在这些“会被画面元素盖住”的核心里少撒草，省体积（坐标均为旧 1800×1200 成品空间）
  const plotsOut = PLOTS.map((p) => {
    const cx = (p.x * LAYOUT_SCALE) / RAWS;
    const cy = (p.y * LAYOUT_SCALE) / RAWS;
    return [cx - PLOT_HALF_W, cy - PLOT_TOP, PLOT_HALF_W * 2, PLOT_TOP + PLOT_BOTTOM];
  });
  const skipRects = [
    [150, 78, 369, 290], [630, 90, 285, 261], [1160, 80, 355, 274],
    [126, 489 + CAFE_SHIFT * ARTS, 377, 275], [1308, 490, 342, 274], [714, 444, 447, 327], [126, 868, 378, 170],
    [700, 1000, 1000, 200],
    ...plotsOut,
  ];
  const skip = (x, y) =>
    y > 1036 || y < 4 || skipRects.some((r) => x > r[0] - 8 && x < r[0] + r[2] + 8 && y > r[1] - 8 && y < r[1] + r[3] + 8);

  // 细草簇：2–3 根 1–2px 草叶
  const tuftCols = ['#6a9e4d', '#6fa251', '#96c86e', '#9bcd74', '#649849', '#84ba61', '#72a855'];
  for (let i = 0; i < 1900; i++) {
    const x = Math.floor(rnd() * RAW_W);
    const y = Math.floor(16 + rnd() * 1018);
    if (skip(x, y)) continue;
    const c = tuftCols[Math.floor(rnd() * tuftCols.length)];
    const h1 = 2 + Math.floor(rnd() * 3);
    const h2 = 3 + Math.floor(rnd() * 4);
    const h3 = 2 + Math.floor(rnd() * 3);
    o.push(HR(x, y - h1, 1 + (i % 2), h1, c));
    o.push(HR(x + 3, y - h2, 2, h2, c));
    o.push(HR(x + 7, y - h3, 1 + ((i + 1) % 2), h3, c));
  }

  // 零星小野花
  const fcols = [
    ['#fff4d8', '#f6d36a'], ['#f7b7c8', '#ffe27a'], ['#f9e07a', '#f0a040'],
    ['#cbb4ee', '#fff4d8'], ['#f29b9b', '#ffe27a'], ['#f7f0ff', '#f7cd5f'],
  ];
  for (let i = 0; i < 330; i++) {
    const x = Math.floor(8 + rnd() * (RAW_W - 16));
    const y = Math.floor(14 + rnd() * 1016);
    if (skip(x, y)) continue;
    const [c, cc] = fcols[Math.floor(rnd() * fcols.length)];
    const kind = rnd();
    if (kind < 0.45) {
      o.push(HR(x, y, 2, 2, c), HR(x + 2, y + 1, 1, 1, cc), HR(x + 1, y + 2, 1, 3, '#5b8f45'));
    } else if (kind < 0.75) {
      o.push(HR(x, y, 1, 1, c), HR(x + 1, y, 2, 1, c), HR(x, y + 1, 3, 1, c), HR(x + 1, y + 1, 1, 1, cc), HR(x + 1, y + 2, 1, 2, '#5b8f45'));
    } else {
      o.push(littleFlowerHR(x, y, c, cc));
    }
  }

  // 三叶草 / 草丛斑
  for (let i = 0; i < 80; i++) {
    const x = Math.floor(10 + rnd() * (RAW_W - 30));
    const y = Math.floor(20 + rnd() * 1000);
    if (skip(x, y)) continue;
    const c = rnd() < 0.5 ? '#5f9c4b' : '#8cc267';
    o.push(HR(x, y, 3, 2, c), HR(x + 3, y - 1, 3, 2, c), HR(x + 6, y, 3, 2, c), HR(x + 3, y + 1, 3, 2, '#4f8a40'));
  }
  // 小石子
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(10 + rnd() * (RAW_W - 20));
    const y = Math.floor(20 + rnd() * 1000);
    if (skip(x, y)) continue;
    o.push(HR(x, y, 4, 3, '#b9b2a2'), HR(x + 1, y, 2, 1, '#d8d1c0'), HR(x, y + 2, 4, 1, '#8a8376'));
  }
  return o.join('\n');
}

/* ------------------------------------------------------------------ *
 *  8 块可建设空地（plot-*）
 *  清空为修剪过的草坪 + 中央压实土垫，带少量“待建”小道具；
 *  动态建筑/地块标记由 UI 叠加在地块锚点上。
 * ------------------------------------------------------------------ */
const PLOT_HALF_W = 128;
const PLOT_TOP = 186;
const PLOT_BOTTOM = 34;

function plotClearingsBase() {
  return PLOTS.map((p) => {
    const cx = (p.x * LAYOUT_SCALE) / S;
    const cy = (p.y * LAYOUT_SCALE) / S;
    return { id: p.id, cx, cy, x0: cx - 88, x1: cx + 88, y0: cy - 127, y1: cy + 26 };
  });
}
const PLOT_ZONES_BASE = plotClearingsBase();

/** 设计坐标点是否落在某块空地的清场范围里（新装饰避让用）。 */
function inPlotZone(x, y, pad = 0) {
  return PLOT_ZONES_BASE.some((z) => x > z.x0 - pad && x < z.x1 + pad && y > z.y0 - pad && y < z.y1 + pad);
}

function buildPlots() {
  const items = [];
  const rnd = mulberry32(0x9175a);
  PLOTS.forEach((p, idx) => {
    // 地块清场/道具按旧 1800×1200 成品像素书写，再由 HR/HE/HD 统一放大；锚点先换回旧成品空间。
    const cx = Math.round((p.x * LAYOUT_SCALE) / RAWS);
    const cy = Math.round((p.y * LAYOUT_SCALE) / RAWS);
    const x0 = cx - PLOT_HALF_W;
    const y0 = cy - PLOT_TOP;
    const w = PLOT_HALF_W * 2;
    const h = PLOT_TOP + PLOT_BOTTOM;
    const o = [];
    // 清场：柔和的椭圆修剪草坪（不画直边，和周围草地自然过渡）
    const lawnY = cy - 78;
    o.push(HE(cx, lawnY, 136, 116, '#79ac57', '', 4));
    o.push(HE(cx - 2, lawnY - 3, 127, 106, '#85bb61', '', 3));
    o.push(HE(cx - 12, lawnY - 16, 80, 62, '#8ec468', ' fill-opacity="0.5"', 4));
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2;
      const rr2 = 0.25 + rnd() * 0.48;
      o.push(HE(cx + Math.cos(a) * 100 * rr2, lawnY + Math.sin(a) * 84 * rr2, 18 + rnd() * 20, 8 + rnd() * 8, rnd() < 0.5 ? '#82b85e' : '#8dc667', ' fill-opacity="0.45"', 3));
    }
    // 椭圆边缘的草簇（让边界毛茸茸地融进草地）
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + (rnd() - 0.5) * 0.24;
      const ex = cx + Math.cos(a) * (124 + (rnd() - 0.5) * 16);
      const ey = lawnY + Math.sin(a) * (106 + (rnd() - 0.5) * 14);
      o.push(HR(ex, ey, 2, 4, '#6a9e4d'), HR(ex + 3, ey - 2, 2, 6, '#7cb25a'), HR(ex + 6, ey + 1, 2, 3, '#6a9e4d'));
    }
    // 清场地上的小野花（成簇点缀，不排成直线）
    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2;
      const rad = 0.62 + rnd() * 0.32;
      const fx = Math.round(cx + Math.cos(a) * 120 * rad);
      const fy = Math.round(lawnY + Math.sin(a) * 100 * rad) - 4;
      const fc = ['#fff4d8', '#f7cd5f', '#f39aa6', '#c9b0e8'][i % 4];
      o.push(littleFlowerHR(fx, fy, fc));
    }
    // 中央落位土垫（不规则椭圆 + 探进来的草色，边缘有草簇）
    const padY = cy - 7;
    o.push(HE(cx, padY + 3, 70, 25, '#a78b5f', '', 3));
    o.push(HE(cx, padY, 65, 21, '#d0b281', '', 2));
    o.push(HE(cx - 3, padY - 3, 49, 13, '#dbc394', '', 2));
    o.push(HE(cx - 56, padY + 3, 15, 8, '#85bb61', '', 2));
    o.push(HE(cx + 50, padY - 6, 17, 8, '#85bb61', '', 2));
    o.push(HE(cx + 8, padY + 12, 22, 7, '#85bb61', '', 2));
    // 土垫边缘探草
    for (const [tx, ty] of [[-58, 8], [-38, -12], [-12, 14], [16, -13], [42, 9], [60, -6], [24, 15]]) {
      o.push(HR(cx + tx, padY + ty, 2, 4, '#6a9e4d'), HR(cx + tx + 3, padY + ty - 2, 2, 5, '#7cb25a'));
    }
    // 板车压过的浅痕与碎石
    o.push(HR(cx - 34, padY + 2, 68, 1, '#e7d1a5'));
    o.push(HR(cx - 24, padY + 10, 48, 1, '#e2ca9b'));
    for (let i = 0; i < 12; i++) {
      const px = cx - 46 + rnd() * 92;
      const py = padY - 10 + rnd() * 30;
      o.push(HR(px, py, 2 + (i % 2), 2, rnd() < 0.5 ? '#b6986a' : '#efd9ae'));
    }
    // 贴着草坪边的小野花
    const cornerFlowers = [
      [x0 + 22, y0 + 26, '#f7cd5f'], [x0 + w - 32, y0 + 34, '#f39aa6'], [x0 + w - 24, y0 + 80, '#fff4d8'],
      [x0 + 28, y0 + 92, '#c9b0e8'], [x0 + w - 40, y0 + h - 32, '#f7cd5f'], [x0 + 36, y0 + h - 54, '#f39aa6'],
    ];
    for (const [fx, fy, c] of cornerFlowers) o.push(littleFlowerHR(Math.round(fx), Math.round(fy), c));
    o.push(meadowHR((x0 + 12) / ARTS, (y0 + 20) / ARTS, 22, 28, 6, 9100 + idx, ['#fff4d8', '#f7cd5f', '#f39aa6']));
    o.push(meadowHR((x0 + w - 55) / ARTS, (y0 + 22) / ARTS, 26, 36, 7, 9200 + idx, ['#fbf3dd', '#c9b0e8', '#f7cd5f']));

    // 每个地块不同的“待建”小道具（左右下角）
    if (idx % 3 === 0) {
      // 木板堆 + 小木桩
      const bx = x0 + 16;
      const by = y0 + h - 50;
      o.push(HD(bx + 24, by + 23, 22, '#6f9e4e', '', 2));
      o.push(HRR(bx + 2, by + 16, 40, 4, 2, '#5d422b'), HR(bx + 4, by + 17, 36, 2, '#a9743f'));
      o.push(HRR(bx + 5, by + 11, 38, 5, 2, '#5d422b'), HR(bx + 7, by + 12, 34, 3, '#c9945d'), HR(bx + 8, by + 12, 28, 1, '#e0b077'));
      o.push(HRR(bx + 3, by + 6, 40, 5, 2, '#5d422b'), HR(bx + 5, by + 7, 36, 3, '#b9824e'), HR(bx + 6, by + 7, 30, 1, '#d9a36a'));
      o.push(HRR(bx + 8, by + 1, 30, 5, 2, '#5d422b'), HR(bx + 10, by + 2, 26, 3, '#c9945d'), HR(bx + 11, by + 2, 20, 1, '#edc58f'));
      o.push(HR(bx + 48, by + 10, 4, 12, '#5d422b'), HR(bx + 49, by + 11, 2, 11, '#b9824e'));
    } else if (idx % 3 === 1) {
      // 石堆 + 小木桶
      const bx = x0 + w - 62;
      const by = y0 + h - 46;
      o.push(HE(bx + 14, by + 25, 20, 6, '#6f9e4e', '', 2));
      o.push(HD(bx + 10, by + 15, 9, '#8a8376'), HD(bx + 8, by + 12, 8, '#b9b2a2'), HD(bx + 23, by + 19, 7, '#8a8376'), HD(bx + 21, by + 17, 6, '#c4bda9'));
      o.push(HR(bx + 4, by + 8, 7, 2, '#d8d1c0'), HR(bx + 18, by + 13, 6, 2, '#d8d1c0'), HR(bx + 21, by + 20, 7, 1, '#7c7668'));
      o.push(HRR(bx + 38, by + 9, 11, 14, 3, '#5d422b'), HRR(bx + 39, by + 10, 9, 12, 2, '#b9824e'));
      o.push(HR(bx + 39, by + 12, 9, 1, '#6f5a45'), HR(bx + 39, by + 17, 9, 1, '#6f5a45'), HR(bx + 40, by + 10, 2, 11, '#d9a36a'));
    } else {
      // 花苗盘 + 水壶
      const bx = x0 + 18;
      const by = y0 + h - 46;
      o.push(HRR(bx, by + 18, 38, 17, 3, '#5d422b'), HRR(bx + 2, by + 20, 34, 13, 2, '#8a5c36'), HR(bx + 2, by + 20, 34, 2, '#b9824e'));
      const cols = ['#f39aa6', '#f7cd5f', '#c9b0e8', '#fbf3dd'];
      for (let i = 0; i < 4; i++) {
        o.push(HD(bx + 8 + i * 8, by + 15, 4, '#4f8a3f'), HR(bx + 6 + i * 8, by + 12, 3, 3, cols[i]), HR(bx + 7 + i * 8, by + 13, 1, 1, '#ffe27a'), HR(bx + 7 + i * 8, by + 17, 1, 3, '#5b8f45'));
      }
      o.push(HRR(bx + 46, by + 18, 16, 13, 3, '#5d422b'), HRR(bx + 47, by + 19, 14, 11, 2, '#5f9f9a'), HR(bx + 50, by + 14, 7, 3, '#5d422b'), HR(bx + 51, by + 15, 5, 2, '#5f9f9a'), HR(bx + 60, by + 20, 6, 3, '#5f9f9a'), HR(bx + 48, by + 21, 9, 2, '#7cc0ba'), HR(bx + 49, by + 24, 4, 1, '#3f7470'));
    }

    items.push(
      G(
        `plot-${p.id}`,
        `class="plot-lot" data-plot="${p.id}" data-hub="${p.hub}" data-name="${p.name}" data-anchor="${layPt(p.x, p.y)}" data-clearing="${Math.round(x0 * RAWS)},${Math.round(y0 * RAWS)},${Math.round(w * RAWS)},${Math.round(h * RAWS)}"`,
        o,
      ),
    );
  });
  return G('plots', 'class="plots"', items);
}

/* ------------------------------------------------------------------ *
 *  远景林带 v2（避开 8 块空地；树冠带成品像素级细叶）
 * ------------------------------------------------------------------ */
function buildBackdropV2() {
  const o = [];
  const F = { pal: TREE_PAL_FOREST };
  // ---- 左上角（北坡空地上方）----
  o.push(hiTree(22, 44, 18, { ...F, trunkH: 13 }));
  o.push(hiPine(56, 42, 34));
  o.push(hiTree(86, 40, 16, { ...F, trunkH: 11 }));
  o.push(hiPine(118, 44, 28));
  o.push(hiTree(144, 42, 14, { ...F, trunkH: 10 }));
  // ---- 公寓身后 ----
  o.push(hiTree(174, 46, 18, { ...F, trunkH: 13 }));
  o.push(hiPine(214, 50, 36));
  o.push(hiTree(254, 48, 17, { ...F, trunkH: 12 }));
  o.push(hiTree(296, 46, 17, { ...F, trunkH: 12 }));
  // ---- 公寓 / 书店之间 ----
  o.push(hiTree(360, 60, 18, { ...F, trunkH: 13 }));
  o.push(hiTree(392, 70, 21, { ...F, trunkH: 16 }));
  o.push(hiPine(420, 64, 42));
  // ---- 书店身后 ----
  o.push(hiTree(470, 44, 15, { ...F, trunkH: 10 }));
  o.push(hiTree(508, 50, 16, { ...F, trunkH: 11 }));
  o.push(hiTree(548, 46, 19, { ...F, trunkH: 13 }));
  o.push(hiPine(582, 52, 34));
  // ---- 书店 / 健身房之间（北侧空地以西）----
  o.push(hiTree(622, 64, 18, { ...F, trunkH: 13 }));
  o.push(hiTree(650, 58, 16, { ...F, trunkH: 11 }));
  // ---- 健身房身后 ----
  o.push(hiTree(868, 62, 18, { ...F, trunkH: 13 }));
  o.push(hiTree(906, 56, 20, { ...F, trunkH: 14 }));
  o.push(hiPine(946, 64, 40));
  o.push(hiTree(984, 58, 16, { ...F, trunkH: 11 }));
  // ---- 东北空地右侧的孤松 ----
  o.push(hiPine(1190, 96, 30));
  // ---- 左侧：北坡空地 与 西北空地 之间的小憩角 ----
  o.push(hiTree(32, 232, 13, { trunkH: 9 }));
  o.push(bush(62, 234, 8, { flowers: true }));
  o.push(bench(112, 206, 24, 'south'));
  o.push(flowerCluster(124, 230, 3, 502));
  o.push(meadowHR(36, 198, 80, 12, 10, 503, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  // ---- 西北空地 与 西侧空地 之间的花带 ----
  o.push(meadowHR(20, 385, 110, 9, 16, 504, ['#f7cd5f', '#fff4d8', '#f39aa6', '#c9b0e8']));
  o.push(bush(128, 392, 6, { flowers: true }));
  // ---- 西侧空地与公园之间 ----
  o.push(hiTree(34, 576, 12, { trunkH: 9 }));
  o.push(bush(66, 574, 7, { flowers: ['#fbf3dd', '#f7cd5f'] }));
  o.push(meadowHR(8, 548, 70, 8, 12, 505, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  // ---- 公园左侧的树丛 ----
  o.push(hiPine(16, 644, 32));
  o.push(hiTree(26, 616, 18, { trunkH: 13 }));
  o.push(hiTree(54, 666, 21, { trunkH: 15 }));
  o.push(hiTree(16, 690, 14, { trunkH: 10 }));
  o.push(bush(68, 606, 8, { flowers: true }));
  o.push(meadowHR(4, 664, 70, 20, 16, 506, ['#f7cd5f', '#fff4d8', '#c9b0e8', '#f39aa6']));
  // ---- 北侧林下花与灌木 ----
  o.push(bush(372, 92, 9, { flowers: true }));
  o.push(meadowHR(338, 84, 70, 12, 12, 507, ['#fbf3dd', '#f7cd5f']));
  o.push(meadowHR(468, 62, 88, 12, 12, 508, ['#fff4d8', '#f39aa6', '#f7cd5f']));
  o.push(bush(600, 76, 8, { berries: '#d94a3f' }));
  o.push(meadowHR(842, 72, 46, 12, 8, 509, ['#f7cd5f', '#fff4d8']));
  o.push(meadowHR(994, 72, 22, 14, 6, 510, ['#fff4d8', '#f7cd5f']));
  return o.join('\n');
}

/** 小木牌（设计坐标）：上方板面 + 下方两根细桩。 */
function miniSign(cx, topY, w, h, text, size = 9, opts = {}) {
  const { board = '#3e2a1d', frame = '#e3c07b', fill = '#ffe9b0', spacing = 0.5, postLen = 6 } = opts;
  const o = [];
  o.push(R(cx - w / 2 - 2, topY - 2, w + 4, h + 4, P.outline));
  o.push(R(cx - w / 2, topY, w, h, frame));
  o.push(R(cx - w / 2 + 2, topY + 2, w - 4, h - 4, board));
  o.push(T(cx, topY + h / 2, text, size, fill, { spacing }));
  o.push(R(cx - w / 2 + 3, topY + h + 2, 3, postLen, P.outline));
  o.push(R(cx - w / 2 + 4, topY + h + 3, 1, Math.max(1, postLen - 1), '#8a5c36'));
  o.push(R(cx + w / 2 - 6, topY + h + 2, 3, postLen, P.outline));
  o.push(R(cx + w / 2 - 5, topY + h + 3, 1, Math.max(1, postLen - 1), '#8a5c36'));
  return o.join('');
}

/** 周末小集市的摊位（设计坐标）。kind: 'fruit' | 'flower'；label 为吊牌文字。 */
function stall(cx, topY, kind, label) {
  const fruit = kind === 'fruit';
  const c1 = fruit ? '#d98a3f' : '#e06a7a';
  const c2 = fruit ? '#f2b23c' : '#f3a6b5';
  const cream = '#f7ead0';
  const o = [];
  o.push(ellipse(cx + 2, topY + 34, 24, 4, '#3f5f30', ' fill-opacity="0.26"'));
  // 吊牌
  o.push(R(cx - 16, topY - 20, 32, 16, P.outline));
  o.push(R(cx - 14, topY - 18, 28, 12, '#e3c07b'));
  o.push(R(cx - 12, topY - 16, 24, 8, '#3e2a1d'));
  o.push(T(cx, topY - 12, label, 8, '#ffe9b0', { spacing: 0.5 }));
  o.push(R(cx - 3, topY - 4, 6, 4, P.outline));
  // 立柱
  for (const px of [cx - 17, cx + 14]) {
    o.push(R(px, topY + 10, 4, 26, P.outline));
    o.push(R(px + 1, topY + 11, 2, 24, '#a9743f'));
    o.push(R(px + 1, topY + 11, 1, 24, '#d9a36a'));
  }
  // 条纹遮阳棚
  o.push(R(cx - 21, topY, 42, 12, P.outline));
  for (let i = 0; i < 9; i++) {
    const sx = cx - 18 + i * 4;
    const base = i % 2 ? cream : c1;
    o.push(R(sx, topY + 2, 4, 8, base));
    o.push(R(sx, topY + 2, 4, 1, i % 2 ? '#fff7e6' : c2));
    o.push(R(sx, topY + 8, 4, 2, i % 2 ? '#e2d2b4' : '#a84336'));
    o.push(R(sx + 1, topY + 11, 2, 2, i % 2 ? '#e9dabd' : '#b84b3d'));
  }
  // 柜台
  o.push(R(cx - 20, topY + 24, 40, 13, P.outline));
  o.push(R(cx - 18, topY + 25, 36, 4, '#f0d9b0'));
  o.push(R(cx - 18, topY + 25, 36, 1, '#fff0d0'));
  o.push(R(cx - 18, topY + 29, 36, 6, '#a9743f'));
  o.push(R(cx - 18, topY + 29, 36, 1, '#d9a36a'));
  o.push(R(cx - 18, topY + 31, 36, 1, '#8a5b36'));
  o.push(R(cx - 18, topY + 33, 36, 1, '#8a5b36'));
  for (const px of [cx - 12, cx - 3, cx + 6]) o.push(R(px, topY + 29, 1, 6, '#8a5b36'));
  // 商品
  if (fruit) {
    for (const ox of [-15, 1]) {
      o.push(R(cx + ox, topY + 14, 15, 11, P.outline));
      o.push(R(cx + ox + 1, topY + 15, 13, 9, '#b9824e'));
      o.push(R(cx + ox + 1, topY + 15, 13, 3, '#e0ab70'));
      o.push(R(cx + ox + 1, topY + 23, 13, 1, '#8a5b36'));
    }
    for (let i = 0; i < 3; i++) {
      o.push(disc(cx - 12 + i * 4, topY + 17, 2, '#d94a3f', '', 1), R(cx - 13 + i * 4, topY + 15, 1, 1, '#ffb09a'));
      o.push(disc(cx + 4 + i * 4, topY + 17, 2, '#f2b23c', '', 1), R(cx + 3 + i * 4, topY + 15, 1, 1, '#ffe6a0'));
    }
    o.push(disc(cx - 14, topY + 21, 3, '#4f8a3f', '', 1), R(cx - 16, topY + 19, 2, 1, '#8fc970'));
    o.push(disc(cx + 12, topY + 21, 3, '#5e9c49', '', 1), R(cx + 11, topY + 19, 2, 1, '#a5d67a'));
  } else {
    for (const [ox, col, col2] of [[-15, '#f39aa6', '#fbf3dd'], [-4, '#f7cd5f', '#f2a25c'], [7, '#c9b0e8', '#f7f0ff']]) {
      o.push(R(cx + ox, topY + 18, 10, 6, P.outline));
      o.push(R(cx + ox + 1, topY + 19, 8, 4, '#b9684a'));
      for (let k = 0; k < 3; k++) {
        const fx = cx + ox + 1 + k * 3;
        const up = k % 2;
        o.push(R(fx, topY + 13 + up, 2, 5 - up, '#4f8a3f'));
        o.push(R(fx - 1, topY + 10 + up, 4, 4, k === 1 ? col2 : col));
        o.push(R(fx, topY + 11 + up, 2, 2, '#ffe27a'));
      }
      o.push(R(cx + ox + 5, topY + 12, 2, 5, '#5e9c49'));
    }
  }
  return o.join('');
}

/* ------------------------------------------------------------------ *
 *  全镇装饰 v2（严格避开 8 块空地、路网、固定建筑与路牌）
 * ------------------------------------------------------------------ */
function buildDecorV2() {
  const o = [];

  // ---------- 镇口欢迎牌（北坡空地 与 西北空地 之间） ----------
  o.push(R(20, 226, 7, 10, P.outline));
  o.push(R(22, 226, 3, 10, '#8a5c36'));
  o.push(R(79, 226, 7, 10, P.outline));
  o.push(R(81, 226, 3, 10, '#8a5c36'));
  o.push(R(6, 196, 96, 30, P.outline));
  o.push(R(9, 199, 90, 24, '#8a5c36'));
  o.push(R(9, 199, 90, 2, '#b9824e'));
  o.push(R(12, 202, 84, 18, '#f5e6c8'));
  o.push(R(12, 202, 84, 2, '#dcc69c'));
  o.push(T(54, 211, '纯纯镇', 18, '#6b3f27', { spacing: 3 }));
  o.push(star(14, 205, '#e8b85a', '#c9973c'));
  o.push(star(87, 205, '#e8b85a', '#c9973c'));
  o.push(meadowHR(2, 227, 16, 5, 5, 511, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(88, 227, 14, 5, 5, 512, ['#fff4d8', '#f39aa6', '#c9b0e8']));

  // ---------- 公寓 / 书店之间的小憩角 ----------
  o.push(hiTree(384, 158, 19));
  o.push(bush(410, 198, 9, { flowers: true }));
  o.push(bench(366, 250, 28, 'south'));
  o.push(lamp(412, 266, { h: 30, seed: 5 }));
  o.push(flowerCluster(370, 238, 3, 21));
  o.push(flowerCluster(400, 236, 3, 22));
  o.push(meadowHR(346, 178, 58, 18, 14, 601, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(344, 214, 52, 12, 10, 602, ['#fbf3dd', '#c9b0e8', '#f7cd5f']));
  o.push(meadowHR(354, 240, 30, 8, 6, 603, ['#fff4d8', '#f39aa6']));
  o.push(butterfly(358, 224, '#f7cd5f', '#f39aa6'));

  // ---------- 书店 / 健身房之间：公告栏、长椅、树 ----------
  o.push(hiTree(700, 196, 16));
  o.push(hiTree(744, 186, 17));
  o.push(hiPine(756, 214, 34));
  o.push(noticeboard(660, 224));
  o.push(bench(718, 236, 26, 'south'));
  o.push(lamp(648, 266, { h: 30, seed: 6 }));
  o.push(flowerCluster(730, 262, 4, 13));
  o.push(flowerCluster(760, 256, 3, 14));
  o.push(meadowHR(614, 90, 54, 20, 14, 604, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(716, 142, 108, 10, 12, 605, ['#fbf3dd', '#f7cd5f', '#c9b0e8']));
  o.push(meadowHR(618, 252, 26, 10, 8, 606, ['#fff4d8', '#f39aa6']));
  o.push(butterfly(704, 168, '#bfe0e8', '#f7cd5f'));

  // ---------- 苹果园（健身房以东、北侧空地 与 东侧空地 之间） ----------
  o.push(fenceX(1016, 1192, 112));
  o.push(fenceY(1014, 112, 158));
  o.push(fenceY(1188, 112, 158));
  const apple = (x, y, r, fruit, seed) => hiTree(x, y, r, { pal: TREE_PAL_APPLE, trunkH: Math.round(r * 0.72), fruit });
  o.push(apple(1034, 160, 15, [[-5, 3], [5, -1], [0, 8], [-9, 7]]));
  o.push(apple(1074, 178, 16, [[-6, 4], [5, -2], [1, 9], [-10, 8]]));
  o.push(apple(1116, 152, 15, [[-4, 5], [6, 1], [0, 8], [-8, 8]]));
  o.push(apple(1154, 176, 16, [[-6, 3], [4, 5], [8, -2], [-1, 9]]));
  o.push(apple(1184, 154, 13, [[-4, 4], [5, 1], [0, 7]]));
  o.push(meadowHR(1022, 128, 166, 8, 20, 611, ['#fff4d8', '#f7cd5f', '#f39aa6', '#fbf3dd']));
  // 果园边的小梯子
  o.push(pixelPath([[1146, 150], [1158, 178]], 2, P.outline));
  o.push(pixelPath([[1146, 150], [1158, 178]], 1, '#d9b981'));
  o.push(R(1143, 148, 8, 2, P.outline), R(1144, 148, 6, 1, '#e0c08c'));
  o.push(R(1155, 176, 8, 2, P.outline), R(1156, 176, 6, 1, '#e0c08c'));
  o.push(R(1149, 160, 6, 1, '#c08a52'));

  // ---------- 东侧空地周围 ----------
  o.push(bench(1012, 214, 24, 'south'));
  o.push(lamp(1008, 266, { h: 30, seed: 7 }));
  o.push(flowerCluster(1020, 292, 3, 15));
  o.push(flowerCluster(1014, 246, 3, 16));
  o.push(meadowHR(1006, 238, 28, 20, 10, 612, ['#fff4d8', '#f39aa6', '#f7cd5f']));
  o.push(meadowHR(1010, 300, 24, 12, 8, 613, ['#fbf3dd', '#c9b0e8']));

  // ---------- 便利店东侧：冰柜、花田、蜂箱、树 ----------
  // 冰柜（和旧版一致，坐标 ×1.5）
  o.push(ellipse(1112, 402, 19, 4, '#3f5f30', ' fill-opacity="0.25"'));
  o.push(R(1094, 360, 34, 40, P.outline));
  o.push(R(1097, 363, 28, 34, '#f7f2e6'));
  o.push(R(1097, 363, 28, 12, '#d9584a'));
  o.push(R(1097, 363, 28, 3, '#ef7c6c'));
  o.push(R(1100, 367, 22, 2, '#b83f33'));
  o.push(R(1109, 372, 5, 2, '#3a2a20'));
  o.push(R(1099, 377, 24, 18, '#e8f1f4'));
  o.push(R(1099, 377, 24, 1, '#c9d8dd'));
  o.push(T(1111, 387, '冰', 14, '#3f6a8a'));
  o.push(R(1097, 397, 28, 3, '#b9c6c6'));
  o.push(hiTree(1168, 388, 18));
  // 花田招牌 + 围栏 + 花垄
  o.push(miniSign(1120, 401, 28, 15, '花田', 9, { postLen: 5 }));
  o.push(fenceX(1098, 1190, 424));
  o.push(fenceY(1096, 424, 500));
  o.push(fenceY(1188, 424, 500));
  o.push(R(1102, 432, 86, 80, P.outline));
  o.push(R(1105, 435, 80, 74, '#7a5a3b'));
  o.push(R(1108, 438, 74, 68, '#8f6c47'));
  o.push(R(1108, 438, 74, 3, '#a07a52'));
  for (let r = 0; r < 5; r++) {
    const by = 442 + r * 12;
    for (let i = 0; i < 8; i++) {
      const bx = 1111 + i * 9;
      const cols = ['#e6665d', '#f7cd5f', '#c9b0e8', '#f39aa6', '#fff4d8'];
      const c = cols[(r + (i % 2)) % cols.length];
      o.push(HR(bx * ARTS - 4, (by + 5) * ARTS, 4, 2, '#5e9c49'));
      o.push(HR(bx * ARTS + 4, (by + 6) * ARTS, 4, 2, '#4f8a3f'));
      o.push(littleFlowerHR(Math.round(bx * ARTS), Math.round(by * ARTS), c, '#ffe27a'));
    }
  }
  // 蜂箱
  o.push(R(1169, 404, 17, 19, P.outline));
  o.push(R(1171, 406, 13, 5, '#e8c27a'));
  o.push(R(1171, 411, 13, 4, '#c99a4e'));
  o.push(R(1171, 415, 13, 4, '#e8c27a'));
  o.push(R(1173, 417, 4, 3, '#3b2c22'));
  o.push(R(1171, 406, 13, 1, '#f7e0a8'));
  for (const [bx, by] of [[1190, 410], [1186, 400], [1194, 416]]) {
    // 蜂箱旁的小蜜蜂：坐标是设计坐标，用 ARTS 换算到旧成品空间再交给 HR（HR 再放大 RAWS）
    const rawX = bx * ARTS;
    const rawY = by * ARTS;
    o.push(HR(rawX, rawY, 2, 2, '#f7cd5f'), HR(rawX - 1, rawY + 1, 1, 1, '#3b2c22'), HR(rawX + 2, rawY, 1, 1, '#3b2c22'));
  }
  o.push(meadowHR(1128, 516, 2, 2, 2, 614));
  o.push(lamp(1194, 526, { h: 30, seed: 72 }));
  o.push(flowerCluster(1180, 594, 3, 47));
  o.push(meadowHR(1176, 572, 20, 20, 8, 615, ['#fff4d8', '#f7cd5f', '#f39aa6']));

  // ---------- 便利店 / 广场之间的小绿带 ----------
  o.push(bench(842, 420, 28, 'south'));
  o.push(hiTree(856, 474, 12, { trunkH: 9 }));
  o.push(flowerCluster(858, 374, 3, 31));
  o.push(flowerCluster(862, 508, 3, 32));
  o.push(bush(852, 538, 8, { flowers: true }));
  o.push(grassTuft(844, 350, '#6a9d4c'));
  o.push(meadowHR(838, 436, 36, 24, 12, 616, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(840, 516, 34, 18, 10, 617, ['#fbf3dd', '#c9b0e8', '#f7cd5f']));
  o.push(butterfly(866, 392, '#f7cd5f', '#f39aa6'));

  // ---------- 主街路灯（南侧 / 北侧） ----------
  o.push(lamp(160, 316, { h: 30, seed: 8 }));
  o.push(lamp(404, 304, { h: 30, seed: 9 }));
  o.push(lamp(790, 304, { h: 30, seed: 10 }));
  o.push(meadowHR(326, 306, 36, 14, 8, 618, ['#fff4d8', '#f7cd5f']));
  o.push(meadowHR(326, 246, 26, 12, 8, 619, ['#fbf3dd', '#f39aa6']));

  // ---------- 左中：小树、社区菜园与周末小集市 ----------
  o.push(hiTree(414, 350, 18));
  o.push(meadowHR(336, 88, 86, 24, 16, 620, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(600, 76, 62, 16, 12, 621, ['#fbf3dd', '#c9b0e8', '#f7cd5f']));
  o.push(miniSign(400, 366, 28, 15, '菜园', 9, { postLen: 5 }));
  o.push(vegBed(392, 392, 32, 22, 'cabbage'));
  o.push(vegBed(434, 392, 32, 22, 'carrot'));
  o.push(vegBed(392, 420, 32, 22, 'tomato'));
  o.push(vegBed(434, 420, 32, 22, 'flower'));
  o.push(flowerCluster(380, 388, 2, 27));
  o.push(flowerCluster(470, 424, 3, 28));
  o.push(stall(402, 467, 'fruit', '鲜果'));
  o.push(stall(450, 467, 'flower', '花束'));
  o.push(barrel(378, 500, 12, 14));
  o.push(crate(456, 505, 14, 12));
  o.push(R(470, 508, 5, 7, P.outline), R(471, 509, 3, 5, '#c08a52'));
  o.push(meadowHR(376, 458, 8, 34, 5, 622, ['#fff4d8', '#f39aa6']));
  o.push(meadowHR(410, 506, 40, 8, 8, 623, ['#fff4d8', '#f7cd5f', '#c9b0e8']));
  o.push(meadowHR(468, 384, 6, 28, 4, 624, ['#fbf3dd', '#f7cd5f']));

  // ---------- 咖啡馆南侧的后院小天台（避开 plot-w 空地；随咖啡馆一起下移 CAFE_SHIFT） ----------
  const deck = [];
  deck.push(R(214, 514, 96, 29, P.outline));
  deck.push(R(217, 516, 90, 25, '#b9824e'));
  for (let y = 517; y < 540; y += 5) {
    deck.push(R(217, y, 90, 1, '#d9a76f'));
    deck.push(R(217, y + 4, 90, 1, '#8a5b36'));
  }
  deck.push(R(217, 516, 90, 2, '#e0ab70'));
  deck.push(R(217, 516, 3, 25, '#cfa06a'));
  deck.push(R(304, 516, 3, 25, '#8a5b36'));
  deck.push(bistroSet(241, 526));
  deck.push(bistroSet(283, 526));
  deck.push(flowerCluster(330, 536, 3, 625));
  deck.push(meadowHR(326, 512, 14, 26, 8, 626, ['#fff4d8', '#f7cd5f']));
  deck.push(meadowHR(156, 512, 22, 26, 8, 627, ['#fbf3dd', '#f39aa6']));
  o.push(`<g transform="translate(0 ${px2(CAFE_SHIFT * S)})">${deck.join('')}</g>`);

  // ---------- 公园添彩：细花、蝴蝶、草簇 ----------
  o.push(meadowHR(110, 686, 122, 7, 18, 631, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(246, 684, 86, 8, 14, 632, ['#fbf3dd', '#c9b0e8', '#f7cd5f']));
  o.push(meadowHR(296, 612, 34, 8, 8, 633, ['#fff4d8', '#f39aa6']));
  o.push(meadowHR(118, 638, 36, 12, 10, 634, ['#f7cd5f', '#fbf3dd', '#c9b0e8']));
  o.push(meadowHR(196, 610, 36, 8, 8, 635, ['#fff4d8', '#f7cd5f']));
  o.push(butterfly(124, 630, '#f7cd5f', '#f39aa6'));
  o.push(butterfly(284, 640, '#bfe0e8', '#f7cd5f'));
  o.push(butterfly(310, 606, '#f39aa6', '#fbf3dd'));

  // ---------- 河畔草地（plot-sw 空地以东 / 桥两侧） ----------
  o.push(hiTree(566, 668, 21, { trunkH: 15 }));
  o.push(bench(500, 676, 32, 'south'));
  o.push(lamp(542, 688, { h: 30, seed: 41 }));
  o.push(bush(456, 684, 8, { flowers: true }));
  o.push(flowerCluster(528, 638, 4, 38));
  o.push(flowerCluster(590, 692, 3, 39));
  o.push(flowerCluster(424, 690, 4, 40));
  o.push(meadowHR(438, 680, 58, 10, 14, 641, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(520, 678, 40, 10, 10, 642, ['#fbf3dd', '#c9b0e8', '#f7cd5f']));
  o.push(meadowHR(550, 624, 34, 14, 10, 643, ['#fff4d8', '#f39aa6', '#f7cd5f']));
  o.push(meadowHR(350, 686, 96, 8, 16, 644, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(butterfly(544, 652, '#f7cd5f', '#f39aa6'));
  o.push(butterfly(478, 690, '#bfe0e8', '#f7cd5f'));

  // ---------- 桥与码头之间（避开「星光码头」路牌） ----------
  o.push(hiTree(694, 654, 18));
  o.push(bench(720, 674, 32, 'south'));
  o.push(lamp(762, 688, { h: 30, seed: 42 }));
  o.push(bush(772, 670, 9, { flowers: true }));
  o.push(flowerCluster(666, 606, 3, 43));
  o.push(flowerCluster(674, 690, 4, 44));
  o.push(flowerCluster(748, 646, 3, 45));
  o.push(meadowHR(652, 590, 48, 12, 10, 645, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(736, 652, 24, 8, 6, 646, ['#fbf3dd', '#c9b0e8']));
  o.push(butterfly(688, 624, '#f7cd5f', '#f39aa6'));

  // ---------- 码头前的小观景位（plot-se 空地以西） ----------
  o.push(bench(908, 604, 30, 'south'));
  o.push(flowerCluster(884, 616, 3, 51));
  o.push(meadowHR(878, 590, 56, 14, 12, 647, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(940, 592, 24, 20, 8, 648, ['#fbf3dd', '#c9b0e8', '#f7cd5f']));

  // ---------- 码头以东（plot-se 空地四周） ----------
  o.push(hiTree(978, 626, 16));
  o.push(hiTree(974, 688, 16));
  o.push(hiTree(1190, 650, 14));
  o.push(hiPine(1194, 700, 28));
  o.push(bench(1084, 680, 32, 'south'));
  o.push(lamp(1050, 690, { h: 30, seed: 46 }));
  o.push(bush(1024, 688, 9, { flowers: true }));
  o.push(meadowHR(982, 662, 36, 20, 10, 649, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(1174, 676, 20, 18, 8, 650, ['#fbf3dd', '#c9b0e8', '#f7cd5f']));
  o.push(meadowHR(1004, 686, 36, 8, 8, 651, ['#fff4d8', '#f39aa6']));
  o.push(meadowHR(1180, 612, 14, 24, 7, 652, ['#fff4d8', '#f7cd5f']));

  // ---------- 底部零散花草 ----------
  o.push(meadowHR(332, 540, 12, 6, 4, 653, ['#f7cd5f', '#fff4d8']));
  o.push(meadowHR(572, 690, 32, 8, 8, 654, ['#fff4d8', '#f7cd5f', '#f39aa6']));
  o.push(meadowHR(880, 568, 40, 8, 8, 655, ['#fbf3dd', '#f7cd5f']));
  o.push(meadowHR(700, 570, 44, 8, 8, 656, ['#fff4d8', '#f39aa6']));

  return G('decor', 'class="decor"', o);
}

/* ================================================================== *
 *  以下由 buildMapSvg 统一组装
 * ================================================================== */

const PLACEHOLDER = '';

/* ------------------------------------------------------------------ *
 *  组装地图 SVG
 * ------------------------------------------------------------------ */
function buildMapSvg() {
  const parts = [];
  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${OUT_W} ${OUT_H}" shape-rendering="crispEdges" text-rendering="geometricPrecision" role="img" aria-labelledby="map-title map-desc">`,
  );
  parts.push(`<title id="map-title">纯纯镇 · 手绘像素小镇地图 · 2400×1600</title>`);
  parts.push(
    `<desc id="map-desc">纯纯镇全景（2400×1600 精细版）：北侧是纯纯公寓、纸页书店与铁树健身房，主街两侧是街角咖啡与叮当便利店，镇中心是喷泉广场，南侧沿河是河畔公园、石桥与星光码头；镇中 8 块可建设空地保持为清空的草坪地块。所有地点、道路与地块锚点均直接使用 shared/layout.mjs 的 2400×1600 坐标（1800×1200 版整体 4/3 等比放大；街角咖啡局部下移 40px 摊开）。</desc>`,
  );
  parts.push(G('ground', '', buildGroundV2()));
  parts.push(buildPlots());
  parts.push(G('backdrop', 'class="backdrop"', buildBackdropV2()));
  parts.push(G('river', '', buildRiver()));
  parts.push(buildPaths());
  parts.push(buildPlaza());
  parts.push(buildBridge());
  parts.push(buildDock());
  parts.push(G('river-decor', 'class="river-decor"', buildRiverDecor()));
  parts.push(buildHome());
  parts.push(buildBookstore());
  parts.push(buildGym());
  parts.push(buildCafe());
  parts.push(buildStore());
  parts.push(buildPark());
  parts.push(buildDecorV2());
  parts.push('</svg>');
  return parts.filter((s) => typeof s === 'string' && s.trim().length > 0).join('\n') + '\n';
}

/* ------------------------------------------------------------------ *
 *  写文件 + 自检
 * ------------------------------------------------------------------ */
function verifyMap(svg) {
  const problems = [];
  const bytes = Buffer.byteLength(svg, 'utf8');
  const maxBytes = 4 * 1024 * 1024;
  if (!svg.startsWith('<?xml')) problems.push('缺少 XML 声明');
  const required = [
    `width="${OUT_W}"`,
    `height="${OUT_H}"`,
    `viewBox="0 0 ${OUT_W} ${OUT_H}"`,
    'shape-rendering="crispEdges"',
  ];
  for (const needle of required) if (!svg.includes(needle)) problems.push(`缺少 ${needle}`);
  if (bytes > maxBytes) problems.push(`SVG 超过 4MB 上限：${(bytes / 1024 / 1024).toFixed(2)} MB`);
  // 外链检查：xmlns 命名空间是唯一允许的 URL
  const noNs = svg.replaceAll('http://www.w3.org/2000/svg', '');
  if (/https?:\/\//.test(noNs)) problems.push('发现外链 URL');
  if (/<(image|foreignObject|script|style|iframe|use)\b/.test(svg)) problems.push('发现不允许的元素');
  if (/\b(?:href|src)=["']/.test(svg.replace(/xmlns="[^"]*"/g, ''))) problems.push('发现 href/src 外链');
  if (/<(linearGradient|radialGradient|filter)\b/.test(svg)) problems.push('发现渐变/滤镜');

  // 8 个基础地点：分组、锚点（layout×LAYOUT_SCALE）、中文路牌
  for (const loc of LOCATIONS) {
    const gid = `building-${loc.id}`;
    if (!svg.includes(`<g id="${gid}"`)) problems.push(`缺少地点元素 ${gid}`);
    if (!svg.includes(`data-location="${loc.id}"`)) problems.push(`地点 ${loc.id} 缺少 data-location`);
    const anchor = layPt(loc.x, loc.y);
    const re = new RegExp(`<g id="${gid}"[^>]*data-location="${loc.id}"[^>]*data-anchor="${anchor.replace('.', '\\.')}"`);
    if (!re.test(svg)) problems.push(`地点 ${loc.id} 的 data-anchor 不是 ${anchor}`);
    if (!svg.includes(`>${loc.name}<`)) problems.push(`缺少中文路牌文字：${loc.name}`);
  }
  // 5 栋建筑的门坐标（设计坐标 × S；cafe 随局部摊开下移 CAFE_SHIFT）
  const doors = { home: [220, 235], bookstore: [515, 225], gym: [890, 225], cafe: [210, 350 + CAFE_SHIFT], store: [985, 350] };
  for (const [id, [dx, dy]] of Object.entries(doors)) {
    const expect = outPt(dx, dy);
    const re = new RegExp(`<g id="building-${id}"[^>]*data-door="${expect.replace('.', '\\.')}"`);
    if (!re.test(svg)) problems.push(`建筑 ${id} 的 data-door 不是 ${expect}`);
  }

  // 8 个可建设地块：清空的地块分组（纯装饰/占位，不参与导航）
  if (typeof PLOTS !== 'undefined') {
    for (const p of PLOTS) {
      const gid = `plot-${p.id}`;
      if (!svg.includes(`<g id="${gid}"`)) problems.push(`缺少地块分组 ${gid}`);
      if (!svg.includes(`data-plot="${p.id}"`)) problems.push(`地块 ${p.id} 缺少 data-plot`);
      const anchor = layPt(p.x, p.y);
      const re = new RegExp(`<g id="${gid}"[^>]*data-plot="${p.id}"[^>]*data-anchor="${anchor.replace('.', '\\.')}"`);
      if (!re.test(svg)) problems.push(`地块 ${p.id} 的 data-anchor 不是 ${anchor}`);
      if (!svg.includes(`data-hub="${p.hub}"`)) problems.push(`地块 ${p.id} 缺少 data-hub`);
    }
  }

  // 路径节点校验：paths 分组里必须记录全部 NAV_EDGES 与放大后的节点坐标
  const edgesAttr = `data-edges="${NAV_EDGES.map(([a, b]) => `${a}>${b}`).join(' ')}"`;
  if (!svg.includes(edgesAttr)) problems.push('paths 分组没有覆盖全部 NAV_EDGES');
  const layNodes = Object.fromEntries(NAV_NODES.map((n) => [n.id, { x: n.x * LAYOUT_SCALE, y: n.y * LAYOUT_SCALE }]));
  const coordsAttr = `data-edge-coords="${NAV_EDGES.map(
    ([a, b]) => `${a}:${px2(layNodes[a].x)},${px2(layNodes[a].y)}-${b}:${px2(layNodes[b].x)},${px2(layNodes[b].y)}`,
  ).join(' ')}"`;
  if (!svg.includes(coordsAttr)) problems.push('paths 分组的 data-edge-coords 与 NAV_NODES 不一致');
  return problems;
}

function assertWellFormed(svg) {
  const problems = [];
  // 轻量 XML 括号配对检查（生成器内部自检；正式校验由 Node 脚本 / 浏览器完成）
  const stack = [];
  const tagRe = /<(\/?)([A-Za-z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  const body = svg.replace(/<\?xml[^>]*\?>/, '');
  let m;
  while ((m = tagRe.exec(body))) {
    const [, close, name, , selfClose] = m;
    if (close) {
      const top = stack.pop();
      if (top !== name) {
        problems.push(`XML 标签不配对：期望 </${top || '?'}>，得到 </${name}>`);
        break;
      }
    } else if (!selfClose) {
      stack.push(name);
    }
  }
  if (stack.length) problems.push(`XML 标签未闭合：${stack.join(', ')}`);
  return problems;
}

/* ------------------------------------------------------------------ *
 *  徽章 logo：64×64 像素小方章（小屋 + 树 + 小河 + 暖灯）
 * ------------------------------------------------------------------ */
function buildLogoSvg() {
  // 徽章始终是 64×64 原始像素，不参与地图的放大。
  const prevScale = SCALE;
  SCALE = 1;
  const wrap = [];
  const o = [];
  // 圆角方章：深色描边 → 米色内框 → 夜空
  o.push(rr(2, 2, 60, 60, 7, '#17272c'));
  o.push(rr(4, 4, 56, 56, 5, '#ead4a6'));
  o.push(rr(6, 6, 52, 52, 2, '#264754'));
  // 夜空分层
  o.push(R(8, 8, 49, 19, '#254653'));
  o.push(R(8, 27, 49, 10, '#2c505c'));
  o.push(R(8, 37, 49, 8, '#345a67'));
  // 星星
  const stars = [
    [11, 11, 2, 2],
    [15, 20, 2, 2],
    [51, 10, 2, 2],
    [46, 18, 2, 2],
    [54, 21, 1, 1],
    [20, 12, 1, 1],
  ];
  for (const [x, y, w, h] of stars) o.push(R(x, y, w, h, '#f7e7a8'));
  // 四角星
  o.push(R(33, 18, 2, 6, '#f7e7a8'));
  o.push(R(31, 20, 6, 2, '#f7e7a8'));
  o.push(R(33, 20, 2, 2, '#fffbe8'));
  // 灯笼的暖光晕（限制在画面内）
  const glow = [
    [8, 25, 2, 2], [8, 28, 1, 2], [13, 24, 2, 2], [14, 26, 2, 4], [15, 29, 1, 3],
    [9, 22, 2, 2], [11, 22, 3, 1], [9, 31, 2, 2], [12, 33, 2, 2], [15, 33, 2, 2],
    [7, 36, 1, 2], [14, 36, 1, 1],
  ];
  for (const [x, y, w, h] of glow) o.push(R(x, y, w, h, '#ffe694', ' fill-opacity="0.42"'));
  // 地面：草地 + 小河
  o.push(R(8, 45, 49, 5, '#4f8b53'));
  o.push(R(8, 45, 49, 1, '#65a36a'));
  o.push(R(8, 48, 49, 2, '#3d7147'));
  o.push(R(8, 50, 49, 8, '#3f7f9a'));
  o.push(R(8, 53, 49, 5, '#38738f'));
  o.push(R(8, 50, 49, 1, '#2c6078'));
  // 水波
  const waves = [
    [10, 52, 7, 1, '#7ac1d6'], [21, 51, 5, 1, '#9fd9e5'], [36, 52, 8, 1, '#6fb7cd'],
    [46, 51, 6, 1, '#a5dbe6'], [13, 55, 6, 1, '#a5dbe6'], [29, 56, 8, 1, '#5aa3bc'],
    [42, 55, 7, 1, '#7ac1d6'], [50, 56, 5, 1, '#5aa3bc'], [9, 57, 4, 1, '#5aa3bc'],
  ];
  for (const [x, y, w, h, c] of waves) o.push(R(x, y, w, h, c));
  // 窗灯在水里的倒影
  const refl = [
    [21, 52, 4, 1], [24, 54, 5, 1], [20, 56, 3, 1], [33, 52, 4, 1], [31, 54, 5, 1], [34, 56, 3, 1],
  ];
  for (const [x, y, w, h] of refl) o.push(R(x, y, w, h, '#f0c477'));

  // 小树（右侧）：轮廓 → 底色 → 中间调 → 亮部
  o.push(ellipse(49, 46, 7, 2, '#3b6d43'));
  // 树干
  o.push(R(46, 37, 6, 9, '#17272c'));
  o.push(R(47, 38, 3, 7, '#6b4630'));
  o.push(R(49, 38, 1, 7, '#523522'));
  // 树冠轮廓
  for (const [x, y, r] of [[48, 33, 7], [43, 35, 4], [52, 36, 4], [48, 27, 4]]) o.push(disc(x, y, r, '#17272c'));
  // 树冠底色
  for (const [x, y, r] of [[48, 33, 6], [43, 35, 3], [52, 36, 3], [48, 27, 3]]) o.push(disc(x, y, r, '#2f6b46'));
  // 中间调
  for (const [x, y, r] of [[46, 31, 4], [42, 34, 2], [51, 34, 2], [47, 26, 2]]) o.push(disc(x, y, r, '#3f8a56'));
  // 亮部
  for (const [x, y, r] of [[45, 29, 2], [41, 33, 1], [50, 32, 1], [47, 25, 1]]) o.push(disc(x, y, r, '#5aa86c'));
  o.push(R(43, 27, 2, 2, '#86c67f'));
  o.push(R(40, 31, 1, 1, '#86c67f'));
  o.push(R(49, 30, 2, 1, '#86c67f'));

  // 小屋：烟囱 → 屋顶 → 墙 → 门窗
  // 烟囱
  o.push(R(31, 9, 8, 14, '#17272c'));
  o.push(R(32, 10, 6, 12, '#9a4b3a'));
  o.push(R(33, 11, 2, 10, '#bd624a'));
  o.push(R(30, 8, 10, 3, '#17272c'));
  o.push(R(31, 9, 8, 2, '#e0cba0'));
  // 炊烟
  o.push(R(39, 8, 3, 3, '#c3d0d2'));
  o.push(R(42, 10, 2, 2, '#c3d0d2'));
  o.push(R(37, 6, 2, 2, '#c3d0d2', ' fill-opacity="0.8"'));
  // 屋顶（山墙）
  o.push(triangle(26, 14, 30, 15, '#17272c'));
  o.push(triangle(26, 17, 29, 12, '#c25b3f'));
  // 屋顶瓦纹与受光
  for (const [y, half] of [[20, 3], [24, 6], [28, 11]]) {
    o.push(R(26 - half, y, half * 2 + 1, 1, '#a34831'));
  }
  o.push(R(22, 21, 3, 1, '#dd7557'));
  o.push(R(18, 25, 3, 1, '#dd7557'));
  o.push(R(15, 28, 4, 1, '#dd7557'));
  o.push(R(25, 16, 2, 4, '#e07a55'));
  // 墙体外轮廓
  o.push(R(12, 29, 29, 17, '#17272c'));
  o.push(R(15, 30, 23, 14, '#f2e0bb'));
  o.push(R(34, 30, 3, 14, '#dcc79e'));
  o.push(R(15, 30, 23, 1, '#d8c198'));
  // 屋檐暗部
  o.push(R(15, 30, 23, 2, '#caae82'));
  // 门
  o.push(R(22, 35, 9, 10, '#17272c'));
  o.push(R(23, 36, 7, 8, '#7a4a2e'));
  o.push(R(24, 37, 5, 3, '#8f5a38'));
  o.push(R(24, 41, 5, 2, '#6a3f27'));
  o.push(R(28, 40, 1, 2, '#ffd985'));
  // 门楣小灯
  o.push(R(25, 34, 3, 2, '#ffd985'));
  // 左窗
  o.push(R(17, 32, 6, 7, '#17272c'));
  o.push(R(18, 33, 4, 5, '#ffd469'));
  o.push(R(18, 33, 1, 2, '#fff2b8'));
  o.push(R(20, 33, 1, 5, '#3a2a20'));
  o.push(R(18, 35, 4, 1, '#3a2a20'));
  // 右窗
  o.push(R(30, 32, 6, 7, '#17272c'));
  o.push(R(31, 33, 4, 5, '#ffd469'));
  o.push(R(31, 33, 1, 2, '#fff2b8'));
  o.push(R(33, 33, 1, 5, '#3a2a20'));
  o.push(R(31, 35, 4, 1, '#3a2a20'));

  // 路灯（左侧）
  o.push(R(7, 25, 7, 7, '#17272c'));
  o.push(R(8, 26, 5, 5, '#ffd469'));
  o.push(R(9, 26, 3, 4, '#fff2b8'));
  o.push(R(9, 24, 3, 1, '#17272c'));
  o.push(R(8, 32, 5, 2, '#17272c'));
  o.push(R(9, 34, 3, 11, '#17272c'));
  o.push(R(10, 34, 1, 10, '#3d5b52'));
  o.push(R(7, 44, 7, 3, '#17272c'));
  o.push(R(8, 44, 5, 2, '#3d5b52'));

  wrap.push('<?xml version="1.0" encoding="UTF-8"?>');
  wrap.push(
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" shape-rendering="crispEdges" role="img" aria-labelledby="logo-title logo-desc">',
  );
  wrap.push('<title id="logo-title">纯纯镇徽章</title>');
  wrap.push('<desc id="logo-desc">像素小屋、树、小河与一盏暖灯。</desc>');
  wrap.push(o.join('\n'));
  wrap.push('</svg>');
  SCALE = prevScale;
  return wrap.join('\n') + '\n';
}

const LOGO_SVG = buildLogoSvg();

function main() {
  mkdirSync(ASSET_DIR, { recursive: true });
  const svg = buildMapSvg();
  const problems = [...assertWellFormed(svg), ...verifyMap(svg)];
  if (problems.length) {
    console.error('✗ 地图自检失败：');
    for (const p of problems) console.error('  - ' + p);
    process.exitCode = 1;
  }
  writeFileSync(path.join(ASSET_DIR, 'map.svg'), svg, 'utf8');
  const buildingCount = (svg.match(/<g id="building-/g) || []).length;
  console.log(
    `✓ public/assets/map.svg  ${OUT_W}×${OUT_H}  ${(Buffer.byteLength(svg, 'utf8') / 1024).toFixed(1)} KB  地点分组 ${buildingCount}/${LOCATIONS.length}  地块 ${PLOTS.length}`,
  );
  if (typeof LOGO_SVG !== 'undefined' && LOGO_SVG) {
    writeFileSync(path.join(ASSET_DIR, 'logo.svg'), LOGO_SVG, 'utf8');
    console.log(`✓ public/assets/logo.svg  ${(LOGO_SVG.length / 1024).toFixed(1)} KB`);
  }
  if (problems.length) process.exitCode = 1;
}

main();
