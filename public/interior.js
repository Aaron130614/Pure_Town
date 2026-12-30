// 纯纯镇 · 室内平面图渲染器（纯函数，不依赖 DOM / 浏览器全局）
// - interiorFloorSvg(interior, floorIndex)        -> SVG 字符串（viewBox 0 0 1000 620）
// - interiorFloorSpots(interior, floorIndex)      -> 人物脚底锚点 [{x,y}]
// - interiorFloorObjects(interior, floorIndex)    -> 场景物件包围盒 [{id,name,icon,fx,x,y,w,h}]
// - interiorFloorWalk(interior, floorIndex)       -> {areas,start,objects}，供 WASD 行走/碰撞用
//
// 平面图布局：上方楼层标题 + 中间外墙与房间、横向走廊 + 下方页脚。
// 每层房间按顺序排成上下两排：前 ceil(n/2) 间在上排，其余在下排，
// 中间一条走廊把每间房的门连起来。每件设施是一件可以点击/聚焦的像素场景物件：
// 大件（沙发/床/柜子…）靠墙放在上半区，小件放在左右前侧，家具之间留出房间中部和下方的走动区；
// 床、灯、电视、水龙头、灶台、植物、乐器、钟、洗衣机等带内联 SMIL 环境动画。
//
// 页眉建筑图标、房间标题图标与物件像素画都来自 shared/pixel-floor-icons.mjs 的原创像素画；
// 渲染结果里不出现 emoji 字形，也不引用图片、网络字体或脚本（SMIL 是纯内联动画）。
import { floorIconGroup, floorIconId, floorIconRows, FLOOR_ICON_PALETTE } from '../shared/pixel-floor-icons.mjs';

const W = 1000;
const H = 620;

export const FLOOR_WIDTH = W;
export const FLOOR_HEIGHT = H;

// 硬编码一套与 public/style.css 中 --ink/--forest/--cream 等相近的暖色。
const BG = '#f6ecd7';
const INK = '#2c2a33';
const INK_SOFT = '#615b56';
const INK_FAINT = '#9c8f7b';
const PAPER = '#fffaf0';
const FOREST = '#214d3e';
const GOLD = '#f1bd58';

const FONT = "'Microsoft YaHei','PingFang SC','Noto Sans SC','Segoe UI',system-ui,sans-serif";

// 平面图几何：外框 44..956 × 74..582，外墙厚 8，室内 52..948 × 82..574。
const PLAN = { x: 44, y: 74, w: 912, h: 508 };
const WALL = 8;
const INNER = { x: 52, y: 82, w: 896, h: 492 };
const PARTITION = 6;
const CORRIDOR_H = 56;
const CORRIDOR_Y = INNER.y + (INNER.h - CORRIDOR_H) / 2; // 300
const ROW_H = (INNER.h - CORRIDOR_H - PARTITION * 2) / 2; // 212
const BOTTOM_Y = CORRIDOR_Y + CORRIDOR_H + PARTITION; // 362
const DOOR = 36;
const DOOR_LEAF = 30;
const ENTRY_Y = CORRIDOR_Y + 10; // 310
const ENTRY_H = 34;

// 人物锚点：横向间距至少约 58 单位（36 宽人物、含名牌也不挤），纵向只有一排。
const SPOT_MARGIN = 20;
const SPOT_BOTTOM = 20; // 锚点离房间底墙的距离

const ROOM_TITLE_BASELINE = 25;

// 像素图标的显示边长（单位与平面图坐标系一致）。
const HEADER_ICON_SIZE = 26;
const ROOM_ICON_SIZE = 18;

// 场景物件布局：靠墙的“后排”贴着房间上墙，小件放在左右前侧；所有物件都停在人物锚点上方。
const OBJECT_MARGIN = 10;
const OBJECT_GAP = 10;
const OBJECT_MIN_SIZE = 40;
const OBJECT_MAX_SIZE = 70;
const BACK_BOTTOM = 104; // 后排物件底边相对房间顶边的距离（上限）
const FRONT_BOTTOM = 112; // 前排角落物件底边相对房间顶边的距离

const RUG_INSET = 14;
const RUG_TOP = 58;
const RUG_H = 50;

// ---------- 小工具 ----------
const esc = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const fmt = (value) => {
  const n = Math.round((Number(value) || 0) * 10) / 10;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
};

function textWidth(text, size) {
  let width = 0;
  for (const ch of String(text ?? '')) {
    const code = ch.codePointAt(0);
    if (code > 0x2e7f || ch === '…') width += size;
    else if (ch === ' ') width += size * 0.32;
    else width += size * 0.58;
  }
  return width;
}

function hashText(text) {
  let hash = 2166136261 >>> 0;
  const value = String(text ?? '');
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// ---------- 场景物件：尺寸 / 环境效果 ----------
// 物件的长宽以 icon id 为准（40–70 单位）；少量同名 icon 的不同家具由设施名细分。
const OBJECT_SIZES = {
  sofa: [70, 44], bed: [70, 52], chair: [42, 48], 'wood-table': [68, 42], cabinet: [48, 60], books: [54, 58],
  coffee: [46, 50], desktop: [64, 46], tv: [62, 42], ice: [44, 62], snowflake: [44, 62],
  'frying-pan': [58, 44], fire: [46, 50], 'open-book': [52, 44], piano: [70, 46], guitar: [44, 56],
  bathtub: [70, 42], toilet: [44, 52], faucet: [50, 46], shower: [48, 58], plant: [46, 58],
  tulip: [42, 54], rose: [42, 54], sunflower: [44, 56], blossom: [42, 52], seedling: [42, 50], herb: [44, 48],
  lettuce: [44, 44], tomato: [42, 42], carrot: [42, 44], bulb: [40, 52], lantern: [44, 52], candle: [40, 48],
  mirror: [40, 52], window: [60, 44], frame: [48, 46], palette: [50, 44], 'pump-bottle': [40, 48],
  basket: [46, 46], broom: [40, 56], luggage: [46, 48], coat: [42, 50], tie: [40, 48], shirt: [42, 46],
  shoe: [42, 40], scarf: [42, 46], notebook: [42, 46], clipboard: [44, 46], newspaper: [44, 44], scroll: [48, 44],
  microphone: [40, 48], 'studio-mic': [42, 52], speaker: [44, 46], projector: [52, 42], keyboard: [54, 42],
  printer: [46, 44], bike: [58, 42], ball: [40, 40], weightlift: [52, 52], biceps: [46, 44], leg: [40, 46],
  goggles: [44, 40], runner: [46, 48], cartwheel: [48, 46], saw: [56, 44], tools: [46, 46], toolbox: [50, 44],
  wrench: [44, 44], gear: [44, 44], cart: [46, 44], plate: [58, 42], 'ice-cream': [40, 46],
  cake: [42, 42], cupcake: [40, 42], 'rice-ball': [40, 42], milk: [40, 44], tea: [40, 42],
  popcron: [40, 44], popcorn: [40, 44], shoe2: [42, 40],
};

function objectSize(name, iconId) {
  const nm = String(name || '');
  if (/书架|书柜/.test(nm)) return [56, 60];
  if (/洗衣机|烘干机/.test(nm)) return [52, 54];
  if (/冰箱|冰柜|冷藏柜|冷藏药柜|冰淇淋柜/.test(nm)) return [44, 62];
  if (/灶台|烤箱|烘焙箱/.test(nm)) return [58, 44];
  if (/课桌|书桌|办公桌|诊桌|财务办公桌|镇长办公桌|查询电脑/.test(nm)) return [58, 46];
  if (/双人床/.test(nm)) return [70, 54];
  if (/单人床|留观床|治疗床|诊床|按摩床/.test(nm)) return [64, 48];
  if (/餐桌/.test(nm)) return [60, 42];
  if (/讲台|推荐书堆|主题书堆|新书展台|图书角/.test(nm)) return [52, 48];
  const named = OBJECT_SIZES[iconId];
  if (named) return named;
  const h = hashText(iconId || 'object');
  const w = 44 + (h % 3) * 4;
  const hh = 44 + ((h >>> 3) % 3) * 4;
  return [w, hh];
}

// 物件对应的环境效果类型；Lead 用 data-object-fx / CSS 切换交互状态，本模块同时内联 SMIL 环境动画。
function objectFx(name, iconId) {
  const nm = String(name || '');
  if (/电视|监控屏|投影幕|投影仪/.test(nm)) return 'tv';
  if (/电脑|办公桌|书桌|诊桌|查询电脑/.test(nm)) return 'screen';
  if (/洗衣机/.test(nm)) return 'spin';
  if (/烘干机|吹风机|恒湿机|集尘器|通风扇|防潮箱|喷雾器/.test(nm)) return 'wind';
  if (/灶台|烤箱|烘焙箱|壁炉|火炉/.test(nm)) return 'fire';
  if (/冰箱|冰柜|冷藏|冰淇淋柜/.test(nm)) return 'fridge';
  if (/洗手池|洗衣池|洗笔池|淋浴|浴缸|马桶|水龙头|浇水壶/.test(nm)) return 'water';
  if (/绿植|植物|花架|花瓶|多肉|花盆|种子|育苗|郁金香|玫瑰|向日葵|番茄|生菜|胡萝卜|香草|菜畦|花圃|花房|盆栽/.test(nm)) return 'plant';
  if (/钢琴|吉他|乐器|唱片|唱机|麦克风|录音麦|音响|音箱|合唱|音乐/.test(nm)) return 'music';
  if (/节拍器|时钟|挂钟|闹钟|钟摆/.test(nm)) return 'clock';
  if (/沙发|椅|凳|卡座|长椅/.test(nm)) return 'seat';
  if (/单人床|双人床|诊床|治疗床|留观床|按摩床/.test(nm)) return 'bed';
  if (/灯|蜡烛/.test(nm)) return 'light';
  if (/咖啡机|茶水台|热饮|茶杯|关东煮|微波炉|蒸|热汤/.test(nm)) return 'steam';
  const byIcon = {
    bulb: 'light', lantern: 'light', candle: 'light', tv: 'tv', desktop: 'screen', projector: 'tv',
    ice: 'fridge', snowflake: 'fridge', faucet: 'water', shower: 'water', bathtub: 'water', toilet: 'water',
    'frying-pan': 'fire', fire: 'fire', plant: 'plant', tulip: 'plant', rose: 'plant', sunflower: 'plant',
    blossom: 'plant', seedling: 'plant', herb: 'plant', lettuce: 'plant', tomato: 'plant', carrot: 'plant',
    guitar: 'music', piano: 'music', note: 'music', notes: 'music', microphone: 'music', 'studio-mic': 'music',
    speaker: 'music', stopwatch: 'clock', bed: 'bed', sofa: 'seat', chair: 'seat',
  };
  return byIcon[iconId] || 'ambient';
}

// ---------- 场景物件：独立的大件像素艺术 ----------
// 物件不再把 16×16 图标直接放大，而是按家具结构重画（每个艺术有自己的像素网格与配色）。
// 视觉语言沿用图标调色板的暖木、陶土、森林绿、奶油白与细墨线；坐标单位为艺术像素，渲染时等比铺进物件包围盒。
const ART_C = {
  ink: '#2c2a33', ink2: '#4a4540', ink3: '#6d665c',
  woodD: '#7a4a2a', wood: '#b97842', woodL: '#d9a05e', woodP: '#f0cb90', woodS: '#955f35',
  cream: '#f5e8ce', paper: '#fffaf0', white: '#fffdf7', bone: '#e8dcc2', paperD: '#e2d2af',
  terra: '#c95e4a', terraD: '#9b4636', terraL: '#e8906f', coral: '#e27b5f',
  forest: '#2f5b46', green: '#4f7f4a', leaf: '#77a655', leafL: '#a5c975', leafD: '#3f6637',
  mint: '#b7d8c2', teal: '#5b9d94', tealD: '#3d746f', tealL: '#8bc2b8',
  sky: '#bfe3e4', blue: '#5d8fa3', blueD: '#3f6478', navy: '#31495b',
  gold: '#eebc58', goldL: '#ffe2a0', orange: '#e59a4c', yellow: '#f4d77a',
  purple: '#8c6a9e', pink: '#e7aab2', red: '#cc5653', rose: '#d9878e',
  steelD: '#767a7a', steel: '#aeb2ad', steelL: '#d8d5ca', grey: '#c7c0b4', greyD: '#8c857c',
  brown: '#5b3a26', black: '#222027', tray: '#d4c7ad',
};

const OBJECT_ART = Object.create(null);

function defineObjectArt(key, w, h, draw) {
  const rects = [];
  const r = (x, y, rw, rh, color) => {
    if (rw > 0 && rh > 0) rects.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(rw * 10) / 10, Math.round(rh * 10) / 10, color]);
  };
  draw(r);
  OBJECT_ART[key] = { w, h, rects };
}

// —— 客厅 / 卧室 / 餐厅家具 ——
defineObjectArt('sofa', 35, 22, (r) => {
  const c = ART_C;
  // 靠背
  r(3, 2, 29, 10, c.ink);
  r(4, 3, 27, 8, c.terra);
  r(4, 3, 27, 1, c.terraL);
  r(4, 9, 27, 2, c.terraD);
  for (const x of [5, 14, 23]) {
    r(x, 5, x === 23 ? 6 : 7, 4, c.coral);
    r(x, 8, x === 23 ? 6 : 7, 1, c.terraD);
  }
  r(13, 5, 1, 4, c.terraD);
  r(22, 5, 1, 4, c.terraD);
  // 扶手
  r(1, 5, 6, 14, c.ink);
  r(28, 5, 6, 14, c.ink);
  r(2, 6, 4, 11, c.terraD);
  r(29, 6, 4, 11, c.terraD);
  r(2, 6, 4, 2, c.terraL);
  r(29, 6, 4, 2, c.terraL);
  r(4, 7, 1, 9, c.terra);
  r(30, 7, 1, 9, c.terra);
  // 坐垫
  r(5, 11, 25, 9, c.ink);
  r(6, 12, 10, 5, c.cream);
  r(17, 12, 10, 5, c.cream);
  r(6, 12, 10, 1, c.white);
  r(17, 12, 10, 1, c.white);
  r(6, 16, 10, 1, c.paperD);
  r(17, 16, 10, 1, c.paperD);
  r(16, 12, 1, 5, c.ink2);
  // 抱枕
  r(7, 4, 6, 6, c.ink);
  r(8, 5, 4, 4, c.gold);
  r(8, 5, 4, 1, c.goldL);
  r(8, 8, 4, 1, c.orange);
  r(22, 4, 6, 6, c.ink);
  r(23, 5, 4, 4, c.mint);
  r(23, 5, 4, 1, c.paper);
  r(23, 8, 4, 1, c.teal);
  // 沙发底沿
  r(6, 17, 23, 2, c.terraD);
  r(6, 17, 23, 1, c.terra);
  // 木脚
  r(5, 18, 3, 4, c.ink);
  r(27, 18, 3, 4, c.ink);
  r(6, 19, 1, 3, c.woodD);
  r(28, 19, 1, 3, c.woodD);
});

defineObjectArt('booth', 35, 22, (r) => {
  const c = ART_C;
  // 高靠背
  r(3, 1, 29, 15, c.ink);
  r(4, 2, 27, 13, c.forest);
  r(4, 2, 27, 2, c.green);
  for (const x of [6, 11, 16, 21, 26]) {
    r(x, 4, 3, 9, c.green);
    r(x, 4, 1, 9, c.leaf);
    r(x + 1, 12, 1, 1, c.leafD);
  }
  for (const x of [10, 15, 20, 25]) {
    r(x, 7, 1, 1, c.gold);
    r(x, 10, 1, 1, c.gold);
  }
  r(4, 13, 27, 2, c.forest);
  // 两侧高扶手
  r(1, 4, 5, 16, c.ink);
  r(29, 4, 5, 16, c.ink);
  r(2, 5, 3, 13, c.forest);
  r(30, 5, 3, 13, c.forest);
  r(2, 5, 3, 2, c.green);
  r(30, 5, 3, 2, c.green);
  r(4, 5, 1, 13, c.leafD);
  r(30, 5, 1, 13, c.leafD);
  // 座垫
  r(5, 13, 25, 7, c.ink);
  r(6, 14, 10, 4, c.terra);
  r(17, 14, 10, 4, c.terra);
  r(6, 14, 10, 1, c.coral);
  r(17, 14, 10, 1, c.coral);
  r(6, 17, 10, 1, c.terraD);
  r(17, 17, 10, 1, c.terraD);
  r(16, 14, 1, 4, c.ink2);
  // 围板与黄铜踏条
  r(6, 18, 23, 3, c.forest);
  r(6, 18, 23, 1, c.green);
  r(6, 20, 23, 1, c.gold);
  // 脚
  r(4, 20, 3, 2, c.ink);
  r(28, 20, 3, 2, c.ink);
  r(5, 21, 1, 1, c.woodD);
  r(29, 21, 1, 1, c.woodD);
});

defineObjectArt('chair', 21, 24, (r) => {
  const c = ART_C;
  // 后腿
  r(3, 10, 2, 11, c.ink);
  r(16, 10, 2, 11, c.ink);
  r(4, 12, 1, 8, c.woodD);
  r(17, 12, 1, 8, c.woodD);
  // 靠背框与软包
  r(3, 1, 15, 11, c.ink);
  r(4, 2, 13, 8, c.forest);
  r(4, 2, 13, 1, c.green);
  r(6, 4, 9, 5, c.teal);
  r(6, 4, 9, 1, c.tealL);
  r(9, 3, 1, 7, c.forest);
  r(12, 3, 1, 7, c.forest);
  r(6, 8, 9, 1, c.forest);
  // 座面
  r(2, 11, 17, 4, c.ink);
  r(3, 12, 15, 2, c.cream);
  r(3, 12, 15, 1, c.white);
  r(3, 14, 15, 1, c.paperD);
  // 前腿
  r(4, 15, 2, 9, c.ink);
  r(15, 15, 2, 9, c.ink);
  r(5, 16, 1, 7, c.wood);
  r(16, 16, 1, 7, c.wood);
  r(6, 22, 2, 1, c.ink);
  r(13, 22, 2, 1, c.ink);
  // 横撑
  r(5, 20, 11, 1, c.ink2);
  r(5, 19, 11, 1, c.woodD);
});

defineObjectArt('stool', 21, 24, (r) => {
  const c = ART_C;
  // 坐垫
  r(3, 6, 15, 6, c.ink);
  r(4, 7, 13, 4, c.terra);
  r(4, 7, 13, 1, c.terraL);
  r(4, 10, 13, 1, c.terraD);
  r(7, 8, 1, 2, c.terraD);
  r(12, 8, 1, 2, c.terraD);
  // 座框
  r(3, 12, 15, 2, c.ink);
  r(4, 12, 13, 1, c.wood);
  // 四条腿
  for (const x of [4, 8, 13, 16]) {
    r(x, 13, 2, 10, c.ink);
    r(x + 0.4, 14, 1.2, 8, c.woodD);
  }
  // 横撑
  r(5, 17, 12, 1, c.ink);
  r(5, 16.4, 12, 0.8, c.wood);
  r(5, 20, 12, 1, c.ink);
  r(5, 19.4, 12, 0.8, c.wood);
});

defineObjectArt('coffee-table', 34, 21, (r) => {
  const c = ART_C;
  // 桌面
  r(2, 7, 30, 4, c.ink);
  r(3, 8, 28, 2, c.woodL);
  r(3, 8, 28, 1, c.woodP);
  r(3, 10, 28, 1, c.wood);
  // 桌腿 + 下层板
  r(4, 11, 3, 9, c.ink);
  r(27, 11, 3, 9, c.ink);
  r(5, 12, 1, 7, c.woodD);
  r(28, 12, 1, 7, c.woodD);
  r(7, 15, 20, 4, c.ink);
  r(8, 16, 18, 2, c.wood);
  r(8, 16, 18, 1, c.woodL);
  // 下层杂志
  r(9, 14, 9, 2, c.ink);
  r(10, 14, 7, 1, c.paperD);
  r(11, 13, 8, 2, c.ink);
  r(12, 13, 6, 1, c.pink);
  // 桌面上的杯子
  r(6, 2, 5, 6, c.ink);
  r(7, 3, 3, 4, c.cream);
  r(7, 3, 3, 1, c.white);
  r(8, 4, 1, 1, c.brown);
  r(11, 3, 2, 3, c.ink);
  r(11, 4, 1, 1, c.cream);
  // 杂志
  r(17, 4, 11, 4, c.ink);
  r(18, 5, 9, 2, c.paper);
  r(18, 5, 9, 1, c.gold);
  r(19, 6, 4, 1, c.terra);
  // 小盆栽
  r(29, 2, 3, 3, c.leaf);
  r(28, 3, 5, 2, c.green);
  r(29, 5, 3, 2, c.ink);
  r(30, 5, 1, 2, c.terra);
});

defineObjectArt('round-table', 34, 21, (r) => {
  const c = ART_C;
  // 圆桌面的阶梯轮廓（俯视略椭圆）
  r(7, 4, 20, 2, c.ink);
  r(4, 5, 26, 2, c.ink);
  r(2, 7, 30, 4, c.ink);
  r(4, 11, 26, 1, c.ink);
  r(8, 12, 18, 1, c.ink);
  r(8, 5, 18, 2, c.woodL);
  r(5, 6, 24, 2, c.woodL);
  r(3, 8, 28, 2, c.woodL);
  r(5, 7, 24, 1, c.woodP);
  r(3, 8, 28, 1, c.woodP);
  r(4, 10, 26, 1, c.wood);
  // 桌布 runner
  r(14, 5, 6, 7, c.cream);
  r(15, 6, 4, 6, c.paper);
  r(14, 5, 6, 1, c.terraL);
  r(15, 10, 4, 1, c.paperD);
  // 中央桌腿与底座
  r(15, 12, 4, 7, c.ink);
  r(16, 13, 2, 5, c.woodD);
  r(9, 18, 16, 2, c.ink);
  r(10, 18, 14, 1, c.woodD);
  // 杯子
  r(7, 1, 5, 6, c.ink);
  r(8, 2, 3, 4, c.cream);
  r(8, 2, 3, 1, c.white);
  r(9, 3, 1, 1, c.brown);
  r(12, 2, 2, 3, c.ink);
  r(12, 3, 1, 1, c.cream);
  // 小花瓶
  r(23, 2, 3, 4, c.ink);
  r(24, 3, 1, 2, c.sky);
  r(22, 0, 2, 2, c.leaf);
  r(25, 0, 2, 2, c.leafL);
  r(23, 1, 2, 2, c.rose);
});

defineObjectArt('dining-table', 30, 21, (r) => {
  const c = ART_C;
  // 桌面与桌布
  r(1, 7, 28, 5, c.ink);
  r(2, 8, 26, 3, c.woodL);
  r(2, 8, 26, 1, c.woodP);
  // 桌布垂边
  r(6, 8, 18, 4, c.ink);
  r(7, 8, 16, 3, c.cream);
  r(7, 8, 16, 1, c.white);
  r(7, 11, 16, 1, c.paperD);
  for (const x of [9, 13, 17, 21]) r(x, 8, 1, 4, c.terraL);
  // 桌腿
  r(4, 12, 2, 8, c.ink);
  r(24, 12, 2, 8, c.ink);
  r(4.4, 13, 1.2, 6, c.woodD);
  r(24.4, 13, 1.2, 6, c.woodD);
  r(3, 18, 4, 1, c.ink);
  r(23, 18, 4, 1, c.ink);
  // 盘子
  for (const x of [5, 20]) {
    r(x, 5, 6, 4, c.ink);
    r(x + 1, 6, 4, 2, c.paper);
    r(x + 2, 6, 2, 1, c.gold);
  }
  // 餐具
  r(3, 4, 1, 5, c.steelL);
  r(26, 4, 1, 5, c.steelL);
  // 中间的小花瓶
  r(14, 4, 3, 4, c.ink);
  r(15, 5, 1, 2, c.sky);
  r(13, 2, 2, 2, c.leaf);
  r(16, 2, 2, 2, c.leafL);
  r(14, 3, 2, 2, c.rose);
  // 蜡烛
  r(11, 4, 2, 4, c.ink);
  r(11.4, 4.4, 1.2, 3, c.cream);
  r(11.6, 2.4, 0.8, 1.6, c.gold);
});

defineObjectArt('workbench', 34, 22, (r) => {
  const c = ART_C;
  // 台面
  r(1, 7, 32, 4, c.ink);
  r(2, 8, 30, 2, c.steelL);
  r(2, 8, 30, 1, c.white);
  r(2, 10, 30, 1, c.steel);
  // 柜体
  r(3, 11, 28, 9, c.ink);
  r(4, 12, 26, 7, c.cream);
  r(4, 12, 26, 1, c.paper);
  r(4, 18, 26, 1, c.paperD);
  // 抽屉与柜门
  r(5, 13, 24, 1, c.ink2);
  r(7, 13, 5, 1, c.ink);
  r(12, 13, 5, 1, c.ink);
  r(17, 13, 5, 1, c.ink);
  r(22, 13, 5, 1, c.ink);
  r(6, 14.5, 6, 4, c.woodL);
  r(6, 14.5, 6, 1, c.woodP);
  r(13, 14.5, 6, 4, c.woodL);
  r(13, 14.5, 6, 1, c.woodP);
  r(20, 14.5, 6, 4, c.woodL);
  r(20, 14.5, 6, 1, c.woodP);
  r(11.5, 15, 1, 2, c.gold);
  r(18.5, 15, 1, 2, c.gold);
  // 底部踢脚
  r(4, 19, 26, 1, c.ink);
  r(5, 19, 24, 1, c.woodD);
  // 台面用品：案板 + 碗
  r(4, 4, 9, 4, c.ink);
  r(4.6, 5, 8, 2, c.woodL);
  r(5, 5, 8, 1, c.woodP);
  r(6, 3, 4, 2, c.ink);
  r(6.6, 3.4, 3, 1.4, c.terraL);
  // 不锈钢碗
  r(17, 3, 7, 5, c.ink);
  r(18, 4, 5, 3, c.steelL);
  r(18, 4, 5, 1, c.white);
  r(19, 6, 3, 1, c.steel);
  // 调味瓶
  r(28, 2, 2, 6, c.ink);
  r(28.4, 2.6, 1.2, 4.4, c.steelL);
  r(28.8, 1.2, 0.6, 1.4, c.ink);
  // 搭在边上的毛巾
  r(26, 11, 3, 5, c.ink);
  r(26.4, 11.6, 2.2, 3.8, c.terraL);
  r(26.4, 13, 2.2, 0.8, c.paper);
});

defineObjectArt('bar-counter', 34, 21, (r) => {
  const c = ART_C;
  // 台面
  r(1, 7, 32, 4, c.ink);
  r(2, 8, 30, 2, c.woodL);
  r(2, 8, 30, 1, c.woodP);
  // 前吧台木饰面
  r(3, 11, 28, 8, c.ink);
  r(4, 12, 26, 6, c.wood);
  r(4, 12, 26, 1, c.woodL);
  for (const x of [4, 8, 12, 16, 20, 24, 28]) r(x, 13, 1, 5, c.woodD);
  r(4, 17, 26, 1, c.woodS);
  // 黄铜脚踏
  r(4, 19, 26, 1, c.ink);
  r(5, 19, 24, 1, c.gold);
  r(7, 20, 2, 1, c.ink);
  r(25, 20, 2, 1, c.ink);
  // 台面咖啡杯
  r(6, 3, 5, 6, c.ink);
  r(7, 4, 3, 4, c.cream);
  r(7, 4, 3, 1, c.white);
  r(8, 5, 1, 1, c.brown);
  r(11, 4, 2, 3, c.ink);
  r(11, 5, 1, 1, c.cream);
  // 小牌板
  r(14, 2, 8, 6, c.ink);
  r(15, 3, 6, 4, c.forest);
  r(16, 4, 4, 1, c.cream);
  r(16, 5.6, 3, 1, c.gold);
  // 小盆栽
  r(28, 1, 2, 3, c.leaf);
  r(27, 2, 4, 2, c.leafL);
  r(28, 4, 3, 3, c.ink);
  r(29, 4.4, 1, 2.2, c.terra);
});

defineObjectArt('counter', 27, 22, (r) => {
  const c = ART_C;
  // 台面
  r(1, 7, 25, 4, c.ink);
  r(2, 8, 23, 2, c.woodL);
  r(2, 8, 23, 1, c.woodP);
  // 柜台正面
  r(3, 11, 21, 9, c.ink);
  r(4, 12, 19, 7, c.cream);
  r(4, 12, 19, 1, c.white);
  r(4, 18, 19, 1, c.paperD);
  // 木边框与抽屉
  r(4, 12, 2, 7, c.wood);
  r(21, 12, 2, 7, c.wood);
  r(7, 13, 14, 2, c.woodL);
  r(7, 13, 14, 1, c.woodP);
  r(8, 14, 2, 1, c.gold);
  r(18, 14, 2, 1, c.gold);
  r(7, 16, 6, 2, c.wood);
  r(15, 16, 6, 2, c.wood);
  r(9.4, 16.6, 1.2, 0.8, c.gold);
  r(17.4, 16.6, 1.2, 0.8, c.gold);
  // 台面服务铃
  r(17, 5, 5, 3, c.ink);
  r(18, 5.4, 3, 2, c.gold);
  r(18, 5.4, 3, 1, c.goldL);
  r(19.5, 4.2, 1, 1.4, c.ink);
  // 小盆栽
  r(4, 3, 2, 3, c.leaf);
  r(3, 4, 4, 2, c.leafL);
  r(4, 6, 3, 2, c.ink);
  r(4.6, 6.4, 1.8, 1.6, c.terra);
  // 立牌
  r(10, 3, 5, 5, c.ink);
  r(11, 4, 3, 3, c.paper);
  r(11, 4, 3, 1, c.forest);
  r(11, 6, 2, 1, c.terra);
});

