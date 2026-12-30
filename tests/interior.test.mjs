// 室内平面图数据 / 渲染器 / 锚点的单元测试。
// 不启动服务器、不访问网络，直接构造 world 对象调用共享模块与 public/interior.js。
// 图标部分同时覆盖 shared/pixel-floor-icons.mjs：所有房间/设施/建筑 emoji 都必须有独立像素图标，
// 渲染出的平面图里不允许再出现 emoji 字形。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BASE_INDOOR_IDS,
  isIndoorLocation,
  interiorFor,
  residentFloorIndex,
} from '../shared/interiors.mjs';
import {
  FLOOR_HEIGHT,
  FLOOR_WIDTH,
  interiorFloorObjects,
  interiorFloorSpots,
  interiorFloorSvg,
  interiorFloorWalk,
} from '../public/interior.js';
import { floorIconGroup, floorIconId, floorIconName, floorIconSvg } from '../shared/pixel-floor-icons.mjs';
import { BUILDING_TYPES, INITIAL_BUILDINGS, LOCATIONS, PLOTS } from '../shared/layout.mjs';

const BASE_IDS = ['home', 'cafe', 'bookstore', 'gym', 'store'];
const DYNAMIC_KINDS = BUILDING_TYPES.map((type) => type.id);
const TYPE_BY_ID = Object.fromEntries(BUILDING_TYPES.map((type) => [type.id, type]));
const REQUIRED_DYNAMIC_KINDS = ['house', 'clinic', 'school', 'townhall', 'library', 'cafe', 'store', 'workshop', 'studio', 'garden'];

function initialWorld() {
  return { buildings: INITIAL_BUILDINGS.map((building) => ({ ...building })), residents: [] };
}

function dynamicWorld(kind, { name, built = true, plotId = 'plot-n' } = {}) {
  return {
    buildings: [{ id: plotId, plotId, kind, name: name ?? `测试${TYPE_BY_ID[kind]?.name ?? kind}`, built }],
    residents: [],
  };
}

function buildAllPlans() {
  const list = [];
  for (const id of BASE_IDS) list.push({ key: id, plan: interiorFor(initialWorld(), id) });
  for (const kind of DYNAMIC_KINDS) {
    const world = dynamicWorld(kind, { name: `测试${TYPE_BY_ID[kind].name}` });
    list.push({ key: kind, plan: interiorFor(world, 'plot-n') });
  }
  return list;
}

function assertPlanShape(plan, expected = {}) {
  assert.ok(plan && typeof plan === 'object', 'interiorFor 应该返回室内对象');
  assert.equal(typeof plan.id, 'string');
  assert.ok(plan.id.length > 0, '室内 id 不能为空');
  assert.equal(typeof plan.name, 'string');
  assert.ok(plan.name.trim().length > 0, '建筑名不能为空');
  assert.equal(typeof plan.subtitle, 'string');
  assert.ok(plan.subtitle.trim().length > 0, 'subtitle 不能为空');
  if (expected.id !== undefined) assert.equal(plan.id, expected.id);
  if (expected.name !== undefined) assert.equal(plan.name, expected.name);
  if (expected.kind !== undefined) assert.equal(plan.kind, expected.kind);
  assert.ok(Array.isArray(plan.floors), 'floors 必须是数组');
  assert.ok(plan.floors.length >= 2, `${plan.name} 至少要有 2 层`);

  const floorIds = new Set();
  for (const floor of plan.floors) {
    assert.equal(typeof floor.id, 'string');
    assert.ok(floor.id.length > 0, '楼层 id 不能为空');
    assert.ok(!floorIds.has(floor.id), `楼层 id 重复：${floor.id}`);
    floorIds.add(floor.id);
    assert.equal(typeof floor.name, 'string');
    assert.ok(floor.name.trim().length > 0, '楼层名不能为空');
    assert.equal(typeof floor.label, 'string');
    assert.ok(Array.isArray(floor.rooms), 'rooms 必须是数组');
    assert.ok(floor.rooms.length >= 2, `${plan.name}/${floor.name} 至少要有 2 个房间`);

    const roomIds = new Set();
    for (const room of floor.rooms) {
      assert.equal(typeof room.id, 'string');
      assert.ok(room.id.trim().length > 0, '房间 id 不能为空');
      assert.ok(!roomIds.has(room.id), `房间 id 重复：${room.id}`);
      roomIds.add(room.id);
      assert.equal(typeof room.name, 'string');
      assert.ok(room.name.trim().length > 0, '房间名不能为空');
      assert.equal(typeof room.icon, 'string');
      assert.ok(room.icon.trim().length > 0, `房间「${room.name}」缺少图标`);
      assert.ok(Array.isArray(room.facilities) && room.facilities.length >= 1, `房间「${room.name}」至少要有 1 个设施`);
      const facilityNames = new Set();
      for (const facility of room.facilities) {
        assert.equal(typeof facility.name, 'string');
        assert.ok(facility.name.trim().length > 0, `房间「${room.name}」存在无名设施`);
        assert.equal(typeof facility.icon, 'string');
        assert.ok(facility.icon.trim().length > 0, `设施「${facility.name}」缺少图标`);
        assert.ok(!facilityNames.has(facility.name), `同一个房间不应出现重名设施：${room.name}/${facility.name}`);
        facilityNames.add(facility.name);
      }
    }
  }
}

const ALL_PLANS = buildAllPlans();

// ---------- 像素图标辅助 ----------
function collectContentEmojis() {
  const emojis = new Set();
  for (const { plan } of ALL_PLANS) {
    for (const floor of plan.floors) {
      for (const room of floor.rooms) {
        emojis.add(room.icon);
        for (const facility of room.facilities) emojis.add(facility.icon);
      }
    }
  }
  return emojis;
}

function pixelIdOf(icon) {
  const match = floorIconSvg(icon).match(/data-px-icon="([^"]+)"/);
  assert.ok(match, `像素图标缺少 data-px-icon：${icon}`);
  return match[1];
}

const CONTENT_EMOJIS = collectContentEmojis();
// 从 public/interior.js 解析 KIND_ICON，保证建筑 emoji 也被覆盖（KIND_ICON 有 14 项映射，其中 🏠 复用，共 13 个唯一 emoji）。
const KIND_ICON_BLOCK = readFileSync(new URL('../public/interior.js', import.meta.url), 'utf8').match(/const KIND_ICON = \{([\s\S]*?)\};/);
assert.ok(KIND_ICON_BLOCK, 'public/interior.js 中应能解析出 KIND_ICON 映射');
const BUILDING_ICON_EMOJIS = [...KIND_ICON_BLOCK[1].matchAll(/:\s*'([^']+)'/g)].map((match) => match[1]);
const BUILDING_ICON_IDS = new Set(BUILDING_ICON_EMOJIS.map((emoji) => pixelIdOf(emoji)));
const ALL_EMOJIS = new Set([...CONTENT_EMOJIS, ...BUILDING_ICON_EMOJIS]);

