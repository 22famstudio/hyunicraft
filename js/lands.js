/* HyuniCraft southern lands: the volcano island, the small city and the roads and bridges that lead there.
 * Old map: z 0..255. New lands: z 256..447, so every block of an older save keeps its place. */
window.HCLands = function (g) {
'use strict';
const { world, I, W, D, H, SEA, get, B, BL, hash2, hash3, vnoise, clamp, oreAt, tree } = g;
const OD = 256; // depth of the old map

const VOL = { x: 62, z: 354, r: 68, zone: 5 };
const CITY = { x0: 138, x1: 230, z0: 340, z1: 430, y: 16, zone: 6 }; // y = top ground block
const RX = [148, 172, 196, 220], RZ = [350, 374, 398, 422];           // road centre lines
const inCity = (x, z, m = 0) => x >= CITY.x0 - m && x <= CITY.x1 + m && z >= CITY.z0 - m && z <= CITY.z1 + m;
const VENTS = [[62, 57, 354, 3], [97, 20, 372, 1], [38, 22, 318, 1], [30, 21, 380, 1]]; // smoke: x, y, z, size
const LAVA_Y = 54;

const put = (x, y, z, id) => { if (x >= 0 && z >= 0 && y >= 0 && x < W && z < D && y < H) world[I(x, y, z)] = id; };
const box = (x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id); };
const byName = (n) => BL.findIndex(o => o && o.name === n);

// ---------------------------------------------------------------- land shape, one column at a time
const cone = (r) => r >= 58 ? 14 - (r - 58) * 1.1 : r >= 42 ? 14 + (58 - r) * .375 : r >= 10 ? 20 + 37 * Math.pow((42 - r) / 32, 1.25) : 57;
const FLOWS = [1.1, 2.3, 3.5, 5.78]; // directions of the lava rivers
const PATH = { turns: 1.4, r0: 46, r1: 10.5 };
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const causewayX = (z, s) => 60 + (vnoise(z / 18, 3.3, s + 210) - .5) * 12;

function volcano(x, z, s) {
  const dx = x - VOL.x, dz = z - VOL.z, r0 = Math.hypot(dx, dz);
  if (r0 > VOL.r + 3) return null;
  const a = Math.atan2(dz, dx);
  // the walking path winds up to the crater, from the north side where the land bridge arrives
  const th = (a + Math.PI / 2 + Math.PI * 4) % (Math.PI * 2);
  for (let n = 0; n < 2; n++) {
    const t = (th + Math.PI * 2 * n) / (Math.PI * 2 * PATH.turns); if (t > 1) break;
    const rs = PATH.r0 + (PATH.r1 - PATH.r0) * t;
    if (Math.abs(r0 - rs) < 1.7) return { h: Math.round(cone(rs)), k: 'path' };
  }
  if (r0 < 8.5) return { h: LAVA_Y, k: 'lava' };
  for (let i = 0; i < FLOWS.length; i++) {
    const px = VOL.x + Math.cos(FLOWS[i]) * 50, pz = VOL.z + Math.sin(FLOWS[i]) * 50, pd = Math.hypot(x - px, z - pz);
    if (pd < 6.5) return { h: 15, k: 'lava' };                       // pool at the foot
    const da = Math.abs(angDiff(a, FLOWS[i] + Math.sin(r0 / 6 + i * 2) * .1)) * r0;
    if (r0 < 48 && da < 2 + r0 * .045) return { h: Math.min(LAVA_Y, Math.round(cone(r0)) - 1), k: 'lava' };
    if (pd < 8) return { h: 17, k: 'obsidian' };
  }
  const r = r0 + (vnoise(x / 11, z / 11, s + 301) - .5) * Math.min(6, r0 * .15);
  let h = cone(r);
  if (r0 > 9 && r0 < 42) h += (vnoise(x / 3.2, z / 3.2, s + 302) - .5) * 3.5;
  if (r0 < 15) h += vnoise(x / 4, z / 4, s + 303) * 4 - 1;
  return { h: Math.round(h), k: 'rock', r: r0 };
}
function cityShape(x, z, s) {
  const dx = Math.max(CITY.x0 - x, x - CITY.x1, 0), dz = Math.max(CITY.z0 - z, z - CITY.z1, 0);
  if (dx > 22 || dz > 22) return null;
  let d = Math.hypot(dx, dz); if (d > 0) d += (vnoise(x / 12, z / 12, s + 310) - .5) * 5;
  return { h: d <= 2 ? CITY.y : Math.round(CITY.y - (d - 2) * .85), k: 'city' };
}
// what the new lands want at (x, z). oldH is the height of the original map there.
function column(x, z, s, oldH) {
  if (z < 226) return null;
  let best = null;
  if (z >= 256) { best = x < 126 ? volcano(x, z, s) : cityShape(x, z, s); if (best && best.h <= oldH) best = null; }
  if (z <= 312 && Math.abs(x - 60) < 24) { // land bridge from the forest to the volcano
    const d = Math.abs(x - causewayX(z, s)), h = Math.round(16 - Math.max(0, d - 6 - vnoise(x / 7, z / 7, s + 211) * 3) * 1.3);
    if (h > oldH && (!best || h > best.h)) best = { h, k: 'bridge' };
  }
  return best;
}
const zoneAt = (x, z) => (x < 126 ? VOL.zone : CITY.zone);

