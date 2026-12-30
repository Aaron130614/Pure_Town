#!/usr/bin/env node
/**
 * 纯纯镇 · 动态小镇特效层生成器（SMIL 动画，可在 <img> 中播放）
 * ------------------------------------------------------------------
 * 输出：
 *   public/assets/town-fx.svg        白天/夜晚都显示的动态层（烟、旗、水、船、喷泉、蝴蝶、蜜蜂、风）
 *   public/assets/town-night-fx.svg  仅夜晚显示的灯光层（窗灯、路灯、码头灯、喷泉边灯、水面倒影）
 *
 * 两张图都是 2400×1600 透明叠加层，坐标与 public/assets/map.svg 完全对齐。
 * 内部仍按旧 1800×1200 坐标编写动画，统一包在 <g transform="scale(4/3)"> 里输出 2400×1600；
 * 这与新 map.svg「旧画面整体 ×4/3」的放大完全一致。唯一的局部差异：街角咖啡在新地图里下移了 40px
 * （20 设计像素，±40px 局部摊开），所以咖啡馆相关的烟/旗/蒸汽/窗灯在旧坐标里额外 +30y。
 * 只使用 SVG 基础图元 + SMIL <animate>/<animateTransform>；无脚本、无外链、无字体、无 <image>。
 * 用法：node scripts/draw-town-fx.mjs
 *
 * 坐标对齐速查（新成品 2400×1600 / 旧 1800×1200 空间）：
 *   建筑/路牌：home 440,570 · cafe 420,690 · bookstore 1030,570 · plaza 1250,930 ·
 *              gym 1780,570 · store 1970,650 · park 460,1240 · dock 1740,1240
 *   喷泉中心 (1388,808)；河面 y≈1424–1600；桥 x≈1160–1320；码头平台 x≈1600–1900。
 *   本脚本不修改 map.svg / layout / 前端文件，只写上面两个 SVG。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const ASSET_DIR = path.join(ROOT, 'public', 'assets');
// 内部动画坐标仍按旧 1800×1200 编写；成品尺寸放大到 2400×1600（与 map.svg 等比 4/3）。
const W = 1800;
const H = 1200;
const OUT_W = 2400;
const OUT_H = 1600;
const FX_SCALE = OUT_W / W;
// 咖啡馆局部下移 40 新成品像素 = 旧坐标空间 +30。
const CAFE_DY = 30;
const MAX_BYTES = 500 * 1024;

/* ------------------------------------------------------------------ *
 *  基础工具
 * ------------------------------------------------------------------ */
const num = (v) => {
  const n = Math.round(v * 100) / 100;
  return Object.is(n, -0) ? '0' : String(n);
};
function R(x, y, w, h, fill, extra = '') {
  if (!(w > 0) || !(h > 0)) return '';
  return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${fill}"${extra}/>`;
}
function G(attrs, ...kids) {
  const flat = kids.flat(Infinity).filter((s) => typeof s === 'string' && s.length > 0);
  return `<g${attrs ? ' ' + attrs : ''}>${flat.join('')}</g>`;
}
function aRect(x, y, w, h, fill, anims = '', extra = '') {
  return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${fill}"${extra}>${anims}</rect>`;
}
const SPL3 = ['0.42 0 0.58 1', '0.42 0 0.58 1', '0.42 0 0.58 1'];
const SPL4 = ['0.42 0 0.58 1', '0.42 0 0.58 1', '0.42 0 0.58 1', '0.42 0 0.58 1'];

/** 通用 <animate>。begin 允许负值（相位错峰）。 */
function anim(attr, values, dur, opts = {}) {
  const { begin = '0s', keyTimes, calcMode = 'linear', keySplines, additive } = opts;
  let s = `<animate attributeName="${attr}" values="${values.join(';')}" dur="${dur}s" repeatCount="indefinite" begin="${begin}"`;
  if (keyTimes) s += ` keyTimes="${keyTimes.join(';')}"`;
  if (calcMode === 'spline') s += ` calcMode="spline" keySplines="${(keySplines || SPL4).join(';')}"`;
  else if (calcMode && calcMode !== 'linear') s += ` calcMode="${calcMode}"`;
  if (additive) s += ` additive="${additive}"`;
  return s + '/>';
}

/** 通用 <animateTransform>。 */
function trans(type, values, dur, opts = {}) {
  const { begin = '0s', keyTimes, calcMode = 'linear', keySplines, additive } = opts;
  let s = `<animateTransform attributeName="transform" type="${type}" values="${values.join(';')}" dur="${dur}s" repeatCount="indefinite" begin="${begin}"`;
  if (keyTimes) s += ` keyTimes="${keyTimes.join(';')}"`;
  if (calcMode === 'spline') s += ` calcMode="spline" keySplines="${(keySplines || SPL4).join(';')}"`;
  else if (calcMode && calcMode !== 'linear') s += ` calcMode="${calcMode}"`;
  if (additive) s += ` additive="${additive}"`;
  return s + '/>';
}

const neg = (sec) => `${num(-sec)}s`; // 负数 begin 字符串（相位偏移）

/* ------------------------------------------------------------------ *
 *  炊烟 / 蒸汽
 * ------------------------------------------------------------------ */
function smokePuff(x, y, o = {}) {
  const {
    dx = 14, rise = 56, size = 9, dur = 8, begin = '0s',
    colors = ['#eef1ea', '#d8ded8'], opacity = 0.82,
  } = o;
  const s = size;
  const [c1, c2] = colors;
  const body = [
    R(-s * 0.55, -s * 0.5, s * 1.1, s * 0.9, c1),
    R(-s * 0.95, -s * 0.15, s * 1.9, s * 0.62, c1),
    R(-s * 0.3, -s * 0.95, s * 0.8, s * 0.55, c2),
    R(s * 0.45, -s * 0.3, s * 0.5, s * 0.45, c2),
    R(-s * 0.2, -s * 0.35, s * 0.55, s * 0.4, '#ffffff', ' fill-opacity="0.4"'),
  ].join('');
  const mv = trans(
    'translate',
    ['0 0', `${num(dx * 0.18)} ${num(-rise * 0.3)}`, `${num(dx * 0.52)} ${num(-rise * 0.68)}`, `${num(dx)} ${num(-rise)}`],
    dur,
    { begin, keyTimes: [0, 0.2, 0.55, 1], calcMode: 'spline', keySplines: SPL3 },
  );
  const fade = anim('opacity', ['0', String(opacity), String(num(opacity * 0.78)), '0'], dur, { begin, keyTimes: [0, 0.18, 0.72, 1] });
  return `<g transform="translate(${num(x)} ${num(y)})"><g>${mv}${fade}${body}</g></g>`;
}
function smokeSet(x, y, o = {}) {
  const { puffs = 3, dur = 8, phase = 0, ...rest } = o;
  let out = '';
  for (let i = 0; i < puffs; i++) {
    out += smokePuff(x, y, {
      ...rest,
      dur,
      begin: neg(phase + (dur * i) / puffs),
      size: (rest.size || 9) * (1 - i * 0.14),
    });
  }
  return out;
}

/* ------------------------------------------------------------------ *
 *  小旗 / 彩旗
 * ------------------------------------------------------------------ */
function poleFlag(bx, by, o = {}) {
  const {
    poleH = 26, dir = 1, w = 20,
    colors = ['#c94f43', '#f7ead0', '#c94f43'],
    dur = 4.4, begin = '0s',
  } = o;
  const rows = [
    [6, 4, w, colors[0]],
    [3, 4, Math.round(w * 0.74), colors[1]],
    [0, 4, Math.round(w * 0.5), colors[2]],
  ];
  let flag = '';
  for (const [oy, h, ww, c] of rows) flag += R(dir > 0 ? 0 : -ww, oy, ww, h, c);
  flag += R(dir > 0 ? 1 : -w + 1, 0, Math.max(2, w - 2), 1, '#fff7e4', ' opacity="0.45"');
  flag += R(dir > 0 ? 0 : -w, 9, Math.round(w * 0.5), 1, '#000', ' opacity="0.16"');
  const d = dir > 0 ? 1 : -1;
  const swing = trans(
    'rotate',
    [`${-7 * d}`, `${4 * d}`, `${-2 * d}`, `${6 * d}`, `${-7 * d}`],
    dur,
    {
      begin, keyTimes: [0, 0.25, 0.5, 0.75, 1], calcMode: 'spline',
      keySplines: ['0.42 0 0.58 1', '0.42 0 0.58 1', '0.42 0 0.58 1', '0.42 0 0.58 1'],
    },
  );
  const pole = poleH > 0
    ? R(-1, -poleH, 3, poleH + 2, '#3b2c22') + R(0, -poleH + 1, 1, poleH, '#c08a52')
      + R(-2, -poleH - 1, 5, 3, '#e0b077') + R(-2, -poleH + 1, 5, 1, '#3b2c22')
    : '';
  return `<g transform="translate(${num(bx)} ${num(by)})">${pole}<g transform="translate(0 ${-poleH})"><g>${swing}${flag}</g></g></g>`;
}

