// 纯纯镇 · 居民自建建筑的像素画（全部由矩形拼成，无外部资源）。
// 画布固定 160×120；name/style 只影响配色、招牌图案和软装，不改变交互尺寸。
export const KINDS = {
  house: { style: 'house', roof: '#b9543b', roofDark: '#8f3f2c', wall: '#ecd9b2', wallDark: '#cdb78e', accent: '#d9a95a', trim: '#3f2b22' },
  library: { style: 'library', roof: '#7a5438', roofDark: '#5c3f2a', wall: '#eadcc0', wallDark: '#cdbb9c', accent: '#d9b25c', trim: '#3d2a1c' },
  cafe: { style: 'cafe', roof: '#824438', roofDark: '#633229', wall: '#ecd6b2', wallDark: '#cdb58e', accent: '#d9a25c', trim: '#3f2e24' },
  store: { style: 'store', roof: '#2f7379', roofDark: '#24575c', wall: '#eadbc2', wallDark: '#cdbb9f', accent: '#d98e8e', trim: '#244247' },
  workshop: { style: 'workshop', roof: '#6b5b4a', roofDark: '#524438', wall: '#e5d6bc', wallDark: '#c7b598', accent: '#c98a4a', trim: '#332a22' },
  studio: { style: 'studio', roof: '#5d4a7a', roofDark: '#44345c', wall: '#e6dbd6', wallDark: '#c9bcb8', accent: '#a78fc8', trim: '#32263f' },
  garden: { style: 'garden', roof: '#4a7858', roofDark: '#365a42', wall: '#e3ead8', wallDark: '#c3d0bd', accent: '#c88f80', trim: '#304a39' },
  bank: { style: 'bank', roof: '#2f5d62', roofDark: '#24484c', wall: '#ecdfc4', wallDark: '#cfc0a2', accent: '#d9b25c', trim: '#22343a' },
  clinic: { style: 'store', roof: '#7f9aa8', roofDark: '#617986', wall: '#e9e2d0', wallDark: '#cbc3ae', accent: '#c25b48', trim: '#3a454c' },
  school: { style: 'library', roof: '#4e8060', roofDark: '#365c44', wall: '#b4674b', wallDark: '#93503b', accent: '#d9b56f', trim: '#35241c' },
  townhall: { style: 'bank', roof: '#526b7d', roofDark: '#3d5261', wall: '#ead8b4', wallDark: '#cdb78f', accent: '#d9b25c', trim: '#2f3a44' }
};

const STYLES = {
  cute: { roof: '#a85a68', roofDark: '#844250', wall: '#ecd9c0', wallDark: '#d0b99d', accent: '#d9a24f', trim: '#4a2c36' },
  modern: { roof: '#3d5a7a', roofDark: '#2e4560', wall: '#dde1d6', wallDark: '#bfc5b8', accent: '#7fa8c8', trim: '#25364d' },
  wood: { roof: '#7f5636', roofDark: '#613f27', wall: '#ecd9b4', wallDark: '#cdb78e', accent: '#d9a95a', trim: '#3b2a1c' },
  brick: { roof: '#8c4432', roofDark: '#6e3224', wall: '#c08368', wallDark: '#9c654f', accent: '#e0b060', trim: '#3a2018' },
  pastel: { roof: '#6b8f80', roofDark: '#527265', wall: '#e8dcc4', wallDark: '#cbbb9f', accent: '#c88f80', trim: '#33443c' },
  classic: { roof: '#4a6872', roofDark: '#37525a', wall: '#e9dfc8', wallDark: '#cabc9f', accent: '#d9b25c', trim: '#2a3a3f' },
  forest: { roof: '#4a7858', roofDark: '#365a42', wall: '#e7dcc4', wallDark: '#c9bca0', accent: '#c88f80', trim: '#304a39' }
};