defineObjectArt('cashier', 24, 26, (r) => {
  const c = ART_C;
  // 柜台
  r(2, 13, 20, 12, c.ink);
  r(3, 14, 18, 10, c.wood);
  r(3, 14, 18, 1, c.woodL);
  for (const x of [3, 7, 11, 15, 19]) r(x, 17, 1, 6, c.woodD);
  r(3, 23, 18, 1, c.woodS);
  // 台面
  r(1, 11, 22, 3, c.ink);
  r(2, 12, 20, 1, c.woodL);
  r(2, 12, 20, 0.8, c.woodP);
  // 收银机屏幕 + 底座
  r(7, 2, 11, 9, c.ink);
  r(8, 3, 9, 6, c.cream);
  r(8, 3, 9, 2, c.terra);
  r(9, 5.4, 7, 2.6, c.sky);
  r(9, 5.4, 7, 1, c.white);
  r(10, 6.7, 4, 0.8, c.teal);
  r(10, 9, 5, 2, c.ink);
  r(10.6, 9.4, 3.8, 1.2, c.steelL);
  // 按键底座
  r(4, 8, 4, 4, c.ink);
  r(4.6, 8.6, 2.8, 2.8, c.steel);
  r(5.2, 9.2, 0.8, 0.8, c.cream);
  r(6.4, 9.2, 0.8, 0.8, c.cream);
  r(5.2, 10.4, 0.8, 0.8, c.cream);
  r(6.4, 10.4, 0.8, 0.8, c.cream);
  // 小票纸
  r(17, 4, 3, 7, c.ink);
  r(17.4, 4.6, 2.2, 5.8, c.paper);
  r(17.8, 5.4, 1.4, 0.6, c.ink3);
  r(17.8, 6.6, 1.4, 0.6, c.ink3);
  r(17.8, 7.8, 1.0, 0.6, c.ink3);
  // 台面小物
  r(14, 8, 4, 4, c.ink);
  r(14.6, 8.6, 2.8, 2.8, c.goldL);
  r(15.2, 9.2, 1.6, 1.6, c.gold);
});

defineObjectArt('desk', 29, 23, (r) => {
  const c = ART_C;
  // 显示器
  r(15, 1, 11, 9, c.ink);
  r(16, 2, 9, 6, c.navy);
  r(17, 3, 7, 3, c.sky);
  r(18, 3.4, 3, 1, c.white);
  r(17, 5, 4, 1, c.teal);
  r(19, 10, 3, 2, c.ink);
  r(18, 11, 5, 1, c.steel);
  // 桌面
  r(1, 11, 27, 4, c.ink);
  r(2, 12, 25, 2, c.woodL);
  r(2, 12, 25, 1, c.woodP);
  r(2, 14, 25, 1, c.wood);
  // 桌腿/侧柜
  r(3, 15, 2, 8, c.ink);
  r(24, 15, 2, 8, c.ink);
  r(3.4, 16, 1.2, 6, c.woodD);
  r(24.4, 16, 1.2, 6, c.woodD);
  r(6, 15, 16, 3, c.ink);
  r(7, 15.4, 14, 2.2, c.wood);
  r(7, 15.4, 14, 0.8, c.woodL);
  r(8, 16.4, 1, 0.8, c.gold);
  r(11.5, 16.4, 1, 0.8, c.gold);
  r(15, 16.4, 1, 0.8, c.gold);
  r(19, 16.4, 1, 0.8, c.gold);
  // 键盘
  r(9, 9, 10, 3, c.ink);
  r(10, 9.4, 8, 2.2, c.steelL);
  r(11, 10, 1, 1, c.steel);
  r(13, 10, 1, 1, c.steel);
  r(15, 10, 1, 1, c.steel);
  // 纸张与笔
  r(3, 8, 6, 4, c.ink);
  r(3.4, 8.4, 5.2, 3.2, c.paper);
  r(4, 9.2, 3.6, 0.5, c.ink3);
  r(4, 10.2, 2.6, 0.5, c.ink3);
  r(7, 7, 1, 4, c.terra);
  // 杯子
  r(12, 6, 4, 5, c.ink);
  r(12.6, 6.6, 2.8, 3.4, c.cream);
  r(12.6, 6.6, 2.8, 1, c.white);
  r(15, 7, 2, 2, c.ink);
  // 小盆栽
  r(26, 7, 2, 3, c.leaf);
  r(25, 8, 4, 2, c.leafL);
  r(26, 10, 3, 1, c.ink);
});

defineObjectArt('bookshelf', 28, 30, (r) => {
  const c = ART_C;
  // 外框
  r(2, 2, 24, 28, c.ink);
  r(3, 3, 22, 26, c.wood);
  r(3, 3, 22, 2, c.woodL);
  r(3, 3, 22, 1, c.woodP);
  r(5, 6, 18, 23, c.brown);
  r(3, 5, 2, 24, c.wood);
  r(23, 5, 2, 24, c.wood);
  r(4, 26, 20, 3, c.woodD);
  // 三层隔板
  for (const y of [10, 17, 24]) {
    r(4, y, 20, 1, c.woodL);
    r(4, y + 1, 20, 0.6, c.woodD);
  }
  // 书脊
  const palettes = [
    [c.terra, c.gold, c.teal, c.cream, c.purple, c.blue, c.rose, c.leaf, c.cream, c.coral],
    [c.teal, c.terra, c.cream, c.gold, c.blue, c.rose, c.leaf, c.purple, c.orange, c.cream],
    [c.purple, c.gold, c.terra, c.cream, c.teal, c.leaf, c.rose, c.blue, c.coral, c.cream],
  ];
  const shelves = [{ bottom: 10 }, { bottom: 17 }, { bottom: 24 }];
  shelves.forEach((shelf, si) => {
    let x = 5;
    let i = 0;
    while (x < 21.8 && i < 10) {
      if (si === 1 && i === 3) {
        // 横放的小书堆
        r(x, shelf.bottom - 2, 3.4, 2, c.ink);
        r(x + 0.2, shelf.bottom - 1.8, 3, 0.8, c.gold);
        r(x + 0.2, shelf.bottom - 0.9, 3, 0.6, c.teal);
        x += 3.8;
        i++;
        continue;
      }
      const widths = [1.6, 1.2, 2.0, 1.4, 1.8, 1.2, 2.2, 1.6, 1.4, 1.8];
      const bw = widths[(i + si * 2) % widths.length];
      if (x + bw > 22.4) break;
      const bh = 2.6 + ((i * 2 + si) % 3) * 0.6;
      const color = palettes[si][i % palettes[si].length];
      r(x, shelf.bottom - bh, bw, bh, c.ink);
      r(x + 0.3, shelf.bottom - bh + 0.3, Math.max(0.6, bw - 0.6), bh - 0.3, color);
      r(x + 0.3, shelf.bottom - bh + 0.3, Math.max(0.5, bw - 0.8), 0.45, c.cream);
      r(x + 0.65, shelf.bottom - bh + 1.3, Math.max(0.35, bw - 1.3), 0.45, c.paperD);
      x += bw + 0.25;
      i++;
    }
  });
  // 顶部小盆栽与小书堆
  r(19, 0, 2, 3, c.leaf);
  r(21, 1, 2, 2, c.leafL);
  r(18, 1.5, 2, 2, c.green);
  r(20, 2.4, 3, 1.2, c.ink);
  r(20.4, 2.6, 2.2, 0.8, c.terra);
  r(3, 0.2, 7, 1.8, c.ink);
  r(3.4, 0.5, 3, 1.2, c.cream);
  r(6.8, 0.9, 3, 0.8, c.terra);
});

defineObjectArt('book-stack', 26, 24, (r) => {
  const c = ART_C;
  const stack = [
    { x: 1, y: 18, w: 23, h: 4, cover: c.purple, accent: c.gold },
    { x: 4, y: 14, w: 20, h: 4, cover: c.teal, accent: c.rose },
    { x: 2, y: 10, w: 21, h: 4, cover: c.terra, accent: c.gold },
    { x: 6, y: 6, w: 18, h: 4, cover: c.gold, accent: c.forest },
    { x: 8, y: 2, w: 14, h: 4, cover: c.forest, accent: c.gold },
  ];
  for (const b of stack) {
    r(b.x, b.y, b.w, b.h, c.ink);
    r(b.x + 0.4, b.y + 0.4, b.w - 0.8, b.h - 0.8, b.cover);
    r(b.x + 0.4, b.y + 0.4, b.w - 0.8, 0.6, c.cream);
    r(b.x + 0.4, b.y + 1.0, b.w - 0.8, 1.2, b.cover);
    r(b.x + 0.9, b.y + 1.4, Math.max(2, b.w - 4), 0.6, b.accent);
    r(b.x + b.w - 3.2, b.y + 0.9, 0.5, b.h - 1.3, c.paperD);
    r(b.x + 0.9, b.y + b.h - 0.9, Math.max(2, b.w - 2), 0.4, c.ink2);
  }
  // 书签与顶上的小杯子
  r(17, 2, 1, 6, c.terra);
  r(17, 8, 1, 2, c.terraD);
  r(3, 3, 4, 3, c.ink);
  r(3.6, 3.6, 2.8, 1.8, c.cream);
  r(3.6, 3.6, 2.8, 0.6, c.white);
  r(6.4, 4.2, 1.6, 1.2, c.ink);
});

defineObjectArt('cabinet', 24, 30, (r) => {
  const c = ART_C;
  // 顶板与柜体
  r(1, 3, 22, 3, c.ink);
  r(2, 4, 20, 1.4, c.woodL);
  r(2, 4, 20, 0.6, c.woodP);
  r(2, 6, 20, 23, c.ink);
  r(3, 7, 18, 21, c.cream);
  r(3, 7, 2, 20, c.wood);
  r(19, 7, 2, 20, c.wood);
  r(3, 7, 18, 1, c.paper);
  // 上柜门
  for (const x of [5.5, 12.5]) {
    r(x, 8.5, 6, 8, c.ink);
    r(x + 0.4, 8.9, 5.2, 7.2, c.woodL);
    r(x + 0.8, 9.4, 4.4, 3, c.woodP);
    r(x + 0.8, 13, 4.4, 2.8, c.wood);
    r(x + 0.8, 9.4, 4.4, 0.5, c.cream);
  }
  r(11.1, 11.4, 0.9, 2.4, c.gold);
  r(12, 11.4, 0.9, 2.4, c.gold);
  // 下抽屉
  for (const y of [17.5, 21.8]) {
    r(5, y, 14, 3.4, c.ink);
    r(5.4, y + 0.4, 13.2, 2.6, c.wood);
    r(5.4, y + 0.4, 13.2, 0.8, c.woodL);
    r(10.6, y + 1.2, 2.8, 0.8, c.gold);
  }
  // 底脚
  r(3, 27, 18, 2, c.ink);
  r(4, 27, 16, 1, c.woodD);
  r(4, 29, 2, 1, c.ink2);
  r(18, 29, 2, 1, c.ink2);
  // 顶上的小物
  r(16, 0, 4, 2, c.ink);
  r(16.4, 0.4, 3.2, 1.2, c.tealL);
  r(17, 1.4, 2, 1.4, c.ink);
  r(17.4, 1.6, 1.2, 1.2, c.terra);
});

defineObjectArt('wardrobe', 20, 24, (r) => {
  const c = ART_C;
  r(1, 1, 18, 22, c.ink);
  r(2, 2, 16, 20, c.wood);
  r(2, 2, 16, 2, c.woodL);
  r(2, 2, 16, 1, c.woodP);
  // 两扇门
  for (const x of [3.5, 10.5]) {
    r(x, 5, 6, 12, c.ink);
    r(x + 0.4, 5.4, 5.2, 11.2, c.cream);
    r(x + 0.8, 6, 4.4, 4.6, c.woodL);
    r(x + 0.8, 11.2, 4.4, 4.6, c.wood);
    r(x + 0.8, 6, 4.4, 0.5, c.paper);
  }
  r(9.1, 9.5, 0.8, 2.6, c.gold);
  r(10.1, 9.5, 0.8, 2.6, c.gold);
  // 底部抽屉与脚
  r(4, 18.2, 12, 2.4, c.ink);
  r(4.4, 18.6, 11.2, 1.6, c.woodL);
  r(8.6, 19.1, 3, 0.6, c.gold);
  r(2, 22, 2, 2, c.ink);
  r(16, 22, 2, 2, c.ink);
  // 顶部叠放的衣物
  r(6, 0, 8, 2, c.ink);
  r(6.4, 0.2, 3, 1.4, c.tealL);
  r(9.8, 0.5, 3.6, 1.1, c.cream);
});

defineObjectArt('bed-single', 32, 24, (r) => {
  const c = ART_C;
  // 床头板
  r(2, 2, 28, 8, c.ink);
  r(3, 3, 26, 6, c.wood);
  r(3, 3, 26, 1, c.woodL);
  r(5, 4, 22, 4, c.cream);
  r(5, 4, 22, 1, c.paper);
  r(2, 2, 3, 9, c.woodD);
  r(27, 2, 3, 9, c.woodD);
  // 床垫
  r(2, 9, 28, 12, c.ink);
  r(3, 10, 26, 10, c.cream);
  r(3, 10, 26, 1, c.paper);
  // 枕头
  r(5, 7, 11, 5, c.ink);
  r(5.6, 7.6, 9.8, 3.8, c.paper);
  r(6.2, 8, 8.6, 2.2, c.white);
  r(6.2, 9.6, 8.6, 1.2, c.paperD);
  // 被子
  r(4, 13, 24, 9, c.ink);
  r(5, 13.6, 22, 7.8, c.teal);
  r(5, 13.6, 22, 1.2, c.tealL);
  r(5, 20, 22, 1.4, c.tealD);
  r(9, 13.6, 2, 7.8, c.tealD);
  r(16, 13.6, 2, 7.8, c.tealD);
  // 被角与花纹
  r(7, 16, 4, 1, c.mint);
  r(21, 18, 4, 1, c.mint);
  r(13, 17, 3, 3, c.mint);
  // 床尾与脚
  r(26, 9, 4, 4, c.wood);
  r(3, 20, 2, 4, c.ink);
  r(27, 20, 2, 4, c.ink);
  r(3.4, 20.6, 1.2, 3, c.woodD);
  r(27.4, 20.6, 1.2, 3, c.woodD);
});

defineObjectArt('bed-double', 35, 27, (r) => {
  const c = ART_C;
  // 床头板
  r(2, 2, 31, 8, c.ink);
  r(3, 3, 29, 6, c.wood);
  r(3, 3, 29, 1, c.woodL);
  r(4, 4, 27, 4, c.cream);
  r(4, 4, 27, 1, c.paper);
  r(2, 2, 3, 10, c.woodD);
  r(30, 2, 3, 10, c.woodD);
  // 床垫
  r(2, 10, 31, 13, c.ink);
  r(3, 11, 29, 11, c.cream);
  r(3, 11, 29, 1, c.paper);
  // 两个枕头
  for (const x of [5, 19]) {
    r(x, 8, 10, 5, c.ink);
    r(x + 0.6, 8.6, 8.8, 3.8, c.paper);
    r(x + 1.2, 9, 7.6, 2.2, c.white);
    r(x + 1.2, 10.6, 7.6, 1.2, c.paperD);
  }
  // 大被子
  r(4, 14, 27, 10, c.ink);
  r(5, 14.6, 25, 8.8, c.terra);
  r(5, 14.6, 25, 1.4, c.terraL);
  r(5, 21.8, 25, 1.6, c.terraD);
  r(10, 14.6, 2, 8.8, c.terraD);
  r(17, 14.6, 2, 8.8, c.terraD);
  r(24, 14.6, 2, 8.8, c.terraD);
  // 花纹与折角
  r(7, 17, 3, 4, c.coral);
  r(12.5, 18, 4, 3, c.gold);
  r(20, 17.5, 4, 4, c.coral);
  r(5, 14.6, 10, 1.8, c.cream);
  // 床尾板与脚
  r(2.5, 22, 30, 2.5, c.woodD);
  r(3, 24, 2, 3, c.ink);
  r(30, 24, 2, 3, c.ink);
  r(3.4, 24.6, 1.2, 2.2, c.woodD);
  r(30.4, 24.6, 1.2, 2.2, c.woodD);
});

defineObjectArt('exam-bed', 32, 24, (r) => {
  const c = ART_C;
  // 金属床头架
  r(2, 2, 3, 10, c.ink);
  r(27, 2, 3, 10, c.ink);
  r(3.4, 3, 1.2, 8, c.steelL);
  r(28.4, 3, 1.2, 8, c.steelL);
  r(2, 2, 28, 2, c.ink);
  r(3, 2.6, 26, 0.8, c.steelL);
  // 床垫与床单
  r(2, 9, 28, 12, c.ink);
  r(3, 10, 26, 10, c.cream);
  r(3, 10, 26, 1, c.paper);
  r(3, 18.2, 26, 1.8, c.steelL);
  // 枕头
  r(5, 7, 11, 5, c.ink);
  r(5.6, 7.6, 9.8, 3.8, c.paper);
  r(6.2, 8, 8.6, 2.2, c.white);
  r(6.2, 9.6, 8.6, 1.2, c.paperD);
  // 浅薄荷被子
  r(4, 13, 24, 9, c.ink);
  r(5, 13.6, 22, 7.8, c.mint);
  r(5, 13.6, 22, 1.2, c.paper);
  r(5, 20, 22, 1.4, c.teal);
  r(12, 13.6, 2, 7.8, c.tealL);
  r(20, 13.6, 2, 7.8, c.tealL);
  // 床尾金属护栏
  r(3, 20, 26, 2, c.ink);
  r(4, 20.4, 24, 1.2, c.steelL);
  r(3, 22, 2, 2, c.ink);
  r(27, 22, 2, 2, c.ink);
  // 医疗十字小标
  r(23, 16, 3, 1, c.red);
  r(24, 15, 1, 3, c.red);
});

defineObjectArt('tv', 31, 21, (r) => {
  const c = ART_C;
  // 屏幕与边框
  r(2, 1, 27, 14, c.ink);
  r(3, 2, 25, 12, c.steelD);
  r(4, 3, 23, 10, c.woodS);
  r(5, 4, 21, 8, c.navy);
  // 屏幕里的像素小镇
  r(5, 4, 21, 2, c.blueD);
  r(6, 5, 5, 1, c.sky);
  r(18, 4, 4, 3, c.gold);
  r(5, 10, 21, 2, c.green);
  r(7, 8, 4, 4, c.terra);
  r(8, 7, 2, 1, c.terraD);
  r(11, 8, 3, 5, c.cream);
  r(11.6, 8.6, 1.8, 1.6, c.teal);
  r(15, 9, 3, 4, c.goldL);
  r(15.6, 9.6, 1.8, 1.6, c.orange);
  r(20, 8, 4, 5, c.cream);
  r(20.6, 8.6, 2.8, 1.8, c.terraL);
  r(22, 4, 2, 4, c.blueD);
  r(8, 11, 16, 1, c.leaf);
  // 小高光
  r(6, 4, 5, 1, c.white);
  r(24, 4, 1, 7, c.white);
  // 底座与电视柜
  r(13, 15, 5, 2, c.ink);
  r(14, 15.4, 3, 1.2, c.steel);
  r(8, 17, 15, 2.4, c.ink);
  r(9, 17.4, 13, 1.4, c.woodL);
  r(9, 17.4, 13, 0.5, c.woodP);
  r(8.6, 19.4, 2, 1.6, c.ink);
  r(20.4, 19.4, 2, 1.6, c.ink);
  // 电视柜上的小物
  r(25, 14, 4, 4, c.ink);
  r(25.6, 14.6, 2.8, 2.8, c.leaf);
  r(26.2, 13.6, 1.6, 1.6, c.leafL);
  r(3, 15, 4, 3, c.ink);
  r(3.6, 15.4, 2.8, 2, c.cream);
  r(4.2, 16, 1.6, 0.8, c.terra);
});

defineObjectArt('fridge', 22, 31, (r) => {
  const c = ART_C;
  // 机身
  r(2, 1, 18, 30, c.ink);
  r(3, 2, 16, 28, c.mint);
  r(3, 2, 16, 1, c.paper);
  // 冷冻室门
  r(4.5, 4, 13, 7, c.ink);
  r(5, 4.5, 12, 6, c.paper);
  r(5, 4.5, 12, 1, c.cream);
  r(5, 5.5, 12, 0.6, c.steelL);
  // 饮水/制冰小窗
  r(6, 5.8, 4, 3.6, c.ink);
  r(6.5, 6.2, 3, 2.8, c.sky);
  r(6.5, 6.2, 3, 0.7, c.white);
  r(7.5, 7.4, 1, 1, c.teal);
  // 冷藏室门
  r(4.5, 14, 13, 13, c.ink);
  r(5, 14.5, 12, 12, c.paper);
  r(5, 14.5, 12, 1, c.cream);
  r(5, 15.5, 12, 0.6, c.steelL);
  // 门把手
  r(16.4, 5.8, 1.6, 4.2, c.ink);
  r(16.8, 6.2, 0.8, 3.4, c.steelL);
  r(16.4, 16.6, 1.6, 5.2, c.ink);
  r(16.8, 17, 0.8, 4.4, c.steelL);
  // 冰箱贴与便签
  r(6.4, 16.6, 4, 3, c.ink);
  r(6.9, 17.1, 3, 2, c.goldL);
  r(7.6, 17.5, 1.4, 0.6, c.terra);
  r(8.2, 18.2, 1, 0.5, c.ink3);
  r(11, 19, 2.4, 2.4, c.ink);
  r(11.4, 19.4, 1.6, 1.6, c.terra);
  r(11.8, 19.8, 0.8, 0.8, c.cream);
  r(12.4, 16.2, 1.6, 1.6, c.gold);
  // 底部散热栅与脚
  r(4.5, 28, 13, 1, c.ink);
  r(5, 28.3, 12, 0.4, c.steelD);
  r(4, 29.4, 2.4, 1.6, c.ink);
  r(15.6, 29.4, 2.4, 1.6, c.ink);
});

defineObjectArt('freezer', 22, 31, (r) => {
  const c = ART_C;
  // 白色柜体
  r(2, 1, 18, 30, c.ink);
  r(3, 2, 16, 28, c.cream);
  r(3, 2, 16, 1, c.paper);
  // 玻璃门
  r(4.5, 4, 13, 22, c.ink);
  r(5, 4.5, 12, 21, c.tealD);
  r(5, 4.5, 12, 1, c.teal);
  r(5.5, 6, 11, 18.5, c.sky);
  r(6, 6.6, 10, 17, c.tealL);
  // 层架与冷藏药品
  for (const y of [10, 14.5, 19]) {
    r(6, y, 10, 0.7, c.ink);
    r(6, y + 0.7, 10, 0.5, c.steelL);
  }
  const rows = [
    [7, 7.4, 1.4, 2.4, c.blue], [9, 6.8, 1.6, 3, c.terra], [11.2, 7.6, 1.2, 2.2, c.gold], [13.4, 7, 1.6, 2.8, c.purple],
    [7.2, 11.6, 1.4, 2.6, c.rose], [9.2, 11, 1.4, 3.2, c.green], [11.4, 11.8, 1.2, 2.4, c.gold], [13.2, 11.2, 1.6, 3, c.blue],
    [7, 16, 1.6, 3, c.terra], [9.4, 15.4, 1.2, 3.6, c.paper], [11.2, 16.2, 1.6, 2.8, c.teal], [13.6, 15.6, 1.2, 3.4, c.gold],
  ];
  for (const [x, y, w, h, col] of rows) {
    r(x, y, w, h, c.ink);
    r(x + 0.3, y + 0.3, w - 0.6, h - 0.6, col);
    r(x + 0.3, y + 0.3, w - 0.9, 0.6, c.cream);
  }
  // 玻璃反光
  r(6.4, 7, 1.4, 8, c.white);
  r(8, 7, 0.5, 3, c.white);
  // 门框与把手
  r(5, 5, 0.8, 20, c.paper);
  r(16.4, 10, 1.6, 6, c.ink);
  r(16.8, 10.4, 0.8, 5.2, c.steelL);
  // 医疗十字与底部
  r(9.4, 26.4, 4, 0.9, c.red);
  r(11, 25.4, 0.9, 3, c.red);
  r(5, 28.6, 12, 0.6, c.steelD);
  r(4, 29.4, 2.4, 1.6, c.ink);
  r(15.6, 29.4, 2.4, 1.6, c.ink);
});

defineObjectArt('stove', 29, 22, (r) => {
  const c = ART_C;
  // 灶台后面的防溅板
  r(2, 1, 25, 5, c.ink);
  r(3, 2, 23, 3, c.cream);
  r(3, 2, 23, 1, c.paper);
  for (const x of [8, 14, 20]) r(x, 2, 0.7, 3, c.paperD);
  // 灶面
  r(1, 5, 27, 5, c.ink);
  r(2, 6, 25, 3, c.steelL);
  r(2, 6, 25, 1, c.white);
  // 炉圈
  for (const x of [6, 20]) {
    r(x, 6.4, 6, 1, c.steelD);
    r(x + 0.4, 7, 5.2, 1, c.ink2);
    r(x + 1.4, 6.8, 3.2, 0.5, c.steel);
  }
  // 锅
  r(5, 2, 8, 5, c.ink);
  r(5.6, 2.6, 6.8, 3.6, c.steel);
  r(6.2, 3.2, 5.6, 1, c.steelL);
  r(6, 1.4, 6, 1.2, c.ink);
  r(6.6, 1.6, 4.8, 0.8, c.ink3);
  r(12, 3.2, 2, 1, c.ink);
  // 水壶
  r(19, 2.4, 6, 4.4, c.ink);
  r(19.6, 3, 4.8, 3.2, c.terra);
  r(20.2, 3.4, 3.6, 0.8, c.terraL);
  r(20.4, 1.8, 4, 1, c.ink);
  r(21, 1.9, 2.8, 0.6, c.steelD);
  r(24.6, 3.4, 2, 1, c.ink);
  // 前面板：旋钮与烤箱门
  r(2, 10, 25, 11, c.ink);
  r(3, 11, 23, 9, c.cream);
  for (const x of [5, 10, 15, 20]) {
    r(x, 11.6, 2.4, 2.4, c.ink);
    r(x + 0.4, 12, 1.6, 1.6, c.steelL);
    r(x + 0.9, 12.4, 0.6, 0.8, c.ink2);
  }
  // 烤箱门
  r(4, 14.6, 21, 5, c.ink);
  r(4.6, 15.2, 19.8, 3.8, c.steelD);
  r(6, 15.8, 14, 2.6, c.navy);
  r(7, 16.4, 5, 1, c.orange);
  r(13, 16.6, 4, 0.8, c.terra);
  r(5.4, 14, 18, 1, c.ink);
  r(6, 14.1, 16, 0.6, c.steelL);
  // 底部
  r(3, 20, 23, 1, c.ink);
  r(4, 20.4, 21, 0.6, c.steelD);
  r(4, 21, 20, 0.6, c.cream);
});

defineObjectArt('oven', 29, 22, (r) => {
  const c = ART_C;
  // 顶部台面
  r(1, 5, 27, 4, c.ink);
  r(2, 6, 25, 2, c.steelL);
  r(2, 6, 25, 1, c.white);
  // 台面上的烤盘面包
  r(4, 2, 12, 4, c.ink);
  r(4.6, 2.6, 10.8, 2.6, c.steelD);
  for (const x of [6, 9.4, 12.8]) {
    r(x, 1.4, 2.4, 3, c.ink);
    r(x + 0.4, 1.8, 1.6, 2.2, c.orange);
    r(x + 0.4, 1.8, 1.6, 0.7, c.goldL);
  }
  // 侧面与主体
  r(2, 9, 25, 12, c.ink);
  r(3, 10, 23, 10, c.cream);
  r(3, 10, 23, 1, c.paper);
  // 旋钮
  for (const x of [5, 10, 15, 20]) {
    r(x, 10.6, 2.2, 2.2, c.ink);
    r(x + 0.4, 11, 1.4, 1.4, c.steelL);
    r(x + 0.8, 11.4, 0.6, 0.6, c.ink2);
  }
  // 烤箱门
  r(4, 13.6, 21, 6, c.ink);
  r(4.6, 14.2, 19.8, 4.8, c.steelD);
  r(5.8, 14.8, 17.4, 3.6, c.navy);
  r(6.4, 15.2, 16.2, 2.8, c.orange);
  r(7, 16, 5, 1, c.goldL);
  r(13, 16.4, 6, 0.9, c.terra);
  r(5, 13, 19, 1, c.ink);
  r(5.6, 13.1, 17.8, 0.7, c.steelL);
  // 底部通风与脚
  r(4, 20, 21, 1, c.ink);
  r(5, 20.4, 19, 0.5, c.steelD);
  r(5, 21, 2, 1, c.ink);
  r(22, 21, 2, 1, c.ink);
});

defineObjectArt('floor-lamp', 20, 26, (r) => {
  const c = ART_C;
  // 灯罩
  r(7, 0, 6, 2, c.ink);
  r(5, 1, 10, 2, c.ink);
  r(3, 3, 14, 3, c.ink);
  r(1, 6, 18, 2, c.ink);
  r(8, 0.6, 4, 1, c.goldL);
  r(6, 1.6, 8, 1.2, c.cream);
  r(4, 3.6, 12, 2.2, c.goldL);
  r(2, 6.4, 16, 1.4, c.gold);
  r(6, 3.6, 1, 2.2, c.cream);
  r(9, 3.6, 1, 2.2, c.cream);
  r(13, 3.6, 1, 2.2, c.cream);
  // 灯杆
  r(9, 8, 2, 15, c.ink);
  r(9.4, 9, 1.2, 13, c.steelL);
  r(9.6, 9, 0.4, 13, c.white);
  // 灯座
  r(5, 22, 10, 2, c.ink);
  r(3, 23, 14, 2, c.ink);
  r(6, 22.4, 8, 1, c.woodL);
  r(4, 23.4, 12, 0.8, c.wood);
  r(6, 24.4, 8, 0.8, c.woodD);
  // 拉绳
  r(15, 9, 0.8, 5, c.ink3);
  r(15.2, 14, 1.2, 1.2, c.gold);
});