/** 彩旗绳：两端 (x0,y0)-(x1,y1)，中点下垂 sag 像素。 */
function bunting(x0, y0, x1, y1, sag, n, palette, o = {}) {
  const { dur = 4.6, fw = 9, phase = 0.2 } = o;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const cy = my + sag * 2;
  const d0 = `M ${num(x0)} ${num(y0)} Q ${num(mx)} ${num(cy)} ${num(x1)} ${num(y1)}`;
  const d1 = `M ${num(x0)} ${num(y0)} Q ${num(mx + 3)} ${num(cy + 4)} ${num(x1)} ${num(y1)}`;
  const d2 = `M ${num(x0)} ${num(y0)} Q ${num(mx - 3)} ${num(cy + 3)} ${num(x1)} ${num(y1)}`;
  let out = `<path d="${d0}" fill="none" stroke="#f4ead2" stroke-width="2" stroke-linecap="round">${anim('d', [d0, d1, d2, d0], dur * 1.4, { begin: neg(phase), keyTimes: [0, 0.3, 0.65, 1], calcMode: 'spline', keySplines: SPL3 })}</path>`;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1;
    const py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    const c1 = palette[i % palette.length];
    const c2 = palette[(i + 2) % palette.length];
    const left = -Math.floor(fw / 2);
    let flag = R(left, 0, fw, 4, c1) + R(left, 4, Math.max(3, fw - 2), 3, c2) + R(left, 7, Math.max(2, fw - 4), 3, c1);
    flag += R(left + 1, 0, Math.max(2, fw - 3), 1, '#fff7e4', ' opacity="0.5"');
    const swing = trans(
      'rotate',
      ['-9', '6', '-4', '9', '-9'],
      dur + (i % 3) * 0.32,
      {
        begin: neg((i * 0.37 + phase) % (dur + 1)),
        keyTimes: [0, 0.25, 0.5, 0.75, 1],
        calcMode: 'spline',
        keySplines: ['0.42 0 0.58 1', '0.42 0 0.58 1', '0.42 0 0.58 1', '0.42 0 0.58 1'],
      },
    );
    out += `<g transform="translate(${num(px)} ${num(py)})"><g>${swing}${flag}</g></g>`;
  }
  return out;
}

/* ------------------------------------------------------------------ *
 *  水面：船、涟漪、波光、鱼漂
 * ------------------------------------------------------------------ */
function bobber(x, y) {
  let out = '';
  out += `<g transform="translate(${x} ${y})"><g>${trans('translate', ['0 0', '0 2', '0 -1', '0 2', '0 0'], 5.2, { keyTimes: [0, 0.25, 0.5, 0.75, 1], calcMode: 'spline', keySplines: SPL4 })}${R(-2, -6, 5, 4, '#e2573f')}${R(-2, -2, 5, 4, '#f7f2e6')}${R(-3, 2, 7, 3, '#c94f43')}${R(-1, -9, 3, 3, '#e2573f')}${R(-2, -6, 2, 1, '#ffb09a')}${R(-3, -2, 7, 1, '#3b2c22')}</g></g>`;
  for (const [rx0, rx1, dur, begin] of [[8, 24, 5.4, 0], [14, 34, 6.4, 2.6]]) {
    out += aEllipse(x, y + 4, rx0, 3, rx1, 7, '#c6edf4', 5.4, neg(begin), dur);
  }
  out += `<g transform="translate(${x - 11} ${y - 16})"><g>${anim('opacity', ['0.05', '0.95', '0.15', '0.75', '0.05'], 4.2, { keyTimes: [0, 0.2, 0.48, 0.7, 1], begin: neg(0.6) })}${R(-1, -6, 3, 13, '#fff7da')}${R(-6, -1, 13, 3, '#fff7da')}${R(-2, -2, 5, 5, '#ffffff')}</g></g>`;
  return out;
}

/** 会呼吸的环形涟漪（ellipse 描边）。 */
function aEllipse(cx, cy, rx0, ry0, rx1, ry1, stroke, strokeW, begin, dur) {
  const kt = [0, 0.45, 1];
  return `<ellipse cx="${num(cx)}" cy="${num(cy)}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" opacity="0">${anim('rx', [String(rx0), String(num(rx0 + (rx1 - rx0) * 0.55)), String(rx1)], dur, { begin, keyTimes: kt })}${anim('ry', [String(ry0), String(num(ry0 + (ry1 - ry0) * 0.55)), String(ry1)], dur, { begin, keyTimes: kt })}${anim('opacity', ['0.7', '0.38', '0'], dur, { begin, keyTimes: kt })}</ellipse>`;
}

/** 地图里已有的两条小船：只在水面加呼吸涟漪，不遮挡船体。 */
function boatRipple(cx, cy, dur = 6.4, phase = 0) {
  let out = '';
  out += aEllipse(cx, cy, 34, 4, 50, 8, '#c6edf4', 2, neg(phase), dur);
  out += aEllipse(cx, cy + 1, 44, 5, 62, 10, '#9fd9e5', 2, neg(phase + dur * 0.45), dur);
  return out;
}

/** 新版动态小划艇（不遮地图原有船与码头）。 */
function rowboatFx(x, y) {
  const hull = [
    R(-30, -10, 60, 4, '#3b2c22'),
    R(-34, -6, 68, 8, '#3b2c22'),
    R(-31, 2, 62, 6, '#3b2c22'),
    R(-24, 8, 48, 4, '#3b2c22'),
    R(-18, 12, 36, 3, '#3b2c22'),
    R(-29, -9, 58, 3, '#f2e0bb'),
    R(-32, -5, 64, 6, '#a9743f'),
    R(-29, 1, 58, 5, '#8a5a36'),
    R(-22, 6, 44, 3, '#7c5333'),
    R(-15, 9, 30, 3, '#6b4a30'),
    R(-28, -3, 56, 4, '#c99a63'),
    R(-24, -2, 48, 2, '#e0c08c'),
    R(-32, -5, 64, 1, '#d9a36a'),
    R(-29, 5, 58, 1, '#5f4229'),
    // 坐板
    R(-14, -9, 5, 15, '#3b2c22'), R(-13, -8, 3, 13, '#d9a36a'),
    R(9, -9, 5, 15, '#3b2c22'), R(10, -8, 3, 13, '#d9a36a'),
    // 船头红漆
    R(28, -3, 4, 6, '#b8443a'), R(29, -2, 2, 2, '#e27a62'),
    // 船桨
    R(-22, -8, 14, 2, '#3b2c22'), R(-20, -7, 20, 2, '#e0c08c'),
    R(12, 2, 18, 2, '#3b2c22'), R(14, 3, 20, 1, '#e0c08c'),
    R(30, 1, 6, 4, '#3b2c22'), R(31, 2, 5, 2, '#d9b981'),
    // 水线亮边
    R(-30, 6, 60, 1, '#8fd0e1', ' opacity="0.45"'),
  ].join('');
  const bob = trans('translate', ['0 0', '0 -2', '0 0', '0 2', '0 0'], 5.4, { keyTimes: [0, 0.25, 0.5, 0.75, 1], calcMode: 'spline', keySplines: SPL4 });
  return `<g transform="translate(${x} ${y})"><g>${bob}${hull}</g></g>`;
}