const NAME_THEMES = [
  [/咖啡|咖厅|茶|奶茶|饮品|coffee/i, { roof: '#7a4f3a', roofDark: '#5d3a2b', wall: '#ecd9b8', wallDark: '#cdb791', accent: '#d9a25c', trim: '#3f2e24' }],
  [/甜品|蛋糕|糖|烘焙|面包|冰淇淋|布丁|点心/, { roof: '#9c4a52', roofDark: '#7a3740', wall: '#e6c9b5', wallDark: '#c9aa96', accent: '#d98e8e', trim: '#4a2a30' }],
  [/银行|证券|金融|基金|资本/, { roof: '#2f5d62', roofDark: '#24484c', wall: '#eadcc2', wallDark: '#cfc0a2', accent: '#d9b25c', trim: '#22343a' }],
  [/科技|编程|软件|数码|网络|数据|游戏|开发|代码/, { roof: '#3d5a7a', roofDark: '#2e4560', wall: '#dde2d8', wallDark: '#bfc5b8', accent: '#7fa8c8', trim: '#25364d' }],
  [/花|园艺|植物|绿植/, { roof: '#4a7858', roofDark: '#365a42', wall: '#e8dcc4', wallDark: '#c9bca0', accent: '#c88f80', trim: '#304a39' }],
  [/书|文学|阅读|文具|书店/, { roof: '#7a5438', roofDark: '#5c3f2a', wall: '#e8d8b8', wallDark: '#c9b99a', accent: '#d9b25c', trim: '#3d2a1c' }],
  [/摄影|设计|艺术|画|音乐|创作|工作室|画室/, { roof: '#5d4a7a', roofDark: '#44345c', wall: '#e4d8d2', wallDark: '#c5b8b2', accent: '#a78fc8', trim: '#32263f' }],
  [/健身|运动|体育|瑜伽/, { roof: '#b9543b', roofDark: '#8f3f2c', wall: '#e8d4b6', wallDark: '#c9b593', accent: '#d9a95a', trim: '#4a271b' }],
  [/餐|饭|食|面|小吃|料理/, { roof: '#9c5438', roofDark: '#784026', wall: '#ead5b5', wallDark: '#cbb792', accent: '#d98e8e', trim: '#44271a' }]
];
const MOTIFS = [
  [/咖啡|咖厅|茶|奶茶|饮品|coffee/i, 'cup'],
  [/甜品|蛋糕|糖|烘焙|面包|冰淇淋|布丁|点心/, 'cake'],
  [/银行|证券|金融|基金|资本/, 'coin'],
  [/书|文学|阅读|文具|书店/, 'book'],
  [/花|园艺|植物|绿植/, 'flower'],
  [/摄影|设计|艺术|画|音乐|创作|工作室|画室/, 'palette'],
  [/科技|编程|软件|数码|网络|数据|游戏|开发|代码/, 'code'],
  [/健身|运动|体育|瑜伽/, 'dumbbell'],
  [/餐|饭|食|面|小吃|料理/, 'bowl']
];
const DEFAULT_MOTIF = { house: 'home', library: 'book', cafe: 'cup', store: 'bag', workshop: 'wrench', studio: 'palette', garden: 'flower', bank: 'coin' };

function resolvePalette(base, name, style) {
  let p = { ...base };
  const nm = String(name || '');
  for (const [re, theme] of NAME_THEMES) {
    if (re.test(nm)) { p = { ...p, ...theme }; break; }
  }
  if (style && STYLES[style]) p = { ...p, ...STYLES[style] };
  return p;
}
function resolveMotif(k, name) {
  const nm = String(name || '');
  for (const [re, m] of MOTIFS) if (re.test(nm)) return m;
  return DEFAULT_MOTIF[k.style] || 'shop';
}