defineObjectArt('table-lamp', 20, 26, (r) => {
  const c = ART_C;
  // 灯罩
  r(7, 1, 6, 2, c.ink);
  r(5, 2, 10, 2, c.ink);
  r(3, 4, 14, 3, c.ink);
  r(8, 1.6, 4, 1, c.goldL);
  r(6, 2.6, 8, 1.2, c.cream);
  r(4, 4.6, 12, 2.2, c.goldL);
  r(6, 4.6, 1, 2.2, c.cream);
  r(9, 4.6, 1, 2.2, c.cream);
  r(13, 4.6, 1, 2.2, c.cream);
  // 灯杆与底座
  r(9, 7, 2, 8, c.ink);
  r(9.4, 7.4, 1.2, 7.2, c.steelL);
  r(7, 14, 6, 1.6, c.ink);
  r(8, 14.4, 4, 1, c.goldL);
  // 小边桌
  r(1, 16, 18, 3, c.ink);
  r(2, 17, 16, 1.4, c.woodL);
  r(2, 17, 16, 0.6, c.woodP);
  r(3, 19, 2, 7, c.ink);
  r(15, 19, 2, 7, c.ink);
  r(3.4, 20, 1.2, 5, c.woodD);
  r(15.4, 20, 1.2, 5, c.woodD);
  r(5, 21, 10, 1, c.ink);
  r(5, 20.5, 10, 0.9, c.wood);
  // 桌上的书
  r(11, 14.6, 6, 1.4, c.ink);
  r(11.4, 14.9, 5.2, 0.8, c.paper);
  r(12, 14.2, 4, 0.7, c.terra);
});

defineObjectArt('lantern', 22, 26, (r) => {
  const c = ART_C;
  // 木架底座与立柱
  r(2, 23, 18, 2, c.ink);
  r(3, 23.4, 16, 1, c.woodL);
  r(2, 24.6, 3, 1.4, c.ink);
  r(17, 24.6, 3, 1.4, c.ink);
  r(3, 4, 2, 20, c.ink);
  r(3.4, 5, 1.2, 18, c.woodL);
  r(3, 3, 16, 2, c.ink);
  r(3.4, 3.2, 15, 1.2, c.wood);
  // 挂绳与灯
  r(12, 5, 0.8, 2, c.ink);
  r(7, 7, 12, 14, c.ink);
  r(8, 8, 10, 12, c.goldL);
  r(8, 8, 10, 1, c.gold);
  r(8, 19, 10, 1, c.gold);
  for (const y of [10.5, 13, 15.5]) {
    r(8.4, y, 9.2, 0.5, c.orange);
  }
  r(11, 8, 4, 12, c.cream);
  r(12, 9, 2, 10, c.white);
  // 灯顶/灯底
  r(9, 6, 8, 1.4, c.ink);
  r(9.4, 6.2, 7.2, 0.8, c.woodD);
  r(9, 20.4, 8, 1.4, c.ink);
  r(9.4, 20.6, 7.2, 0.8, c.woodD);
  // 流苏
  r(12, 21.4, 0.8, 3, c.terra);
  r(11.2, 23.6, 2.4, 1, c.terraD);
  // 装饰结
  r(8, 7, 2, 2, c.terra);
  r(12, 7, 2, 2, c.terra);
});

defineObjectArt('plant', 23, 29, (r) => {
  const c = ART_C;
  // 花盆
  r(5, 21, 13, 2, c.ink);
  r(4, 22, 15, 2, c.ink);
  r(6, 24, 11, 5, c.ink);
  r(5.4, 21.4, 12.2, 1.2, c.terraL);
  r(4.8, 22.4, 13.4, 1.2, c.terra);
  r(6.6, 24.4, 9.8, 4.2, c.terraD);
  r(7, 24.8, 2, 3.4, c.terra);
  r(9, 26, 6, 0.8, c.paperD);
  r(7, 27.4, 8, 0.8, c.brown);
  // 树干与枝条
  r(10.6, 10, 2, 12, c.ink);
  r(11, 11, 1.2, 11, c.green);
  r(8, 13, 4, 1.6, c.ink);
  r(8, 13.4, 3.6, 0.8, c.leafD);
  r(12, 15, 5, 1.6, c.ink);
  r(12.4, 15.4, 4.2, 0.8, c.leafD);
  // 大叶子（用阶梯矩形近似椭圆；带叶脉）
  const leaf = (x, y, w, h, fill, light, vein = true) => {
    const top = Math.max(1, h * 0.22);
    const bottom = Math.max(1, h * 0.22);
    r(x + 1.2, y, w - 2.4, top + 0.6, c.ink);
    r(x, y + top, w, h - top - bottom, c.ink);
    r(x + 1.2, y + h - bottom - 0.6, w - 2.4, bottom + 0.6, c.ink);
    r(x + 1.8, y + 0.6, w - 3.6, top, fill);
    r(x + 0.6, y + top + 0.6, w - 1.2, h - top - bottom - 0.6, fill);
    r(x + 1.8, y + h - bottom - 0.2, w - 3.6, bottom, fill);
    r(x + 2.4, y + 1.2, Math.max(1, w * 0.28), Math.max(1, h * 0.38), light);
    if (vein) {
      r(x + w / 2 - 0.4, y + 1.6, 0.8, h - 3.2, c.leafD);
      for (const k of [0.3, 0.5, 0.7]) {
        r(x + w * 0.28, y + h * k, w * 0.22, 0.6, c.leafD);
        r(x + w * 0.5, y + h * k + 0.6, w * 0.22, 0.6, c.leafD);
      }
    }
  };
  leaf(5, 3, 8, 9, c.green, c.leafL);
  leaf(12, 5, 8, 8, c.leaf, c.leafL);
  leaf(2, 9, 7, 8, c.forest, c.green);
  leaf(14, 11, 7, 8, c.green, c.leaf);
  leaf(4, 15, 7, 7, c.leaf, c.leafL);
  leaf(11, 16, 7, 6, c.forest, c.green);
  // 小嫩芽
  r(8, 1, 2, 3, c.leafL);
  r(6.6, 0.6, 2.4, 2, c.leaf);
  r(10, 2, 2.4, 2, c.leaf);
  // 垂蔓
  r(4, 20, 1, 4, c.leafD);
  r(3, 23, 2, 2, c.leaf);
  r(18, 20, 1, 5, c.leafD);
  r(18, 24, 2, 2, c.leafL);
});

defineObjectArt('flower-vase', 21, 27, (r) => {
  const c = ART_C;
  // 花瓶
  r(5, 14, 11, 2, c.ink);
  r(3, 16, 15, 8, c.ink);
  r(5, 24, 11, 2, c.ink);
  r(6, 14.6, 9, 1.2, c.sky);
  r(4.4, 16.4, 12.2, 6.8, c.tealL);
  r(5.4, 17, 9.4, 2, c.sky);
  r(6, 19, 8.4, 3.4, c.teal);
  r(6.8, 19.6, 2, 2.6, c.white);
  r(7, 15, 7, 1, c.white);
  r(16, 17, 1, 5, c.tealD);
  r(5, 22, 11, 1, c.gold);
  // 花茎与叶子
  const stem = (x, topY) => { r(x, topY, 1, 18 - topY, c.ink); r(x, topY, 0.6, 18 - topY, c.leafD); };
  stem(6.6, 6); stem(10, 3); stem(14, 7);
  r(3, 11, 4, 1.2, c.leafD); r(2.4, 11.6, 3, 2, c.leaf);
  r(8, 10, 3, 1.2, c.leafD); r(8.4, 10.6, 2.4, 1.8, c.leaf);
  r(14, 12, 5, 1.2, c.leafD); r(15, 12.6, 3, 2, c.leafL);
  r(12, 8, 2.4, 1.4, c.leafD); r(14, 8, 2.4, 1.6, c.leaf);
  // 郁金香花头
  const tulip = (x, y, fill, light) => {
    r(x, y, 4.6, 1, c.ink);
    r(x - 0.6, y + 1, 5.8, 2.2, c.ink);
    r(x, y + 3.2, 4.6, 1.2, c.ink);
    r(x + 0.4, y + 0.6, 1.2, 2, fill);
    r(x + 1.8, y + 0.2, 1.2, 2.4, fill);
    r(x + 3, y + 0.6, 1.2, 2, fill);
    r(x + 0.8, y + 1.2, 1, 2.2, light);
    r(x + 2.2, y + 1.2, 1, 2.4, light);
  };
  tulip(8.4, 2.6, c.rose, c.pink);
  tulip(4.6, 6, c.terra, c.terraL);
  tulip(12.4, 6, c.gold, c.goldL);
  // 花苞/小圆花
  r(14.8, 4, 1.6, 1.6, c.cream);
  r(15.2, 3.4, 0.8, 0.8, c.gold);
  // 瓶口丝带
  r(9, 13.2, 3, 1.2, c.rose);
  r(10.2, 13.9, 1, 2, c.rose);
});

defineObjectArt('fruit-bowl', 26, 26, (r) => {
  const c = ART_C;
  // 编织垫
  r(2, 22, 22, 3, c.ink);
  r(3, 22.4, 20, 1.8, c.cream);
  for (const x of [5, 9, 13, 17, 21]) r(x, 22.4, 0.8, 1.8, c.paperD);
  r(1, 23.4, 24, 1.2, c.ink);
  r(2, 23.6, 22, 0.8, c.woodL);
  // 碗
  r(4, 16, 18, 2, c.ink);
  r(2, 18, 22, 5, c.ink);
  r(4, 23, 18, 1.6, c.ink);
  r(5, 16.6, 16, 1, c.woodL);
  r(3, 18.6, 20, 3.6, c.wood);
  r(3.6, 19, 3, 2.6, c.woodP);
  r(7, 20, 14, 0.8, c.woodD);
  r(5, 22.8, 16, 0.8, c.woodD);
  // 水果：苹果、橙子、香蕉、葡萄
  const apple = (x, y, fill, light) => {
    r(x + 0.8, y, 4.8, 1, c.ink);
    r(x, y + 1, 6.4, 3.6, c.ink);
    r(x + 0.8, y + 4.6, 4.8, 1, c.ink);
    r(x + 1.4, y + 0.6, 4, 1, fill);
    r(x + 0.6, y + 1.6, 5.2, 3.2, fill);
    r(x + 1.6, y + 1.2, 1.6, 1.6, light);
    r(x + 3.2, y - 0.6, 0.8, 1.8, c.brown);
    r(x + 4.4, y - 0.2, 1.8, 1, c.leaf);
  };
  apple(4, 10, c.red, c.terraL);
  apple(14, 9, c.terra, c.goldL);
  // 橙子
  r(10, 11, 7, 6, c.ink);
  r(11, 10.4, 5, 7, c.ink);
  r(11.6, 11, 4, 5.6, c.orange);
  r(12, 11.4, 2, 2, c.goldL);
  r(13.2, 10, 0.8, 1, c.leafD);
  // 香蕉
  r(16, 5, 8, 2, c.ink);
  r(16.4, 4, 6, 2.2, c.ink);
  r(17, 4.4, 5, 1.6, c.goldL);
  r(17.6, 4.8, 3.4, 0.7, c.gold);
  r(22, 5.4, 2, 1.6, c.gold);
  r(23, 5.8, 1, 1.4, c.ink3);
  // 葡萄
  for (const [x, y] of [[4, 7], [6, 6], [8, 7], [5, 9], [7, 9], [6, 11]]) {
    r(x, y, 2.2, 2.2, c.ink);
    r(x + 0.3, y + 0.3, 1.6, 1.6, c.purple);
    r(x + 0.5, y + 0.5, 0.7, 0.7, c.rose);
  }
  // 叶子
  r(9, 4, 2, 2, c.leaf);
  r(11, 3, 2, 2, c.leafL);
});

defineObjectArt('sink', 25, 23, (r) => {
  const c = ART_C;
  // 瓷砖挡水墙
  r(2, 0, 21, 8, c.ink);
  r(3, 1, 19, 6, c.cream);
  r(3, 1, 19, 1, c.paper);
  for (const y of [3, 5]) r(3, y, 19, 0.6, c.paperD);
  for (const x of [8, 14]) r(x, 1, 0.6, 6, c.paperD);
  r(4, 2, 3, 1, c.mint);
  r(15, 4, 3, 1, c.sky);
  // 水龙头
  r(11, 1.4, 2, 6, c.ink);
  r(11.4, 1.8, 1.2, 5.6, c.steelL);
  r(9, 1, 5, 1.4, c.ink);
  r(9.4, 1.2, 4.2, 0.8, c.steelL);
  r(8, 2.2, 1.6, 1.6, c.ink);
  r(16, 2.2, 1.6, 1.6, c.ink);
  r(8.4, 2.6, 0.8, 0.8, c.gold);
  r(16.4, 2.6, 0.8, 0.8, c.gold);
  // 台面
  r(1, 7, 23, 4, c.ink);
  r(2, 8, 21, 2, c.woodL);
  r(2, 8, 21, 1, c.woodP);
  // 水槽
  r(5, 8, 13, 5, c.ink);
  r(5.6, 8.4, 11.8, 4, c.steelL);
  r(7, 9, 9, 2.4, c.sky);
  r(7, 9, 9, 0.8, c.white);
  r(8, 11, 7, 0.8, c.teal);
  r(6, 8.2, 1.4, 3.4, c.steelD);
  // 柜体
  r(2, 11, 21, 10, c.ink);
  r(3, 12, 19, 8, c.cream);
  r(3, 12, 19, 1, c.paper);
  r(3, 12, 2, 8, c.wood);
  r(20, 12, 2, 8, c.wood);
  for (const x of [6, 13]) {
    r(x, 14, 6, 5, c.ink);
    r(x + 0.4, 14.4, 5.2, 4.2, c.woodL);
    r(x + 0.8, 14.8, 4.4, 1.6, c.woodP);
    r(x + 2.4, 16.8, 1.6, 0.8, c.gold);
  }
  r(2, 20.2, 21, 1.8, c.ink);
  r(3, 20.6, 19, 1, c.woodD);
  // 台面小物：肥皂瓶与海绵
  r(19.4, 4.2, 2.4, 3.8, c.ink);
  r(19.8, 4.6, 1.6, 2.8, c.tealL);
  r(20.4, 3.8, 0.8, 1, c.ink);
  r(16, 5.4, 3, 1.8, c.ink);
  r(16.4, 5.6, 2.2, 1.2, c.goldL);
});

defineObjectArt('bathtub', 35, 21, (r) => {
  const c = ART_C;
  // 浴帘杆与右侧束起的浴帘
  r(1, 1, 33, 1.2, c.ink);
  r(1.4, 1.2, 32, 0.6, c.steelL);
  r(28, 2, 0.7, 2, c.ink);
  r(28, 3.6, 0.7, 2, c.ink);
  r(28.6, 2.6, 5, 11, c.ink);
  r(29, 3, 4.2, 10.2, c.tealL);
  for (const x of [30, 31.6, 33.2]) r(x, 3, 0.8, 10.2, c.teal);
  r(29.4, 5, 3.4, 1, c.cream);
  r(29.4, 8, 3.4, 1, c.cream);
  // 水龙头
  r(2, 4, 4, 2, c.ink);
  r(2.4, 4.4, 3.2, 1.2, c.steelL);
  r(1.4, 5.4, 1.4, 2.2, c.ink);
  r(2, 4, 1.4, 1.4, c.ink);
  r(2.4, 3.4, 1, 1.6, c.ink);
  r(2.6, 3.6, 0.6, 1.2, c.gold);
  // 浴缸外形
  r(4, 7, 27, 2, c.ink);
  r(3, 9, 29, 8, c.ink);
  r(5, 17, 25, 1.6, c.ink);
  r(7, 18.6, 21, 1.4, c.ink);
  r(5, 7.6, 25, 1.4, c.white);
  r(4, 9.6, 27, 6.6, c.white);
  r(5.4, 16.2, 24.2, 0.8, c.bone);
  r(6, 9, 23, 2.6, c.sky);
  r(6, 9, 23, 0.7, c.white);
  r(7, 11.4, 21, 0.6, c.tealL);
  // 泡沫
  for (const [x, y] of [[8, 7], [11, 6.2], [14, 7], [17, 6.4], [20, 7], [23, 6.4]]) {
    r(x, y, 3, 2, c.ink);
    r(x + 0.4, y + 0.4, 2.2, 1.2, c.paper);
    r(x + 0.8, y + 0.6, 0.8, 0.6, c.white);
  }
  // 缸脚
  r(6, 19.6, 4, 1.6, c.ink);
  r(25, 19.6, 4, 1.6, c.ink);
  r(6.6, 20, 2.8, 1.2, c.gold);
  r(25.6, 20, 2.8, 1.2, c.gold);
  // 缸沿小鸭
  r(27, 8.4, 3.4, 2.6, c.ink);
  r(27.6, 8.8, 2.2, 1.8, c.goldL);
  r(28.2, 8, 1.4, 1.2, c.gold);
  r(29.4, 9.2, 1, 0.6, c.orange);
});

defineObjectArt('toilet', 22, 26, (r) => {
  const c = ART_C;
  // 水箱
  r(4, 2, 14, 9, c.ink);
  r(4.6, 2.6, 12.8, 7.8, c.paper);
  r(4.6, 2.6, 12.8, 1.4, c.white);
  r(5, 2, 12, 1.4, c.steelL);
  r(10, 3.2, 2.4, 1, c.steel);
  r(5.2, 6, 11.6, 0.7, c.steelL);
  // 马桶盖/座圈
  r(4, 10, 14, 2, c.ink);
  r(4.4, 10.4, 13.2, 1.2, c.white);
  r(5, 12, 12, 2, c.ink);
  r(5.4, 12.4, 11.2, 1.2, c.steelL);
  // 马桶盆
  r(4, 14, 14, 7, c.ink);
  r(4.6, 14.6, 12.8, 5.8, c.paper);
  r(5.4, 15, 11.2, 2, c.white);
  r(6, 17.4, 10, 2.2, c.paperD);
  r(7, 16, 8, 0.7, c.sky);
  // 底座
  r(7, 20, 8, 5, c.ink);
  r(7.6, 20.6, 6.8, 4.2, c.paper);
  r(8, 22, 6, 1, c.paperD);
  r(8.4, 24, 5.2, 0.8, c.steelD);
  // 卷纸架
  r(18, 13, 3, 1.2, c.ink);
  r(18, 14.2, 3, 4, c.ink);
  r(18.6, 14.8, 2, 2.8, c.paper);
  r(19, 15.4, 1, 1.6, c.steelD);
  // 地面小地垫
  r(2, 24, 2, 1, c.teal);
  r(17, 24, 3, 1, c.teal);
});

defineObjectArt('shower', 24, 29, (r) => {
  const c = ART_C;
  // 瓷砖墙
  r(1, 1, 22, 27, c.ink);
  r(2, 2, 20, 20, c.tealL);
  r(2, 2, 20, 1, c.sky);
  for (const y of [5, 9, 13, 17]) r(2, y, 20, 0.6, c.teal);
  for (const x of [6, 10, 14, 18]) r(x, 2, 0.6, 20, c.teal);
  const tiles = [[3, 3, 2, 1.6, c.cream], [7, 6.6, 2, 1.6, c.sky], [11, 10.6, 2, 1.6, c.cream], [15, 14.6, 2, 1.6, c.sky], [3, 14.6, 2, 1.6, c.sky]];
  for (const [x, y, w, h, col] of tiles) r(x, y, w, h, col);
  // 淋浴花洒
  r(15, 2.6, 2, 4, c.ink);
  r(15.4, 3, 1.2, 3.4, c.steelL);
  r(12, 2.4, 6, 1.6, c.ink);
  r(12.4, 2.8, 5.2, 0.8, c.steelL);
  r(12, 4, 6, 1.4, c.ink);
  r(12.6, 4.4, 4.8, 0.8, c.steel);
  // 花洒水滴（静态）
  for (const [x, y] of [[13, 7], [15.6, 8], [14.2, 10], [16.6, 11], [13.6, 13]]) {
    r(x, y, 1, 2, c.sky);
    r(x, y, 1, 0.6, c.white);
  }
  // 左侧浴帘
  r(2, 2.6, 0.7, 2, c.ink);
  r(2, 4.2, 0.7, 2, c.ink);
  r(2, 2.4, 5.4, 20, c.ink);
  r(2.6, 3, 4.4, 19, c.cream);
  for (const x of [3.4, 4.8, 6.2]) r(x, 3, 0.7, 19, c.mint);
  r(2.6, 9, 4.4, 1, c.tealL);
  r(2.6, 15, 4.4, 1, c.tealL);
  // 置物架与瓶子
  r(11, 15, 9, 1.4, c.ink);
  r(11.4, 15.4, 8.2, 0.8, c.steelL);
  for (const [x, col] of [[12, c.terra], [14.4, c.gold], [17, c.rose]]) {
    r(x, 12, 2, 3.2, c.ink);
    r(x + 0.4, 12.4, 1.2, 2.4, col);
    r(x + 0.7, 11.4, 0.6, 0.8, c.ink);
  }
  // 底部淋浴底盘
  r(1, 23, 22, 5, c.ink);
  r(2, 23.6, 20, 3.4, c.paper);
  r(2, 23.6, 20, 1, c.white);
  r(8, 25.2, 8, 0.8, c.steelD);
  r(4, 25, 2, 0.8, c.tealL);
  r(16, 25, 3, 0.8, c.tealL);
});

function drawLaundryMachine(r, opts) {
  const c = ART_C;
  const { body, trim, accent, glass, ring } = opts;
  r(2, 1, 22, 25, c.ink);
  r(3, 2, 20, 23, body);
  r(3, 2, 20, 1, c.white);
  // 控制面板
  r(4, 4, 18, 7, c.ink);
  r(4.4, 4.4, 17.2, 6.2, trim);
  r(5, 5, 5, 2.6, c.ink);
  r(5.4, 5.4, 4.2, 1.8, glass);
  r(6, 5.8, 2.8, 1, c.white);
  for (const [x, col] of [[12, accent], [14.6, c.cream], [17.2, accent]]) {
    r(x, 5, 1.6, 1.6, c.ink);
    r(x + 0.4, 5.4, 0.8, 0.8, col);
  }
  r(10, 4.4, 2, 2.6, c.ink);
  r(10.4, 4.8, 1.2, 1.8, c.cream);
  r(10.8, 5.2, 0.4, 1, c.ink);
  // 滚筒门
  r(7, 9, 12, 1, c.ink);
  r(5, 10, 16, 2, c.ink);
  r(4, 12, 18, 7, c.ink);
  r(5, 19, 16, 2, c.ink);
  r(7, 21, 12, 1, c.ink);
  r(7.4, 9.5, 11.2, 0.8, ring);
  r(5.6, 10.6, 14.8, 1.6, ring);
  r(4.6, 12.2, 16.8, 6.6, ring);
  r(5.6, 18.8, 14.8, 1.6, ring);
  r(7.4, 20.4, 11.2, 0.8, ring);
  r(7, 11, 12, 1.4, glass);
  r(6, 12.4, 14, 5.2, glass);
  r(7, 17.6, 12, 1.4, glass);
  r(6.4, 13, 3, 2, c.white);
  r(12.4, 15.6, 4, 2, c.tealL);
  r(8, 16.6, 2, 1, c.teal);
  // 底部
  r(4, 25, 4, 1, c.ink);
  r(18, 25, 4, 1, c.ink);
  r(4.4, 25.4, 3.2, 0.6, c.ink3);
  r(18.4, 25.4, 3.2, 0.6, c.ink3);
  // 小标
  r(4.6, 23, 4, 1.4, c.ink);
  r(5, 23.3, 3.2, 0.8, accent);
}

defineObjectArt('washer', 26, 27, (r) => {
  drawLaundryMachine(r, { body: ART_C.paper, trim: ART_C.steelL, accent: ART_C.teal, glass: ART_C.sky, ring: ART_C.steelD });
});

defineObjectArt('dryer', 26, 27, (r) => {
  drawLaundryMachine(r, { body: ART_C.cream, trim: ART_C.woodL, accent: ART_C.terra, glass: ART_C.goldL, ring: ART_C.woodD });
});

defineObjectArt('mirror', 20, 26, (r) => {
  const c = ART_C;
  // 拱形木框
  r(7, 1, 6, 1, c.ink);
  r(5, 2, 10, 2, c.ink);
  r(3, 4, 14, 2, c.ink);
  r(2, 6, 16, 10, c.ink);
  r(3, 16, 14, 2, c.ink);
  r(5, 18, 10, 2, c.ink);
  r(7, 20, 6, 2, c.ink);
  r(7.4, 1.6, 5.2, 1, c.woodL);
  r(5.4, 2.6, 9.2, 1.4, c.woodL);
  r(3.4, 4.6, 13.2, 1.4, c.woodL);
  r(2.4, 6.4, 15.2, 9.4, c.wood);
  r(3.4, 16.4, 13.2, 1.2, c.woodD);
  r(5.4, 18.4, 9.2, 1.2, c.woodD);
  // 镜面
  r(4, 6, 12, 2, c.sky);
  r(3.4, 7.6, 13.2, 7.6, c.sky);
  r(4, 15, 11.2, 1.4, c.tealL);
  r(4.6, 8.4, 5, 6, c.tealL);
  r(5.4, 9.2, 2.4, 4.4, c.white);
  r(8.4, 8.4, 1, 5, c.white);
  r(11.4, 7.6, 1.4, 7.2, c.teal);
  r(12.8, 9, 2, 4, c.white);
  // 镜中倒影：窗与盆栽
  r(10, 11, 3.4, 3.4, c.woodL);
  r(10.4, 11.4, 2.6, 2.6, c.sky);
  r(11.4, 11.4, 0.6, 2.6, c.wood);
  r(10.4, 12.4, 2.6, 0.6, c.wood);
  r(5.4, 13, 1.6, 1.6, c.leaf);
  r(6.6, 12.2, 1.2, 1.2, c.leafL);
  // 支架与底座
  r(9, 21, 2, 3, c.ink);
  r(9.4, 21, 1.2, 3, c.wood);
  r(4, 23, 12, 2, c.ink);
  r(4.6, 23.4, 10.8, 1.2, c.woodL);
  r(2, 24.4, 16, 1.4, c.ink);
  r(3, 24.6, 14, 0.8, c.woodD);
});

defineObjectArt('coffee-machine', 23, 25, (r) => {
  const c = ART_C;
  // 顶部杯架与杯子
  r(3, 1, 17, 1.4, c.ink);
  for (const [x, col] of [[5, c.cream], [9, c.terra], [13, c.cream], [17, c.gold]]) {
    r(x, 0, 3, 2.2, c.ink);
    r(x + 0.4, 0.4, 2.2, 1.4, col);
    r(x + 0.4, 0.4, 2.2, 0.5, c.white);
  }
  // 机身
  r(2, 4, 19, 16, c.ink);
  r(3, 5, 17, 14, c.cream);
  r(3, 5, 17, 2, c.steelL);
  r(3, 5, 17, 0.7, c.white);
  r(18.6, 6, 1.4, 13, c.steel);
  // 上部控制面板
  r(5, 7, 11, 7, c.ink);
  r(5.6, 7.6, 9.8, 5.8, c.steelD);
  r(6.2, 8.2, 8.6, 4.6, c.cream);
  // 圆形压力表
  r(7, 8.6, 4, 4, c.ink);
  r(7.4, 9, 3.2, 3.2, c.steelL);
  r(8.2, 9.4, 1.6, 1.6, c.cream);
  r(8.8, 9.8, 0.4, 1, c.red);
  // 按键与指示灯
  for (const [x, col] of [[12.4, c.teal], [14, c.gold], [15.6, c.terra]]) {
    r(x, 9, 1.2, 1.2, c.ink);
    r(x + 0.3, 9.3, 0.6, 0.6, col);
  }
  r(12.4, 11, 4.2, 1.2, c.ink);
  r(12.8, 11.2, 3.4, 0.8, c.steelL);
  // 冲煮头与手柄
  r(7, 14, 8, 2, c.ink);
  r(7.4, 14.4, 7.2, 1.2, c.steelD);
  r(8, 15.6, 6, 2, c.ink);
  r(8.4, 15.8, 5.2, 1.6, c.steelL);
  r(5.4, 16.4, 5, 1.6, c.ink);
  r(5.8, 16.8, 4.2, 0.8, c.wood);
  r(4.8, 16.2, 1.4, 2, c.ink);
  // 蒸汽棒
  r(19.4, 10, 1.2, 7, c.ink);
  r(19.7, 10.4, 0.6, 6.2, c.steelL);
  r(19.8, 17, 1.4, 1.8, c.ink);
  // 接水盘与咖啡杯
  r(4, 19, 14, 3, c.ink);
  r(4.4, 19.4, 13.2, 2.2, c.steelL);
  for (const x of [5.4, 7.4, 9.4, 11.4, 13.4, 15.4]) r(x, 19.6, 0.8, 1.8, c.steelD);
  r(9, 16.8, 4.6, 2.8, c.ink);
  r(9.4, 17.2, 3.8, 2, c.cream);
  r(9.4, 17.2, 3.8, 0.6, c.white);
  r(13, 17.6, 1.4, 1.4, c.ink);
  r(13.2, 17.8, 0.8, 1, c.cream);
  // 小咖啡豆
  r(5, 21.6, 1.2, 0.8, c.brown);
  r(8, 22, 1.4, 0.8, c.brown);
  r(13, 21.8, 1.2, 0.8, c.brown);
});