/** 新版动态小帆船。 */
function sailboatFx(x, y) {
  const hull = [
    R(-24, -9, 48, 4, '#3b2c22'),
    R(-28, -5, 56, 8, '#3b2c22'),
    R(-24, 3, 48, 6, '#3b2c22'),
    R(-15, 9, 30, 3, '#3b2c22'),
    R(-23, -8, 46, 3, '#f2e0bb'),
    R(-26, -4, 52, 6, '#3f7b78'),
    R(-23, 2, 46, 4, '#2f5f66'),
    R(-15, 6, 30, 3, '#274e55'),
    R(-22, -2, 44, 2, '#c94f43'),
    R(-26, -4, 52, 1, '#6fc0b7'),
    R(-14, -8, 28, 2, '#c9a36a'),
    // 桅杆
    R(-1, -38, 3, 32, '#3b2c22'), R(0, -37, 1, 30, '#c08a52'),
    // 主帆（阶梯像素）
    R(3, -36, 4, 6, '#f7f0dd'), R(3, -30, 7, 6, '#f7f0dd'), R(3, -24, 10, 6, '#f7f0dd'),
    R(3, -18, 13, 6, '#f2e6ca'), R(3, -12, 15, 5, '#e9dcc0'),
    R(3, -36, 1, 24, '#fffaf0'),
    R(4, -20, 11, 2, '#c94f43'),
    R(17, -14, 3, 3, '#3b2c22'),
    // 前帆
    R(-5, -30, 3, 7, '#e9dcc0'), R(-9, -24, 4, 7, '#e9dcc0'), R(-13, -18, 4, 6, '#e9dcc0'),
    // 水线亮边
    R(-24, 4, 48, 1, '#8fd0e1', ' opacity="0.45"'),
  ].join('');
  const bob = trans('translate', ['0 0', '0 -2', '0 0', '0 2', '0 0'], 6.0, { keyTimes: [0, 0.25, 0.5, 0.75, 1], calcMode: 'spline', keySplines: SPL4 });
  // 桅顶小旗（在帆船局部坐标里轻摆）
  const swing = trans('rotate', ['-10', '8', '-5', '10', '-10'], 3.6, { begin: '-0.6s', keyTimes: [0, 0.25, 0.5, 0.75, 1], calcMode: 'spline', keySplines: SPL4 });
  const mastFlag = `<g transform="translate(0 -38)"><g>${swing}${R(0, -4, 9, 3, '#c94f43')}${R(0, -1, 6, 3, '#f7ead0')}</g></g>`;
  return `<g transform="translate(${x} ${y})"><g>${bob}${hull}${mastFlag}</g></g>`;
}

/** 水面浮动亮纹。 */
function waveDash(x, y, w, o = {}) {
  const { dur = 6, begin = '0s', amp = 5, c1 = '#a9dfe9', c2 = '#8fd0e1' } = o;
  const body = R(0, 0, w, 2, c1) + R(Math.round(w * 0.3), -3, Math.max(6, Math.round(w * 0.42)), 2, c1) + R(-2, 3, Math.max(5, Math.round(w * 0.28)), 1, c2);
  const mv = trans('translate', ['0 0', `${amp} -1`, '0 0', `${-amp} 1`, '0 0'], dur, { begin, keyTimes: [0, 0.25, 0.5, 0.75, 1], calcMode: 'spline', keySplines: SPL4 });
  const fade = anim('opacity', ['0.25', '0.85', '0.4', '0.72', '0.25'], dur, { begin, keyTimes: [0, 0.25, 0.5, 0.75, 1] });
  return `<g transform="translate(${x} ${y})"><g>${mv}${fade}${body}</g></g>`;
}

/** 十字星闪光（水面 / 鱼漂 / 路灯旁）。 */
function sparkle(x, y, size = 3, o = {}) {
  const { dur = 4.2, begin = '0s', color = '#fff7da' } = o;
  const body = R(-size / 2, -size * 1.6, size, size * 3.2, color) + R(-size * 1.6, -size / 2, size * 3.2, size, color) + R(-size / 2, -size / 2, size, size, '#ffffff');
  const fade = anim('opacity', ['0.05', '0.95', '0.12', '0.72', '0.05'], dur, { begin, keyTimes: [0, 0.2, 0.5, 0.7, 1] });
  return `<g transform="translate(${num(x)} ${num(y)})"><g>${fade}${body}</g></g>`;
}

/* ------------------------------------------------------------------ *
 *  喷泉：水柱、落水、池面涟漪
 * ------------------------------------------------------------------ */
function arcDrop(x, y, values, dur, begin, color, w = 3, h = 5) {
  const mv = trans('translate', values, dur, { begin, keyTimes: [0, 0.14, 0.3, 0.5, 0.75, 1], calcMode: 'spline', keySplines: ['0.3 0 0.7 1', '0.3 0 0.7 1', '0.35 0 0.65 1', '0.35 0 0.65 1', '0.35 0 0.65 1'] });
  const fade = anim('opacity', ['0', '0.95', '0.92', '0.8', '0.35', '0'], dur, { begin, keyTimes: [0, 0.12, 0.4, 0.68, 0.88, 1] });
  const drop = R(-w / 2, -h / 2, w, h, color) + R(-w / 2, -h / 2, 1, Math.max(1, h - 2), '#f2fcfe');
  return `<g transform="translate(${x} ${y})"><g>${mv}${fade}${drop}</g></g>`;
}

/** 高度脉动的喷泉水柱（底端固定，顶端上下伸缩）。 */
function pulseJet(x, baseY, w, hMin, hMax, dur, begin, color) {
  const hs = [hMin, hMax, (hMin + hMax) / 2, hMax * 0.86, hMin];
  const ys = hs.map((h) => -h);
  const kt = [0, 0.25, 0.5, 0.75, 1];
  const a = anim('y', ys.map(String), dur, { begin, keyTimes: kt })
    + anim('height', hs.map((v) => String(num(v))), dur, { begin, keyTimes: kt })
    + anim('opacity', ['0.5', '0.95', '0.7', '0.88', '0.5'], dur, { begin, keyTimes: kt });
  return `<g transform="translate(${num(x)} ${num(baseY)})">${aRect(-w / 2, -hMin, w, hMin, color, a)}</g>`;
}

function buildFountainFx() {
  const cx = 1041;
  const cy = 606;
  let o = '';
  // 中央/两侧水柱：顶端上下脉动
  o += pulseJet(cx, 542, 9, 12, 24, 3.4, '0s', '#bfeaf3');
  o += pulseJet(cx, 542, 3, 16, 30, 3.4, '0s', '#f0fbfd');
  o += pulseJet(cx - 9, 542, 3, 5, 13, 3.2, '-0.7s', '#a7ddeb');
  o += pulseJet(cx + 9, 542, 3, 5, 13, 3.2, '-1.4s', '#c9eef4');
  // 顶部喷头（约 y=543）向两侧的水柱
  const jetL = ['0 0', '-2 -8', '-8 -12', '-17 -8', '-24 4', '-26 16'];
  const jetR = ['0 0', '2 -8', '8 -12', '17 -8', '24 4', '26 16'];
  const jetC = ['0 0', '0 -12', '0 -17', '1 -9', '2 2', '2 12'];
  for (let i = 0; i < 3; i++) {
    o += arcDrop(cx, 543, jetL, 3.6, neg((i * 1.2) % 3.6), ['#c9eef4', '#a7ddeb', '#e8f8fa'][i], 4, 6);
    o += arcDrop(cx, 543, jetR, 3.6, neg((0.6 + i * 1.2) % 3.6), ['#c9eef4', '#e8f8fa', '#a7ddeb'][i], 4, 6);
  }
  o += arcDrop(cx, 543, jetC, 3.2, neg(0.3), '#e8f8fa', 4, 6);
  o += arcDrop(cx, 543, jetC, 3.2, neg(1.9), '#c9eef4', 4, 6);
  // 上水盘边缘落向下池的水珠
  const fallL = ['0 0', '-2 9', '-5 20', '-8 30'];
  const fallR = ['0 0', '2 9', '5 20', '8 30'];
  for (let i = 0; i < 2; i++) {
    o += arcDrop(cx - 28, 590, fallL, 3.2, neg(0.2 + i * 1.5), ['#c9eef4', '#a7ddeb'][i], 3, 5);
    o += arcDrop(cx + 28, 590, fallR, 3.2, neg(1.0 + i * 1.5), ['#a7ddeb', '#e8f8fa'][i], 3, 5);
  }
  // 池面涟漪
  for (const [rx0, rx1, ry0, ry1, dur, begin] of [[18, 48, 5, 15, 5.8, 0], [12, 36, 4, 11, 5.8, 2.9]]) {
    o += `<ellipse cx="${cx}" cy="${cy + 7}" fill="none" stroke="#c9eef4" stroke-width="2" opacity="0">${anim('rx', [String(rx0), String(num((rx0 + rx1) / 2)), String(rx1)], dur, { begin: neg(begin), keyTimes: [0, 0.45, 1] })}${anim('ry', [String(ry0), String(num((ry0 + ry1) / 2)), String(ry1)], dur, { begin: neg(begin), keyTimes: [0, 0.45, 1] })}${anim('opacity', ['0.7', '0.42', '0'], dur, { begin: neg(begin), keyTimes: [0, 0.45, 1] })}</ellipse>`;
  }
  // 水面上的小水花闪光
  o += sparkle(cx - 30, 540, 2, { dur: 4.4, begin: neg(0.2), color: '#e8f8fa' });
  o += sparkle(cx + 32, 546, 2, { dur: 4.8, begin: neg(2.1), color: '#e8f8fa' });
  o += sparkle(cx + 4, 528, 2, { dur: 5.2, begin: neg(1.3), color: '#c9eef4' });
  return G('id="fx-fountain"', o);
}

/* ------------------------------------------------------------------ *
 *  蝴蝶 / 蜜蜂
 * ------------------------------------------------------------------ */