// fill one column of the new lands (called instead of the old filler)
function fill(x, z, s, c) {
  const h = c.h, k = c.k;
  let top;
  if (k === 'lava') top = B.lava;
  else if (k === 'path') top = hash2(x, z, s + 320) < .3 ? B.gravel : B.cobble;
  else if (k === 'obsidian') top = B.obsidian;
  else if (k === 'city' || k === 'bridge') top = h <= SEA + 1 ? B.sand : B.grass;
  else {
    const v = vnoise(x / 5, z / 5, s + 321), q = hash2(x, z, s + 322);
    if (c.r > 45 && h > SEA + 1 && vnoise(x / 9, z / 9, s + 323) > .42) top = B.grass;
    else if (q < .004) top = B.rubyore; else if (q < .007) top = B.goldore; else if (q < .011) top = B.coalore;
    else top = v < .14 ? B.magma : v < .24 ? B.gravel : v > .88 ? B.obsidian : B.basalt;
  }
  const rocky = k !== 'city' && k !== 'bridge';
  for (let y = 0; y <= h; y++) {
    let id;
    if (y === 0) id = B.bedrock;
    else if (y === h) id = top;
    else if (k === 'lava' && y >= h - 4) id = B.lava;                 // lava falls stay lava on steep slopes
    else if (y < h - 5) id = oreAt(x, y, z, 0, s);
    else id = rocky ? B.basalt : y < h - 3 ? B.stone : B.dirt;
    world[I(x, y, z)] = id;
  }
  if (k === 'lava' && hash2(x, z, s + 324) < .06) world[I(x, h, z)] = B.lavahot; // a few of them light up the rocks around
}