defineObjectArt('cake-case', 21, 21, (r) => {
  const c = ART_C;
  // 玻璃展示柜外框
  r(2, 2, 17, 14, c.ink);
  r(3, 3, 15, 12, c.cream);
  r(4, 4, 13, 10, c.sky);
  r(4, 4, 13, 1, c.white);
  // 蛋糕：转盘、蛋糕体、奶油、樱桃
  r(5, 13, 11, 1.2, c.ink);
  r(5.4, 13.4, 10.2, 0.6, c.gold);
  r(6, 8.6, 9, 4.6, c.ink);
  r(6.5, 9, 8, 3.8, c.paper);
  r(6.5, 11.4, 8, 1.4, c.cream);
  r(7, 8.6, 7, 1.4, c.terra);
  r(7, 8.6, 7, 0.6, c.terraL);
  for (const x of [7.4, 9.4, 11.4]) r(x, 8.2, 0.7, 1.4, c.paper);
  r(9.4, 6.6, 2, 2.2, c.ink);
  r(9.8, 6.8, 1.2, 1.6, c.red);
  r(10.2, 6, 0.8, 1, c.leafD);
  r(12.4, 12.4, 2.4, 0.8, c.rose);
  // 小纸杯蛋糕
  r(3.2, 12, 2.6, 2.4, c.ink);
  r(3.6, 12.4, 1.8, 1.8, c.goldL);
  r(3.8, 11.4, 1.6, 1.2, c.cream);
  // 玻璃反光
  r(5, 4.6, 3, 1, c.white);
  r(5, 6, 0.8, 3, c.white);
  r(15, 5, 0.8, 6, c.white);
  // 木底座
  r(1, 16, 19, 4, c.ink);
  r(2, 16.6, 17, 2.6, c.wood);
  r(2, 16.6, 17, 0.8, c.woodL);
  r(3, 18, 4, 1.2, c.ink);
  r(7, 18, 4, 1.2, c.ink);
  r(11, 18, 4, 1.2, c.ink);
  r(15, 18, 4, 1.2, c.ink);
  r(2, 19.6, 17, 0.7, c.woodD);
  r(2, 20.4, 2.4, 0.6, c.ink);
  r(16.6, 20.4, 2.4, 0.6, c.ink);
  // 顶部小价签
  r(8, 0, 6, 2, c.ink);
  r(8.4, 0.4, 5.2, 1.2, c.paper);
  r(9, 0.8, 3, 0.5, c.terra);
});

defineObjectArt('shelf-rack', 24, 26, (r) => {
  const c = ART_C;
  // 侧板与顶板
  r(2, 1, 20, 2, c.ink);
  r(2.4, 1.2, 19.2, 1.2, c.woodL);
  r(2, 3, 2, 21, c.ink);
  r(20, 3, 2, 21, c.ink);
  r(2.4, 3.4, 1.2, 20, c.wood);
  r(20.4, 3.4, 1.2, 20, c.wood);
  r(4, 3, 16, 21, c.cream);
  r(4, 3, 16, 0.8, c.paperD);
  // 三层隔板
  for (const y of [9, 16, 23]) {
    r(3.6, y, 16.8, 1.2, c.ink);
    r(4, y + 0.2, 16, 0.8, c.woodL);
    r(4, y + 1, 16, 0.6, c.woodD);
  }
  // 罐子、盒子、瓶子
  const jar = (x, baseY, w, h, col) => {
    r(x, baseY - h, w, h, c.ink);
    r(x + 0.3, baseY - h + 0.3, w - 0.6, h - 0.6, col);
    r(x + 0.3, baseY - h + 0.3, w - 0.9, 0.7, c.white);
    r(x + 0.5, baseY - h - 0.8, w - 1, 1, c.ink);
    r(x + 0.4, baseY - h - 0.6, w - 1.6, 0.5, c.woodL);
  };
  jar(5, 9, 3.2, 4, c.terra);
  jar(9, 9, 2.8, 3.4, c.gold);
  jar(13, 9, 3.4, 4, c.teal);
  jar(17.4, 9, 2.4, 3, c.rose);
  // 中层：纸盒 + 罐
  r(5, 11, 5, 4.6, c.ink);
  r(5.4, 11.4, 4.2, 3.8, c.paper);
  r(5.4, 11.4, 4.2, 1, c.terra);
  r(5.8, 13, 2.8, 0.7, c.ink3);
  r(7, 14.4, 1.6, 0.7, c.ink3);
  jar(11.4, 16, 3.2, 3.6, c.mint);
  jar(15.6, 16, 3.8, 4.2, c.gold);
  // 下层：大罐与瓶子
  r(5, 18, 4, 4.6, c.ink);
  r(5.4, 18.4, 3.2, 3.8, c.cream);
  r(5.4, 18.4, 3.2, 1, c.woodL);
  r(6, 20, 2, 0.8, c.ink3);
  jar(10.4, 22.5, 3, 3.4, c.teal);
  jar(15, 23, 2.8, 3.6, c.terra);
  jar(18.4, 22.5, 2, 2.6, c.purple);
  // 底部支架
  r(2, 24, 20, 2, c.ink);
  r(3, 24.4, 18, 1, c.woodD);
  r(4, 25.4, 3, 0.6, c.ink);
  r(17, 25.4, 3, 0.6, c.ink);
  // 右侧小挂牌
  r(20.4, 12, 2.2, 4.6, c.ink);
  r(20.8, 12.4, 1.4, 3.8, c.goldL);
  r(21, 13.2, 1, 0.7, c.terra);
  r(21, 14.6, 1, 0.7, c.terra);
});

defineObjectArt('crate', 24, 26, (r) => {
  const c = ART_C;
  // 后箱壁
  r(3, 8, 18, 9, c.ink);
  r(4, 9, 16, 7, c.wood);
  r(4, 9, 16, 1, c.woodL);
  r(4, 12, 16, 0.6, c.woodD);
  // 麻袋与咖啡豆
  r(5, 4, 10, 6, c.ink);
  r(5.6, 4.6, 8.8, 5, c.bone);
  r(6.2, 5.2, 7.6, 1, c.cream);
  r(7, 7, 6, 0.8, c.rose);
  r(7, 8, 6, 0.8, c.rose);
  r(8, 3, 4, 1.4, c.ink);
  r(8.4, 3.2, 3.2, 0.9, c.bone);
  // 咖啡豆
  const bean = (x, y) => {
    r(x, y, 2, 1.4, c.ink);
    r(x + 0.3, y + 0.2, 1.4, 1, c.brown);
    r(x + 0.8, y + 0.2, 0.4, 1, c.woodD);
  };
  bean(15, 6); bean(17.4, 7); bean(16.2, 8.4); bean(18.2, 5); bean(14.2, 8.6);
  // 小木铲
  r(19, 4, 1.4, 5, c.ink);
  r(19.3, 4.2, 0.8, 4.6, c.woodL);
  r(18, 8, 3.4, 2, c.ink);
  r(18.4, 8.4, 2.6, 1.2, c.wood);
  // 前箱板
  r(2, 14, 20, 10, c.ink);
  r(3, 15, 18, 8, c.wood);
  r(3, 15, 18, 1, c.woodL);
  r(3, 17.4, 18, 0.7, c.woodD);
  r(3, 20, 18, 0.7, c.woodD);
  r(2, 14, 2, 10, c.ink);
  r(20, 14, 2, 10, c.ink);
  r(2.4, 14.4, 1.2, 9.2, c.woodD);
  r(20.4, 14.4, 1.2, 9.2, c.woodD);
  for (const x of [4, 7, 10, 13, 16, 19]) {
    r(x, 15.4, 0.7, 8, c.ink2);
    r(x + 0.7, 15.4, 0.6, 8, c.woodL);
  }
  r(7, 18.2, 4, 2.6, c.ink);
  r(7.4, 18.6, 3.2, 1.8, c.paper);
  r(8, 19, 2, 1, c.terra);
  r(16.4, 18.2, 2.8, 2.6, c.ink);
  r(16.8, 18.6, 2, 1.8, c.paper);
  r(17.2, 19, 1.2, 1, c.teal);
  // 底部与脚
  r(2, 23.6, 20, 1.4, c.ink);
  r(3, 24.2, 3, 1.4, c.ink);
  r(18, 24.2, 3, 1.4, c.ink);
});

defineObjectArt('notice-board', 24, 22, (r) => {
  const c = ART_C;
  // 木框软木板
  r(1, 1, 22, 17, c.ink);
  r(2, 2, 20, 15, c.wood);
  r(2, 2, 20, 1, c.woodL);
  r(3, 3, 18, 13, c.bone);
  // 软木纹理
  for (const [x, y] of [[4, 4], [8, 5], [14, 4], [18, 6], [6, 8], [11, 7], [16, 9], [4, 11], [9, 12], [15, 12], [19, 14], [7, 14]]) {
    r(x, y, 0.8, 0.8, c.paperD);
  }
  // 各种便签/海报
  r(4, 4, 6, 6, c.ink);
  r(4.4, 4.4, 5.2, 5.2, c.paper);
  r(5, 5.4, 4, 0.8, c.ink3);
  r(5, 6.8, 3, 0.7, c.terra);
  r(5, 8, 2.2, 0.7, c.ink3);
  r(11, 4, 7, 5, c.ink);
  r(11.4, 4.4, 6.2, 4.2, c.goldL);
  r(12, 5, 5, 1, c.terra);
  r(12, 6.4, 3.6, 0.7, c.ink3);
  r(12, 7.6, 2.4, 0.7, c.ink3);
  r(5, 11, 7, 4, c.ink);
  r(5.4, 11.4, 6.2, 3.2, c.mint);
  r(6, 12.2, 4.6, 0.7, c.forest);
  r(6, 13.4, 3, 0.7, c.ink3);
  r(14, 10, 5, 5, c.ink);
  r(14.4, 10.4, 4.2, 4.2, c.rose);
  r(15, 11.2, 3, 0.8, c.white);
  r(15, 12.6, 2, 0.7, c.white);
  // 图钉
  for (const [x, y, col] of [[6, 4.2, c.terra], [13, 4.2, c.teal], [7, 11.2, c.gold], [16, 10.2, c.terra]]) {
    r(x, y, 1.6, 1.6, c.ink);
    r(x + 0.3, y + 0.3, 1, 1, col);
  }
  // 粉笔/笔槽
  r(4, 18, 16, 1.8, c.ink);
  r(5, 18.4, 14, 1, c.woodD);
  r(8, 17.6, 4, 1, c.cream);
  r(13, 17.6, 3, 1, c.terra);
  // 支架与脚
  r(4, 19.8, 2, 2.4, c.ink);
  r(18, 19.8, 2, 2.4, c.ink);
  r(2, 21, 20, 1, c.ink);
  r(3, 21.2, 18, 0.6, c.woodD);
});

defineObjectArt('shoe-rack', 21, 20, (r) => {
  const c = ART_C;
  // 顶部小盆栽
  r(15, 0, 2, 3, c.leaf);
  r(17, 1, 2, 2, c.leafL);
  r(14.4, 1.4, 2, 2, c.green);
  r(15.4, 2.6, 3.4, 1.4, c.ink);
  r(15.8, 2.8, 2.6, 1, c.terra);
  // 木架
  r(1, 4, 19, 2, c.ink);
  r(2, 4.4, 17, 1.2, c.woodL);
  r(2, 6, 2, 13, c.ink);
  r(17, 6, 2, 13, c.ink);
  r(2.4, 6.4, 1.2, 12.2, c.wood);
  r(17.4, 6.4, 1.2, 12.2, c.wood);
  r(3, 8, 15, 9, c.cream);
  r(4, 12.4, 13, 2, c.ink);
  r(4, 12.8, 13, 1, c.wood);
  // 上层鞋
  const shoe = (x, y, col, accent) => {
    r(x, y, 5.6, 2.6, c.ink);
    r(x + 0.4, y + 0.4, 4.8, 1.8, col);
    r(x + 0.4, y + 0.4, 4.8, 0.7, c.white);
    r(x + 3.2, y + 1.2, 2, 1, accent);
    r(x + 0.4, y + 0.4, 1.4, 0.5, c.cream);
  };
  shoe(4, 9.4, c.teal, c.paper);
  shoe(10.6, 9.4, c.terra, c.goldL);
  shoe(4, 15, c.gold, c.paper);
  shoe(10.6, 15, c.rose, c.paper);
  // 鞋头
  r(6, 10.6, 1.2, 0.8, c.ink2);
  r(12.6, 10.6, 1.2, 0.8, c.ink2);
  r(6, 16.2, 1.2, 0.8, c.ink2);
  r(12.6, 16.2, 1.2, 0.8, c.ink2);
  // 底部
  r(2, 18, 17, 1.4, c.ink);
  r(3, 18.4, 15, 0.7, c.woodD);
  r(3, 19.2, 2, 0.8, c.ink);
  r(16, 19.2, 2, 0.8, c.ink);
});

defineObjectArt('umbrella-stand', 22, 26, (r) => {
  const c = ART_C;
  // 三把伞：伞面收拢、伞柄
  const umbrella = (x, topY, bodyCol, stripeCol, lean = 0) => {
    // 伞柄
    r(x + 1.2 + lean * 2, topY, 0.9, 2.4, c.ink);
    r(x + 1.2 + lean * 2, topY, 0.5, 2, c.steelL);
    r(x + 0.6 + lean * 2, topY - 0.2, 2.2, 0.8, c.ink);
    // 伞面
    r(x + 0.8, topY + 2.2, 2.2, 2, c.ink);
    r(x + 0.4, topY + 4.2, 3.4, 8, c.ink);
    r(x + 0.8, topY + 2.6, 1.8, 1.6, bodyCol);
    r(x + 0.8, topY + 4.4, 2.6, 7.4, bodyCol);
    r(x + 0.8, topY + 3.4, 2.6, 0.8, stripeCol);
    r(x + 0.8, topY + 7.4, 2.6, 0.8, stripeCol);
    r(x + 1.4, topY + 4.4, 0.6, 7.4, c.white);
  };
  umbrella(3, 5, c.teal, c.cream, 0);
  umbrella(8.4, 2.4, c.terra, c.goldL, 0);
  umbrella(13.8, 4.6, c.gold, c.terra, 0);
  // 伞架
  r(3, 14, 15, 10, c.ink);
  r(4, 15, 13, 8, c.tealD);
  r(4, 15, 13, 2, c.teal);
  r(4.4, 15.4, 12.2, 1.2, c.tealL);
  for (const x of [5, 8, 11, 14]) r(x, 17, 0.8, 6, c.tealD);
  r(3, 14, 15, 1.6, c.ink);
  r(3.4, 14.4, 14.2, 0.8, c.steelL);
  r(3, 22, 15, 1.4, c.ink);
  r(4, 22.4, 13, 0.8, c.woodD);
  // 接水盘与小水渍
  r(2, 23.4, 17, 2, c.ink);
  r(3, 23.8, 15, 1, c.steelL);
  r(2.4, 24.6, 3, 0.8, c.sky);
  r(17, 24.4, 2.4, 0.8, c.sky);
  // 小伞标签
  r(11, 18.6, 3.2, 2.4, c.ink);
  r(11.4, 19, 2.4, 1.6, c.cream);
  r(11.8, 19.4, 1.6, 0.6, c.terra);
});

defineObjectArt('grinder', 22, 22, (r) => {
  const c = ART_C;
  // 豆仓
  r(6, 1, 8, 1, c.ink);
  r(5, 2, 10, 1.4, c.ink);
  r(5.4, 3, 9.2, 6, c.ink);
  r(6, 3.4, 8, 5.2, c.woodD);
  r(6.4, 3.8, 7.2, 1.2, c.wood);
  // 仓里的咖啡豆
  for (const [x, y] of [[7, 5], [9.4, 5.4], [11.4, 5], [8, 6.6], [10.4, 6.8], [12, 6.4]]) {
    r(x, y, 1.6, 1.2, c.brown);
    r(x + 0.4, y + 0.2, 0.8, 0.8, c.woodL);
  }
  // 机颈与摇柄
  r(8, 8.4, 5, 2.4, c.ink);
  r(8.4, 8.8, 4.2, 1.6, c.steelL);
  r(15, 3, 4.4, 1.4, c.ink);
  r(15.4, 3.4, 3.6, 0.6, c.steelL);
  r(18.4, 3.4, 2, 4, c.ink);
  r(18.8, 3.8, 1.2, 3.2, c.woodL);
  // 机身
  r(3, 10, 16, 10, c.ink);
  r(4, 11, 14, 8, c.cream);
  r(4, 11, 14, 2, c.woodL);
  r(4, 11, 14, 0.8, c.woodP);
  r(5, 14, 11, 3.4, c.ink);
  r(5.4, 14.4, 10.2, 2.6, c.wood);
  r(6, 15, 3, 0.8, c.woodP);
  r(6, 16.2, 5, 0.7, c.woodS);
  r(15, 14.6, 1.6, 2.2, c.ink);
  r(15.3, 14.9, 1, 1.6, c.gold);
  // 出粉口与接粉盒
  r(7, 18.4, 8, 2, c.ink);
  r(7.4, 18.8, 7.2, 1.2, c.steelD);
  r(8.4, 19.4, 5, 2.2, c.ink);
  r(8.8, 19.7, 4.2, 1.4, c.woodD);
  r(9.4, 20, 3, 0.6, c.brown);
  // 底座脚
  r(4, 21, 3, 1, c.ink);
  r(15, 21, 3, 1, c.ink);
});

defineObjectArt('mixer', 22, 26, (r) => {
  const c = ART_C;
  // 底座
  r(2, 20, 18, 4, c.ink);
  r(3, 20.4, 16, 2.6, c.cream);
  r(3, 20.4, 16, 0.8, c.white);
  r(4, 23, 3, 1.6, c.ink);
  r(15, 23, 3, 1.6, c.ink);
  // 支架臂
  r(15, 7, 3, 14, c.ink);
  r(15.4, 7.6, 2.2, 13, c.cream);
  r(15.4, 7.6, 0.7, 13, c.white);
  // 搅拌碗
  r(4, 13, 12, 3, c.ink);
  r(2.6, 15, 14.8, 6, c.ink);
  r(5, 20.2, 10, 1.6, c.ink);
  r(4.4, 13.6, 11.2, 2, c.steelL);
  r(3.4, 15.6, 13.2, 4.6, c.steelL);
  r(4.4, 16, 3, 3.6, c.white);
  r(6, 19, 8, 0.8, c.steel);
  r(8, 14.4, 4, 0.8, c.goldL);
  // 搅拌头
  r(8, 5, 11, 8, c.ink);
  r(9, 6, 9, 6, c.terra);
  r(9, 6, 9, 1.4, c.terraL);
  r(11, 9, 4, 3, c.ink);
  r(11.6, 9.4, 2.8, 2.2, c.cream);
  r(9.6, 8, 1.4, 1.4, c.gold);
  // 搅拌桨
  r(12, 12, 2, 6, c.ink);
  r(12.4, 12.4, 1.2, 5.4, c.steelL);
  r(11, 16.4, 4, 2, c.ink);
  r(11.6, 16.8, 2.8, 1.2, c.steelL);
  // 碗中面糊与飞溅
  r(6, 13.4, 7, 1, c.cream);
  r(5, 14, 2, 1, c.cream);
  r(13, 13, 1.6, 1, c.goldL);
  // 台面
  r(1, 24, 20, 2, c.ink);
  r(2, 24.4, 18, 1, c.wood);
});

defineObjectArt('water-dispenser', 24, 22, (r) => {
  const c = ART_C;
  // 水桶
  r(7, 0, 10, 1.4, c.ink);
  r(6, 1.4, 12, 1.6, c.ink);
  r(5, 3, 14, 8, c.ink);
  r(6, 3.4, 12, 6.8, c.sky);
  r(6.6, 4, 10.8, 1, c.white);
  r(7, 5.4, 2, 3.6, c.white);
  r(6, 7.4, 12, 2.4, c.tealL);
  r(8, 8.8, 8, 0.8, c.white);
  r(11, 2.4, 2, 6, c.blue);
  r(10.4, 2.4, 3.2, 1, c.ink);
  // 机身
  r(3, 10, 18, 11, c.ink);
  r(4, 11, 16, 9, c.cream);
  r(4, 11, 16, 1.4, c.white);
  r(4, 11, 16, 0.6, c.paper);
  // 接水区
  r(6, 12, 10, 6, c.ink);
  r(6.6, 12.4, 8.8, 5.2, c.steelD);
  r(7.4, 13, 7.2, 1.6, c.paper);
  r(7.4, 13, 7.2, 0.6, c.white);
  // 两个水龙头
  r(7, 13.4, 2.2, 2.2, c.ink);
  r(7.4, 13.8, 1.4, 1.4, c.sky);
  r(10.6, 13.4, 2.2, 2.2, c.ink);
  r(11, 13.8, 1.4, 1.4, c.terra);
  r(6.6, 15.6, 3, 1.4, c.ink);
  r(10.2, 15.6, 3, 1.4, c.ink);
  // 接水盘
  r(6.6, 17, 8.8, 1.4, c.ink);
  r(7.2, 17.2, 7.6, 0.8, c.steelL);
  r(8, 15.4, 6, 0.8, c.steelL);
  // 旁边的杯子
  r(16, 12, 2.6, 3.4, c.ink);
  r(16.4, 12.4, 1.8, 2.6, c.paper);
  r(16.4, 12.4, 1.8, 0.7, c.terraL);
  // 底部与脚
  r(4, 20, 16, 1.2, c.ink);
  r(5, 21, 3, 1, c.ink);
  r(16, 21, 3, 1, c.ink);
});

defineObjectArt('medical-kit', 26, 24, (r) => {
  const c = ART_C;
  // 托盘
  r(2, 11, 22, 9, c.ink);
  r(3, 12, 20, 7, c.steelL);
  r(3, 12, 20, 1.4, c.white);
  r(4, 18.4, 18, 1, c.steel);
  r(2, 11, 3, 2, c.ink);
  r(21, 11, 3, 2, c.ink);
  // 白色垫布
  r(4, 12.4, 18, 3, c.paper);
  r(4, 15, 18, 0.6, c.paperD);
  // 听诊器：耳管与胶管
  r(5, 2, 1.2, 3, c.ink);
  r(8, 2, 1.2, 3, c.ink);
  r(5.4, 4.6, 3.6, 1.2, c.ink);
  r(5.8, 5, 2.4, 0.7, c.steelL);
  r(6.4, 5.8, 1, 2, c.ink);
  r(6.4, 7.2, 4, 0.8, c.ink);
  r(9.4, 7.2, 0.8, 2.6, c.ink);
  r(9.4, 9.4, 1, 2, c.ink);
  r(8.4, 9.4, 2.6, 2.4, c.gold);
  r(9, 9.8, 1.4, 1.4, c.goldL);
  // 血压计袖带
  r(13, 3, 9, 7, c.ink);
  r(13.6, 3.6, 7.8, 5.8, c.blue);
  r(14.2, 4.2, 6.6, 1.4, c.sky);
  r(14.4, 6.4, 3.4, 0.7, c.navy);
  r(15, 7.4, 2.4, 0.7, c.navy);
  // 压力表
  r(16, 8.4, 5, 4, c.ink);
  r(16.4, 8.8, 4.2, 3.2, c.steelL);
  r(17.2, 9.2, 2.6, 2.4, c.cream);
  r(18.1, 9.6, 0.6, 1.6, c.red);
  // 胶球
  r(21, 8.6, 2.4, 3.4, c.ink);
  r(21.4, 9, 1.6, 2.6, c.terra);
  r(21.4, 9, 1, 1, c.terraL);
  // 小药瓶与体温计
  r(6, 13.4, 2, 3, c.ink);
  r(6.4, 13.8, 1.2, 2.2, c.tealL);
  r(8.6, 13.4, 2.2, 3, c.ink);
  r(9, 13.8, 1.4, 2.2, c.goldL);
  r(4.2, 16.4, 7, 0.7, c.steelL);
  r(11, 16.2, 3, 1.2, c.ink);
  r(11.3, 16.5, 2.4, 0.6, c.cream);
  // 医疗小十字
  r(18, 14, 3, 1, c.red);
  r(19, 13, 1, 3, c.red);
});

defineObjectArt('iv-stand', 22, 22, (r) => {
  const c = ART_C;
  // 底座与轮子
  r(5, 19, 12, 1.4, c.ink);
  r(6, 19.4, 10, 0.8, c.steelL);
  for (const [x, y] of [[4, 20], [16.6, 20], [8, 21], [13, 21]]) {
    r(x, y, 2.2, 1.6, c.ink);
    r(x + 0.4, y + 0.4, 1.4, 0.8, c.steelL);
  }
  // 立杆
  r(10.4, 3, 1.6, 17, c.ink);
  r(10.8, 3, 0.8, 17, c.steelL);
  r(7, 3, 7, 1.2, c.ink);
  r(7.4, 3.2, 6.2, 0.6, c.steelL);
  // 输液袋
  r(4, 4, 6, 9, c.ink);
  r(4.6, 4.6, 4.8, 7.8, c.paper);
  r(4.6, 4.6, 4.8, 1.2, c.sky);
  r(5, 6, 4, 5.4, c.sky);
  r(5.4, 6.4, 1.4, 3.6, c.white);
  r(5.4, 11.4, 3.2, 0.7, c.tealL);
  r(6, 3.2, 2, 1.2, c.ink);
  r(6.4, 3.4, 1.2, 0.8, c.steelL);
  // 输液管
  r(7, 13, 0.8, 3, c.ink);
  r(7, 15.4, 3, 0.8, c.ink);
  r(9.6, 15.4, 0.8, 2.4, c.ink);
  r(10, 17.4, 2.4, 0.8, c.ink);
  r(12.2, 16.6, 0.8, 2.2, c.ink);
  r(9.8, 17, 1, 1, c.tealL);
  // 调节夹
  r(8, 21.2, 4, 0.8, c.sky);
});

defineObjectArt('medicine-cabinet', 24, 24, (r) => {
  const c = ART_C;
  // 柜体
  r(1, 2, 22, 20, c.ink);
  r(2, 3, 20, 18, c.cream);
  r(2, 3, 20, 1.2, c.white);
  // 顶部门头与红十字
  r(2, 2, 20, 3.4, c.ink);
  r(2.6, 2.4, 18.8, 2.2, c.teal);
  r(2.6, 2.4, 18.8, 0.7, c.tealL);
  r(10, 2.4, 4, 1, c.red);
  r(11.5, 1.8, 1, 2.4, c.red);
  // 玻璃门与药瓶
  for (const x of [3.4, 12.4]) {
    r(x, 6, 8.2, 10, c.ink);
    r(x + 0.4, 6.4, 7.4, 9.2, c.sky);
    r(x + 0.4, 6.4, 7.4, 0.8, c.tealL);
  }
  for (const y of [9, 12.4]) {
    r(4, y, 16, 0.6, c.ink);
    r(4, y + 0.6, 16, 0.4, c.steelL);
  }
  const bottle = (x, baseY, w, h, col) => {
    r(x, baseY - h, w, h, c.ink);
    r(x + 0.3, baseY - h + 0.4, w - 0.6, h - 0.6, col);
    r(x + 0.3, baseY - h + 0.4, w - 0.8, 0.6, c.cream);
    r(x + 0.4, baseY - h - 0.6, w - 0.8, 0.8, c.ink);
  };
  bottle(5, 9, 2.4, 3, c.terra);
  bottle(8, 9, 2.2, 3.4, c.gold);
  bottle(13.4, 9, 2.4, 3.2, c.teal);
  bottle(16.4, 9, 2.6, 3, c.blue);
  bottle(5, 12.4, 2.6, 3.4, c.gold);
  bottle(8.2, 12.4, 2.2, 3, c.rose);
  bottle(13.6, 12.4, 2.2, 3.6, c.purple);
  bottle(16.4, 12.4, 2.4, 3, c.terra);
  // 玻璃反光
  r(4, 6.8, 1.4, 3, c.white);
  r(13, 6.8, 1.2, 2.4, c.white);
  // 下抽屉
  r(4, 17, 7, 2.8, c.ink);
  r(12.8, 17, 7, 2.8, c.ink);
  r(4.4, 17.4, 6.2, 2, c.woodL);
  r(13.2, 17.4, 6.2, 2, c.woodL);
  r(7, 18, 1.2, 0.7, c.gold);
  r(15.8, 18, 1.2, 0.7, c.gold);
  // 脚
  r(2, 20.4, 2.4, 1.4, c.ink);
  r(19.6, 20.4, 2.4, 1.4, c.ink);
});

defineObjectArt('lab-bench', 24, 24, (r) => {
  const c = ART_C;
  // 台面
  r(1, 6, 22, 4, c.ink);
  r(2, 7, 20, 2, c.steelL);
  r(2, 7, 20, 0.8, c.white);
  r(2, 9, 20, 0.8, c.steel);
  // 柜体
  r(2, 10, 20, 11, c.ink);
  r(3, 11, 18, 9, c.cream);
  r(3, 11, 18, 0.8, c.paper);
  r(3, 11, 2, 9, c.wood);
  r(19, 11, 2, 9, c.wood);
  // 抽屉与柜门
  for (const y of [12, 15.6]) {
    r(6, y, 12, 2.8, c.ink);
    r(6.4, y + 0.4, 11.2, 2, c.woodL);
    r(11.4, y + 1.2, 2.4, 0.7, c.gold);
  }
  r(6, 19, 5, 2.6, c.ink);
  r(13, 19, 5, 2.6, c.ink);
  r(6.4, 19.4, 4.2, 1.8, c.cream);
  r(13.4, 19.4, 4.2, 1.8, c.cream);
  r(8.2, 19.8, 1.2, 0.8, c.steelD);
  // 台面器具：研钵、天平、药瓶
  r(4, 3, 5, 4, c.ink);
  r(4.6, 3.6, 3.8, 2.4, c.steelL);
  r(5.2, 3, 2.6, 1.2, c.steel);
  r(8.6, 4, 2, 2.6, c.ink);
  r(9, 4.4, 1.2, 1.8, c.steelL);
  // 天平
  r(12, 4, 1.2, 3.4, c.ink);
  r(10, 7, 5.4, 1, c.ink);
  r(10, 5.2, 2, 1.8, c.ink);
  r(13.4, 5.2, 2, 1.8, c.ink);
  r(10.4, 5.6, 1.2, 1, c.goldL);
  r(13.8, 5.6, 1.2, 1, c.goldL);
  r(11.2, 3, 2.8, 1, c.ink);
  // 药瓶
  r(18, 2.6, 2.4, 4.4, c.ink);
  r(18.4, 3, 1.6, 3.6, c.tealL);
  r(18.4, 3, 1.6, 0.8, c.cream);
  r(19, 1.8, 1.2, 1, c.ink);
  // 标签
  r(4.4, 10, 15.2, 1.4, c.ink);
  r(5, 10.2, 6, 0.8, c.tealL);
  // 脚
  r(2, 21.4, 3, 1.4, c.ink);
  r(19, 21.4, 3, 1.4, c.ink);
});

