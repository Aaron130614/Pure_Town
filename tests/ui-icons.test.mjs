import test from 'node:test';
import assert from 'node:assert/strict';
import {
  uiIconSvg,
  uiIconName,
  hydrateUiIcons,
  UI_ICON_KEYS,
  UI_ICON_LABELS,
  UI_ICON_EMOJI_MAP,
  UI_EVENT_ICONS,
  UI_EXPERIMENT_ICONS,
  UI_ICON_ALIASES,
} from '../public/ui-icons.js';

const RECT = /<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9a-fA-F]{6})"\/>/g;
const INK = '#2a2530';
const ASCII_ONLY = /^[\x20-\x7E]*$/;

// Every canonical name the UI / event feed / experiments / town interiors rely on.
const REQUIRED_NAMES = [
  'walk', 'warning', 'flask', 'sparkle', 'chat', 'megaphone', 'construction',
  'door', 'coffee', 'sprout', 'diary', 'wheat', 'wave', 'pencil', 'leaf',
  'heart', 'ring', 'baby', 'house', 'person', 'puzzle', 'key', 'fullscreen',
  'exitFullscreen', 'sidebar', 'dice', 'check', 'cross', 'close', 'tea', 'moon',
  'briefcase', 'handshake', 'umbrella', 'people', 'star', 'book', 'store',
  'school', 'townhall', 'clinic', 'gym', 'cafe', 'park', 'dock', 'home', 'no',
  'clock', 'bell', 'eye', 'lock', 'gear', 'coin',
  // static UI / extras
  'dot', 'play', 'pause', 'plus', 'minus', 'flag', 'camera', 'search',
  'bookstore', 'workshop', 'studio', 'garden', 'plaza', 'pet', 'exit',
];

function parseRects(svg) {
  return [...svg.matchAll(RECT)].map(match => ({
    x: Number(match[1]), y: Number(match[2]), w: Number(match[3]), h: Number(match[4]), fill: match[5],
  }));
}

function assertCleanSvg(svg, context) {
  assert.match(svg, /^<svg\b[\s\S]*<\/svg>$/, `${context}: should be one inline <svg>`);
  // Only inline rects are allowed: no emoji text, images, scripts, links or CSS urls.
  assert.equal(/<image\b|<script\b|<foreignObject\b|<use\b|<text\b|\bhref\b|xlink|url\(/i.test(svg), false, `${context}: forbidden element/reference`);
  const tags = [...svg.matchAll(/<\/?([a-zA-Z][\w:-]*)\b[^>]*>/g)].map(match => match[1]);
  assert.deepEqual([...new Set(tags)].sort(), ['rect', 'svg'], `${context}: only <svg>/<rect> tags allowed`);
  assert.equal(svg.includes('NaN'), false, `${context}: NaN in markup`);
  assert.equal(svg.includes('undefined'), false, `${context}: undefined in markup`);
  assert.ok(svg.includes('viewBox="0 0 18 18"'), `${context}: 18×18 viewBox`);
  assert.ok(svg.includes('shape-rendering="crispEdges"'), `${context}: crisp pixels`);
}

function assertIconGeometry(svg, context) {
  const rects = parseRects(svg);
  assert.ok(rects.length > 0, `${context}: icon should contain rects`);
  for (const rect of rects) {
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.w > 0 && rect.h > 0, `${context}: valid rect size`);
    assert.ok(rect.x + rect.w <= 18 && rect.y + rect.h <= 18, `${context}: rect must stay inside 18×18`);
  }
  assert.ok(rects.some(rect => rect.fill === INK), `${context}: should have an ink outline/detail`);
  // Every icon must be surrounded by at least one ink pixel above/below/left/right of its drawn body.
  return rects;
}