function butterfly(x, y, o = {}) {
  const {
    path = [[0, 0], [16, -10], [34, -6], [46, 6], [22, 12], [0, 0]],
    dur = 8.4, begin = '0s', wing = '#f7cd5f', wing2 = '#fff4d8', flap = 1.05,
  } = o;
  const vals = path.map(([a, b]) => `${num(a)} ${num(b)}`);
  const kt = path.map((_, i) => num(i / (path.length - 1)));
  const spl = Array(path.length - 2).fill('0.42 0 0.58 1');
  const mv = trans('translate', vals, dur, { begin, keyTimes: kt, calcMode: 'spline', keySplines: spl });
  const fb = neg((x * 0.017 + y * 0.011) % 1);
  const fr = anim('opacity', ['1', '0.25', '1'], flap, { begin: fb });
  const wings = `<g>${fr}${R(-9, -4, 8, 5, wing)}${R(-7, -1, 5, 3, wing2)}${R(2, -4, 8, 5, wing)}${R(3, -1, 5, 3, wing2)}${R(-8, 3, 5, 3, wing)}${R(4, 3, 5, 3, wing)}</g>`;
  const body = R(-1, -3, 3, 7, '#3b2c22') + R(-2, -5, 1, 2, '#3b2c22') + R(2, -5, 1, 2, '#3b2c22') + R(0, -3, 1, 5, '#f2d47c');
  return `<g transform="translate(${num(x)} ${num(y)})"><g>${mv}${wings}${body}</g></g>`;
}

function bee(x, y, o = {}) {
  const {
    path = [[0, 0], [7, -5], [16, -2], [22, -8], [11, 2], [0, 0]],
    dur = 6, begin = '0s',
  } = o;
  const vals = path.map(([a, b]) => `${num(a)} ${num(b)}`);
  const kt = path.map((_, i) => num(i / (path.length - 1)));
  const spl = Array(path.length - 2).fill('0.42 0 0.58 1');
  const mv = trans('translate', vals, dur, { begin, keyTimes: kt, calcMode: 'spline', keySplines: spl });
  const fb = neg((x * 0.03 + y * 0.013) % 0.7);
  const fr = anim('opacity', ['1', '0.18', '1'], 0.7, { begin: fb });
  const wings = `<g>${fr}${R(-4, -5, 4, 3, '#fff7e0', ' opacity="0.85"')}${R(2, -5, 4, 3, '#fff7e0', ' opacity="0.85"')}</g>`;
  const body = R(-3, -2, 6, 4, '#f2c94c') + R(-2, -2, 1, 4, '#3b2c22') + R(0, -2, 1, 4, '#3b2c22') + R(2, -2, 1, 4, '#3b2c22') + R(3, -1, 2, 2, '#3b2c22');
  return `<g transform="translate(${num(x)} ${num(y)})"><g>${mv}${wings}${body}</g></g>`;
}

/* ------------------------------------------------------------------ *
 *  微风：树冠叶簇、花枝、落瓣
 * ------------------------------------------------------------------ */
function leafClump(x, y, o = {}) {
  const {
    colors = ['#93c970', '#7fbd5e', '#a5d67a'], dur = 5.2, begin = '0s', dir = 1, scale = 1,
  } = o;
  const s = scale;
  const leaves = [
    R(-7 * s, -9 * s, 6 * s, 3 * s, colors[0]),
    R(-1 * s, -14 * s, 7 * s, 4 * s, colors[1]),
    R(4 * s, -8 * s, 6 * s, 3 * s, colors[2]),
    R(-3 * s, -5 * s, 5 * s, 2 * s, colors[0]),
    R(-4 * s, -12 * s, 3 * s, 2 * s, colors[2]),
    R(1 * s, -10 * s, 2 * s, 2 * s, '#c4e59a'),
  ].join('');
  const d = dir > 0 ? 1 : -1;
  const sw = trans(
    'rotate',
    [`${-4.5 * d}`, `${5 * d}`, `${-2 * d}`, `${4.5 * d}`, `${-4.5 * d}`],
    dur,
    { begin, keyTimes: [0, 0.25, 0.5, 0.75, 1], calcMode: 'spline', keySplines: SPL4 },
  );
  return `<g transform="translate(${num(x)} ${num(y)})"><g>${sw}${leaves}</g></g>`;
}

function petalFall(x, y, o = {}) {
  const {
    dx = 12, dy = 26, dur = 8, begin = '0s', color = '#f7c8c0', color2 = '#f39aa6',
  } = o;
  const body = R(-2, -1, 4, 2, color) + R(-1, -2, 2, 4, color2) + R(-1, -1, 1, 1, '#fff1d6');
  const mv = trans(
    'translate',
    ['0 0', `${num(dx * 0.3)} ${num(dy * 0.38)}`, `${num(dx * 0.62)} ${num(dy * 0.72)}`, `${num(dx)} ${num(dy)}`],
    dur,
    { begin, keyTimes: [0, 0.33, 0.66, 1], calcMode: 'spline', keySplines: SPL3 },
  );
  const fade = anim('opacity', ['0', '0.95', '0.85', '0'], dur, { begin, keyTimes: [0, 0.12, 0.78, 1] });
  return `<g transform="translate(${num(x)} ${num(y)})"><g>${mv}${fade}${body}</g></g>`;
}

function flowerSway(x, y, color = '#f7cd5f', o = {}) {
  const { dur = 4.6, begin = '0s' } = o;
  const body = R(-1, -7, 2, 7, '#5f9a4b') + R(-3, -10, 3, 3, color) + R(1, -11, 3, 3, color) + R(-1, -12, 2, 2, '#ffe27a') + R(2, -8, 2, 2, color) + R(-3, -7, 2, 2, '#6aa550');
  const sw = trans('rotate', ['-6', '5', '-3', '6', '-6'], dur, { begin, keyTimes: [0, 0.25, 0.5, 0.75, 1], calcMode: 'spline', keySplines: SPL4 });
  return `<g transform="translate(${num(x)} ${num(y)})"><g>${sw}${body}</g></g>`;
}

/* ------------------------------------------------------------------ *
 *  第一层：town-fx.svg（白天/夜晚都显示）
 * ------------------------------------------------------------------ */