// —— 图书馆 / 教室 / 舞台 / 健身房 ——
defineObjectArt('ladder', 26, 26, (r) => {
  const c = ART_C;
  // 顶部扶手
  r(7, 1, 4, 2, c.ink);
  r(15, 1, 4, 2, c.ink);
  r(8, 1.4, 2, 1.2, c.steelL);
  r(16, 1.4, 2, 1.2, c.steelL);
  // 侧轨
  r(6.6, 3, 3, 22, c.ink);
  r(16.4, 3, 3, 22, c.ink);
  r(7.2, 4, 1.8, 20, c.woodL);
  r(17, 4, 1.8, 20, c.woodL);
  r(7.2, 4, 0.7, 20, c.woodP);
  r(17, 4, 0.7, 20, c.woodP);
  r(20.4, 5, 1.2, 18, c.woodD);
  r(5.6, 5, 1, 18, c.woodD);
  // 横档
  for (const y of [8, 12, 16, 20]) {
    r(9, y, 8, 2, c.ink);
    r(9.4, y + 0.3, 7.2, 1.4, c.wood);
    r(9.4, y + 0.3, 7.2, 0.5, c.woodP);
  }
  // 橡胶脚
  r(6.4, 24, 4, 2, c.ink);
  r(15.6, 24, 4, 2, c.ink);
  r(7, 24.4, 2.8, 1.2, c.ink3);
  r(16.2, 24.4, 2.8, 1.2, c.ink3);
});

defineObjectArt('stage', 26, 24, (r) => {
  const c = ART_C;
  // 幕布与背框
  r(2, 1, 22, 15, c.ink);
  r(3, 2, 20, 13, c.terraD);
  r(3, 2, 20, 2, c.terra);
  r(3, 2, 20, 0.8, c.terraL);
  for (const x of [4, 7, 10, 13, 16, 19]) {
    r(x, 4, 1.2, 11, c.terra);
    r(x + 0.9, 4, 0.4, 11, c.terraL);
  }
  r(3, 14, 20, 1.2, c.gold);
  r(3, 13.4, 20, 0.7, c.goldL);
  // 舞台上的小星星
  r(7.4, 8, 1.4, 1.4, c.goldL);
  r(16.6, 9.4, 1.4, 1.4, c.goldL);
  r(12, 5.4, 1.6, 1.6, c.cream);
  // 台面
  r(1, 15, 24, 4, c.ink);
  r(2, 15.6, 22, 2.4, c.woodL);
  r(2, 15.6, 22, 0.8, c.woodP);
  r(2, 18, 22, 1, c.wood);
  // 台口立面
  r(3, 19, 20, 3, c.ink);
  r(4, 19.4, 18, 2.2, c.woodD);
  r(4, 19.4, 18, 0.8, c.terra);
  // 台阶
  r(9, 21, 8, 2.2, c.ink);
  r(9.6, 21.2, 6.8, 1.4, c.wood);
  r(9.6, 21.2, 6.8, 0.4, c.woodP);
  // 台上的麦克风架
  r(19, 9, 1.4, 6.6, c.ink);
  r(19.4, 9.4, 0.6, 5.8, c.steelL);
  r(18, 8, 3.4, 2, c.ink);
  r(18.4, 8.4, 2.6, 1, c.steel);
  r(18, 15, 4, 1, c.ink);
});

defineObjectArt('mic', 21, 25, (r) => {
  const c = ART_C;
  // 底座
  r(4, 22, 13, 1.4, c.ink);
  r(5, 22.4, 11, 0.8, c.steelL);
  r(6, 20.4, 9, 2, c.ink);
  r(7, 20.8, 7, 1.2, c.steelL);
  // 立杆
  r(9.6, 8, 1.8, 13, c.ink);
  r(10, 8, 1, 12.4, c.steelL);
  // 话筒
  r(6.6, 2, 7.8, 8, c.ink);
  r(7.2, 2.4, 6.6, 6.6, c.steelD);
  r(7.8, 2.8, 5.4, 3.4, c.steelL);
  for (const y of [3.4, 4.6, 5.8]) r(7.8, y, 5.4, 0.5, c.steelD);
  r(8.4, 6.4, 4.2, 2.4, c.steel);
  r(7.4, 9.2, 6.2, 1.2, c.ink);
  r(7.8, 9.4, 5.4, 0.8, c.gold);
  // 线缆
  r(10.6, 17, 0.8, 2.4, c.ink);
  r(10.6, 18.8, 4, 0.8, c.ink);
  r(14.4, 16, 0.8, 3.6, c.ink);
  r(14.4, 15.4, 3.2, 0.8, c.ink);
  // 小高光
  r(8.6, 3, 0.8, 1.6, c.white);
});

defineObjectArt('speaker', 22, 23, (r) => {
  const c = ART_C;
  // 木箱体
  r(2, 1, 18, 21, c.ink);
  r(3, 2, 16, 19, c.woodD);
  r(3, 2, 16, 1, c.woodL);
  r(3, 20, 16, 1.2, c.woodS);
  // 网罩
  r(4.4, 3.6, 13.2, 16, c.ink);
  r(5, 4.2, 12, 14.8, c.forest);
  r(5, 4.2, 12, 0.6, c.green);
  // 高音喇叭
  r(8, 5.4, 6.4, 4.2, c.ink);
  r(8.6, 5.8, 5.2, 3.2, c.steelD);
  r(9.2, 6.2, 4, 2.4, c.cream);
  r(10.2, 6.8, 2, 1.2, c.gold);
  // 低音喇叭
  r(6.4, 11.4, 9.6, 7.6, c.ink);
  r(7, 12, 8.4, 6.4, c.steelD);
  r(7.8, 12.8, 6.8, 4.8, c.gold);
  r(8.8, 13.6, 4.8, 3.2, c.terraD);
  r(9.6, 14.4, 3.2, 1.6, c.terra);
  r(10.4, 14.8, 1.6, 0.8, c.orange);
  // 高光与脚
  r(5.6, 5, 0.8, 4, c.leaf);
  r(5.6, 11.8, 0.8, 5, c.leaf);
  r(4, 22, 3, 1, c.ink);
  r(15, 22, 3, 1, c.ink);
});

defineObjectArt('treadmill', 23, 24, (r) => {
  const c = ART_C;
  // 跑台与履带
  r(2, 17, 20, 4, c.ink);
  r(3, 18, 18, 2, c.steelL);
  r(4, 17.4, 14, 2.2, c.ink);
  r(4.6, 17.8, 12.8, 1.4, c.steelD);
  for (const x of [5.6, 7.6, 9.6, 11.6, 13.6, 15.6]) r(x, 18, 0.8, 1, c.steel);
  // 前端立架
  r(16, 4, 3, 15, c.ink);
  r(16.4, 4.4, 2.2, 14, c.steelL);
  r(17, 4.4, 0.8, 14, c.white);
  // 操作台
  r(14, 1, 7, 4.4, c.ink);
  r(14.4, 1.4, 6.2, 3.4, c.forest);
  r(15, 2, 4.8, 1.6, c.sky);
  r(15.4, 2.2, 2.6, 0.8, c.white);
  r(19, 3.2, 1, 1, c.terra);
  // 扶手
  r(12, 7.6, 4.4, 1.2, c.ink);
  r(12.4, 7.9, 3.6, 0.6, c.steelL);
  r(11.6, 7.2, 2, 2.2, c.ink);
  // 侧边踏板
  r(3, 15, 14, 1.4, c.ink);
  r(3.6, 15.2, 13, 0.8, c.steelL);
  // 脚垫
  r(2, 21, 3, 1.2, c.ink);
  r(18, 21, 3, 1.2, c.ink);
});

defineObjectArt('exercise-bike', 29, 21, (r) => {
  const c = ART_C;
  // 底架
  r(2, 17, 25, 3, c.ink);
  r(3, 17.4, 23, 2, c.steelD);
  r(3, 17.4, 23, 0.8, c.steelL);
  r(2, 19.6, 4, 1.4, c.ink);
  r(23, 19.6, 4, 1.4, c.ink);
  // 飞轮
  r(5, 8, 10, 9, c.ink);
  r(5.6, 8.6, 8.8, 7.8, c.steelD);
  r(6.4, 9.4, 7.2, 6.2, c.steel);
  r(7.4, 10.4, 5.2, 4.2, c.steelL);
  r(8.6, 11.6, 2.8, 1.8, c.terra);
  r(7, 15, 6, 1, c.ink2);
  // 车架
  r(12, 11, 9, 2, c.ink);
  r(12.4, 11.2, 8.2, 1.2, c.terra);
  r(16, 8, 2, 7, c.ink);
  r(16.4, 8.4, 1.2, 6, c.terra);
  r(18, 12, 8, 1.6, c.ink);
  r(18.4, 12.2, 7.2, 0.8, c.terra);
  // 座管与车座
  r(20, 4, 2, 9, c.ink);
  r(20.3, 4.4, 1.4, 8, c.steelL);
  r(18, 2.4, 7, 2.4, c.ink);
  r(18.6, 2.8, 5.8, 1.4, c.ink3);
  r(19.4, 3, 4.2, 0.7, c.terra);
  // 车把与仪表
  r(24, 3, 2, 9, c.ink);
  r(24.3, 3.4, 1.4, 8, c.steelL);
  r(22, 2, 5, 1.8, c.ink);
  r(22.6, 2.4, 3.8, 1, c.steelL);
  r(23, 0.6, 3, 1.8, c.forest);
  r(23.4, 1, 2.2, 0.8, c.sky);
  // 踏板
  r(14, 15, 5, 1.4, c.ink);
  r(15, 16, 3, 1, c.steelL);
  r(10, 15.4, 2, 2.4, c.ink);
  r(10.4, 15.8, 1.2, 1.6, c.gold);
});

defineObjectArt('weights', 24, 24, (r) => {
  const c = ART_C;
  // 架子
  r(2, 21, 20, 2, c.ink);
  r(3, 21.4, 18, 1, c.steelD);
  r(3, 4, 2, 18, c.ink);
  r(19, 4, 2, 18, c.ink);
  r(3.4, 4.4, 1.2, 17, c.steelL);
  r(19.4, 4.4, 1.2, 17, c.steelL);
  r(2, 3, 20, 1.6, c.ink);
  r(3, 3.4, 18, 0.8, c.steelL);
  // 上层：哑铃
  r(4, 10, 16, 1.8, c.ink);
  r(4.4, 10.2, 15.2, 1, c.wood);
  for (const x of [5.6, 10.2, 14.8]) {
    r(x, 7, 1.6, 3.8, c.ink);
    r(x + 0.3, 7.3, 1, 3.2, c.steelD);
    r(x - 0.8, 7.8, 1, 2.4, c.ink);
    r(x + 1.6, 7.8, 1, 2.4, c.ink);
    r(x - 0.4, 8.1, 0.6, 1.8, c.steelL);
    r(x + 1.9, 8.1, 0.6, 1.8, c.steelL);
    r(x + 0.5, 8.2, 0.5, 2.2, c.gold);
  }
  // 下层：壶铃
  r(4, 17, 16, 1.8, c.ink);
  r(4.4, 17.2, 15.2, 1, c.wood);
  for (const [x, col] of [[5, c.terra], [9.6, c.teal], [14.2, c.gold]]) {
    r(x, 13.6, 5, 3.4, c.ink);
    r(x + 0.5, 14, 4, 2.6, col);
    r(x + 0.5, 14, 4, 0.7, c.cream);
    r(x + 0.8, 12.4, 3.4, 1.4, c.ink);
    r(x + 1.4, 12.7, 2.2, 0.8, c.ink2);
  }
  // 高光
  r(20.4, 6, 0.6, 6, c.steel);
});

defineObjectArt('squat-rack', 22, 24, (r) => {
  const c = ART_C;
  // 底架
  r(2, 21, 18, 2, c.ink);
  r(3, 21.4, 16, 1, c.steelD);
  r(1.4, 20, 4, 2.4, c.ink);
  r(16.6, 20, 4, 2.4, c.ink);
  // 立柱
  r(4, 4, 2.4, 18, c.ink);
  r(15.6, 4, 2.4, 18, c.ink);
  r(4.4, 4.4, 1.6, 17, c.steelL);
  r(16, 4.4, 1.6, 17, c.steelL);
  // 顶部横梁
  r(4, 3, 14, 1.8, c.ink);
  r(4.6, 3.2, 12.8, 1, c.steelL);
  // 杠铃
  r(1, 8.4, 20, 1.8, c.ink);
  r(1.6, 8.8, 18.8, 1, c.steelL);
  // 杠铃片
  for (const [x, w] of [[0.4, 2.6], [2.4, 1.6], [17.6, 1.6], [19.2, 2.6]]) {
    r(x, 5.6, w, 7.4, c.ink);
    r(x + 0.3, 6, Math.max(0.8, w - 0.6), 6.6, c.steelD);
    r(x + 0.4, 6.2, Math.max(0.4, w - 1), 0.8, c.steelL);
  }
  // J 型挂钩
  r(4, 11, 2.4, 2, c.ink);
  r(15.6, 11, 2.4, 2, c.ink);
  r(4.4, 11.4, 1.6, 1.2, c.terra);
  r(16, 11.4, 1.6, 1.2, c.terra);
});

defineObjectArt('rowing-machine', 22, 22, (r) => {
  const c = ART_C;
  // 滑轨
  r(2, 16, 19, 2, c.ink);
  r(2.6, 16.4, 17.8, 1.2, c.steelD);
  r(2.6, 16.4, 17.8, 0.5, c.steelL);
  r(2, 18, 4, 2, c.ink);
  r(17, 18, 4, 2, c.ink);
  // 前端飞轮与机头
  r(14, 8, 6, 9, c.ink);
  r(14.6, 8.6, 4.8, 7.8, c.steelD);
  r(15.4, 9.4, 3.2, 6, c.steel);
  r(16.2, 10.2, 1.6, 4, c.terra);
  r(15, 6, 5.4, 2.6, c.ink);
  r(15.6, 6.4, 4.2, 1.6, c.forest);
  r(16.4, 6.7, 2.4, 0.8, c.sky);
  // 座椅
  r(5, 11.6, 5, 2.6, c.ink);
  r(5.5, 12, 4, 1.6, c.ink3);
  r(5.5, 12, 4, 0.6, c.terra);
  r(7, 14.2, 1.6, 2.4, c.ink);
  // 把手与拉带
  r(9, 7, 3, 1.6, c.ink);
  r(9.4, 7.3, 2.2, 0.8, c.steelL);
  r(10.4, 8.4, 0.8, 3, c.ink);
  r(12, 14, 4, 0.8, c.terra);
  // 脚踏板
  r(13, 15.4, 4, 2.4, c.ink);
  r(13.4, 15.8, 3.2, 1.6, c.steelL);
});

defineObjectArt('yoga-mat', 26, 26, (r) => {
  const c = ART_C;
  // 展开的垫子
  r(2, 10, 22, 13, c.ink);
  r(3, 11, 20, 11, c.teal);
  r(3, 11, 20, 1.4, c.tealL);
  r(4, 14, 18, 1, c.cream);
  r(4, 17, 18, 1, c.cream);
  r(4, 20, 18, 0.8, c.tealD);
  for (const x of [6, 10, 14, 18]) r(x, 12, 0.7, 9, c.tealD);
  // 卷起的垫子与绑带
  r(2, 5, 14, 6, c.ink);
  r(3, 5.6, 12, 4.8, c.teal);
  r(3, 5.6, 12, 1.2, c.tealL);
  r(3, 6.8, 12, 1.2, c.tealD);
  r(3, 8.2, 12, 1.2, c.teal);
  r(14, 5, 2, 6, c.ink);
  r(14.4, 5.4, 1.2, 5.2, c.cream);
  // 瑜伽砖
  r(17, 5, 7, 4.4, c.ink);
  r(17.6, 5.6, 5.8, 3.2, c.goldL);
  r(17.6, 5.6, 5.8, 0.9, c.cream);
  r(18.2, 7.2, 4.6, 0.7, c.gold);
  // 小毛巾与水杯
  r(19, 12, 6, 5, c.ink);
  r(19.6, 12.4, 4.8, 4.2, c.paper);
  r(19.6, 12.4, 4.8, 1, c.pink);
  r(21, 17.6, 2.6, 4, c.ink);
  r(21.4, 18, 1.8, 3.2, c.sky);
  r(21.4, 18, 1.8, 0.8, c.white);
});

defineObjectArt('gym-ball', 20, 20, (r) => {
  const c = ART_C;
  // 健身球
  r(7, 2, 6, 1, c.ink);
  r(4, 3, 12, 2, c.ink);
  r(2, 5, 16, 10, c.ink);
  r(4, 15, 12, 2, c.ink);
  r(7, 17, 6, 1, c.ink);
  r(7.4, 2.6, 5.2, 0.8, c.tealL);
  r(4.4, 3.6, 11.2, 1.8, c.teal);
  r(2.4, 5.6, 15.2, 8.8, c.teal);
  r(4.4, 14.6, 11.2, 1.6, c.tealD);
  r(7.4, 16.4, 5.2, 0.8, c.tealD);
  // 高光带与防滑弧线
  r(4, 6, 2.8, 4.4, c.tealL);
  r(6, 4.4, 4, 1.2, c.tealL);
  r(9, 13, 6, 0.8, c.cream);
  r(12, 9, 0.8, 4, c.cream);
  r(14, 8, 1.4, 1.4, c.cream);
  // 球托
  r(6, 18.2, 8, 1.4, c.ink);
  r(7, 18.6, 6, 0.7, c.woodD);
});

defineObjectArt('scale', 26, 26, (r) => {
  const c = ART_C;
  // 体重秤平台
  r(2, 3, 22, 20, c.ink);
  r(3, 4, 20, 18, c.steelL);
  r(3, 4, 20, 1, c.white);
  r(4, 5, 18, 16, c.ink);
  r(4.6, 5.6, 16.8, 14.8, c.sky);
  r(4.6, 5.6, 16.8, 1, c.white);
  // 玻璃反光
  r(6, 8, 3, 7, c.white);
  r(7.4, 7, 1, 3, c.white);
  r(17.4, 15, 2, 4, c.white);
  // 表盘
  r(8, 6.6, 10, 6.4, c.ink);
  r(8.6, 7.2, 8.8, 5.2, c.cream);
  r(9.2, 7.8, 7.6, 4, c.paper);
  r(12.4, 8.2, 0.8, 2.8, c.terra);
  r(10.4, 9.2, 4.8, 0.6, c.ink3);
  r(10, 10.6, 1, 0.6, c.ink3);
  r(15, 10.6, 1, 0.6, c.ink3);
  // 称重数字块
  r(10.4, 12.6, 4.8, 1.8, c.ink2);
  r(11, 13, 3.6, 1, c.goldL);
  // 顶部金属边与脚
  r(3, 22.4, 20, 1.6, c.ink);
  r(4, 22.8, 18, 0.8, c.steelD);
  r(4, 24.4, 3, 1.4, c.ink);
  r(19, 24.4, 3, 1.4, c.ink);
});

defineObjectArt('piano', 35, 23, (r) => {
  const c = ART_C;
  // 顶盖
  r(3, 2, 29, 3, c.ink);
  r(4, 2.6, 27, 1.6, c.woodL);
  r(4, 2.6, 27, 0.6, c.woodP);
  // 琴身
  r(3, 5, 29, 14, c.ink);
  r(4, 6, 27, 12, c.woodD);
  r(4, 6, 27, 1, c.wood);
  r(4, 16, 27, 2, c.wood);
  // 谱架与乐谱
  r(12, 6, 12, 6, c.ink);
  r(12.6, 6.4, 10.8, 5.2, c.paper);
  r(13.4, 7.2, 3, 0.6, c.ink3);
  r(13.4, 8.6, 4.4, 0.6, c.ink3);
  r(14.4, 9.8, 2.4, 0.6, c.ink3);
  r(18.6, 7, 3, 3.4, c.ink);
  r(19, 7.4, 2.2, 2.6, c.ink3);
  r(19.4, 8.2, 1.4, 1, c.cream);
  // 键盘
  r(3, 12.4, 29, 5.4, c.ink);
  r(4, 13, 27, 4, c.cream);
  r(4, 13, 27, 1.4, c.white);
  for (let x = 4; x <= 30; x += 1.6) r(x, 13.4, 0.5, 3.6, c.ink3);
  for (let x = 5.2; x <= 29; x += 3.2) r(x, 13.4, 1, 2.1, c.ink);
  // 琴键下方横木
  r(4, 17, 27, 1.8, c.wood);
  r(4, 17, 27, 0.6, c.woodL);
  // 琴腿与踏板
  r(4, 18.4, 3, 4, c.ink);
  r(28, 18.4, 3, 4, c.ink);
  r(4.6, 19, 1.8, 3, c.woodD);
  r(28.6, 19, 1.8, 3, c.woodD);
  r(15, 19, 2, 1.2, c.ink);
  r(18, 19, 2, 1.2, c.ink);
  r(15, 20.4, 5, 1, c.gold);
  r(15.4, 20.7, 1.2, 0.5, c.goldL);
  r(18.4, 20.7, 1.2, 0.5, c.goldL);
});

defineObjectArt('guitar', 22, 28, (r) => {
  const c = ART_C;
  // 吉他支架
  r(3, 23, 16, 2, c.ink);
  r(4, 23.4, 14, 1, c.ink3);
  r(5, 18, 1.8, 6, c.ink);
  r(15.2, 18, 1.8, 6, c.ink);
  r(5.4, 18.4, 1, 5, c.woodD);
  r(15.6, 18.4, 1, 5, c.woodD);
  // 琴身：上段、腰、下段
  r(8, 11, 6, 1.4, c.ink);
  r(6.4, 12, 9.2, 1.6, c.ink);
  r(5, 13.4, 12, 4.2, c.ink);
  r(5.6, 17.6, 10.8, 1.4, c.ink);
  r(4, 18.6, 14, 6, c.ink);
  r(5.2, 24.4, 11.6, 2.8, c.ink);
  r(8.6, 11.6, 4.8, 0.8, c.wood);
  r(7, 12.4, 8, 1.2, c.woodL);
  r(5.6, 13.8, 10.8, 3.6, c.wood);
  r(6.4, 18, 9.2, 0.8, c.wood);
  r(4.6, 18.8, 12.8, 5.6, c.terra);
  r(5.8, 24.6, 10.4, 2.2, c.terraD);
  r(5.8, 14.2, 10.4, 2.8, c.woodL);
  // 音孔与护板
  r(9.4, 14.4, 3.4, 3.4, c.ink);
  r(10, 15, 2.2, 2.2, c.ink2);
  r(10.2, 15.2, 1.8, 1.8, c.brown);
  r(9, 14, 4.2, 0.8, c.gold);
  r(9, 17.4, 4.2, 0.8, c.gold);
  r(6, 18.8, 2.4, 3.6, c.ink);
  r(6.4, 19.2, 1.6, 2.8, c.terraD);
  // 琴桥
  r(8.6, 21.6, 4.8, 1.4, c.ink);
  r(9, 21.9, 4, 0.8, c.woodP);
  // 琴颈与品丝
  r(9.4, 2.6, 3.2, 10, c.ink);
  r(9.8, 3, 2.4, 9.2, c.woodD);
  for (const y of [4.8, 6.6, 8.4, 10.2]) r(9.8, y, 2.4, 0.5, c.steelL);
  // 琴头与弦钮
  r(8, 0.6, 6, 2.6, c.ink);
  r(8.6, 1, 4.8, 1.8, c.wood);
  r(7.2, 1.2, 1, 1.2, c.gold);
  r(6.6, 2.2, 1.2, 0.8, c.gold);
  r(14, 1.2, 1, 1.2, c.gold);
  r(14.4, 2.2, 1.2, 0.8, c.gold);
  // 琴弦
  r(10.2, 3, 0.4, 18.8, c.cream);
  r(11, 3, 0.4, 18.8, c.cream);
  r(11.8, 3, 0.4, 18.8, c.cream);
});

defineObjectArt('record-player', 22, 26, (r) => {
  const c = ART_C;
  // 后方靠着的唱片封套
  r(13, 3, 7, 9, c.ink);
  r(13.6, 3.6, 5.8, 7.8, c.paper);
  r(14.4, 4.6, 4.2, 3.4, c.terra);
  r(15, 5, 3, 2.6, c.terraL);
  r(15.4, 6.8, 2.2, 0.6, c.ink3);
  r(15.4, 8.2, 1.4, 0.6, c.ink3);
  // 唱片机底座
  r(2, 10, 17, 5, c.ink);
  r(3, 10.4, 15, 4.2, c.woodL);
  r(3, 10.4, 15, 0.8, c.woodP);
  r(3, 14, 15, 0.8, c.wood);
  // 唱片与唱盘
  r(5, 10.8, 10, 3.4, c.ink);
  r(5.4, 11.1, 9.2, 2.8, c.ink3);
  r(6.2, 11.5, 7.6, 2, c.ink2);
  r(8.4, 11.8, 2.8, 1.4, c.gold);
  r(9.2, 12.1, 1.2, 0.8, c.terra);
  for (const x of [6.6, 8, 11.6, 13]) r(x, 11.8, 0.4, 1.4, c.ink3);
  // 唱臂
  r(15.6, 9.6, 1, 1.4, c.ink);
  r(15.9, 10, 0.5, 3, c.steelL);
  r(14.2, 12.4, 2.4, 1.2, c.ink);
  r(14.6, 12.6, 1.4, 0.7, c.steelL);
  // 柜体
  r(2, 15, 18, 9, c.ink);
  r(3, 15.6, 16, 7.8, c.woodD);
  r(3, 15.6, 16, 1, c.wood);
  // 扬声器网罩
  r(4.4, 17.2, 7, 5, c.ink);
  r(4.8, 17.6, 6.2, 4.2, c.forest);
  for (const x of [5.6, 7, 8.4, 9.8]) r(x, 18, 0.8, 3.4, c.green);
  // 旋钮与输入口
  for (const [x, col] of [[13, c.gold], [15.2, c.terra]]) {
    r(x, 17.4, 1.6, 1.6, c.ink);
    r(x + 0.3, 17.7, 1, 1, col);
  }
  r(12.8, 20, 4.4, 0.8, c.ink);
  r(13.2, 20.2, 3.6, 0.5, c.steelL);
  // 脚
  r(3, 24, 3, 1.4, c.ink);
  r(16, 24, 3, 1.4, c.ink);
});

defineObjectArt('blackboard', 24, 23, (r) => {
  const c = ART_C;
  // 木框黑板
  r(1, 1, 22, 17, c.ink);
  r(2, 2, 20, 15, c.wood);
  r(2, 2, 20, 1, c.woodL);
  r(3.4, 3.4, 17.2, 11.6, c.ink);
  r(4, 4, 16, 10.4, c.forest);
  r(4, 4, 16, 0.6, c.green);
  // 粉笔涂鸦：太阳、山、算式、星星
  r(6, 5.4, 3.4, 3.4, c.goldL);
  r(6.6, 6, 2.2, 2.2, c.gold);
  r(7.4, 6.8, 0.6, 0.6, c.orange);
  for (const [x, y, w, h] of [[4, 8, 2, 0.5], [9, 9, 2, 0.5], [4, 6.4, 0.5, 2], [11, 5.6, 0.5, 2]]) r(x, y, w, h, c.goldL);
  // 山与树
  r(10, 10, 3, 0.5, c.cream);
  r(11, 9.2, 1, 0.8, c.cream);
  r(12, 8.4, 1.6, 2.2, c.cream);
  r(14, 10, 4, 0.5, c.cream);
  r(15, 9.4, 2, 0.6, c.cream);
  r(17, 10, 2, 2.4, c.leafL);
  r(17.8, 9, 0.6, 1.2, c.leafL);
  // 算式样的白色粉笔线
  for (const [x, y] of [[6, 11.4], [7.4, 11.4], [8.8, 11.4], [11.4, 11.4], [12.8, 11.4]]) r(x, y, 0.9, 0.5, c.cream);
  r(9.8, 11.8, 1, 1.4, c.cream);
  r(14.4, 11.8, 1.2, 0.5, c.cream);
  // 粉笔槽、粉笔、板擦
  r(3, 17.2, 18, 1.8, c.ink);
  r(3.6, 17.4, 16.8, 1, c.woodD);
  r(6, 16.8, 2.6, 0.9, c.cream);
  r(9.6, 16.8, 2, 0.9, c.goldL);
  r(12.4, 16.8, 2.4, 0.9, c.rose);
  r(16.4, 16.4, 3.2, 1.4, c.ink);
  r(16.8, 16.8, 2.4, 0.8, c.steelD);
  // 支架
  r(3, 19, 2, 3.2, c.ink);
  r(19, 19, 2, 3.2, c.ink);
  r(3.4, 19.4, 1.2, 2.6, c.woodD);
  r(19.4, 19.4, 1.2, 2.6, c.woodD);
  r(2, 21.6, 20, 1.4, c.ink);
  r(3, 22, 18, 0.7, c.woodD);
});