// ---------------------------------------------------------------- buildings
const G = CITY.y;
// Office tower with a stair around a solid core, so you can walk up to the roof. w is odd.
function tower(x0, z0, w, h, o) {
  const at = (u, y, v, id) => put(x0 + u, y, z0 + (o.flip ? w - 1 - v : v), id), e = w - 1, c = e / 2;
  const L = 4 * (w - 3), ring = (k) => { k = ((k % L) + L) % L; const n = w - 3; return k < n ? [1 + k, 1] : k < 2 * n ? [w - 2, 1 + k - n] : k < 3 * n ? [w - 2 - (k - 2 * n), w - 2] : [1, w - 2 - (k - 3 * n)]; };
  for (let u = 0; u < w; u++) for (let v = 0; v < w; v++) {
    const wall = u === 0 || v === 0 || u === e || v === e, core = u > 1 && v > 1 && u < e - 1 && v < e - 1;
    at(u, G, v, B.concrete);
    for (let y = 1; y <= h; y++) {
      let id = 0;
      if (wall) {
        const p = (u === 0 || u === e) ? v : u, corner = p === 0 || p === e;
        const glass = !corner && y < h && y > 0 && (o.style === 0 ? p % 2 === 1 && y % 6 !== 0 : o.style === 1 ? y % 3 !== 0 : p % 2 === 1 && y % 3 !== 0);
        id = glass ? (hash3(x0 + u, y, z0 + v, 77) < .2 ? B.winlit : B.window) : o.frame;
      } else if (y === h) id = B.concrete;
      else if (core) id = B.quartz;
      at(u, G + y, v, id);
    }
    if (wall) at(u, G + h + 1, v, o.frame);
  }
  for (let u = c - 1; u <= c + 1; u++) for (let y = 1; y <= 3; y++) at(u, G + y, 0, 0); // entrance
  for (let i = 0; i < h; i++) { // stair: one step up per block, out through the roof
    const [u, v] = ring(c + 1 + i);
    at(u, G + 1 + i, v, i === h - 1 ? B.concrete : o.frame);
    if (i >= h - 4 && i < h - 1) at(u, G + h, v, 0);
  }
}
function landmark(x0, z0) { // the tallest tower: a wide base you can climb, then slimmer steps and a mast
  tower(x0, z0, 11, 26, { frame: B.quartz, style: 0 });
  const y = G + 26;
  const tier = (i, y0, y1) => { for (let yy = y0; yy <= y1; yy++) for (let u = i; u <= 10 - i; u++) for (let v = i; v <= 10 - i; v++) {
    const wall = u === i || v === i || u === 10 - i || v === 10 - i, p = (u === i || u === 10 - i) ? v : u, corner = (u === i || u === 10 - i) && (v === i || v === 10 - i);
    if (wall) put(x0 + u, yy, z0 + v, !corner && p % 2 === 0 && yy < y1 ? (hash3(x0 + u, yy, z0 + v, 78) < .25 ? B.winlit : B.window) : B.quartz);
    else if (yy === y1) put(x0 + u, yy, z0 + v, B.quartz);
  } };
  tier(3, y + 1, y + 11); tier(4, y + 12, y + 15);
  for (let i = 16; i <= 18; i++) put(x0 + 5, y + i, z0 + 5, B.ironblock);
  put(x0 + 5, y + 19, z0 + 5, B.red);
}
function house(x0, z0, wall, roof, south) { // 7 x 7 with a pointed roof, bed, table and lamp inside
  const f = (u, y, v, id) => put(x0 + u, G + y, z0 + (south ? 6 - v : v), id);
  for (let u = 0; u < 7; u++) for (let v = 0; v < 7; v++) {
    const edge = u === 0 || v === 0 || u === 6 || v === 6;
    f(u, 0, v, edge ? B.cobble : B.planks);
    for (let y = 1; y <= 4; y++) f(u, y, v, edge ? ((u === 0 || u === 6) && (v === 0 || v === 6) ? B.log : wall) : 0);
  }
  for (const u of [1, 5]) f(u, 2, 0, B.glass);
  for (const v of [2, 4]) { f(0, 2, v, B.glass); f(6, 2, v, B.glass); }
  f(3, 2, 6, B.glass);
  f(3, 1, 0, B.door); f(3, 2, 0, B.door + 1);
  for (let i = 0; i <= 4; i++) for (let u = -1; u < 8; u++) { f(u, 4 + i, -1 + i, roof); f(u, 4 + i, 7 - i, roof); }
  for (let i = 1; i <= 3; i++) for (const u of [0, 6]) for (let v = i; v <= 6 - i; v++) f(u, 4 + i, v, wall);
  f(1, 1, 5, B.bed); f(5, 1, 5, byName('참나무 책장')); f(5, 1, 4, byName('참나무 탁자')); f(5, 1, 3, byName('참나무 의자')); f(1, 1, 1, byName('랜턴'));
}
function lamp(x, y, z) { put(x, y, z, B.lamppost); put(x, y + 1, z, B.lamppost); put(x, y + 2, z, B.lamppost); put(x, y + 3, z, B.streetlamp); }