function buildDayLayer() {
  // ---- 炊烟 / 蒸汽 ----
  const smoke = G(
    'id="fx-smoke"',
    smokeSet(452, 82, { dx: 18, rise: 60, dur: 8.4, phase: 0, size: 10, colors: ['#eef1ec', '#d3dad4'] }),
    smokeSet(690, 92, { dx: 22, rise: 62, dur: 8.8, phase: 1.3, size: 10, colors: ['#eef1ec', '#d3dad4'] }),
    smokeSet(219, 684 + CAFE_DY, { dx: -12, rise: 50, dur: 7.6, phase: 0.5, size: 9, colors: ['#f1f3ee', '#dde2dc'] }),
    smokeSet(1469, 158, { dx: 18, rise: 52, dur: 7.0, phase: 0.4, size: 8.5, colors: ['#eef2ef', '#d6ddda'] }),
    smokeSet(1408, 686, { dx: -26, rise: 46, dur: 7.4, phase: 0.9, size: 8.5, colors: ['#eef2ef', '#d6ddda'] }),
    smokeSet(358, 785 + CAFE_DY, { dx: 3, rise: 20, dur: 5.4, phase: 0.3, puffs: 2, size: 4.6, colors: ['#f6f5ee', '#e5e8e0'], opacity: 0.8 }),
    smokeSet(421, 785 + CAFE_DY, { dx: -3, rise: 20, dur: 5.6, phase: 1.4, puffs: 2, size: 4.6, colors: ['#f6f5ee', '#e5e8e0'], opacity: 0.8 }),
  );

  // ---- 屋顶 / 檐口 / 摊位小旗 + 彩旗 ----
  const flags = G(
    'id="fx-flags"',
    // 五栋建筑 + 集市摊位 + 咖啡后院的旗
    poleFlag(222, 112, { poleH: 30, dir: 1, colors: ['#c94f43', '#f7ead0', '#c94f43'], dur: 4.4, begin: '0s', w: 22 }),
    poleFlag(842, 128, { poleH: 34, dir: 1, colors: ['#4f7f5f', '#f7ead0', '#3d6a4e'], dur: 4.9, begin: '-1.5s', w: 22 }),
    poleFlag(132, 510 + CAFE_DY, { poleH: 24, dir: 1, colors: ['#c94f43', '#f7ead0', '#c94f43'], dur: 4.2, begin: '-0.6s', w: 18 }),
    poleFlag(492, 510 + CAFE_DY, { poleH: 24, dir: -1, colors: ['#c94f43', '#f7ead0', '#c94f43'], dur: 4.4, begin: '-2.2s', w: 18 }),
    poleFlag(1316, 510, { poleH: 24, dir: 1, colors: ['#4f9c6e', '#f7ead0', '#4f9c6e'], dur: 4.6, begin: '-0.9s', w: 18 }),
    poleFlag(1643, 510, { poleH: 24, dir: -1, colors: ['#4f9c6e', '#f7ead0', '#4f9c6e'], dur: 4.8, begin: '-2.6s', w: 18 }),
    poleFlag(631, 700, { poleH: 16, dir: 1, colors: ['#d98a3f', '#f7ead0', '#d98a3f'], dur: 3.9, begin: '-0.4s', w: 15 }),
    poleFlag(703, 700, { poleH: 16, dir: 1, colors: ['#e06a7a', '#f7ead0', '#e06a7a'], dur: 4.1, begin: '-1.8s', w: 15 }),
    // 健身房招牌上方的彩旗、便利店雨棚上方的彩旗、咖啡馆后院木台的彩旗
    bunting(1216, 64, 1454, 64, 12, 11, ['#c25b3f', '#f7ead0', '#e3c07b', '#526b7d', '#4e8060'], { dur: 4.6, fw: 9, phase: 0.2 }),
    bunting(1320, 504, 1640, 504, 10, 13, ['#4f9c6e', '#f7ead0', '#f7cd5f', '#e06a7a'], { dur: 4.9, fw: 9, phase: 1.1 }),
    bunting(330, 760 + CAFE_DY, 456, 760 + CAFE_DY, 8, 9, ['#e06a7a', '#f7ead0', '#3f8a8a', '#f7cd5f'], { dur: 4.4, fw: 8, phase: 0.6 }),
  );

  // ---- 河面 / 码头：动态小船、原船涟漪、鱼漂、水波、闪光 ----
  const waterParts = [];
  waterParts.push(rowboatFx(1136, 1178));
  waterParts.push(sailboatFx(1222, 1180));
  // 新船自己的涟漪
  waterParts.push(aEllipse(1136, 1191, 26, 3, 42, 7, '#c6edf4', 2, '0s', 5.6));
  waterParts.push(aEllipse(1136, 1192, 34, 4, 50, 8, '#9fd9e5', 2, '-2.6s', 6.4));
  waterParts.push(aEllipse(1222, 1193, 22, 3, 38, 6, '#c6edf4', 2, '-1.2s', 5.8));
  // 地图原有两条船的涟漪（在船体下方，不遮船）
  waterParts.push(boatRipple(708, 1137, 6.4, 0));
  waterParts.push(boatRipple(1401, 1129, 6.8, 2.2));
  waterParts.push(bobber(1470, 1146));
  // 波光
  const waves = [
    [250, 1160, 16, 6.2, 0.0], [330, 1140, 12, 5.6, 1.2], [420, 1188, 18, 6.8, 2.4], [520, 1104, 14, 6.0, 0.7],
    [600, 1128, 12, 5.4, 1.8], [650, 1188, 16, 6.6, 0.4], [700, 1162, 14, 6.2, 2.9], [795, 1090, 12, 5.8, 1.5],
    [870, 1148, 14, 6.4, 0.2], [1005, 1110, 12, 5.6, 2.1], [1018, 1160, 16, 6.8, 0.9], [1060, 1098, 12, 5.9, 1.6],
    [1262, 1172, 14, 6.3, 0.5], [1305, 1188, 16, 6.6, 2.6], [1368, 1172, 14, 6.0, 1.2], [1438, 1170, 12, 5.7, 2.8],
    [1520, 1100, 14, 6.2, 0.6], [1602, 1130, 16, 6.7, 1.9], [1660, 1178, 14, 6.1, 0.3], [1722, 1102, 12, 5.5, 2.3],
    [1780, 1140, 14, 6.5, 1.0], [180, 1090, 12, 5.6, 0.8], [430, 1092, 12, 5.8, 2.0], [640, 1090, 14, 6.2, 1.3],
    [1080, 1090, 12, 5.7, 0.1],
  ];
  for (const [x, y, w, dur, ph] of waves) waterParts.push(waveDash(x, y, w, { dur, begin: neg(ph) }));
  // 水面十字闪光
  const waterSparks = [[280, 1172, 2.4, 4.2, 0.2], [520, 1176, 2.2, 5.0, 2.0], [700, 1098, 2.4, 4.6, 1.1], [880, 1180, 2.2, 5.4, 0.6], [1000, 1148, 2.4, 4.4, 2.5], [1300, 1172, 2.2, 5.2, 1.4], [1620, 1104, 2.2, 4.8, 0.8], [1740, 1136, 2.4, 5.6, 2.9]];
  for (const [x, y, s, d, b] of waterSparks) waterParts.push(sparkle(x, y, s, { dur: d, begin: neg(b), color: '#e8fafc' }));
  // 码头灯、桥灯旁的小星芒
  waterParts.push(sparkle(1354, 1082, 2.2, { dur: 4.6, begin: neg(0.7), color: '#fff2c0' }));
  waterParts.push(sparkle(880, 988, 2.2, { dur: 4.9, begin: neg(1.9), color: '#fff2c0' }));
  waterParts.push(sparkle(998, 986, 2.0, { dur: 5.2, begin: neg(0.4), color: '#fff2c0' }));
  const water = G('id="fx-water"', waterParts);

  // ---- 喷泉 ----
  const fountain = buildFountainFx();

  // ---- 蝴蝶 / 蜜蜂 ----
  const insects = G(
    'id="fx-insects"',
    // 果园
    butterfly(1542, 202, { path: [[0, 0], [14, -10], [32, -12], [48, -2], [36, 8], [16, 8], [0, 0]], dur: 8.6, begin: '0s', wing: '#f7cd5f', wing2: '#fff4d8' }),
    butterfly(1702, 228, { path: [[0, 0], [-14, -12], [-32, -8], [-44, 4], [-24, 12], [0, 0]], dur: 9.4, begin: '-3.2s', wing: '#f39aa6', wing2: '#fff4d8' }),
    // 花田
    butterfly(1648, 660, { path: [[0, 0], [16, -8], [38, -10], [56, -2], [32, 8], [0, 0]], dur: 8.8, begin: '-1.4s', wing: '#f7cd5f', wing2: '#fff4d8' }),
    // 社区菜园
    butterfly(588, 596, { path: [[0, 0], [18, -8], [34, -6], [44, 4], [22, 10], [0, 0]], dur: 8.2, begin: '-0.8s', wing: '#fff4d8', wing2: '#f7cd5f' }),
    butterfly(644, 620, { path: [[0, 0], [-14, -8], [-28, -4], [-34, 6], [-16, 10], [0, 0]], dur: 9.0, begin: '-2.4s', wing: '#bfe0e8', wing2: '#fff4d8' }),
    // 公园花圃 / 公寓门前花坛
    butterfly(252, 978, { path: [[0, 0], [16, -10], [34, -8], [46, 2], [24, 10], [0, 0]], dur: 8.8, begin: '-1.6s', wing: '#f39aa6', wing2: '#fff4d8' }),
    butterfly(196, 380, { path: [[0, 0], [14, -8], [30, -6], [38, 2], [20, 8], [0, 0]], dur: 8.6, begin: '-2.8s', wing: '#f2a25c', wing2: '#fff4d8' }),
    // 蜜蜂
    bee(1580, 226, { path: [[0, 0], [6, -5], [15, -3], [22, -8], [12, 2], [0, 0]], dur: 5.8, begin: '-0.4s' }),
    bee(1710, 212, { path: [[0, 0], [-6, -4], [-14, -2], [-20, -7], [-10, 2], [0, 0]], dur: 6.2, begin: '-2.1s' }),
    bee(1678, 680, { path: [[0, 0], [7, -4], [16, -3], [22, -7], [11, 2], [0, 0]], dur: 6.0, begin: '-1.0s' }),
    bee(1742, 696, { path: [[0, 0], [-7, -5], [-16, -2], [-22, -6], [-11, 2], [0, 0]], dur: 6.4, begin: '-3.0s' }),
    bee(622, 616, { path: [[0, 0], [6, -4], [14, -2], [20, -6], [10, 2], [0, 0]], dur: 5.6, begin: '-1.7s' }),
    bee(322, 972, { path: [[0, 0], [7, -4], [16, -3], [22, -7], [11, 2], [0, 0]], dur: 6.6, begin: '-2.5s' }),
  );

  // ---- 微风：树冠叶簇、花枝、落瓣 ----
  const breezeParts = [];
  const green = ['#93c970', '#7fbd5e', '#a5d67a'];
  const appleGreen = ['#9ad074', '#78b658', '#b9e08f'];
  // 公寓/书店之间的树
  breezeParts.push(leafClump(560, 176, { colors: green, dur: 5.0, begin: '0s' }));
  breezeParts.push(leafClump(578, 167, { colors: green, dur: 5.6, begin: '-1.7s', dir: -1 }));
  breezeParts.push(leafClump(596, 177, { colors: green, dur: 5.2, begin: '-2.9s' }));
  // 草地大树（桥西）
  breezeParts.push(leafClump(834, 934, { colors: green, dur: 5.4, begin: '-0.4s' }));
  breezeParts.push(leafClump(852, 927, { colors: green, dur: 6.0, begin: '-2.0s', dir: -1 }));
  breezeParts.push(leafClump(872, 936, { colors: green, dur: 5.6, begin: '-3.1s' }));
  // 苹果园
  breezeParts.push(leafClump(1544, 197, { colors: appleGreen, dur: 5.2, begin: '-0.8s' }));
  breezeParts.push(leafClump(1560, 190, { colors: appleGreen, dur: 5.8, begin: '-2.4s', dir: -1 }));
  breezeParts.push(leafClump(1604, 218, { colors: appleGreen, dur: 5.4, begin: '-1.5s' }));
  breezeParts.push(leafClump(1620, 210, { colors: appleGreen, dur: 6.0, begin: '-3.0s', dir: -1 }));
  breezeParts.push(leafClump(1667, 186, { colors: appleGreen, dur: 5.0, begin: '-0.3s' }));
  breezeParts.push(leafClump(1682, 179, { colors: appleGreen, dur: 5.6, begin: '-2.1s', dir: -1 }));
  breezeParts.push(leafClump(1724, 216, { colors: appleGreen, dur: 5.4, begin: '-1.2s' }));
  breezeParts.push(leafClump(1742, 208, { colors: appleGreen, dur: 6.2, begin: '-2.8s', dir: -1 }));
  breezeParts.push(leafClump(1770, 193, { colors: appleGreen, dur: 5.0, begin: '-1.8s' }));
  // 公园的树
  breezeParts.push(leafClump(460, 950, { colors: green, dur: 5.4, begin: '-0.6s' }));
  breezeParts.push(leafClump(476, 942, { colors: green, dur: 6.0, begin: '-2.2s', dir: -1 }));
  breezeParts.push(leafClump(494, 952, { colors: green, dur: 5.2, begin: '-3.3s' }));
  breezeParts.push(leafClump(140, 951, { colors: green, dur: 5.6, begin: '-1.1s' }));
  breezeParts.push(leafClump(158, 943, { colors: green, dur: 6.2, begin: '-2.7s', dir: -1 }));
  breezeParts.push(leafClump(176, 952, { colors: green, dur: 5.0, begin: '-0.2s' }));
  breezeParts.push(leafClump(64, 930, { colors: green, dur: 5.8, begin: '-1.9s' }));
  breezeParts.push(leafClump(82, 921, { colors: green, dur: 6.4, begin: '-3.4s', dir: -1 }));
  breezeParts.push(leafClump(100, 932, { colors: green, dur: 5.2, begin: '-0.9s' }));
  // 花枝轻摆（只占几像素，不盖路与字）
  breezeParts.push(flowerSway(314, 980, '#f7cd5f', { dur: 4.6, begin: '-0.2s' }));
  breezeParts.push(flowerSway(332, 977, '#f39aa6', { dur: 5.0, begin: '-1.4s' }));
  breezeParts.push(flowerSway(350, 981, '#fbf3dd', { dur: 4.8, begin: '-2.6s' }));
  breezeParts.push(flowerSway(786, 492, '#f7cd5f', { dur: 4.6, begin: '-0.7s' }));
  breezeParts.push(flowerSway(812, 489, '#f39aa6', { dur: 5.2, begin: '-1.9s' }));
  breezeParts.push(flowerSway(1086, 488, '#f39aa6', { dur: 4.8, begin: '-1.1s' }));
  breezeParts.push(flowerSway(1108, 485, '#f7cd5f', { dur: 5.0, begin: '-2.3s' }));
  breezeParts.push(flowerSway(664, 646, '#f7cd5f', { dur: 4.7, begin: '-0.5s' }));
  breezeParts.push(flowerSway(684, 640, '#f39aa6', { dur: 5.1, begin: '-1.8s' }));
  // 飘落花瓣 / 叶片
  breezeParts.push(petalFall(1560, 232, { dx: 12, dy: 26, dur: 8.6, begin: '-0.2s', color: '#fbf3dd', color2: '#f39aa6' }));
  breezeParts.push(petalFall(1680, 226, { dx: -6, dy: 24, dur: 9.2, begin: '-3.1s', color: '#f7c8c0', color2: '#e6665d' }));
  breezeParts.push(petalFall(1728, 252, { dx: 10, dy: 22, dur: 8.2, begin: '-5.0s', color: '#e6d8b8', color2: '#c9b48d' }));
  breezeParts.push(petalFall(1672, 700, { dx: 8, dy: 20, dur: 8.8, begin: '-1.4s', color: '#fbf3dd', color2: '#f7cd5f' }));
  breezeParts.push(petalFall(1738, 712, { dx: -5, dy: 20, dur: 9.4, begin: '-4.2s', color: '#f7c8c0', color2: '#f39aa6' }));
  breezeParts.push(petalFall(330, 992, { dx: 8, dy: 18, dur: 8.4, begin: '-2.2s', color: '#fbf3dd', color2: '#f39aa6' }));
  breezeParts.push(petalFall(164, 994, { dx: -5, dy: 20, dur: 9.0, begin: '-5.4s', color: '#f7c8c0', color2: '#e6665d' }));
  breezeParts.push(petalFall(230, 390, { dx: 6, dy: 16, dur: 8.0, begin: '-1.0s', color: '#fbf3dd', color2: '#f7cd5f' }));
  const breeze = G('id="fx-breeze"', breezeParts);

  return [smoke, flags, water, fountain, insects, breeze].join('\n');
}