// 场景物件：允许的 fx 类型，以及本模块带独立 SMIL 环境动画的 fx。
const ALLOWED_FX = new Set(['light', 'tv', 'screen', 'water', 'fire', 'plant', 'music', 'clock', 'fridge', 'bed', 'seat', 'steam', 'wind', 'spin', 'ambient']);
const ANIMATED_FX = new Set(['light', 'tv', 'screen', 'water', 'fire', 'plant', 'music', 'clock', 'fridge', 'bed', 'steam', 'wind', 'spin']);
// 所有物件至少有影子呼吸动画；常见 fx 另有专属内联 SMIL。

function parseObjectTags(svg) {
  return [...svg.matchAll(/<g class="interiorObject[^"]*"([^>]*)>/g)].map((match) => {
    const attrs = {};
    for (const attr of match[1].matchAll(/([a-zA-Z0-9:-]+)="([^"]*)"/g)) attrs[attr[1]] = attr[2];
    return attrs;
  });
}

function parseRoomRects(svg) {
  return [...svg.matchAll(/<g class="room" data-room="[^"]*" data-theme="[^"]*" data-x="([\d.]+)" data-y="([\d.]+)" data-w="([\d.]+)" data-h="([\d.]+)"/g)]
    .map((match) => ({ x: Number(match[1]), y: Number(match[2]), w: Number(match[3]), h: Number(match[4]) }));
}