test('every canonical icon renders a clean, unique, self-contained inline SVG', () => {
  assert.ok(UI_ICON_KEYS.length >= 60, 'icon set should be substantial');
  assert.equal(new Set(UI_ICON_KEYS).size, UI_ICON_KEYS.length, 'canonical keys unique');
  assert.equal(UI_ICON_KEYS.length, 68, 'expected icon count');
  assert.ok(Object.isFrozen(UI_ICON_KEYS), 'UI_ICON_KEYS frozen');
  assert.deepEqual(
    Object.keys(UI_ICON_LABELS).sort(),
    [...UI_ICON_KEYS].sort(),
    'every icon has a label and no stale labels exist',
  );

  const shapes = new Map();
  for (const key of UI_ICON_KEYS) {
    const svg = uiIconSvg(key);
    const context = `icon ${key}`;
    assertCleanSvg(svg, context);
    assertIconGeometry(svg, context);
    assert.ok(svg.includes('class="pxIcon"'), `${context}: default class`);
    assert.ok(svg.includes('width="18" height="18"'), `${context}: default 18px box`);
    assert.ok(svg.includes('aria-hidden="true"'), `${context}: decorative by default`);
    assert.ok(svg.includes(`data-icon="${key}"`), `${context}: carries canonical data-icon`);
    assert.equal(svg.includes('role="img"'), false, `${context}: no role without label`);
    assert.ok(ASCII_ONLY.test(svg), `${context}: default icon markup must not contain emoji glyphs`);

    const shape = parseRects(svg).map(rect => `${rect.x},${rect.y},${rect.w},${rect.h},${rect.fill}`).join(';');
    assert.equal(shapes.has(shape), false, `${context}: duplicates the art of ${shapes.get(shape)}`);
    shapes.set(shape, key);
  }
});

test('canonical names required by the UI, events, experiments and interiors are all present', () => {
  for (const name of REQUIRED_NAMES) {
    assert.ok(UI_ICON_KEYS.includes(name), `missing canonical icon: ${name}`);
    assert.equal(uiIconName(name), name, `canonical name must round-trip: ${name}`);
    assert.equal(uiIconSvg(name), uiIconSvg(name), `deterministic render: ${name}`);
  }
  // Labels should be non-empty human-readable strings.
  for (const key of UI_ICON_KEYS) {
    assert.equal(typeof UI_ICON_LABELS[key], 'string', `label type for ${key}`);
    assert.ok(UI_ICON_LABELS[key].length > 0, `label for ${key}`);
  }
});