defineObjectArt('easel', 25, 22, (r) => {
  const c = ART_C;
  // 画架腿
  r(3, 12, 2.4, 10, c.ink);
  r(19.6, 12, 2.4, 10, c.ink);
  r(3.4, 12.4, 1.4, 9, c.woodD);
  r(20, 12.4, 1.4, 9, c.woodD);
  r(11.4, 13, 2, 9, c.ink);
  r(11.8, 13.4, 1.2, 8, c.woodD);
  // 画布
  r(4, 1, 17, 13, c.ink);
  r(4.6, 1.6, 15.8, 11.8, c.woodL);
  r(5.4, 2.4, 14.2, 10.2, c.sky);
  r(5.4, 2.4, 14.2, 1.2, c.white);
  // 画中风景
  r(5.4, 8.4, 14.2, 4.2, c.leaf);
  r(7, 6.4, 4.4, 2.6, c.gold);
  r(8.4, 8.4, 6, 2, c.green);
  r(14, 7.6, 4, 3, c.teal);
  r(9, 4.4, 2, 2, c.terra);
  r(10.4, 3.6, 0.6, 1.6, c.orange);
  // 顶部夹子
  r(11, 0, 3.2, 1.6, c.ink);
  r(11.6, 0.3, 2, 0.8, c.steelL);
  // 托架与颜料
  r(3, 14, 19, 2, c.ink);
  r(3.6, 14.4, 17.8, 1, c.woodL);
  r(5, 13, 2, 1.4, c.ink);
  r(5.4, 13.2, 1.2, 0.8, c.terra);
  r(8, 13.2, 1.8, 1.2, c.ink);
  r(8.4, 13.4, 1, 0.8, c.teal);
  r(11.4, 13.2, 1.8, 1.2, c.ink);
  r(11.8, 13.4, 1, 0.8, c.gold);
  // 画笔
  r(16, 12.4, 0.8, 3.6, c.ink);
  r(16.2, 11, 0.6, 1.8, c.wood);
  r(15.8, 10, 1.4, 1.2, c.terra);
});

defineObjectArt('globe', 22, 26, (r) => {
  const c = ART_C;
  // 地球仪球体
  r(8, 3, 6, 1.4, c.ink);
  r(5.4, 4.4, 11.2, 2, c.ink);
  r(4, 6.4, 14, 6.6, c.ink);
  r(5.4, 13, 11.2, 2, c.ink);
  r(8, 15, 6, 1.4, c.ink);
  r(8.6, 3.4, 4.8, 1, c.sky);
  r(6.2, 4.8, 9.6, 1.6, c.sky);
  r(4.8, 6.8, 12.4, 5.8, c.sky);
  r(6.2, 12.8, 9.6, 1.6, c.sky);
  r(8.6, 14.6, 4.8, 1, c.tealL);
  // 大陆
  r(7.4, 5.4, 4, 2.4, c.leaf);
  r(8.4, 4.6, 2.8, 1.2, c.leafL);
  r(12, 7, 3.4, 3.6, c.leaf);
  r(13, 8, 2.4, 2.6, c.leafL);
  r(6, 9.6, 3.4, 2, c.leaf);
  r(7, 11.8, 3, 1.8, c.green);
  r(11.4, 11.2, 3.4, 2, c.green);
  r(6.4, 6.6, 1.2, 2, c.teal);
  r(13.4, 5.2, 1.4, 2, c.teal);
  // 经纬线
  for (const x of [9.2, 11.6, 13.6]) r(x, 5.4, 0.4, 9.4, c.tealL);
  for (const y of [7.6, 10, 12.4]) r(5.8, y, 11, 0.4, c.tealL);
  // 高光
  r(6.4, 6.8, 2, 3.4, c.white);
  r(7.2, 5.6, 2.2, 1, c.white);
  // 支架弧与转轴
  r(3, 5, 1.4, 11, c.ink);
  r(3.4, 5, 0.7, 10.6, c.gold);
  r(3, 4.4, 2.4, 1, c.ink);
  r(3.4, 4.6, 1.6, 0.6, c.goldL);
  r(2.4, 16, 2.2, 1.2, c.ink);
  r(17, 4.6, 2.4, 1, c.ink);
  r(17.4, 4.8, 1.6, 0.6, c.steelL);
  // 木底座
  r(10, 16.2, 2, 4.6, c.ink);
  r(10.4, 16.6, 1.2, 4, c.gold);
  r(6, 20.6, 10, 2, c.ink);
  r(6.6, 20.8, 8.8, 1.2, c.woodL);
  r(4, 22.2, 14, 2, c.ink);
  r(5, 22.6, 12, 1, c.wood);
  r(6, 23.4, 10, 0.6, c.woodD);
});

defineObjectArt('printer', 23, 22, (r) => {
  const c = ART_C;
  // 顶部进纸
  r(5, 2, 11, 4, c.ink);
  r(5.6, 2.4, 9.8, 3.2, c.paper);
  r(5.6, 2.4, 9.8, 0.6, c.white);
  for (const y of [3.4, 4.2]) r(6.4, y, 7, 0.4, c.paperD);
  // 机身
  r(2, 6, 19, 13, c.ink);
  r(3, 7, 17, 11, c.cream);
  r(3, 7, 17, 1, c.paper);
  r(3, 17, 17, 1.2, c.paperD);
  // 扫描盖板
  r(3.4, 6.4, 16.2, 1.4, c.steelD);
  r(3.8, 6.6, 15.4, 0.7, c.steelL);
  // 出纸口与打印纸
  r(5, 10, 11, 5.4, c.ink);
  r(5.6, 10.4, 9.8, 4.6, c.paper);
  r(6.4, 11.2, 6, 0.5, c.ink3);
  r(6.4, 12.2, 7.2, 0.5, c.ink3);
  r(6.4, 13.2, 5, 0.5, c.ink3);
  r(6.4, 14.2, 6.8, 0.5, c.terra);
  // 控制面板
  r(17.2, 8.4, 3.2, 8.6, c.ink);
  r(17.6, 8.8, 2.4, 2.6, c.navy);
  r(18, 9.2, 1.6, 1.8, c.sky);
  r(18, 10, 0.8, 0.8, c.white);
  for (const [x, y, col] of [[17.8, 12.4, c.terra], [19.2, 12.4, c.gold], [17.8, 14, c.teal]]) {
    r(x, y, 1, 1, c.ink2);
    r(x + 0.2, y + 0.2, 0.6, 0.6, col);
  }
  // 纸盒
  r(3, 18.6, 17, 2.4, c.ink);
  r(3.6, 18.9, 15.8, 1.6, c.paper);
  for (const x of [5, 8, 11, 14, 17]) r(x, 19.2, 0.8, 1, c.paperD);
  // 脚
  r(3, 21, 2.4, 1, c.ink);
  r(17.6, 21, 2.4, 1, c.ink);
});

defineObjectArt('microwave', 24, 22, (r) => {
  const c = ART_C;
  // 机身
  r(2, 4, 20, 15, c.ink);
  r(3, 5, 18, 13, c.cream);
  r(3, 5, 18, 1.2, c.paper);
  r(3, 16.6, 18, 1.4, c.paperD);
  // 顶部散热孔
  for (const x of [5, 8, 11, 14, 17]) r(x, 2.6, 2.2, 1.4, c.ink2);
  // 玻璃门窗
  r(4, 7, 12.4, 9.4, c.ink);
  r(4.6, 7.6, 11.2, 8.2, c.navy);
  r(5.4, 8.2, 9.6, 6.4, c.blueD);
  // 里面的热饭
  r(7, 11.2, 6.4, 3, c.ink);
  r(7.6, 11.6, 5.2, 2.2, c.cream);
  r(8.2, 10.6, 3.6, 1.6, c.paper);
  r(8.6, 10.8, 2.8, 0.8, c.terraL);
  r(9.4, 9.6, 0.6, 1.4, c.paperD);
  r(11, 9.8, 0.6, 1.2, c.paperD);
  // 玻璃反光
  r(5.4, 8.2, 1.4, 4.6, c.white);
  r(6.8, 8.2, 0.6, 2, c.white);
  // 把手
  r(15.8, 7.4, 1.6, 8.4, c.ink);
  r(16.2, 7.8, 0.8, 7.6, c.steelL);
  // 控制面板
  r(18.2, 6.4, 2.8, 10, c.ink);
  r(18.6, 6.8, 2, 3, c.navy);
  r(19, 7.2, 1.2, 2.2, c.goldL);
  r(19.2, 8.2, 0.8, 0.6, c.terra);
  for (const [x, y, col] of [[18.8, 10.8, c.teal], [20, 10.8, c.gold], [18.8, 12.4, c.terra], [20, 12.4, c.teal]]) {
    r(x, y, 1, 1, c.ink2);
    r(x + 0.2, y + 0.2, 0.6, 0.6, col);
  }
  // 底面与脚
  r(3, 18.2, 18, 1.2, c.ink);
  r(4, 19.8, 3, 1.4, c.ink);
  r(17, 19.8, 3, 1.4, c.ink);
});

defineObjectArt('basket', 23, 23, (r) => {
  const c = ART_C;
  // 篮子里的东西
  r(6, 6, 3, 5, c.ink);
  r(6.4, 6.4, 2.2, 4.2, c.goldL);
  r(7, 5, 3.4, 1.4, c.ink);
  r(7.4, 5.2, 2.6, 0.8, c.terraL);
  r(10.4, 5, 4.4, 6, c.ink);
  r(10.8, 5.4, 3.6, 5.2, c.cream);
  r(11.4, 6.2, 2.4, 1, c.terra);
  r(11.4, 7.8, 2, 0.8, c.rose);
  r(15.2, 6.5, 3, 4.5, c.ink);
  r(15.6, 6.9, 2.2, 3.7, c.tealL);
  r(16, 7.4, 1.4, 0.8, c.cream);
  // 提手
  r(6, 8, 1.4, 4, c.ink);
  r(6.4, 8.4, 0.6, 3.2, c.woodL);
  r(16, 8, 1.4, 4, c.ink);
  r(16.4, 8.4, 0.6, 3.2, c.woodL);
  // 篮口
  r(3, 9.4, 17, 2.4, c.ink);
  r(3.6, 9.8, 15.8, 1.4, c.woodL);
  r(3.6, 9.8, 15.8, 0.5, c.woodP);
  // 篮身
  r(3, 11.4, 17, 10, c.ink);
  r(4, 12, 15, 8.6, c.wood);
  r(4, 12, 15, 1, c.woodL);
  r(4, 19.4, 15, 1.2, c.woodD);
  for (const y of [14.4, 16.6]) {
    r(4, y, 15, 0.6, c.woodD);
    for (const x of [6, 9.4, 12.8, 16.2]) r(x, y + 0.4, 1, 1, c.woodS);
  }
  for (const x of [5, 8, 11, 14, 17]) {
    r(x, 12.6, 0.8, 7.4, c.woodD);
    r(x + 0.4, 12.6, 0.4, 7.4, c.woodL);
  }
  // 底脚
  r(4, 21.4, 3, 1.6, c.ink);
  r(16, 21.4, 3, 1.6, c.ink);
  // 布巾垂边
  r(9, 11.6, 6, 3.4, c.ink);
  r(9.4, 12, 5.2, 2.6, c.paper);
  r(9.4, 12, 5.2, 0.8, c.terra);
});

defineObjectArt('towel-rack', 23, 23, (r) => {
  const c = ART_C;
  // 架体
  r(3, 3, 2.2, 19, c.ink);
  r(17.8, 3, 2.2, 19, c.ink);
  r(3.4, 3.6, 1.4, 18, c.steelL);
  r(18.2, 3.6, 1.4, 18, c.steelL);
  r(3, 2, 17, 1.8, c.ink);
  r(3.6, 2.3, 15.8, 1, c.steelL);
  r(2, 21, 19, 1.8, c.ink);
  r(3, 21.4, 17, 1, c.steelD);
  r(2, 22.4, 3, 0.6, c.ink);
  r(18, 22.4, 3, 0.6, c.ink);
  // 上杆与毛巾
  r(4, 5, 15, 1.4, c.ink);
  r(4.6, 5.2, 13.8, 0.8, c.steelL);
  r(6, 5.4, 4.2, 8.8, c.ink);
  r(6.4, 5.8, 3.4, 8, c.teal);
  r(6.4, 5.8, 3.4, 1.2, c.tealL);
  r(6.4, 9, 3.4, 0.7, c.cream);
  r(6.4, 11.6, 3.4, 0.7, c.cream);
  r(11.4, 5.4, 3.8, 7.4, c.ink);
  r(11.8, 5.8, 3, 6.6, c.cream);
  r(11.8, 5.8, 3, 1.2, c.white);
  r(11.8, 8.6, 3, 0.7, c.terraL);
  r(11.8, 10.6, 3, 0.7, c.terraL);
  // 下杆与毛巾
  r(4, 13.4, 15, 1.4, c.ink);
  r(4.6, 13.6, 13.8, 0.8, c.steelL);
  r(6.6, 13.8, 4.4, 7, c.ink);
  r(7, 14.2, 3.6, 6.2, c.terra);
  r(7, 14.2, 3.6, 0.8, c.terraL);
  r(7, 17, 3.6, 0.7, c.cream);
  r(12.4, 13.8, 4, 6.2, c.ink);
  r(12.8, 14.2, 3.2, 5.4, c.goldL);
  r(12.8, 14.2, 3.2, 0.8, c.white);
  r(12.8, 16.8, 3.2, 0.7, c.gold);
});

defineObjectArt('parasol', 26, 24, (r) => {
  const c = ART_C;
  // 伞顶与伞面
  r(12, 0, 1.6, 2, c.ink);
  r(12.4, 0.2, 0.8, 1.6, c.goldL);
  r(9, 2, 8, 1, c.ink);
  r(6, 3, 14, 1, c.ink);
  r(4, 4, 18, 1, c.ink);
  r(2, 5, 22, 2, c.ink);
  r(1, 7, 24, 2, c.ink);
  r(1, 9, 24, 1, c.ink);
  r(9.6, 2.4, 6.8, 0.6, c.cream);
  r(6.6, 3.4, 12.8, 0.8, c.cream);
  r(4.6, 4.4, 16.8, 0.8, c.cream);
  r(2.6, 5.4, 20.8, 1.6, c.cream);
  r(1.6, 7.4, 22.8, 1.6, c.cream);
  r(1.6, 9.4, 22.8, 0.6, c.cream);
  // 陶土色伞骨条
  for (const x of [4.4, 9.2, 14.4, 19.4]) {
    r(x, 4.6, 2, 1, c.terra);
    r(x, 5.4, 2, 1.6, c.terra);
    r(x, 7.4, 2, 1.6, c.terra);
    r(x, 9.4, 2, 0.6, c.terra);
  }
  // 伞沿垂边
  for (const [x, col] of [[2, c.terra], [5.4, c.gold], [8.8, c.terra], [12.2, c.gold], [15.6, c.terra], [19, c.gold]]) {
    r(x, 10, 2.2, 1.2, c.ink);
    r(x + 0.3, 10.2, 1.6, 0.7, col);
  }
  // 伞杆
  r(12.2, 11, 1.8, 11, c.ink);
  r(12.6, 11.4, 1, 10.2, c.woodL);
  // 底座
  r(5, 21.6, 16, 2, c.ink);
  r(6, 22, 14, 1, c.woodD);
  r(8, 20.4, 10, 1.4, c.ink);
  r(9, 20.6, 8, 0.8, c.steel);
  r(4, 23.2, 4, 0.8, c.ink);
  r(18, 23.2, 4, 0.8, c.ink);
});

defineObjectArt('coat-rack', 21, 25, (r) => {
  const c = ART_C;
  // 底座与立柱
  r(3, 22, 15, 2, c.ink);
  r(4, 22.4, 13, 1, c.woodD);
  r(2, 23.6, 3, 1, c.ink);
  r(16, 23.6, 3, 1, c.ink);
  r(9.4, 4, 2.2, 19, c.ink);
  r(9.8, 4.4, 1.4, 18, c.woodL);
  r(9.8, 4.4, 0.5, 18, c.woodP);
  // 挂钩
  r(4, 5, 6, 1.4, c.ink);
  r(11, 5, 6, 1.4, c.ink);
  r(4, 8, 6, 1.4, c.ink);
  r(11, 8, 6, 1.4, c.ink);
  r(4, 5, 1.4, 2, c.ink);
  r(15.6, 5, 1.4, 2, c.ink);
  r(8.6, 0, 3.8, 1.6, c.ink);
  r(9, 0.3, 3, 1, c.woodL);
  // 帽子
  r(6, 2, 9, 2.8, c.ink);
  r(6.6, 2.4, 7.8, 1.8, c.gold);
  r(8, 1, 5, 1.6, c.ink);
  r(8.4, 1.2, 4.2, 1, c.gold);
  r(8.4, 2.8, 4.2, 0.7, c.terra);
  // 大衣
  r(3.4, 6.4, 5.6, 10.4, c.ink);
  r(4, 6.8, 4.4, 9.6, c.forest);
  r(4, 6.8, 4.4, 0.9, c.green);
  r(5, 8, 2.4, 7.4, c.forest);
  r(5.6, 7.6, 0.8, 1, c.gold);
  r(5.6, 10, 0.8, 0.8, c.gold);
  r(5.6, 12.4, 0.8, 0.8, c.gold);
  r(4.6, 16, 3.2, 0.8, c.forest);
  // 围巾
  r(12.4, 9.4, 4, 1.4, c.ink);
  r(12.8, 9.8, 3.2, 0.8, c.rose);
  r(13.4, 10.6, 1.2, 5, c.ink);
  r(13.8, 10.8, 0.6, 4.6, c.rose);
  r(14.6, 14, 1.4, 2, c.ink);
  r(14.8, 14.2, 1, 1.6, c.rose);
  // 靴子
  r(5, 20.4, 3, 2.2, c.ink);
  r(5.4, 20.6, 2.2, 1.4, c.terra);
  r(11.4, 20.4, 3, 2.2, c.ink);
  r(11.8, 20.6, 2.2, 1.4, c.terra);
});

defineObjectArt('toolbox', 25, 22, (r) => {
  const c = ART_C;
  // 打开的工具箱上盖
  r(2, 5.4, 21, 5.4, c.ink);
  r(2.6, 5.8, 19.8, 4.2, c.terra);
  r(2.6, 5.8, 19.8, 1.2, c.terraL);
  r(4, 7.2, 17, 2.2, c.terraD);
  // 工具：锤子、扳手、螺丝刀
  r(6, 1, 2, 6, c.ink);
  r(6.3, 1.4, 1.2, 5, c.wood);
  r(4.4, 0.4, 5.2, 1.8, c.ink);
  r(4.8, 0.7, 4.4, 1, c.steelL);
  r(13.6, 1, 3.4, 2.2, c.ink);
  r(14.2, 1.2, 1.6, 1.8, c.steelL);
  r(14.4, 3.2, 1.2, 3.4, c.ink);
  r(14.7, 3.4, 0.6, 3, c.steelD);
  r(20, 1.4, 2.2, 4.4, c.ink);
  r(20.4, 1.8, 1.4, 3.6, c.goldL);
  r(20.4, 1.8, 1.4, 0.6, c.white);
  // 箱体
  r(2, 10, 21, 10, c.ink);
  r(3, 10.6, 19, 8.8, c.terra);
  r(3, 10.6, 19, 1.4, c.terraL);
  r(3, 18, 19, 1.4, c.terraD);
  r(4, 12.6, 17, 0.8, c.terraD);
  // 金属护角
  r(3, 10.6, 2.6, 2.6, c.ink);
  r(18.4, 10.6, 2.6, 2.6, c.ink);
  r(3, 16.8, 2.6, 2.6, c.ink);
  r(18.4, 16.8, 2.6, 2.6, c.ink);
  r(3.4, 11, 1.8, 1.8, c.steelL);
  r(18.8, 11, 1.8, 1.8, c.steelL);
  // 提手与锁扣
  r(8, 8.6, 9, 2, c.ink);
  r(9, 8.8, 7, 1.2, c.woodD);
  r(10.6, 9, 3.8, 1, c.woodL);
  r(11, 13.4, 3, 2.4, c.ink);
  r(11.4, 13.8, 2.2, 1.6, c.gold);
  r(12, 14.2, 1, 0.8, c.goldL);
  // 贴纸
  r(15, 13.6, 4, 3.2, c.ink);
  r(15.4, 14, 3.2, 2.4, c.cream);
  r(16, 14.4, 2, 0.6, c.terra);
  r(16, 15.4, 1.4, 0.6, c.ink3);
});

defineObjectArt('drying-rack', 24, 24, (r) => {
  const c = ART_C;
  // 晾衣架框架
  r(2, 2, 20, 1.4, c.ink);
  r(2.6, 2.2, 18.8, 0.8, c.steelL);
  r(3, 3, 1.8, 19, c.ink);
  r(19.2, 3, 1.8, 19, c.ink);
  r(3.4, 3.6, 1, 18, c.steelL);
  r(19.6, 3.6, 1, 18, c.steelL);
  r(4, 11, 16, 1.2, c.ink);
  r(4.6, 11.2, 14.8, 0.7, c.steelL);
  r(4, 18.4, 16, 1.2, c.ink);
  r(4.6, 18.6, 14.8, 0.7, c.steelL);
  // 横撑与轮子
  r(4, 21.4, 16, 1.4, c.ink);
  r(5, 21.8, 14, 0.7, c.steelD);
  r(3, 21.8, 2, 2.2, c.ink);
  r(19, 21.8, 2, 2.2, c.ink);
  // 挂着的衣物
  r(4.6, 3, 4.2, 8, c.ink);
  r(5, 3.4, 3.4, 7.4, c.teal);
  r(5, 3.4, 3.4, 1, c.tealL);
  r(5, 6, 3.4, 0.7, c.cream);
  r(9.6, 3, 4.8, 7.4, c.ink);
  r(10, 3.4, 4, 6.8, c.terra);
  r(10, 3.4, 4, 0.8, c.terraL);
  r(10, 5.6, 4, 0.7, c.cream);
  r(15.2, 3, 3.4, 8.2, c.ink);
  r(15.6, 3.4, 2.6, 7.6, c.cream);
  r(15.6, 3.4, 2.6, 0.8, c.white);
  r(15.6, 6.4, 2.6, 0.6, c.gold);
  // 下层毛巾
  r(5.4, 12, 4.2, 6, c.ink);
  r(5.8, 12.4, 3.4, 5.4, c.goldL);
  r(5.8, 12.4, 3.4, 0.7, c.white);
  r(5.8, 15, 3.4, 0.6, c.gold);
  r(11, 12, 4.2, 6, c.ink);
  r(11.4, 12.4, 3.4, 5.4, c.rose);
  r(11.4, 12.4, 3.4, 0.7, c.pink);
  r(11.4, 15.2, 3.4, 0.6, c.cream);
  // 洗衣机里的小袜子
  r(16.4, 12.2, 2.6, 4, c.ink);
  r(16.8, 12.6, 1.8, 3.2, c.sky);
  r(16.8, 15.2, 2.4, 1.4, c.sky);
  r(18.4, 14.8, 0.8, 1.8, c.ink);
});

defineObjectArt('candle', 20, 24, (r) => {
  const c = ART_C;
  // 香薰蜡烛玻璃杯
  r(5, 10, 10, 2, c.ink);
  r(3, 12, 14, 10, c.ink);
  r(4, 21, 12, 1.4, c.ink);
  r(6, 10.4, 8, 1.2, c.cream);
  r(4, 12.6, 12, 8.4, c.goldL);
  r(4, 12.6, 12, 1, c.white);
  r(4.6, 15, 2, 4.6, c.paper);
  r(5.4, 13.6, 9, 6.4, c.paper);
  r(6, 16, 7, 0.8, c.paperD);
  r(6, 18, 5, 0.8, c.paperD);
  // 杯口蜡烛
  r(6.6, 9, 6.8, 2.2, c.ink);
  r(7.2, 9.4, 5.6, 1.4, c.cream);
  r(9.4, 7.6, 0.8, 2.4, c.ink3);
  // 火焰
  r(9.4, 3, 1.8, 2, c.ink);
  r(8.8, 4.4, 3, 2.4, c.ink);
  r(9.8, 3.4, 1, 1.6, c.orange);
  r(9.4, 4.8, 1.8, 1.6, c.gold);
  r(9.8, 5.2, 1, 1, c.goldL);
  // 杯身标签与小装饰
  r(7.4, 15.2, 5.4, 4.2, c.ink);
  r(7.8, 15.6, 4.6, 3.4, c.paper);
  r(8.4, 16.2, 3.4, 0.7, c.terra);
  r(8.4, 17.4, 2.4, 0.6, c.ink3);
  r(8.4, 18.2, 1.6, 0.5, c.ink3);
  // 托盘与干花
  r(2, 22.4, 16, 1.6, c.ink);
  r(3, 22.6, 14, 0.8, c.woodL);
  r(2.6, 21, 2, 2, c.ink);
  r(3, 21.2, 1.2, 1.6, c.leaf);
  r(15.4, 20.4, 2.4, 2.8, c.ink);
  r(15.8, 20.8, 1.6, 2, c.rose);
  r(16.4, 19.6, 0.6, 1.4, c.leafD);
});

defineObjectArt('suitcase', 23, 24, (r) => {
  const c = ART_C;
  // 箱体
  r(3, 7, 17, 15, c.ink);
  r(4, 8, 15, 13, c.terra);
  r(4, 8, 15, 1.4, c.terraL);
  r(4, 19, 15, 2, c.terraD);
  r(4, 8, 1.4, 13, c.terraD);
  // 皮革束带
  r(7, 8, 2.4, 13, c.ink);
  r(7.4, 8.4, 1.6, 12.2, c.woodD);
  r(14, 8, 2.4, 13, c.ink);
  r(14.4, 8.4, 1.6, 12.2, c.woodD);
  r(7.4, 12, 1.6, 1.6, c.gold);
  r(14.4, 12, 1.6, 1.6, c.gold);
  // 提手
  r(8, 4, 7, 3.4, c.ink);
  r(8.6, 4.4, 5.8, 2.6, c.terra);
  r(9.4, 5, 4.2, 1.4, c.ink);
  r(10, 5.4, 3, 0.8, c.woodD);
  // 金属包角
  r(4, 8, 2.4, 2.4, c.ink);
  r(16.6, 8, 2.4, 2.4, c.ink);
  r(4, 18.6, 2.4, 2.4, c.ink);
  r(16.6, 18.6, 2.4, 2.4, c.ink);
  r(4.4, 8.4, 1.6, 1.6, c.steelL);
  r(17, 8.4, 1.6, 1.6, c.steelL);
  // 贴纸
  r(9.4, 13.6, 5.6, 4, c.ink);
  r(9.8, 14, 4.8, 3.2, c.paper);
  r(10.4, 14.6, 3.4, 0.7, c.teal);
  r(10.4, 15.8, 2.6, 0.6, c.ink3);
  r(5.4, 10.4, 1.2, 2, c.ink);
  r(5.6, 10.8, 0.8, 1.2, c.forest);
  r(16, 14.8, 2, 2, c.ink);
  r(16.3, 15.1, 1.4, 1.4, c.gold);
  // 行李箱轮子
  r(5, 21.8, 3, 1.6, c.ink);
  r(15, 21.8, 3, 1.6, c.ink);
  r(5.4, 22.1, 2, 1, c.ink3);
  r(15.4, 22.1, 2, 1, c.ink3);
  // 箱子上的一本书
  r(8, 1, 7, 3, c.ink);
  r(8.4, 1.4, 6.2, 2.2, c.teal);
  r(8.4, 1.4, 6.2, 0.7, c.tealL);
  r(9, 2.4, 4, 0.5, c.cream);
});

// __OBJECT_ART_MORE__