function buildCity(s) {
  // clean, flat ground
  for (let z = CITY.z0; z <= CITY.z1; z++) for (let x = CITY.x0; x <= CITY.x1; x++) for (let y = G + 1; y < H; y++) world[I(x, y, z)] = 0;
  // roads: 5 wide with a yellow line, a pavement on both sides
  const near = (v, list) => Math.min(...list.map(r => Math.abs(v - r)));
  for (let z = CITY.z0; z <= CITY.z1; z++) for (let x = CITY.x0; x <= CITY.x1; x++) {
    const a = near(x, RX), b = near(z, RZ), onX = b <= 2 && x >= RX[0] - 10 && x <= RX[3] + 3, onZ = a <= 2 && z >= RZ[0] - 10 && z <= RZ[3] + 3;
    if (onX && onZ) put(x, G, z, B.asphalt);
    else if (onZ) put(x, G, z, b === 3 || b === 4 ? B.crosswalk : a === 0 ? B.linez : B.asphalt);
    else if (onX) put(x, G, z, a === 3 || a === 4 ? B.crossx : b === 0 ? B.linex : B.asphalt);
    else if ((a === 3 && z <= RZ[3] + 3) || (b === 3 && x <= RX[3] + 3)) put(x, G, z, B.concrete);
  }
  const C = (i, j) => [RX[i] + 4, RZ[j] + 4]; // corner of a 17 x 17 city block
  const green = (i, j, id) => { const [x, z] = C(i, j); box(x, G, z, x + 16, G, z + 16, id); };
  const four = (i, j, list) => { const [x, z] = C(i, j); green(i, j, B.concrete); list.forEach(([h, frame, style], k) => tower(x + 1 + (k % 2) * 8, z + 1 + (k >> 1) * 8, 7, h, { frame: B[frame], style, flip: k > 1 })); };
  four(0, 0, [[24, 'quartz', 0], [32, 'black', 0], [20, 'sandstone', 2], [27, 'concrete', 1]]);
  green(1, 0, B.concrete); { const [x, z] = C(1, 0); landmark(x + 3, z + 3); for (const [a, b] of [[1, 1], [15, 1], [1, 15], [15, 15]]) { put(x + a, G, z + b, B.grass); tree(x + a, G + 1, z + b, s, B.log, B.leaves, 3); } }
  four(0, 1, [[22, 'brick', 2], [26, 'concrete', 0], [30, 'quartz', 1], [18, 'terra_y', 2]]);
  four(1, 1, [[34, 'concrete', 0], [21, 'granite', 2], [17, 'brick', 2], [28, 'black', 1]]);
  // houses with gardens
  const homes = [['brick', 'planks'], ['birchplanks', 'spruceplanks'], ['terra_w', 'brick'], ['quartz', 'cherryplanks']];
  [[2, 1], [0, 2], [2, 2]].forEach(([i, j], n) => {
    const [x, z] = C(i, j);
    homes.forEach((_, k) => { const [w, r] = homes[(k + n) % 4]; house(x + 1 + (k % 2) * 8, z + 1 + (k >> 1) * 8, B[w], B[r], k > 1); });
    for (let q = 0; q < 17; q++) { put(x + q, G, z + 8, B.cobble); if (q % 3 === 1) { const f = [B.flower_r, B.flower_y, B.flower_p, B.flower_b][(q + n) % 4]; put(x, G + 1, z + q, f); put(x + 16, G + 1, z + q, f); } }
  });
  // running track and playground
  { const [x, z] = C(2, 0);
    for (let u = 0; u < 17; u++) for (let v = 0; v < 11; v++) { const e = Math.hypot((u - 8) / 8.4, (v - 5) / 5.4); if (e < 1 && e > .66) put(x + u, G, z + v, B.terra_o); }
    box(x + 1, G, z + 12, x + 15, G, z + 16, B.sand);
    for (let i = 0; i < 4; i++) { put(x + 2 + i, G + 1 + i, z + 14, B.yellow); if (i) for (let y = 1; y < 1 + i; y++) put(x + 2 + i, G + y, z + 14, B.red); } // steps
    for (let i = 0; i < 4; i++) { put(x + 6 + i, G + 4 - i, z + 14, B.sky); for (let y = 1; y < 4 - i; y++) put(x + 6 + i, G + y, z + 14, B.blue); }       // slide
    box(x + 12, G + 1, z + 12, x + 12, G + 3, z + 12, B.green); box(x + 12, G + 1, z + 16, x + 12, G + 3, z + 16, B.green); box(x + 12, G + 4, z + 12, x + 12, G + 4, z + 16, B.orange); }
  // park with a fountain
  { const [x, z] = C(1, 2);
    for (let q = 0; q < 17; q++) { put(x + q, G, z + 8, B.cobble); put(x + 8, G, z + q, B.cobble); }
    for (let u = 5; u <= 11; u++) for (let v = 5; v <= 11; v++) { const r = Math.max(Math.abs(u - 8), Math.abs(v - 8)); put(x + u, G, z + v, r === 3 ? B.cobble : B.quartz); if (r === 2) put(x + u, G + 1, z + v, B.quartz); else if (r < 2) put(x + u, G + 1, z + v, B.water); }
    box(x + 8, G + 1, z + 8, x + 8, G + 3, z + 8, B.quartz); put(x + 8, G + 4, z + 8, B.sealantern);
    for (const [a, b] of [[3, 3], [13, 3], [3, 13], [13, 13]]) (a + b === 16 ? g.cherryTree(x + a, G + 1, z + b, s) : tree(x + a, G + 1, z + b, s, B.log, B.leaves, 4));
    for (const [a, b] of [[6, 2], [10, 2], [6, 14], [10, 14]]) put(x + a, G + 1, z + b, byName('참나무 벤치'));
    for (let q = 0; q < 26; q++) { const a = (hash2(q, 1, s + 330) * 17) | 0, b = (hash2(q, 2, s + 330) * 17) | 0; if (get(x + a, G, z + b) === B.grass && !get(x + a, G + 1, z + b)) put(x + a, G + 1, z + b, [B.flower_r, B.flower_y, B.flower_v, B.tallgrass][q % 4]); } }
  // street lamps on the corners
  for (const x of RX) for (const z of RZ) lamp(x + 3, G + 1, z + 3);
  // trees along the edges
  for (let q = 0; q < 40; q++) { const x = CITY.x0 + 2 + ((hash2(q, 5, s + 331) * 88) | 0), z = CITY.z0 + ((hash2(q, 6, s + 331) * 88) | 0); if ((x < RX[0] - 5 || x > RX[3] + 5 || z > RZ[3] + 5) && get(x, G, z) === B.grass && !get(x, G + 1, z)) tree(x, G + 1, z, s, B.log, B.leaves, 4); }
  // pier on the east shore
  box(224, 16, 397, 247, 16, 399, B.planks);
  for (let x = 224; x <= 247; x++) for (let z = 397; z <= 399; z++) for (let y = 17; y <= 20; y++) put(x, y, z, 0);
  for (let x = 232; x <= 247; x += 5) for (const z of [397, 399]) for (let y = 15; y > 0 && !BL[get(x, y, z) || B.water].solid; y--) put(x, y, z, B.log);
  lamp(247, 17, 397);
}