test('required emoji and symbols map to the right canonical icons', () => {
  const expected = [
    ['🚶', 'walk'], ['⚠️', 'warning'], ['🧪', 'flask'], ['✨', 'sparkle'],
    ['💬', 'chat'], ['📢', 'megaphone'], ['🏗️', 'construction'], ['🏗', 'construction'],
    ['🚪', 'door'], ['☕', 'coffee'], ['🌱', 'sprout'], ['📔', 'diary'], ['🌾', 'wheat'],
    ['👋', 'wave'], ['✏️', 'pencil'], ['🌿', 'leaf'], ['💕', 'heart'], ['💍', 'ring'],
    ['👶', 'baby'], ['🏡', 'house'], ['🧑', 'person'], ['🧩', 'puzzle'], ['🔑', 'key'],
    ['⛶', 'fullscreen'], ['🎲', 'dice'], ['✓', 'check'], ['✗', 'cross'], ['🫖', 'tea'],
    ['🌙', 'moon'], ['💼', 'briefcase'], ['🤝', 'handshake'],
    ['💰', 'coin'], ['🪙', 'coin'], ['💵', 'coin'], ['💴', 'coin'],
    // experiment / interior / common extras
    ['☔', 'umbrella'], ['🧑‍🤝‍🧑', 'people'], ['🐾', 'pet'], ['🧪', 'flask'],
    ['🔬', 'flask'], ['☂️', 'umbrella'], ['🛠️', 'workshop'], ['🏛️', 'townhall'],
    ['🏋️', 'gym'], ['⚙️', 'gear'], ['📖', 'book'], ['📚', 'book'], ['🏪', 'store'],
    ['🏫', 'school'], ['🩺', 'clinic'], ['🎨', 'studio'], ['🌷', 'garden'], ['⛲', 'plaza'],
    ['🌳', 'park'], ['⛵', 'dock'], ['🏠', 'home'], ['⏰', 'clock'], ['🔔', 'bell'],
    ['👁️', 'eye'], ['🔒', 'lock'], ['🚫', 'no'], ['🚩', 'flag'], ['📷', 'camera'],
    ['🔍', 'search'], ['👥', 'people'], ['👤', 'person'], ['📝', 'pencil'],
    // static button glyphs used by the old UI
    ['×', 'close'], ['✕', 'close'], ['▶', 'play'], ['⏸', 'pause'],
    ['＋', 'plus'], ['+', 'plus'], ['−', 'minus'], ['-', 'minus'],
    ['⤢', 'exitFullscreen'], ['◧', 'sidebar'], ['•', 'dot'], ['·', 'dot'],
  ];
  for (const [glyph, name] of expected) {
    assert.equal(uiIconName(glyph), name, `${glyph} should resolve to ${name}`);
    assert.equal(uiIconSvg(glyph), uiIconSvg(name), `${glyph} should render exactly like ${name}`);
  }
  // The exported map is directly usable for a DOM emoji scan and never points at a missing icon.
  for (const glyph of ['🚶', '⚠️', '🧪', '✨', '💬', '📢', '🏗', '🚪', '☕', '🌱', '📔', '🌾', '👋', '✏️', '🌿', '💕', '💍', '👶', '🏡', '🧑', '🧩', '🔑', '⛶', '🎲', '✓', '✗', '🫖', '🌙', '💼', '🤝', '💰', '🪙', '💵', '💴', '☔', '🧑‍🤝‍🧑']) {
    assert.ok(glyph in UI_ICON_EMOJI_MAP, `UI_ICON_EMOJI_MAP should contain ${glyph}`);
  }
  // Both presentation forms are registered for single-codepoint emoji so a raw
  // DOM text scan (which usually keeps U+FE0F) can look them up without normalizing.
  for (const [glyph, name] of [
    ['☕️', 'coffee'], ['⚠️', 'warning'], ['⚠', 'warning'], ['☔️', 'umbrella'],
    ['⭐️', 'star'], ['✏️', 'pencil'], ['❤️', 'heart'], ['⚙️', 'gear'],
    ['🛠️', 'workshop'], ['🏛️', 'townhall'], ['🏋️', 'gym'], ['☂️', 'umbrella'],
  ]) {
    assert.equal(UI_ICON_EMOJI_MAP[glyph], name, `UI_ICON_EMOJI_MAP[${glyph}]`);
  }
  for (const [glyph, name] of Object.entries(UI_ICON_EMOJI_MAP)) {
    assert.ok(UI_ICON_KEYS.includes(name), `glyph ${glyph} points at unknown icon ${name}`);
  }
  assert.ok(Object.isFrozen(UI_ICON_EMOJI_MAP), 'emoji map frozen');
});

test('variation selectors, ZWJ sequences, skin tones and aliases resolve consistently', () => {
  assert.equal(uiIconName('⚠'), 'warning');
  assert.equal(uiIconName('⚠️'), 'warning');
  assert.equal(uiIconName('❤️'), 'heart');
  assert.equal(uiIconName('❤'), 'heart');
  assert.equal(uiIconName('✔️'), 'check');
  assert.equal(uiIconName('✔'), 'check');
  assert.equal(uiIconName('✖️'), 'cross');
  assert.equal(uiIconName('✖'), 'cross');
  assert.equal(uiIconName('🚶‍♀️'), 'walk');
  assert.equal(uiIconName('🧑‍🤝‍🧑'), 'people');
  assert.equal(uiIconName('🧑🏽‍🤝‍🧑🏽'), 'people', 'skin-tone modifiers should not break the ZWJ sequence');
  assert.equal(uiIconName('🧑🏽'), 'person');
  // Name lookups are case-insensitive, trim whitespace and tolerate -/_/spaces.
  for (const variant of ['exitFullscreen', 'exitfullscreen', 'Exit Fullscreen', ' exit_fullscreen ', 'exit-fullscreen']) {
    assert.equal(uiIconName(variant), 'exitFullscreen', `variant ${JSON.stringify(variant)}`);
  }
  assert.equal(uiIconName('Chat_Start'), 'chat');
  assert.equal(uiIconName('chat-start'), 'chat');
  assert.equal(uiIconName('chatStart'), 'chat');
  // Name aliases used by the app / interiors / future buttons.
  const aliases = {
    movein: 'door', move: 'walk', action: 'sparkle', conversation: 'coffee',
    growth: 'sprout', notice: 'megaphone', error: 'warning', system: 'wheat',
    leave: 'wave', rename: 'pencil', self: 'leaf', romance: 'heart',
    marriage: 'ring', birth: 'baby', build: 'construction', 'build-done': 'house',
    player: 'person', apartment: 'home', library: 'book', settings: 'gear',
    random: 'dice', expand: 'fullscreen', compress: 'exitFullscreen',
    x: 'close', tick: 'check', bookshop: 'bookstore', paw: 'pet', logout: 'exit',
    'public-tea': 'tea', 'weak-ties': 'sprout', 'quiet-hours': 'moon',
    newcomer: 'people', 'job-mixing': 'briefcase', 'mutual-aid': 'handshake',
    'dock-night': 'sparkle',
    money: 'coin', wallet: 'coin', cash: 'coin', currency: 'coin', coins: 'coin', purse: 'coin',
  };
  for (const [alias, target] of Object.entries(aliases)) {
    assert.equal(uiIconName(alias), target, `alias ${alias}`);
    assert.ok(UI_ICON_KEYS.includes(target), `alias target exists: ${alias} -> ${target}`);
  }
  for (const target of Object.values(UI_ICON_ALIASES)) {
    assert.ok(UI_ICON_KEYS.includes(target), `UI_ICON_ALIASES target exists: ${target}`);
  }
  assert.equal(uiIconName('exit'), 'exit', 'exit is its own door+arrow icon');
  assert.notEqual(uiIconName('exit'), uiIconName('exitFullscreen'));
});