// 物件艺术选型：先按设施名/功能匹配，再退到图标类别。
// 未覆盖的稀有物件走 genericObjectArt（2× 重绘 + 木质底座），不会退回原 16×16 图标直接放大。
function objectArtKey(name, iconId) {
  const nm = String(name || '');
  const has = (re) => re.test(nm);
  // 客厅 / 休息
  if (has(/卡座/)) return 'booth';
  if (has(/沙发/)) return 'sofa';
  // 床
  if (has(/双人床/)) return 'bed-double';
  if (has(/单人床/)) return 'bed-single';
  if (has(/诊床|治疗床|留观床|按摩床/)) return 'exam-bed';
  // 书架 / 书堆
  if (has(/书架|书柜|图书角/)) return 'bookshelf';
  if (has(/书堆|讲台|新书展台|绘本架/)) return 'book-stack';
  // 台面与柜台
  if (has(/收银台/)) return 'cashier';
  if (has(/挂号台|服务台|前台|护士台|借阅台|茶水台|咨询台|导览台/)) return 'counter';
  if (has(/吧台/)) return 'bar-counter';
  if (has(/配药台/)) return 'lab-bench';
  if (has(/操作台|工作台|修复台/)) return 'workbench';
  if (has(/议事长桌|会议长桌|展示桌|展台|长桌/)) return 'workbench';
  if (has(/咖啡机/)) return 'coffee-machine';
  if (has(/磨豆机/)) return 'grinder';
  if (has(/搅拌机/)) return 'mixer';
  if (has(/蛋糕柜/)) return 'cake-case';
  if (has(/面粉架|冷却架|糖浆架|纸杯架|处方架|展示架|货架/)) return 'shelf-rack';
  // 桌几
  if (has(/茶几/)) return 'coffee-table';
  if (has(/小圆桌|圆桌|矮桌|藤桌/)) return 'round-table';
  if (has(/餐桌/)) return 'dining-table';
  // 椅凳
  if (has(/高脚凳|换鞋凳|工作凳|小板凳/)) return 'stool';
  if (has(/长凳|长椅/)) return 'chair';
  if (has(/椅/)) return 'chair';
  // 桌台（书桌/课桌/诊桌/电脑台）
  if (has(/课桌|书桌|办公桌|诊桌|财务办公桌|镇长办公桌|电脑|查询电脑/)) return 'desk';
  // 柜与家电（先处理冰箱/冷藏，避免被“柜”截走）
  if (has(/冰箱/)) return 'fridge';
  if (has(/冰柜|冷藏柜|冷藏药柜|冰淇淋柜/)) return 'freezer';
  if (has(/消毒柜/)) return 'medicine-cabinet';
  if (has(/药柜/)) return 'medicine-cabinet';
  if (has(/热饮柜|饮料柜|鲜食柜/)) return 'freezer';
  if (has(/糖果柜/)) return 'shelf-rack';
  if (has(/鞋柜|鞋架/)) return 'shoe-rack';
  if (has(/衣柜/)) return 'wardrobe';
  if (has(/柜|储物架/)) return 'cabinet';
  // 厨房 / 卫浴
  if (has(/灶台/)) return 'stove';
  if (has(/烤箱|烘焙箱/)) return 'oven';
  if (has(/洗手池|洗衣池|洗笔池/)) return 'sink';
  if (has(/浴缸/)) return 'bathtub';
  if (has(/淋浴/)) return 'shower';
  if (has(/马桶/)) return 'toilet';
  if (has(/洗衣机/)) return 'washer';
  if (has(/烘干机/)) return 'dryer';
  if (has(/饮水机/)) return 'water-dispenser';
  // 灯具
  if (has(/落地灯|阅读灯|护眼灯|射灯/)) return 'floor-lamp';
  if (has(/台灯|床头灯|检查灯|育苗灯/)) return 'table-lamp';
  if (has(/挂灯|暖灯/)) return 'lantern';
  // 植物与花
  if (has(/绿植|盆栽/)) return 'plant';
  if (has(/花瓶|花架|花盆|多肉/)) return 'flower-vase';
  // 陈设 / 玄关 / 医疗道具
  if (has(/水果|果盘/)) return 'fruit-bowl';
  if (has(/留言板|公告栏|健康宣传栏|镇史展板|宣传栏|海报架|展示墙|作品墙/)) return 'notice-board';
  if (has(/鞋柜/)) return 'shoe-rack';
  if (has(/雨伞架/)) return 'umbrella-stand';
  if (has(/穿衣镜|落地镜|梳妆台/)) return 'mirror';
  if (has(/咖啡豆箱|纸箱堆|旧书箱|画框箱|饮料箱|还书箱/)) return 'crate';
  if (has(/输液架/)) return 'iv-stand';
  if (has(/血压计|听诊器/)) return 'medical-kit';
  if (has(/电视|监控屏|投影幕/)) return 'tv';
  // 健身器材
  if (has(/跑步机|椭圆机/)) return 'treadmill';
  if (has(/动感单车/)) return 'exercise-bike';
  if (has(/哑铃架|壶铃架/)) return 'weights';
  if (has(/杠铃架|深蹲架/)) return 'squat-rack';
  if (has(/划船机/)) return 'rowing-machine';
  if (has(/卧推凳/)) return 'chair';
  if (has(/瑜伽垫|拉伸垫|平衡垫|阅读垫|阅读地毯/)) return 'yoga-mat';
  if (has(/健身球/)) return 'gym-ball';
  if (has(/体重秤/)) return 'scale';
  if (has(/毛巾架/)) return 'towel-rack';
  // 音乐 / 书房 / 舞台
  if (has(/钢琴/)) return 'piano';
  if (has(/吉他/)) return 'guitar';
  if (has(/旧唱机|唱片机/)) return 'record-player';
  if (has(/麦克风|录音麦/)) return 'mic';
  if (has(/音箱|音响/)) return 'speaker';
  if (has(/黑板|黑板报|白板/)) return 'blackboard';
  if (has(/地球仪/)) return 'globe';
  if (has(/画架|画布架/)) return 'easel';
  if (has(/小舞台|合唱台阶/)) return 'stage';
  if (has(/取书梯|梯子|康复训练梯/)) return 'ladder';
  if (has(/值日表/)) return 'notice-board';
  // 收纳 / 货架 / 柜台
  if (has(/糖果架|薯片架|巧克力架|泡面架|牛奶架|文具架|电池架|小五金架|报刊架|杂志架|作业架|乐器架|古籍架|调料架|育苗架|帆布袋架|纸张架|工具架|零食架|展示架/)) return 'shelf-rack';
  if (has(/糖果柜/)) return 'shelf-rack';
  if (has(/热饮柜|饮料柜|鲜食柜/)) return 'freezer';
  if (has(/关东煮台/)) return 'stove';
  if (has(/购物篮|点心篮/)) return 'basket';
  if (has(/取号机|复印机|打印机/)) return 'printer';
  if (has(/微波炉/)) return 'microwave';
  if (has(/票据盒|堆肥箱|玩具箱|备用零件箱|备用被褥/)) return 'crate';
  if (has(/留言本|留言簿|借书登记本|会员登记本/)) return 'book-stack';
  if (has(/实验台/)) return 'lab-bench';
  if (has(/阅览桌|自习桌|图纸桌|写作桌|记录台|发言台|装订台|包装台|修理台|静物台|颜料台/)) return 'workbench';
  // 玄关 / 家居 / 杂物
  if (has(/晾衣架|晾干架/)) return 'drying-rack';
  if (has(/衣帽架|衣架/)) return 'coat-rack';
  if (has(/遮阳伞/)) return 'parasol';
  if (has(/香薰蜡烛/)) return 'candle';
  if (has(/行李箱/)) return 'suitcase';
  if (has(/工具墙|工具箱/)) return 'toolbox';
  if (has(/花圃|花畦|菜畦|花丛|香草角|番茄架|胡萝卜畦|生菜畦|玫瑰丛|郁金香花圃/)) return 'plant';
  // 图标类别兜底（只用于名字没覆盖到、但类别明确的物件）
  const byIcon = {
    sofa: 'sofa', bed: 'bed-single', chair: 'chair', 'wood-table': 'workbench', cabinet: 'cabinet', books: 'bookshelf',
    bulb: 'floor-lamp', plant: 'plant', coffee: 'coffee-machine', desktop: 'desk', tv: 'tv', faucet: 'sink',
    'service-bell': 'counter', 'frying-pan': 'stove', fire: 'oven', ice: 'fridge', snowflake: 'freezer',
    mirror: 'mirror', shower: 'shower', bathtub: 'bathtub', toilet: 'toilet', frame: 'notice-board', box: 'crate',
    runner: 'treadmill', bike: 'exercise-bike', weightlift: 'weights', biceps: 'squat-rack', row: 'rowing-machine',
    meditate: 'yoga-mat', ball: 'gym-ball', scale: 'scale', toolbox: 'toolbox', guitar: 'guitar', piano: 'piano',
    speaker: 'speaker', microphone: 'mic', 'studio-mic': 'mic', note: 'record-player', notes: 'record-player',
    globe: 'globe', parasol: 'parasol', luggage: 'suitcase', candle: 'candle', ladder: 'ladder', basket: 'basket',
  };
  return byIcon[iconId] || '';
}

function resolveObjectArtKey(name, icon) {
  const key = objectArtKey(name, icon);
  return key && OBJECT_ART[key] ? key : `generic-${icon}`;
}

const GENERIC_ART_CACHE = new Map();

// 通用兜底：把 16×16 像素图标以 2× 重绘在一张更大的画布里，并加上独立绘制的木质底座与投影。
// 结果仍然不是“图标直接放大”：有独立的艺术网格、底座、高光与 data-object-art 标记。
function genericObjectArt(iconEmoji, iconId) {
  const cacheKey = `${iconId}|${iconEmoji || ''}`;
  if (GENERIC_ART_CACHE.has(cacheKey)) return GENERIC_ART_CACHE.get(cacheKey);
  const rects = [];
  const add = (x, y, w, h, color) => rects.push([x, y, w, h, color]);
  const ink = '#2c2a33';
  // 木质底座（比图标画布更宽，形成家具/陈设的体量）
  add(2, 30, 30, 1.4, ink);
  add(1.4, 31, 31.2, 4, ink);
  add(2.4, 31.4, 28.8, 3.2, '#b97842');
  add(2.4, 31.4, 28.8, 1, '#f0cb90');
  add(3.4, 32.6, 8, 0.8, '#d9a05e');
  add(22, 32.6, 7, 0.8, '#d9a05e');
  add(3, 35, 4, 1, ink);
  add(27, 35, 4, 1, ink);
  // 原 16×16 图标以 2× 重绘在画布上方；轮廓由原像素直接构成，并非 SVG 缩放
  const rows = floorIconRows(iconEmoji) || [];
  const cell = 2;
  for (let y = 0; y < 16; y++) {
    const row = rows[y] || '';
    let x = 0;
    while (x < 16) {
      const ch = row[x] || '.';
      if (ch === '.') { x++; continue; }
      let end = x + 1;
      while (end < 16 && (row[end] || '.') === ch) end++;
      const fill = FLOOR_ICON_PALETTE[ch];
      if (fill) add(1 + x * cell, y * cell, (end - x) * cell, cell, fill);
      x = end;
    }
  }
  const art = { w: 34, h: 36, rects };
  GENERIC_ART_CACHE.set(cacheKey, art);
  return art;
}

const KIND_ICON = {
  apartment: '🏠',
  home: '🏠',
  house: '🏡',
  clinic: '🩺',
  school: '🏫',
  townhall: '🏛️',
  library: '📖',
  cafe: '☕',
  store: '🏪',
  workshop: '🛠️',
  studio: '🎨',
  garden: '🌷',
  bookstore: '📚',
  gym: '🏋️',
};

const RUG_PALETTES = [
  { fill: '#f2cab9', line: '#d58f75', motif: '#fff4e2' }, // 珊瑚
  { fill: '#f2dca7', line: '#d2a755', motif: '#fffaf0' }, // 蜂蜜
  { fill: '#d3e4d6', line: '#8fb49a', motif: '#fffaf0' }, // 薄荷
  { fill: '#d8e3ec', line: '#93afc4', motif: '#fffaf0' }, // 浅蓝
  { fill: '#e6d4ea', line: '#b08fbe', motif: '#fffaf0' }, // 梅子
  { fill: '#ead3bd', line: '#c1936f', motif: '#fffaf0' }, // 陶土
];

// ---------- 地板纹理（<pattern> 定义，随 SVG 内联，无外部资源） ----------
const PATTERNS = {
  wood: {
    w: 96, h: 24,
    body: `<rect width="96" height="24" fill="#f2dfbc"/><rect y="23" width="96" height="1" fill="#dfc59a"/><rect x="33" y="0" width="1" height="23" fill="#e7d0a9"/><rect x="75" y="12" width="1" height="12" fill="#e7d0a9"/>`,
  },
  wood2: {
    w: 96, h: 24,
    body: `<rect width="96" height="24" fill="#e9d1a7"/><rect y="23" width="96" height="1" fill="#d1b284"/><rect x="33" y="0" width="1" height="23" fill="#dcbe94"/><rect x="75" y="12" width="1" height="12" fill="#dcbe94"/>`,
  },
  carpet: {
    w: 28, h: 28,
    body: `<rect width="28" height="28" fill="#ebdac0"/><rect x="6" y="6" width="2" height="2" fill="#dcc6a2"/><rect x="19" y="18" width="2" height="2" fill="#dcc6a2"/>`,
  },
  checker: {
    w: 56, h: 56,
    body: `<rect width="56" height="56" fill="#f6ead2"/><rect width="28" height="28" fill="#efdec0"/><rect x="28" y="28" width="28" height="28" fill="#efdec0"/>`,
  },
  bath: {
    w: 32, h: 32,
    body: `<rect width="32" height="32" fill="#e3efed"/><rect y="31" width="32" height="1" fill="#c9e2dd"/><rect x="31" width="1" height="32" fill="#c9e2dd"/>`,
  },
  tile: {
    w: 38, h: 38,
    body: `<rect width="38" height="38" fill="#f0e6d2"/><rect y="37" width="38" height="1" fill="#dfd1b8"/><rect x="37" width="1" height="38" fill="#dfd1b8"/>`,
  },
  gym: {
    w: 64, h: 64,
    body: `<rect width="64" height="64" fill="#e8d3c3"/><rect y="63" width="64" height="1" fill="#d6bca9"/><rect x="63" width="1" height="64" fill="#d6bca9"/><rect x="8" y="8" width="4" height="4" fill="#f0e0d3"/><rect x="36" y="36" width="4" height="4" fill="#f0e0d3"/>`,
  },
  grass: {
    w: 40, h: 40,
    body: `<rect width="40" height="40" fill="#dfe9c8"/><rect x="7" y="10" width="2" height="5" fill="#b9d2a4"/><rect x="11" y="8" width="2" height="7" fill="#c5d9ae"/><rect x="26" y="25" width="2" height="5" fill="#b9d2a4"/><rect x="30" y="23" width="2" height="7" fill="#c5d9ae"/><rect x="18" y="33" width="3" height="3" fill="#f3dca4"/>`,
  },
  deck: {
    w: 64, h: 16,
    body: `<rect width="64" height="16" fill="#e5d5b1"/><rect y="15" width="64" height="1" fill="#ceb88e"/><rect x="21" width="1" height="15" fill="#d6c29a"/><rect x="48" width="1" height="15" fill="#d6c29a"/>`,
  },
};

// 房间 id / 名字里出现这些词时换一种地板，让每栋楼的质感不太一样。
function roomTheme(room, index) {
  const s = `${room?.id || ''} ${room?.name || ''}`.toLowerCase();
  if (/(bath|shower|laundry|wash|toilet|wc|淋浴|浴|洗衣|洗手|厕)/.test(s)) return 'bath';
  if (/(balcony|terrace|deck|观景|露台|阳台)/.test(s)) return 'deck';
  if (/(garden|greenhouse|flower|veg|seed|花圃|菜畦|温室|种子|花园|茶座)/.test(s)) return 'grass';
  if (/(kitchen|bakery|pantry|cafe|coffee|\bbar\b|厨房|烘焙|茶水|灶|咖啡|吧台)/.test(s)) return 'checker';
  if (/(gym|fitness|cardio|strength|stretch|studio|locker|操课|拉伸|力量|有氧|健身|更衣)/.test(s)) return 'gym';
  if (/(clinic|consult|pharmacy|treatment|observation|rehab|lab|waiting|nurse|store|shop|snack|cold|daily|checkout|stock|archive|storage|shed|药房|诊|留观|治疗|康复|实验|候诊|药|货架|零食|冷藏|日用|仓库|收银|卖场|档案|储藏|工具棚)/.test(s)) return 'tile';
  if (/(office|mayor|meeting|council|hall|gallery|lobby|reception|workshop|carpentry|material|sanding|repair|paint|tool|front-desk|办公|会议|议事|多功能|展|大厅|接待|木工|材料|打磨|修理|上漆|工具|前台|画室|教室|class)/.test(s)) return 'wood';
  if (/(bedroom|study|read|library|book|shelves|stacks|living|seating|lounge|rest|children|writing|music|卧室|书房|阅读|图书|自习|绘本|写作|休息|客厅|书架|旧书|儿童|音乐)/.test(s)) return 'carpet';
  return ['wood', 'carpet', 'wood', 'tile'][index % 4];
}

function svgKey(interior, floorIndex) {
  const id = String(interior?.id ?? 'plan').replace(/[^a-zA-Z0-9_-]/g, '') || 'plan';
  return `${id}-${floorIndex}`;
}

// ---------- 楼层 / 房间布局 ----------
function resolveFloor(interior, floorIndex) {
  const floors = Array.isArray(interior?.floors) ? interior.floors : [];
  if (!floors.length) return { floors, index: 0, floor: null };
  const raw = Number(floorIndex);
  const index = Number.isFinite(raw) ? Math.min(floors.length - 1, Math.max(0, Math.trunc(raw))) : 0;
  return { floors, index, floor: floors[index] };
}

function computeLayout(interior, floorIndex) {
  const { floors, index, floor } = resolveFloor(interior, floorIndex);
  const source = Array.isArray(floor?.rooms) ? floor.rooms.filter((r) => r && typeof r === 'object') : [];
  const rooms = [];
  if (source.length === 1) {
    rooms.push({ room: source[0], x: INNER.x, y: INNER.y, w: INNER.w, h: INNER.h, row: 'single', column: 0, seq: 0 });
  } else if (source.length >= 2) {
    const topCount = Math.ceil(source.length / 2);
    const bottomCount = source.length - topCount;
    const topW = INNER.w / topCount;
    const bottomW = INNER.w / bottomCount;
    for (let i = 0; i < topCount; i++) {
      rooms.push({ room: source[i], x: INNER.x + i * topW, y: INNER.y, w: topW, h: ROW_H, row: 'top', column: i, seq: i });
    }
    for (let i = 0; i < bottomCount; i++) {
      rooms.push({
        room: source[topCount + i], x: INNER.x + i * bottomW, y: BOTTOM_Y, w: bottomW, h: ROW_H,
        row: 'bottom', column: i, seq: topCount + i,
      });
    }
  }
  return { floors, floorIndex: index, floor, rooms, corridor: source.length >= 2 };
}

/**
 * 每层的人物脚底锚点（1000×620 SVG 坐标）。
 * 每间房一排，锚点横向 58+ 单位一个、落在房间下方空地/地毯上，避开门、窗、标题和设施标签。
 * 顺序按列交叉：先给每间房各一个，再给第二列……这样人数少时也能自然分散到不同房间。
 * @param {object} interior interiorFor() 的返回值
 * @param {number} floorIndex 楼层下标（越界会夹到合法范围）
 * @returns {Array<{x:number,y:number}>}
 */
export function interiorFloorSpots(interior, floorIndex) {
  const layout = computeLayout(interior, floorIndex);
  const perRoom = layout.rooms.map((box) => {
    const columns = Math.max(4, Math.min(14, Math.round(box.w / 63)));
    const span = box.w - SPOT_MARGIN * 2;
    const y = Math.round(box.y + box.h - SPOT_BOTTOM);
    const row = [];
    for (let i = 0; i < columns; i++) {
      row.push({ x: Math.round(box.x + SPOT_MARGIN + ((i + 0.5) * span) / columns), y });
    }
    return row;
  });
  const spots = [];
  const maxColumns = perRoom.reduce((max, row) => Math.max(max, row.length), 0);
  for (let column = 0; column < maxColumns; column++) {
    for (const row of perRoom) {
      if (row[column]) spots.push(row[column]);
    }
  }
  return spots;
}

// ---------- SVG 片段 ----------
function defsSvg(key) {
  const pieces = [];
  for (const [name, pattern] of Object.entries(PATTERNS)) {
    pieces.push(`<pattern id="ip-${key}-${name}" width="${pattern.w}" height="${pattern.h}" patternUnits="userSpaceOnUse">${pattern.body}</pattern>`);
  }
  pieces.push(`<pattern id="ip-${key}-dots" width="46" height="46" patternUnits="userSpaceOnUse"><rect x="10" y="10" width="2" height="2" fill="#e9d8ba"/><rect x="33" y="33" width="2" height="2" fill="#e9d8ba"/></pattern>`);
  return `<defs>${pieces.join('')}</defs>`;
}

// 平面图页眉：弹窗标题已经显示建筑名与简介，这里只保留小号建筑标识 + 当前楼层大标题 + 楼层胶囊，
// 避免和弹窗 header 重复；完整建筑名仍在根 <title>/aria-label 里，便于无障碍和独立使用。
function headerSvg(interior, floor, floorIndex, totalFloors) {
  const parts = [];
  const icon = KIND_ICON[interior?.kind] || '🏠';
  const name = esc(interior?.name || '建筑');
  const floorName = String(floor.name || `${floorIndex + 1}F`);
  const floorLabel = String(floor.label || '');
  const titleText = floorLabel && !floorName.includes(floorLabel) ? `${floorName} · ${floorLabel}` : floorName;
  const right = PLAN.x + PLAN.w; // 956

  parts.push(`<rect x="${PLAN.x + 3}" y="27" width="40" height="40" rx="11" fill="${INK}" opacity=".14"/>`);
  parts.push(`<rect x="${PLAN.x}" y="24" width="40" height="40" rx="11" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/>`);
  parts.push(floorIconGroup(icon, {
    x: PLAN.x + (40 - HEADER_ICON_SIZE) / 2,
    y: 24 + (40 - HEADER_ICON_SIZE) / 2,
    size: HEADER_ICON_SIZE,
  }));
  parts.push(`<text x="96" y="35" font-size="10" font-weight="700" fill="${INK_FAINT}" letter-spacing="1.2">${name} · 室内平面图</text>`);
  parts.push(`<text x="96" y="61" font-size="22" font-weight="800" fill="${INK}">${esc(titleText)}</text>`);

  // 楼层胶囊
  const pillText = `第 ${floorIndex + 1} / ${totalFloors} 层`;
  const pillW = Math.ceil(textWidth(pillText, 12.5)) + 44;
  const pillX = right - pillW;
  parts.push(`<rect x="${fmt(pillX + 2)}" y="34" width="${fmt(pillW)}" height="28" rx="14" fill="${INK}" opacity=".14"/>`);
  parts.push(`<rect x="${fmt(pillX)}" y="32" width="${fmt(pillW)}" height="28" rx="14" fill="${FOREST}"/>`);
  parts.push(`<circle cx="${fmt(pillX + 15)}" cy="46" r="4" fill="${GOLD}"/>`);
  parts.push(`<text x="${fmt(pillX + 25)}" y="51" font-size="12.5" font-weight="800" fill="${PAPER}">${esc(pillText)}</text>`);

  return parts.join('');
}

// 外墙上的窗：用浅蓝窗玻璃 + 奶白窗格，盖在深色外墙上。
function windowH(cx, cy) {
  return `<rect x="${fmt(cx - 34)}" y="${fmt(cy - 6)}" width="68" height="12" rx="2.5" fill="#c7e8e8" stroke="${INK}" stroke-width="2.2"/>`
    + `<rect x="${fmt(cx - 29)}" y="${fmt(cy - 2)}" width="24" height="4" rx="1" fill="#f4fcfc"/>`
    + `<rect x="${fmt(cx + 5)}" y="${fmt(cy - 2)}" width="24" height="4" rx="1" fill="#f4fcfc"/>`;
}

function windowV(cx, cy) {
  return `<rect x="${fmt(cx - 6)}" y="${fmt(cy - 34)}" width="12" height="68" rx="2.5" fill="#c7e8e8" stroke="${INK}" stroke-width="2.2"/>`
    + `<rect x="${fmt(cx - 2)}" y="${fmt(cy - 29)}" width="4" height="24" rx="1" fill="#f4fcfc"/>`
    + `<rect x="${fmt(cx - 2)}" y="${fmt(cy + 5)}" width="4" height="24" rx="1" fill="#f4fcfc"/>`;
}

function windowsForRoom(box) {
  const out = [];
  const count = box.w >= 640 ? 3 : box.w >= 380 ? 2 : 1;
  if (box.row === 'top' || box.row === 'single') {
    for (let i = 0; i < count; i++) {
      out.push(windowH(box.x + (box.w * (i + 0.5)) / count, PLAN.y + WALL / 2));
    }
  }
  if (box.row === 'bottom' || box.row === 'single') {
    for (let i = 0; i < count; i++) {
      out.push(windowH(box.x + (box.w * (i + 0.5)) / count, PLAN.y + PLAN.h - WALL / 2));
    }
  }
  // 靠外边墙的房间再加一扇侧窗，让两边的外墙不至于太素。
  const sideY = box.y + box.h * 0.36;
  if (box.x <= INNER.x + 0.5) out.push(windowV(PLAN.x + WALL / 2, sideY));
  if (box.x + box.w >= INNER.x + INNER.w - 0.5) out.push(windowV(PLAN.x + PLAN.w - WALL / 2, sideY));
  return out.join('');
}

// 在一条横墙上挖出门洞，返回若干段墙。
function wallWithGaps(x0, x1, y, gaps) {
  const cut = gaps
    .map(([a, b]) => [Math.max(x0, a), Math.min(x1, b)])
    .filter(([a, b]) => b > a + 0.01)
    .sort((p, q) => p[0] - q[0]);
  const out = [];
  let cursor = x0;
  for (const [a, b] of cut) {
    if (a > cursor + 0.01) out.push(`<rect x="${fmt(cursor)}" y="${fmt(y)}" width="${fmt(a - cursor)}" height="${PARTITION}" fill="${INK}"/>`);
    cursor = Math.max(cursor, b);
  }
  if (cursor < x1 - 0.01) out.push(`<rect x="${fmt(cursor)}" y="${fmt(y)}" width="${fmt(x1 - cursor)}" height="${PARTITION}" fill="${INK}"/>`);
  return out.join('');
}

// 房门位置：上排房间开在正中；下排房间稍微错开一点，避免上下两扇门的开启弧线在走廊里挤成一团。
function doorCenter(box) {
  if (box.row === 'bottom') return box.x + box.w / 2 + Math.min(44, box.w * 0.1);
  return box.x + box.w / 2;
}

function doorArcTop(cx) {
  const left = cx - DOOR / 2;
  const right = cx + DOOR / 2;
  return `<path d="M ${fmt(left)} ${fmt(CORRIDOR_Y)} L ${fmt(left)} ${fmt(CORRIDOR_Y + DOOR)} A ${DOOR} ${DOOR} 0 0 0 ${fmt(right)} ${fmt(CORRIDOR_Y)}" fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round" opacity=".42"/>`;
}

function doorArcBottom(cx) {
  const left = cx - DOOR / 2;
  const right = cx + DOOR / 2;
  const base = CORRIDOR_Y + CORRIDOR_H;
  return `<path d="M ${fmt(left)} ${fmt(base)} L ${fmt(left)} ${fmt(base - DOOR)} A ${DOOR} ${DOOR} 0 0 1 ${fmt(right)} ${fmt(base)}" fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round" opacity=".42"/>`;
}

function entryArc() {
  const x = INNER.x;
  return `<path d="M ${fmt(x)} ${fmt(ENTRY_Y)} L ${fmt(x + DOOR_LEAF)} ${fmt(ENTRY_Y)} A ${DOOR_LEAF} ${DOOR_LEAF} 0 0 1 ${fmt(x)} ${fmt(ENTRY_Y + DOOR_LEAF)}" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>`;
}

// 地毯/长条织毯：两端的流苏 + 奶白内框 + 中间的小菱形织纹，让锚点区看起来像一块真正的地毯。
function rugSvg(x, y, w, h, palette) {
  const cy = y + h / 2;
  const out = [];
  const tassels = Math.max(2, Math.round(h / 12));
  for (let i = 0; i < tassels; i++) {
    const ty = y + 6 + ((h - 12) * i) / (tassels - 1);
    out.push(`<rect x="${fmt(x - 5)}" y="${fmt(ty)}" width="5" height="2" fill="${palette.line}"/>`);
    out.push(`<rect x="${fmt(x + w)}" y="${fmt(ty)}" width="5" height="2" fill="${palette.line}"/>`);
  }
  out.push(`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="7" fill="${palette.fill}" stroke="${palette.line}" stroke-width="2"/>`);
  out.push(`<rect x="${fmt(x + 7)}" y="${fmt(y + 7)}" width="${fmt(w - 14)}" height="${fmt(h - 14)}" rx="4" fill="none" stroke="${palette.motif}" stroke-width="2" opacity=".88"/>`);
  out.push(`<rect x="${fmt(x + 14)}" y="${fmt(cy - 1)}" width="${fmt(w - 28)}" height="2" fill="${palette.motif}" opacity=".45"/>`);
  for (const fraction of [0.1, 0.5, 0.9]) {
    const cx = x + w * fraction;
    out.push(`<path d="M ${fmt(cx)} ${fmt(cy - 5)} L ${fmt(cx + 6)} ${fmt(cy)} L ${fmt(cx)} ${fmt(cy + 5)} L ${fmt(cx - 6)} ${fmt(cy)} Z" fill="${palette.motif}" opacity=".92"/>`);
  }
  return out.join('');
}

// ---------- 场景物件：布局 ----------
const round1 = (value) => Math.round(Number(value) * 10) / 10;

function sanitizeId(value) {
  return String(value ?? '').replace(/[^a-zA-Z0-9_-]/g, '-').replace(/^-+|-+$/g, '') || 'x';
}

function publicObject(obj) {
  return { id: obj.id, name: obj.name, icon: obj.icon, fx: obj.fx, x: obj.x, y: obj.y, w: obj.w, h: obj.h };
}

function fitsInSegment(segment, items) {
  if (!items.length) return true;
  const needed = items.reduce((sum, item) => sum + item.w, 0) + 8 * (items.length - 1);
  return needed <= segment[1] - segment[0] + 0.01;
}

function placeBackGroup(items, segment, box) {
  if (!items.length) return;
  const sumW = items.reduce((sum, item) => sum + item.w, 0);
  const segW = segment[1] - segment[0];
  const gap = Math.min(40, Math.max(8, (segW - sumW) / (items.length + 1)));
  const total = sumW + gap * (items.length - 1);
  let x = segment[0] + (segW - total) / 2;
  for (const item of items) {
    const jitter = hashText(`${item.id}|back`) % 3;
    item.x = round1(x);
    item.y = round1(box.y + BACK_BOTTOM - jitter - item.h);
    item.slot = 'back';
    x += item.w + gap;
  }
}

// 把靠墙物件放进可用段（上排房间一段；下排房间避开门的通道，左右两段）。
function assignBackSpecs(specs, segments, box) {
  if (!specs.length) return;
  const usable = segments.filter(([a, b]) => b - a >= OBJECT_MIN_SIZE).map(([a, b]) => [a, b]);
  if (!usable.length) usable.push([box.x + OBJECT_MARGIN, box.x + box.w - OBJECT_MARGIN]);
  let best = null;
  if (usable.length === 1) {
    if (fitsInSegment(usable[0], specs)) best = { left: specs, right: [] };
  } else if (specs.length <= 8) {
    let bestScore = Infinity;
    for (let mask = 0; mask < (1 << specs.length); mask++) {
      const left = [];
      const right = [];
      for (let i = 0; i < specs.length; i++) ((mask >> i) & 1 ? left : right).push(specs[i]);
      if (!fitsInSegment(usable[0], left) || !fitsInSegment(usable[1], right)) continue;
      const lw = left.reduce((sum, item) => sum + item.w, 0);
      const rw = right.reduce((sum, item) => sum + item.w, 0);
      const emptyPenalty = left.length && right.length ? 0 : 2000;
      const score = Math.abs(lw - rw) + emptyPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = { left, right };
      }
    }
  }
  if (!best) {
    // 兜底：放进最大可用段；极端情况下缩一点宽度，但保持 40–70 的物件尺寸。
    const seg = [...usable].sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
    const segW = seg[1] - seg[0];
    const sumW = specs.reduce((sum, item) => sum + item.w, 0);
    const needed = sumW + 4 * Math.max(0, specs.length - 1);
    if (needed > segW) {
      const available = Math.max(OBJECT_MIN_SIZE * specs.length, segW - 4 * Math.max(0, specs.length - 1));
      const scale = Math.min(1, available / Math.max(1, sumW));
      for (const item of specs) item.w = Math.max(OBJECT_MIN_SIZE, Math.round(item.w * scale));
    }
    best = seg === usable[0] ? { left: specs, right: [] } : { left: [], right: specs };
  }
  const leftSeg = usable[0];
  const rightSeg = usable[1] || usable[0];
  if (best.left.length) placeBackGroup(best.left, leftSeg, box);
  if (best.right.length) placeBackGroup(best.right, rightSeg, box);
}