/* ------------------------------------------------------------------ *
 *  第二层：town-night-fx.svg（仅夜晚）—— 窗灯、路灯、水面倒影
 * ------------------------------------------------------------------ */
/** 常亮窗：整块玻璃加一层低透明暖光（保留窗棂），可选若干"窗内亮点"闪烁。 */
function steadyWin(x, y, w, h, o = {}) {
  const { dur = 6.4, begin = '0s', hi = 0.32, lo = 0.13, panes = [] } = o;
  const kt = [0, 0.22, 0.48, 0.74, 1];
  let out = aRect(x, y, w, h, '#ffd27a', anim('opacity', [String(lo), String(hi), String(num(lo + (hi - lo) * 0.4)), String(num(hi * 0.9)), String(lo)], dur, { begin, keyTimes: kt }));
  for (const [px, py, pw, ph, pb] of panes) {
    out += aRect(px, py, pw, ph, '#fff1b8', anim('opacity', ['0.22', '0.68', '0.32', '0.58', '0.22'], 4.2, { begin: pb || begin, keyTimes: [0, 0.2, 0.45, 0.7, 1] }));
  }
  return out;
}

/** 会偶发熄灭/点亮的窗：低频率错峰，用深色块把整格玻璃暂时压暗（不碰窗框/招牌）。 */
function toggleWin(x, y, w, h, o = {}) {
  const { dur = 9.2, begin = '0s', on = 0.32, off = 0.04, dark = 0.62, t1 = 0.58, t2 = 0.82 } = o;
  const kt = [0, t1, t1 + 0.045, t2 - 0.045, t2, 1];
  const warm = [on, on, off, off, on, on].map(String);
  const darkV = ['0', '0', String(dark), String(dark), '0', '0'];
  let out = aRect(x, y, w, h, '#ffd27a', anim('opacity', warm, dur, { begin, keyTimes: kt }));
  out += aRect(x + 1, y + 1, w - 2, h - 2, '#131b29', anim('opacity', darkV, dur, { begin, keyTimes: kt }));
  return out;
}

/** 阁楼圆窗的暖光。 */
function roundWin(cx, cy, r, o = {}) {
  const { dur = 7.2, begin = '0s' } = o;
  return (
    `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r)}" fill="#ffd27a" opacity="0.2">${anim('opacity', ['0.12', '0.38', '0.2', '0.32', '0.12'], dur, { begin, keyTimes: [0, 0.25, 0.5, 0.75, 1] })}</circle>` +
    `<circle cx="${num(cx - r * 0.3)}" cy="${num(cy - r * 0.3)}" r="${num(r * 0.38)}" fill="#fff1b8" opacity="0.3">${anim('opacity', ['0.2', '0.65', '0.3', '0.55', '0.2'], 4.4, { begin: '-1.4s', keyTimes: [0, 0.25, 0.5, 0.75, 1] })}</circle>`
  );
}