// ---------------------------------------------------------------- bridges and roads
const solidTop = (x, z) => { for (let y = H - 1; y > 0; y--) { const id = get(x, y, z); if (id === B.water) return -1; if (id && BL[id].solid && !g.isTreeish(id)) return y; } return -1; };
function pier(x, z, y) { for (; y > 0; y--) { const id = get(x, y, z); if (id && id !== B.water && BL[id].solid && !g.isTreeish(id)) break; put(x, y, z, B.stonebrick); } }
// join a bridge end to the ground around it: steps going down over a dip, or cut through a bank
function ramp(x, z, dx, dz, y0) {
  const h0 = solidTop(x + dx, z + dz), up = h0 > y0 ? 1 : -1;
  for (let q = 1; q < 24; q++) {
    const y = y0 + up * q, cx = x + dx * q, cz = z + dz * q, h = solidTop(cx, cz);
    if (up > 0 ? h <= y : h >= y) break;
    for (let d = -2; d <= 2; d++) {
      const X = cx + (dz ? d : 0), Z = cz + (dx ? d : 0);
      put(X, y, Z, B.asphalt); for (let k = 1; k <= 7; k++) put(X, y + k, Z, 0);
      pier(X, Z, y - 1);
    }
  }
}
function skyBridge(s) { // desert to city, along the first avenue
  const x = RX[0], zEnd = CITY.z0;
  let z0 = 250; while (z0 > 200 && solidTop(x, z0) < SEA + 2) z0--;
  z0 -= 2; const y0 = clamp(solidTop(x, z0), SEA + 2, 22), top = 22;
  const yAt = (z) => Math.min(top, y0 + Math.max(0, Math.floor((z - z0) / 2)), G + Math.max(0, Math.floor((zEnd - z) / 2)));
  const t1 = z0 + 26, t2 = zEnd - 22, mid = (t1 + t2) / 2, half = (t2 - t1) / 2;
  for (let z = z0; z < zEnd; z++) {
    const y = yAt(z);
    for (let d = -3; d <= 3; d++) {
      put(x + d, y, z, Math.abs(d) === 3 ? B.concrete : d === 0 ? B.linez : B.asphalt); if (Math.abs(d) < 3) put(x + d, y - 1, z, B.concrete);
      for (let q = 1; q <= 6; q++) put(x + d, y + q, z, 0);
      if (Math.abs(d) === 3 && z > z0 + 3) { put(x + d, y + 1, z, B.glass); put(x + d, y + 2, z, B.glass); }
      if (z < z0 + 8 || z > zEnd - 12) for (let q = y - 1; q > y - 5; q--) if (!get(x + d, q, z)) put(x + d, q, z, B.stonebrick);
    }
    // main cables hang from tower to tower and down to both ends
    const cy = z >= t1 && z <= t2 ? 27 + 13 * ((z - mid) / half) ** 2 : z < t1 ? 40 - (t1 - z) * .75 : 40 - (z - t2) * .9;
    if (cy > y + 3) for (const d of [-4, 4]) { put(x + d, Math.round(cy), z, B.black); if ((z - z0) % 4 === 0) for (let q = y; q < Math.round(cy); q++) put(x + d, q, z, B.lamppost); }
  }
  ramp(x, z0, 0, -1, y0);
  for (const tz of [Math.round(t1), Math.round(t2)]) {
    for (const d of [-5, -4, 4, 5]) for (let dz = -1; dz <= 1; dz++) { for (let y = yAt(tz); y <= 41; y++) put(x + d, y, tz + dz, B.stonebrick); pier(x + d, tz + dz, yAt(tz) - 1); }
    for (const y of [32, 41]) box(x - 5, y, tz - 1, x + 5, y, tz + 1, B.stonebrick);
    for (const d of [-4, 4]) put(x + d, 42, tz, B.glowblock);
  }
}
function stoneBridge() { // volcano to city, along the second street
  const z = RZ[1], xEnd = CITY.x0;
  let x0 = 124; while (x0 > 100 && solidTop(x0, z) < SEA + 2) x0--;
  x0 -= 2; const y0 = clamp(solidTop(x0, z), SEA + 2, 18);
  ramp(x0, z, -1, 0, y0);
  for (let x = x0; x < xEnd; x++) {
    const y = Math.min(y0 + Math.floor((x - x0) / 2), 18, G + Math.floor((xEnd - x) / 2));
    for (let d = -3; d <= 3; d++) {
      put(x, y, z + d, Math.abs(d) === 3 ? B.stonebrick : d === 0 ? B.linex : B.asphalt); if (Math.abs(d) < 3) put(x, y - 1, z + d, B.stonebrick);
      for (let q = 1; q <= 6; q++) put(x, y + q, z + d, 0);
      if (Math.abs(d) === 3 && x > x0 + 2) { put(x, y + 1, z + d, B.stonebrick); if ((x - x0) % 6 === 0) { put(x, y + 2, z + d, B.lamppost); put(x, y + 3, z + d, B.streetlamp); } }
      if ((x - x0) % 8 === 4 && Math.abs(d) !== 1) pier(x, z + d, y - 2);
    }
  }
}
function volcanoTrail(s) { // gravel path over the land bridge up to the start of the climbing path
  for (let z = 222; z <= 310; z++) {
    const cx = z < 296 ? causewayX(z, s) : causewayX(296, s) + (VOL.x - causewayX(296, s)) * (z - 296) / 14;
    for (let d = -1; d <= 1; d++) {
      const x = Math.round(cx) + d, y = solidTop(x, z); if (y < SEA + 1 || get(x, y, z) === B.lava) continue;
      put(x, y, z, B.gravel); for (let q = 1; q <= 3; q++) put(x, y + q, z, 0);
    }
    if (z % 14 === 0 && z < 300) { const x = Math.round(cx) + 3, y = solidTop(x, z); if (y > SEA) lamp(x, y + 1, z); }
  }
  // wooden lookout at the foot of the volcano
  const tx = 76, tz = 304, y = Math.max(solidTop(tx, tz), SEA + 2);
  for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) for (let q = Math.max(1, y - 3); q <= y + 9; q++) put(tx + a, q, tz + b, B.sprucelog);
  box(tx - 2, y + 5, tz - 2, tx + 2, y + 5, tz + 2, B.spruceplanks);
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.max(Math.abs(i), Math.abs(j)) < 4) put(tx + i, y + 10, tz + j, B.spruceplanks);
  box(tx - 1, y + 11, tz - 1, tx + 1, y + 11, tz + 1, B.spruceplanks);
  for (let i = 0; i < 5; i++) { put(tx - 7 + i, y + 1 + i, tz, B.spruceplanks); for (let q = y; q < y + 1 + i; q++) if (!get(tx - 7 + i, q, tz)) put(tx - 7 + i, q, tz, B.sprucelog); }
}
function volcanoTrees(s) {
  for (let z = VOL.z - 66; z <= VOL.z + 66; z++) for (let x = 4; x < 124; x++) {
    const y = solidTop(x, z); if (y <= SEA || get(x, y, z) !== B.grass || get(x, y + 1, z)) continue;
    const r = hash2(x, z, s + 340);
    if (z > 262 && r < .05) tree(x, y + 1, z, s, B.log, B.leaves, 5); else if (r < .14) put(x, y + 1, z, B.tallgrass); else if (r < .16) put(x, y + 1, z, B.flower_o);
  }
}
function build(s) { volcanoTrees(s); buildCity(s); skyBridge(s); stoneBridge(); volcanoTrail(s); }

return { OD, VOL, CITY, RX, RZ, VENTS, inCity, column, fill, zoneAt, build };
};
