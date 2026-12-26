/* HyuniCraft block, furniture, item and recipe data. All textures are drawn in code (original art). */
window.HCB = (function () {
'use strict';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- texture tiles
const T = { noise: 0, spots: 1, brick: 2, plank: 3, glass: 4, leaf: 5, wool: 6, logside: 7, logtop: 8, grassside: 9, smooth: 10, snow: 11,
  cobble: 12, gravel: 13, mossy: 14, oreIron: 15, oreGold: 16, oreGem: 17, oreRuby: 18, oreEmerald: 19, sandstone: 20, coral: 21, seastone: 22,
  lamp: 23, ribs: 24, melon: 25, hay: 26, cactus: 27, birchside: 28, stonebrick: 29, ice: 30, snowside: 31,
  lava: 32, basalt: 33, magma: 34, window: 35, winlit: 36, linez: 37, linex: 38, crosswalk: 39, crossx: 40 };
const NT = 41, TS = 16;
function makeAtlas(THREE) {
  const cv = document.createElement('canvas'); cv.width = TS * NT; cv.height = TS;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(TS * NT, TS); const r = mulberry32(4242);
  const put = (t, x, y, v, a = 255) => {
    const o = (y * TS * NT + t * TS + x) * 4;
    if (Array.isArray(v)) { img.data[o] = clamp(v[0] | 0, 0, 255); img.data[o + 1] = clamp(v[1] | 0, 0, 255); img.data[o + 2] = clamp(v[2] | 0, 0, 255); }
    else img.data[o] = img.data[o + 1] = img.data[o + 2] = clamp(v | 0, 0, 255);
    img.data[o + 3] = a;
  };
  const spotSet = () => {
    const s = new Set();
    for (let i = 0; i < 6; i++) { const sx = (1 + r() * 13) | 0, sy = (1 + r() * 13) | 0; s.add(sx + ',' + sy); s.add(sx + 1 + ',' + sy); s.add(sx + ',' + (sy + 1)); if (r() < .6) s.add(sx + 1 + ',' + (sy + 1)); }
    return s;
  };
  const spots = spotSet(); const oreSpots = [spotSet(), spotSet(), spotSet(), spotSet(), spotSet()];
  const ORE = [[216, 175, 140], [255, 214, 50], [90, 240, 240], [235, 40, 80], [40, 215, 110]];
  const grassEdge = [], snowEdge = []; for (let x = 0; x < TS; x++) { grassEdge[x] = 3 + ((r() * 3) | 0); snowEdge[x] = 4 + ((r() * 3) | 0); }
  const cobbleCell = (x, y) => { const row = (y / 5) | 0; const xx = x + (row % 2) * 3; return (xx % 6 === 0) || (y % 5 === 0); };
  const birchMarks = new Set(); for (let i = 0; i < 7; i++) { const y = (r() * 16) | 0, x = (r() * 12) | 0, l = 2 + ((r() * 4) | 0); for (let k = 0; k < l; k++) birchMarks.add((x + k) + ',' + y); }
  const coralHoles = new Set(); for (let i = 0; i < 9; i++) { const x = (r() * 15) | 0, y = (r() * 15) | 0; coralHoles.add(x + ',' + y); coralHoles.add(x + 1 + ',' + y); }
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const n = r(), k = x + ',' + y;
    put(T.noise, x, y, 195 + n * 60);
    put(T.spots, x, y, spots.has(k) ? 35 + n * 20 : 200 + n * 45);
    { const row = (y / 4) | 0, mortar = y % 4 === 3 || (x + (row % 2 ? 4 : 0)) % 8 === 0; put(T.brick, x, y, mortar ? 245 : 185 + n * 40); }
    { const line = y % 4 === 3, seam = x === ((((y / 4) | 0) * 5) % 16); put(T.plank, x, y, line || seam ? 150 : 205 + n * 35); }
    { const edge = x === 0 || y === 0 || x === 15 || y === 15, shine = (x - y === 4 || x - y === 5) && x > 3 && x < 13; put(T.glass, x, y, 255, edge || shine ? 255 : 0); }
    put(T.leaf, x, y, n < 0.15 ? 90 : 140 + n * 115);
    put(T.wool, x, y, 222 + Math.sin(x * 1.3 + y * 0.7) * 10 + n * 22);
    put(T.logside, x, y, (x % 4 === 0 ? 150 : 200) + n * 40);
    { const d = Math.hypot(x - 7.5, y - 7.5); put(T.logtop, x, y, d > 6.8 ? 120 : ((d | 0) % 2 ? 175 : 215) + n * 30); }
    put(T.grassside, x, y, y < grassEdge[x] ? [90 + n * 40, 170 + n * 40, 70 + n * 20] : [125 + n * 30, 92 + n * 20, 58 + n * 15]);
    put(T.smooth, x, y, 232 + n * 23);
    put(T.snow, x, y, 238 + n * 17);
    put(T.cobble, x, y, cobbleCell(x, y) ? 115 + n * 30 : 175 + n * 65);
    put(T.gravel, x, y, 110 + n * 130);
    put(T.mossy, x, y, cobbleCell(x, y) ? [90, 90, 90] : (r() < .45 ? [80 + n * 30, 140 + n * 40, 60] : [150 + n * 50, 150 + n * 50, 150 + n * 50]));
    for (let o = 0; o < 5; o++) put(T.oreIron + o, x, y, oreSpots[o].has(k) ? ORE[o].map(c => c * (0.85 + n * 0.25)) : [150 + n * 45, 150 + n * 45, 150 + n * 45]);
    put(T.sandstone, x, y, (y < 3 ? 245 : y % 5 === 0 ? 185 : 222) + n * 18);
    put(T.coral, x, y, coralHoles.has(k) ? 140 : 215 + n * 40);
    put(T.seastone, x, y, ((x * 3 + y * 5) % 11 === 0 ? 170 : 215) + n * 35);
    put(T.lamp, x, y, (x % 8 === 0 || y % 8 === 0) ? 205 : 240 + n * 15);
    put(T.ribs, x, y, (x % 4 === 0 ? 175 : 222) + n * 30);
    put(T.melon, x, y, x % 4 < 2 ? [55 + n * 20, 125 + n * 20, 40] : [120 + n * 20, 190 + n * 30, 60]);
    put(T.hay, x, y, (y === 6 || y === 7) ? 150 : 185 + ((x * 7 + y * 3) % 5) * 13 + n * 10);
    put(T.cactus, x, y, (x % 4 === 2 && y % 4 === 1) ? 255 : x % 4 === 0 ? 160 : 205 + n * 25);
    put(T.birchside, x, y, birchMarks.has(k) ? [45, 45, 45] : [228 + n * 20, 226 + n * 20, 214 + n * 18]);
    { const row = (y / 8) | 0, m = y % 8 === 7 || x === (row % 2 ? 4 : 12); put(T.stonebrick, x, y, m ? 140 : 200 + n * 35); }
    put(T.ice, x, y, (x === y || x + y === 20) ? 205 : 235 + n * 20);
    put(T.snowside, x, y, y < snowEdge[x] ? [240 + n * 15, 245 + n * 10, 255] : [125 + n * 30, 92 + n * 20, 58 + n * 15]);
  }
  const r2 = mulberry32(777); // own random numbers, so the older textures stay exactly the same
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const n = r2(), q = Math.sin(x * .9 + Math.sin(y * .7) * 2) + Math.sin(y * .8 + x * .3), crack = Math.abs(Math.sin(x * .8 + Math.sin(y * .9) * 1.6)) < .2;
    put(T.lava, x, y, q > .75 ? [255, 215 + n * 30, 80] : q > -.3 ? [255, 135 + n * 30, 25] : [225 + n * 20, 70 + n * 25, 12]);
    put(T.basalt, x, y, crack || y % 8 === 7 ? 130 + n * 20 : 185 + n * 60);
    put(T.magma, x, y, crack ? [255, 120 + n * 60, 20] : [58 + n * 22, 52 + n * 20, 56 + n * 20]);
    const frame = x < 2 || x > 13 || y < 2 || y > 13 || x === 7 || x === 8, shine = (x + y) % 11 < 2;
    put(T.window, x, y, frame ? 215 + n * 20 : shine ? [120, 160, 195] : [52 + n * 12, 82 + n * 12, 116 + n * 14]);
    put(T.winlit, x, y, frame ? 215 + n * 20 : [255, 222 + n * 20, 130]);
    const road = 58 + n * 16;
    put(T.linez, x, y, x > 5 && x < 10 ? [240, 190 + n * 15, 50] : road);
    put(T.linex, x, y, y > 5 && y < 10 ? [240, 190 + n * 15, 50] : road);
    put(T.crosswalk, x, y, x % 8 < 4 ? 235 + n * 15 : road);
    put(T.crossx, x, y, y % 8 < 4 ? 235 + n * 15 : road);
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  return tex;
}

// ---------------------------------------------------------------- blocks
const BL = []; const B = {};
function def(id, key, name, o) {
  o = Object.assign({ id, key, name, shape: 'cube', solid: true, tile: T.noise }, o);
  if (o.color !== undefined) { if (o.top === undefined) o.top = o.color; if (o.side === undefined) o.side = o.color; if (o.bottom === undefined) o.bottom = o.color; }
  if (o.tTop === undefined) o.tTop = o.tile; if (o.tSide === undefined) o.tSide = o.tile; if (o.tBot === undefined) o.tBot = o.tile;
  BL[id] = o; B[key] = id; return id;
}
const b = (x0, y0, z0, x1, y1, z1, col, tile = T.smooth) => [x0, y0, z0, x1, y1, z1, col, tile];
const WOOD = 0xb07c45, WHITE = 0xfafafa;
const GREEN = 0x3f9b3a;
def(1, 'grass', '잔디', { top: 0x78c650, side: 0xffffff, bottom: 0x8b6a43, tSide: T.grassside });
def(2, 'dirt', '흙', { color: 0x8b6a43 });
def(3, 'stone', '돌', { color: 0x9a9a9a });
def(4, 'sand', '모래', { color: 0xead9a0, tile: T.smooth });
def(5, 'water', '물', { shape: 'water', solid: false, color: 0x3d8fe8 });
def(6, 'log', '참나무', { side: 0x7a5230, top: 0xc29a62, bottom: 0xc29a62, tSide: T.logside, tTop: T.logtop, tBot: T.logtop });
def(7, 'leaves', '나뭇잎', { color: 0x4caa3c, tile: T.leaf });
def(8, 'planks', '판자', { color: 0xcc9c5e, tile: T.plank });
def(9, 'coalore', '석탄 돌', { color: 0x9a9a9a, tile: T.spots, drop: 35, noItem: true });
def(10, 'snow', '눈', { color: 0xf6faff, tile: T.snow });
def(11, 'bedrock', '바닥돌', { color: 0x3a3a40, unbreak: true, noItem: true });
def(12, 'glass', '유리', { color: 0xdff4ff, tile: T.glass, transp: true });
def(13, 'brick', '벽돌', { color: 0xc25a42, tile: T.brick });
const COLORS = [
  ['red', '빨간', 0xe53935], ['orange', '주황', 0xfb8c00], ['yellow', '노란', 0xfdd835], ['green', '초록', 0x43a047], ['sky', '하늘색', 0x4fc3f7],
  ['blue', '파란', 0x2a4fd0], ['purple', '보라', 0x8e44ad], ['pink', '분홍', 0xf48fb1], ['white', '하얀', 0xfafafa], ['black', '검은', 0x333333]];
const CL = {}; COLORS.forEach((c, i) => { def(14 + i, c[0], c[1] + ' 블록', { color: c[2], tile: T.smooth }); CL[c[0]] = { n: c[1], c: c[2], id: 14 + i }; });
const flower = (c) => [b(.45, 0, .45, .55, .5, .55, GREEN), b(.3, .3, .47, .45, .38, .53, GREEN), b(.3, .5, .3, .7, .82, .7, c), b(.42, .62, .42, .58, .86, .58, 0xffe680)];
const plant = { shape: 'deco', solid: false, plant: true };
def(24, 'flower_r', '빨간 꽃', Object.assign({ boxes: flower(0xe8344a) }, plant));
def(25, 'flower_y', '노란 꽃', Object.assign({ boxes: flower(0xffcf26) }, plant));
def(26, 'flower_b', '파란 꽃', Object.assign({ boxes: flower(0x3f7cff) }, plant));
const legs4 = (c, y1 = .45, a = .15, w = .12) => [b(a, 0, a, a + w, y1, a + w, c, T.plank), b(1 - a - w, 0, a, 1 - a, y1, a + w, c, T.plank), b(a, 0, 1 - a - w, a + w, y1, 1 - a, c, T.plank), b(1 - a - w, 0, 1 - a - w, 1 - a, y1, 1 - a, c, T.plank)];
const chairBoxes = (a, c) => [...legs4(a), b(.1, .45, .1, .9, .56, .9, c, T.plank), b(.1, .56, .78, .9, 1, .9, c, T.plank)];
const tableBoxes = (a, c) => [...legs4(a, .82, .1), b(0, .82, 0, 1, .96, 1, c, T.plank)];
const bedBoxes = (blanket) => [b(0, 0, 0, 1, .3, 1, WOOD, T.plank), b(.04, .3, .04, .96, .48, .96, 0xffffff, T.wool), b(.03, .3, .36, .97, .52, .97, blanket, T.wool), b(.12, .48, .07, .88, .6, .32, WHITE, T.wool)];
def(27, 'chair', '의자', { shape: 'deco', boxes: chairBoxes(WOOD, 0xd9a868), furn: true, noItem: true });
def(28, 'table', '탁자', { shape: 'deco', boxes: tableBoxes(WOOD, 0xd9a868), furn: true, noItem: true });
def(29, 'bed', '빨간 침대', { shape: 'deco', boxes: bedBoxes(0xe0453f), bed: true, furn: true });
function defDoor(base, key, name, color) {
  def(base, key, name, { shape: 'deco', door: true, base, doorColor: color, furn: true });
  def(base + 1, key + 'Top', name, { shape: 'deco', door: true, base, top: true, noItem: true, drop: base, doorColor: color });
  def(base + 2, key + 'Open', name, { shape: 'deco', door: true, base, open: true, solid: false, noItem: true, drop: base, doorColor: color });
  def(base + 3, key + 'TopOpen', name, { shape: 'deco', door: true, base, top: true, open: true, solid: false, noItem: true, drop: base, doorColor: color });
}
defDoor(30, 'door', '나무 문', 0x9a6a38);
def(34, 'torch', '횃불', { shape: 'deco', solid: false, light: 8, boxes: [b(.44, 0, .44, .56, .6, .56, 0x8a5a2b, T.plank), b(.38, .6, .38, .62, .82, .62, 0xffc83a), b(.44, .66, .44, .56, .9, .56, 0xfff6a0)] });
def(35, 'coal', '석탄', { shape: 'item', solid: false, boxes: [b(.25, .2, .25, .75, .6, .7, 0x2a2a2a, T.noise), b(.35, .5, .3, .65, .75, .6, 0x3a3a3a, T.noise)] });
def(36, 'tnt', '다이너마이트', { shape: 'deco', boxes: [b(.06, 0, .06, .94, .94, .94, 0xd8352a), b(.02, .32, .02, .98, .62, .98, 0xf5f5f5), b(.46, .94, .46, .54, 1, .54, 0x444444)] });
def(37, 'wool', '양털', { color: 0xf5f1e6, tile: T.wool });
// natural blocks by zone
def(38, 'cobble', '조약돌', { color: 0xa0a0a0, tile: T.cobble });
def(39, 'mossy', '이끼 돌', { color: 0xffffff, tile: T.mossy });
def(40, 'gravel', '자갈', { color: 0x9a9088, tile: T.gravel });
def(41, 'clay', '점토', { color: 0xa9b2c0, tile: T.smooth });
def(42, 'granite', '분홍 화강암', { color: 0xc98a78, tile: T.gravel });
def(43, 'ironore', '철광석', { color: 0xffffff, tile: T.oreIron, drop: 240, noItem: true });
def(44, 'goldore', '금광석', { color: 0xffffff, tile: T.oreGold, drop: 241, noItem: true });
def(45, 'gemore', '보석 원석', { color: 0xffffff, tile: T.oreGem, drop: 242, noItem: true });
def(46, 'rubyore', '루비 원석', { color: 0xffffff, tile: T.oreRuby, drop: 243, noItem: true });
def(47, 'emeraldore', '에메랄드 원석', { color: 0xffffff, tile: T.oreEmerald, drop: 244, noItem: true });
def(48, 'sandstone', '사암', { color: 0xe2cc8a, tile: T.sandstone, tTop: T.smooth });
def(49, 'redsand', '붉은 모래', { color: 0xd8783a, tile: T.smooth });
def(50, 'terra_o', '주황 흙벽', { color: 0xc8703a, tile: T.smooth });
def(51, 'terra_y', '노란 흙벽', { color: 0xd8a640, tile: T.smooth });
def(52, 'terra_b', '갈색 흙벽', { color: 0x8a5a3a, tile: T.smooth });
def(53, 'terra_w', '크림 흙벽', { color: 0xe8d0b8, tile: T.smooth });
def(54, 'cactus', '선인장', { shape: 'deco', boxes: [b(.08, 0, .08, .92, 1, .92, 0x4a9a3a, T.cactus)] });
def(55, 'ice', '얼음', { color: 0xa8d8ff, tile: T.ice });
def(56, 'packedice', '단단한 얼음', { color: 0x7ab4f0, tile: T.ice });
def(57, 'sprucelog', '가문비나무', { side: 0x4a3220, top: 0x8a6a42, bottom: 0x8a6a42, tSide: T.logside, tTop: T.logtop, tBot: T.logtop });
def(58, 'spruceleaves', '가문비 잎', { color: 0x2f6a3a, tile: T.leaf });
def(59, 'spruceplanks', '가문비 판자', { color: 0x7f5a3a, tile: T.plank });
def(60, 'birchlog', '자작나무', { side: 0xffffff, top: 0xd8c89a, bottom: 0xd8c89a, tSide: T.birchside, tTop: T.logtop, tBot: T.logtop });
def(61, 'birchleaves', '자작 잎', { color: 0x80b84a, tile: T.leaf });
def(62, 'birchplanks', '자작 판자', { color: 0xe2d2a0, tile: T.plank });
def(63, 'cherrylog', '벚나무', { side: 0x5a3040, top: 0xd89aa0, bottom: 0xd89aa0, tSide: T.logside, tTop: T.logtop, tBot: T.logtop });
def(64, 'cherryleaves', '벚꽃 잎', { color: 0xf6b2cf, tile: T.leaf });
def(65, 'cherryplanks', '벚나무 판자', { color: 0xeeb0b0, tile: T.plank });
def(66, 'pumpkin', '호박', { side: 0xf08a1a, bottom: 0xf08a1a, top: 0xd87a1a, tSide: T.ribs, tTop: T.ribs });
def(67, 'melon', '수박', { color: 0xffffff, top: 0x8ac850, tSide: T.melon, tTop: T.smooth, tBot: T.smooth, bottom: 0x8ac850 });
def(68, 'hay', '건초', { color: 0xe0c040, tile: T.hay, tTop: T.ribs, tBot: T.ribs });
const mush = (c, spots) => [b(.42, 0, .42, .58, .35, .58, 0xf0e8d8), b(.25, .35, .25, .75, .55, .75, c), ...(spots ? [b(.3, .55, .35, .4, .57, .45, WHITE), b(.55, .55, .55, .65, .57, .65, WHITE)] : [])];
def(69, 'mush_r', '빨간 버섯', Object.assign({ boxes: mush(0xe0302a, true) }, plant));
def(70, 'mush_b', '갈색 버섯', Object.assign({ boxes: mush(0xa07050, false) }, plant));
def(71, 'tallgrass', '풀', Object.assign({ boxes: [b(.2, 0, .45, .28, .55, .53, 0x5cb040), b(.45, 0, .25, .53, .75, .33, 0x4aa035), b(.6, 0, .6, .68, .6, .68, 0x5cb040), b(.35, 0, .65, .43, .45, .73, 0x6cc050), b(.7, 0, .3, .78, .5, .38, 0x4aa035)] }, plant));
def(72, 'flower_p', '분홍 꽃', Object.assign({ boxes: flower(0xff8ac0) }, plant));
def(73, 'flower_w', '하얀 꽃', Object.assign({ boxes: flower(0xffffff) }, plant));
def(74, 'flower_v', '보라 꽃', Object.assign({ boxes: flower(0xa050e0) }, plant));
def(75, 'flower_o', '주황 꽃', Object.assign({ boxes: flower(0xff9020) }, plant));
def(76, 'coral_r', '빨간 산호', { color: 0xe04050, tile: T.coral });
def(77, 'coral_y', '노란 산호', { color: 0xf0d040, tile: T.coral });
def(78, 'coral_p', '분홍 산호', { color: 0xf080c0, tile: T.coral });
def(79, 'coral_b', '파란 산호', { color: 0x4080f0, tile: T.coral });
def(80, 'seastone', '바다돌', { color: 0x5aa8a0, tile: T.seastone });
def(81, 'sealantern', '바다 등불', { color: 0xd8fff4, tile: T.lamp, light: 10 });
def(82, 'glowblock', '빛 블록', { color: 0xffe890, tile: T.lamp, light: 10 });
def(83, 'obsidian', '흑요석', { color: 0x2a1a40, tile: T.noise });
def(84, 'ironblock', '철 블록', { color: 0xdedede, tile: T.lamp });
def(85, 'goldblock', '금 블록', { color: 0xffd23a, tile: T.lamp });
def(86, 'gemblock', '보석 블록', { color: 0x6af0f0, tile: T.lamp });
def(87, 'stonebrick', '돌벽돌', { color: 0xa0a0a0, tile: T.stonebrick });
def(88, 'quartz', '대리석', { color: 0xf4f0ea, tile: T.smooth });
def(89, 'mud', '진흙', { color: 0x5a4a40, tile: T.noise });
def(90, 'snowgrass', '눈 덮인 땅', { top: 0xf6faff, side: 0xffffff, bottom: 0x8b6a43, tTop: T.snow, tSide: T.snowside });
def(91, 'rubyblock', '루비 블록', { color: 0xe8305a, tile: T.lamp });
def(92, 'emeraldblock', '에메랄드 블록', { color: 0x30d070, tile: T.lamp });
def(93, 'turret', '터렛', { shape: 'deco', boxes: [b(.12, 0, .12, .88, .45, .88, 0x5a6670, T.noise), b(.2, .45, .2, .8, .55, .8, 0xffc020), b(.3, .55, .3, .7, .6, .7, 0x333333)],
  iconBoxes: [b(.25, .6, .25, .75, .95, .75, 0x6a7a80, T.noise), b(.44, .7, .75, .56, .82, 1, 0x222222), b(.4, .82, .74, .6, .88, .76, 0xff3030)] });
// volcano and city
def(94, 'lava', '용암', { color: 0xffffff, tile: T.lava, unbreak: true, noItem: true, hot: true, glow: 1 });
def(95, 'lavahot', '용암', { color: 0xffffff, tile: T.lava, unbreak: true, noItem: true, hot: true, glow: 1, light: 8 });
def(96, 'basalt', '현무암', { color: 0x6a646e, tile: T.basalt });
def(97, 'magma', '불꽃 바위', { color: 0xffffff, tile: T.magma, glow: .55 });
def(98, 'asphalt', '도로', { color: 0x4a4a50, tile: T.noise });
def(99, 'linez', '노란 줄 도로', { color: 0x4a4a50, top: 0xffffff, tTop: T.linez });
def(208, 'linex', '노란 줄 도로 (가로)', { color: 0x4a4a50, top: 0xffffff, tTop: T.linex, noItem: true, drop: 99 });
def(209, 'crosswalk', '횡단보도', { color: 0x4a4a50, top: 0xffffff, tTop: T.crosswalk });
def(215, 'crossx', '횡단보도 (가로)', { color: 0x4a4a50, top: 0xffffff, tTop: T.crossx, noItem: true, drop: 209 });
def(210, 'concrete', '콘크리트', { color: 0xb4b6b8, tile: T.smooth });
def(211, 'window', '빌딩 창문', { color: 0xffffff, tile: T.window });
def(212, 'winlit', '불 켜진 창문', { color: 0xffffff, tile: T.winlit, glow: .95 });
def(213, 'lamppost', '쇠기둥', { shape: 'deco', boxes: [b(.42, 0, .42, .58, 1, .58, 0x4a5258)], furn: true });
def(214, 'streetlamp', '가로등', { shape: 'deco', light: 9, boxes: [b(.42, 0, .42, .58, .3, .58, 0x4a5258), b(.22, .3, .22, .78, .75, .78, 0xfff0b0, T.lamp), b(.15, .75, .15, .85, .88, .85, 0x3a4248)] });
// items (never placed in the world)
const ingot = (c) => [b(.2, .25, .3, .8, .45, .7, c, T.lamp), b(.28, .45, .36, .72, .55, .64, c, T.lamp)];
const gemShape = (c) => [b(.3, .25, .3, .7, .65, .7, c, T.lamp), b(.38, .65, .38, .62, .78, .62, c, T.lamp), b(.38, .12, .38, .62, .25, .62, c, T.lamp)];
def(240, 'iron', '철', { shape: 'item', solid: false, boxes: ingot(0xdcdcdc) });
def(241, 'gold', '금', { shape: 'item', solid: false, boxes: ingot(0xffd23a) });
def(242, 'gem', '보석', { shape: 'item', solid: false, boxes: gemShape(0x5af0f0) });
def(243, 'ruby', '루비', { shape: 'item', solid: false, boxes: gemShape(0xe8305a) });
def(244, 'emerald', '에메랄드', { shape: 'item', solid: false, boxes: gemShape(0x30d070) });
def(245, 'bow', '활', { shape: 'item', tool: 'bow', solid: false, boxes: [b(.45, 0, .45, .55, .15, .55, 0x8a5a2b, T.plank), b(.38, .12, .45, .5, .3, .55, 0x8a5a2b, T.plank), b(.33, .28, .45, .43, .72, .55, 0x8a5a2b, T.plank), b(.38, .7, .45, .5, .88, .55, 0x8a5a2b, T.plank), b(.45, .85, .45, .55, 1, .55, 0x8a5a2b, T.plank), b(.6, .05, .49, .63, .95, .51, 0xeeeeee)] });
// a pixel heart standing up in the x-y plane, 7 cells wide and 6 tall; hi = the shiny cell
const HEART_ROWS = [[[1, 3], [4, 6]], [[0, 7]], [[0, 7]], [[1, 6]], [[2, 5]], [[3, 4]]];
const heartBoxes = (x, y, z, w, h, d, col, tile, hi = 0xffffff, glow = 0) => {
  const cw = w / 7, ch = h / 6, o = [];
  HEART_ROWS.forEach((r, i) => r.forEach(([p, q]) => o.push([x + p * cw, y + h - (i + 1) * ch, z, x + q * cw, y + h - i * ch, z + d, col, tile, glow])));
  o.push([x + cw, y + h - 2 * ch, z - .012, x + 2 * cw, y + h - ch, z + d + .012, hi, T.smooth, glow]);
  return o;
};
// heart wands: tap to send a heart a short way (what the heart does is in SHOTS, game.js)
const wandBoxes = (stick, stile, heart, tile, bow, hi, extra = []) => [b(.465, 0, .465, .535, .48, .535, stick, stile), b(.445, 0, .445, .555, .06, .555, bow), ...heartBoxes(.17, .42, .44, .66, .58, .12, heart, tile, hi),
  b(.34, .32, .45, .46, .44, .55, bow), b(.54, .32, .45, .66, .44, .55, bow), b(.46, .35, .44, .54, .42, .56, hi), ...extra];
def(246, 'wand', '하트봉', { shape: 'item', tool: 'wand', shot: 'heart', solid: false, boxes: wandBoxes(0xd9a868, T.plank, 0xff5a94, T.smooth, 0xfdd835, 0xffd0e0) });

def(247, 'boat', '나무배', { shape: 'item', tool: 'boat', furn: true, solid: false, boxes: [b(.2, .2, .05, .8, .3, .95, 0x9a6a38, T.plank), b(.12, .3, 0, .22, .55, 1, 0xcc9c5e, T.plank), b(.78, .3, 0, .88, .55, 1, 0xcc9c5e, T.plank),
  b(.2, .3, 0, .8, .55, .1, 0xcc9c5e, T.plank), b(.2, .3, .9, .8, .55, 1, 0xcc9c5e, T.plank), b(.2, .42, .55, .8, .5, .72, 0x7a5232, T.plank), b(.47, .5, .12, .53, 1, .18, 0x7a5232), b(.53, .72, .13, .85, .98, .17, 0xe53935)] });

// ---------------------------------------------------------------- furniture (100 kinds, ids 100..199)
let FID = 100;
const FURN = [];
function furn(name, boxes, o = {}) { const id = FID++; def(id, 'f' + id, name, Object.assign({ shape: 'deco', boxes, furn: true }, o)); FURN.push(id); return id; }
const WOODS = [
  { n: '참나무', a: 0xa8743f, c: 0xd9a868, pl: 8, rec: [] }, { n: '자작나무', a: 0xcdb98a, c: 0xeadcb4, pl: 62, rec: [] },
  { n: '가문비나무', a: 0x5a3a22, c: 0x7f5a3a, pl: 59, rec: [] }, { n: '벚나무', a: 0xc97a7a, c: 0xeeb0b0, pl: 65, rec: [] },
  { n: '하얀', a: 0xd8d8d8, c: 0xfafafa, pl: 62, rec: [[22, 1]] }];
const wr = (w, n) => [[w.pl, n], ...w.rec];
const IRON = 240, GOLD = 241;
WOODS.forEach(w => furn(w.n + ' 의자', chairBoxes(w.a, w.c), { rec: wr(w, 2) }));
WOODS.forEach(w => furn(w.n + ' 탁자', tableBoxes(w.a, w.c), { rec: wr(w, 3) }));
WOODS.forEach(w => furn(w.n + ' 스툴', [...legs4(w.a, .5, .25, .08), b(.2, .5, .2, .8, .6, .8, w.c, T.plank)], { rec: wr(w, 1) }));
WOODS.slice(0, 3).forEach(w => furn(w.n + ' 벤치', [b(.05, 0, .25, .15, .4, .75, w.a, T.plank), b(.85, 0, .25, .95, .4, .75, w.a, T.plank), b(0, .4, .2, 1, .5, .8, w.c, T.plank), b(0, .5, .72, 1, .9, .82, w.c, T.plank)], { rec: wr(w, 3) }));
const BOOKC = [0xe53935, 0x2a4fd0, 0x43a047, 0xfdd835, 0x8e44ad, 0xfb8c00, 0x4fc3f7, 0xf48fb1];
const books = (y0, y1) => { const o = []; for (let i = 0; i < 8; i++) { const x = .1 + i * .1; o.push(b(x, y0, .3, x + .08, y1 - (i % 3) * .05, .85, BOOKC[(i * 3 + (y0 > .3 ? 2 : 0)) % 8])); } return o; };
WOODS.slice(0, 3).forEach(w => furn(w.n + ' 책장', [b(0, 0, .85, 1, 1, 1, w.a, T.plank), b(0, 0, 0, .08, 1, .85, w.a, T.plank), b(.92, 0, 0, 1, 1, .85, w.a, T.plank),
  b(.08, 0, 0, .92, .06, .85, w.c, T.plank), b(.08, .47, 0, .92, .53, .85, w.c, T.plank), b(.08, .94, 0, .92, 1, .85, w.c, T.plank), ...books(.06, .42), ...books(.53, .89)], { rec: wr(w, 3) }));
WOODS.slice(0, 3).forEach(w => furn(w.n + ' 서랍장', [b(.05, 0, .1, .95, .92, .9, w.a, T.plank), ...[0, 1, 2].flatMap(i => [b(.1, .05 + i * .29, .9, .9, .3 + i * .29, .93, w.c, T.plank), b(.45, .15 + i * .29, .93, .55, .2 + i * .29, .96, 0xffd84a)])], { rec: wr(w, 3) }));
WOODS.slice(0, 2).forEach(w => furn(w.n + ' 책상', [b(0, .72, .1, 1, .82, .9, w.c, T.plank), b(.05, 0, .15, .4, .72, .85, w.a, T.plank), b(.18, .35, .85, .26, .4, .88, 0xffd84a), b(.85, 0, .15, .95, .72, .25, w.a, T.plank), b(.85, 0, .75, .95, .72, .85, w.a, T.plank)], { rec: wr(w, 4) }));
WOODS.slice(0, 2).forEach(w => furn(w.n + ' 옷장', [b(.05, 0, .15, .95, 1, .95, w.a, T.plank), b(.49, .05, .95, .51, .95, .97, 0x333333), b(.4, .45, .95, .46, .55, .98, 0xffd84a), b(.54, .45, .95, .6, .55, .98, 0xffd84a)], { rec: wr(w, 4) }));
WOODS.slice(0, 3).forEach(w => furn(w.n + ' 울타리', [b(.4, 0, .4, .6, 1, .6, w.a, T.plank), b(0, .3, .45, 1, .42, .55, w.c, T.plank), b(0, .7, .45, 1, .82, .55, w.c, T.plank)], { rec: wr(w, 2), n: 3 }));
['orange', 'yellow', 'green', 'sky', 'blue', 'purple', 'pink', 'black'].forEach(k => furn(CL[k].n + ' 침대', bedBoxes(CL[k].c), { bed: true, rec: [[8, 2], [37, 2], [CL[k].id, 1]] }));
const sofa = (c, x0 = 0, x1 = 1) => [b(x0, .08, .1, x1, .42, .9, c, T.wool), b(x0, .42, .68, x1, .9, .9, c, T.wool), b(x0, .42, .1, x0 + .14, .65, .68, c, T.wool), b(x1 - .14, .42, .1, x1, .65, .68, c, T.wool),
  b(x0 + .05, 0, .15, x0 + .15, .08, .25, 0x3a2a1a), b(x1 - .15, 0, .15, x1 - .05, .08, .25, 0x3a2a1a), b(x0 + .05, 0, .75, x0 + .15, .08, .85, 0x3a2a1a), b(x1 - .15, 0, .75, x1 - .05, .08, .85, 0x3a2a1a)];
['red', 'yellow', 'green', 'blue', 'purple', 'pink'].forEach(k => furn(CL[k].n + ' 소파', sofa(CL[k].c), { rec: [[37, 2], [CL[k].id, 1]] }));
['orange', 'sky', 'white', 'black'].forEach(k => furn(CL[k].n + ' 안락의자', sofa(CL[k].c, .1, .9), { rec: [[37, 1], [CL[k].id, 1], [8, 1]] }));
COLORS.forEach(([k]) => furn(CL[k].n + ' 카펫', [b(0, 0, 0, 1, .06, 1, CL[k].c, T.wool)], { solid: false, rec: [[37, 1], [CL[k].id, 1]], n: 2 }));
['red', 'yellow', 'green', 'sky', 'pink'].forEach(k => furn(CL[k].n + ' 스탠드', [b(.32, 0, .32, .68, .06, .68, 0x444444), b(.46, .06, .46, .54, .6, .54, 0x888888), b(.25, .6, .25, .75, .95, .75, CL[k].c, T.wool), b(.4, .55, .4, .6, .62, .6, 0xfff6a0)], { light: 9, rec: [[34, 1], [CL[k].id, 1]] }));
const pot = (top) => [b(.3, 0, .3, .7, .35, .7, 0xc0643a), b(.33, .35, .33, .67, .37, .67, 0x5a3a22), ...top];
[[24, 0xe8344a, '빨간'], [25, 0xffcf26, '노란'], [26, 0x3f7cff, '파란'], [72, 0xff8ac0, '분홍'], [74, 0xa050e0, '보라']].forEach(([fid, c, n]) =>
  furn(n + ' 꽃 화분', pot([b(.47, .37, .47, .53, .7, .53, GREEN), b(.33, .5, .47, .47, .56, .53, GREEN), b(.36, .68, .36, .64, .9, .64, c), b(.45, .76, .45, .55, .92, .55, 0xffe680)]), { rec: [[41, 1], [fid, 1]] }));
furn('선인장 화분', pot([b(.4, .37, .4, .6, .85, .6, 0x4a9a3a, T.cactus), b(.25, .55, .45, .4, .62, .55, 0x4a9a3a, T.cactus), b(.25, .62, .45, .32, .75, .55, 0x4a9a3a, T.cactus)]), { rec: [[41, 1], [54, 1]] });
furn('큰 화분', [b(.25, 0, .25, .75, .4, .75, 0xc0643a), b(.15, .4, .15, .85, .95, .85, 0x3f9b3a, T.leaf), b(.35, .95, .35, .65, 1, .65, 0x3f9b3a, T.leaf)], { rec: [[41, 1], [7, 2]] });
furn('랜턴', [b(.3, 0, .3, .7, .08, .7, 0x333333), b(.33, .08, .33, .67, .55, .67, 0xffd86a, T.lamp), b(.3, .55, .3, .7, .63, .7, 0x333333), b(.45, .63, .45, .55, .75, .55, 0x333333)], { light: 10, rec: [[IRON, 1], [34, 1]] });
[['하얀', 0xfafafa, 22], ['분홍', 0xf48fb1, 21], ['하늘색', 0x4fc3f7, 18]].forEach(([n, c, cid]) => furn(n + ' 촛불', [b(.42, 0, .42, .58, .4, .58, c, T.wool), b(.48, .4, .48, .52, .45, .52, 0x333333), b(.45, .45, .45, .55, .6, .55, 0xffd040)], { solid: false, light: 7, rec: [[37, 1], [34, 1], ...(cid === 22 ? [] : [[cid, 1]])] }));
furn('호박등', [b(.1, 0, .1, .9, .8, .9, 0xf08a1a, T.ribs), b(.25, .45, .9, .4, .6, .91, 0xffe060), b(.6, .45, .9, .75, .6, .91, 0xffe060), b(.25, .18, .9, .75, .3, .91, 0xffe060), b(.45, .8, .45, .55, .92, .55, 0x5a7a2a)], { light: 9, rec: [[66, 1], [34, 1]] });
furn('모닥불', [b(0, 0, .35, 1, .15, .5, 0x6a4a2a, T.logside), b(.35, .1, 0, .5, .25, 1, 0x6a4a2a, T.logside), b(.3, .15, .3, .7, .5, .7, 0xff8a20), b(.4, .4, .4, .6, .75, .6, 0xffd040)], { solid: false, light: 10, rec: [[6, 2], [35, 1]] });
furn('냉장고', [b(.1, 0, .1, .9, 1, .9, 0xf2f2f2), b(.1, .6, .9, .9, .62, .91, 0xbbbbbb), b(.75, .65, .9, .8, .9, .94, 0x999999), b(.75, .2, .9, .8, .5, .94, 0x999999)], { rec: [[IRON, 2], [22, 1]] });
furn('가스레인지', [b(.05, 0, .05, .95, .9, .95, 0x555555), b(.15, .9, .15, .4, .92, .4, 0x222222), b(.6, .9, .15, .85, .92, .4, 0x222222), b(.15, .9, .6, .4, .92, .85, 0x222222), b(.6, .9, .6, .85, .92, .85, 0x222222), b(.2, .15, .95, .8, .55, .96, 0x222222), b(.2, .7, .95, .3, .8, .98, 0xdddddd), b(.45, .7, .95, .55, .8, .98, 0xdddddd), b(.7, .7, .95, .8, .8, .98, 0xdddddd)], { rec: [[IRON, 2], [35, 1]] });
furn('부엌 싱크대', [b(.05, 0, .05, .95, .8, .95, 0xd9a868, T.plank), b(0, .8, 0, 1, .9, 1, 0xcccccc), b(.25, .9, .2, .75, .905, .7, 0x7fb6e0), b(.47, .9, .75, .53, 1, .81, 0xbbbbbb), b(.47, .94, .6, .53, .98, .81, 0xbbbbbb)], { rec: [[IRON, 1], [8, 2]] });
furn('부엌 찬장', [b(.05, 0, .05, .95, .8, .95, 0xd9a868, T.plank), b(0, .8, 0, 1, .9, 1, 0xeeeeee), b(.49, .05, .95, .51, .75, .96, 0x8a5a30), b(.4, .4, .95, .46, .48, .98, 0xffd84a), b(.54, .4, .95, .6, .48, .98, 0xffd84a)], { rec: [[8, 3]] });
furn('욕조', [b(0, 0, .1, 1, .15, .9, WHITE), b(0, .15, .1, 1, .55, .18, WHITE), b(0, .15, .82, 1, .55, .9, WHITE), b(0, .15, .18, .08, .55, .82, WHITE), b(.92, .15, .18, 1, .55, .82, WHITE), b(.08, .15, .18, .92, .45, .82, 0x6fc3ff), b(.3, .45, .4, .42, .55, .52, 0xffd800), b(.42, .5, .44, .46, .53, .48, 0xff8a00)], { rec: [[22, 3]] });
furn('변기', [b(.3, 0, .25, .7, .35, .7, WHITE), b(.22, .35, .2, .78, .45, .75, WHITE), b(.32, .44, .26, .68, .451, .66, 0x9ad0f0), b(.2, .35, .75, .8, .85, .95, WHITE), b(.55, .75, .74, .65, .8, .75, 0xbbbbbb)], { rec: [[22, 2]] });
furn('세면대', [b(.42, 0, .42, .58, .65, .58, WHITE), b(.2, .65, .2, .8, .82, .8, WHITE), b(.28, .81, .28, .72, .825, .72, 0x7fb6e0), b(.47, .82, .72, .53, .95, .78, 0xbbbbbb)], { rec: [[22, 1], [IRON, 1]] });
furn('텔레비전', [b(.35, 0, .35, .65, .08, .65, 0x333333), b(.45, .08, .45, .55, .25, .55, 0x333333), b(.02, .25, .42, .98, .9, .58, 0x222222), b(.08, .3, .58, .92, .85, .59, 0x3aa0ff), b(.2, .45, .585, .45, .7, .592, 0xffe060)], { rec: [[IRON, 1], [12, 1], [23, 1]] });
furn('컴퓨터', [b(.2, .2, .55, .8, .7, .65, 0x333333), b(.25, .25, .65, .75, .65, .66, 0x5ad0ff), b(.45, 0, .55, .55, .2, .62, 0x333333), b(.2, 0, .15, .8, .05, .4, 0xdddddd)], { rec: [[IRON, 1], [12, 1]] });
furn('괘종시계', [b(.25, 0, .3, .75, 1, .7, 0x7a5232, T.plank), b(.3, .65, .7, .7, .92, .71, WHITE), b(.49, .75, .71, .51, .88, .72, 0x111111), b(.5, .77, .71, .62, .79, .72, 0x111111), b(.47, .2, .7, .53, .5, .705, 0xffd84a)], { rec: [[8, 2], [GOLD, 1]] });
furn('피아노', [b(0, .25, .25, 1, 1, .75, 0x1a1a1a), b(0, .55, .75, 1, .62, .95, 0xffffff), ...[.1, .2, .4, .5, .6, .8].map(x => b(x, .62, .75, x + .05, .66, .88, 0x111111)), b(.05, 0, .3, .12, .25, .9, 0x1a1a1a), b(.88, 0, .3, .95, .25, .9, 0x1a1a1a)], { rec: [[23, 2], [22, 1]] });
furn('보물상자', [b(.08, 0, .08, .92, .55, .92, 0x9a6a38, T.plank), b(.06, .55, .06, .94, .78, .94, 0x7a5228, T.plank), b(.45, .4, .92, .55, .6, .95, 0xffd84a)], { rec: [[8, 4]] });
furn('나무통', [b(.15, 0, .15, .85, .9, .85, 0x8a5a30, T.plank), b(.13, .15, .13, .87, .22, .87, 0x444444), b(.13, .68, .13, .87, .75, .87, 0x444444), b(.2, .9, .2, .8, .92, .8, 0x6a4520)], { rec: [[8, 3]] });
furn('나무 상자', [b(.05, 0, .05, .95, .9, .95, 0xc89b5c, T.plank), b(.05, 0, .95, .95, .12, .97, 0x8a5a30), b(.05, .78, .95, .95, .9, .97, 0x8a5a30), b(.05, .12, .95, .17, .78, .97, 0x8a5a30), b(.83, .12, .95, .95, .78, .97, 0x8a5a30)], { rec: [[8, 2]] });
const teddy = (c) => [b(.3, .1, .35, .7, .45, .7, c, T.wool), b(.32, .45, .37, .68, .78, .68, c, T.wool), b(.3, .75, .48, .42, .87, .56, c, T.wool), b(.58, .75, .48, .7, .87, .56, c, T.wool),
  b(.43, .52, .68, .57, .62, .73, 0xf0dcc0), b(.47, .58, .73, .53, .62, .74, 0x222222), b(.38, .65, .68, .44, .71, .69, 0x111111), b(.56, .65, .68, .62, .71, .69, 0x111111),
  b(.2, .15, .45, .3, .4, .6, c, T.wool), b(.7, .15, .45, .8, .4, .6, c, T.wool), b(.32, 0, .55, .45, .12, .85, c, T.wool), b(.55, 0, .55, .68, .12, .85, c, T.wool)];
[['갈색', 0x9a6a3a, null], ['분홍', 0xf4a6c0, 21], ['하얀', 0xf5f0e8, 22]].forEach(([n, c, cid]) => furn(n + ' 곰인형', teddy(c), { rec: [[37, 2], ...(cid ? [[cid, 1]] : [[2, 1]])] }));
furn('케이크', [b(.15, 0, .15, .85, .35, .85, 0xfff4e0), b(.13, .35, .13, .87, .42, .87, 0xff9ec8), b(.25, .42, .25, .33, .5, .33, 0xe0202a), b(.67, .42, .67, .75, .5, .75, 0xe0202a), b(.25, .42, .67, .33, .5, .75, 0xe0202a), b(.67, .42, .25, .75, .5, .33, 0xe0202a), b(.47, .42, .47, .53, .6, .53, 0x6ab0ff), b(.48, .6, .48, .52, .68, .52, 0xffd040)], { rec: [[22, 1], [67, 1]] });
furn('눈사람', [b(.2, 0, .2, .8, .45, .8, WHITE, T.snow), b(.28, .45, .28, .72, .72, .72, WHITE, T.snow), b(.33, .72, .33, .67, .98, .67, WHITE, T.snow), b(.47, .8, .67, .53, .86, .82, 0xff8a20), b(.38, .87, .67, .43, .92, .68, 0x111111), b(.57, .87, .67, .62, .92, .68, 0x111111), b(.48, .52, .72, .52, .56, .73, 0x111111), b(.48, .62, .72, .52, .66, .73, 0x111111)], { rec: [[10, 3], [35, 1]] });
furn('우체통', [b(.45, 0, .45, .55, .6, .55, 0x7a5232), b(.3, .6, .25, .7, .85, .8, 0xe53935), b(.7, .7, .5, .73, .95, .55, 0xffd800)], { rec: [[IRON, 1], [14, 1]] });
furn('쓰레기통', [b(.25, 0, .25, .75, .7, .75, 0x8a9aa0), b(.22, .7, .22, .78, .76, .78, 0x6a7a80), b(.45, .76, .45, .55, .8, .55, 0x555555)], { rec: [[IRON, 2]] });
furn('비치볼', [b(.3, 0, .3, .7, .4, .7, 0xe53935), b(.29, .13, .29, .71, .27, .71, 0x2a4fd0), b(.4, .4, .4, .6, .42, .6, WHITE)], { rec: [[14, 1], [16, 1], [19, 1]] });
furn('지구본', [b(.35, 0, .35, .65, .06, .65, 0x7a5232), b(.47, .06, .47, .53, .2, .53, 0xffd84a), b(.25, .2, .25, .75, .7, .75, 0x2a7ad0), b(.24, .35, .3, .5, .55, .55, 0x43a047), b(.5, .25, .55, .76, .45, .76, 0x43a047), b(.45, .5, .24, .7, .66, .4, 0x43a047)], { rec: [[19, 1], [17, 1], [8, 1]] });
// extra doors
defDoor(200, 'whitedoor', '하얀 문', 0xf2f2f2);
defDoor(204, 'pinkdoor', '분홍 문', 0xeea0b0);

// ---------------------------------------------------------------- furniture from volcano, city, jewel and sea materials (ids 216..239)
const g = (x0, y0, z0, x1, y1, z1, col, tile = T.smooth, glow = 1) => [x0, y0, z0, x1, y1, z1, col, tile, glow]; // a box that shines at night
const NEWF = [];
function gear(id, key, name, boxes, rec, desc, o = {}) { def(id, key, name, Object.assign({ shape: 'deco', boxes, furn: true, rec, desc, snd: 'stone' }, o)); NEWF.push(id); }
const ROCK = 0x6a646e, DARK = 0x4a4650, OBS = 0x2e1c48, GOLDC = 0xffd23a, GOLDD = 0xd9a520, STEEL = 0xaeb6bc, CONC = 0xb4b6b8, ROAD = 0x4a4a50;
const throne = (a, c, seat, tile) => [b(.08, 0, .08, .92, .42, .9, a, tile), b(.14, .42, .2, .86, .5, .88, seat, T.wool), b(.08, .42, .06, .92, 1, .2, a, tile), b(.2, .5, .2, .8, .9, .23, seat, T.wool),
  b(.08, .42, .2, .2, .66, .9, c, tile), b(.8, .42, .2, .92, .66, .9, c, tile)];
gear(216, 'lavalamp', '용암 램프', [b(.3, 0, .3, .7, .14, .7, 0x3a3a40), g(.34, .14, .34, .66, .78, .66, 0xff7a1e, T.smooth, .9), g(.31, .24, .4, .69, .38, .58, 0xffd040), g(.4, .48, .31, .56, .62, .69, 0xffd040), g(.44, .3, .32, .6, .4, .68, 0xffe680), b(.36, .78, .36, .64, .9, .64, 0x3a3a40)],
  [[97, 1], [12, 1]], '말랑말랑 용암이 빛나요', { light: 9, snd: 'glass' });
gear(217, 'fireplace', '화산 벽난로', [b(0, 0, 0, 1, .12, 1, DARK, T.basalt), b(0, .12, 0, .2, .8, .95, ROCK, T.basalt), b(.8, .12, 0, 1, .8, .95, ROCK, T.basalt), b(.2, .12, 0, .8, .8, .2, DARK, T.basalt), b(0, .8, 0, 1, 1, 1, ROCK, T.basalt),
  g(.24, .12, .3, .76, .24, .8, 0xffffff, T.magma), g(.32, .24, .36, .68, .5, .7, 0xff7a1e), g(.42, .24, .42, .6, .66, .62, 0xffd040)], [[96, 3], [97, 1]], '거실이 따뜻하고 환해져요', { light: 10 });
gear(218, 'basaltchair', '현무암 의자', [b(.12, 0, .12, .88, .45, .88, ROCK, T.basalt), b(.08, .45, .08, .92, .55, .92, DARK, T.basalt), b(.08, .55, .08, .92, 1, .24, ROCK, T.basalt)], [[96, 2]], '화산섬 돌로 만든 의자');
gear(219, 'basalttable', '현무암 탁자', [b(.32, 0, .32, .68, .8, .68, ROCK, T.basalt), b(.2, 0, .2, .8, .1, .8, DARK, T.basalt), b(0, .8, 0, 1, .95, 1, DARK, T.basalt)], [[96, 3]], '화산섬 돌로 만든 탁자');
gear(220, 'obthrone', '흑요석 왕좌', [...throne(OBS, 0x3c2660, 0xa52a4a, T.noise), b(.08, 1, .06, .2, 1.18, .2, OBS), b(.8, 1, .06, .92, 1.18, .2, OBS), g(.42, .92, .2, .58, 1.08, .24, 0xff3a68)], [[83, 3], [243, 1]], '마왕님 자리!');
gear(221, 'hotspring', '돌 온천', [b(0, 0, 0, 1, .2, 1, ROCK, T.basalt), b(0, .2, 0, 1, .62, .14, ROCK, T.basalt), b(0, .2, .86, 1, .62, 1, ROCK, T.basalt), b(0, .2, .14, .14, .62, .86, DARK, T.basalt), b(.86, .2, .14, 1, .62, .86, DARK, T.basalt), b(.14, .2, .14, .86, .5, .86, 0x6fd0e8), b(.3, .5, .3, .44, .53, .44, 0xffffff), b(.58, .5, .52, .68, .53, .62, 0xffffff)],
  [[96, 2], [97, 1], [5, 1]], '놓기 모드로 누르면 하트가 차요', { use: 'spa' });
gear(222, 'goldthrone', '황금 왕좌', [...throne(GOLDC, GOLDD, 0xc62848, T.smooth), b(.08, 1, .06, .2, 1.14, .2, GOLDC), b(.44, 1, .06, .56, 1.2, .2, GOLDC), b(.8, 1, .06, .92, 1.14, .2, GOLDC), b(.45, .9, .2, .55, 1, .24, 0x30d070)], [[241, 3], [243, 1]], '임금님 자리!');
gear(223, 'chandelier', '보석 샹들리에', [b(.47, .7, .47, .53, 1, .53, GOLDD), b(.1, .6, .44, .9, .68, .56, GOLDC), b(.44, .6, .1, .56, .68, .9, GOLDC), ...[[.1, .44], [.78, .44], [.44, .1], [.44, .78]].flatMap(([x, z]) => [g(x, .68, z, x + .12, .82, z + .12, 0xfff0b0), g(x + .02, .44, z + .02, x + .1, .6, z + .1, 0x6af0f0)]), g(.42, .36, .42, .58, .6, .58, 0x6af0f0)],
  [[241, 1], [242, 1], [34, 1]], '천장 아래쪽을 눌러서 달아요', { light: 10, solid: false, snd: 'glass' });
gear(224, 'trophy', '황금 트로피', [b(.25, 0, .25, .75, .16, .75, 0x5a3a22, T.plank), b(.44, .16, .44, .56, .4, .56, GOLDD), b(.3, .4, .3, .7, .85, .7, GOLDC), b(.18, .5, .45, .3, .56, .55, GOLDD), b(.18, .7, .45, .3, .76, .55, GOLDD), b(.18, .56, .45, .23, .7, .55, GOLDD), b(.7, .5, .45, .82, .56, .55, GOLDD), b(.7, .7, .45, .82, .76, .55, GOLDD), b(.77, .56, .45, .82, .7, .55, GOLDD), b(.44, .55, .7, .56, .72, .72, 0xfff6c0)],
  [[241, 2]], '내가 1등!');
gear(225, 'crownbox', '왕관 진열대', [b(.14, 0, .14, .86, .36, .86, 0x7a2440, T.wool), b(.1, .36, .1, .9, .42, .9, GOLDC), b(.3, .5, .3, .7, .6, .7, GOLDC), ...[[.3, .3], [.6, .3], [.3, .6], [.6, .6]].map(([x, z]) => b(x, .6, z, x + .1, .76, z + .1, GOLDC)), b(.46, .52, .7, .54, .6, .72, 0xe8305a), b(.7, .52, .46, .72, .6, .54, 0x5af0f0), b(.12, .42, .12, .88, 1, .88, 0xffffff, T.glass)],
  [[241, 1], [242, 1], [12, 1]], '반짝반짝 보석 왕관', { snd: 'glass' });
gear(226, 'rubyheart', '루비 하트', [b(.32, 0, .32, .68, .1, .68, GOLDC), g(.44, .1, .42, .56, .26, .58, 0xe8305a, T.smooth, .8), g(.32, .26, .42, .68, .42, .58, 0xe8305a, T.smooth, .8), g(.2, .42, .42, .8, .7, .58, 0xe8305a, T.smooth, .8), g(.2, .7, .42, .46, .84, .58, 0xff4a74, T.smooth, .8), g(.54, .7, .42, .8, .84, .58, 0xff4a74, T.smooth, .8), g(.28, .66, .58, .38, .76, .6, 0xffc0d0)],
  [[243, 2]], '사랑해요! 은은하게 빛나요', { light: 7, snd: 'glass' });
gear(227, 'emeraldlamp', '에메랄드 스탠드', [b(.3, 0, .3, .7, .07, .7, STEEL), b(.46, .07, .46, .54, .5, .54, STEEL), g(.3, .5, .3, .7, .8, .7, 0x30d070, T.lamp, .9), g(.38, .8, .38, .62, .92, .62, 0x7af0a8, T.lamp, .9)], [[244, 1], [240, 1], [34, 1]], '초록 보석 불빛', { light: 9, snd: 'glass' });
gear(228, 'goldbed', '황금 침대', [b(0, 0, 0, 1, .3, 1, GOLDC), b(0, .3, 0, 1, .85, .06, GOLDC), b(.44, .85, 0, .56, .97, .06, 0xe8305a), b(.04, .3, .06, .96, .48, .96, 0xffffff, T.wool), b(.03, .3, .38, .97, .52, .97, 0x7a2fb0, T.wool), b(.03, .52, .38, .97, .54, .48, GOLDC), b(.12, .48, .1, .88, .6, .34, WHITE, T.wool)], [[241, 2], [37, 2]], '임금님 침대! 밤에 누르면 아침이 돼요', { bed: true });
gear(229, 'safe', '금고', [b(.06, 0, .06, .94, .94, .92, 0x6d7a86), b(.13, .08, .92, .87, .86, .95, 0x8a98a4), b(.4, .36, .95, .62, .58, .98, GOLDC), b(.48, .28, .97, .54, .66, .99, GOLDD), b(.32, .44, .97, .7, .5, .99, GOLDD), b(.76, .62, .95, .82, .76, .98, 0x333333), b(.76, .18, .95, .82, .32, .98, 0x333333)], [[240, 3], [241, 1]], '보물을 지켜요');
gear(230, 'trafficlight', '신호등', [b(.3, 0, .3, .7, .08, .7, CONC), b(.45, .08, .45, .55, .3, .55, 0x3a4248), b(.32, .3, .36, .68, 1, .64, 0x2e3438), g(.41, .8, .64, .59, .95, .68, 0xff3030), g(.41, .58, .64, .59, .73, .68, 0xffd020), g(.41, .36, .64, .59, .51, .68, 0x30e060), g(.41, .8, .32, .59, .95, .36, 0xff3030), g(.41, .58, .32, .59, .73, .36, 0xffd020), g(.41, .36, .32, .59, .51, .36, 0x30e060)],
  [[240, 1], [210, 1], [34, 1]], '빨간불 멈춰! 초록불 가요', { light: 7 });
gear(231, 'vending', '자판기', [b(.06, 0, .1, .94, 1, .88, 0xd8352a), g(.12, .4, .88, .68, .94, .9, 0xe8f8ff, T.smooth, .85), ...[0, 1, 2, 3].flatMap(i => [b(.15 + i * .13, .7, .9, .24 + i * .13, .88, .93, [0xfb8c00, 0x43a047, 0x2a7ad0, 0xf48fb1][i]), b(.15 + i * .13, .45, .9, .24 + i * .13, .63, .93, [0x8e44ad, 0xfdd835, 0xe53935, 0x4fc3f7][i])]), b(.74, .6, .88, .88, .85, .9, 0x333333), g(.77, .7, .9, .85, .78, .91, 0x40ff80), b(.15, .1, .88, .68, .28, .9, 0x222222)],
  [[240, 2], [211, 1]], '놓기 모드로 누르면 음료수! 하트가 차요', { use: 'soda' });
gear(232, 'arcade', '오락기', [b(.12, 0, .1, .88, 1, .55, 0x4a2fb0), b(.12, 0, .55, .88, .45, .85, 0x4a2fb0), b(.12, .45, .55, .88, .5, .92, 0x222222), g(.2, .54, .55, .8, .82, .57, 0x20344a, T.smooth, .7), g(.28, .6, .57, .36, .68, .58, 0xffe040), g(.46, .7, .57, .54, .78, .58, 0xff4a74), g(.62, .6, .57, .7, .68, .58, 0x40ff80), g(.16, .86, .55, .84, .97, .59, 0xffd040), b(.27, .5, .72, .31, .6, .76, 0xbbbbbb), b(.25, .58, .7, .33, .65, .78, 0xe53935), b(.5, .5, .72, .58, .53, .8, 0xfdd835), b(.64, .5, .72, .72, .53, .8, 0x43a047), b(.42, .15, .85, .58, .3, .87, 0x222222)],
  [[240, 1], [211, 1], [242, 1]], '놓기 모드로 누르면 삐용삐용!', { use: 'arcade' });
gear(233, 'citybench', '도시 벤치', [b(.06, 0, .2, .22, .38, .8, CONC), b(.78, 0, .2, .94, .38, .8, CONC), b(0, .38, .2, 1, .46, .36, 0x9a6a38, T.plank), b(0, .38, .42, 1, .46, .58, 0x9a6a38, T.plank), b(0, .38, .64, 1, .46, .8, 0x9a6a38, T.plank), b(.1, .46, .16, .16, .9, .22, STEEL), b(.84, .46, .16, .9, .9, .22, STEEL), b(0, .56, .22, 1, .68, .28, 0x9a6a38, T.plank), b(0, .74, .22, 1, .86, .28, 0x9a6a38, T.plank)],
  [[210, 1], [8, 1]], '공원에 놓아요', { snd: 'wood' });
gear(234, 'fountain', '분수대', [b(0, 0, 0, 1, .12, 1, CONC), b(0, .12, 0, 1, .4, .12, CONC), b(0, .12, .88, 1, .4, 1, CONC), b(0, .12, .12, .12, .4, .88, CONC), b(.88, .12, .12, 1, .4, .88, CONC), b(.12, .12, .12, .88, .32, .88, 0x5ab4f0), b(.42, .32, .42, .58, .62, .58, CONC), b(.28, .62, .28, .72, .7, .72, CONC), b(.32, .7, .32, .68, .73, .68, 0x5ab4f0), b(.46, .73, .46, .54, 1, .54, 0xbfe8ff), b(.3, .32, .3, .34, .7, .34, 0xbfe8ff), b(.66, .32, .66, .7, .7, .7, 0xbfe8ff), b(.66, .32, .3, .7, .7, .34, 0xbfe8ff), b(.3, .32, .66, .34, .7, .7, 0xbfe8ff)],
  [[210, 3], [5, 1]], '물이 퐁퐁 솟아요');
gear(235, 'hoop', '농구 골대', [b(.4, 0, .02, .6, .1, .3, 0x333333), b(.46, .1, .08, .54, .6, .16, STEEL), b(.08, .5, .16, .92, 1.1, .22, WHITE), b(.34, .62, .22, .66, .86, .23, 0xe53935), b(.38, .66, .23, .62, .82, .235, WHITE), b(.3, .6, .22, .7, .64, .28, 0xfb6a1a), b(.3, .6, .58, .7, .64, .64, 0xfb6a1a), b(.3, .6, .28, .36, .64, .58, 0xfb6a1a), b(.64, .6, .28, .7, .64, .58, 0xfb6a1a), ...[[.32, .26], [.65, .26], [.32, .58], [.65, .58], [.485, .59]].map(([x, z]) => b(x, .38, z, x + .03, .6, z + .03, 0xffffff))],
  [[240, 1], [210, 1], [14, 1]], '슛! 골인!');
gear(236, 'trampoline', '트램펄린', [b(.04, 0, .04, .14, .8, .14, STEEL), b(.86, 0, .04, .96, .8, .14, STEEL), b(.04, 0, .86, .14, .8, .96, STEEL), b(.86, 0, .86, .96, .8, .96, STEEL), b(0, .8, 0, 1, .92, 1, 0x2a7ad0), b(.1, .92, .1, .9, .96, .9, 0x222226, T.wool), b(.4, .96, .4, .6, .97, .6, 0xfdd835)],
  [[240, 1], [98, 2]], '올라가면 슝! 점프 버튼을 누르고 있으면 더 높이', { snd: 'soft', bounce: true });
gear(237, 'speaker', '신나는 스피커', [b(.1, 0, .15, .9, 1, .85, 0x26262c), b(.22, .08, .85, .78, .56, .87, 0x55555e), b(.36, .2, .87, .64, .44, .9, 0x8a8a94), b(.32, .64, .85, .68, .9, .87, 0x55555e), b(.42, .7, .87, .58, .84, .9, 0x8a8a94), g(.76, .9, .85, .84, .96, .87, 0x40ff80)], [[240, 1], [98, 1], [241, 1]], '놓기 모드로 누르면 노래가 나와요', { use: 'music' });
const fish = (x, y, z, c, side) => side ? [b(x, y, z, x + .02, y + .1, z + .2, c), b(x, y + .01, z + .2, x + .02, y + .13, z + .26, c), b(x, y + .06, z + .03, x + .025, y + .08, z + .05, 0x111111)] : [b(x, y, z, x + .2, y + .1, z + .02, c), b(x + .2, y + .01, z, x + .26, y + .13, z + .02, c), b(x + .03, y + .06, z, x + .05, y + .08, z + .025, 0x111111)];
gear(238, 'aquarium', '수족관', [b(0, 0, 0, 1, .12, 1, 0x3a3a44), b(0, .92, 0, 1, 1, 1, 0x3a3a44), g(.05, .12, .05, .95, .92, .95, 0x4aa8ea, T.smooth, .6), b(.04, .12, .04, .96, .2, .96, 0xead9a0), b(.15, .2, .1, .3, .5, .96, 0xe04050, T.coral), b(.1, .2, .6, .96, .42, .74, 0xf080c0, T.coral),
  ...fish(.45, .62, .95, 0xff8a20), ...fish(.6, .36, .95, 0xfdd835), ...fish(.95, .66, .3, 0x2a4fd0, 1), ...fish(.95, .5, .1, 0xff8a20, 1), ...fish(.2, .6, .03, 0xfdd835), ...fish(.03, .55, .4, 0xff8a20, 1)],
  [[12, 2], [5, 1], [78, 1]], '집 안의 작은 바다', { light: 6, snd: 'glass' });
gear(239, 'icethrone', '얼음 왕좌', [...throne(0x7ab4f0, 0xa8d8ff, 0xeaf6ff, T.ice), b(.1, 1, .07, .2, 1.24, .17, 0xa8d8ff, T.ice), b(.44, 1, .07, .56, 1.36, .17, 0xa8d8ff, T.ice), b(.8, 1, .07, .9, 1.24, .17, 0xa8d8ff, T.ice)], [[56, 3]], '눈 나라 임금님 자리', { snd: 'glass' });

// ---------------------------------------------------------------- weapons from new materials
// wands: shot = the heart they send (SHOTS in game.js). hammer: dmg = hearts per hit, slam = also hits everyone around
const weapon = (id, key, name, tool, boxes, o) => def(id, key, name, Object.assign({ shape: 'item', tool, solid: false, boxes }, o));
weapon(330, 'ironwand', '철 하트봉', 'wand', wandBoxes(0x7a828a, T.smooth, 0xe6eaee, T.smooth, 0xff5a94, 0xffffff), { shot: 'ironheart' });
weapon(331, 'goldwand', '황금 하트봉', 'wand', wandBoxes(GOLDD, T.smooth, GOLDC, T.smooth, 0xe8305a, 0xfff6c0, [b(.45, .66, .43, .55, .76, .57, 0xe8305a)]), { shot: 'goldheart' });
weapon(332, 'gemwand', '보석 하트봉', 'wand', wandBoxes(GOLDC, T.smooth, 0x5af0f0, T.lamp, 0xb050e0, 0xffffff, [b(.02, .66, .47, .17, .76, .53, 0xffffff), b(.05, .76, .47, .14, .86, .53, 0xffffff), b(.83, .66, .47, .98, .76, .53, 0xffffff), b(.86, .76, .47, .95, .86, .53, 0xffffff)]), { shot: 'gemheart' });
weapon(333, 'firewand', '불 하트봉', 'wand', wandBoxes(OBS, T.smooth, 0xffffff, T.lava, 0xff7a1e, 0xffe040, [b(.46, .9, .46, .54, 1.1, .54, 0xff7a1e), b(.24, 1, .46, .34, 1.1, .54, 0xffc030), b(.66, 1, .46, .76, 1.1, .54, 0xffc030)]), { shot: 'fireheart', light: 5 });
weapon(334, 'icewand', '얼음 하트봉', 'wand', wandBoxes(0x7ab4f0, T.ice, 0xa8d8ff, T.ice, 0xffffff, 0xffffff, [b(.06, .7, .46, .17, .78, .54, 0xeaf6ff), b(.83, .7, .46, .94, .78, .54, 0xeaf6ff), b(.46, .9, .46, .54, 1.08, .54, 0xeaf6ff)]), { shot: 'iceheart' });
weapon(335, 'hammer', '현무암 망치', 'hammer', [b(.46, 0, .46, .54, .66, .54, 0x8a5a2b, T.plank), b(.2, .62, .34, .8, .96, .66, ROCK, T.basalt), b(.16, .66, .38, .2, .92, .62, DARK), b(.8, .66, .38, .84, .92, .62, DARK)], { dmg: 2, slam: 4 });
const bowBoxes = (c, tile, tip) => [b(.45, 0, .45, .55, .15, .55, tip), b(.38, .12, .45, .5, .3, .55, c, tile), b(.33, .28, .45, .43, .72, .55, c, tile), b(.38, .7, .45, .5, .88, .55, c, tile), b(.45, .85, .45, .55, 1, .55, tip), b(.6, .05, .49, .63, .95, .51, 0xeeeeee)];
weapon(336, 'firebow', '불꽃 활', 'bow', bowBoxes(0xffffff, T.magma, 0xff8a20), { shot: 'fire' });
weapon(337, 'icebow', '얼음 활', 'bow', bowBoxes(0xa8d8ff, T.ice, 0xffffff), { shot: 'ice' });
weapon(338, 'gembow', '보석 활', 'bow', bowBoxes(0x5af0f0, T.lamp, GOLDC), { shot: 'gem', multi: 3 });
weapon(339, 'snowball', '눈덩이', 'throw', [b(.28, .2, .28, .72, .64, .72, 0xf6faff, T.snow), b(.22, .28, .32, .78, .56, .68, 0xf6faff, T.snow), b(.32, .28, .22, .68, .56, .78, 0xf6faff, T.snow)], { shot: 'snow' });
weapon(340, 'lavabomb', '용암 폭탄', 'throw', [b(.24, .14, .24, .76, .66, .76, 0xffffff, T.magma), b(.42, .66, .42, .58, .74, .58, 0x444444), b(.47, .74, .47, .53, .88, .53, 0xffd040)], { shot: 'bomb' });
weapon(341, 'horn', '왕확성기', 'horn', [b(.42, .1, .3, .58, .4, .42, 0x333333), b(.38, .38, .12, .62, .62, .4, 0xf4f4f0), b(.32, .32, .4, .68, .68, .58, 0xe53935), b(.24, .24, .58, .76, .76, .74, 0xf4f4f0), b(.16, .16, .74, .84, .84, .86, 0xe53935), b(.24, .24, .86, .76, .76, .87, 0x333333)], {});
const turretBoxes = (base, ring) => [b(.12, 0, .12, .88, .45, .88, base, T.noise), b(.2, .45, .2, .8, .55, .8, ring), b(.3, .55, .3, .7, .6, .7, 0x333333)];
const turretIcon = (head, eye) => [b(.25, .6, .25, .75, .95, .75, head), b(.44, .7, .75, .56, .82, 1, 0x222222), b(.4, .82, .74, .6, .88, .76, eye)];
Object.assign(BL[93], { turret: { shot: 'bolt', cd: .7, range: 16, head: 0x6a7a80, ring: 0xffc020, eye: 0xff3030 } });
def(248, 'fireturret', '불꽃 터렛', { shape: 'deco', snd: 'stone', boxes: turretBoxes(ROCK, 0xff7a1e), iconBoxes: turretIcon(0xb8401e, 0xffd040), turret: { shot: 'firebolt', cd: .9, range: 16, head: 0xb8401e, ring: 0xff7a1e, eye: 0xffd040 } });
def(249, 'iceturret', '얼음 터렛', { shape: 'deco', snd: 'glass', boxes: turretBoxes(0x7ab4f0, 0xffffff), iconBoxes: turretIcon(0xa8d8ff, 0x2a4fd0), turret: { shot: 'icebolt', cd: 1, range: 16, head: 0xa8d8ff, ring: 0xffffff, eye: 0x2a4fd0 } });
def(250, 'laserturret', '레이저 터렛', { shape: 'deco', snd: 'stone', boxes: turretBoxes(0x3a3a48, 0x6af0f0), iconBoxes: turretIcon(0x26262c, 0x6af0f0), turret: { shot: 'laser', cd: .8, range: 26, head: 0x26262c, ring: 0x6af0f0, eye: 0x6af0f0 } });

// ---------------------------------------------------------------- animals you can catch (ids 300+, bag only)
const ANIMALS = [
  ['clownfish', '흰동가리'], ['bluetang', '블루탱'], ['butterflyfish', '나비고기'], ['anchovy', '멸치'], ['cutlassfish', '갈치'],
  ['marlin', '청새치'], ['greatwhite', '백상아리'], ['hammerhead', '귀상어'], ['whaleshark', '고래상어'], ['dolphin', '돌고래'],
  ['turtle', '거북이'], ['octopus', '문어'], ['squid', '오징어'], ['jellyfish', '해파리'], ['puffer', '복어'],
  ['manta', '쥐가오리'], ['seahorse', '해마'], ['crab', '꽃게'], ['bloop', '엘그랜'], ['toothshark', '블룹']];
const ANIMAL_ID = {};
ANIMALS.forEach(([k, n], i) => { const id = 300 + i; def(id, 'a_' + k, n, { shape: 'item', solid: false, animal: k, boxes: [] }); ANIMAL_ID[k] = id; });

const isSolid = (id) => id > 0 && BL[id] && BL[id].solid;
const opaque = (id) => id > 0 && BL[id].shape === 'cube' && !BL[id].transp;
const ITEMS = []; BL.forEach((o, i) => { if (o && !o.noItem) ITEMS.push(i); });

// ---------------------------------------------------------------- categories + recipes
const WEAPONS = new Set([B.bow, B.wand, B.tnt, B.turret, B.fireturret, B.iceturret, B.laserturret, B.ironwand, B.goldwand, B.gemwand, B.firewand, B.icewand, B.hammer, B.firebow, B.icebow, B.gembow, B.snowball, B.lavabomb, B.horn]);
const CATS = ['블록', '무기', '가구·소품', '동물'];
function catOf(id) {
  const o = BL[id];
  if (o.animal) return '동물';
  if (WEAPONS.has(id)) return '무기';
  if (o.light || o.furn) return '가구·소품';
  return '블록';
}
const R = (out, n, inp, desc) => ({ out, n, in: inp, desc });
const RECIPES = [
  R(B.planks, 4, [[B.log, 1]], '집 짓기에 좋아요'), R(B.spruceplanks, 4, [[B.sprucelog, 1]], '진한 나무색'),
  R(B.birchplanks, 4, [[B.birchlog, 1]], '밝은 나무색'), R(B.cherryplanks, 4, [[B.cherrylog, 1]], '분홍 나무색'),
  R(B.glass, 2, [[B.sand, 2]], '반짝반짝 창문'), R(B.brick, 4, [[B.clay, 2]], '튼튼한 벽돌 집'),
  R(B.stonebrick, 4, [[B.stone, 2]], '성처럼 멋진 벽'), R(B.cobble, 2, [[B.stone, 1]], '울퉁불퉁 돌'),
  R(B.quartz, 2, [[B.white, 1], [B.stone, 1]], '하얀 궁전'), R(B.sandstone, 2, [[B.sand, 2]], '사막 집 재료'),
  R(B.hay, 1, [[B.tallgrass, 3]], '동물 친구 집'), R(B.glowblock, 2, [[B.gold, 1], [B.torch, 1]], '밤에도 환해요'),
  R(B.ironblock, 1, [[B.iron, 2]], '반짝이는 철'), R(B.goldblock, 1, [[B.gold, 2]], '번쩍번쩍 금'),
  R(B.gemblock, 1, [[B.gem, 2]], '보석으로 꾸며요'), R(B.rubyblock, 1, [[B.ruby, 2]], '빨간 보석 벽'),
  R(B.emeraldblock, 1, [[B.emerald, 2]], '초록 보석 벽'),
  R(B.red, 2, [[B.wool, 1], [B.flower_r, 1]], '빨간 꽃으로 물들여요'), R(B.yellow, 2, [[B.wool, 1], [B.flower_y, 1]], '노란 꽃으로 물들여요'),
  R(B.blue, 2, [[B.wool, 1], [B.flower_b, 1]], '파란 꽃으로 물들여요'), R(B.pink, 2, [[B.wool, 1], [B.flower_p, 1]], '분홍 꽃으로 물들여요'),
  R(B.purple, 2, [[B.wool, 1], [B.flower_v, 1]], '보라 꽃으로 물들여요'), R(B.orange, 2, [[B.wool, 1], [B.flower_o, 1]], '주황 꽃으로 물들여요'),
  R(B.white, 2, [[B.wool, 1], [B.flower_w, 1]], '하얀 꽃으로 물들여요'), R(B.green, 2, [[B.wool, 1], [B.cactus, 1]], '선인장으로 물들여요'),
  R(B.black, 2, [[B.wool, 1], [B.coal, 1]], '석탄으로 물들여요'), R(B.sky, 2, [[B.blue, 1], [B.white, 1]], '파랑 + 하양'),
  R(B.torch, 4, [[B.planks, 1], [B.coal, 1]], '근처가 환해지고 좀비가 안 나와요'),
  R(B.bed, 1, [[B.planks, 2], [B.wool, 2]], '밤에 누르면 아침이 돼요'),
  R(B.door, 1, [[B.planks, 3]], '놓기 모드에서 누르면 열려요'), R(B.whitedoor, 1, [[B.birchplanks, 2], [B.white, 1]], '놓기 모드에서 누르면 열려요'),
  R(B.pinkdoor, 1, [[B.cherryplanks, 3]], '놓기 모드에서 누르면 열려요'),
  R(B.boat, 1, [[B.planks, 20]], '바다를 톡! 누르면 타고, 점프로 내려요'),
  R(B.concrete, 4, [[B.stone, 2], [B.gravel, 1]], '빌딩 벽 재료'), R(B.window, 2, [[B.glass, 1], [B.iron, 1]], '빌딩 창문'),
  R(B.streetlamp, 1, [[B.iron, 1], [B.torch, 1]], '길을 환하게 밝혀요'),
  R(B.wand, 1, [[B.planks, 2]], '화면을 누르면 하트가 뿅! 4번 맞히면 끝'), R(B.bow, 1, [[B.planks, 2], [B.wool, 1]], '들고 누르면 화살을 쏴요'),
  R(B.tnt, 1, [[B.sand, 2], [B.coal, 1]], '놓으면 2초 뒤 펑!'), R(B.turret, 1, [[B.iron, 2], [B.stone, 2]], '좀비가 오면 하트를 자동으로 쏴요'),
  R(B.ironwand, 1, [[B.iron, 2], [B.planks, 1]], '튼튼한 하트! 2번 맞히면 끝'), R(B.goldwand, 1, [[B.gold, 2], [B.planks, 1]], '황금 하트 2번이면 끝! 이기면 금 1개'),
  R(B.icewand, 1, [[B.packedice, 2], [B.iron, 1]], '얼음 하트! 4초 동안 꽁꽁'), R(B.firewand, 1, [[B.magma, 2], [B.obsidian, 1]], '불 하트! 맞으면 활활. 밤에도 빛나요'),
  R(B.hammer, 1, [[B.basalt, 3], [B.planks, 1]], '쾅! 옆에 있는 괴물까지 날려요'), R(B.gemwand, 1, [[B.gem, 2], [B.iron, 1]], '제일 센 하트! 한 방에 끝'),
  R(B.firebow, 1, [[B.bow, 1], [B.magma, 1]], '불화살! 맞으면 활활 타요'), R(B.icebow, 1, [[B.bow, 1], [B.packedice, 2]], '얼음 화살! 맞으면 꽁꽁'),
  R(B.gembow, 1, [[B.bow, 1], [B.gem, 2]], '화살 3개가 한꺼번에 슝!'), R(B.snowball, 4, [[B.snow, 1]], '화면을 누르면 던져요. 잠깐 얼어요'),
  R(B.lavabomb, 2, [[B.magma, 1], [B.coal, 1]], '던지면 펑! 블록은 안 부서져요'), R(B.horn, 1, [[B.streetlamp, 1], [B.iron, 1]], '와아! 괴물이 뒤로 날아가요'),
  R(B.fireturret, 1, [[B.turret, 1], [B.magma, 2]], '불 하트를 자동으로 쏴요'), R(B.iceturret, 1, [[B.turret, 1], [B.packedice, 2]], '얼음 하트로 자동으로 얼려요'),
  R(B.laserturret, 1, [[B.turret, 1], [B.gem, 1]], '아주 멀리까지 반짝 하트 발사!'),
];
NEWF.forEach(id => { const o = BL[id]; RECIPES.push(R(id, o.n || 1, o.rec, o.desc)); });
FURN.forEach(id => { const o = BL[id]; RECIPES.push(R(id, o.n || 1, o.rec, o.bed ? '밤에 누르면 아침이 돼요' : o.light ? '주변이 환해져요' : '집을 꾸며요')); });
RECIPES.forEach(r => { r.cat = catOf(r.out); });

return { T, NT, makeAtlas, BL, B, CL, COLORS, ITEMS, FURN, RECIPES, CATS, ANIMAL_ID, catOf, isSolid, opaque, b, heartBoxes, mulberry32 };
})();