function buildFloorObjects(layout) {
  const objects = [];
  if (!layout || !layout.floor) return objects;
  const floorKey = sanitizeId(layout.floor.id || `${layout.floorIndex + 1}f`);
  for (const box of layout.rooms) {
    const room = box.room || {};
    const roomKey = sanitizeId(room.id || `room-${box.seq}`);
    const facilities = Array.isArray(room.facilities) ? room.facilities.filter((f) => f && typeof f === 'object') : [];
    if (!facilities.length) continue;
    const specs = facilities.map((facility, index) => {
      const name = String(facility.name || '物件').trim() || '物件';
      const iconEmoji = facility.icon || '';
      const icon = floorIconId(iconEmoji);
      let [w, h] = objectSize(name, icon);
      w = Math.min(OBJECT_MAX_SIZE, Math.max(OBJECT_MIN_SIZE, Math.round(w)));
      h = Math.min(OBJECT_MAX_SIZE, Math.max(OBJECT_MIN_SIZE, Math.round(h)));
      return {
        id: `obj-${floorKey}-${box.seq}-${roomKey}-${index + 1}-${icon}`,
        name,
        icon,
        iconEmoji,
        fx: objectFx(name, icon),
        art: resolveObjectArtKey(name, icon),
        x: 0,
        y: 0,
        w,
        h,
        index,
        roomId: room.id || '',
        roomName: room.name || '',
        roomSeq: box.seq,
        box,
        slot: 'back',
      };
    });
    const count = specs.length;
    let frontCount = 0;
    if (count >= 5) frontCount = 2;
    else if (count === 4) frontCount = box.w >= 700 ? 1 : 2;
    else if (count >= 2) frontCount = 1;
    const sorted = [...specs].sort((a, b) => (b.w * b.h - a.w * a.h) || (a.index - b.index));
    const backSpecs = sorted.slice(0, count - frontCount);
    const frontSpecs = sorted.slice(count - frontCount);
    const roomHash = hashText(`${layout.floor.id || ''}|${room.id || box.seq}|${room.name || ''}`);

    let frontLeft = null;
    let frontRight = null;
    const placeFront = (spec, side) => {
      const jx = hashText(`${spec.id}|fx`) % 2;
      const jy = hashText(`${spec.id}|fy`) % 3;
      const x = side === 'left' ? box.x + OBJECT_MARGIN + jx : box.x + box.w - OBJECT_MARGIN - spec.w - jx;
      spec.x = round1(x);
      spec.y = round1(box.y + FRONT_BOTTOM - jy - spec.h);
      spec.slot = 'front';
      spec.side = side;
    };
    if (frontCount === 2) {
      const pair = [...frontSpecs].sort((a, b) => (b.w - a.w) || (a.index - b.index));
      const swap = roomHash % 2 === 1;
      frontLeft = swap ? pair[1] : pair[0];
      frontRight = swap ? pair[0] : pair[1];
      placeFront(frontLeft, 'left');
      placeFront(frontRight, 'right');
    } else if (frontCount === 1) {
      const single = frontSpecs[0];
      const onRight = roomHash % 2 === 0;
      if (onRight) {
        frontRight = single;
        placeFront(single, 'right');
      } else {
        frontLeft = single;
        placeFront(single, 'left');
      }
    }

    if (backSpecs.length) {
      const baseLeft = frontLeft ? frontLeft.x + frontLeft.w + OBJECT_GAP : box.x + OBJECT_MARGIN;
      const baseRight = frontRight ? frontRight.x - OBJECT_GAP : box.x + box.w - OBJECT_MARGIN;
      let segments = [];
      if (box.row === 'bottom') {
        // 下排房间的门在上墙，靠墙家具要给进门通道让位。
        const doorC = doorCenter(box);
        const cutL = doorC - DOOR / 2 - 8;
        const cutR = doorC + DOOR / 2 + 8;
        if (cutL > baseLeft) segments.push([baseLeft, Math.min(baseRight, cutL)]);
        if (cutR < baseRight) segments.push([Math.max(baseLeft, cutR), baseRight]);
      } else {
        segments.push([baseLeft, baseRight]);
      }
      if (!segments.some(([a, b]) => b - a >= OBJECT_MIN_SIZE)) {
        segments = [[baseLeft, Math.max(baseRight, baseLeft + OBJECT_MIN_SIZE)]];
      }
      assignBackSpecs(backSpecs, segments, box);
    }

    // 极端兜底：若某件物件没有拿到坐标，放进房间上墙区域（正常数据不会走到这里）。
    for (const spec of specs) {
      if (!Number.isFinite(spec.x) || !Number.isFinite(spec.y)) {
        spec.x = round1(box.x + OBJECT_MARGIN + ((spec.index * 46) % Math.max(1, box.w - 60)));
        spec.y = round1(box.y + BACK_BOTTOM - spec.h);
        spec.slot = 'back';
      }
    }
    objects.push(...specs.sort((a, b) => a.index - b.index));
  }
  return objects;
}

// 行走区域：外墙内的房间地板 + 走廊 + 各门洞/入口的连通矩形；start 为入口站位。
function floorWalkAreas(layout) {
  const areas = [];
  if (!layout || !layout.floor) return { areas, start: { x: 0, y: 0 } };
  if (layout.corridor) {
    areas.push({ x: INNER.x + 3, y: CORRIDOR_Y + 3, w: INNER.w - 6, h: CORRIDOR_H - 6 });
    // 左侧入口门洞（x 48..68，y 312..342），与走廊相接
    areas.push({ x: PLAN.x + 4, y: ENTRY_Y + 2, w: 20, h: ENTRY_H - 4 });
    for (const box of layout.rooms) {
      const doorX = doorCenter(box);
      if (box.row === 'top') {
        const y = box.y + box.h - 8;
        areas.push({ x: round1(doorX - 14), y: round1(y), w: 28, h: round1(CORRIDOR_Y + 6 - y) });
      } else if (box.row === 'bottom') {
        const y = CORRIDOR_Y + CORRIDOR_H - 6;
        areas.push({ x: round1(doorX - 14), y: round1(y), w: 28, h: round1(box.y + 8 - y) });
      }
    }
  }
  for (const box of layout.rooms) {
    areas.push({ x: round1(box.x + 3), y: round1(box.y + 3), w: round1(box.w - 6), h: round1(box.h - 6) });
  }
  let start = { x: 100, y: 336 };
  if (!layout.corridor) {
    const first = layout.rooms[0];
    start = first ? { x: round1(first.x + first.w / 2), y: round1(first.y + first.h - 24) } : { x: 0, y: 0 };
  }
  return { areas, start };
}

/**
 * 当前楼层的全部场景物件（与 SVG 中 data-object-id 一一对应）。
 * icon 是像素图标 id（如 sofa / bed），x/y/w/h 是物件包围盒；fx 是环境效果类型。
 * @param {object} interior interiorFor() 的返回值
 * @param {number} floorIndex
 * @returns {Array<{id:string,name:string,icon:string,fx:string,x:number,y:number,w:number,h:number}>}
 */
export function interiorFloorObjects(interior, floorIndex) {
  const layout = computeLayout(interior, floorIndex);
  return buildFloorObjects(layout).map(publicObject);
}

/**
 * 行走几何：areas 为人物脚底可走的矩形并集（房间地板 + 走廊 + 门洞/入口），
 * start 为入口站位，objects 与 interiorFloorObjects 相同（可用来做家具碰撞）。
 * @param {object} interior
 * @param {number} floorIndex
 * @returns {{areas:Array<{x:number,y:number,w:number,h:number}>,start:{x:number,y:number},objects:Array<object>}}
 */
export function interiorFloorWalk(interior, floorIndex) {
  const layout = computeLayout(interior, floorIndex);
  const objects = buildFloorObjects(layout).map(publicObject);
  const walk = floorWalkAreas(layout);
  return { areas: walk.areas, start: walk.start, objects };
}

// ---------- 场景物件：像素画与内联 SMIL 环境动画 ----------
function fxOverlaySvg(obj) {
  const { x, y, w, h, fx } = obj;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const out = [];
  if (fx === 'light') {
    const rx = w * 0.34;
    const ry = h * 0.3;
    const gy = y + h * 0.34;
    out.push(`<ellipse cx="${fmt(cx)}" cy="${fmt(gy)}" rx="${fmt(rx)}" ry="${fmt(ry)}" fill="#ffe6a3" opacity=".14"><animate attributeName="opacity" values=".08;.36;.12;.3;.08" dur="3.4s" repeatCount="indefinite"/></ellipse>`);
    out.push(`<circle cx="${fmt(cx)}" cy="${fmt(gy)}" r="${fmt(Math.min(4, w * 0.07))}" fill="#fff7d6" opacity=".55"><animate attributeName="opacity" values=".35;.9;.4;.8;.35" dur="3.4s" repeatCount="indefinite"/></circle>`);
  } else if (fx === 'tv' || fx === 'screen') {
    const rw = w * 0.52;
    const rh = h * 0.34;
    const rx0 = cx - rw / 2;
    const ry0 = y + h * 0.2;
    out.push(`<rect x="${fmt(rx0)}" y="${fmt(ry0)}" width="${fmt(rw)}" height="${fmt(rh)}" rx="2" fill="#d9f4f2" opacity=".1"><animate attributeName="opacity" values=".04;.34;.08;.26;.02;.3;.06" dur="2.5s" repeatCount="indefinite"/></rect>`);
    out.push(`<rect x="${fmt(rx0 + rw * 0.2)}" y="${fmt(ry0 + rh * 0.3)}" width="${fmt(rw * 0.6)}" height="1.4" fill="#ffffff" opacity=".4"><animate attributeName="opacity" values=".05;.55;.1;.4;.05" dur="1.7s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;0 ${fmt(rh * 0.4)};0 0" dur="2.6s" repeatCount="indefinite"/></rect>`);
  } else if (fx === 'water') {
    for (let i = 0; i < 3; i++) {
      const dx = cx + (i - 1) * Math.min(10, w * 0.16);
      const sy = y + h * 0.22 + i * 1.5;
      const fall = h * 0.42 + i * 2;
      const begin = (i * 0.55).toFixed(2);
      out.push(`<g><rect x="${fmt(dx - 1.5)}" y="${fmt(sy)}" width="3" height="6" rx="1.5" fill="#8ec9cf"><animate attributeName="opacity" values="0;.95;.4;0" dur="1.8s" begin="${begin}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;0 ${fmt(fall)}" dur="1.8s" begin="${begin}s" repeatCount="indefinite"/></rect></g>`);
    }
  } else if (fx === 'fire') {
    for (let i = 0; i < 3; i++) {
      const ex = cx + (i - 1) * Math.min(11, w * 0.15);
      const ey = y + h * 0.2;
      const r = Math.max(1.5, Math.min(3, w * 0.045));
      out.push(`<circle cx="${fmt(ex)}" cy="${fmt(ey)}" r="${fmt(r)}" fill="${i === 1 ? '#f7d98e' : '#e89a4a'}"><animate attributeName="opacity" values=".1;.9;.3;.75;.1" dur="${(1.3 + i * 0.25).toFixed(2)}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;0 ${fmt(-4 - i * 1.5)};0 0" dur="${(1.6 + i * 0.2).toFixed(2)}s" repeatCount="indefinite"/></circle>`);
    }
  } else if (fx === 'plant') {
    out.push(`<circle cx="${fmt(cx + w * 0.3)}" cy="${fmt(y + h * 0.28)}" r="1.3" fill="#7cb25a" opacity=".6"><animate attributeName="opacity" values=".1;.75;.2;.6;.1" dur="4.4s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;-3 6;1 12;0 0" dur="4.4s" repeatCount="indefinite"/></circle>`);
  } else if (fx === 'music') {
    for (let i = 0; i < 2; i++) {
      const nx = cx + (i ? w * 0.25 : -w * 0.3);
      const ny = y + h * 0.28 + i * 3;
      const color = i ? '#e0785c' : '#8c6a9e';
      const begin = (i * 1.1).toFixed(2);
      out.push(`<g fill="${color}" opacity=".85"><ellipse cx="${fmt(nx)}" cy="${fmt(ny)}" rx="2.6" ry="1.9" transform="rotate(-18 ${fmt(nx)} ${fmt(ny)})"/><rect x="${fmt(nx + 1.8)}" y="${fmt(ny - 8)}" width="1.6" height="8"/><path d="M ${fmt(nx + 1.8)} ${fmt(ny - 8)} q 3.6 .5 4.6 3.4" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/><animate attributeName="opacity" values="0;.85;.55;0" dur="3.6s" begin="${begin}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;${i ? 5 : -4} ${i ? -13 : -10};${i ? 8 : -7} ${i ? -22 : -19}" dur="3.6s" begin="${begin}s" repeatCount="indefinite"/></g>`);
    }
  } else if (fx === 'clock') {
    out.push(`<g><rect x="${fmt(cx - 1)}" y="${fmt(cy)}" width="2" height="${fmt(h * 0.24)}" rx="1" fill="${INK}"/><animateTransform attributeName="transform" type="rotate" values="-24 ${fmt(cx)} ${fmt(cy)};24 ${fmt(cx)} ${fmt(cy)};-24 ${fmt(cx)} ${fmt(cy)}" dur="1.5s" repeatCount="indefinite"/></g>`);
  } else if (fx === 'spin') {
    const r = Math.min(w, h) * 0.24;
    out.push(`<g fill="none" stroke="#8ec9cf" stroke-width="2.4" stroke-dasharray="5 4" opacity=".85"><circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}"/><animateTransform attributeName="transform" type="rotate" values="0 ${fmt(cx)} ${fmt(cy)};360 ${fmt(cx)} ${fmt(cy)}" dur="2.2s" repeatCount="indefinite"/></g>`);
    out.push(`<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r * 0.36)}" fill="#fffaf0" opacity=".8"><animate attributeName="opacity" values=".35;.8;.35" dur="1.1s" repeatCount="indefinite"/></circle>`);
  } else if (fx === 'steam') {
    for (let i = 0; i < 3; i++) {
      const sx = cx + (i - 1) * Math.min(9, w * 0.14);
      const sy = y + h * 0.16;
      const begin = (i * 0.6).toFixed(2);
      const dur = (2.5 + i * 0.35).toFixed(2);
      out.push(`<ellipse cx="${fmt(sx)}" cy="${fmt(sy)}" rx="${fmt(2.2 + i * 0.5)}" ry="${fmt(4 + i * 0.8)}" fill="#fffdf7" stroke="#e2d4b7" stroke-width=".8" opacity=".65"><animate attributeName="opacity" values="0;.7;.45;0" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;${i % 2 ? 2 : -2} ${fmt(-h * 0.3 - i * 2)}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></ellipse>`);
    }
  } else if (fx === 'wind') {
    for (let i = 0; i < 2; i++) {
      const ly = y + h * 0.3 + i * h * 0.2;
      const begin = (i * 0.7).toFixed(2);
      out.push(`<rect x="${fmt(x + w * 0.55)}" y="${fmt(ly)}" width="${fmt(w * 0.22)}" height="2" rx="1" fill="#bfe3e4" opacity="0"><animate attributeName="opacity" values="0;.8;.5;0" dur="2.1s" begin="${begin}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;${fmt(w * 0.3)} 0" dur="2.1s" begin="${begin}s" repeatCount="indefinite"/></rect>`);
    }
  } else if (fx === 'fridge') {
    for (let i = 0; i < 2; i++) {
      const sx = x + w * (i ? 0.68 : 0.28);
      const sy = y + h * (i ? 0.36 : 0.22);
      const begin = (i * 0.5).toFixed(2);
      out.push(`<path d="M ${fmt(sx)} ${fmt(sy - 4)} L ${fmt(sx + 1.2)} ${fmt(sy - 1.2)} L ${fmt(sx + 4)} ${fmt(sy)} L ${fmt(sx + 1.2)} ${fmt(sy + 1.2)} L ${fmt(sx)} ${fmt(sy + 4)} L ${fmt(sx - 1.2)} ${fmt(sy + 1.2)} L ${fmt(sx - 4)} ${fmt(sy)} L ${fmt(sx - 1.2)} ${fmt(sy - 1.2)} Z" fill="#fffaf0" opacity=".8"><animate attributeName="opacity" values=".1;.9;.3;.7;.1" dur="${(2.6 + i * 0.7).toFixed(2)}s" begin="${begin}s" repeatCount="indefinite"/></path>`);
    }
  } else if (fx === 'bed') {
    const zx = x + w * 0.72;
    const zy = y + h * 0.24;
    out.push(`<g fill="#858078" opacity=".6"><path d="M ${fmt(zx)} ${fmt(zy - 4)} h 7 v 2 l -5 2.5 h 5 v 2 h -7 v -2 l 5 -2.5 h -5 Z"/><animateTransform attributeName="transform" type="translate" values="0 0;3 -7;5 -13" dur="4.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.7;.4;0" dur="4.2s" repeatCount="indefinite"/></g>`);
    out.push(`<g fill="#858078" opacity=".5"><path d="M ${fmt(zx + 8)} ${fmt(zy - 10)} h 5 v 1.5 l -3.6 2 h 3.6 v 1.5 h -5 v -1.5 l 3.6 -2 h -3.6 Z"/><animateTransform attributeName="transform" type="translate" values="0 0;3 -6;4 -11" dur="4.2s" begin="1.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.6;.3;0" dur="4.2s" begin="1.1s" repeatCount="indefinite"/></g>`);
  }
  return out.join('');
}

function objectLabelSvg(obj) {
  const labelW = Math.max(30, Math.ceil(textWidth(obj.name, 9)) + 12);
  const room = obj.box;
  const lx = Math.min(Math.max(obj.x + obj.w / 2 - labelW / 2, room.x + 6), room.x + room.w - 6 - labelW);
  const ly = Math.max(room.y + 32, obj.y - 15);
  return `<g class="objectLabel" opacity="0" pointer-events="none" aria-hidden="true"><rect x="${fmt(lx)}" y="${fmt(ly)}" width="${fmt(labelW)}" height="15" rx="6" fill="#fffaf0" stroke="${INK}" stroke-width="1.2"/><text x="${fmt(lx + labelW / 2)}" y="${fmt(ly + 10.8)}" text-anchor="middle" font-size="9" font-weight="700" fill="${INK}">${esc(obj.name)}</text></g>`;
}

function objectArtMarkup(obj) {
  const artKey = obj.art || resolveObjectArtKey(obj.name, obj.icon);
  const generic = artKey.startsWith('generic-');
  const art = generic ? genericObjectArt(obj.iconEmoji, obj.icon) : (OBJECT_ART[artKey] || genericObjectArt(obj.iconEmoji, obj.icon));
  const rects = art.rects.map(([rx, ry, rw, rh, fill]) => `<rect x="${fmt(rx)}" y="${fmt(ry)}" width="${fmt(rw)}" height="${fmt(rh)}" fill="${fill}"/>`).join('');
  return `<g class="objectArt" data-object-art="${esc(artKey)}" data-px-icon="${esc(obj.icon)}" transform="translate(${fmt(obj.x)} ${fmt(obj.y)}) scale(${fmt(obj.w / art.w)} ${fmt(obj.h / art.h)})" shape-rendering="crispEdges">${rects}</g>`;
}

function objectSvg(obj) {
  const { x, y, w, h, name, id, icon, fx } = obj;
  const nameAttr = esc(name);
  const artMarkup = objectArtMarkup(obj);
  const sway = fx === 'plant'
    ? `<animateTransform attributeName="transform" type="rotate" values="-1.5 ${fmt(x + w / 2)} ${fmt(y + h)};1.5 ${fmt(x + w / 2)} ${fmt(y + h)};-1.5 ${fmt(x + w / 2)} ${fmt(y + h)}" dur="${(3.6 + (hashText(id) % 20) / 10).toFixed(1)}s" repeatCount="indefinite"/>`
    : '';
  const shadow = `<ellipse class="objectShadow" cx="${fmt(x + w / 2)}" cy="${fmt(y + h - 3)}" rx="${fmt(w * 0.43)}" ry="${fmt(Math.max(3.4, h * 0.08))}" fill="${INK}" opacity=".16"><animate attributeName="opacity" values=".12;.2;.12" dur="5.4s" repeatCount="indefinite"/></ellipse>`;
  const labels = objectLabelSvg(obj);
  return `<g class="interiorObject fx-${fx}" tabindex="0" focusable="true" role="button" aria-label="${nameAttr}" data-object-id="${esc(id)}" data-object-name="${nameAttr}" data-object-icon="${esc(icon)}" data-object-fx="${esc(fx)}" data-object-art="${esc(obj.art)}" data-facility="${nameAttr}" data-object-room="${esc(obj.roomId)}" data-object-x="${fmt(x)}" data-object-y="${fmt(y)}" data-object-w="${fmt(w)}" data-object-h="${fmt(h)}">`
    + `<title>${nameAttr}</title>`
    + `<rect class="objectHit" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="transparent" pointer-events="all"/>`
    + shadow
    + `<g class="objectPose${fx === 'plant' ? ' sway' : ''}">${sway}${artMarkup}</g>`
    + `<g class="objectFx fx-${fx}" aria-hidden="true">${fxOverlaySvg(obj)}</g>`
    + labels
    + `</g>`;
}

function roomContentSvg(box, objects = []) {
  const room = box.room;
  const out = [];
  const roomId = esc(room.id || `room-${box.seq}`);
  const roomName = esc(room.name || '房间');
  const theme = roomTheme(room, box.seq);
  const palette = RUG_PALETTES[hashText(`${room.id || ''}|${room.name || ''}`) % RUG_PALETTES.length];

  // 人物站的地毯（同时是房间下半部的视觉中心）
  out.push(rugSvg(box.x + RUG_INSET, box.y + box.h - RUG_TOP, box.w - RUG_INSET * 2, RUG_H, palette));

  // 房间标题：像素图标 + 房名
  out.push(floorIconGroup(room.icon, { x: box.x + 16, y: box.y + ROOM_TITLE_BASELINE - ROOM_ICON_SIZE, size: ROOM_ICON_SIZE }));
  out.push(`<text x="${fmt(box.x + 40)}" y="${fmt(box.y + ROOM_TITLE_BASELINE)}" font-size="15.5" font-weight="800" fill="${INK}" paint-order="stroke" stroke="${PAPER}" stroke-width="3.2" stroke-linejoin="round">${roomName}</text>`);

  // 场景物件：后排靠墙物件先画，再画前侧小件，保证层次；没有白色卡片，名称只在 <title>/悬停标签里。
  const ordered = [...objects].sort((a, b) => (a.y + a.h - (b.y + b.h)) || (a.index - b.index));
  for (const obj of ordered) out.push(objectSvg(obj));

  return `<g class="room" data-room="${roomId}" data-theme="${theme}" data-x="${fmt(box.x)}" data-y="${fmt(box.y)}" data-w="${fmt(box.w)}" data-h="${fmt(box.h)}">${out.join('')}</g>`;
}

function footerSvg(floorIndex, totalFloors) {
  return `<text x="${PLAN.x}" y="604" font-size="9.5" font-weight="700" fill="${INK_FAINT}" letter-spacing="1.2">纯纯镇 · 室内平面图</text>`
    + `<text x="${PLAN.x + PLAN.w}" y="604" text-anchor="end" font-size="9.5" font-weight="700" fill="${INK_FAINT}">第 ${floorIndex + 1} / ${totalFloors} 层</text>`;
}

function fallbackSvg(interior, index) {
  const name = esc(interior?.name || '室内平面图');
  return `<svg class="interiorFloorSvg" viewBox="0 0 1000 620" width="1000" height="620" preserveAspectRatio="xMidYMid meet" role="img" font-family="${FONT}" aria-label="${name} 平面图" data-floor="${index}">`
    + `<rect width="1000" height="620" fill="${BG}"/>`
    + `<text x="500" y="300" text-anchor="middle" font-size="24" font-weight="800" fill="${INK}">${name}</text>`
    + `<text x="500" y="334" text-anchor="middle" font-size="13" fill="${INK_SOFT}">这一层还没有布置房间</text>`
    + `</svg>`;
}

function openSvgTag(interior, floor, index, extraClass = '') {
  const label = `${interior?.name || '建筑'} · ${floor?.name || `${index + 1}F`}${floor?.label ? ` ${floor.label}` : ''} 平面图`;
  const cls = `interiorFloorSvg${extraClass ? ` ${extraClass}` : ''}`;
  return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet" role="img" font-family="${FONT}" aria-label="${esc(label)}" data-interior="${esc(interior?.id || '')}" data-floor="${index}" data-kind="${esc(interior?.kind || '')}">`;
}

/**
 * 画一层楼的俯视平面图，返回 SVG 字符串。
 * 只使用 rect / text / path / circle 与内联 <pattern>，不引用图片、网络字体或脚本。
 * @param {object} interior interiorFor() 的返回值
 * @param {number} floorIndex 楼层下标（越界会夹到合法范围）
 * @returns {string}
 */
export function interiorFloorSvg(interior, floorIndex) {
  const layout = computeLayout(interior, floorIndex);
  const { floors, floorIndex: index, floor, rooms } = layout;
  if (!floor || !rooms.length) return fallbackSvg(interior, index);
  const key = svgKey(interior, index);
  const objects = buildFloorObjects(layout);
  const out = [];

  // 页面底 + 标题
  out.push(defsSvg(key));
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${BG}"/>`);
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#ip-${key}-dots)"/>`);
  out.push(headerSvg(interior, floor, index, floors.length));

  // 平面图底座：投影、外墙、室内木地板底、各房间地板
  out.push(`<rect x="${PLAN.x + 7}" y="${PLAN.y + 8}" width="${PLAN.w}" height="${PLAN.h}" fill="${INK}" opacity=".16"/>`);
  out.push(`<rect x="${PLAN.x}" y="${PLAN.y}" width="${PLAN.w}" height="${PLAN.h}" fill="${INK}"/>`);
  out.push(`<rect x="${INNER.x}" y="${INNER.y}" width="${INNER.w}" height="${INNER.h}" fill="url(#ip-${key}-wood2)"/>`);
  for (const box of rooms) {
    const theme = roomTheme(box.room, box.seq);
    out.push(`<rect x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.w)}" height="${fmt(box.h)}" fill="url(#ip-${key}-${theme})"/>`);
  }

  // 走廊、隔墙、门洞、门扇与窗
  if (layout.corridor) {
    const topRooms = rooms.filter((b) => b.row === 'top');
    const bottomRooms = rooms.filter((b) => b.row === 'bottom');
    const topGaps = topRooms.map((b) => [doorCenter(b) - DOOR / 2, doorCenter(b) + DOOR / 2]);
    const bottomGaps = bottomRooms.map((b) => [doorCenter(b) - DOOR / 2, doorCenter(b) + DOOR / 2]);

    // 走廊两侧的墙
    out.push(wallWithGaps(INNER.x, INNER.x + INNER.w, CORRIDOR_Y - PARTITION, topGaps));
    out.push(wallWithGaps(INNER.x, INNER.x + INNER.w, CORRIDOR_Y + CORRIDOR_H, bottomGaps));
    // 同一排房间之间的竖向隔墙
    for (const box of rooms) {
      if (box.column > 0) {
        out.push(`<rect x="${fmt(box.x - PARTITION / 2)}" y="${fmt(box.y)}" width="${PARTITION}" height="${fmt(box.h)}" fill="${INK}"/>`);
      }
    }
    // 左侧外墙上的入口门洞（用走廊同款木地板把外墙打断）
    out.push(`<rect x="${PLAN.x}" y="${ENTRY_Y}" width="${WALL}" height="${ENTRY_H}" fill="url(#ip-${key}-wood2)"/>`);
    // 走廊长地毯和入口/走廊标牌
    out.push(rugSvg(126, CORRIDOR_Y + 12, 800, 32, RUG_PALETTES[0]));
    out.push(`<text x="146" y="${CORRIDOR_Y + 32}" font-size="10.5" font-weight="700" fill="${INK_SOFT}" paint-order="stroke" stroke="${PAPER}" stroke-width="2.4" stroke-linejoin="round">走廊</text>`);
    out.push(`<text x="86" y="${CORRIDOR_Y + 32}" font-size="10" font-weight="700" fill="${INK_SOFT}" paint-order="stroke" stroke="${PAPER}" stroke-width="2.4" stroke-linejoin="round">入口</text>`);
    // 门扇与开启弧线（画在地毯上方）
    for (const box of topRooms) out.push(doorArcTop(doorCenter(box)));
    for (const box of bottomRooms) out.push(doorArcBottom(doorCenter(box)));
    out.push(entryArc());
  }

  // 外窗（覆盖在外墙上）
  for (const box of rooms) out.push(windowsForRoom(box));

  // 房间内部：地毯、房名、可交互场景物件
  for (const box of rooms) out.push(roomContentSvg(box, objects.filter((obj) => obj.box === box)));

  // 页脚
  out.push(footerSvg(index, floors.length));

  return `${openSvgTag(interior, floor, index)}<title>${esc(`${interior?.name || '建筑'} · ${floor.name || `${index + 1}F`}${floor.label ? ` ${floor.label}` : ''} 平面图`)}</title>${out.join('')}</svg>`;
}