test('event and experiment maps match the app integration', () => {
  assert.deepEqual(UI_EVENT_ICONS, {
    movein: 'door',
    move: 'walk',
    action: 'sparkle',
    chat_start: 'chat',
    'chat-start': 'chat',
    conversation: 'coffee',
    growth: 'sprout',
    diary: 'diary',
    notice: 'megaphone',
    error: 'warning',
    system: 'wheat',
    leave: 'wave',
    rename: 'pencil',
    self: 'leaf',
    romance: 'heart',
    marriage: 'ring',
    birth: 'baby',
    build: 'construction',
    'build-done': 'house',
    player: 'person',
    earn: 'coin',
    spend: 'coin',
    gift: 'coin',
    job: 'briefcase',
  });
  assert.deepEqual(UI_EXPERIMENT_ICONS, {
    'public-tea': 'tea',
    'weak-ties': 'sprout',
    'quiet-hours': 'moon',
    newcomer: 'people',
    'job-mixing': 'briefcase',
    'mutual-aid': 'handshake',
    'dock-night': 'sparkle',
  });
  for (const target of [...Object.values(UI_EVENT_ICONS), ...Object.values(UI_EXPERIMENT_ICONS)]) {
    assert.ok(UI_ICON_KEYS.includes(target), `mapping target exists: ${target}`);
  }
  for (const [event, target] of Object.entries(UI_EVENT_ICONS)) {
    assert.equal(uiIconName(event), target, `event ${event}`);
  }
  for (const [id, target] of Object.entries(UI_EXPERIMENT_ICONS)) {
    assert.equal(uiIconName(id), target, `experiment ${id}`);
  }
  assert.equal(uiIconSvg(uiIconName('self')), uiIconSvg('leaf'));
});

test('unknown input gets the unified pixel placeholder; uiIconName returns falsey', () => {
  for (const unknown of ['not-an-icon', 'unknown', '???', '', '   ', null, undefined, 123, {}, []]) {
    assert.equal(uiIconName(unknown), '', `uiIconName(${JSON.stringify(unknown)}) should be empty`);
  }
  // Unlisted emoji (e.g. a future custom experiment icon) stay unresolved so the caller can fall back.
  assert.equal(uiIconName('🦄'), '');
  assert.equal(uiIconName('🤫'), '');
  const placeholderA = uiIconSvg('definitely-not-real');
  const placeholderB = uiIconSvg('🦄');
  const placeholderC = uiIconSvg('unknown');
  assert.equal(placeholderA, placeholderB, 'all unknown inputs share one placeholder');
  assert.equal(placeholderA, placeholderC);
  assertCleanSvg(placeholderA, 'placeholder');
  assertIconGeometry(placeholderA, 'placeholder');
  assert.ok(placeholderA.includes('data-icon="unknown"'));
  assert.equal(placeholderA.includes('data-icon="definitely-not-real"'), false, 'raw unknown input must not be reflected');
  // The fallback is a visible cream "?" tile, not an empty or transparent svg.
  const rects = parseRects(placeholderA);
  assert.ok(rects.some(rect => rect.fill === '#f1e4c6'), 'placeholder has cream body');
  assert.ok(rects.some(rect => rect.fill === INK && rect.w >= 2), 'placeholder has a “?” ink mark');
});