// 每个 interiorObject 分组在 SVG 字符串中的片段（用于检查它的内联 SMIL / 子结构）。
function objectSlices(svg) {
  const starts = [...svg.matchAll(/<g class="interiorObject[^"]*"/g)].map((match) => match.index);
  return starts.map((start, i) => ({ start, end: starts[i + 1] ?? svg.length, slice: svg.slice(start, starts[i + 1] ?? svg.length) }));
}

function insideAnyArea(areas, x, y) {
  return areas.some((area) => x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h);
}

function insideAnyObject(objects, x, y) {
  return objects.some((obj) => x >= obj.x && x <= obj.x + obj.w && y >= obj.y && y <= obj.y + obj.h);
}

test('基础建筑与全部动态建筑 kind 都能取到结构完整的室内', () => {
  assert.deepEqual([...BASE_INDOOR_IDS].sort(), [...BASE_IDS].sort());
  assert.equal(ALL_PLANS.length, BASE_IDS.length + BUILDING_TYPES.length);
  for (const required of REQUIRED_DYNAMIC_KINDS) {
    assert.ok(DYNAMIC_KINDS.includes(required), `BUILDING_TYPES 缺少 ${required}`);
  }
  for (const { key, plan } of ALL_PLANS) {
    assert.ok(plan, `${key} 没有取到室内数据`);
    assertPlanShape(plan);
  }
  // 每种动态建筑都至少 2 层（garden 目前也是 2 层）
  for (const { key, plan } of ALL_PLANS) {
    assert.ok(plan.floors.length >= 2, `${key} 至少要有 2 层`);
  }
});

test('基础室内：名字、kind、楼层数正确，且不受空 world 影响', () => {
  const world = initialWorld();
  for (const id of BASE_IDS) {
    const loc = LOCATIONS.find((location) => location.id === id);
    assert.ok(loc, `LOCATIONS 缺少基础地点 ${id}`);
    assert.equal(isIndoorLocation(world, id), true);
    assert.equal(isIndoorLocation({}, id), true);

    const plan = interiorFor(world, id);
    assert.ok(plan, `${id} 应该有室内平面图`);
    assertPlanShape(plan, { id, name: loc.name, kind: id === 'home' ? 'apartment' : id });
    assert.equal(plan.floors.length, id === 'home' ? 3 : 2, `${id} 楼层数不符合设定`);

    // 没有 world.buildings 时，基础室内也照样能进
    const bare = interiorFor({}, id);
    assert.ok(bare);
    assert.equal(bare.name, loc.name);
  }

  const home = interiorFor({}, 'home');
  assert.equal(home.name, '纯纯公寓');
  assert.equal(home.kind, 'apartment');
  assert.equal(home.floors.length, 3);

  // interiorFor 返回的是模板副本，外部改动不会污染下一次调用
  const first = interiorFor(world, 'home');
  first.floors[0].rooms[0].name = '被改过的房间';
  first.floors[0].rooms[0].facilities[0].name = '被改过的设施';
  const second = interiorFor(world, 'home');
  assert.equal(second.floors[0].rooms[0].name, '共享客厅');
  assert.equal(second.floors[0].rooms[0].facilities[0].name, '沙发');
});

test('所有动态建筑 kind：可进入、名字取自 world.buildings，未建成则不可进入', () => {
  for (const kind of DYNAMIC_KINDS) {
    const type = TYPE_BY_ID[kind];
    const name = `${type.name}·测试屋`;
    const world = dynamicWorld(kind, { name });
    assert.equal(isIndoorLocation(world, 'plot-n'), true, `${kind} 已建成应可进入`);
    const plan = interiorFor(world, 'plot-n');
    assert.ok(plan, `${kind} 应有室内模板`);
    assertPlanShape(plan, { id: 'plot-n', name, kind });
    assert.ok(plan.floors.length >= 2, `${kind} 至少 2 层`);

    // 施工中不能进
    const construction = dynamicWorld(kind, { name, built: false });
    assert.equal(isIndoorLocation(construction, 'plot-n'), false, `${kind} 施工中不可进入`);
    assert.equal(interiorFor(construction, 'plot-n'), null, `${kind} 施工中不应返回室内`);
  }

  // 开局自带的学校 / 镇公所 / 诊所可以直接进，并显示世界里的名字
  const world = initialWorld();
  for (const building of INITIAL_BUILDINGS) {
    assert.equal(isIndoorLocation(world, building.plotId), true, `${building.name} 应该可以进入`);
    const plan = interiorFor(world, building.plotId);
    assert.ok(plan, `${building.name} 应该有室内`);
    assert.equal(plan.name, building.name);
    assert.equal(plan.kind, building.kind);
    assertPlanShape(plan);
  }
  for (const kind of ['school', 'clinic', 'townhall']) {
    assert.ok(INITIAL_BUILDINGS.some((building) => building.kind === kind), `开局建筑缺少 ${kind}`);
  }
});

test('每栋楼的房间与设施符合它的功能', () => {
  const MUST_FACILITIES = {
    home: ['沙发', '电视', '冰箱', '灶台', '洗手池', '淋浴间', '浴缸', '书架'],
    cafe: ['电脑', '办公桌', '白板', '会议长桌', '投影幕', '咖啡机', '打印机'],
    bookstore: ['写作桌', '录音麦', '电脑', '会议长桌', '投影幕', '展示墙', '书架'],
    gym: ['工作台', '跑步机', '哑铃架', '电脑', '会议长桌', '投影幕', '展示墙'],
    store: ['展示墙', '录音麦', '电脑', '会议长桌', '投影幕', '咖啡机', '包装台'],
    house: ['沙发', '灶台', '洗手池', '浴缸', '双人床'],
    clinic: ['诊床', '药柜', '输液架', '留观床', '办公桌'],
    school: ['课桌', '黑板', '办公桌', '图书角', '画架', '钢琴'],
    townhall: ['服务台', '公告栏', '议事长桌', '档案柜', '会议长桌'],
    library: ['借阅台', '文学书架', '自习桌', '典藏柜', '绘本架'],
    workshop: ['工作台', '工具墙', '木板架', '修理台', '成品架'],
    studio: ['画架', '展示墙', '钢琴', '录音麦', '写作桌'],
    garden: ['郁金香花圃', '育苗架', '种子柜', '茶桌'],
  };
  const MUST_ROOMS = {
    home: ['客厅', '厨房', '卧室', '书房', '浴室', '阳台'],
    cafe: ['前台', '路演厅', '开放工位', '会议室', '项目实验室'],
    bookstore: ['内容工坊', '直播间', '资料室', '会议室', '展示厅'],
    gym: ['体验区', '产品工坊', '会议室', '休息区'],
    store: ['展示厅', '直播间', '仓储间', '开放工位', '会议室'],
    house: ['客厅', '厨房', '主卧', '浴室', '书房'],
    clinic: ['诊室', '药房', '留观室', '康复区'],
    school: ['教室', '办公室', '图书角', '音乐教室'],
    townhall: ['办事大厅', '议事厅', '档案室', '会议室'],
    library: ['书架区', '自习区', '典藏室', '绘本角'],
    workshop: ['木工间', '材料间', '成品间', '工具库'],
    studio: ['画室', '展厅', '音乐角', '写作间', '休息角'],
    garden: ['花圃', '菜畦', '温室', '种子屋', '茶座'],
  };

  for (const { key, plan } of ALL_PLANS) {
    const facilities = plan.floors.flatMap((floor) => floor.rooms).flatMap((room) => room.facilities.map((facility) => facility.name));
    const facilitySet = new Set(facilities);
    for (const name of MUST_FACILITIES[key]) {
      assert.ok(facilitySet.has(name), `${key} 缺少「${name}」设施`);
    }
    const roomNames = plan.floors.flatMap((floor) => floor.rooms.map((room) => room.name));
    for (const part of MUST_ROOMS[key]) {
      assert.ok(roomNames.some((name) => name.includes(part)), `${key} 缺少「${part}」相关房间`);
    }
  }
});

test('isIndoorLocation 正确区分室内、户外、空地、未建成与不存在的地点', () => {
  const world = initialWorld();

  // 基础室内为 true
  for (const id of BASE_IDS) assert.equal(isIndoorLocation(world, id), true);
  // 基础户外为 false
  for (const id of ['plaza', 'park', 'dock']) {
    assert.equal(isIndoorLocation(world, id), false, `${id} 是户外`);
    assert.equal(interiorFor(world, id), null);
  }
  // 开局已建成的动态建筑
  for (const building of INITIAL_BUILDINGS) {
    assert.equal(isIndoorLocation(world, building.plotId), true, `${building.name} 已建成`);
  }

  // 没有建筑的空地
  const emptyPlots = PLOTS.filter((plot) => !INITIAL_BUILDINGS.some((building) => building.plotId === plot.id));
  assert.ok(emptyPlots.length > 0, '测试需要至少一块开局空地');
  for (const plot of emptyPlots) {
    assert.equal(isIndoorLocation(world, plot.id), false, `空地 ${plot.name} 不能进入`);
    assert.equal(interiorFor(world, plot.id), null);
  }

  // 已建成的住宅：可以进，名字用建筑名
  const builtHouse = {
    buildings: [...world.buildings, { id: 'plot-nw', plotId: 'plot-nw', kind: 'house', name: '小满的家', built: true }],
    residents: [],
  };
  assert.equal(isIndoorLocation(builtHouse, 'plot-nw'), true);
  assert.equal(interiorFor(builtHouse, 'plot-nw').name, '小满的家');

  // 施工中的建筑：不能进
  const construction = {
    buildings: [...INITIAL_BUILDINGS, { id: 'plot-nw', plotId: 'plot-nw', kind: 'house', name: '工地小屋', built: false }],
    residents: [],
  };
  assert.equal(isIndoorLocation(construction, 'plot-nw'), false);
  assert.equal(interiorFor(construction, 'plot-nw'), null);

  // kind 没有对应模板：即使 built:true 也不能进
  const unknownKind = {
    buildings: [{ id: 'plot-se', plotId: 'plot-se', kind: 'spaceport', name: '太空港', built: true }],
    residents: [],
  };
  assert.equal(isIndoorLocation(unknownKind, 'plot-se'), false);
  assert.equal(interiorFor(unknownKind, 'plot-se'), null);

  // 不存在 / 空 id / 空 world
  for (const id of ['nowhere', 'plot-unknown', 'not-a-place', '']) {
    assert.equal(isIndoorLocation(world, id), false, `${id} 不应可进入`);
    assert.equal(interiorFor(world, id), null);
  }
  assert.equal(isIndoorLocation(world, null), false);
  assert.equal(isIndoorLocation(world, undefined), false);
  assert.equal(isIndoorLocation({}, 'home'), true);
  assert.equal(isIndoorLocation({}, 'plot-n'), false);
  assert.equal(isIndoorLocation(world, 'home'), true);
  assert.equal(typeof isIndoorLocation(world, 'home'), 'boolean');
});

test('residentFloorIndex：稳定、合法，并把多位居民分散到不同楼层', () => {
  assert.equal(ALL_PLANS.length, 15);
  const residents = Array.from({ length: 60 }, (_, i) => ({ id: `resident-${i}`, name: `居民${i}` }));
  const oddResidents = [
    { id: 'kid-1', name: '小朋友', isChild: true },
    { name: '没有 id 的居民' },
    {},
    null,
    undefined,
    'plain-id',
  ];

  for (const { key, plan } of ALL_PLANS) {
    const floorCount = plan.floors.length;
    for (const resident of residents) {
      const index = residentFloorIndex(resident, plan);
      assert.ok(Number.isInteger(index), `${key}: 楼层索引应为整数`);
      assert.ok(index >= 0 && index < floorCount, `${key}: 楼层索引越界 ${index}/${floorCount}`);
      assert.equal(residentFloorIndex(resident, plan), index, `${key}: 同一居民应得到稳定楼层`);
    }
    for (const odd of oddResidents) {
      const index = residentFloorIndex(odd, plan);
      assert.ok(Number.isInteger(index), `${key}: 儿童/未知居民也应返回整数`);
      assert.ok(index >= 0 && index < floorCount, `${key}: 儿童/未知居民的楼层索引越界`);
    }
  }

  // 纯纯公寓 3 层：60 位居民应当分布在每一层
  const home = interiorFor({}, 'home');
  const spread = home.floors.map(() => 0);
  for (const resident of residents) spread[residentFloorIndex(resident, home)]++;
  assert.ok(spread.every((count) => count > 0), `纯纯公寓楼层分布应覆盖每层，实际为 ${spread.join(' / ')}`);
  assert.equal(spread.reduce((sum, count) => sum + count, 0), residents.length);
});

test('像素图标模块：覆盖全部房间/设施/建筑 emoji，输出纯内联像素图形', () => {
  assert.ok(CONTENT_EMOJIS.size >= 120, `房间/设施唯一 emoji 应至少 120 个，实际 ${CONTENT_EMOJIS.size}`);
  assert.equal(new Set(BUILDING_ICON_EMOJIS).size, 13, 'KIND_ICON 应覆盖 13 个唯一建筑 emoji');
  const fallbackName = floorIconName('not-a-real-pixel-icon');
  assert.ok(fallbackName.length > 0, '未知 key 也应返回占位图标名');

  const ids = new Set();
  for (const emoji of ALL_EMOJIS) {
    assert.notEqual(floorIconName(emoji), fallbackName, `${emoji} 不应落到占位图标`);
    assert.ok(!/\p{Extended_Pictographic}/u.test(floorIconName(emoji)), `图标名不应是 emoji：${emoji}`);

    const svg = floorIconSvg(emoji, { size: 22 });
    assert.ok(svg.startsWith('<svg'), `${emoji} 应返回 <svg>`);
    assert.ok(svg.includes('viewBox="0 0 16 16"'), `${emoji} 应使用 16×16 像素网格`);
    assert.ok(svg.includes('width="22"') && svg.includes('height="22"'), `${emoji} 的 size 应生效`);
    assert.ok(!svg.includes('data-px-fallback'), `${emoji} 不应使用占位图标`);
    const id = svg.match(/data-px-icon="([^"]+)"/)[1];
    ids.add(id);

    // 只允许 svg + rect；不允许 emoji 字形、图片、链接、脚本、字体、文本或网络地址。
    const tags = [...svg.matchAll(/<([a-zA-Z][\w:-]*)/g)].map((match) => match[1].toLowerCase());
    assert.ok(tags.length > 1, `${emoji} 至少应画出像素矩形`);
    assert.ok(tags.every((tag) => tag === 'svg' || tag === 'rect'), `${emoji} 应只包含 svg/rect，实际：${[...new Set(tags)].join(',')}`);
    assert.ok(!/\p{Extended_Pictographic}/u.test(svg), `${emoji} 输出中不应出现 emoji 字形`);
    assert.ok(!/<(image|script|foreignObject|text|style)\b/i.test(svg), `${emoji} 不应包含图片/脚本/文本/样式`);
    assert.ok(!/\bhref\s*=/i.test(svg), `${emoji} 不应包含 href`);
    assert.ok(!/https?:\/\//i.test(svg), `${emoji} 不应引用网络地址`);
    assert.ok(!/@import|@font-face/i.test(svg), `${emoji} 不应引用字体或外部样式`);
  }
  assert.equal(ids.size, ALL_EMOJIS.size, '每个 emoji 都应映射到独立的像素图标');
  assert.ok(ALL_EMOJIS.size >= 125, `房间/设施 + 建筑 emoji 并集应至少 125 个，实际 ${ALL_EMOJIS.size}`);

  // 带 / 不带 FE0F 的同一个 emoji 应解析到同一个图标；英文 id 与中文名也可以查。
  assert.equal(floorIconName('☂'), floorIconName('☂️'));
  assert.equal(floorIconName('sofa'), floorIconName('🛋️'));
  assert.equal(floorIconName('沙发'), floorIconName('🛋️'));
  assert.equal(pixelIdOf('sofa'), pixelIdOf('🛋️'));
  assert.equal(floorIconId('sofa'), 'sofa');
  assert.equal(floorIconId('🛋️'), 'sofa');

  // floorIconGroup：必须是 g（不是嵌套 svg），x/y/size 生效，仍只含 g/rect 且无 emoji。
  const group = floorIconGroup('🛋️', { x: 12.5, y: 7, size: 24 });
  assert.ok(group.startsWith('<g '), 'floorIconGroup 应返回 <g>');
  assert.ok(group.endsWith('</g>'));
  assert.ok(group.includes('data-px-icon="sofa"'));
  assert.ok(group.includes('transform="translate(12.5 7) scale(1.5)"'));
  assert.ok(!group.includes('<svg'), 'floorIconGroup 不应嵌套 svg');
  assert.ok(group.includes('shape-rendering="crispEdges"'));
  const groupTags = [...group.matchAll(/<([a-zA-Z][\w:-]*)/g)].map((match) => match[1].toLowerCase());
  assert.ok(groupTags.every((tag) => tag === 'g' || tag === 'rect'), 'floorIconGroup 应只包含 g/rect');
  assert.ok(!/\p{Extended_Pictographic}/u.test(group), 'floorIconGroup 不应出现 emoji 字形');

  // 默认尺寸 18；未知 key / 空值不抛错，统一落到像素占位图标，且绝不回显 emoji。
  assert.ok(floorIconSvg('🛋️').includes('width="18"') && floorIconSvg('🛋️').includes('height="18"'));
  assert.ok(floorIconGroup('🛋️').includes('transform="translate(0 0) scale(1.125)"'));
  const unknown = ['🫠', '🧩', '🪿'].find((emoji) => !ALL_EMOJIS.has(emoji));
  assert.ok(unknown, '测试需要至少一个未收录的 emoji');
  for (const missing of [unknown, 'not-an-icon', '', null, undefined, 42]) {
    const fallback = floorIconSvg(missing);
    assert.ok(fallback.includes('data-px-icon="fallback"'), '未知 key 应使用统一占位图标');
    assert.ok(fallback.includes('data-px-fallback="1"'), '占位图标应带 data-px-fallback 标记');
    assert.ok(!/\p{Extended_Pictographic}/u.test(fallback), '占位图标输出不应包含 emoji 字形');
    assert.ok(!/<(image|script|foreignObject|text|style)\b/i.test(fallback), '占位图标也不应包含图片/脚本/文本/样式');
    const fallbackNameForInput = floorIconName(missing);
    assert.equal(typeof fallbackNameForInput, 'string');
    assert.ok(fallbackNameForInput.length > 0);
    assert.ok(!/\p{Extended_Pictographic}/u.test(fallbackNameForInput), '占位图标名不应是 emoji');
  }
  const fallbackGroup = floorIconGroup(unknown, { x: 3, y: 4 });
  assert.ok(fallbackGroup.includes('data-px-fallback="1"'), '未知 key 的分组也应使用占位图标');
  assert.ok(!/\p{Extended_Pictographic}/u.test(fallbackGroup), '占位图标分组不应出现 emoji 字形');
});

test('interiorFloorSvg：每层画出 viewBox、房间名、设施名与像素图标（无 emoji）', () => {
  assert.equal(FLOOR_WIDTH, 1000);
  assert.equal(FLOOR_HEIGHT, 620);

  for (const { key, plan } of ALL_PLANS) {
    plan.floors.forEach((floor, floorIndex) => {
      const svg = interiorFloorSvg(plan, floorIndex);
      const where = `${key}/${floor.name}`;
      assert.equal(typeof svg, 'string', `${where} 应返回字符串`);
      assert.ok(svg.startsWith('<svg'), `${where} 应以 <svg 开头`);
      assert.ok(svg.endsWith('</svg>'), `${where} 应以 </svg> 结尾`);
      assert.ok(svg.includes('<svg'), `${where} 缺少 <svg`);
      assert.ok(svg.includes('viewBox="0 0 1000 620"'), `${where} 缺少正确的 viewBox`);
      assert.ok(svg.includes(plan.name), `${where} 缺少建筑名`);
      assert.ok(svg.includes(floor.name), `${where} 缺少楼层名`);
      if (floor.label) assert.ok(svg.includes(floor.label), `${where} 缺少楼层说明`);

      const facilityCount = floor.rooms.reduce((sum, room) => sum + room.facilities.length, 0);
      const roomCount = floor.rooms.length;
      assert.equal((svg.match(/data-facility="/g) || []).length, facilityCount, `${where} 设施卡片数量不符`);
      assert.equal((svg.match(/data-room="/g) || []).length, roomCount, `${where} 房间分组数量不符`);
      assert.ok(svg.includes('class="interiorFloorSvg"'), `${where} 缺少根类名`);

      // 像素图标：页眉 1 个 + 每个房间标题 1 个 + 每件设施 1 个；不允许占位/回退图标。
      const pxMatches = [...svg.matchAll(/data-px-icon="([^"]+)"/g)];
      assert.equal(pxMatches.length, 1 + roomCount + facilityCount, `${where} 像素图标数量不符`);
      assert.ok(!svg.includes('data-px-fallback'), `${where} 不应出现占位像素图标`);
      assert.ok(BUILDING_ICON_IDS.has(pxMatches[0][1]), `${where} 页眉应使用建筑像素图标，实际 ${pxMatches[0][1]}`);

      const expectedIconCounts = new Map();
      const bump = (id) => expectedIconCounts.set(id, (expectedIconCounts.get(id) || 0) + 1);
      for (const room of floor.rooms) {
        assert.ok(svg.includes(room.name), `${where} 缺少房间名「${room.name}」`);
        bump(pixelIdOf(room.icon));
        for (const facility of room.facilities) {
          assert.ok(svg.includes(facility.name), `${where} 缺少设施名「${facility.name}」`);
          assert.ok(svg.includes(`<title>${facility.name}</title>`), `${where} 缺少设施「${facility.name}」的悬停标题`);
          bump(pixelIdOf(facility.icon));
        }
      }
      const actualIconCounts = new Map();
      for (const match of pxMatches.slice(1)) {
        const id = match[1];
        actualIconCounts.set(id, (actualIconCounts.get(id) || 0) + 1);
      }
      const sortedCounts = (map) => [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
      assert.deepEqual(sortedCounts(actualIconCounts), sortedCounts(expectedIconCounts), `${where} 房间/设施像素图标与数据不匹配`);

      // 平面图里彻底不再出现 emoji 字形（也不能残留数据里的图标 emoji）。
      assert.ok(!/\p{Extended_Pictographic}/u.test(svg), `${where} 平面图不应再出现 emoji 字形`);
      for (const emoji of ALL_EMOJIS) {
        assert.ok(!svg.includes(emoji), `${where} 平面图不应包含 emoji ${emoji}`);
      }

      // 只使用内联 SVG，不允许外部图片、网络地址、脚本、样式表或网络字体
      assert.ok(!/<image\b/i.test(svg), `${where} 不应引用外部图片`);
      assert.ok(!/<script\b/i.test(svg), `${where} 不应包含脚本`);
      assert.ok(!/<foreignObject\b/i.test(svg), `${where} 不应包含 foreignObject`);
      assert.ok(!/\bhref\s*=/i.test(svg), `${where} 不应包含外部链接`);
      assert.ok(!/https?:\/\//i.test(svg), `${where} 不应引用网络地址`);
      assert.ok(!/@import|@font-face/i.test(svg), `${where} 不应引用外部字体或样式`);
    });
  }
});

test('interiorFloorSvg：设施是可点击/可聚焦的场景物件，带 data-object 与内联 SMIL 动画', () => {
  for (const { key, plan } of ALL_PLANS) {
    plan.floors.forEach((floor, floorIndex) => {
      const where = `${key}/${floor.name}`;
      const svg = interiorFloorSvg(plan, floorIndex);
      const objects = interiorFloorObjects(plan, floorIndex);
      const objectById = new Map(objects.map((object) => [object.id, object]));
      const tags = parseObjectTags(svg);
      const facilityCount = floor.rooms.reduce((sum, room) => sum + room.facilities.length, 0);
      assert.equal(tags.length, facilityCount, `${where} 场景物件组数量应等于设施数`);
      assert.equal(tags.length, objects.length, `${where} SVG 物件数与 API 不一致`);

      const ids = new Set();
      for (const tag of tags) {
        for (const attr of ['data-object-id', 'data-object-name', 'data-object-icon', 'data-object-fx', 'data-object-art', 'data-facility', 'data-object-x', 'data-object-y', 'data-object-w', 'data-object-h']) {
          assert.equal(typeof tag[attr], 'string', `${where} 物件缺少 ${attr}`);
          assert.ok(tag[attr].length > 0, `${where} 物件 ${attr} 为空`);
        }
        const id = tag['data-object-id'];
        assert.ok(!ids.has(id), `${where} 同层物件 id 重复：${id}`);
        ids.add(id);
        assert.ok(objectById.has(id), `${where} SVG 物件 id 不在 interiorFloorObjects 中：${id}`);
        const object = objectById.get(id);
        assert.equal(tag['data-object-name'], object.name);
        assert.equal(tag['data-facility'], object.name);
        assert.equal(tag['data-object-icon'], object.icon);
        assert.equal(tag['data-object-fx'], object.fx);
        assert.ok(ALLOWED_FX.has(object.fx), `${where} 未知 data-object-fx：${object.fx}`);
        assert.equal(Number(tag['data-object-x']), object.x, `${where} 物件 ${id} x 不一致`);
        assert.equal(Number(tag['data-object-y']), object.y, `${where} 物件 ${id} y 不一致`);
        assert.equal(Number(tag['data-object-w']), object.w, `${where} 物件 ${id} w 不一致`);
        assert.equal(Number(tag['data-object-h']), object.h, `${where} 物件 ${id} h 不一致`);
        assert.equal(tag.tabindex, '0', `${where} 物件应可 focus`);
        assert.equal(tag.role, 'button', `${where} 物件应为可交互按钮语义`);
        assert.ok(tag['aria-label'].length > 0, `${where} 物件缺少 aria-label`);
      }

      // 每个物件组都有悬停标题与可切换状态的子分组，且自带 SMIL 环境动画。
      const slices = objectSlices(svg);
      assert.equal(slices.length, tags.length, `${where} 解析物件分组失败`);
      for (let i = 0; i < tags.length; i++) {
        const tag = tags[i];
        const slice = slices[i].slice;
        const name = tag['data-object-name'];
        assert.ok(slice.includes(`<title>${name}</title>`), `${where} 物件「${name}」缺少 <title>`);
        for (const cls of ['objectHit', 'objectShadow', 'objectPose', 'objectArt', 'objectFx', 'objectLabel']) {
          assert.ok(slice.includes(`class="${cls}`), `${where} 物件「${name}」缺少 .${cls} 分组`);
        }
        assert.ok(slice.includes('tabindex="0"'), `${where} 物件「${name}」不可 focus`);
        assert.ok(slice.includes('<animate'), `${where} 物件「${name}」没有内联 SMIL 动画`);
        if (ANIMATED_FX.has(tag['data-object-fx'])) {
          assert.match(slice, /<animate(?:Transform)?\b/, `${where} fx=${tag['data-object-fx']} 的物件「${name}」缺少环境动画`);
        }
        assert.ok(!/\p{Extended_Pictographic}/u.test(slice), `${where} 物件「${name}」片段里不应有 emoji 字形`);
      }

      // 设施多重集合与物件多重集合一致（每件设施都有物件）。
      const facilityNames = floor.rooms.flatMap((room) => room.facilities.map((facility) => facility.name)).sort();
      const objectNames = tags.map((tag) => tag['data-object-name']).sort();
      assert.deepEqual(objectNames, facilityNames, `${where} 物件与设施名不匹配`);
    });
  }

  // 数据里应覆盖主要的环境效果类别，保证这些常见物件都有动画/状态可用。
  const fxSeen = new Set();
  for (const { plan } of ALL_PLANS) {
    plan.floors.forEach((_, floorIndex) => {
      for (const object of interiorFloorObjects(plan, floorIndex)) fxSeen.add(object.fx);
    });
  }
  for (const fx of ['light', 'tv', 'water', 'fire', 'plant', 'music', 'clock', 'fridge', 'bed', 'seat', 'spin', 'steam', 'wind', 'screen']) {
    assert.ok(fxSeen.has(fx), `数据里缺少 fx=${fx} 的物件`);
  }
});

test('物件艺术：独立 OBJECT_ART 大件重绘覆盖高频家具/设备，不是 16×16 图标直接放大', () => {
  let total = 0;
  let customTotal = 0;
  const customKeys = new Set();
  const artByName = new Map();
  const coverageByBuilding = new Map();

  for (const { key, plan } of ALL_PLANS) {
    let buildingTotal = 0;
    let buildingCustom = 0;
    plan.floors.forEach((floor, floorIndex) => {
      const where = `${key}/${floor.name}`;
      const svg = interiorFloorSvg(plan, floorIndex);
      const tags = parseObjectTags(svg);
      const artTags = [...svg.matchAll(/<g class="objectArt"[^>]*>/g)].map((match) => {
        const attrs = {};
        for (const attr of match[0].matchAll(/([a-zA-Z0-9:-]+)="([^"]*)"/g)) attrs[attr[1]] = attr[2];
        return attrs;
      });
      const artBodies = [...svg.matchAll(/<g class="objectArt"[^>]*>([\s\S]*?)<\/g>/g)].map((match) => match[1]);
      assert.equal(artTags.length, tags.length, `${where} 每个场景物件应有一个独立 objectArt 分组`);
      assert.equal(artBodies.length, tags.length, `${where} objectArt 分组数量与物件数不一致`);

      for (const tag of tags) {
        const name = tag['data-object-name'];
        const art = tag['data-object-art'];
        assert.ok(art && art.length > 0, `${where} 物件「${name}」缺少 data-object-art`);
        if (!artByName.has(name)) artByName.set(name, new Set());
        artByName.get(name).add(art);
        total++;
        buildingTotal++;
        if (!art.startsWith('generic-')) {
          customTotal++;
          buildingCustom++;
          customKeys.add(art);
        }
      }
      for (let i = 0; i < artTags.length; i++) {
        const artTag = artTags[i];
        assert.ok(artTag['data-object-art'] && artTag['data-object-art'].length > 0, `${where} objectArt 缺少 data-object-art`);
        assert.ok(artTag['data-px-icon'] && artTag['data-px-icon'].length > 0, `${where} objectArt 缺少 data-px-icon`);
        const body = artBodies[i];
        assert.ok((body.match(/<rect\b/g) || []).length >= 6, `${where} 物件艺术「${artTag['data-object-art']}」矩形过少，疑似仍是图标`);
        // 旧实现会在物件里嵌套 class="pxIcon" 的 16×16 图标组；新艺术直接绘制矩形，不再是图标直接放大。
        assert.ok(!body.includes('class="pxIcon"'), `${where} 物件艺术不应嵌套 16×16 pxIcon 图标组`);
      }
    });
    coverageByBuilding.set(key, { total: buildingTotal, custom: buildingCustom });
  }

  // 高频建筑（公寓/四个创业空间/诊所/学校/镇公所）绝大多数物件使用独立大件艺术。
  for (const building of ['home', 'cafe', 'bookstore', 'gym', 'store', 'clinic', 'school', 'townhall']) {
    const coverage = coverageByBuilding.get(building);
    assert.ok(coverage && coverage.total > 0, `缺少建筑 ${building} 的物件`);
    assert.ok(coverage.custom / coverage.total >= 0.85, `${building} 的独立物件艺术覆盖率不足：${coverage.custom}/${coverage.total}`);
  }
  assert.ok(total > 500, `物件总数异常：${total}`);
  assert.ok(customTotal / total >= 0.85, `独立物件艺术总覆盖率不足：${customTotal}/${total}`);
  assert.ok(customKeys.size >= 45, `独立物件艺术种类不足：${customKeys.size}`);

  // 常见家具/设备必须对应专属艺术，而不是通用底座。
  const expectedArt = {
    沙发: 'sofa', 电视: 'tv', 冰箱: 'fridge', 灶台: 'stove', 烤箱: 'oven', 书架: 'bookshelf',
    双人床: 'bed-double', 单人床: 'bed-single', 浴缸: 'bathtub', 淋浴间: 'shower', 马桶: 'toilet',
    洗衣机: 'washer', 衣柜: 'wardrobe', 餐桌: 'dining-table', 茶几: 'coffee-table', 小圆桌: 'round-table',
    服务台: 'counter', 咖啡机: 'coffee-machine', 绿植: 'plant',
    花瓶: 'flower-vase', 穿衣镜: 'mirror', 鞋柜: 'shoe-rack', 换鞋凳: 'stool', 饮水机: 'water-dispenser',
    药柜: 'medicine-cabinet', 输液架: 'iv-stand', 跑步机: 'treadmill', 哑铃架: 'weights', 钢琴: 'piano',
    吉他: 'guitar', 旧唱机: 'record-player', 遮阳伞: 'parasol', 取书梯: 'ladder', 小舞台: 'stage',
    黑板: 'blackboard', 地球仪: 'globe', 麦克风: 'mic',
  };
  for (const [name, expected] of Object.entries(expectedArt)) {
    assert.ok(artByName.has(name), `数据里缺少常见物件「${name}」`);
    const arts = [...artByName.get(name)];
    assert.deepEqual(arts, [expected], `物件「${name}」应使用专属艺术 ${expected}，实际 ${arts.join(', ')}`);
  }
});

test('interiorFloorObjects：每件设施对应 40–70 单位物件包围盒，id 唯一、可复现', () => {
  for (const { key, plan } of ALL_PLANS) {
    plan.floors.forEach((floor, floorIndex) => {
      const where = `${key}/${floor.name}`;
      const objects = interiorFloorObjects(plan, floorIndex);
      const facilityCount = floor.rooms.reduce((sum, room) => sum + room.facilities.length, 0);
      assert.equal(objects.length, facilityCount, `${where} 物件数应等于设施数`);
      assert.deepEqual(interiorFloorObjects(plan, floorIndex), objects, `${where} 物件布局应可复现`);

      const ids = new Set();
      const names = [];
      for (const object of objects) {
        assert.equal(typeof object.id, 'string');
        assert.ok(object.id.length > 0);
        assert.ok(!ids.has(object.id), `${where} 同层物件 id 重复：${object.id}`);
        ids.add(object.id);
        assert.equal(typeof object.name, 'string');
        assert.ok(object.name.trim().length > 0);
        assert.equal(typeof object.icon, 'string');
        assert.ok(object.icon.length > 0);
        assert.equal(floorIconId(object.icon), object.icon, `${where} 物件 icon 应是有效像素图标 id`);
        assert.equal(typeof object.fx, 'string');
        assert.ok(ALLOWED_FX.has(object.fx), `${where} 未知 fx：${object.fx}`);
        for (const field of ['x', 'y', 'w', 'h']) assert.equal(typeof object[field], 'number', `${where} 物件 ${field} 应为数字`);
        for (const field of ['x', 'y', 'w', 'h']) assert.ok(Number.isFinite(object[field]), `${where} 物件 ${field} 必须有限`);
        assert.ok(object.w >= 40 && object.w <= 70, `${where} 物件「${object.name}」宽度 ${object.w} 不在 40–70`);
        assert.ok(object.h >= 40 && object.h <= 70, `${where} 物件「${object.name}」高度 ${object.h} 不在 40–70`);
        assert.ok(object.x >= 0 && object.y >= 0 && object.x + object.w <= FLOOR_WIDTH && object.y + object.h <= FLOOR_HEIGHT, `${where} 物件超出画布`);
        assert.ok(!/\p{Extended_Pictographic}/u.test(`${object.name}${object.icon}${object.fx}`), `${where} 物件数据里不应有 emoji`);
        names.push(object.name);
      }

      // 每件设施都有同名物件（多重集合一致）
      const facilityNames = floor.rooms.flatMap((room) => room.facilities.map((facility) => facility.name)).sort();
      assert.deepEqual(names.slice().sort(), facilityNames, `${where} 物件名与设施名不匹配`);

      // 物件之间不应互相压住
      for (let i = 0; i < objects.length; i++) {
        for (let j = i + 1; j < objects.length; j++) {
          const a = objects[i];
          const b = objects[j];
          const overlap = a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01 && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01;
          assert.equal(overlap, false, `${where} 物件重叠：「${a.name}」与「${b.name}」`);
        }
      }

      // 物件必须落在某个房间内
      const roomRects = parseRoomRects(interiorFloorSvg(plan, floorIndex));
      assert.equal(roomRects.length, floor.rooms.length, `${where} 解析房间矩形失败`);
      for (const object of objects) {
        const room = roomRects.find((rect) => object.x >= rect.x && object.y >= rect.y && object.x + object.w <= rect.x + rect.w && object.y + object.h <= rect.y + rect.h);
        assert.ok(room, `${where} 物件「${object.name}」不在任何房间内`);
      }
    });
  }
});

test('interiorFloorWalk：房间/走廊/门洞矩形连通，入口起点合法且不压物件', () => {
  for (const { key, plan } of ALL_PLANS) {
    plan.floors.forEach((floor, floorIndex) => {
      const where = `${key}/${floor.name}`;
      const walk = interiorFloorWalk(plan, floorIndex);
      const objects = interiorFloorObjects(plan, floorIndex);
      assert.deepEqual(walk.objects, objects, `${where} walk.objects 应与 interiorFloorObjects 一致`);
      assert.ok(Array.isArray(walk.areas) && walk.areas.length > 0, `${where} areas 不能为空`);
      assert.ok(walk.start && Number.isFinite(walk.start.x) && Number.isFinite(walk.start.y), `${where} start 非法`);

      for (const area of walk.areas) {
        for (const field of ['x', 'y', 'w', 'h']) assert.equal(typeof area[field], 'number', `${where} area.${field} 应为数字`);
        assert.ok(area.w > 0 && area.h > 0, `${where} area 尺寸必须为正`);
        assert.ok(area.x >= 44 && area.y >= 74 && area.x + area.w <= 956 && area.y + area.h <= 582, `${where} area 不应越过外墙`);
      }
      assert.ok(insideAnyArea(walk.areas, walk.start.x, walk.start.y), `${where} start 不在可走区域内`);
      assert.equal(insideAnyObject(objects, walk.start.x, walk.start.y), false, `${where} start 压在物件上`);

      // 每间房的地板、走廊都应可走
      const roomRects = parseRoomRects(interiorFloorSvg(plan, floorIndex));
      assert.equal(roomRects.length, floor.rooms.length, `${where} 解析房间矩形失败`);
      for (const room of roomRects) {
        assert.ok(insideAnyArea(walk.areas, room.x + room.w / 2, room.y + room.h - 40), `${where} 房间内部应可走`);
      }
      if (roomRects.length >= 2) {
        assert.ok(insideAnyArea(walk.areas, 500, 328), `${where} 走廊应可走`);
        assert.ok(insideAnyArea(walk.areas, 50, 328), `${where} 入口门洞应可走`);
      }

      // 每扇房门所在的墙洞都必须被 walk areas 连通（上排门在房间下方，下排门在上方）
      for (const room of roomRects) {
        const isTop = room.y < 300;
        const doorX = room.x + room.w / 2 + (isTop ? 0 : Math.min(44, room.w * 0.1));
        const doorY = isTop ? room.y + room.h + 2 : room.y - 2;
        assert.ok(insideAnyArea(walk.areas, doorX, doorY), `${where} 门洞 (${doorX},${doorY}) 未被 walk areas 连通`);
      }
    });
  }
});

test('interiorFloorSpots：每层至少 24 个锚点，在画布内、互不重叠、落在房间空地上并避开物件', () => {
  assert.equal(FLOOR_WIDTH, 1000);
  assert.equal(FLOOR_HEIGHT, 620);
  for (const { key, plan } of ALL_PLANS) {
    plan.floors.forEach((floor, floorIndex) => {
      const where = `${key}/${floor.name}`;
      const spots = interiorFloorSpots(plan, floorIndex);
      assert.ok(Array.isArray(spots), `${where} 应返回数组`);
      assert.ok(spots.length >= 24, `${where} 至少需要 24 个锚点，实际 ${spots.length}`);
      assert.equal(spots.length, interiorFloorSpots(plan, floorIndex).length, `${where} 锚点数量应稳定`);

      // 坐标合法且不重复
      const seen = new Set();
      for (const spot of spots) {
        assert.equal(typeof spot.x, 'number', `${where} 锚点 x 应为数字`);
        assert.equal(typeof spot.y, 'number', `${where} 锚点 y 应为数字`);
        assert.ok(Number.isFinite(spot.x) && Number.isFinite(spot.y), `${where} 锚点坐标必须有限`);
        assert.ok(spot.x >= 0 && spot.x <= FLOOR_WIDTH, `${where} 锚点 x 越界：${spot.x}`);
        assert.ok(spot.y >= 0 && spot.y <= FLOOR_HEIGHT, `${where} 锚点 y 越界：${spot.y}`);
        assert.ok(spot.y - 48 >= 0, `${where} 人物顶部超出画布`);
        assert.ok(!seen.has(`${spot.x},${spot.y}`), `${where} 存在重复锚点 ${spot.x},${spot.y}`);
        seen.add(`${spot.x},${spot.y}`);
      }

      // 按 36×48 的人物大小检查锚点两两不重叠（锚点为脚底中心）
      for (let i = 0; i < spots.length; i++) {
        for (let j = i + 1; j < spots.length; j++) {
          const a = spots[i];
          const b = spots[j];
          const overlap = Math.abs(a.x - b.x) < 36 && Math.abs(a.y - b.y) < 48;
          assert.equal(overlap, false, `${where} 锚点人物重叠：(${a.x},${a.y}) 与 (${b.x},${b.y})`);
        }
      }

      // 用房间矩形与场景物件包围盒检查锚点：人物框（含名牌余量）不能压到物件、房名或墙。
      const svg = interiorFloorSvg(plan, floorIndex);
      const roomRects = parseRoomRects(svg);
      assert.equal(roomRects.length, floor.rooms.length, `${where} 解析房间矩形失败`);
      const objects = interiorFloorObjects(plan, floorIndex);
      const facilityCount = floor.rooms.reduce((sum, room) => sum + room.facilities.length, 0);
      assert.equal(objects.length, facilityCount, `${where} 物件数量与设施数不符`);

      for (const spot of spots) {
        // 人物的 36×48 身体框
        const body = { x1: spot.x - 18, x2: spot.x + 18, y1: spot.y - 48, y2: spot.y };
        // 含头顶名牌余量的 36×64 安全框
        const person = { x1: spot.x - 18, x2: spot.x + 18, y1: spot.y - 64, y2: spot.y };
        // 落在某间房的地板空地上（避开墙/走廊/标题区域，人物框完整在房间内）
        const room = roomRects.find((rect) => body.x1 >= rect.x && body.x2 <= rect.x + rect.w && body.y1 >= rect.y && body.y2 <= rect.y + rect.h);
        assert.ok(room, `${where} 锚点 (${spot.x},${spot.y}) 不在任何房间的空地上`);
        assert.ok(person.y1 >= room.y + 32, `${where} 锚点 (${spot.x},${spot.y}) 的头顶进入了房间标题区`);
        // 不与任何场景物件相交
        for (const object of objects) {
          const overlap = person.x1 < object.x + object.w && person.x2 > object.x && person.y1 < object.y + object.h && person.y2 > object.y;
          assert.equal(overlap, false, `${where} 锚点 (${spot.x},${spot.y}) 压到了物件「${object.name}」`);
        }
      }
    });
  }
});

test('空数据与越界楼层有安全兜底', () => {
  assert.deepEqual(interiorFloorSpots(null, 0), []);
  assert.deepEqual(interiorFloorObjects(null, 0), []);
  const emptyWalk = interiorFloorWalk(null, 0);
  assert.deepEqual(emptyWalk.areas, []);
  assert.deepEqual(emptyWalk.objects, []);
  assert.ok(emptyWalk.start && Number.isFinite(emptyWalk.start.x) && Number.isFinite(emptyWalk.start.y));
  const placeholder = interiorFloorSvg(null, 0);
  assert.ok(placeholder.startsWith('<svg'));
  assert.ok(placeholder.includes('viewBox="0 0 1000 620"'));

  const home = interiorFor({}, 'home');
  const first = interiorFloorSpots(home, 0);
  const last = interiorFloorSpots(home, home.floors.length - 1);
  assert.deepEqual(interiorFloorSpots(home, -3), first);
  assert.deepEqual(interiorFloorSpots(home, 999), last);
  assert.deepEqual(interiorFloorObjects(home, -3), interiorFloorObjects(home, 0));
  assert.deepEqual(interiorFloorObjects(home, 999), interiorFloorObjects(home, home.floors.length - 1));
  assert.deepEqual(interiorFloorWalk(home, 999), interiorFloorWalk(home, home.floors.length - 1));
  assert.ok(interiorFloorSvg(home, 999).includes(home.floors.at(-1).rooms[0].name));
  assert.ok(interiorFloorSvg(home, -1).includes(home.floors[0].rooms[0].name));
});