/** 路灯/壁灯的暖光晕 + 灯芯微闪。r 为最大光晕半径（成品像素）。 */
function lampGlow(x, y, r, o = {}) {
  const { dur = 4.6, begin = '0s', color = '#ffdd8a', core = true, lo = 0.72, hi = 1 } = o;
  const halo = [
    `<circle cx="0" cy="0" r="${num(r)}" fill="${color}" fill-opacity="0.10"/>`,
    `<circle cx="0" cy="0" r="${num(r * 0.62)}" fill="#ffe199" fill-opacity="0.15"/>`,
    `<circle cx="0" cy="0" r="${num(r * 0.32)}" fill="#fff0b4" fill-opacity="0.34"/>`,
  ].join('');
  const pulse = anim('opacity', [String(lo), String(hi), String(num(lo + 0.1)), String(num(hi * 0.94)), String(lo)], dur, { begin, keyTimes: [0, 0.25, 0.5, 0.75, 1] });
  const coreRect = core
    ? aRect(-5, -6, 10, 12, '#fff3c0', anim('opacity', ['0.25', '0.7', '0.35', '0.6', '0.25'], 3.6, { begin: neg((x * 0.013 + y * 0.017) % 3.6), keyTimes: [0, 0.25, 0.5, 0.75, 1] }))
    : '';
  return `<g transform="translate(${num(x)} ${num(y)})"><g>${pulse}${halo}</g>${coreRect}</g>`;
}

/** 夜晚水面上的暖色倒影（码头灯 / 桥灯的细碎光斑）。 */
function glint(x, y, w, dur, begin, color = '#ffd98a') {
  const body = R(0, 0, w, 2, color) + R(Math.round(w * 0.28), -3, Math.max(4, Math.round(w * 0.4)), 2, color) + R(Math.round(w * 0.1), 3, Math.max(3, Math.round(w * 0.3)), 1, '#ffe9b0');
  const fade = anim('opacity', ['0', '0.85', '0.25', '0.7', '0'], dur, { begin, keyTimes: [0, 0.18, 0.45, 0.7, 1] });
  const mv = trans('translate', ['0 0', '2 -1', '0 0', '-1 1', '0 0'], dur, { begin, keyTimes: [0, 0.25, 0.5, 0.75, 1], calcMode: 'spline', keySplines: SPL4 });
  return `<g transform="translate(${num(x)} ${num(y)})"><g>${mv}${fade}${body}</g></g>`;
}

function buildNightLayer() {
  // ---------- 窗灯（玻璃范围严格对齐 map.svg；不覆盖招牌/窗框） ----------
  // 纯纯公寓：上排 4 + 下排 4 + 一层大窗 2 + 老虎窗 + 门楣亮子
  const homeParts = [];
  const homeRow1 = [183, 249, 375, 441];
  homeRow1.forEach((x, i) => {
    homeParts.push(steadyWin(x, 210, 36, 24, {
      dur: 6.2 + i * 0.35, begin: neg(i * 0.9), hi: 0.3, lo: 0.13,
      panes: i === 0 ? [[x + 4, 213, 9, 6, '-0.7s']] : i === 2 ? [[x + 23, 225, 9, 6, '-1.6s']] : [],
    }));
  });
  homeParts.push(steadyWin(183, 252, 36, 24, { dur: 6.8, begin: '-0.4s', panes: [[206, 267, 9, 6, '-1.3s']] }));
  homeParts.push(toggleWin(249, 252, 36, 24, { dur: 9.2, begin: '-1.6s', on: 0.3, t1: 0.55, t2: 0.8 }));
  homeParts.push(steadyWin(375, 252, 36, 24, { dur: 6.6, begin: '-2.2s', hi: 0.28, lo: 0.12 }));
  homeParts.push(steadyWin(441, 252, 36, 24, { dur: 7.0, begin: '-3.0s', panes: [[445, 255, 9, 6, '-2.0s']] }));
  homeParts.push(steadyWin(184.5, 307.5, 42, 25.5, { dur: 7.4, begin: '-0.8s', panes: [[189.5, 310.5, 11, 6, '-1.0s']] }));
  homeParts.push(toggleWin(433.5, 307.5, 42, 25.5, { dur: 10.2, begin: '-3.2s', on: 0.34, t1: 0.62, t2: 0.84 }));
  homeParts.push(steadyWin(310.5, 157.5, 24, 18, { dur: 5.8, begin: '-1.5s', hi: 0.26, lo: 0.1, panes: [[313.5, 160.5, 6, 5, '-0.6s'], [325.5, 168.5, 5, 4, '-1.8s']] }));
  homeParts.push(steadyWin(312, 321, 36, 7.5, { dur: 5.2, begin: '-1.1s', hi: 0.26, lo: 0.12 }));

  // 纸页书店：三层窗 3 + 二层圆窗 + 一层橱窗 2 + 门楣亮子
  const bookParts = [];
  bookParts.push(steadyWin(676.5, 253.5, 36, 22.5, { dur: 6.6, begin: '0s', panes: [[680.5, 256.5, 9, 5, '-0.8s']] }));
  bookParts.push(steadyWin(754.5, 253.5, 36, 22.5, { dur: 7.0, begin: '-1.9s', panes: [[776.5, 266.5, 9, 5, '-1.4s']] }));
  bookParts.push(toggleWin(832.5, 253.5, 36, 22.5, { dur: 9.6, begin: '-2.4s', on: 0.28, t1: 0.6, t2: 0.83 }));
  bookParts.push(steadyWin(663, 297, 66, 30, { dur: 7.2, begin: '-0.5s', hi: 0.32, panes: [[669, 301, 16, 7, '-1.1s'], [703, 316, 16, 7, '-2.3s']] }));
  bookParts.push(steadyWin(816, 297, 66, 30, { dur: 6.8, begin: '-2.1s', panes: [[856, 301, 16, 7, '-0.9s']] }));
  bookParts.push(roundWin(772.5, 174, 12.5, { dur: 7.4, begin: '-1.2s' }));
  bookParts.push(steadyWin(756, 304.5, 33, 7.5, { dur: 5.8, begin: '-2.0s', hi: 0.26, lo: 0.12 }));

  // 铁树健身房：两扇大窗 + 玻璃门
  const gymParts = [];
  gymParts.push(steadyWin(1206, 243, 84, 48, { dur: 6.4, begin: '0s', hi: 0.3, panes: [[1212, 248, 16, 11, '-0.9s'], [1268, 272, 15, 11, '-1.9s']] }));
  gymParts.push(toggleWin(1380, 243, 84, 48, { dur: 10.0, begin: '-3.0s', on: 0.28, t1: 0.58, t2: 0.83, dark: 0.56 }));
  gymParts.push(steadyWin(1312.5, 298.5, 19.5, 31.5, { dur: 6.0, begin: '-1.2s', hi: 0.26, lo: 0.12 }));
  gymParts.push(steadyWin(1338, 298.5, 19.5, 31.5, { dur: 6.6, begin: '-2.2s', hi: 0.26, lo: 0.12 }));

  // 街角咖啡：两扇大窗 + 玻璃门
  const cafeParts = [];
  cafeParts.push(steadyWin(168, 537 + CAFE_DY, 93, 40.5, { dur: 6.8, begin: '-0.6s', hi: 0.3, panes: [[174, 542 + CAFE_DY, 18, 9, '-1.0s'], [236, 562 + CAFE_DY, 18, 10, '-2.2s']] }));
  cafeParts.push(toggleWin(369, 537 + CAFE_DY, 93, 40.5, { dur: 9.8, begin: '-2.8s', on: 0.3, t1: 0.57, t2: 0.82 }));
  cafeParts.push(steadyWin(303, 534 + CAFE_DY, 24, 15, { dur: 5.6, begin: '-1.8s', hi: 0.26, lo: 0.12 }));

  // 叮当便利店：两扇橱窗 + 玻璃门
  const storeParts = [];
  storeParts.push(toggleWin(1341, 537, 96, 40.5, { dur: 9.4, begin: '-1.2s', on: 0.3, t1: 0.6, t2: 0.83 }));
  storeParts.push(steadyWin(1518, 537, 96, 40.5, { dur: 6.6, begin: '-2.0s', hi: 0.3, panes: [[1524, 542, 20, 10, '-0.8s'], [1586, 542, 20, 10, '-1.9s']] }));
  storeParts.push(steadyWin(1461, 531, 15, 30, { dur: 5.8, begin: '-0.8s', hi: 0.26, lo: 0.12 }));
  storeParts.push(steadyWin(1482, 531, 15, 30, { dur: 6.2, begin: '-2.4s', hi: 0.26, lo: 0.12 }));

  const windows = G(
    'id="night-windows"',
    G('id="night-windows-home"', homeParts),
    G('id="night-windows-bookstore"', bookParts),
    G('id="night-windows-gym"', gymParts),
    G('id="night-windows-cafe"', cafeParts),
    G('id="night-windows-store"', storeParts),
  );

  // ---------- 路灯 / 码头灯 / 喷泉边灯 / 壁灯 / 招牌小灯 ----------
  const lamps = [
    // 广场（喷泉边）四盏
    [745.5, 490.5, 34, 4.4, 0.2], [1129.5, 490.5, 34, 4.8, 1.6],
    [745.5, 715.5, 34, 5.2, 2.7], [1129.5, 715.5, 34, 4.6, 0.9],
    // 桥头两盏
    [892.5, 1005, 32, 5.0, 1.2], [982.5, 1005, 32, 4.4, 2.4],
    // 码头灯
    [1339.5, 1096.5, 36, 4.8, 0.5],
    // 公园灯
    [282, 916.5, 32, 5.2, 1.9],
    // 主街 / 草地 / 花田路灯
    [618, 364.5, 30, 4.6, 0.3], [240, 439.5, 30, 5.0, 1.4], [606, 421.5, 30, 4.8, 2.6],
    [972, 364.5, 30, 5.2, 0.8], [1185, 421.5, 30, 4.4, 1.7], [1512, 364.5, 30, 4.9, 2.9],
    [813, 997.5, 30, 4.7, 0.6], [1143, 997.5, 30, 5.1, 1.5], [1575, 1000.5, 30, 4.5, 2.2],
    [1791, 754.5, 28, 4.8, 0.4],
    // 咖啡馆壁灯、健身房壁灯、公寓门牌小灯
    [351, 551.25 + CAFE_DY, 20, 4.2, 0.8, 0.62], [1300.5, 267.75, 18, 4.6, 1.8], [1369.5, 267.75, 18, 4.9, 0.3],
    [267, 298.5, 11, 4.2, 1.1], [393, 298.5, 11, 4.6, 2.5],
  ];
  const lampParts = [];
  for (const [x, y, r, dur, ph, lo] of lamps) {
    lampParts.push(lampGlow(x, y, r, { dur, begin: neg(ph), lo: lo ?? 0.72 }));
  }
  // 便利店 24H 霓虹的红色微光
  lampParts.push(lampGlow(1615.5, 672, 22, { dur: 5.0, begin: '-1.0s', color: '#ff9a7a', core: false, lo: 0.5, hi: 0.92 }));
  const lampGroup = G('id="night-lamps"', lampParts);

  // ---------- 夜晚水面倒影（码头灯 / 桥灯） ----------
  const waterParts = [];
  const glints = [
    [1280, 1164, 14, 5.2, 0.4], [1300, 1176, 18, 6.0, 2.2], [1320, 1166, 12, 5.6, 3.4], [1290, 1188, 10, 6.4, 1.5],
    [872, 1140, 12, 5.4, 0.5], [862, 1166, 14, 6.2, 2.0], [1004, 1146, 12, 5.8, 1.4], [1014, 1172, 14, 6.6, 3.1],
  ];
  for (const [x, y, w, dur, ph] of glints) waterParts.push(glint(x, y, w, dur, neg(ph)));
  // 水面夜间闪光
  for (const [x, y, s, dur, ph] of [[1470, 1146, 2.2, 4.2, 0.6], [708, 1137, 2.0, 4.8, 1.8], [1401, 1129, 2.0, 5.0, 3.0], [520, 1176, 2.0, 4.6, 2.2]]) {
    waterParts.push(sparkle(x, y, s, { dur, begin: neg(ph), color: '#fff3c0' }));
  }
  const nightWater = G('id="night-water"', waterParts);

  return [windows, lampGroup, nightWater].join('\n');
}