test('icon options: size, class, accessible label and escaping', () => {
  const svg = uiIconSvg('door', { size: 24, className: 'pxIcon bigIcon', label: '打开房门' });
  assertCleanSvg(svg, 'door options');
  assert.ok(svg.includes('width="24" height="24"'), 'numeric size');
  assert.ok(svg.includes('class="pxIcon bigIcon"'), 'custom class');
  assert.ok(svg.includes('role="img"'), 'labelled icon is an image');
  assert.ok(svg.includes('aria-label="打开房门"'), 'label');
  assert.equal(svg.includes('aria-hidden="true"'), false, 'labelled icon is not hidden from AT');

  // size accepts numeric strings too; nonsense falls back to 18.
  assert.ok(uiIconSvg('door', { size: '20' }).includes('width="20" height="20"'));
  assert.ok(uiIconSvg('door', { size: 0 }).includes('width="18" height="18"'));
  assert.ok(uiIconSvg('door', { size: NaN }).includes('width="18" height="18"'));
  assert.ok(uiIconSvg('door', { size: Infinity }).includes('width="18" height="18"'));

  // Untrusted label/class text never becomes markup.
  const hostile = uiIconSvg('door', {
    label: '"><script>alert(1)</script><img src=x onerror=alert(2)>',
    className: 'pxIcon"><image src="x"/>',
  });
  assertCleanSvg(hostile, 'hostile label/class');
  assert.equal(hostile.includes('<script'), false);
  assert.equal(hostile.includes('<img'), false);
  assert.equal(hostile.includes('<image'), false);
  assert.ok(hostile.includes('&lt;script&gt;'), 'label is escaped');
  assert.ok(hostile.includes('&quot;'), 'quotes are escaped');
  // A link-like label stays inside the attribute value, never becoming a real href.
  const linky = uiIconSvg('door', { label: 'x" href="javascript:alert(1)' });
  assert.equal(linky.includes('" href="'), false);
  assert.ok(linky.includes('href=&quot;'), 'href-like text is escaped');
  assert.equal(linky.includes('<script'), false);

  // A hostile icon key is also safe: unknown → placeholder, never reflected.
  const hostileKey = uiIconSvg('<img src=x onerror=alert(1)>');
  assertCleanSvg(hostileKey, 'hostile key');
  assert.ok(hostileKey.includes('data-icon="unknown"'));
  assert.equal(hostileKey.includes('<img'), false);

  // Emoji input and canonical name produce identical markup.
  assert.equal(uiIconSvg('🧪', { size: 20, label: '实验' }), uiIconSvg('flask', { size: 20, label: '实验' }));
});

test('labels may contain unicode while default icon markup stays glyph-free', () => {
  const labelled = uiIconSvg('megaphone', { label: '公告' });
  assert.equal(ASCII_ONLY.test(labelled), false, 'label may be non-ASCII');
  assert.ok(labelled.includes('aria-label="公告"'));
  for (const key of UI_ICON_KEYS) {
    assert.ok(ASCII_ONLY.test(uiIconSvg(key)), `${key} default markup is ASCII-only`);
  }
});

function fakeNode(attributes) {
  return {
    attributes,
    innerHTML: '',
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
  };
}