export function buildingSvg(kind, { name = '', style = '' } = {}) {
  const base = KINDS[kind] || KINDS.house;
  const p = resolvePalette(base, name, style);
  const motifName = resolveMotif(base, name);
  const o = [];
  const outline = '#2d2530';
  const r = (x, y, w, h, fill, extra = '') => o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra}/>`);
  const shadow = (x = 8, y = 113, w = 144) => r(x, y, w, 6, '#00000026');
  const grassPath = (x, w) => { r(x, 114, w, 4, '#c9b58a'); r(x + 6, 115, w - 12, 2, '#e3d2ac'); };

  // ---------- 小部件 ----------
  const windowBox = (x, y, w, h, { frame = outline, glass = '#f2cf83', curtain = null, flower = null, shelf = false } = {}) => {
    r(x - 3, y - 3, w + 6, h + 6, frame);
    r(x, y, w, h, glass);
    r(x, y, w, 3, '#fdeec0');
    r(x, y + Math.floor(h / 2), w, 1, frame);
    r(x + Math.floor(w / 2), y, 1, h, frame);
    r(x + 2, y + 3, 2, Math.max(2, h - 8), '#ffffff88');
    if (curtain) {
      r(x, y, Math.max(3, Math.floor(w / 4)), h, curtain);
      r(x + w - Math.max(3, Math.floor(w / 4)), y, Math.max(3, Math.floor(w / 4)), h, curtain);
    }
    if (shelf) {
      for (let i = 0; i < 4; i++) r(x + 3 + i * Math.max(4, Math.floor((w - 6) / 4)), y + h - 6, 3, 5, ['#f39aa6', '#f7cd5f', '#7cb25a', '#8fd0e8'][i % 4]);
    }
    r(x - 4, y + h + 2, w + 8, 4, '#8a5b36');
    r(x - 4, y + h + 2, w + 8, 1, '#a56d4e');
    if (flower) {
      for (let i = 0; i < Math.max(2, Math.floor(w / 8)); i++) {
        const fx = x - 1 + i * 8;
        r(fx, y + h + 1, 5, 5, flower === 'pink' ? '#f39aa6' : flower === 'yellow' ? '#f7cd5f' : '#f7ead0');
        r(fx + 1, y + h - 1, 3, 3, '#5e9c49');
      }
    }
  };
  const doorBox = (x, y, w, h, { fill = '#6f4631', frame = outline, canopy = null, knob = '#f7cd5f', step = true, glassTop = false } = {}) => {
    r(x - 3, y - 3, w + 6, h + 3, frame);
    r(x, y, w, h, fill);
    for (let i = 1; i < 4; i++) r(x + i * Math.floor(w / 4), y, 1, h, '#00000022');
    if (glassTop) { r(x + 3, y + 3, w - 6, Math.floor(h * 0.34), '#f2cf83'); r(x + 3, y + 3, w - 6, 2, '#fdeec0'); }
    r(x + w - 6, y + Math.floor(h * 0.52), 3, 3, knob);
    if (canopy) { r(x - 5, y - 8, w + 10, 5, canopy); r(x - 5, y - 8, w + 10, 1, outline); }
    if (step) { r(x - 5, y + h, w + 10, 4, '#c9b58a'); r(x - 5, y + h, w + 10, 1, '#e3d2ac'); }
  };
  const awning = (x, y, w, { stripe = p.accent, light = '#f7ead0', h = 13 } = {}) => {
    r(x - 2, y - 2, w + 4, h + 4, outline);
    const n = Math.max(4, Math.round(w / 15));
    const sw = w / n;
    for (let i = 0; i < n; i++) r(x + i * sw, y, sw, h, i % 2 ? light : stripe);
    for (let i = 0; i < n; i++) {
      r(x + i * sw, y + h - 3, sw, 3, i % 2 ? '#e6d8c2' : stripe);
      r(x + i * sw + sw / 2 - 2, y + h, 4, 3, i % 2 ? light : stripe);
    }
    r(x - 2, y, w + 4, 2, '#00000022');
  };
  const pitchedRoof = (yTop, rows, { x0 = 6, x1 = 154 } = {}) => {
    r(x0 - 2, yTop - 2, x1 - x0 + 4, 5, outline);
    for (let i = 0; i < rows; i++) {
      const inset = i * 6;
      r(x0 + inset, yTop + i * 4, x1 - x0 - inset * 2, 5, i % 2 ? p.roofDark : p.roof);
      if (i > 0) {
        for (let x = x0 + inset + 4; x < x1 - inset - 2; x += 12) r(x, yTop + i * 4, 1, 4, '#00000020');
      }
    }
    r(x0 - 2, yTop + rows * 4 - 2, x1 - x0 + 4, 4, p.roofDark);
    r(x0 - 2, yTop + rows * 4 - 2, x1 - x0 + 4, 1, outline);
  };
  const chimney = (x, y, h, col = '#b9824e') => {
    r(x - 2, y, 16, h, outline);
    r(x, y + 2, 12, h - 2, col);
    for (let yy = y + 8; yy < y + h; yy += 8) r(x, yy, 12, 1, '#00000024');
    r(x - 2, y - 3, 16, 5, p.roofDark);
    r(x - 2, y - 3, 16, 1, outline);
    r(x + 3, y - 8, 5, 5, '#ffffff66'); r(x + 6, y - 13, 4, 4, '#ffffff40');
  };
  const plant = (x, y, size = 1) => {
    const s = size;
    r(x - 5 * s, y, 10 * s, 8 * s, '#b9824e');
    r(x - 5 * s, y, 10 * s, 2 * s, '#8a5b36');
    r(x - 7 * s, y - 9 * s, 14 * s, 10 * s, '#4f9455');
    r(x - 4 * s, y - 12 * s, 8 * s, 5 * s, '#67b066');
    r(x - 10 * s, y - 6 * s, 6 * s, 6 * s, '#3f7d4c');
    r(x + 4 * s, y - 6 * s, 6 * s, 6 * s, '#3f7d4c');
  };
  const lamp = (x, y) => {
    r(x - 2, y, 4, 16, '#3a3340'); r(x - 5, y - 8, 10, 9, '#34465f'); r(x - 3, y - 6, 6, 6, '#ffe08a'); r(x - 6, y - 10, 12, 3, '#3a3340');
  };
  const signBoard = (x, y, w, h, { bg = '#fff4d6', border = outline, hang = true } = {}) => {
    if (hang) { r(x + 5, y - 6, 3, 8, p.trim); r(x + w - 8, y - 6, 3, 8, p.trim); }
    r(x - 2, y - 2, w + 4, h + 4, border);
    r(x, y, w, h, bg);
    r(x, y, w, 2, '#fbf0d2');
    r(x, y + h - 2, w, 2, '#d9b77a');
    drawMotif(motifName, x + Math.round(w / 2) - 9, y + Math.round(h / 2) - 8, 1);
  };

  // ---------- 招牌图案（18×16 像素小图） ----------
  function drawMotif(m, x, y) {
    const ink = '#3a2a22';
    switch (m) {
      case 'cup':
        r(x + 3, y + 7, 11, 8, '#f7ead0'); r(x + 2, y + 9, 13, 5, '#f7ead0'); r(x + 13, y + 8, 4, 5, '#f7ead0'); r(x + 14, y + 9, 2, 3, '#d9c9a8');
        r(x + 4, y + 8, 9, 2, '#7a4a2e'); r(x + 1, y + 15, 15, 2, '#d9c9a8'); r(x + 6, y + 2, 2, 4, '#ffffffcc'); r(x + 10, y + 3, 2, 3, '#ffffffaa');
        break;
      case 'cake':
        r(x + 1, y + 14, 16, 2, '#d9c9a8'); r(x + 3, y + 9, 12, 5, '#f7d9a0'); r(x + 3, y + 6, 12, 4, '#fff3e2');
        r(x + 3, y + 10, 12, 1, '#e8a0b0'); r(x + 6, y + 3, 6, 4, '#f39aa6'); r(x + 8, y + 1, 3, 3, '#e05b4a'); r(x + 5, y + 5, 2, 3, '#f7ead0');
        break;
      case 'coin':
        r(x + 5, y + 1, 8, 2, '#e8c167'); r(x + 3, y + 3, 12, 10, '#e8c167'); r(x + 5, y + 13, 8, 2, '#e8c167');
        r(x + 5, y + 4, 8, 8, '#f7dd8f'); r(x + 8, y + 3, 2, 10, '#b9824e'); r(x + 6, y + 6, 6, 2, '#b9824e');
        break;
      case 'book':
        r(x + 2, y + 3, 14, 12, ink); r(x + 4, y + 5, 5, 8, '#f7ead0'); r(x + 10, y + 5, 5, 8, '#f2e6c8'); r(x + 9, y + 4, 2, 11, ink);
        r(x + 5, y + 7, 3, 1, '#f2cf83'); r(x + 11, y + 7, 3, 1, '#f2cf83'); r(x + 5, y + 9, 3, 1, '#e8a0b0');
        break;
      case 'flower':
        r(x + 8, y + 8, 2, 8, '#4f9455'); r(x + 6, y + 10, 3, 2, '#5e9c49'); r(x + 9, y + 12, 3, 2, '#5e9c49');
        r(x + 5, y + 2, 4, 4, '#f39aa6'); r(x + 10, y + 3, 4, 4, '#f39aa6'); r(x + 7, y + 5, 5, 4, '#f7cd5f'); r(x + 8, y + 6, 3, 2, '#e05b4a');
        break;
      case 'palette':
        r(x + 3, y + 3, 11, 11, '#f2e6c8'); r(x + 5, y + 2, 7, 2, '#f2e6c8'); r(x + 2, y + 6, 14, 6, '#f2e6c8');
        r(x + 5, y + 5, 3, 3, '#e05b4a'); r(x + 10, y + 5, 3, 3, '#7fb8e8'); r(x + 5, y + 10, 3, 3, '#f7cd5f'); r(x + 10, y + 10, 3, 3, '#7cb25a'); r(x + 8, y + 8, 3, 3, '#b79ae8');
        break;
      case 'code':
        r(x + 2, y + 3, 14, 11, '#22303f'); r(x + 3, y + 5, 2, 7, '#8fd0e8'); r(x + 5, y + 8, 3, 2, '#8fd0e8'); r(x + 8, y + 5, 2, 7, '#8fd0e8');
        r(x + 11, y + 5, 2, 7, '#f7cd5f'); r(x + 13, y + 8, 2, 2, '#f7cd5f'); r(x + 6, y + 11, 6, 1, '#7cb25a');
        break;
      case 'wrench':
        r(x + 7, y + 5, 4, 10, '#c9d1cf'); r(x + 3, y + 2, 8, 5, '#c9d1cf'); r(x + 5, y + 4, 4, 3, '#f2f2f2'); r(x + 9, y + 4, 4, 4, '#8fa1a5');
        r(x + 4, y + 12, 10, 3, '#8a5b36');
        break;
      case 'bag':
        r(x + 4, y + 7, 10, 8, '#e8c167'); r(x + 3, y + 9, 12, 6, '#e8c167'); r(x + 6, y + 3, 2, 5, '#8a5b36'); r(x + 10, y + 3, 2, 5, '#8a5b36'); r(x + 6, y + 6, 6, 2, '#8a5b36');
        break;
      case 'bowl':
        r(x + 2, y + 7, 14, 4, '#f7ead0'); r(x + 4, y + 11, 10, 4, '#f7ead0'); r(x + 1, y + 15, 16, 2, '#d9c9a8'); r(x + 5, y + 6, 8, 2, '#f39aa6');
        break;
      case 'dumbbell':
        r(x + 4, y + 7, 10, 4, '#c9d1cf'); r(x + 1, y + 4, 4, 10, '#3a3340'); r(x + 13, y + 4, 4, 10, '#3a3340'); r(x + 3, y + 6, 2, 6, '#e8c167'); r(x + 13, y + 6, 2, 6, '#e8c167');
        break;
      case 'home':
        r(x + 8, y + 2, 3, 3, '#f7e6c2'); r(x + 5, y + 4, 9, 3, '#e8c167'); r(x + 3, y + 7, 13, 2, '#e8c167'); r(x + 3, y + 9, 13, 6, '#f7ead0'); r(x + 8, y + 11, 3, 4, '#8a5b36');
        break;
      case 'flower2':
      default:
        r(x + 5, y + 5, 8, 8, '#f39aa6'); r(x + 8, y + 8, 3, 3, '#f7cd5f'); r(x + 8, y + 13, 3, 3, '#4f9455');
        break;
    }
  }

  shadow();
  grassPath(48, 64);

  switch (base.style) {
    case 'house': {
      // 像纯纯公寓一样的三层小楼：红瓦屋顶、老虎窗、成排窗户、阳台栏杆和带雨棚的入口。
      chimney(118, 6, 28);
      pitchedRoof(14, 8, { x0: 6, x1: 154 });
      r(44, 30, 20, 14, outline); r(47, 33, 14, 8, '#f2cf83'); r(53, 33, 1, 8, outline); r(45, 41, 18, 3, p.trim);
      r(98, 30, 20, 14, outline); r(101, 33, 14, 8, '#f2cf83'); r(107, 33, 1, 8, outline); r(99, 41, 18, 3, p.trim);
      r(16, 48, 128, 66, outline); r(20, 51, 120, 60, p.wall);
      for (let i = 0; i < 8; i++) r(20, 55 + i * 7, 120, 1, '#00000012');
      r(20, 105, 120, 6, p.wallDark); r(16, 48, 128, 3, p.roofDark);
      windowBox(30, 56, 20, 12, { curtain: '#f0b8b0' });
      windowBox(70, 56, 20, 12, { curtain: '#f0b8b0' });
      windowBox(110, 56, 20, 12, { curtain: '#f0b8b0' });
      windowBox(30, 76, 20, 12, { curtain: '#f2cf83', flower: 'pink' });
      windowBox(70, 76, 20, 12, { curtain: '#f2cf83', flower: 'yellow' });
      windowBox(110, 76, 20, 12, { curtain: '#f2cf83', flower: 'pink' });
      for (const bx of [26, 106]) { r(bx, 90, 28, 3, p.trim); for (let i = 0; i < 5; i++) r(bx + 2 + i * 5, 86, 2, 4, p.trim); }
      windowBox(30, 96, 20, 10, { curtain: '#f0b8b0' });
      windowBox(110, 96, 20, 10, { curtain: '#f0b8b0' });
      doorBox(68, 88, 30, 27, { fill: '#6f4631', canopy: p.accent, step: true, glassTop: true });
      r(100, 98, 10, 13, '#3a3340'); r(102, 100, 6, 4, '#e8c167'); r(103, 105, 4, 2, '#fff3d6');
      plant(22, 108, 0.8); plant(138, 108, 0.8);
      break;
    }
    case 'store': {
      // 两层临街小楼：上层住家/办公，下层店铺、遮阳棚和大橱窗。
      r(48, 4, 64, 18, outline); r(50, 6, 60, 14, '#f3e2bf'); r(50, 6, 60, 2, '#fbf0d2'); r(50, 18, 60, 2, '#d9b77a');
      r(56, 20, 3, 8, p.trim); r(101, 20, 3, 8, p.trim); drawMotif(motifName, 71, 7, 1);
      r(12, 24, 136, 18, outline); r(16, 27, 128, 12, p.roof); r(16, 27, 128, 4, p.roofDark); r(12, 22, 136, 4, outline);
      for (let i = 0; i < 10; i++) r(20 + i * 12, 35, 7, 3, p.wallDark);
      r(16, 40, 128, 74, outline); r(20, 43, 120, 68, p.wall);
      for (let i = 0; i < 5; i++) r(20, 50 + i * 8, 120, 1, '#00000012');
      windowBox(30, 48, 20, 14, { curtain: '#f0b8b0' });
      windowBox(70, 48, 20, 14, { curtain: '#f0b8b0' });
      windowBox(110, 48, 20, 14, { curtain: '#f0b8b0' });
      r(20, 44, 120, 2, p.trim); r(20, 68, 120, 3, p.wallDark); r(60, 44, 2, 24, p.trim); r(100, 44, 2, 24, p.trim);
      awning(18, 72, 124, { h: 12 });
      windowBox(28, 92, 36, 18, { shelf: true, glass: '#f5d68c' });
      windowBox(96, 92, 36, 18, { shelf: true, glass: '#f5d68c' });
      doorBox(68, 90, 32, 26, { fill: '#4f6f6a', glassTop: true, step: true });
      r(22, 108, 116, 6, p.wallDark);
      r(26, 86, 3, 4, '#ffe08a'); r(130, 86, 3, 4, '#ffe08a');
      plant(22, 108, 0.8); plant(138, 108, 0.8);
      break;
    }
    case 'cafe': {
      // 两层咖啡馆：屋顶招牌、上层窗、遮阳棚、带咖啡杯贴纸的大橱窗。
      chimney(118, 4, 26);
      pitchedRoof(12, 8, { x0: 8, x1: 152 });
      r(18, 44, 124, 70, outline); r(22, 47, 116, 64, p.wall);
      for (let i = 0; i < 5; i++) r(22, 58 + i * 8, 116, 1, '#00000014');
      r(22, 106, 116, 5, p.wallDark);
      r(48, 38, 64, 20, outline); r(50, 40, 60, 16, '#f3e2bf'); r(50, 40, 60, 2, '#fbf0d2'); r(50, 54, 60, 2, '#d9b77a'); drawMotif('cup', 71, 42, 1);
      r(56, 58, 3, 6, p.trim); r(101, 58, 3, 6, p.trim);
      windowBox(30, 60, 20, 12, { curtain: '#f0b8b0' });
      windowBox(70, 60, 20, 12, { curtain: '#f0b8b0' });
      windowBox(110, 60, 20, 12, { curtain: '#f0b8b0' });
      r(22, 47, 116, 2, p.trim); r(22, 76, 116, 3, p.wallDark); r(22, 49, 2, 27, p.trim); r(136, 49, 2, 27, p.trim);
      awning(18, 78, 124, { stripe: p.accent, h: 12 });
      windowBox(30, 94, 50, 16, { glass: '#f5d68c' });
      r(44, 97, 22, 8, '#f7ead0'); r(43, 101, 26, 5, '#f7ead0'); r(64, 98, 4, 4, '#f7ead0'); r(46, 99, 18, 2, '#7a4a2e');
      doorBox(98, 90, 28, 26, { fill: '#6f4631', glassTop: true, step: true });
      windowBox(34, 88, 14, 12, { flower: 'pink' });
      plant(24, 108, 0.85); plant(138, 108, 0.85);
      r(130, 96, 3, 12, '#8a5b36'); r(126, 88, 11, 10, '#3a3a3a'); r(127, 90, 9, 6, '#d8d2c0');
      break;
    }
    case 'bank': {
      // 台阶 + 柱廊 + 山花 + 金币徽
      r(14, 108, 132, 6, '#cfc6b2'); r(14, 108, 132, 2, '#e9e2cf'); r(22, 104, 116, 5, '#e3dac6'); r(22, 104, 116, 1, '#fbf6e8');
      for (let i = 0; i < 8; i++) { const inset = i * 8; r(18 + inset, 20 + i * 4, 124 - inset * 2, 5, i % 2 ? p.roofDark : p.roof); }
      r(16, 52, 128, 6, p.accent); r(16, 52, 128, 1, outline); r(16, 57, 128, 1, '#b08e4f');
      r(22, 58, 116, 48, outline); r(26, 61, 108, 42, p.wall);
      for (let i = 0; i < 4; i++) r(26, 70 + i * 9, 108, 1, '#00000012');
      for (let i = 0; i < 4; i++) {
        const cx = 34 + i * 24;
        r(cx, 66, 10, 40, outline); r(cx + 2, 68, 6, 36, '#f7f0df'); r(cx + 2, 68, 2, 36, '#fbf0d2'); r(cx, 64, 10, 5, p.accent); r(cx, 102, 10, 4, p.accent);
      }
      r(68, 86, 32, 26, outline); r(71, 88, 26, 24, '#2f4f52'); r(83, 88, 2, 24, '#e8c167'); r(77, 98, 3, 3, '#f7cd5f'); r(91, 98, 3, 3, '#f7cd5f');
      r(41, 82, 12, 22, outline); r(43, 84, 8, 18, '#f2cf83'); r(46, 84, 1, 18, '#fff'); r(43, 92, 8, 1, '#fff');
      r(104, 82, 12, 22, outline); r(106, 84, 8, 18, '#f2cf83'); r(109, 84, 1, 18, '#fff'); r(106, 92, 8, 1, '#fff');
      r(62, 34, 36, 18, outline); r(64, 36, 32, 14, '#f3e2bf'); r(64, 36, 32, 2, '#fbf0d2'); r(64, 48, 32, 2, '#d9b77a'); drawMotif('coin', 71, 37, 1);
      plant(24, 104, 0.85); plant(136, 104, 0.85);
      break;
    }
    case 'workshop': {
      chimney(112, 16, 26, '#8a6a4d');
      pitchedRoof(24, 8, { x0: 8, x1: 152 });
      r(18, 60, 124, 54, outline); r(22, 63, 116, 48, p.wall);
      for (let i = 0; i < 5; i++) r(22, 74 + i * 8, 116, 1, '#00000018');
      r(22, 106, 116, 5, p.wallDark);
      // 卷帘门
      r(34, 82, 52, 30, outline); r(37, 85, 46, 27, '#b9c2c0');
      for (let i = 0; i < 5; i++) r(37, 88 + i * 5, 46, 1, '#8b9795');
      r(37, 85, 46, 2, '#e3e8e6');
      windowBox(98, 86, 24, 18, { shelf: true, glass: '#f2cf83' });
      r(58, 34, 44, 20, outline); r(60, 36, 40, 16, '#f3e2bf'); drawMotif('wrench', 71, 38, 1);
      r(60, 56, 3, 8, p.trim); r(97, 56, 3, 8, p.trim);
      plant(26, 106, 0.85); plant(134, 106, 0.85);
      break;
    }
    case 'studio': {
      // 现代平顶工作室 + 大玻璃墙 + 广告牌
      r(12, 38, 136, 20, outline); r(16, 41, 128, 14, p.roof); r(16, 41, 128, 3, p.roofDark);
      r(12, 36, 136, 4, outline);
      r(44, 20, 72, 20, outline); r(46, 22, 68, 16, '#f3e2bf'); drawMotif('palette', 70, 24, 1); r(64, 40, 3, 8, p.trim); r(93, 40, 3, 8, p.trim);
      r(18, 58, 124, 56, outline); r(22, 61, 116, 50, p.wall); r(22, 61, 116, 4, p.wallDark);
      // 玻璃幕墙
      r(30, 72, 62, 36, outline); r(33, 75, 56, 30, '#f2cf83');
      for (let i = 1; i < 4; i++) r(33 + i * 14, 75, 1, 30, outline);
      r(33, 90, 56, 1, outline); r(36, 78, 2, 20, '#ffffff99'); r(50, 78, 2, 20, '#ffffff77');
      r(36, 96, 10, 8, '#f39aa6'); r(50, 96, 8, 8, '#f7cd5f'); r(62, 96, 10, 8, '#7fb8e8');
      doorBox(100, 88, 26, 34, { fill: '#5a4a72', glassTop: true, step: true });
      r(24, 84, 5, 8, p.accent); r(24, 94, 5, 8, '#f7cd5f');
      plant(26, 106, 0.85); plant(136, 106, 0.85);
      break;
    }
    case 'library': {
      r(14, 108, 132, 6, '#cfc6b2'); r(22, 104, 116, 5, '#e3dac6');
      pitchedRoof(24, 8, { x0: 8, x1: 152 });
      r(20, 60, 120, 46, outline); r(24, 63, 112, 40, p.wall);
      for (let i = 0; i < 4; i++) r(24, 72 + i * 8, 112, 1, '#00000014');
      for (const cx of [28, 100]) {
        r(cx, 72, 10, 30, outline); r(cx + 2, 74, 6, 26, '#f7f0df'); r(cx, 70, 10, 5, p.accent); r(cx, 102, 10, 4, p.accent);
      }
      r(66, 80, 32, 28, outline); r(69, 82, 26, 26, '#6b4631'); r(81, 82, 2, 26, '#4a2f20'); r(74, 94, 3, 3, '#f7cd5f'); r(90, 94, 3, 3, '#f7cd5f');
      r(44, 86, 14, 16, outline); r(46, 88, 10, 12, '#f2cf83'); r(46, 94, 10, 1, '#fff');
      r(104, 86, 14, 16, outline); r(106, 88, 10, 12, '#f2cf83'); r(106, 94, 10, 1, '#fff');
      r(64, 34, 36, 18, outline); r(66, 36, 32, 14, '#f3e2bf'); drawMotif('book', 71, 37, 1);
      plant(24, 104, 0.85); plant(136, 104, 0.85);
      break;
    }
    case 'garden': {
      // 温室 + 花圃
      r(28, 50, 104, 62, outline); r(32, 54, 96, 54, '#d7efe2');
      r(28, 48, 104, 6, p.roofDark); r(28, 48, 104, 2, outline);
      for (let i = 0; i < 5; i++) r(38 + i * 21, 54, 2, 54, p.roofDark);
      r(81, 54, 2, 54, p.roofDark); r(32, 80, 96, 2, p.roofDark);
      for (let i = 0; i < 6; i++) {
        r(38 + i * 14, 94, 9, 14, '#5e9c49'); r(40 + i * 14, 88, 5, 7, ['#f39aa6', '#f7cd5f', '#f7ead0'][i % 3]);
      }
      r(72, 88, 20, 22, outline); r(75, 90, 14, 20, '#4e8060'); r(81, 98, 2, 4, p.accent);
      r(60, 30, 40, 20, outline); r(62, 32, 36, 16, '#f3e2bf'); drawMotif('flower', 71, 34, 1);
      r(20, 112, 120, 5, '#b9824e'); for (let i = 0; i < 6; i++) r(24 + i * 20, 106, 4, 10, '#8a5b36');
      plant(16, 106, 0.85); plant(146, 106, 0.85);
      break;
    }
    default: {
      // 兜底：小屋
      chimney(112, 12, 30);
      pitchedRoof(22, 8, { x0: 8, x1: 152 });
      r(18, 60, 124, 54, outline); r(22, 63, 116, 48, p.wall);
      doorBox(68, 80, 30, 34, { fill: '#6f4631', canopy: p.accent, step: true });
      windowBox(38, 74, 24, 24, { curtain: '#f0b8b0', flower: 'pink' });
      windowBox(98, 74, 24, 24, { curtain: '#f0b8b0', flower: 'yellow' });
      break;
    }
  }

  return `<svg class="dynBuildingSvg" viewBox="0 0 160 120" width="160" height="120" shape-rendering="crispEdges" aria-label="${String(name || '').replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')}" role="img">${o.join('')}</svg>`;
}