/* ------------------------------------------------------------------ *
 *  组装 SVG + 自检
 * ------------------------------------------------------------------ */
function wrapSvg(kind, body) {
  const title = kind === 'day' ? '纯纯镇 · 动态小镇特效层' : '纯纯镇 · 夜晚灯光特效层';
  const desc = kind === 'day'
    ? '透明叠加层：炊烟、旗帜、河面小船与涟漪、喷泉、蝴蝶蜜蜂、树冠微风，全部使用 SMIL 动画。'
    : '透明叠加层：建筑窗灯与偶发熄灭、路灯/码头灯/喷泉灯暖光、夜晚水面倒影，全部使用 SMIL 动画。';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${OUT_W} ${OUT_H}" shape-rendering="crispEdges" preserveAspectRatio="xMidYMid meet" pointer-events="none" role="img" aria-labelledby="fx-title fx-desc">`,
    `<title id="fx-title">${title}</title>`,
    `<desc id="fx-desc">${desc}</desc>`,
    `<g transform="scale(${FX_SCALE})">`,
    body,
    '</g>',
    '</svg>',
    '',
  ].join('\n');
}

function verifyFx(svg, kind, requiredIds) {
  const problems = [];
  const bytes = Buffer.byteLength(svg, 'utf8');
  if (!svg.startsWith('<?xml')) problems.push('缺少 XML 声明');
  for (const needle of [`width="${OUT_W}"`, `height="${OUT_H}"`, `viewBox="0 0 ${OUT_W} ${OUT_H}"`, 'shape-rendering="crispEdges"']) {
    if (!svg.includes(needle)) problems.push('缺少 ' + needle);
  }
  if (bytes > MAX_BYTES) problems.push(`文件超过 500KB：${(bytes / 1024).toFixed(1)} KB`);
  const noNs = svg.replace('http://www.w3.org/2000/svg', '');
  if (/https?:\/\//.test(noNs)) problems.push('发现外链 URL');
  if (/<(script|style|image|foreignObject|iframe|use)\b/.test(svg)) problems.push('发现不允许的元素');
  if (/\b(?:href|src)=["']/.test(svg.replace(/xmlns="[^"]*"/g, ''))) problems.push('发现 href/src');
  if (/font-family|@font-face|<text\b/.test(svg)) problems.push('不应依赖文字/字体');
  if (/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(svg)) problems.push('发现 emoji 字符');
  if (/<animate\b/.test(svg) || /<animateTransform\b/.test(svg)) {
    // ok
  } else problems.push('没有 SMIL 动画');
  for (const id of requiredIds) if (!svg.includes(`id="${id}"`)) problems.push(`缺少分组 ${id}`);
  return { problems, bytes };
}

function stats(svg) {
  return {
    kb: (Buffer.byteLength(svg, 'utf8') / 1024).toFixed(1),
    animate: (svg.match(/<animate\s/g) || []).length,
    transform: (svg.match(/<animateTransform\s/g) || []).length,
    rects: (svg.match(/<rect\b/g) || []).length,
    groups: (svg.match(/<g\b/g) || []).length,
  };
}

function buildDaySvg() {
  return wrapSvg('day', buildDayLayer());
}
function buildNightSvg() {
  return wrapSvg('night', buildNightLayer());
}

function main() {
  mkdirSync(ASSET_DIR, { recursive: true });
  const day = buildDaySvg();
  const night = buildNightSvg();
  const dayCheck = verifyFx(day, 'day', ['fx-smoke', 'fx-flags', 'fx-water', 'fx-fountain', 'fx-insects', 'fx-breeze']);
  const nightCheck = verifyFx(night, 'night', ['night-windows', 'night-lamps', 'night-water']);
  const problems = [...dayCheck.problems, ...nightCheck.problems];
  writeFileSync(path.join(ASSET_DIR, 'town-fx.svg'), day, 'utf8');
  writeFileSync(path.join(ASSET_DIR, 'town-night-fx.svg'), night, 'utf8');
  const d = stats(day);
  const n = stats(night);
  console.log(`✓ public/assets/town-fx.svg        ${d.kb} KB  animate=${d.animate} animateTransform=${d.transform} rects=${d.rects} groups=${d.groups}`);
  console.log(`✓ public/assets/town-night-fx.svg  ${n.kb} KB  animate=${n.animate} animateTransform=${n.transform} rects=${n.rects} groups=${n.groups}`);
  if (problems.length) {
    console.error('✗ 特效层自检失败：');
    for (const p of problems) console.error('  - ' + p);
    process.exitCode = 1;
  }
  // 独立结构自检（不依赖浏览器）
  for (const [name, svg] of [['town-fx', day], ['town-night-fx', night]]) {
    const stack = [];
    const tagRe = /<(\/?)([A-Za-z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
    const body = svg.replace(/<\?xml[^>]*\?>/, '');
    let m;
    while ((m = tagRe.exec(body))) {
      const [, close, tag, , selfClose] = m;
      if (close) {
        const top = stack.pop();
        if (top !== tag) {
          console.error(`✗ ${name} XML 标签不配对：期望 </${top || '?'}>，得到 </${tag}>`);
          process.exitCode = 1;
          break;
        }
      } else if (!selfClose) stack.push(tag);
    }
    if (stack.length) {
      console.error(`✗ ${name} XML 标签未闭合：${stack.join(', ')}`);
      process.exitCode = 1;
    }
  }
}

main();