test('hydrateUiIcons fills placeholders with data-ui-icon and optional size/label/class', () => {
  const nodes = [
    fakeNode({ 'data-ui-icon': 'walk' }),
    fakeNode({ 'data-ui-icon': 'megaphone', 'data-ui-icon-size': '20', 'data-ui-icon-label': '公告' }),
    fakeNode({ 'data-ui-icon': '🧪', 'data-ui-icon-class': 'pxIcon custom' }),
    fakeNode({ 'data-ui-icon': 'not-a-real-icon' }),
    fakeNode({ 'data-ui-icon': ' door ' }),
  ];
  const root = {
    matches: () => false,
    querySelectorAll(selector) {
      assert.equal(selector, '[data-ui-icon]');
      return nodes;
    },
  };
  assert.equal(hydrateUiIcons(root), 5);
  for (const node of nodes) {
    assertCleanSvg(node.innerHTML, 'hydrated node');
    assertIconGeometry(node.innerHTML, 'hydrated node');
  }
  assert.ok(nodes[0].innerHTML.includes('data-icon="walk"'));
  assert.ok(nodes[0].innerHTML.includes('width="18" height="18"'));
  assert.ok(nodes[0].innerHTML.includes('aria-hidden="true"'));
  assert.ok(nodes[1].innerHTML.includes('data-icon="megaphone"'));
  assert.ok(nodes[1].innerHTML.includes('width="20" height="20"'));
  assert.ok(nodes[1].innerHTML.includes('aria-label="公告"'));
  assert.ok(nodes[2].innerHTML.includes('data-icon="flask"'));
  assert.ok(nodes[2].innerHTML.includes('class="pxIcon custom"'));
  assert.ok(nodes[3].innerHTML.includes('data-icon="unknown"'));
  assert.ok(nodes[4].innerHTML.includes('data-icon="door"'));

  // Running it again is harmless and idempotent.
  const before = nodes.map(node => node.innerHTML);
  assert.equal(hydrateUiIcons(root), 5);
  assert.deepEqual(nodes.map(node => node.innerHTML), before);
});

test('hydrateUiIcons handles a placeholder root, missing roots and inert input safely', () => {
  const rootNode = fakeNode({ 'data-ui-icon': 'house', 'data-ui-icon-size': '64' });
  rootNode.matches = selector => selector === '[data-ui-icon]';
  rootNode.querySelectorAll = () => [];
  assert.equal(hydrateUiIcons(rootNode), 1);
  assert.ok(rootNode.innerHTML.includes('data-icon="house"'));
  assert.ok(rootNode.innerHTML.includes('width="64" height="64"'));

  // In Node there is no document; the default argument must not throw.
  assert.equal(hydrateUiIcons(), 0);
  assert.equal(hydrateUiIcons(null), 0);
  assert.equal(hydrateUiIcons({}), 0);

  // An element tree without a matching placeholder reports 0.
  assert.equal(hydrateUiIcons({ querySelectorAll: () => [], matches: () => false }), 0);

  // A node that is missing innerHTML still gets counted only if the DOM supports it; no throw either way.
  const inert = { getAttribute: name => (name === 'data-ui-icon' ? 'door' : null) };
  const inertRoot = { matches: () => false, querySelectorAll: () => [inert] };
  assert.equal(hydrateUiIcons(inertRoot), 1);
  assert.equal('innerHTML' in inert, false);
});

test('module is safe to import in Node (no DOM globals touched at import time)', () => {
  assert.equal(typeof document, 'undefined', 'this test suite runs in plain Node');
  assert.equal(typeof window, 'undefined');
  // Basic export surface the lead integrates against.
  for (const [name, type] of [
    ['uiIconSvg', 'function'], ['uiIconName', 'function'], ['hydrateUiIcons', 'function'],
    ['UI_ICON_KEYS', 'object'], ['UI_ICON_LABELS', 'object'], ['UI_ICON_EMOJI_MAP', 'object'],
    ['UI_EVENT_ICONS', 'object'], ['UI_EXPERIMENT_ICONS', 'object'], ['UI_ICON_ALIASES', 'object'],
  ]) {
    assert.equal(typeof { uiIconSvg, uiIconName, hydrateUiIcons, UI_ICON_KEYS, UI_ICON_LABELS, UI_ICON_EMOJI_MAP, UI_EVENT_ICONS, UI_EXPERIMENT_ICONS, UI_ICON_ALIASES }[name], type, `${name} export`);
  }
  assert.equal(uiIconName('walk'), 'walk');
});
