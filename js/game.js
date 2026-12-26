/* HyuniCraft (혀니크라프트) - a tiny block-building game for a 5-year-old.
 * Local-only. All art is generated in code (see blocks.js). */
(function () {
'use strict';
const $ = (id) => document.getElementById(id);
const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = Math.random;
const { T, NT, BL, B, ITEMS, RECIPES, CATS, ANIMAL_ID, catOf, isSolid, opaque, heartBoxes, mulberry32 } = window.HCB;

// ================================================================ WORLD SIZE
// z 0..255 is the first island, z 256..447 holds the volcano island and the city (js/lands.js)
const W = 256, D = 448, H = 64, OD = 256, CS = 16, NCX = W / CS, NCZ = D / CS, SEA = 13;
const world = new Uint8Array(W * D * H);
const I = (x, y, z) => (y * D + z) * W + x;
const inB = (x, y, z) => x >= 0 && x < W && z >= 0 && z < D && y >= 0 && y < H;
const get = (x, y, z) => (inB(x, y, z) ? world[I(x, y, z)] : 0);
const ZONE_NAMES = ['⛰️ 산', '🌳 숲', '❄️ 눈 나라', '🌼 초원', '🏜️ 사막', '🌋 화산섬', '🏙️ 도시'];
const ZONE_CENTERS = [[64, 64], [64, 192], [192, 32], [192, 128], [192, 224], [62, 354], [184, 386]];

// ================================================================ NOISE
function hash2(x, z, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const hash3 = (x, y, z, s) => hash2(x + Math.imul(y, 7919), z - Math.imul(y, 104729), s);
function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, s), b = hash2(xi + 1, zi, s), c = hash2(xi, zi + 1, s), d = hash2(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, o, s) {
  let sum = 0, amp = 1, f = 1, n = 0;
  for (let i = 0; i < o; i++) { sum += vnoise(x * f, z * f, s + i * 31) * amp; n += amp; amp *= 0.5; f *= 2; }
  return sum / n;
}
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ================================================================ MESH BUILDER (with torch glow)
const FACES = [
  { n: [1, 0, 0], s: .8, c: (a, b, c, d, e, f) => [d, b, f, d, b, c, d, e, c, d, e, f], uv: (dx, dy, dz) => [dz, dy] },
  { n: [-1, 0, 0], s: .8, c: (a, b, c, d, e, f) => [a, b, c, a, b, f, a, e, f, a, e, c], uv: (dx, dy, dz) => [dz, dy] },
  { n: [0, 1, 0], s: 1, c: (a, b, c, d, e, f) => [a, e, f, d, e, f, d, e, c, a, e, c], uv: (dx, dy, dz) => [dx, dz] },
  { n: [0, -1, 0], s: .55, c: (a, b, c, d, e, f) => [a, b, c, d, b, c, d, b, f, a, b, f], uv: (dx, dy, dz) => [dx, dz] },
  { n: [0, 0, 1], s: .9, c: (a, b, c, d, e, f) => [a, b, f, d, b, f, d, e, f, a, e, f], uv: (dx, dy, dz) => [dx, dy] },
  { n: [0, 0, -1], s: .9, c: (a, b, c, d, e, f) => [d, b, c, a, b, c, a, e, c, d, e, c], uv: (dx, dy, dz) => [dx, dy] },
];
let curLights = [];
class MB {
  constructor() { this.p = []; this.u = []; this.c = []; this.g = []; }
  quad(q, col, shade, tile, uw, vh, own = 0) {
    const r = ((col >> 16) & 255) / 255 * shade, g = ((col >> 8) & 255) / 255 * shade, b = (col & 255) / 255 * shade;
    const tw = 1 / NT, ua = tile * tw + 0.0004, ub = ua + Math.min(1, uw) * tw - 0.0008, va = 0.002, vb = Math.min(1, vh) - 0.002;
    const uv = [ua, va, ub, va, ub, vb, ua, vb];
    const gl = [own, own, own, own];
    if (curLights.length) for (let k = 0; k < 4; k++) {
      const px = q[k * 3], py = q[k * 3 + 1], pz = q[k * 3 + 2]; let m = own;
      for (const L of curLights) { const v = 1.25 - Math.hypot(px - L[0], py - L[1], pz - L[2]) / L[3]; if (v > m) m = v; }
      gl[k] = Math.min(1, m);
    }
    for (const k of [0, 1, 2, 0, 2, 3]) {
      this.p.push(q[k * 3], q[k * 3 + 1], q[k * 3 + 2]); this.u.push(uv[k * 2], uv[k * 2 + 1]); this.c.push(r, g, b); this.g.push(gl[k]);
    }
  }
  box(x0, y0, z0, x1, y1, z1, col, tile, own = 0) {
    for (const F of FACES) {
      const [uw, vh] = F.uv(x1 - x0, y1 - y0, z1 - z0);
      this.quad(F.c(x0, y0, z0, x1, y1, z1), col, own ? Math.max(F.s, .9) : F.s, tile, uw, vh, own);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.g, 1));
    g.computeBoundingSphere();
    return g;
  }
}
function doorBoxes(o, nb) {
  const wallX = isSolid(nb(1, 0, 0)) || isSolid(nb(-1, 0, 0));
  let bx;
  if (!o.open) bx = wallX ? [0, 0, .42, 1, 1, .58] : [.42, 0, 0, .58, 1, 1];
  else bx = wallX ? [0, 0, 0, .16, 1, 1] : [0, 0, 0, 1, 1, .16];
  const out = [[...bx, o.doorColor, T.plank]];
  if (o.top) {
    const w = !o.open ? (wallX ? [.3, .35, .4, .7, .75, .6] : [.4, .35, .3, .6, .75, .7]) : (wallX ? [-.01, .35, .3, .17, .75, .7] : [.3, .35, -.01, .7, .75, .17]);
    out.push([...w, 0xbfe8ff, T.smooth]);
  } else {
    const k = !o.open ? (wallX ? [.75, .45, .36, .85, .55, .64] : [.36, .45, .75, .64, .55, .85]) : (wallX ? [0, .45, .75, .22, .55, .85] : [.75, .45, 0, .85, .55, .22]);
    out.push([...k, 0xffd84a, T.smooth]);
  }
  return out;
}
function emitBlock(mb, mw, id, x, y, z, nb) {
  const o = BL[id];
  if (o.shape === 'cube') {
    for (let f = 0; f < 6; f++) {
      const F = FACES[f]; const n = nb(F.n[0], F.n[1], F.n[2]);
      if (opaque(n) || (o.transp && n === id)) continue;
      const col = f === 2 ? o.top : f === 3 ? o.bottom : o.side;
      const tile = f === 2 ? o.tTop : f === 3 ? o.tBot : o.tSide;
      mb.quad(F.c(x, y, z, x + 1, y + 1, z + 1), col, o.glow ? Math.max(F.s, .9) : F.s, tile, 1, 1, o.glow || 0);
    }
  } else if (o.shape === 'water') {
    const top = nb(0, 1, 0) === id ? 1 : 0.88;
    for (let f = 0; f < 6; f++) {
      const F = FACES[f]; const n = nb(F.n[0], F.n[1], F.n[2]);
      if (n === id || opaque(n)) continue;
      if (f === 3 && n !== 0) continue;
      mw.quad(F.c(x, y, z, x + 1, y + top, z + 1), o.top, F.s, 0, 1, 1);
    }
  } else {
    const boxes = o.door ? doorBoxes(o, nb) : o.boxes;
    for (const bx of boxes) mb.box(x + bx[0], y + bx[1], z + bx[2], x + bx[3], y + bx[4], z + bx[5], bx[6], bx[7], bx[8]);
  }
}

// ================================================================ THREE SETUP
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const SMALL = Math.min(screen.width, screen.height) < 600 || matchMedia('(max-height: 500px)').matches; // phones
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SMALL ? 1.25 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.08, 400);
camera.rotation.order = 'YXZ';
scene.fog = new THREE.Fog(0x8fd3ff, 45, 95);
const heldScene = new THREE.Scene();
const heldCam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.01, 10);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = heldCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); heldCam.updateProjectionMatrix();
});

const atlas = window.HCB.makeAtlas(THREE);
const uDay = { value: new THREE.Color(1, 1, 1) };
const uPL = { value: new THREE.Vector4(0, -999, 0, 1) }; // light carried in the hand (xyz, radius)
const uFlick = { value: 1 };                             // torch flicker
function glowMat(opts) {
  const m = new THREE.MeshBasicMaterial(opts);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDay = uDay; sh.uniforms.uPL = uPL; sh.uniforms.uFlick = uFlick;
    sh.vertexShader = 'attribute float glow;\nvarying float vGlow;\nvarying vec3 vWPos;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvGlow = glow;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec3 uDay;\nuniform vec4 uPL;\nuniform float uFlick;\nvarying float vGlow;\nvarying vec3 vWPos;\n' + sh.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\nfloat gl = max(vGlow, clamp(1.25 - distance(vWPos, uPL.xyz) / uPL.w, 0.0, 1.0)) * uFlick;\ndiffuseColor.rgb *= max(uDay, gl * vec3(1.1, 0.93, 0.72));');
  };
  return m;
}
const matSolid = glowMat({ map: atlas, vertexColors: true, alphaTest: 0.5 });
const matWater = glowMat({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });
const matMob = new THREE.MeshBasicMaterial({ vertexColors: true });
const matHeld = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, alphaTest: 0.5 });
const tinted = [matMob, matHeld];

// ocean ring + sea floor around the world
(function () {
  const mk = (y, col, op) => {
    const m = new THREE.MeshBasicMaterial({ color: col, transparent: op < 1, opacity: op, depthWrite: op >= 1 }); tinted.push(m); m.userData.base = col;
    const S = 700, parts = [[-S, -S, W + S, 0], [-S, D, W + S, D + S], [-S, 0, 0, D], [W, 0, W + S, D]];
    for (const [x0, z0, x1, z1] of parts) {
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2);
      const me = new THREE.Mesh(g, m); me.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); scene.add(me);
    }
  };
  mk(5, 0xc9b98a, 1); mk(SEA + 0.88, 0x3d8fe8, 0.62);
})();

// sky things
const sun = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ color: 0xfff2a0, fog: false }));
const moon = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: 0xf0f4ff, fog: false }));
scene.add(sun, moon);
const stars = (function () {
  const p = []; const r = mulberry32(7);
  for (let i = 0; i < 300; i++) { const a = r() * Math.PI * 2, e = r() * 1.3 + 0.1; p.push(Math.cos(a) * Math.cos(e) * 200, Math.sin(e) * 200, Math.sin(a) * Math.cos(e) * 200); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const s = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 }));
  scene.add(s); return s;
})();
const clouds = (function () {
  const mb = new MB(); const r = mulberry32(99);
  for (let i = 0; i < 74; i++) {
    const cx = r() * 420 - 80, cz = r() * 620 - 80, w = 6 + r() * 14, d = 5 + r() * 10;
    mb.box(cx, 0, cz, cx + w, 1.5, cz + d, 0xffffff, T.smooth);
    if (r() < .6) mb.box(cx + 2, 0, cz - 3, cx + w - 2, 1.5, cz, 0xffffff, T.smooth);
  }
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85 }); tinted.push(m);
  const me = new THREE.Mesh(mb.geometry(), m); me.position.y = H + 6; scene.add(me); return me;
})();

// ================================================================ CHUNKS + LIGHTS
const chunks = [];
for (let i = 0; i < NCX * NCZ; i++) chunks.push({ mesh: null, wmesh: null, dirty: true, cx: (i % NCX) * CS + CS / 2, cz: ((i / NCX) | 0) * CS + CS / 2 });
const lights = new Map(); // "x,y,z" -> [cx,cy,cz,r]
function buildChunk(ci) {
  const ch = chunks[ci]; ch.dirty = false;
  const cx = (ci % NCX) * CS, cz = ((ci / NCX) | 0) * CS;
  const mb = new MB(), mw = new MB();
  curLights = [];
  for (const L of lights.values()) if (L[0] > cx - L[3] - 1 && L[0] < cx + CS + L[3] + 1 && L[2] > cz - L[3] - 1 && L[2] < cz + CS + L[3] + 1) curLights.push(L);
  let x, y, z;
  const nb = (dx, dy, dz) => {
    const nx = x + dx, ny = y + dy, nz = z + dz;
    if (ny < 0) return B.bedrock;
    if (nx < 0 || nz < 0 || nx >= W || nz >= D) return ny <= SEA ? B.water : 0;
    if (ny >= H) return 0;
    return world[I(nx, ny, nz)];
  };
  for (y = 0; y < H; y++) for (z = cz; z < cz + CS; z++) for (x = cx; x < cx + CS; x++) {
    const id = world[I(x, y, z)];
    if (id) emitBlock(mb, mw, id, x, y, z, nb);
  }
  curLights = [];
  if (ch.mesh) { scene.remove(ch.mesh); ch.mesh.geometry.dispose(); ch.mesh = null; }
  if (ch.wmesh) { scene.remove(ch.wmesh); ch.wmesh.geometry.dispose(); ch.wmesh = null; }
  if (mb.p.length) { ch.mesh = new THREE.Mesh(mb.geometry(), matSolid); scene.add(ch.mesh); }
  if (mw.p.length) { ch.wmesh = new THREE.Mesh(mw.geometry(), matWater); scene.add(ch.wmesh); }
}
function dropChunk(ch) { // free a far chunk, it is built again when you come back
  if (ch.mesh) { scene.remove(ch.mesh); ch.mesh.geometry.dispose(); ch.mesh = null; }
  if (ch.wmesh) { scene.remove(ch.wmesh); ch.wmesh.geometry.dispose(); ch.wmesh = null; }
  ch.dirty = true;
}
function markChunk(a, b) { if (a >= 0 && b >= 0 && a < NCX && b < NCZ) chunks[b * NCX + a].dirty = true; }
function markDirty(x, z) {
  const cx = (x / CS) | 0, cz = (z / CS) | 0;
  markChunk(cx, cz);
  if (x % CS === 0) markChunk(cx - 1, cz); if (x % CS === CS - 1) markChunk(cx + 1, cz);
  if (z % CS === 0) markChunk(cx, cz - 1); if (z % CS === CS - 1) markChunk(cx, cz + 1);
}
function markArea(x, z, r) {
  for (let a = Math.floor((x - r) / CS); a <= Math.floor((x + r) / CS); a++) for (let b = Math.floor((z - r) / CS); b <= Math.floor((z + r) / CS); b++) markChunk(a, b);
}
function scanLights() {
  lights.clear();
  for (let i = 0; i < world.length; i++) {
    const id = world[i]; if (!id || !BL[id].light) continue;
    const x = i % W, z = ((i / W) | 0) % D, y = (i / (W * D)) | 0;
    lights.set(x + ',' + y + ',' + z, [x + .5, y + .5, z + .5, BL[id].light]);
  }
}

// ================================================================ GAME STATE
const SAVE_KEY = 'hyunicraft_save_v2';
let seed = 1, edits = new Map(), baseWorld = null;
let inv = {}, slots = [0, 0, 0, 0, 0, 0], selSlot = 0, bagTarget = 0, mode = 'mine', inf = false, soundOn = true;
let time = 0.05, running = false, paused = false;
let spawn = new V3(190, 30, 128);
const DAY = 480; // seconds for a full day
const player = { pos: new V3(), vel: new V3(), w: 0.3, h: 1.7, onGround: false, inWater: false, hp: 10, air: 10, invul: 0, lastHurt: 0, regen: 0, drown: 0, dead: false };
let yaw = 0, pitch = 0, shake = 0;
const cur = () => slots[selSlot];

function setBlock(x, y, z, id, record = true) {
  if (!inB(x, y, z)) return;
  const i = I(x, y, z); const old = world[i];
  if (old === id) return;
  world[i] = id;
  const key = x + ',' + y + ',' + z;
  if (old && BL[old].light) { lights.delete(key); markArea(x, z, BL[old].light + 1); }
  if (id && BL[id].light) { lights.set(key, [x + .5, y + .5, z + .5, BL[id].light]); markArea(x, z, BL[id].light + 1); }
  if (old && BL[old].turret) removeTurret(key);
  if (id && BL[id].turret) addTurret(x, y, z, id);
  if (record) edits.set(i, id);
  markDirty(x, z);
  if (mmReady) mmSet(x, z);
}

// ================================================================ WORLD GEN
const heightMap = new Int16Array(W * D), zoneMap = new Uint8Array(W * D);
const FLOWERS = [B.flower_r, B.flower_y, B.flower_b, B.flower_p, B.flower_w, B.flower_v, B.flower_o];
const CORALS = [B.coral_r, B.coral_y, B.coral_p, B.coral_b];
const TERRA = [B.terra_o, B.terra_y, B.terra_b, B.terra_w, B.terra_o];
function oreAt(x, y, z, zone, s) {
  const r = hash3(x, y, z, s + 1);
  if (r < .03) return B.coalore;
  if (r < .042) return B.ironore;
  if (zone === 0 || zone === 2) {
    if (r < .048 && y < 24) return B.goldore;
    if (r < .051 && y < 14) return B.gemore;
    if (r < .054 && zone === 0) return B.rubyore;
    if (r < .054 && zone === 2) return B.emeraldore;
  }
  if (r > .995) return 14 + Math.floor(hash3(x, y, z, s + 3) * 10);
  const g = hash3(x >> 2, y >> 2, z >> 2, s + 50);
  if (g < .06) return B.granite; if (g < .11) return B.gravel; if (g < .13) return B.clay;
  return B.stone;
}
// the deep sea: a big hole at the bottom of the meadow sea (east edge). 전구 달팽이 lives in it.
const DEEP = { x: 244, z: 128, rx: 10, rz: 16 };
const inDeep = p => ((p.x - DEEP.x) / DEEP.rx) ** 2 + ((p.z - DEEP.z) / DEEP.rz) ** 2 < 1; // 엘그랜 never comes over the hole
let LANDS = null; // southern lands: volcano island + city
function generate(s) {
  if (!LANDS) LANDS = window.HCLands({ world, I, W, D, H, SEA, get, B, BL, hash2, hash3, vnoise, clamp, oreAt, tree, cherryTree, isTreeish });
  world.fill(0);
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const xp = x + (vnoise(x / 40, z / 40, s + 201) - .5) * 30, zp = z + (vnoise(x / 40 + 9, z / 40 + 9, s + 202) - .5) * 30;
    const east = smoothstep(116, 140, xp), north = 1 - smoothstep(116, 140, zp);
    const snowW = 1 - smoothstep(52, 76, zp), desW = smoothstep(180, 204, zp);
    const wts = [(1 - east) * north, (1 - east) * (1 - north), east * snowW, east * Math.max(0, 1 - snowW - desW), east * desW];
    let zone = 0; for (let i = 1; i < 5; i++) if (wts[i] > wts[zone]) zone = i;
    const base = fbm(x / 36, z / 36, 4, s);
    const mm = Math.max(0, fbm(x / 30 + 100, z / 30 + 100, 3, s + 7) - 0.3) * 2;
    const hm = 19 + base * 8 + Math.pow(mm, 1.3) * 22;
    const hf = 15 + base * 8;
    const hs = 15 + fbm(x / 30 + 50, z / 30, 3, s + 3) * 10;
    const hg = 17.5 + (fbm(x / 50, z / 50, 2, s + 4) - .5) * 3;
    const mesa = smoothstep(.6, .68, vnoise(x / 22, z / 22, s + 5));
    const hd = 15 + fbm(x / 25, z / 25, 2, s + 6) * 4 + mesa * 10;
    const hz = wts[0] * hm + wts[1] * hf + wts[2] * hs + wts[3] * hg + wts[4] * hd;
    const ex = Math.max(0, Math.abs(x - 127.5) - 96), ez = Math.max(0, Math.abs(z - 127.5) - 96);
    const e = Math.hypot(ex, ez) / (24 + vnoise(x / 20, z / 20, s + 8) * 10);
    const isl = 1 - smoothstep(0, 1, e);
    let h = clamp(Math.floor(5 + (hz - 5) * isl), 2, 43);
    const pd = Math.hypot((x - DEEP.x) / DEEP.rx, (z - DEEP.z) / DEEP.rz);
    if (pd < 1) h = Math.min(h, Math.round(1 + Math.max(0, (pd - .55) / .45) ** 1.5 * (h - 1))); // flat floor at y=1, steep walls
    if (z >= OD) zone = LANDS.zoneAt(x, z);
    const ci = z * W + x; heightMap[ci] = h; zoneMap[ci] = zone;
    const land = LANDS.column(x, z, s, h);
    if (land) {
      heightMap[ci] = land.h; LANDS.fill(x, z, s, land);
      for (let y = land.h + 1; y <= SEA; y++) world[I(x, y, z)] = B.water;
      continue;
    }
    const beach = h <= SEA + 1;
    const pcell = hash2(Math.floor(x / 3), Math.floor(z / 3), s + 99), pcol = 14 + Math.floor(hash2(Math.floor(x / 3) + 5, Math.floor(z / 3) - 3, s + 5) * 10);
    for (let y = 0; y <= h; y++) {
      let id;
      if (y === 0) id = B.bedrock;
      else if (y < h - 3) id = oreAt(x, y, z, zone, s);
      else if (y < h) id = zone === 4 ? (y >= h - 2 ? B.sand : B.sandstone) : (zone === 0 && h >= 25) ? B.stone : B.dirt;
      else if (beach) { const v = vnoise(x / 8, z / 8, s + 60); id = h < SEA - 1 ? (v < .3 ? B.gravel : v > .75 ? B.clay : B.sand) : B.sand; }
      else if (zone === 0) { if (h >= 36) id = B.snow; else if (h >= 25) { const v = vnoise(x / 6, z / 6, s + 30); id = v > .72 ? B.gravel : v < .2 ? B.granite : B.stone; } else id = B.grass; }
      else if (zone === 2) id = h >= 30 ? B.snow : B.snowgrass;
      else if (zone === 4) id = B.sand;
      else id = B.grass;
      if (zone === 4 && mesa > 0.3 && y >= 15 && !beach) id = y === h ? B.redsand : TERRA[y % 5];
      if (y === h && pd < .8) id = hash2(x, z, s + 77) < .5 ? B.seastone : B.gravel; // dark deep-sea floor
      if (zone === 0 && !beach && h >= 25 && h < 36 && y >= h - 1) {
        if (pcell < 0.28) id = pcol;
        else { const r = hash3(x, y, z, s + 40); if (r < .04) id = B.ironore; else if (r < .055) id = B.coalore; else if (r < .062) id = B.goldore; else if (r < .066) id = B.gemore; else if (r < .07) id = B.rubyore; }
      }
      world[I(x, y, z)] = id;
    }
    for (let y = h + 1; y <= SEA; y++) world[I(x, y, z)] = (y === SEA && zone === 2) ? B.ice : B.water;
  }
  // decorations
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const ci = z * W + x, h = heightMap[ci], zone = zoneMap[ci];
    const top = world[I(x, h, z)], above = get(x, h + 1, z);
    const r = hash2(x, z, s + 11), inner = x > 4 && x < W - 5 && z > 4 && z < D - 5;
    if (above === B.water) {
      const depth = SEA - h;
      if (zone !== 2 && depth >= 2 && depth <= 7 && vnoise(x / 9, z / 9, s + 70) > .55) {
        world[I(x, h, z)] = CORALS[(hash2(x, z, s + 71) * 4) | 0];
        if (depth >= 3 && r < .35) world[I(x, h + 1, z)] = CORALS[(hash2(x, z, s + 72) * 4) | 0];
        else if (r > .985) world[I(x, h + 1, z)] = B.sealantern;
      } else if (depth >= 2 && r < .01) world[I(x, h, z)] = B.seastone;
      continue;
    }
    if (above !== 0) continue;
    const at = (y, id) => { world[I(x, y, z)] = id; };
    if (zone === 1 && top === B.grass) {
      if (r < .045 && inner) {
        if (vnoise(x / 30, z / 30, s + 20) > .62) cherryTree(x, h + 1, z, s);
        else if (hash2(x, z, s + 21) < .35) tree(x, h + 1, z, s, B.birchlog, B.birchleaves, 5);
        else tree(x, h + 1, z, s, B.log, B.leaves, 4);
      } else if (r < .075) at(h + 1, FLOWERS[(hash2(x, z, s + 12) * 7) | 0]);
      else if (r < .085) at(h + 1, hash2(x, z, s + 13) < .5 ? B.mush_r : B.mush_b);
      else if (r < .13) at(h + 1, B.tallgrass);
      else if (r < .132) at(h + 1, B.mossy);
    } else if (zone === 3 && top === B.grass) {
      if (r < .001 && inner) tree(x, h + 1, z, s, B.log, B.leaves, 4);
      else if (r < .05) at(h + 1, B.tallgrass);
      else if (r < .075) at(h + 1, FLOWERS[Math.floor(vnoise(x / 10, z / 10, s + 22) * 7.99)]);
      else if (r < .079) { const q = hash2(x, z, s + 23); at(h + 1, q < .4 ? B.pumpkin : q < .75 ? B.melon : B.hay); }
    } else if (zone === 0 && top === B.grass) {
      if (r < .012 && inner) tree(x, h + 1, z, s, B.log, B.leaves, 4);
      else if (r < .05) at(h + 1, FLOWERS[(hash2(x, z, s + 12) * 7) | 0]);
      else if (r < .056) { const c = 14 + Math.floor(hash2(x, z, s + 13) * 10); at(h + 1, c); if (hash2(x, z, s + 14) < .5) at(h + 2, c); }
      else if (r < .09) at(h + 1, B.tallgrass);
    } else if (zone === 2 && (top === B.snowgrass || top === B.snow)) {
      if (r < .03 && inner) spruceTree(x, h + 1, z, s);
      else if (r < .034) { at(h + 1, B.packedice); if (hash2(x, z, s + 15) < .5) at(h + 2, B.packedice); }
    } else if (zone === 4 && top === B.sand) {
      if (r < .012) { const th = 1 + ((hash2(x, z, s + 16) * 3) | 0); for (let i = 1; i <= th; i++) at(h + i, B.cactus); }
    }
  }
  LANDS.build(s);
}
function setIfAir(x, y, z, id) { if (inB(x, y, z) && world[I(x, y, z)] === 0) world[I(x, y, z)] = id; }
function tree(x, y, z, s, log, leaves, minH) {
  const th = minH + Math.floor(hash2(x, z, s + 3) * 2);
  for (let i = 0; i < th; i++) world[I(x, y + i, z)] = log;
  const top = y + th - 1;
  for (let dy = -2; dy <= 1; dy++) {
    const r = dy <= -1 ? 2 : 1;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.abs(dx) === r && Math.abs(dz) === r && (dy === 1 || hash3(x + dx, top + dy, z + dz, s) < .5)) continue;
      setIfAir(x + dx, top + dy, z + dz, leaves);
    }
  }
  setIfAir(x, top + 2, z, leaves);
}
function cherryTree(x, y, z, s) {
  const th = 4 + Math.floor(hash2(x, z, s + 3) * 2);
  for (let i = 0; i < th; i++) world[I(x, y + i, z)] = B.cherrylog;
  const top = y + th - 1;
  for (let dy = -1; dy <= 2; dy++) {
    const r = dy <= 0 ? 3 : dy === 1 ? 2 : 1;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (dx * dx + dz * dz > r * r + 1) continue;
      if (dy === -1 && hash3(x + dx, top, z + dz, s) < .4) continue;
      setIfAir(x + dx, top + dy, z + dz, B.cherryleaves);
    }
  }
}
function spruceTree(x, y, z, s) {
  const th = 6 + Math.floor(hash2(x, z, s + 3) * 2);
  for (let i = 0; i < th; i++) world[I(x, y + i, z)] = B.sprucelog;
  const rad = [2, 1, 2, 1, 1, 0];
  for (let k = 0; k < rad.length; k++) {
    const yy = y + 2 + k, r = rad[k];
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) { if (Math.abs(dx) === r && Math.abs(dz) === r && r > 0) continue; setIfAir(x + dx, yy, z + dz, B.spruceleaves); }
  }
  setIfAir(x, y + th, z, B.spruceleaves); setIfAir(x, y + th + 1, z, B.spruceleaves);
}
const isTreeish = (id) => id === B.leaves || id === B.log || id === B.birchlog || id === B.birchleaves || id === B.cherrylog || id === B.cherryleaves || id === B.sprucelog || id === B.spruceleaves;
function groundY(x, z) { // y of the top walkable block, -1 if water on top
  for (let y = H - 1; y > 0; y--) {
    const id = get(x, y, z);
    if (id === B.water) return -1;
    if (id && !isTreeish(id) && BL[id].solid) return y;
  }
  return -1;
}
function findSpawn() {
  for (let r = 0; r < 90; r++) for (let a = 0; a < 16; a++) {
    const x = (190 + Math.cos(a / 16 * Math.PI * 2) * r) | 0, z = (128 + Math.sin(a / 16 * Math.PI * 2) * r) | 0;
    const y = groundY(x, z);
    if (y > SEA && get(x, y, z) === B.grass && !isSolid(get(x, y + 1, z)) && !isSolid(get(x, y + 2, z))) return new V3(x + .5, y + 1, z + .5);
  }
  return new V3(190.5, H - 2, 128.5);
}

// ================================================================ PHYSICS
function boxHits(e, px = e.pos.x, py = e.pos.y, pz = e.pos.z) {
  const x0 = Math.floor(px - e.w), x1 = Math.floor(px + e.w), y0 = Math.floor(py), y1 = Math.floor(py + e.h - 0.01), z0 = Math.floor(pz - e.w), z1 = Math.floor(pz + e.w);
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (x < 0 || z < 0 || x >= W || z >= D || y < 0) return true;
    if (y >= H) continue;
    if (isSolid(world[I(x, y, z)])) return true;
  }
  return false;
}
function moveAxis(e, ax, amt) {
  if (!amt) return false;
  const p = e.pos; p[ax] += amt;
  if (!boxHits(e)) return false;
  if (ax === 'y') {
    if (amt < 0) { p.y = Math.floor(p.y) + 1; e.onGround = true; } else p.y = Math.floor(p.y + e.h) - e.h - 0.001;
  } else {
    if (amt > 0) p[ax] = Math.floor(p[ax] + e.w) - e.w - 0.001; else p[ax] = Math.floor(p[ax] - e.w) + 1 + e.w + 0.001;
  }
  if (boxHits(e)) p[ax] -= amt;
  e.vel[ax] = 0; return true;
}
function physics(e, dt) {
  e.inWater = get(Math.floor(e.pos.x), Math.floor(e.pos.y + 0.4), Math.floor(e.pos.z)) === B.water;
  if (e.inWater) { e.vel.y -= 8 * dt; if (e.vel.y < -2.2) e.vel.y = -2.2; }
  else { e.vel.y -= 25 * dt; if (e.vel.y < -30) e.vel.y = -30; }
  const m = Math.max(Math.abs(e.vel.x), Math.abs(e.vel.y), Math.abs(e.vel.z)) * dt;
  const steps = Math.max(1, Math.ceil(m / 0.3));
  e.onGround = false; let hitH = false;
  for (let s = 0; s < steps; s++) {
    if (moveAxis(e, 'x', e.vel.x * dt / steps)) hitH = true;
    moveAxis(e, 'y', e.vel.y * dt / steps);
    if (moveAxis(e, 'z', e.vel.z * dt / steps)) hitH = true;
  }
  return hitH;
}
function tryAutoJump(e, dx, dz) {
  if (!(e.onGround || e.inWater) || (!dx && !dz)) return;
  const l = Math.hypot(dx, dz) || 1;
  if (!boxHits(e, e.pos.x + dx / l * 0.35, e.pos.y + 1.05, e.pos.z + dz / l * 0.35)) e.vel.y = e.inWater ? 6 : 8.2;
}

// ================================================================ SOUND
let AC = null;
function ac() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(f, d, type = 'square', v = 0.12, f2) {
  const a = soundOn && ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.02);
}
function noiseSfx(d, v = 0.25, freq = 1200) {
  const a = soundOn && ac(); if (!a) return;
  const len = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, len, a.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = v;
  src.connect(f); f.connect(g); g.connect(a.destination); src.start();
}
function matOf(id) {
  const o = BL[id]; if (!o) return 'soft'; const k = o.key;
  if (id === B.water) return 'water';
  if (o.snd) return o.snd;
  if (o.plant || k.includes('leaves') || k === 'tallgrass') return 'plant';
  if (k === 'glass' || k.includes('ice') || k.includes('gem') || k === 'sealantern' || k === 'glowblock') return 'glass';
  if (o.furn || o.door || k.includes('log') || k.includes('planks') || ['chair', 'table', 'hay', 'cactus', 'pumpkin', 'melon', 'torch', 'turret', 'tnt'].includes(k)) return 'wood';
  if (['dirt', 'grass', 'sand', 'redsand', 'snow', 'snowgrass', 'gravel', 'clay', 'mud', 'wool'].includes(k) || o.tile === T.wool || o.tile === T.smooth && k.length < 7) return 'soft';
  return 'stone';
}
const sfx = {
  dig(id) {
    const m = matOf(id);
    if (m === 'stone') { noiseSfx(0.09, 0.32, 2600); tone(190, 0.07, 'square', 0.07, 120); }
    else if (m === 'wood') { tone(150, 0.12, 'triangle', 0.32, 95); noiseSfx(0.07, 0.12, 900); }
    else if (m === 'plant') noiseSfx(0.12, 0.22, 4200);
    else if (m === 'glass') { tone(1700, 0.16, 'sine', 0.12, 2600); noiseSfx(0.1, 0.15, 6000); }
    else if (m === 'water') this.splash();
    else noiseSfx(0.16, 0.34, 700);
  },
  place(id) {
    const m = matOf(id);
    if (m === 'stone') { tone(150, 0.07, 'square', 0.09, 110); noiseSfx(0.05, 0.2, 1500); }
    else if (m === 'wood') tone(210, 0.08, 'triangle', 0.32, 160);
    else if (m === 'plant') noiseSfx(0.08, 0.15, 3500);
    else if (m === 'glass') tone(1400, 0.08, 'sine', 0.12, 1700);
    else if (m === 'water') this.splash();
    else { noiseSfx(0.09, 0.22, 600); tone(260, 0.06, 'sine', 0.12, 330); }
  },
  swing() { noiseSfx(0.1, 0.07, 2400); },
  equip() { tone(330, 0.05, 'triangle', 0.12, 440); setTimeout(() => tone(520, 0.05, 'triangle', 0.1, 600), 60); },
  hurt() { tone(220, 0.25, 'square', 0.12, 90); },
  groan() { tone(120, 0.7, 'sawtooth', 0.05, 75); },
  boom() { noiseSfx(1.2, 0.8, 500); tone(80, 0.8, 'sine', 0.4, 30); },
  craft() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'triangle', 0.15), i * 80)); },
  animal() { tone(500 + rand() * 300, 0.15, 'sine', 0.15, 900); },
  pop() { tone(700, 0.08, 'sine', 0.18, 1100); },
  hit() { tone(160, 0.12, 'square', 0.15, 70); },
  swish() { noiseSfx(0.1, 0.12, 3000); },
  bow() { tone(400, 0.12, 'triangle', 0.18, 180); },
  shock() { noiseSfx(0.5, 0.3, 4500); tone(1600, 0.35, 'sawtooth', 0.09, 180); setTimeout(() => tone(2400, 0.2, 'square', 0.06, 700), 90); },
  splash() { noiseSfx(0.35, 0.15, 700); },
  siren(v = .1) { for (let i = 0; i < 2; i++) setTimeout(() => { tone(430, .5, 'triangle', v, 860); setTimeout(() => tone(860, .5, 'triangle', v, 430), 480); }, i * 980); },
  crumble() { noiseSfx(0.5, 0.35, 900); tone(90, 0.3, 'square', 0.07, 45); },
  sizzle() { noiseSfx(0.7, 0.3, 5200); },
  fuse() { noiseSfx(0.08, 0.08, 4000); },
  freeze() { tone(1900, 0.25, 'sine', 0.1, 900); tone(2600, 0.18, 'sine', 0.06, 1500); },
  fire() { noiseSfx(0.35, 0.22, 1800); tone(240, 0.25, 'sawtooth', 0.05, 90); },
  slam() { noiseSfx(0.4, 0.5, 420); tone(95, 0.35, 'sine', 0.35, 40); },
  throwIt() { tone(300, 0.14, 'sine', 0.14, 620); },
  heart(v = .16, up = 1) { tone(660 * up, 0.07, 'sine', v, 990 * up); setTimeout(() => tone(990 * up, 0.1, 'sine', v * .8, 1400 * up), 60); },
  horn() { tone(330, 0.55, 'sawtooth', 0.13, 390); tone(495, 0.55, 'sawtooth', 0.08, 585); noiseSfx(0.4, 0.12, 1600); },
  boing() { tone(170, 0.28, 'sine', 0.25, 560); },
  drink() { [420, 360, 420, 360].forEach((f, i) => setTimeout(() => tone(f, 0.09, 'sine', 0.2, f * .7), i * 130)); },
  arcade() { [660, 880, 660, 990, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.09, 'square', 0.06), i * 90)); },
  day() { [392, 523, 659].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.12), i * 150)); },
  night() { [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.12), i * 200)); },
};

// ================================================================ PARTICLES
const PMAX = 500;
const pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), PMAX);
pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); pMesh.frustumCulled = false; scene.add(pMesh);
const parts = []; const _m = new THREE.Matrix4(), _c = new THREE.Color(), _q = new THREE.Quaternion(), _s = new V3(), _p = new V3();
for (let i = 0; i < PMAX; i++) { parts.push({ life: 0 }); pMesh.setColorAt(i, _c.set(0xffffff)); }
let pNext = 0;
function burst(x, y, z, col, n = 12, spd = 3, size = 0.14, up = 3, grav = 12, life = 0.7) {
  for (let i = 0; i < n; i++) {
    const p = parts[pNext]; pMesh.setColorAt(pNext, _c.set(col)); pNext = (pNext + 1) % PMAX;
    p.x = x + (rand() - .5) * .6; p.y = y + (rand() - .5) * .6; p.z = z + (rand() - .5) * .6;
    p.vx = (rand() - .5) * spd * 2; p.vy = rand() * up + 1; p.vz = (rand() - .5) * spd * 2;
    p.life = p.max = life * (0.6 + rand() * 0.6); p.size = size * (0.7 + rand() * 0.6); p.g = grav;
  }
  pMesh.instanceColor.needsUpdate = true;
}
function updateParticles(dt) {
  for (let i = 0; i < PMAX; i++) {
    const p = parts[i];
    if (p.life > 0) {
      p.life -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = p.size * Math.max(0, p.life / p.max);
      _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(s, s, s));
    } else _m.makeScale(0, 0, 0);
    pMesh.setMatrixAt(i, _m);
  }
  pMesh.instanceMatrix.needsUpdate = true;
}

// ================================================================ MOBS
function bx(cx, cy, cz, w, h, d, col) { return [cx - w / 2, cy - h / 2, cz - d / 2, cx + w / 2, cy + h / 2, cz + d / 2, col]; }
function eyes(y, z, sep, col = 0x1b1b1b) { return [bx(-sep, y, z, .08, .09, .02, col), bx(sep, y, z, .08, .09, .02, col)]; }
function geoFrom(list) { const mb = new MB(); for (const p of list) mb.box(p[0], p[1], p[2], p[3], p[4], p[5], p[6], T.smooth); return mb.geometry(); }
const legs4 = (x, z, w, h, col) => [bx(-x, h / 2, -z, w, h, w, col), bx(x, h / 2, -z, w, h, w, col), bx(-x, h / 2, z, w, h, w, col), bx(x, h / 2, z, w, h, w, col)];
// sea monster base models: original blocky designs, about as long as a great white (2.4). The giants scale them 21-28x.
function rowX(from, to, step, f) { const o = []; for (let x = from; x <= to + 1e-6; x += step) o.push(f(+x.toFixed(3))); return o; }
const MONSTER_PARTS = {
  toothshark: [
    bx(0, 0, .1, .5, .42, 1.6, 0x55565a), bx(0, -.02, 1.0, .46, .38, .4, 0x55565a), bx(0, -.03, 1.205, .36, .2, .01, 0x2a0808),
    bx(0, .075, 1.207, .4, .02, .01, 0xa02020), bx(0, -.135, 1.207, .4, .02, .01, 0xa02020),
    ...rowX(-.15, .15, .06, x => bx(x, .05, 1.212, .03, .04, .01, 0xf0e0d0)), ...rowX(-.15, .15, .06, x => bx(x, -.11, 1.212, .03, .04, .01, 0xf0e0d0)),
    bx(0, .02, -.85, .32, .3, .5, 0x4c4d52), bx(0, .04, -1.08, .2, .2, .3, 0x4c4d52), bx(0, .08, -1.2, .04, .5, .18, 0x45464a),
    bx(0, .3, .15, .05, .2, .4, 0x45464a), bx(-.38, -.2, .45, .3, .04, .28, 0x45464a), bx(.38, -.2, .45, .3, .04, .28, 0x45464a),
    bx(-.235, .08, .95, .02, .05, .05, 0xdd2222), bx(.235, .08, .95, .02, .05, .05, 0xdd2222)],
  bloop: [
    bx(0, 0, 0, .9, .55, 1.4, 0x26305e), bx(0, .05, .95, 1.0, .5, .5, 0x26305e), bx(0, .27, 1.12, 1.04, .12, .18, 0x2c376a),
    bx(0, -.26, 0, .8, .04, 1.3, 0x3a4680), bx(0, -.08, 1.21, .8, .28, .02, 0x150812),
    bx(0, .07, 1.215, .84, .03, .02, 0xc05a6a), bx(0, -.23, 1.215, .84, .03, .02, 0xc05a6a),
    ...rowX(-.36, .36, .06, x => bx(x, .035, 1.222, .025, .05, .01, 0xf2f2f2)), ...rowX(-.36, .36, .06, x => bx(x, -.195, 1.222, .025, .05, .01, 0xf2f2f2)),
    bx(0, .03, -.95, .7, .42, .5, 0x222b55), bx(0, .06, -1.3, .45, .28, .2, 0x222b55), bx(0, .06, -1.42, .9, .04, .12, 0x1e2650),
    bx(-.55, -.15, .3, .25, .04, .3, 0x1e2650), bx(.55, -.15, .3, .25, .04, .3, 0x1e2650)],
  bloopGlow: rowX(-.3, .3, .12, x => bx(x, .18, 1.222, .05, .05, .01, 0xe8f6ff)),
  spearmonster: [
    bx(0, 0, -1.0, .16, .14, .4, 0x5c5c62), bx(0, 0, -.6, .22, .2, .4, 0x5c5c62), bx(0, 0, -.2, .28, .26, .4, 0x606066), bx(0, 0, .2, .32, .3, .4, 0x606066), bx(0, 0, .6, .34, .32, .4, 0x66666c),
    bx(0, .02, .95, .36, .34, .3, 0x5a5a60), bx(0, .32, 1.0, .12, .3, .25, 0x4a4a50), bx(0, -.15, 1.15, .2, .12, .2, 0x4a4a50),
    bx(0, -.7, .85, .16, 1.1, .16, 0x48484e), bx(0, -1.28, .85, .36, .06, .36, 0x404046), bx(0, 0, -1.25, .04, .3, .1, 0x4a4a50),
    bx(-.181, .1, 1.0, .01, .05, .05, 0xffd020), bx(.181, .1, 1.0, .01, .05, .05, 0xffd020)],
};
const MOB = {
  pig: { name: '돼지', w: .35, h: .85, speed: 1.3, land: true, zones: [1, 3], count: 8, parts: [...legs4(.2, .28, .16, .3, 0xe8909f), bx(0, .52, 0, .6, .45, .9, 0xf4a6b8), bx(0, .64, .56, .5, .44, .38, 0xf4a6b8), bx(0, .57, .78, .26, .18, .08, 0xe57f96), ...eyes(.74, .755, .13)] },
  sheep: { name: '양', w: .38, h: 1, speed: 1.1, land: true, zones: [3, 0], count: 12, parts: [...legs4(.2, .3, .16, .38, 0x7d7d7d), bx(0, .66, 0, .56, .42, .86, 0xe9d8c4), bx(0, .86, .55, .36, .36, .34, 0x7d7d7d), ...eyes(.92, .725, .1, 0xffffff)],
    extra: [bx(0, .7, -.02, .76, .62, 1.0, 0xf7f7f2), bx(0, 1.04, .45, .42, .14, .28, 0xf7f7f2)] },
  chicken: { name: '닭', w: .22, h: .8, speed: 1.4, land: true, zones: [1, 3], count: 8, parts: [bx(-.08, .1, 0, .06, .2, .06, 0xf0a030), bx(.08, .1, 0, .06, .2, .06, 0xf0a030), bx(0, .36, 0, .34, .3, .46, 0xffffff), bx(-.19, .37, 0, .05, .2, .32, 0xeeeeee), bx(.19, .37, 0, .05, .2, .32, 0xeeeeee),
    bx(0, .62, .2, .22, .28, .2, 0xffffff), bx(0, .6, .34, .1, .07, .09, 0xf0b030), bx(0, .55, .31, .06, .09, .04, 0xe53935), bx(0, .79, .2, .06, .08, .16, 0xe53935), ...eyes(.66, .305, .07)] },
  cow: { name: '소', w: .45, h: 1.3, speed: 1.0, land: true, zones: [3, 0], count: 8, parts: [...legs4(.25, .38, .2, .45, 0x3a3a3a), bx(0, .8, 0, .76, .6, 1.15, 0xf5f5f5), bx(.385, .85, .1, .02, .3, .4, 0x2b2b2b), bx(-.385, .8, -.25, .02, .3, .3, 0x2b2b2b), bx(.1, 1.105, -.2, .35, .02, .3, 0x2b2b2b),
    bx(0, 1.0, .7, .5, .45, .32, 0xf5f5f5), bx(0, .88, .88, .42, .2, .06, 0xf2b8b8), bx(-.2, 1.27, .7, .06, .14, .06, 0xeeeecc), bx(.2, 1.27, .7, .06, .14, .06, 0xeeeecc), ...eyes(1.08, .865, .14)] },
  rabbit: { name: '토끼', w: .2, h: .6, speed: 1.8, land: true, zones: [3, 4], count: 8, parts: [bx(0, .2, 0, .28, .25, .4, 0xd8c0a0), bx(0, .38, .2, .22, .2, .2, 0xd8c0a0), bx(-.05, .56, .18, .06, .2, .05, 0xd8c0a0), bx(.05, .56, .18, .06, .2, .05, 0xd8c0a0), bx(0, .25, -.22, .1, .1, .06, 0xffffff), ...eyes(.42, .305, .07), bx(0, .36, .305, .05, .04, .01, 0xff8aa0)] },
  penguin: { name: '펭귄', w: .22, h: .9, speed: .9, land: true, zones: [2], count: 10, parts: [bx(0, .38, 0, .4, .6, .35, 0x222222), bx(0, .36, .16, .3, .48, .06, 0xfafafa), bx(0, .76, 0, .3, .26, .3, 0x222222), bx(0, .73, .18, .08, .05, .1, 0xffa020), bx(-.1, .03, .08, .1, .05, .16, 0xffa020), bx(.1, .03, .08, .1, .05, .16, 0xffa020), bx(-.23, .42, 0, .05, .3, .15, 0x222222), bx(.23, .42, 0, .05, .3, .15, 0x222222), ...eyes(.8, .155, .07, 0xffffff)] },
  creep: { name: '크립펑펑이', w: .3, h: 1.6, speed: 1.6, land: true, hostile: true, hp: 4, parts: [
    bx(-.13, .19, .02, .18, .38, .24, 0x3e9a44), bx(.13, .19, .02, .18, .38, .24, 0x3e9a44), bx(-.13, .03, .08, .2, .06, .32, 0x2f7a35), bx(.13, .03, .08, .2, .06, .32, 0x2f7a35),
    bx(0, .78, 0, .5, .8, .4, 0x4caf50), bx(-.12, .9, .205, .14, .12, .01, 0x3e9a44), bx(.14, .62, .205, .12, .14, .01, 0x3e9a44), bx(.251, .8, -.05, .01, .16, .14, 0x3e9a44),
    bx(0, 1.43, 0, .58, .5, .52, 0x5cc060),
    bx(-.13, 1.51, .262, .2, .2, .01, 0xffffff), bx(.13, 1.51, .262, .2, .2, .01, 0xffffff), bx(-.11, 1.5, .268, .11, .12, .01, 0x1a1a1a), bx(.15, 1.5, .268, .11, .12, .01, 0x1a1a1a),
    bx(-.135, 1.535, .274, .035, .035, .01, 0xffffff), bx(.125, 1.535, .274, .035, .035, .01, 0xffffff),
    bx(0, 1.31, .262, .12, .11, .01, 0x5a2030), bx(0, 1.31, .266, .06, .05, .01, 0xff8aa0),
    bx(-.22, 1.36, .262, .07, .04, .01, 0xffa0b8), bx(.22, 1.36, .262, .07, .04, .01, 0xffa0b8),
    bx(0, 1.74, 0, .06, .14, .06, 0x6a4a2a), bx(0, 1.84, 0, .09, .07, .09, 0xffd040)] },
  zombie: { name: '좀비', w: .3, h: 1.85, speed: 1.7, land: true, hostile: true, hp: 4, parts: [bx(-.13, .36, 0, .24, .72, .26, 0x3b4fa0), bx(.13, .36, 0, .24, .72, .26, 0x3b4fa0), bx(0, 1.07, 0, .6, .7, .32, 0x2aa79b),
    bx(-.4, 1.27, .26, .2, .2, .66, 0x6abf5a), bx(.4, 1.27, .26, .2, .2, .66, 0x6abf5a), bx(0, 1.62, 0, .5, .5, .5, 0x6abf5a), ...eyes(1.67, .255, .12, 0x111111), bx(0, 1.5, .255, .22, .05, .02, 0x2e5a2a)] },
  clownfish: { name: '흰동가리', w: .2, h: .3, speed: 1.4, sea: true, count: 8, parts: [bx(0, 0, 0, .14, .26, .42, 0xff7a1a), bx(0, 0, .08, .15, .27, .06, 0xffffff), bx(0, 0, -.1, .15, .27, .05, 0xffffff), bx(0, 0, -.27, .04, .22, .12, 0xff7a1a), ...seaEyes(.05, .15, .075)] },
  bluetang: { name: '블루탱', w: .2, h: .34, speed: 1.6, sea: true, count: 8, parts: [bx(0, 0, 0, .12, .32, .48, 0x2a5ae0), bx(0, .06, 0, .125, .06, .36, 0x111a40), bx(0, 0, -.3, .04, .26, .14, 0xffd020), ...seaEyes(.06, .17, .065)] },
  butterflyfish: { name: '나비고기', w: .2, h: .38, speed: 1.3, sea: true, count: 6, parts: [bx(0, 0, 0, .1, .36, .36, 0xffe040), bx(0, .02, .1, .105, .36, .05, 0x222222), bx(0, 0, .22, .05, .05, .1, 0xffe040), bx(0, 0, -.24, .03, .24, .1, 0xffe040), bx(0, .05, -.1, .105, .08, .08, 0x222222)] },
  anchovy: { name: '멸치', w: .1, h: .1, speed: 2.2, sea: true, count: 24, school: 6, parts: [bx(0, 0, 0, .06, .08, .3, 0xc8d4e0), bx(0, .03, 0, .065, .03, .3, 0x40608a), bx(0, 0, -.18, .02, .07, .07, 0xa8b4c0), ...seaEyes(.01, .1, .035)] },
  cutlassfish: { name: '갈치', w: .2, h: .2, speed: 1.3, sea: true, count: 5, parts: [bx(0, 0, 0, .04, .18, 1.4, 0xe8eef5), bx(0, .12, -.1, .02, .06, 1.1, 0xc8d4e0), bx(0, -.02, .75, .03, .06, .15, 0xdfe6ee), ...seaEyes(.03, .6, .025)] },
  marlin: { name: '청새치', w: .4, h: .6, speed: 3, sea: true, count: 3, parts: [bx(0, 0, 0, .3, .45, 1.6, 0x1a3a7a), bx(0, -.15, 0, .28, .18, 1.4, 0xd8e4f0), bx(0, .02, 1.1, .06, .06, .6, 0x1a2a50), bx(0, .42, .2, .04, .45, .6, 0x2a4a9a), bx(0, 0, -.95, .05, .8, .3, 0x1a3a7a), ...seaEyes(.06, .7, .155)] },
  greatwhite: { name: '백상아리', w: .5, h: .7, speed: 2.0, sea: true, count: 3, bite: true, parts: [bx(0, 0, 0, .6, .6, 2.2, 0x7a8a98), bx(0, -.2, .1, .56, .22, 2.0, 0xf0f0f0), bx(0, 0, 1.2, .44, .44, .3, 0x7a8a98), bx(0, -.14, 1.3, .34, .06, .14, 0x2a1a1a), bx(-.12, -.11, 1.355, .04, .04, .02, 0xffffff), bx(.12, -.11, 1.355, .04, .04, .02, 0xffffff), bx(0, -.11, 1.355, .04, .04, .02, 0xffffff), bx(0, .5, 0, .08, .5, .5, 0x6a7a88), bx(0, .1, -1.25, .08, .9, .35, 0x6a7a88), bx(-.5, -.15, .3, .5, .06, .3, 0x6a7a88), bx(.5, -.15, .3, .5, .06, .3, 0x6a7a88), ...seaEyes(.1, 1.0, .225)] },
  hammerhead: { name: '귀상어', w: .5, h: .6, speed: 2.0, sea: true, count: 3, bite: true, parts: [bx(0, 0, 0, .5, .5, 2, 0x8a8270), bx(0, -.17, .1, .46, .18, 1.8, 0xe8e4d8), bx(0, .05, 1.1, 1.2, .15, .3, 0x8a8270), bx(-.6, .05, 1.1, .03, .08, .08, 0x111111), bx(.6, .05, 1.1, .03, .08, .08, 0x111111), bx(0, .48, .1, .08, .55, .45, 0x7a7260), bx(0, .1, -1.15, .08, .8, .3, 0x7a7260), bx(-.45, -.15, .3, .45, .06, .28, 0x7a7260), bx(.45, -.15, .3, .45, .06, .28, 0x7a7260)] },
  whaleshark: { name: '고래상어', w: .8, h: 1, speed: 1.0, sea: true, count: 2, depth: 7, parts: [bx(0, 0, 0, 1.2, 1, 4, 0x2a3a5a), bx(0, -.4, 0, 1.1, .3, 3.6, 0xd8dce4), bx(0, .8, -.3, .12, .6, .8, 0x223050), bx(0, .3, -2.2, .12, 1.6, .5, 0x223050), bx(0, -.1, 2.01, .9, .1, .02, 0x111111), bx(-.9, -.3, .6, .7, .08, .5, 0x223050), bx(.9, -.3, .6, .7, .08, .5, 0x223050), ...seaEyes(.1, 1.7, .61),
    ...[[-.3, 1.2], [.25, .8], [-.1, .3], [.35, -.2], [-.35, -.6], [.1, -1], [-.2, -1.4], [.3, 1.5], [0, .9], [-.4, .1]].map(([x, z]) => bx(x, .51, z, .12, .02, .12, 0xffffff))] },
  dolphin: { name: '돌고래', w: .4, h: .5, speed: 2.4, sea: true, count: 5, parts: [bx(0, 0, 0, .46, .44, 1.5, 0x7a9cc0), bx(0, -.15, .1, .42, .18, 1.2, 0xdfe8f0), bx(0, -.05, .88, .18, .15, .3, 0x7a9cc0), bx(0, .32, -.05, .06, .24, .3, 0x6a8cb0), bx(0, 0, -.85, .7, .08, .25, 0x6a8cb0), bx(-.24, -.15, .3, .3, .05, .16, 0x6a8cb0), bx(.24, -.15, .3, .3, .05, .16, 0x6a8cb0), bx(-.235, .08, .55, .02, .07, .07, 0x111111), bx(.235, .08, .55, .02, .07, .07, 0x111111)] },
  turtle: { name: '거북이', w: .4, h: .4, speed: 1.0, sea: true, count: 5, parts: [bx(0, 0, 0, .75, .3, .8, 0x3f8a3a), bx(0, .19, 0, .55, .12, .6, 0x5aa84f), bx(0, 0, .5, .25, .22, .25, 0x9bd17a), bx(-.45, -.04, .22, .3, .06, .18, 0x9bd17a), bx(.45, -.04, .22, .3, .06, .18, 0x9bd17a), bx(-.38, -.04, -.3, .18, .06, .14, 0x9bd17a), bx(.38, -.04, -.3, .18, .06, .14, 0x9bd17a), ...eyes(.04, .625, .07)] },
  octopus: { name: '문어', w: .3, h: .7, speed: 0.9, sea: true, count: 4, parts: [bx(0, .2, 0, .5, .5, .5, 0xb25bc4), ...eyes(.22, .255, .12, 0xffffff), bx(-.12, .22, .262, .05, .05, .01, 0x111111), bx(.12, .22, .262, .05, .05, .01, 0x111111), bx(-.15, -.25, -.15, .1, .45, .1, 0xa04cb2), bx(.15, -.25, -.15, .1, .45, .1, 0xa04cb2), bx(-.15, -.25, .15, .1, .45, .1, 0xa04cb2), bx(.15, -.25, .15, .1, .45, .1, 0xa04cb2)] },
  squid: { name: '오징어', w: .3, h: .3, speed: 1.4, sea: true, count: 4, parts: [bx(0, 0, .2, .3, .3, .8, 0xf0c8c8), bx(0, 0, .55, .6, .04, .2, 0xf0b0b0), bx(-.08, .06, -.35, .05, .05, .5, 0xe8a0a0), bx(.08, .06, -.35, .05, .05, .5, 0xe8a0a0), bx(-.08, -.06, -.35, .05, .05, .5, 0xe8a0a0), bx(.08, -.06, -.35, .05, .05, .5, 0xe8a0a0), ...seaEyes(0, -.05, .155)] },
  jellyfish: { name: '해파리', w: .3, h: .6, speed: .5, sea: true, count: 6, parts: [bx(0, .1, 0, .5, .3, .5, 0xff9ad5), bx(0, .3, 0, .3, .1, .3, 0xffb8e0), bx(-.15, -.25, -.15, .04, .4, .04, 0xffc8ea), bx(.15, -.25, -.15, .04, .4, .04, 0xffc8ea), bx(-.15, -.3, .15, .04, .5, .04, 0xffc8ea), bx(.15, -.3, .15, .04, .5, .04, 0xffc8ea), bx(0, -.35, 0, .04, .6, .04, 0xffc8ea)] },
  puffer: { name: '복어', w: .25, h: .4, speed: .9, sea: true, count: 4, parts: [bx(0, 0, 0, .4, .4, .45, 0xffe080), bx(0, -.1, 0, .38, .2, .4, 0xffffff), bx(0, .22, 0, .06, .06, .06, 0xc8a040), bx(.22, 0, 0, .06, .06, .06, 0xc8a040), bx(-.22, 0, 0, .06, .06, .06, 0xc8a040), bx(0, .12, -.24, .06, .06, .06, 0xc8a040), bx(0, 0, -.3, .04, .18, .12, 0xffd060), ...seaEyes(.08, .23, .1)] },
  manta: { name: '쥐가오리', w: .7, h: .3, speed: 1.5, sea: true, count: 2, depth: 5, parts: [bx(0, 0, 0, 1.6, .15, .9, 0x2a2a35), bx(0, -.08, 0, 1.4, .02, .8, 0xf0f0f0), bx(-.2, 0, .5, .12, .1, .2, 0x2a2a35), bx(.2, 0, .5, .12, .1, .2, 0x2a2a35), bx(0, 0, -.8, .04, .04, .8, 0x2a2a35), bx(-.12, .08, .3, .04, .04, .02, 0xffffff), bx(.12, .08, .3, .04, .04, .02, 0xffffff)] },
  seahorse: { name: '해마', w: .12, h: .5, speed: .6, sea: true, count: 4, parts: [bx(0, 0, 0, .12, .4, .15, 0xffb030), bx(0, .25, .08, .12, .12, .2, 0xffb030), bx(0, .25, .22, .05, .05, .1, 0xffb030), bx(0, -.28, -.05, .08, .18, .08, 0xff9a20), bx(0, .05, -.1, .03, .2, .06, 0xffd060), ...seaEyes(.28, .12, .065)] },
  bloop: { name: '엘그랜', w: .5, h: .6, speed: .8, sea: true, count: 0, parts: [...MONSTER_PARTS.bloop, ...MONSTER_PARTS.bloopGlow] },
  toothshark: { name: '블룹', w: .35, h: .5, speed: 1.2, sea: true, count: 0, parts: MONSTER_PARTS.toothshark },
  crab: { name: '꽃게', w: .3, h: .3, speed: .6, sea: true, count: 6, floor: true, parts: [bx(0, 0, 0, .5, .18, .35, 0xe0402a), bx(-.32, .02, .25, .15, .12, .15, 0xe0402a), bx(.32, .02, .25, .15, .12, .15, 0xe0402a), bx(-.3, -.08, 0, .2, .04, .3, 0xc83020), bx(.3, -.08, 0, .2, .04, .3, 0xc83020), bx(-.08, .14, .15, .04, .1, .04, 0x111111), bx(.08, .14, .15, .04, .1, .04, 0x111111)] },
};
function seaEyes(y, z, x) { return [bx(-x, y, z, .02, .05, .05, 0x111111), bx(x, y, z, .02, .05, .05, 0x111111)]; }
const geoCache = {};
const mobs = [];
const hitBox = new THREE.Box3();
class Mob {
  constructor(type, x, y, z) {
    const M = MOB[type]; this.type = type; this.M = M;
    this.pos = new V3(x, y, z); this.vel = new V3(); this.yaw = rand() * Math.PI * 2;
    this.w = M.w; this.h = M.h; this.hp = M.hp || 1; this.timer = rand() * 3; this.walking = false; this.hurtT = 0;
    this.onGround = false; this.inWater = false; this.hop = 0; this.attackT = 0; this.sheared = 0; this.burn = 0; this.angry = 0; this.fireT = this.fireTick = this.iceT = this.loot = 0;
    this.mat = M.hostile ? matMob.clone() : matMob;
    if (M.hostile) tinted.push(this.mat);
    this.mesh = new THREE.Group(); this.mesh.add(new THREE.Mesh(mobGeo(type), this.mat));
    if (M.extra) { if (!geoCache[type + 'x']) geoCache[type + 'x'] = geoFrom(M.extra); this.wool = new THREE.Mesh(geoCache[type + 'x'], matMob); this.mesh.add(this.wool); }
    this.target = null;
    this.mesh.position.copy(this.pos);
    scene.add(this.mesh); mobs.push(this);
  }
  remove() { scene.remove(this.mesh); const i = mobs.indexOf(this); if (i >= 0) mobs.splice(i, 1); if (this.mat !== matMob) { tinted.splice(tinted.indexOf(this.mat), 1); this.mat.dispose(); } }
  center() { return new V3(this.pos.x, this.pos.y + (this.M.sea ? 0 : this.h / 2), this.pos.z); }
  update(dt, t) {
    const M = this.M;
    const far = Math.abs(this.pos.x - player.pos.x) > 70 || Math.abs(this.pos.z - player.pos.z) > 70;
    this.mesh.visible = !far; if (far && !M.hostile) return;
    if (this.hurtT > 0) { this.hurtT -= dt; this.mat.color.setRGB(1, .3, .3); }
    if (M.sea) return this.updateSea(dt, t);
    if (this.fireT > 0) { // on fire: loses half a heart twice a second
      this.fireT -= dt; this.fireTick -= dt;
      if (rand() < dt * 22) burst(this.pos.x, this.pos.y + rand() * this.h, this.pos.z, rand() < .5 ? 0xff7a1e : 0xffd040, 1, .5, .2, 2.5, -1, .5);
      if (this.fireTick <= 0) { this.fireTick = .5; this.hp -= .5; if (this.hp <= 0) { beatZombie(this, this.loot); return; } }
    }
    if (this.iceT > 0 && isNight()) { // frozen stiff: no steps, no bites, and the fuse of a 크립펑펑이 waits too
      this.iceT -= dt; if (this.hurtT <= 0) this.mat.color.setRGB(.55, .95, 1.7);
      if (this.iceT <= 0) burst(this.pos.x, this.pos.y + 1, this.pos.z, 0xd8f0ff, 10, 2, .14, 2);
      physics(this, dt); this.vel.x *= Math.pow(.02, dt); this.vel.z *= Math.pow(.02, dt);
      this.mesh.position.copy(this.pos); return;
    }
    let speed = 0;
    if (M.hostile) {
      const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
      if (!isNight() && !(this.fuse > 0)) { this.burn += dt; if (this.burn > 1 + (this.id || 0)) { poof(this, 0xffa040); this.remove(); return; } }
      if (this.type === 'creep') {
        if (this.fuse > 0) { // lit: stand still, blink, then boom after 2 seconds
          this.fuse -= dt;
          const on = Math.sin(this.fuse * (this.fuse < .7 ? 40 : 18)) > 0;
          this.mat.color.setScalar(on ? 2.2 : 1); this.mesh.scale.setScalar(1 + (2 - this.fuse) * .08);
          if (rand() < dt * 10) { sfx.fuse(); burst(this.pos.x, this.pos.y + 1.85, this.pos.z, 0xffd040, 1, .5, .07, 2, 3, .4); }
          if (dist > 6) { this.fuse = 0; this.mesh.scale.setScalar(1); } // you ran away in time
          else if (this.fuse <= 0) { creepBoom(this); return; }
        } else if (!player.dead && dist < 28) {
          this.yaw = Math.atan2(dx, dz); speed = dist > 1.8 ? M.speed : 0;
          if (dist < 2.4 && Math.abs(player.pos.y - this.pos.y) < 2) {
            this.fuse = 2; speed = 0; toast('크립펑펑이가 펑 하려고 해요! 얼른 도망가요! 💥', 1800); tone(900, .4, 'square', .06, 300);
          }
        } else { this.wander(dt); speed = this.walking ? M.speed * .6 : 0; }
        if (this.fuse > 0) speed = 0;
      } else if (!player.dead && dist < 28) {
        this.yaw = Math.atan2(dx, dz); speed = dist > 1.1 ? M.speed : 0;
        this.attackT -= dt;
        if (dist < 1.3 && Math.abs(player.pos.y - this.pos.y) < 1.6 && this.attackT <= 0) {
          this.attackT = 1.4; hurtPlayer(1); player.vel.x += dx / (dist || 1) * 7; player.vel.z += dz / (dist || 1) * 7; player.vel.y = 4;
        }
        if (rand() < dt * 0.15) sfx.groan();
      } else { this.wander(dt); speed = this.walking ? M.speed * .6 : 0; }
    } else {
      this.wander(dt); speed = this.walking ? M.speed : 0;
      if (this.sheared > 0) { this.sheared -= dt; if (this.sheared <= 0 && this.wool) this.wool.visible = true; }
      if (speed) {
        const ax = Math.floor(this.pos.x + Math.sin(this.yaw) * .9), az = Math.floor(this.pos.z + Math.cos(this.yaw) * .9), ay = Math.floor(this.pos.y);
        if (get(ax, ay, az) === B.water || get(ax, ay - 1, az) === B.water || (get(ax, ay - 1, az) === 0 && get(ax, ay - 2, az) === 0)) { this.yaw += Math.PI * (0.6 + rand() * 0.8); speed = 0; }
      }
    }
    const wx = Math.sin(this.yaw) * speed, wz = Math.cos(this.yaw) * speed;
    const k = 1 - Math.pow(0.02, dt);
    this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k;
    if (this.inWater && this.vel.y < 2) this.vel.y += 14 * dt;
    const hit = physics(this, dt);
    if (hit && speed) tryAutoJump(this, wx, wz);
    this.hop = speed ? this.hop + dt * 10 : 0;
    this.mesh.position.set(this.pos.x, this.pos.y + Math.abs(Math.sin(this.hop)) * 0.07, this.pos.z);
    this.mesh.rotation.y = this.yaw;
  }
  wander(dt) {
    this.timer -= dt;
    if (this.timer <= 0) { this.walking = rand() < 0.6; this.timer = 1.5 + rand() * 3; if (this.walking) this.yaw = rand() * Math.PI * 2; }
  }
  updateSea(dt, t) {
    let sp = this.M.speed;
    if (this.M.bite && !this.pet && !player.dead) {
      const pc = _p.set(player.pos.x, player.pos.y + .8, player.pos.z), dist = this.pos.distanceTo(pc);
      this.attackT -= dt;
      if (!player.inWater) this.angry = 0; // out of the water: it calms down
      else if (dist < 1.2) this.angry = 1;  // you bumped into it: now it chases you until you leave the water
      if (player.inWater && dist < 10 && this.angry > 0) {
        this.target = pc.clone(); this.timer = 0.5; sp *= 1.1;
        if (dist < 1.6 && this.attackT <= 0) {
          this.attackT = 2; hurtPlayer(1); toast(this.M.name + '가 물었어요! 얼른 나가요! 🦈', 1500);
          const k = pc.clone().sub(this.pos).normalize(); player.vel.x += k.x * 6; player.vel.z += k.z * 6; player.vel.y = 3;
        }
      }
    }
    if (!this.target || this.timer <= 0 || this.pos.distanceTo(this.target) < 0.5) { this.pickSeaTarget(); this.timer = 4 + rand() * 4; }
    this.timer -= dt;
    const d = this.target.clone().sub(this.pos); const l = d.length() || 1;
    const nx = this.pos.x + d.x / l * sp * dt, ny = this.pos.y + d.y / l * sp * dt, nz = this.pos.z + d.z / l * sp * dt;
    if (get(Math.floor(nx), Math.floor(ny), Math.floor(nz)) === B.water) { this.pos.set(nx, ny, nz); this.yaw = Math.atan2(d.x, d.z); }
    else this.timer = 0;
    this.mesh.position.set(this.pos.x, this.pos.y + Math.sin(t * 2 + this.pos.x) * 0.05, this.pos.z);
    this.mesh.rotation.y = this.yaw + (this.type === 'octopus' ? Math.sin(t) * .2 : 0);
  }
  pickSeaTarget() {
    const r = this.pet ? 4 : 16;
    if (this.leader && mobs.includes(this.leader) && rand() < .8) { // schools follow their leader
      const L = this.leader.pos; const x = L.x + (rand() - .5) * 2, y = L.y + (rand() - .5), z = L.z + (rand() - .5) * 2;
      if (get(Math.floor(x), Math.floor(y), Math.floor(z)) === B.water) { this.target = new V3(x, y, z); return; }
    }
    for (let i = 0; i < 12; i++) {
      const x = this.pos.x + (rand() - .5) * r, z = this.pos.z + (rand() - .5) * r;
      let y = this.pos.y + (rand() - .5) * 4;
      if (this.M.floor) { let fy = Math.floor(this.pos.y); const X = Math.floor(x), Z = Math.floor(z); while (fy > 0 && get(X, fy - 1, Z) === B.water) fy--; y = fy + .2; }
      if (get(Math.floor(x), Math.floor(y), Math.floor(z)) === B.water && (this.pet || this.M.floor || get(Math.floor(x), Math.floor(y + 1), Math.floor(z)) === B.water)) { this.target = new V3(x, y, z); return; }
    }
    this.target = this.pos.clone();
  }
}
function poof(m, col) { const c = m.center(); burst(c.x, c.y, c.z, col, 18, 2.5, .2, 3, 4, .9); }
function spawnLand(type) {
  const M = MOB[type];
  for (let i = 0; i < 200; i++) {
    const x = (8 + rand() * (W - 16)) | 0, z = (8 + rand() * (D - 16)) | 0;
    if (M.zones && !M.zones.includes(zoneMap[z * W + x])) continue;
    const y = groundY(x, z);
    if (y > SEA && !isSolid(get(x, y + 1, z)) && !isSolid(get(x, y + 2, z))) return new Mob(type, x + .5, y + 1, z + .5);
  }
}
function spawnSea(type, awayFromPlayer) {
  const M = MOB[type], need = M.depth || 4;
  for (let i = 0; i < 120; i++) {
    const x = (rand() * W) | 0, z = (rand() * D) | 0;
    if (awayFromPlayer && Math.hypot(x - player.pos.x, z - player.pos.z) < 40) continue;
    let y = SEA; while (y > 0 && get(x, y, z) === B.water) y--;
    if (SEA - y < need) continue;
    const m = new Mob(type, x + .5, M.floor ? y + 1.2 : y + 1.5 + rand() * (SEA - y - 3), z + .5);
    if (M.school) for (let k = 1; k < M.school; k++) { const f = new Mob(type, m.pos.x + rand() - .5, m.pos.y + rand() * .5, m.pos.z + rand() - .5); f.leader = m; }
    return m;
  }
}
const SEA_TYPES = Object.keys(MOB).filter(k => MOB[k].sea);
function spawnAnimals() {
  for (const k in MOB) { const M = MOB[k]; if (!M.count) continue; const n = M.school ? M.count / M.school : M.count; for (let i = 0; i < n; i++) (M.sea ? spawnSea : spawnLand)(k); }
}
let seaTimer = 20;
function updateSeaRespawn(dt) {
  seaTimer -= dt; if (seaTimer > 0) return; seaTimer = 15;
  for (const k of SEA_TYPES) {
    const M = MOB[k], have = mobs.filter(m => m.type === k && !m.pet).length;
    if (have < M.count * .6) { spawnSea(k, true); return; }
  }
}
// ================================================================ SEA MONSTERS (giant, only to watch from the shore)
// They swim just outside the island. Swim near them and they come to bite (3-4 hearts). Only Bloop can be caught, 1 in 50.
const matMonster = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true }); tinted.push(matMonster);
const matGlowSpots = new THREE.MeshBasicMaterial({ vertexColors: true }); // never dimmed: glows at night
function geoTiled(list, tile) { const mb = new MB(); for (const p of list) mb.box(p[0], p[1], p[2], p[3], p[4], p[5], p[6], tile); return mb.geometry(); }
const MONSTERS = [
  { type: 'toothshark', name: '블룹', scale: 21, tile: T.gravel, side: 'south', phase: 0, radius: .25, catchable: true },
  { type: 'spearmonster', name: '메가 손괴물', scale: 25, tile: T.logside, side: 'north', phase: Math.PI, radius: .2 },
  { type: 'bloop', name: '엘그랜', scale: 28, tile: T.gravel, side: 'east', phase: 0, radius: .48 },
];
const PATROL = { east: { cx: W + 30, cz: 128, rx: 12, rz: 75 }, south: { cx: 250, cz: OD + 32, rx: 38, rz: 12 }, north: { cx: 190, cz: -30, rx: 70, rz: 12 } };
const monsters = [];
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b); }; // 이/가, 은/는
function initMonsters() {
  for (const m of monsters) scene.remove(m.mesh);
  monsters.length = 0;
  for (const def of MONSTERS) addMonster(def);
  addDeep();
  addSiren();
}
function addMonster(def) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geoTiled(MONSTER_PARTS[def.type], def.tile), matMonster));
  if (def.type === 'bloop') g.add(new THREE.Mesh(geoTiled(MONSTER_PARTS.bloopGlow, T.smooth), matGlowSpots));
  g.scale.setScalar(def.scale); scene.add(g);
  const P = PATROL[def.side], th = def.phase + rand();
  const m = { def, mesh: g, th, yaw: 0, head: new V3(P.cx + Math.cos(th) * P.rx, SEA, P.cz + Math.sin(th) * P.rz), hunting: false, angry: 0, biteT: 0, tapT: 0, half: 1.2 * def.scale, gone: 0 };
  m.yaw = Math.atan2(-Math.sin(th) * P.rx, Math.cos(th) * P.rz); // swim along the patrol loop
  monsters.push(m); placeMonster(m, 0); return m;
}
function placeMonster(m, t) {
  const f = new V3(Math.sin(m.yaw), 0, Math.cos(m.yaw));
  const y = m.hunting ? SEA - 1.5 : SEA - 2.5 + Math.sin(t * .2 + m.def.phase) * 3;
  m.mesh.position.set(m.head.x - f.x * m.half, y, m.head.z - f.z * m.half);
  m.mesh.rotation.y = m.yaw;
}
function clampHead(m) {
  if (m.def.side === 'east') { m.head.x = Math.max(m.head.x, W - 10); m.head.z = clamp(m.head.z, 20, OD - 20); }
  else if (m.def.side === 'north') { m.head.z = Math.min(m.head.z, 4); m.head.x = clamp(m.head.x, 120, W + 40); }
  else { m.head.z = clamp(m.head.z, OD - 10, OD + 66); m.head.x = clamp(m.head.x, 205, W + 40); }
}
const _seg = new V3();
function distToMonster(m, p) { // distance from point p to the monster's body line
  const f = new V3(Math.sin(m.yaw), 0, Math.cos(m.yaw)), tail = m.head.clone().addScaledVector(f, -2 * m.half);
  const ab = m.head.clone().sub(tail), t = clamp(_seg.copy(p).sub(tail).dot(ab) / ab.lengthSq(), 0, 1);
  return _seg.copy(tail).addScaledVector(ab, t).setY(m.mesh.position.y).distanceTo(p);
}
function updateMonsters(dt, t) {
  for (const m of monsters) {
    if (m.def.siren) { updateSiren(m, dt, t); continue; }
    if (m.def.deep) { updateDeep(m, dt, t); continue; }
    if (m.gone > 0) { m.gone -= dt; if (m.gone <= 0) { m.mesh.visible = true; } else continue; }
    const P = PATROL[m.def.side], pp = player.pos;
    const near = m.def.side === 'east' ? pp.x > W - 35 && pp.z < OD + 10 : m.def.side === 'north' ? pp.z < 35 : pp.z > OD - 35 && pp.z < OD + 95;
    const wet = player.inWater || pp.y < SEA + 1.5;
    const dHead = Math.hypot(pp.x - m.head.x, pp.z - m.head.z);
    const wasHunting = m.hunting;
    if (player.dead || (!player.inWater && player.onGround)) m.angry = 0; // standing on land: it calms down
    m.hunting = !player.dead && m.angry > 0 && near && wet && dHead < 90 && !inDeep(pp);
    if (m.hunting && !wasHunting) { toast('⚠️ 거대한 ' + josa(m.def.name, '이', '가') + ' 다가와요! 땅으로 도망가요!', 2500); tone(55, 1.4, 'sawtooth', .12, 40); shake = Math.max(shake, .15); }
    let tx, tz;
    if (m.hunting) { tx = pp.x; tz = pp.z; }
    else { m.th += dt * 5 / ((P.rx + P.rz) / 2); tx = P.cx + Math.cos(m.th + .35) * P.rx; tz = P.cz + Math.sin(m.th + .35) * P.rz; }
    const want = Math.atan2(tx - m.head.x, tz - m.head.z); let dy = want - m.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    m.yaw += clamp(dy, -1, 1) * dt * (m.hunting ? 1.4 : .7);
    const sp = m.hunting ? 9 : 5;
    m.head.x += Math.sin(m.yaw) * sp * dt; m.head.z += Math.cos(m.yaw) * sp * dt;
    clampHead(m); placeMonster(m, t);
    m.biteT -= dt; m.tapT -= dt;
    if (!player.dead && m.biteT <= 0 && m.hunting) { // only bites when you made it angry
      const pc = new V3(pp.x, pp.y + .8, pp.z);
      if (distToMonster(m, pc) < m.def.radius * m.def.scale + 2.5) {
        m.biteT = 4; player.invul = 0; hurtPlayer(rand() < .5 ? 3 : 4); sfx.boom();
        toast(m.def.name + '에게 물렸어요! 💥 얼른 땅으로!', 2200);
        const k = new V3(127.5 - pp.x, 0, 127.5 - pp.z).normalize(); player.vel.x = k.x * 12; player.vel.z = k.z * 12; player.vel.y = 7;
        burst(pc.x, pc.y, pc.z, 0x9ad8ff, 30, 6, .3, 6, 8, 1);
      }
    }
  }
}
// ================================================================ DEEP SEA: 전구 달팽이 (designed by 현동)
// A snail with a toothy spiral shell, a many-eyed head and light-bulb tentacles. It sits at the bottom of the deep hole
// and never chases you. Touch it (or poke it) and it zaps you with electricity: 3 hearts.
const DEEP_NAME = '전구 달팽이', DEEP_SCALE = 3.2, DEEP_HEAD_Y = 2.05;
const DP = (function () {
  const body = [], deco = [], head = [], hdeco = [], bulbs = [], bulbAt = [];
  const BR = 0x6a5030, CREAM = 0xd9c48a, TOOTH = 0xf0e6c8;
  // little legs all around under the shell
  body.push(bx(0, .2, 0, 1.9, .4, 1.4, 0x4e3c22));
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, l = i % 2 ? .42 : .3; deco.push(bx(Math.cos(a) * 1.05, l / 2, Math.sin(a) * .8, .08, l, .08, CREAM)); }
  // the shell
  body.push(bx(0, .62, 0, 2.3, .46, 1.7, 0x8a6a3a), bx(0, .98, 0, 2.0, .3, 1.5, 0x80603a), bx(0, 1.2, 0, 1.5, .18, 1.2, 0x7a5a34), bx(0, 1.33, 0, .9, .1, .8, 0x725232));
  // big spiral with a toothy mouth on the front
  deco.push(bx(-.25, .7, .86, 1.2, .56, .02, 0x5a3e1e), bx(-.25, .7, .875, .94, .4, .02, 0xb08a4a), bx(-.25, .7, .89, .68, .26, .02, 0x5a3e1e), bx(-.25, .7, .905, .44, .13, .02, 0x1a0a08));
  rowX(-.43, -.07, .072, x => deco.push(bx(x, .745, .915, .035, .045, .01, TOOTH), bx(x + .036, .655, .915, .035, .045, .01, TOOTH)));
  rowX(-.82, .32, .082, x => deco.push(bx(x, .38, .875, .045, .09, .03, TOOTH)));
  rowX(-.45, .25, .1, x => deco.push(bx(x, 1.19 + (Math.round(x * 10 + 10) % 2 ? .05 : 0), .61, .06, .1, .02, 0x3a2810))); // zigzag
  deco.push(bx(.72, .62, .86, .24, .32, .02, 0x4a3218), bx(.72, .62, .875, .15, .22, .02, 0x2a1a0a), bx(.72, .62, .885, .02, .22, .01, 0x4a3218)); // little door
  for (const k of [-1, 1]) deco.push(bx(k * 1.16, .66, 0, .02, .44, .9, 0x5a3e1e), bx(k * 1.175, .66, 0, .02, .28, .56, 0xb08a4a), bx(k * 1.19, .66, 0, .02, .12, .24, 0x5a3e1e));
  // tail with a claw box and two eye stalks
  body.push(bx(1.4, .45, .15, .5, .13, .13, BR), bx(1.8, .42, .15, .4, .11, .11, BR), bx(2.1, .42, .15, .3, .26, .26, 0x7a6040));
  deco.push(bx(2.3, .33, .23, .14, .05, .05, CREAM), bx(2.3, .33, .07, .14, .05, .05, CREAM));
  for (const sx of [2.02, 2.2]) { body.push(bx(sx, 1.15, .15, .05, 1.2, .05, BR)); deco.push(bx(sx, 1.86, .15, .15, .24, .09, 0xf4f0e0), bx(sx, 1.86, .2, .03, .15, .01, 0x1a1a1a)); }
  deco.push(bx(-1.4, .3, .55, .5, .035, .035, BR), bx(-1.35, .42, .68, .4, .035, .035, BR)); // whiskers
  body.push(bx(0, 1.5, .05, .12, .3, .12, BR)); // neck
  // the head (its own group so it can sway), lots of eyes around a glowing square
  head.push(bx(0, 0, 0, 1.25, 1.05, .85, 0x6e5a36), bx(0, 0, 0, 1.05, 1.25, .75, 0x6a5634), bx(0, 0, 0, 1.4, .8, .7, 0x6a5634));
  bulbs.push(bx(0, 0, .44, .34, .34, .02, 0xffd84a)); hdeco.push(bx(0, 0, .455, .2, .2, .02, 0x201408));
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, x = Math.cos(a) * .44, y = Math.sin(a) * .36;
    hdeco.push(bx(x, y, .432, .19, .19, .02, 0x4a3820), bx(x, y, .445, .15, .15, .02, 0xf2eedc), bx(x, y, .462, .07, .07, .01, 0x1a1a1a));
  }
  for (const x of [-.35, -.1, .15, .38]) hdeco.push(bx(x, -.7, .15, .04, .3, .04, BR));
  // tentacles that end in light bulbs
  const TENT = [[0, .6, 0, 0, 1.25, .05, .3], [-.3, .5, 0, -.75, 1.05, 0, .22], [.3, .5, 0, .7, 1.05, 0, .22], [-.62, .2, 0, -1.5, .5, .1, .28], [.62, .2, 0, 1.45, .45, .1, .28],
    [-.5, .4, -.1, -1.2, .95, -.25, .2], [.5, .4, -.1, 1.15, .9, -.25, .22], [-.62, -.2, 0, -1.35, -.3, .15, .22], [.62, -.2, 0, 1.35, -.35, .15, .2],
    [-.45, -.45, .1, -.95, -.65, .35, .2], [.45, -.45, .1, .95, -.65, .35, .22], [0, .45, -.35, .1, .95, -.9, .2]];
  for (const [sx, sy, sz, ex, ey, ez, sz2] of TENT) {
    for (let k = 1; k <= 6; k++) { const t = k / 7; head.push(bx(sx + (ex - sx) * t, sy + (ey - sy) * t + Math.sin(Math.PI * t) * .22, sz + (ez - sz) * t, .08, .08, .08, BR)); }
    hdeco.push(bx(ex, ey - sz2 * .62, ez, sz2 * .55, sz2 * .3, sz2 * .55, 0xb89a50));
    bulbs.push(bx(ex, ey + .05, ez, sz2, sz2 * 1.1, sz2, 0xffe066)); bulbAt.push([ex, ey + .05, ez, sz2]);
  }
  return { body, deco, head, hdeco, bulbs, bulbAt };
})();
const matBulb = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); // shines through the dark water
const DEEP_BOXES = [[-1.2, 0, -.9, 1.2, 1.4, .9], [-.75, 1.4, -.5, .75, 2.65, .5], [1.15, .25, -.05, 2.3, 2.0, .3]];
const _dl = new V3(), _dp = new V3();
function addDeep() {
  const g = new THREE.Group(), hg = new THREE.Group();
  g.add(new THREE.Mesh(geoTiled(DP.body, T.gravel), matMonster), new THREE.Mesh(geoTiled(DP.deco, T.smooth), matMonster));
  hg.position.y = DEEP_HEAD_Y;
  hg.add(new THREE.Mesh(geoTiled(DP.head, T.gravel), matMonster), new THREE.Mesh(geoTiled(DP.hdeco, T.smooth), matMonster), new THREE.Mesh(geoTiled(DP.bulbs, T.smooth), matBulb));
  const glowMat = new THREE.SpriteMaterial({ map: haloTex, color: 0xfff0a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: .5 });
  for (const [x, y, z, sz] of DP.bulbAt) { const sp = new THREE.Sprite(glowMat); sp.position.set(x, y, z); sp.scale.setScalar(sz * 3.2); sp.raycast = () => { }; sp.renderOrder = 4; hg.add(sp); }
  g.add(hg); g.scale.setScalar(DEEP_SCALE); scene.add(g);
  const m = { def: { type: 'bulbsnail', name: DEEP_NAME, deep: true }, mesh: g, headG: hg, glowMat, gone: 0, zapT: 0, tapT: 0, flashT: 0, seen: false, yaw: -Math.PI / 2 };
  monsters.push(m); placeDeep(m, 0); return m;
}
function placeDeep(m, t) { // creeps very slowly back and forth on the floor, facing the island
  m.mesh.position.set(DEEP.x, 2, DEEP.z - 2 + Math.sin(t * .03) * 3);
  m.mesh.rotation.y = m.yaw = -Math.PI / 2 + Math.sin(t * .05) * .2;
  m.headG.rotation.z = Math.sin(t * .5) * .06; m.headG.rotation.x = Math.sin(t * .37) * .04; m.headG.position.y = DEEP_HEAD_Y + Math.sin(t * .8) * .04;
  m.mesh.updateMatrixWorld(true);
}
function deepDist(m, p) { // world distance from p to the snail's body or bulbs
  _dl.copy(p); m.mesh.worldToLocal(_dl);
  let best = 1e9;
  for (const b of DEEP_BOXES) best = Math.min(best, Math.hypot(Math.max(b[0] - _dl.x, 0, _dl.x - b[3]), Math.max(b[1] - _dl.y, 0, _dl.y - b[4]), Math.max(b[2] - _dl.z, 0, _dl.z - b[5])));
  for (const [x, y, z] of DP.bulbAt) best = Math.min(best, Math.hypot(_dl.x - x, _dl.y - y - DEEP_HEAD_Y, _dl.z - z) - .2);
  return Math.max(0, best) * DEEP_SCALE;
}
function shockPlayer(m, msg) {
  m.zapT = 2.5; m.flashT = .6; player.invul = 0; hurtPlayer(3); sfx.shock(); shake = Math.max(shake, .4);
  toast(msg, 2200);
  const pp = player.pos, c = m.mesh.position, k = new V3(pp.x - c.x, 0, pp.z - c.z);
  if (k.lengthSq() < .01) k.set(-1, 0, 0);
  k.normalize(); player.vel.x = k.x * 10; player.vel.z = k.z * 10; player.vel.y = 6;
  const from = m.headG.getWorldPosition(new V3()), to = new V3(pp.x, pp.y + 1, pp.z); // sparks from the head to you
  for (let i = 0; i <= 10; i++) { const q = from.clone().lerp(to, i / 10); burst(q.x + (rand() - .5) * .8, q.y + (rand() - .5) * .8, q.z + (rand() - .5) * .8, i % 2 ? 0x9fe8ff : 0xfff060, 3, 1.5, .18, 1, 0, .45); }
}
function updateDeep(m, dt, t) {
  placeDeep(m, t);
  m.zapT -= dt; m.tapT -= dt; m.flashT -= dt;
  const zap = m.flashT > 0;
  matBulb.color.setScalar(zap ? (Math.sin(t * 60) > 0 ? 1.8 : .4) : .85 + Math.sin(t * 3) * .1 + Math.sin(t * 13.7) * .05);
  m.glowMat.opacity = zap ? .95 : .45 + Math.sin(t * 2.3) * .08;
  m.glowMat.color.set(zap ? 0x9fe8ff : 0xfff0a0);
  if (player.dead) return;
  const pp = player.pos, d = Math.hypot(pp.x - m.mesh.position.x, pp.z - m.mesh.position.z);
  if (!m.seen && d < 22 && pp.y < SEA + 1.5) { m.seen = true; toast('💡 깊은 바다에 ' + josa(DEEP_NAME, '이', '가') + ' 살아요! 만지면 찌릿 ⚡ 구경만 해요', 3200); }
  if (m.zapT > 0 || d > 14) return;
  const touch = Math.min(deepDist(m, _dp.set(pp.x, pp.y + .2, pp.z)), deepDist(m, _dp.set(pp.x, pp.y + .9, pp.z)), deepDist(m, _dp.set(pp.x, pp.y + 1.6, pp.z)));
  if (touch < .5) shockPlayer(m, '찌릿! ' + josa(DEEP_NAME, '을', '를') + ' 만지면 전기가 나와요! ⚡');
}
function monsterHit(ray, maxT) { // nearest giant the ray touches
  let best = null, bt = maxT;
  for (const m of monsters) {
    if (m.gone > 0) continue;
    const hits = raycaster.intersectObject(m.mesh, true);
    if (hits.length && hits[0].distance < bt) { bt = hits[0].distance; best = m; }
  }
  return best ? { mon: best, t: bt } : null;
}
function tapMonster(m) {
  if (m.def.siren) return tapSiren(m);
  if (m.def.deep) { // poking it with your hand counts as touching
    if (m.tapT > 0) return;
    m.tapT = .6;
    const pp = player.pos;
    if (m.zapT <= 0 && deepDist(m, _dp.set(pp.x, pp.y + 1.2, pp.z)) < 4.5) shockPlayer(m, '찌릿! ' + josa(DEEP_NAME, '을', '를') + ' 손으로 만지면 전기가 나와요! ⚡');
    else { toast(josa(DEEP_NAME, '은', '는') + ' 잡을 수 없어요! 만지면 찌릿 ⚡ 멀리서 구경해요 👀', 2000); tone(1400, .15, 'square', .04, 900); }
    return;
  }
  if (!m.def.catchable) {
    if (m.tapT > 0) return;
    m.tapT = .8; m.angry = 1;
    toast(josa(m.def.name, '은', '는') + ' 너무 커서 잡을 수 없어요! 건드려서 화났어요 😠 땅으로 도망가요!', 2200); tone(70, .8, 'sawtooth', .08, 50); return;
  }
  if (m.tapT > 0) return;
  m.tapT = .8;
  if (rand() < 1 / 50) {
    addItem(ANIMAL_ID[m.def.type]); sfx.craft(); sfx.splash();
    const c = m.mesh.position; burst(c.x, SEA + 2, c.z, 0xe8f6ff, 60, 10, .6, 10, 6, 1.6);
    toast('🎉 우와! ' + josa(m.def.name, '을', '를') + ' 잡았어요!! 가방 동물 칸을 봐요', 3500);
    m.mesh.visible = false; m.gone = 180; m.hunting = false;
  } else { sfx.splash(); m.angry = 1; toast(josa(m.def.name, '이', '가') + ' 휙 피했어요! 🦈 화났어요! (50번에 1번 잡혀요)', 1300); }
}

// ================================================================ CITY GIANT: 왱왱이
// A thin rusty giant made of old street junk: bony legs, a rib cage full of hanging cables, very long arms,
// and one big toothy loudspeaker for a face, with a red and a blue warning lamp on stalks for eyes.
// It visits the city now and then, strolls along the roads and knocks holes in the towers (they are repaired every morning).
// It never touches you unless you hit it first.
const SIREN_NAME = '왱왱이', SIREN_HP = 20;
const smatRed = new THREE.MeshBasicMaterial({ vertexColors: true }), smatBlue = new THREE.MeshBasicMaterial({ vertexColors: true });
const matSiren = new THREE.MeshBasicMaterial({ vertexColors: true }); tinted.push(matSiren);
function sirenModel() {
  const g = new THREE.Group(), part = (list, mat, x, y, z, parent = g) => { const p = new THREE.Group(); p.position.set(x, y, z); p.add(new THREE.Mesh(geoFrom(list), mat)); parent.add(p); return p; };
  const RUST = [0x8a5a40, 0x7c4e38, 0x966548, 0x6f4532, 0x9c6e52, 0x84543a], DK = 0x4a2c22, K = 0x1f2428, IRON = 0x6a6460, BONE = 0xf0e2c4;
  let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, col = () => RUST[(rnd() * RUST.length) | 0];
  // a bone: its long side is cut into short pieces of slightly different rust, two strips wide
  const bone = (x, y, z, w, h, d) => {
    const o = [], up = h >= w, L = up ? h : w, n = Math.max(1, Math.round(L / .34));
    for (let i = 0; i < n; i++) {
      const c = -L / 2 + L * (i + .5) / n;
      for (const k of [-1, 1]) o.push(up ? bx(x + k * w / 4, y + c, z, w / 2, L / n, d, col()) : bx(x + c, y + k * h / 4, z, L / n, h / 2, d, col()));
    }
    return o;
  };
  const cable = pts => { const o = []; for (let i = 1; i < pts.length; i++) { const [a, b, c] = pts[i - 1], [d, e, f] = pts[i], n = Math.ceil(Math.hypot(d - a, e - b, f - c) / .13); for (let j = 0; j <= n; j++) { const t = j / n; o.push(bx(a + (d - a) * t, b + (e - b) * t, c + (f - c) * t, .1, .15, .1, K)); } } return o; };
  const leg = () => [...bone(0, -1, 0, .44, 2, .46), bx(0, -2.05, .03, .52, .34, .56, DK), ...bone(0, -3.05, 0, .36, 1.8, .38), bx(0, -2.95, .2, .1, 1.3, .06, DK),
    ...bone(0, -4.05, .18, .56, .3, .9), ...[-.2, 0, .2].flatMap(x => [bx(x, -4.12, .74, .14, .16, .3, col()), bx(x, -4.16, .92, .1, .08, .1, DK)])];
  const legs = [part(leg(), matSiren, -.5, 4.2, 0), part(leg(), matSiren, .5, 4.2, 0)];
  const ribs = []; // hoops around a dark hollow, narrower towards the belly
  for (let i = 0; i < 6; i++) {
    const w = 1.95 - i * .13, y = 2.75 - i * .27;
    for (const k of [-1, 1]) ribs.push(...bone(k * (w / 4 + .06), y - .03, .44, w / 2 - .12, .14, .14), bx(k * w / 2, y, 0, .14, .14, .94, col()), ...bone(k * (w / 4 + .04), y + .04, -.44, w / 2 - .08, .14, .14));
  }
  part([...bone(0, .05, 0, 1.45, .4, .7), bx(-.62, .32, 0, .3, .3, .55, col()), bx(.62, .32, 0, .3, .3, .55, col()), // hips
    ...bone(0, 1.7, -.34, .3, 3, .28), ...bone(0, 2.1, .46, .24, 1.5, .16), ...ribs, bx(0, 2.1, -.05, 1.1, 1.5, .5, 0x2a1a16),
    ...bone(0, 3.05, 0, 2.5, .3, .8), ...bone(0, 3.3, -.05, 1.1, .24, .6),
    ...cable([[-.3, 1.5, .3], [-.42, .95, .36], [-.12, .6, .34], [-.25, .25, .38]]), ...cable([[.3, 1.4, .3], [.2, .9, .42], [.42, .5, .36], [.3, .2, .38]]), ...cable([[.1, 1.4, .1], [0, .8, .25], [.1, .3, .3]]),
    ...cable([[-.5, 3, -.5], [-.35, 2.2, -.62], [-.5, 1.4, -.55], [-.2, .5, -.45]])], matSiren, 0, 4.2, 0);
  const arm = k => [bx(0, 0, 0, .52, .5, .56, DK), ...bone(0, -1, 0, .34, 1.7, .36), bx(0, -1.95, 0, .42, .32, .46, DK), ...bone(0, -3, .04, .3, 1.9, .32), bx(k * .16, -2.9, .04, .06, 1.3, .1, K),
    ...bone(0, -4.12, .06, .3, .44, .52), ...[-.2, -.02, .16].flatMap(z => [bx(0, -4.55, z + .08, .13, .5, .12, col()), bx(-k * .07, -4.95, z + .12, .11, .36, .1, col()), bx(-k * .12, -5.16, z + .14, .08, .12, .08, DK)]),
    bx(-k * .2, -4.4, .32, .12, .42, .12, col())];
  const arms = [part(arm(-1), matSiren, -1.42, 7.2, 0), part(arm(1), matSiren, 1.42, 7.2, 0)];
  // head: neck pipe, a horn that widens to the front in square steps, and the mouth inside it
  const horn = [[-.35, .5, IRON], [-.08, .72, RUST[1]], [.18, .98, RUST[0]], [.44, 1.28, RUST[2]], [.7, 1.6, RUST[1]]].map(([z, w, c]) => bx(0, .95, z, w, w * .86, .28, c));
  const rim = [bx(0, 1.72, .92, 1.86, .16, .2, IRON), bx(0, .18, .92, 1.86, .16, .2, IRON), bx(-.86, .95, .92, .16, 1.42, .2, IRON), bx(.86, .95, .92, .16, 1.42, .2, IRON), bx(-.7, 1.72, .93, .3, .17, .2, 0xa8623a), bx(.86, .5, .93, .17, .4, .2, 0xa8623a)];
  const mouth = [bx(0, .95, .85, 1.5, 1.34, .04, 0x8a3038), bx(0, .95, .88, 1.16, .84, .04, 0x1a0608), ...[-.45, -.15, .15, .45].flatMap((x, i) => [bx(x, 1.36 - (i % 2) * .03, .93, .2, .3 + (i % 2) * .08, .08, BONE), bx(x, .52 + (i % 2) * .03, .93, .2, .26 + (i % 2) * .08, .08, BONE)])];
  const head = part([...bone(0, .02, -.2, .3, 1.1, .3), ...horn, ...rim, ...mouth,
    ...bone(-.5, 1.86, .1, .12, .8, .12), ...bone(.5, 1.96, .1, .12, 1, .12), bx(-.5, 2.28, .1, .5, .1, .5, IRON), bx(.5, 2.48, .1, .5, .1, .5, IRON), // lamp stalks
    ...cable([[-.3, .8, -.35], [-.75, .3, -.3], [-.6, -.3, -.25]]), ...cable([[.3, .8, -.35], [.7, .4, -.35], [.5, -.3, -.25]]), ...cable([[0, 1.2, -.5], [.15, .5, -.62], [0, -.3, -.4]])], matSiren, 0, 7.75, 0);
  const dome = new THREE.Group(); head.add(dome);
  dome.add(new THREE.Mesh(geoFrom([bx(-.5, 2.54, .1, .4, .42, .4, 0xff4040), bx(-.5, 2.78, .1, .26, .08, .26, 0xff7070)]), smatRed), new THREE.Mesh(geoFrom([bx(.5, 2.74, .1, .4, .42, .4, 0x4a7bff), bx(.5, 2.98, .1, .26, .08, .26, 0x7aa0ff)]), smatBlue));
  // the body is thin, so an unseen box makes it easy for small fingers to tap
  const tap = new THREE.Mesh(new THREE.BoxGeometry(3, 10.2, 1.3), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })); tap.position.y = 5.1; g.add(tap);
  g.scale.setScalar(.84); // about 9 blocks tall with the lamps, close to 5 zombies
  return { g, legs, arms, head, dome };
}
function addSiren() {
  const M = sirenModel(); scene.add(M.g); M.g.visible = false;
  monsters.push({ def: { type: 'siren', name: SIREN_NAME, siren: true }, mesh: M.g, M, pos: new V3(0, LANDS.CITY.y + 1, 0), yaw: 0, gone: 25 + rand() * 35, stay: 0, hp: SIREN_HP, angry: 0, node: [0, 0], to: null, smashT: 0, act: null, hitCd: 0, tapT: 0, wail: 0, hurtT: 0, bomb: 0, clearT: 0, walk: 0 });
}
const sirenOut = () => monsters.find(m => m.def.siren && m.gone <= 0);
function sirenLeave(m, msg, wait) { m.gone = wait; m.angry = 0; m.act = null; m.bomb = 0; m.mesh.visible = false; if (msg) toast(msg, 2600); }
function sirenArrive(m) {
  const { RX, RZ } = LANDS; let best = null, bd = -1;
  for (let k = 0; k < 12; k++) { const i = (rand() * 4) | 0, j = (rand() * 4) | 0, d = Math.hypot(RX[i] - player.pos.x, RZ[j] - player.pos.z), v = d < 18 ? 0 : 100 - Math.abs(d - 35); if (v > bd) { bd = v; best = [i, j]; } }
  m.node = best; m.to = null; m.pos.set(RX[best[0]] + .5, LANDS.CITY.y + 1, RZ[best[1]] + .5);
  m.gone = 0; m.stay = 110 + rand() * 50; m.hp = SIREN_HP; m.smashT = 7 + rand() * 5; m.angry = 0; m.act = null; m.mesh.visible = true;
  toast('🚨 왱왱왱~ 도시에 ' + josa(SIREN_NAME, '이', '가') + ' 나타났어요! 먼저 건드리지 않으면 괜찮아요', 3500); sfx.siren(.1);
}
function clearBody(m) { // off the road it pushes straight through walls
  let n = 0;
  const X = Math.floor(m.pos.x), Z = Math.floor(m.pos.z), Y = LANDS.CITY.y + 1;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let y = Y; y < Y + 9; y++) {
    const id = get(X + dx, y, Z + dz); if (!id || id === B.water || BL[id].unbreak) continue;
    if (n++ < 6) burst(X + dx + .5, y + .5, Z + dz + .5, blockColor(id), 4, 3, .3, 4, 12, .9);
    setBlock(X + dx, y, Z + dz, 0);
  }
  if (n) sfx.crumble();
}
function sirenSmash(m, x, y, z) {
  let n = 0;
  for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) for (let dz = -3; dz <= 3; dz++) {
    const d = Math.hypot(dx, dy, dz); if (d > 3.1 || (d > 2.2 && rand() < .5) || y + dy <= LANDS.CITY.y) continue;
    const id = get(x + dx, y + dy, z + dz); if (!id || id === B.water || BL[id].unbreak) continue;
    if (n++ % 3 === 0) burst(x + dx + .5, y + dy + .5, z + dz + .5, blockColor(id), 3, 4, .4, 5, 13, 1.2);
    setBlock(x + dx, y + dy, z + dz, 0);
  }
  burst(x + .5, y + .5, z + .5, 0xb0b0b0, 22, 4, .6, 3, 1, 1.6);
  const d = player.pos.distanceTo(m.pos); if (d < 50) { sfx.boom(); shake = Math.max(shake, .35 * (1 - d / 50)); }
}
function findSmash(m) { // nearest tower wall beside the road
  let best = null;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const y = LANDS.CITY.y + 5 + ((rand() * 4) | 0);
    for (let k = 3; k <= 7; k++) {
      const x = Math.floor(m.pos.x) + dx * k, z = Math.floor(m.pos.z) + dz * k, id = get(x, y, z);
      if (!id || BL[id].shape !== 'cube' || isTreeish(id)) continue;
      if (Math.hypot(x - player.pos.x, z - player.pos.z) > 6 && (!best || k < best.k)) best = { x, y, z, k };
      break;
    }
  }
  return best;
}
function hitSiren(m, dmg) {
  if (m.gone > 0) return;
  m.hp -= dmg; m.hurtT = .25; sfx.hit();
  burst(m.pos.x, m.pos.y + 4.5, m.pos.z, 0xf6bd2a, 10, 3, .2, 3);
  if (m.hp <= 0) {
    for (let y = 1; y < 8; y += 1.5) burst(m.pos.x, m.pos.y + y, m.pos.z, [0xf6bd2a, 0xe04a3a, 0xf4f4f0, 0x6d7a86][(y | 0) % 4], 16, 5, .4, 6, 10, 1.4);
    sfx.boom(); addItem(B.iron, 5, true); addItem(B.gold, 3, true); addItem(B.streetlamp, 2, true);
    sirenLeave(m, '⭐ ' + josa(SIREN_NAME, '을', '를') + ' 물리쳤어요! 철 5개, 금 3개, 가로등 2개를 받았어요', 240 + rand() * 120); return;
  }
  if (m.angry <= 0) { toast('😠 ' + josa(SIREN_NAME, '이', '가') + ' 화났어요! 도시 밖으로 도망가면 진정해요', 2600); sfx.siren(.16); }
  m.angry = 30; m.act = null;
}
function tapSiren(m) {
  if (m.tapT > 0) return; m.tapT = .3;
  const d = Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z);
  if (d > 6.5) { toast(josa(SIREN_NAME, '은', '는') + ' 먼저 건드리지 않으면 착해요! 멀리서 구경해요 👀', 1800); return; }
  if (cur() === B.tnt && has(B.tnt)) { if (m.bomb > 0) return; useItem(B.tnt); m.bomb = 2; sfx.place(B.tnt); toast('🧨 다이너마이트를 붙였어요! 2초 뒤 펑! 도망가요!', 1800); return; }
  const id = cur(); sfx.swing(); if (id && BL[id].slam) sfx.slam(); hitSiren(m, id && BL[id].tool === 'hammer' ? BL[id].dmg || 1 : .5);
}
function sirenBox(m, p) { return m.gone <= 0 && Math.abs(p.x - m.pos.x) < 1.9 && Math.abs(p.z - m.pos.z) < 1.9 && p.y > m.pos.y && p.y < m.pos.y + 9; }
function updateSiren(m, dt, t) {
  const C = LANDS.CITY, pp = player.pos, near = LANDS.inCity(pp.x, pp.z, 40);
  if (m.gone > 0) { if (near) m.gone -= dt; if (m.gone <= 0) sirenArrive(m); return; }
  if (!LANDS.inCity(pp.x, pp.z, 110)) { sirenLeave(m, '', 20 + rand() * 40); return; }
  m.stay -= dt; m.tapT -= dt; m.hitCd -= dt; m.hurtT -= dt; m.wail -= dt; m.clearT -= dt;
  if (m.stay <= 0 && m.angry <= 0) { sirenLeave(m, '👋 ' + josa(SIREN_NAME, '이', '가') + ' 집에 돌아갔어요', 100 + rand() * 120); return; }
  if (m.bomb > 0) {
    m.bomb -= dt; if (rand() < dt * 20) burst(m.pos.x, m.pos.y + 4, m.pos.z + 1, 0xffd040, 2, .8, .12, 2, 3, .4); if (rand() < dt * 6) sfx.fuse();
    if (m.bomb <= 0) { explode(Math.floor(m.pos.x), Math.floor(m.pos.y + 3), Math.floor(m.pos.z)); if (m.gone > 0) return; }
  }
  const dist = Math.hypot(pp.x - m.pos.x, pp.z - m.pos.z);
  if (m.wail <= 0) { m.wail = m.angry > 0 ? 2.4 : 6; if (dist < 70) sfx.siren(.1 * (1 - dist / 80)); }
  let sp = 0, tx = m.pos.x, tz = m.pos.z, swingArm = 0;
  if (m.angry > 0) {
    m.angry -= dt;
    if (player.dead || !LANDS.inCity(pp.x, pp.z, 4) || m.angry <= 0) { m.angry = 0; m.to = null; m.smashT = 8; if (!player.dead) toast('😌 ' + josa(SIREN_NAME, '이', '가') + ' 진정했어요', 1800); }
    else {
      tx = pp.x; tz = pp.z; sp = dist > 2.6 ? 3.6 : 0; // a bit slower than you, so running away works
      if (dist < 3.6 && pp.y < m.pos.y + 7 && m.hitCd <= 0) {
        m.hitCd = 2.2; player.invul = 0; hurtPlayer(2); sfx.boom();
        const l = dist || 1; player.vel.x = (pp.x - m.pos.x) / l * 13; player.vel.z = (pp.z - m.pos.z) / l * 13; player.vel.y = 6;
      }
      swingArm = clamp((m.hitCd - 1.6) / .6, 0, 1);
    }
  } else if (m.act) { // smashing a tower: lift both loudspeakers, then hit
    m.act.t -= dt; tx = m.act.x + .5; tz = m.act.z + .5; swingArm = m.act.t > .35 ? Math.min(1, (1.7 - m.act.t) / .8) : m.act.t / .35;
    if (m.act.t <= .35 && !m.act.done) { m.act.done = true; if (Math.hypot(m.act.x - pp.x, m.act.z - pp.z) > 4.5) sirenSmash(m, m.act.x, m.act.y, m.act.z); }
    if (m.act.t <= 0) m.act = null;
  } else {
    m.smashT -= dt;
    if (m.smashT <= 0) { const q = findSmash(m); if (q) { m.act = { ...q, t: 1.7 }; m.smashT = 12 + rand() * 12; if (dist < 60) sfx.siren(.12); } else m.smashT = 1; }
    if (!m.to) { // next crossing
      const [i, j] = m.node, o = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < 4 && b < 4 && !(m.prev && a === m.prev[0] && b === m.prev[1]));
      m.to = o[(rand() * o.length) | 0];
      const nx = LANDS.RX[i] + .5, nz = LANDS.RZ[j] + .5;
      if (Math.hypot(nx - m.pos.x, nz - m.pos.z) > 3) { let bd = 1e9; LANDS.RX.forEach((x, a) => LANDS.RZ.forEach((z, b) => { const d = Math.hypot(x - m.pos.x, z - m.pos.z); if (d < bd) { bd = d; m.to = [a, b]; } })); }
    }
    tx = LANDS.RX[m.to[0]] + .5; tz = LANDS.RZ[m.to[1]] + .5; sp = 2.2;
    if (Math.hypot(tx - m.pos.x, tz - m.pos.z) < .3) { m.prev = m.node; m.node = m.to; m.to = null; sp = 0; }
  }
  const want = Math.atan2(tx - m.pos.x, tz - m.pos.z); let dy = want - m.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  if (Math.hypot(tx - m.pos.x, tz - m.pos.z) > .2) m.yaw += clamp(dy, -1, 1) * Math.min(1, dt * 4);
  if (sp && Math.abs(dy) < 1.2) {
    const l = Math.hypot(tx - m.pos.x, tz - m.pos.z) || 1, st = Math.min(l, sp * dt);
    m.pos.x = clamp(m.pos.x + (tx - m.pos.x) / l * st, C.x0 + 2, C.x1 - 2); m.pos.z = clamp(m.pos.z + (tz - m.pos.z) / l * st, C.z0 + 2, C.z1 - 2);
    const b4 = Math.sin(m.walk); m.walk += dt * (1.2 + sp * .55); if (b4 * Math.sin(m.walk) < 0 && dist < 28) { noiseSfx(.16, .22 * (1 - dist / 30), 260); if (dist < 12) shake = Math.max(shake, .05); }
    if (m.clearT <= 0) { m.clearT = .3; clearBody(m); }
  }
  const M = m.M, w = sp ? Math.sin(m.walk) : 0;
  M.g.position.set(m.pos.x, m.pos.y + Math.abs(w) * .08, m.pos.z); M.g.rotation.y = m.yaw;
  M.legs[0].rotation.x = w * .45; M.legs[1].rotation.x = -w * .45;
  M.arms[0].rotation.x = -w * .35 - swingArm * 2.3; M.arms[1].rotation.x = w * .35 - swingArm * 2.3;
  M.head.rotation.y = m.angry > 0 || m.act ? 0 : Math.sin(t * .7) * .5; M.dome.rotation.y = 0;
  const f = Math.sin(t * (m.angry > 0 ? 16 : 7)) > 0; smatRed.color.setScalar(f ? 1.25 : .35); smatBlue.color.setScalar(f ? .35 : 1.25);
  if (m.hurtT > 0) matSiren.color.setRGB(1, .4, .4); // updateSky sets the normal colour again on the next frame
  M.g.updateMatrixWorld(true);
}

// ================================================================ VOLCANO: smoke, sparks and hot lava
let smokeT = 0;
function updateVolcano(dt) {
  const V = LANDS.VOL, d = Math.hypot(player.pos.x - V.x, player.pos.z - V.z);
  if (d > 150) return;
  smokeT -= dt; if (smokeT > 0) return; smokeT = .22;
  for (const [x, y, z, n] of LANDS.VENTS) {
    if (n > 1) { burst(x + (rand() - .5) * 8, y, z + (rand() - .5) * 8, rand() < .5 ? 0x4a4448 : 0x6a6468, 1, .7, 3, 3, -1.2, 6); burst(x + (rand() - .5) * 8, y - 1, z + (rand() - .5) * 8, rand() < .5 ? 0xff8a20 : 0xffd040, 1, 2, .3, 7, 7, 1.6); }
    else if (rand() < .5) burst(x + .5, y, z + .5, 0xd8d4d0, 1, .3, 1.1, 1.5, -.8, 3.5);
  }
}
let fling = null; // flying in an arc from the lava to safe ground
function updateFling(dt) {
  const F = fling, k = Math.min(1, (F.t += dt) / F.T), p = player.pos;
  p.lerpVectors(F.a, F.b, k); p.y += Math.sin(k * Math.PI) * F.h; player.vel.set(0, 0, 0); player.onGround = false; player.inWater = false;
  if (k >= 1) fling = null;
}
function touchLava() { // hot! one heart, and it throws you to the nearest safe ground
  const p = player.pos, X = Math.floor(p.x), Z = Math.floor(p.z), Y = Math.floor(p.y - .05);
  let hot = false;
  for (const [a, b] of [[0, 0], [.28, 0], [-.28, 0], [0, .28], [0, -.28]]) { const id = get(Math.floor(p.x + a), Y, Math.floor(p.z + b)); if (id && BL[id].hot) hot = true; }
  if (!hot || !player.onGround) return;
  let best = null, bd = 1e9;
  for (let dx = -14; dx <= 14; dx++) for (let dz = -14; dz <= 14; dz++) {
    if (!inB(X + dx, 1, Z + dz)) continue;
    const y = groundY(X + dx, Z + dz); if (y < SEA || y > Y + 7 || BL[get(X + dx, y, Z + dz)].hot || get(X + dx, y + 1, Z + dz) === B.water || isSolid(get(X + dx, y + 1, Z + dz)) || isSolid(get(X + dx, y + 2, Z + dz))) continue;
    const d = Math.hypot(dx, dz) + Math.abs(y - Y) * .4; if (d < bd) { bd = d; best = new V3(X + dx + .5, y + 1.02, Z + dz + .5); }
  }
  hurtPlayer(1); sfx.sizzle(); burst(p.x, p.y + .2, p.z, 0xff8a20, 14, 2, .16, 4); toast('🌋 앗 뜨거워! 용암은 밟지 마세요!', 1500);
  if (player.dead) return;
  if (best) fling = { a: p.clone(), b: best, t: 0, T: .7 + p.distanceTo(best) * .03, h: 3 + Math.max(0, best.y - p.y) * .5 }; else player.vel.y = 13.5;
}

// ================================================================ BOAT
// The boat stays in the bag: tap the sea with it to sail, jump to get off.
const boat = { on: false, yaw: 0, push: 0, wait: 0, mesh: null };
function boatMesh() {
  const wood = 0xcc9c5e, dark = 0x9a6a38, L = [];
  L.push([-.6, -.35, -1.2, .6, -.02, 1.2, dark], [-.78, -.25, -1.3, -.6, .42, 1.3, wood], [.6, -.25, -1.3, .78, .42, 1.3, wood], [-.78, -.25, -1.45, .78, .42, -1.25, wood], [-.62, -.2, 1.25, .62, .46, 1.5, wood], [-.35, -.1, 1.5, .35, .52, 1.75, wood],
    [-.6, .1, -.75, .6, .2, -.35, dark], [-.04, .4, 1.55, .04, 1.5, 1.63, dark], [.04, 1.02, 1.57, .62, 1.45, 1.61, 0xe53935]);
  const m = new THREE.Mesh(geoTiled(L, T.plank), matMonster); m.visible = false; scene.add(m); return m;
}
function canFloat(x, z) {
  for (const [a, b] of [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]]) {
    const X = Math.floor(x + a), Z = Math.floor(z + b);
    if (X < 0 || Z < 0 || X >= W || Z >= D || get(X, SEA, Z) !== B.water) return false;
    for (let y = SEA + 1; y <= SEA + 3; y++) if (isSolid(get(X, y, Z))) return false;
  }
  return true;
}
function boardBoat(hit) {
  if (boat.on) { toast('점프 버튼을 누르면 배에서 내려요 ⛵', 1500); return; }
  let x = player.pos.x, z = player.pos.z;
  if (!(player.inWater && canFloat(x, z))) {
    if (!hit || hit.id !== B.water || hit.y !== SEA) { toast('⛵ 바다 물을 톡! 눌러서 배를 띄워요', 1800); return; }
    x = hit.x + .5; z = hit.z + .5;
    if (!canFloat(x, z)) { let ok = false; for (let r = 1; r < 5 && !ok; r++) for (let a = 0; a < 12 && !ok; a++) { const X = hit.x + .5 + Math.cos(a * .5236) * r, Z = hit.z + .5 + Math.sin(a * .5236) * r; if (canFloat(X, Z)) { x = X; z = Z; ok = true; } } if (!ok) { toast('⛵ 물이 더 넓은 곳에서 띄워요', 1600); return; } }
  }
  if (!boat.mesh) boat.mesh = boatMesh();
  boat.on = true; boat.push = 0; boat.wait = .4; boat.yaw = yaw + Math.PI; boat.mesh.visible = true;
  player.pos.set(x, SEA + .95, z); player.vel.set(0, 0, 0); player.inWater = false; player.air = 10;
  doSwing('place'); sfx.splash(); burst(x, SEA + 1, z, 0x9ad8ff, 20, 3, .16, 3); toast('⛵ 출발! 점프 버튼을 누르면 내려요', 2400);
}
function leaveBoat(dx, dz) { // step onto the nearest shore, or hop into the water
  const p = player.pos; let best = null, bs = 1e9;
  for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
    const X = Math.floor(p.x) + a, Z = Math.floor(p.z) + b, d = Math.hypot(X + .5 - p.x, Z + .5 - p.z); if (d > 4 || !inB(X, 1, Z)) continue;
    let y = SEA + 4; while (y >= SEA && !isSolid(get(X, y, Z))) y--;
    if (y < SEA || y > SEA + 3 || BL[get(X, y, Z)].hot || isSolid(get(X, y + 1, Z)) || isSolid(get(X, y + 2, Z))) continue;
    const sc = d - (dx || dz ? ((X + .5 - p.x) * dx + (Z + .5 - p.z) * dz) / (d || 1) * 2 : 0);
    if (sc < bs) { bs = sc; best = [X + .5, y + 1, Z + .5]; }
  }
  boat.on = false; if (boat.mesh) boat.mesh.visible = false;
  if (best) p.set(best[0], best[1] + .02, best[2]); else p.y = SEA + .6;
  player.vel.set(0, 0, 0); sfx.splash(); return !!best;
}
function updateBoat(dt, f, s) {
  const p = player.pos, sp = 8.5, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const wx = (fx * f + rx * s) * sp, wz = (fz * f + rz * s) * sp, k = 1 - Math.pow(.12, dt);
  player.vel.x += (wx - player.vel.x) * k; player.vel.z += (wz - player.vel.z) * k; player.vel.y = 0;
  player.onGround = false; player.inWater = false; boat.wait -= dt;
  let hit = false;
  if (canFloat(p.x + player.vel.x * dt, p.z)) p.x += player.vel.x * dt; else { player.vel.x = 0; hit = true; }
  if (canFloat(p.x, p.z + player.vel.z * dt)) p.z += player.vel.z * dt; else { player.vel.z = 0; hit = true; }
  const v = Math.hypot(player.vel.x, player.vel.z), t = performance.now() / 1000;
  p.y = SEA + .95 + Math.sin(t * 1.8) * .04;
  if (v > .6) { let dy = Math.atan2(player.vel.x, player.vel.z) - boat.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); boat.yaw += dy * Math.min(1, dt * 3.5); if (rand() < dt * v * 2) burst(p.x - Math.sin(boat.yaw) * 1.5, SEA + .95, p.z - Math.cos(boat.yaw) * 1.5, 0xe8f6ff, 1, .8, .16, 1, 5, .7); }
  boat.mesh.position.set(p.x, p.y + .06, p.z); boat.mesh.rotation.set(Math.sin(t * 1.4) * .02, boat.yaw, Math.sin(t * 1.1) * .03);
  boat.push = hit && (f || s) ? boat.push + dt : 0;
  const jump = jumpHeld || keys.Space;
  if (boat.wait <= 0 && (jump || boat.push > .35)) { // jump, or keep pushing against the shore
    const l = Math.hypot(wx, wz) || 1; if (jump) { leaveBoat(wx / l, wz / l); jumpHeld = false; keys.Space = false; }
    else { boat.push = 0; const y = groundY(clamp(Math.floor(p.x + wx / l * 2), 0, W - 1), clamp(Math.floor(p.z + wz / l * 2), 0, D - 1)); if (y >= SEA && y <= SEA + 3) leaveBoat(wx / l, wz / l); }
  }
}

// every morning the mountain (0), the desert (4), the volcano island (5) and the city (6) grow back. Meadow, forest and snow keep what you built.
const REGEN_ZONES = [0, 4, 5, 6];
function regenZones() {
  if (!baseWorld) return 0;
  let n = 0;
  for (const [i] of [...edits]) {
    const x = i % W, z = ((i / W) | 0) % D, y = (i / (W * D)) | 0;
    if (!REGEN_ZONES.includes(zoneMap[z * W + x])) continue;
    setBlock(x, y, z, baseWorld[i], false); edits.delete(i); n++;
  }
  if (!n) return 0;
  let guard = 0; while (boxHits(player) && guard++ < 60) player.pos.y += 1; // never trap the player inside regrown rock
  for (const m of mobs.slice()) { // pond fish whose pond grew back go home to the bag
    if (m.pet && get(Math.floor(m.pos.x), Math.floor(m.pos.y), Math.floor(m.pos.z)) !== B.water) { addItem(ANIMAL_ID[m.type], 1, true); m.remove(); }
  }
  return n;
}

let zombieTimer = 0, zombieGrace = 0;
function nearLight(x, y, z, extra = 0) {
  for (const L of lights.values()) { const r = L[3] + extra; if ((L[0] - x) ** 2 + (L[1] - y) ** 2 + (L[2] - z) ** 2 < r * r) return true; }
  return false;
}
function updateZombieSpawns(dt) {
  if (!isNight() || player.dead) return;
  if (zombieGrace > 0) { zombieGrace -= dt; return; }
  zombieTimer -= dt; if (zombieTimer > 0) return;
  zombieTimer = 7;
  if (mobs.filter(m => m.M.hostile).length >= 5) return;
  for (let i = 0; i < 12; i++) {
    const a = rand() * Math.PI * 2, r = 14 + rand() * 10;
    const x = Math.floor(player.pos.x + Math.cos(a) * r), z = Math.floor(player.pos.z + Math.sin(a) * r);
    if (x < 2 || z < 2 || x >= W - 2 || z >= D - 2) continue;
    const y = groundY(x, z);
    if (y <= SEA || isSolid(get(x, y + 1, z)) || isSolid(get(x, y + 2, z)) || nearLight(x, y, z, -1) || BL[get(x, y, z)].hot) continue;
    const m = new Mob(rand() < .35 ? 'creep' : 'zombie', x + .5, y + 1, z + .5); m.id = rand() * 6; burst(x + .5, y + 1.2, z + .5, 0x6abf5a, 10, 1, .2, 2, 3);
    return;
  }
}
function beatZombie(m, loot) {
  poof(m, 0x6abf5a); m.remove(); sfx.pop();
  if (loot) addItem(loot);
  toast(josa(m.M.name, '을', '를') + ' 물리쳤어요! ⭐' + (loot ? ' ' + BL[loot].name + ' 1개!' : ''), 1500);
}
function damageZombie(m, dmg, fx, fz, eff = {}) { // eff: burn / freeze in seconds, loot = item for the win
  if (!mobs.includes(m)) return;
  m.hp -= dmg; m.hurtT = 0.25; sfx.hit(); m.loot = eff.loot || 0;
  if (eff.burn) { m.fireT = eff.burn; m.fireTick = .5; m.iceT = 0; sfx.fire(); }
  if (eff.freeze) { m.iceT = eff.freeze; m.fireT = 0; sfx.freeze(); }
  const l = Math.hypot(fx, fz) || 1;
  const push = !eff.heart ? 9 : eff.freeze ? .8 : 4; // a heart only nudges (frozen monsters slide), so the next heart still reaches
  m.vel.x = fx / l * push; m.vel.z = fz / l * push; m.vel.y = eff.heart ? 3.5 : 5;
  const c = m.center(); burst(c.x, c.y, c.z, 0xff4040, 6, 2, .12, 2);
  if (m.hp <= 0) beatZombie(m, m.loot);
}
function creepBoom(m) {
  const c = m.center(); m.remove();
  burst(c.x, c.y, c.z, 0xffa030, 40, 7, .35, 6, 8, 1); burst(c.x, c.y, c.z, 0x4caf50, 20, 5, .3, 5, 6, 1); burst(c.x, c.y, c.z, 0x666666, 24, 4, .45, 4, 2, 1.4);
  sfx.boom();
  const pd = player.pos.distanceTo(c);
  shake = Math.max(shake, pd < 20 ? .5 * (1 - pd / 20) + .1 : 0);
  if (pd < 4.5 && !player.dead) {
    player.invul = 0; hurtPlayer(3);
    const k = player.pos.clone().sub(c).setY(0).normalize().multiplyScalar(10); player.vel.x += k.x; player.vel.z += k.z; player.vel.y = 7;
  }
}

// ================================================================ PROJECTILES + TURRETS
const projs = [];
const arrowGeo = new THREE.BoxGeometry(.06, .06, .7), ballGeo = new THREE.BoxGeometry(.3, .3, .3);
// g = how fast it falls, stick = stays in the wall, siren = can hit 왱왱이, trail = sparks behind it, heart = a heart of that size (its colour is col, its shiny cell hi)
const SHOTS = {
  arrow: { geo: arrowGeo, col: 0x8a5a30, g: 9, dmg: 2, stick: true, siren: true },
  fire: { geo: arrowGeo, col: 0xff7a1e, g: 9, dmg: 2, burn: 3, stick: true, siren: true, trail: 0xffa030 },
  ice: { geo: arrowGeo, col: 0x8adcff, g: 9, dmg: 1, freeze: 4, stick: true, siren: true, trail: 0xd8f0ff },
  gem: { geo: arrowGeo, col: 0x5af0f0, g: 7, dmg: 2, stick: true, siren: true },
  snow: { geo: ballGeo, col: 0xf6faff, g: 13, dmg: .5, freeze: 1.5, siren: true, puff: 0xffffff },
  bomb: { geo: ballGeo, col: 0xff5a1e, g: 14, dmg: 0, boom: true, siren: true, trail: 0xffa030 },
  // heart wands
  heart: { heart: .56, col: 0xff5a94, hi: 0xffe0ea, g: 0, dmg: 1, siren: true, trail: 0xffa8c8 },
  ironheart: { heart: .6, col: 0xe4ecf4, hi: 0xff8ab0, g: 0, dmg: 2, siren: true, trail: 0xffffff },
  goldheart: { heart: .6, col: 0xffce30, hi: 0xfffbe0, g: 0, dmg: 2, loot: B.gold, siren: true, trail: 0xfff0a0 },
  gemheart: { heart: .78, col: 0x5af0f0, hi: 0xffffff, g: 0, dmg: 4, siren: true, trail: 0xb0ffff },
  fireheart: { heart: .64, col: 0xff5a1e, hi: 0xffe040, g: 0, dmg: 2, burn: 3, siren: true, trail: 0xffa030 },
  iceheart: { heart: .64, col: 0x7ac8ff, hi: 0xffffff, g: 0, dmg: 1, freeze: 4, siren: true, trail: 0xd8f0ff },
  // turrets
  bolt: { heart: .52, col: 0xff5a94, hi: 0xffe0ea, g: 0, dmg: 1 },
  firebolt: { heart: .54, col: 0xff5a1e, hi: 0xffe040, g: 0, dmg: 1, burn: 2, trail: 0xffa030 },
  icebolt: { heart: .54, col: 0x7ac8ff, hi: 0xffffff, g: 0, dmg: .5, freeze: 2.5, trail: 0xd8f0ff },
  laser: { heart: .6, col: 0x5af0f0, hi: 0xffffff, g: 0, dmg: 2, trail: 0xb0ffff },
};
const matHeart = new THREE.MeshBasicMaterial({ vertexColors: true });
for (const k in SHOTS) {
  const S = SHOTS[k]; if (!S.heart) { S.mat = new THREE.MeshBasicMaterial({ color: S.col }); continue; }
  const mb = new MB(), w = S.heart; for (const q of heartBoxes(-w / 2, -w * .45, -w * .14, w, w * .9, w * .28, S.col, T.smooth, S.hi, 1)) mb.box(...q);
  S.geo = mb.geometry(); S.mat = matHeart;
}
function shoot(from, dir, speed, kind, o) { // o: life, off = where it starts on screen, fx = only for show
  const S = SHOTS[kind], mesh = new THREE.Mesh(S.geo, S.mat);
  mesh.position.copy(from); if (S.heart) mesh.scale.setScalar(.01); scene.add(mesh);
  const p = Object.assign({ pos: from.clone(), vel: dir.clone().normalize().multiplyScalar(speed), mesh, kind, S, life: 4, age: 0, size: 1, stuck: false, g: S.g, dmg: S.dmg }, o);
  projs.push(p); return p;
}
function heartPop(pos, kind, n = 4) { // little hearts float up where a heart lands
  for (let i = 0; i < n; i++) shoot(pos, _p.set(rand() - .5, .5 + rand() * .6, rand() - .5), 1.6 + rand(), kind, { fx: true, life: .5 + rand() * .3, size: .38 });
}
// wand: a heart hops out of the wand and flies WAND_R blocks
const WAND_R = 9, WAND_V = 20;
let wandT = 0;
function castHeart(w, o, d, far = WAND_R, fx = false) {
  d.normalize(); const right = new V3(1, 0, 0).applyQuaternion(camera.quaternion), up = new V3(0, 1, 0).applyQuaternion(camera.quaternion);
  doSwing('bow'); sfx.heart();
  shoot(o.clone().addScaledVector(d, .5), d, WAND_V, w.shot, { fx, wand: true, life: Math.max(.08, (far - .5) / WAND_V), off: right.multiplyScalar(.42).addScaledVector(up, -.2).addScaledVector(d, .5) });
}
function foeNear(o, d) { // a monster close to where you tapped: small fingers often miss a little
  let best = null, ba = .2;
  for (const m of mobs) {
    if (!m.M.hostile) continue;
    const v = m.center().sub(o), l = v.length(); if (l > WAND_R) continue;
    const a = v.divideScalar(l).angleTo(d); if (a > ba) continue;
    const wall = voxelRay(o, v, l); if (wall && wall.t < l - .8) continue;
    best = m; ba = a;
  }
  return best;
}
function wandAct(p) { // true = the tap is used up, false = also do what the tap does without a wand (dig, stroke an animal...)
  if (p.k === 'use') return false;
  const w = BL[cur()], o = raycaster.ray.origin.clone(), d = raycaster.ray.direction.clone();
  const foe = p.k === 'mob' ? (p.mob.M.hostile ? p.mob : null) : p.k === 'monster' ? null : foeNear(o, d);
  const giant = p.k === 'monster' && p.mon.def.siren && Math.hypot(p.mon.pos.x - o.x, p.mon.pos.z - o.z) < WAND_R + 1 ? p.mon : null;
  if (!foe && !giant && (p.k === 'mine' || p.k === 'scoop' || p.k === 'mob' || p.k === 'monster')) {
    castHeart(w, o, d, p.hit ? Math.min(WAND_R, p.hit.t) : p.mob ? Math.min(WAND_R, p.mob.center().distanceTo(o)) : WAND_R, true); return false;
  }
  if (wandT > 0) return true; wandT = .2;
  if (foe) d.copy(foe.center()).sub(o); else if (giant) d.set(giant.pos.x - o.x, 1, giant.pos.z - o.z);
  castHeart(w, o, d); return true;
}
function lavaBoom(c) { // splash of lava: hurts monsters only, never blocks, animals or you
  burst(c.x, c.y, c.z, 0xff7a1e, 34, 6, .3, 6, 9, .9); burst(c.x, c.y, c.z, 0xffd040, 18, 4, .2, 6, 9, .8); burst(c.x, c.y, c.z, 0x4a4448, 12, 3, .35, 4, 2, 1.2);
  sfx.boom(); const pd = player.pos.distanceTo(c); if (pd < 16) shake = Math.max(shake, .3 * (1 - pd / 16));
  for (const m of mobs.slice()) if (m.M.hostile && m.center().distanceTo(c) < 4) damageZombie(m, 2, m.pos.x - c.x, m.pos.z - c.z, { burn: 3 });
  const g = sirenOut(); if (g && Math.hypot(g.pos.x - c.x, g.pos.z - c.z) < 4.5 && c.y < g.pos.y + 11) hitSiren(g, 4);
}
function updateProjectiles(dt) {
  for (let i = projs.length - 1; i >= 0; i--) {
    const p = projs[i]; p.life -= dt; p.age += dt;
    let dead = p.life <= 0;
    if (p.fx && !dead) p.pos.addScaledVector(p.vel, dt);
    else if (!p.stuck && !dead) {
      for (let s = 0; s < 4 && !dead; s++) {
        p.vel.y -= p.g * dt / 4; p.pos.addScaledVector(p.vel, dt / 4);
        for (const m of mobs) {
          if (!m.M.hostile) continue;
          if (Math.abs(p.pos.x - m.pos.x) < m.w + .25 && Math.abs(p.pos.z - m.pos.z) < m.w + .25 && p.pos.y > m.pos.y - .1 && p.pos.y < m.pos.y + m.h + .1) {
            if (p.S.boom) lavaBoom(p.pos.clone()); else damageZombie(m, p.dmg, p.vel.x, p.vel.z, p.S);
            dead = true; break;
          }
        }
        if (!dead && p.S.siren) { const g = sirenOut(); if (g && sirenBox(g, p.pos)) { if (p.S.boom) lavaBoom(p.pos.clone()); else hitSiren(g, p.dmg); dead = true; } }
        if (dead) break;
        const id = get(Math.floor(p.pos.x), Math.floor(p.pos.y), Math.floor(p.pos.z));
        if (isSolid(id) || (id && id !== B.water && BL[id].shape === 'cube')) {
          if (p.S.stick) { p.stuck = true; p.life = 2.5; } else { if (p.S.boom) lavaBoom(p.pos.clone()); else if (!p.S.heart) burst(p.pos.x, p.pos.y, p.pos.z, p.S.puff, 6, 1, .1, 1); dead = true; }
          break;
        }
      }
      if (!dead && !p.stuck && p.S.trail && p.age > .06 && rand() < dt * 40) burst(p.pos.x, p.pos.y, p.pos.z, p.S.trail, 1, .3, .12, .5, 1, .4);
      if (!dead && !p.stuck && !p.S.heart) { p.mesh.position.copy(p.pos); p.mesh.lookAt(_p.copy(p.pos).add(p.vel)); }
    }
    if (!dead && p.S.heart) { // hearts always face you, so they read as hearts from every side
      p.mesh.position.copy(p.pos); if (p.off) p.mesh.position.addScaledVector(p.off, Math.max(0, 1 - p.age / .25));
      p.mesh.quaternion.copy(camera.quaternion); p.mesh.rotateZ(Math.sin(p.age * 16) * .18);
      p.mesh.scale.setScalar(p.size * Math.max(.01, Math.min(1, .35 + p.age * 7, p.life * 9)) * (1 + Math.sin(p.age * 22) * .1));
    }
    if (dead) {
      scene.remove(p.mesh); projs.splice(i, 1);
      if (p.S.heart && (!p.fx || p.wand)) heartPop(p.pos, p.kind, p.fx ? 2 : 4);
    }
  }
}
const turrets = new Map();
const turretGeo = {};
function addTurret(x, y, z, id) {
  const K = BL[id].turret;
  if (!turretGeo[id]) turretGeo[id] = geoFrom([[-.25, -.15, -.25, .25, .2, .25, K.head], [-.06, -.05, .25, .06, .07, .75, 0x222222], [-.1, .08, .24, .1, .14, .26, K.eye], [-.26, -.03, -.2, .26, .03, .2, K.ring]]);
  const head = new THREE.Mesh(turretGeo[id], matMob); head.position.set(x + .5, y + .78, z + .5); scene.add(head);
  turrets.set(x + ',' + y + ',' + z, { x, y, z, K, head, cd: 0, yaw: 0 });
}
function removeTurret(key) { const t = turrets.get(key); if (t) { scene.remove(t.head); turrets.delete(key); } }
function updateTurrets(dt) {
  for (const t of turrets.values()) {
    t.cd -= dt; let best = null, bd = t.K.range;
    const hp = t.head.position;
    for (const m of mobs) { if (!m.M.hostile) continue; if (t.K.shot === 'icebolt' && m.iceT > .4) continue; const d = m.center().distanceTo(hp); if (d < bd) { bd = d; best = m; } }
    if (best) {
      const c = best.center(); const dir = c.clone().sub(hp);
      const want = Math.atan2(dir.x, dir.z); let dy = want - t.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); t.yaw += dy * Math.min(1, dt * 8);
      t.head.rotation.y = t.yaw;
      if (t.cd <= 0 && Math.abs(dy) < .3) {
        dir.normalize();
        const from = hp.clone().addScaledVector(dir, .7);
        const block = voxelRay(from, dir, bd);
        if (!block || block.t > bd - .8) { shoot(from, dir, t.K.shot === 'laser' ? 34 : 20, t.K.shot); sfx.heart(.07, t.K.shot === 'laser' ? 1.6 : 1.2); t.cd = t.K.cd; } else t.cd = .3;
      }
    } else { t.yaw += dt * .6; t.head.rotation.y = t.yaw; }
  }
}

// ================================================================ SPECIAL WEAPONS + FURNITURE YOU CAN USE
function slam(m, w) { // hammer: a shock wave around the monster that was hit
  const c = m.center(); sfx.slam(); shake = Math.max(shake, .22);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; burst(c.x + Math.cos(a) * 1.6, m.pos.y + .2, c.z + Math.sin(a) * 1.6, i % 2 ? 0x8a848e : 0xff8a20, 2, 1.5, .2, 3, 9, .6); }
  for (const o of mobs.slice()) if (o !== m && o.M.hostile && o.center().distanceTo(c) < w.slam) damageZombie(o, w.dmg, o.pos.x - player.pos.x, o.pos.z - player.pos.z);
}
let hornT = 0, treatT = 0, tuneT = 0; // seconds until it works again
function blowHorn() {
  if (hornT > 0) return;
  hornT = 1.5; sfx.horn(); let n = 0;
  const p = player.pos, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  for (let i = 1; i < 7; i++) burst(p.x + fx * i * 1.3, p.y + 1.4, p.z + fz * i * 1.3, i % 2 ? 0xfff0a0 : 0xffffff, 4, i * .5, .16, 1.5, 0, .5);
  for (const m of mobs) {
    if (!m.M.hostile) continue;
    const dx = m.pos.x - p.x, dz = m.pos.z - p.z, d = Math.hypot(dx, dz) || 1; if (d > 11) continue;
    m.vel.x = dx / d * 24; m.vel.z = dz / d * 24; m.vel.y = 7; m.hurtT = .2; n++;
    if (m.fuse > 0) { m.fuse = 0; m.mesh.scale.setScalar(1); }
  }
  const g = sirenOut();
  if (g && g.angry > 0 && Math.hypot(g.pos.x - p.x, g.pos.z - p.z) < 16) { g.angry = 0; g.to = null; g.smashT = 8; toast('📣 와아! ' + josa(SIREN_NAME, '이', '가') + ' 깜짝 놀라 진정했어요 😌', 2200); }
  else toast(n ? '📣 와아! 괴물 ' + n + '마리가 날아갔어요!' : '📣 와아아!', 1200);
}
const TUNE = [523, 0, 659, 784, 659, 0, 587, 698, 880, 0, 784, 659, 523, 587, 659, 0, 784, 784, 880, 988, 1046];
function useFurniture(h, kind) {
  const x = h.x + .5, y = h.y + .7, z = h.z + .5;
  if (kind === 'soda' || kind === 'spa') {
    if (treatT > 0) { toast(kind === 'soda' ? '🥤 음료수를 차갑게 만드는 중이에요! ' + Math.ceil(treatT) + '초만 기다려요' : '♨️ 물을 데우는 중이에요! ' + Math.ceil(treatT) + '초만 기다려요', 1300); tone(200, .1, 'square', .05); return; }
    treatT = 15; player.hp = Math.min(10, player.hp + 3); sfx[kind === 'soda' ? 'drink' : 'splash'](); burst(x, y + .4, z, kind === 'soda' ? 0xff6fa8 : 0xf4fbff, 12, 1, .16, 2.5, 1, 1);
    toast(kind === 'soda' ? '🥤 꿀꺽꿀꺽! 하트가 찼어요 ❤️' : '♨️ 아~ 따뜻해! 하트가 찼어요 ❤️', 1600);
  } else if (kind === 'arcade') {
    if (tuneT > 0) return; tuneT = 1; sfx.arcade(); burst(x, y, z, 0xffe040, 10, 1.5, .12, 3);
    toast('🕹️ 삐용삐용! ' + (1 + ((rand() * 99) | 0)) * 10 + '점! ' + ['잘했어요 👏', '최고예요 🏆', '와, 멋져요 ⭐'][(rand() * 3) | 0], 1600);
  } else if (kind === 'music') {
    if (tuneT > 0) return; tuneT = TUNE.length * .17 + .2; toast('🎵 신나는 노래!', 1500);
    TUNE.forEach((f, i) => setTimeout(() => { if (f) tone(f, .2, 'triangle', .16); if (i % 4 === 0) tone(f ? f / 4 : 131, .16, 'sine', .22, 60); if (i % 2 === 0) burst(x, y + .5, z, [0xff5a8a, 0xffd040, 0x5ad0ff, 0x6af08a][(i / 2) % 4], 2, .8, .14, 3, 1.5, .9); }, i * 170));
  }
}
function updateGear(dt) { hornT -= dt; treatT -= dt; tuneT -= dt; wandT -= dt; }

// ================================================================ ICONS + HELD ITEM
const ICON = {};
const itemGeoCache = {};
function mobGeo(type) { if (!geoCache[type]) geoCache[type] = geoFrom(MOB[type].parts); return geoCache[type]; }
function itemGeo(id) {
  if (itemGeoCache[id]) return itemGeoCache[id];
  const o = BL[id];
  if (o.animal) { // animal model scaled to fit a 1x1x1 box
    const g = mobGeo(o.animal).clone(); g.computeBoundingBox();
    const bb = g.boundingBox, s = 1.25 / Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z);
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2); g.scale(s, s, s); g.rotateY(-0.6);
    return (itemGeoCache[id] = g);
  }
  const mb = new MB();
  emitBlock(mb, mb, id, -.5, -.5, -.5, () => 0);
  if (o.door) emitBlock(mb, mb, id + 1, -.5, .5, -.5, () => 0);
  if (o.iconBoxes) for (const q of o.iconBoxes) mb.box(q[0] - .5, q[1] - .5, q[2] - .5, q[3] - .5, q[4] - .5, q[5] - .5, q[6], q[7], q[8]);
  return (itemGeoCache[id] = mb.geometry());
}
function buildIcons() {
  const cv = document.createElement('canvas');
  const r2 = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
  r2.setSize(96, 96, false); r2.setClearColor(0x000000, 0);
  const sc = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-.95, .95, .95, -.95, .1, 20);
  cam.position.set(3, 2.45, 3); cam.lookAt(0, 0, 0);
  const mat = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, alphaTest: 0.5 });
  for (const id of ITEMS) {
    const mesh = new THREE.Mesh(itemGeo(id), mat); sc.add(mesh);
    if (BL[id].door) { mesh.scale.setScalar(0.6); mesh.position.y = -0.3; }
    const tl = BL[id].tool;
    if (tl === 'wand' || tl === 'hammer' || tl === 'bow') { mesh.quaternion.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.25, tl === 'bow' ? .3 : -.35, tl === 'wand' ? -.4 : -.7))); mesh.scale.setScalar(1.75); } // big and slanted, easy to tell apart
    else if (BL[id].shape === 'item' && !BL[id].animal && tl !== 'boat') mesh.scale.setScalar(1.4);
    r2.render(sc, cam); ICON[id] = cv.toDataURL();
    sc.remove(mesh);
  }
  r2.dispose(); if (r2.forceContextLoss) r2.forceContextLoss();
}
const img = (id) => `<img src="${ICON[id] || ''}" alt="">`;
// first-person arm: always visible, swings when digging/placing/hitting, dips down and back up when you change item
const heldRoot = new THREE.Group(); heldScene.add(heldRoot);
heldRoot.add(new THREE.Mesh(geoFrom([[-.1, -.1, -.8, .1, .1, 0, 0xf2c494], [-.117, -.117, -.24, .117, .117, .06, 0x3aa8d8], [-.101, -.06, -.81, .101, .06, -.79, 0xe8b484]]), matHeld));
const itemPivot = new THREE.Group(); itemPivot.position.set(0, .12, -.74); heldRoot.add(itemPivot);
let heldMesh = null, heldId = -1, swing = 0, swingSpeed = 3.6, equipT = 0, bob = 0;
function doSwing(kind) { swing = 1; swingSpeed = kind === 'place' ? 5.5 : kind === 'bow' ? 4.5 : 3.6; }
function poseItem(id) {
  if (!heldMesh) return; const o = BL[id];
  if (o.tool === 'wand') { heldMesh.scale.setScalar(.38); heldMesh.rotation.set(-.45, -.35, .1); heldMesh.position.set(-.03, .17, 0); }
  else if (o.tool === 'hammer') { heldMesh.scale.setScalar(.42); heldMesh.rotation.set(-1.05, 0, 0); heldMesh.position.set(0, .2, -.08); }
  else if (o.tool === 'bow') { heldMesh.scale.setScalar(.45); heldMesh.rotation.set(-.1, -1.5, .2); heldMesh.position.set(-.04, .08, 0); }
  else if (o.tool === 'horn') { heldMesh.scale.setScalar(.44); heldMesh.rotation.set(.1, Math.PI, 0); heldMesh.position.set(0, .16, -.05); }
  else if (o.animal) { heldMesh.scale.setScalar(.4); heldMesh.rotation.set(0, 1.3, 0); heldMesh.position.set(0, .14, 0); }
  else if (o.shape === 'cube' || o.shape === 'water') { heldMesh.scale.setScalar(.16); heldMesh.rotation.set(0, .78, 0); heldMesh.position.set(0, .1, -.04); }
  else { heldMesh.scale.setScalar(.36); heldMesh.rotation.set(0, .6, 0); heldMesh.position.set(0, .15, 0); }
}
function updateHeld(dt, moving) {
  const id = cur();
  if (id !== heldId) {
    if (heldMesh) itemPivot.remove(heldMesh);
    heldMesh = id ? new THREE.Mesh(itemGeo(id), matHeld) : null;
    if (heldMesh) itemPivot.add(heldMesh);
    if (heldId !== -1) { equipT = 1; sfx.equip(); }
    heldId = id; poseItem(id);
  }
  swing = Math.max(0, swing - dt * swingSpeed); equipT = Math.max(0, equipT - dt * 3.5);
  bob += moving ? dt * 9 : dt * 1.3;
  const s = swing > 0 ? Math.sin((1 - swing) * Math.PI) : 0, e = equipT * equipT;
  const by = moving ? Math.abs(Math.sin(bob)) * .035 : Math.sin(bob) * .008;
  heldRoot.position.set(.56 - s * .1, -.62 + by - e * .7 - s * .04, -.32 - s * .16);
  heldRoot.rotation.set(.32 - s * 1.05 + e * .5, .32 + s * .38, -.08 + s * .22);
}

// ================================================================ INVENTORY / HOTBAR / BAG
const hotbar = $('hotbar');
const has = (id, n = 1) => inf || (inv[id] || 0) >= n;
function renderHotbar() {
  if (!inf) for (let i = 0; i < 6; i++) if (slots[i] && !(inv[slots[i]] > 0)) slots[i] = 0;
  hotbar.innerHTML = slots.map((id, i) => `<div class="slot ${i === selSlot ? 'sel' : ''} ${id ? '' : 'none'}" data-i="${i}">${id ? img(id) : ''}${id ? `<b>${inf ? '∞' : inv[id]}</b>` : ''}</div>`).join('');
}
hotbar.addEventListener('click', (e) => {
  const s = e.target.closest('.slot'); if (!s) return;
  selSlot = +s.dataset.i; renderHotbar(); sfx.pop();
  const id = cur(); if (!id) { toast('🎒 가방에서 물건을 넣어요', 1200); return; }
  toast(BL[id].name, 900);
  if (mode !== 'place' && BL[id].shape !== 'item') setMode('place');
});
function addItem(id, n = 1, quiet) {
  inv[id] = (inv[id] || 0) + n;
  if (!slots.includes(id)) { const e = slots.indexOf(0); if (e >= 0) slots[e] = id; }
  renderHotbar();
  if (!quiet) { const p = $('pickup'); p.innerHTML = `+${n} ${img(id)} ${BL[id].name}`; p.classList.add('show'); clearTimeout(p._t); p._t = setTimeout(() => p.classList.remove('show'), 1100); }
}
function useItem(id) { if (inf) return; inv[id]--; if (inv[id] <= 0) delete inv[id]; renderHotbar(); }
const CAT_ICON = { '블록': '🧱', '무기': '💖', '가구·소품': '🪑', '동물': '🐠' };
let bagCat = '블록';
function renderBag() {
  $('bagSlots').innerHTML = slots.map((id, i) => `<div class="slot ${i === bagTarget ? 'sel' : ''} ${id ? '' : 'none'}" data-i="${i}">${id ? img(id) : ''}${id ? `<b>${inf ? '∞' : inv[id]}</b>` : ''}</div>`).join('');
  const list = inf ? ITEMS.filter(i => !BL[i].animal) : ITEMS.filter(i => inv[i] > 0);
  $('bagTabs').innerHTML = CATS.map(c => `<button class="tab ${c === bagCat ? 'on' : ''}" data-cat="${c}">${CAT_ICON[c]} ${c} <small>${list.filter(i => catOf(i) === c).length}</small></button>`).join('');
  const l = list.filter(i => catOf(i) === bagCat);
  if (!l.length) {
    $('bagBody').innerHTML = `<div class="bagEmpty">${bagCat === '동물' ? '바다에서 물고기를 톡! 눌러서 잡아 보세요 🎣' : bagCat === '무기' ? '📖 책에서 무기를 만들어 보세요' : '블록을 캐 보세요! ⛏️'}</div>`;
    return;
  }
  $('bagBody').innerHTML = '<div class="bagGrid">' + l.map(i => `<div class="bitem ${slots.includes(i) ? 'inSlot' : ''}" data-id="${i}">${img(i)}<span>${BL[i].name}</span><b>${inf ? '' : inv[i]}</b></div>`).join('') + '</div>';
}
$('bagTabs').addEventListener('click', (e) => { const t = e.target.closest('[data-cat]'); if (!t) return; bagCat = t.dataset.cat; renderBag(); sfx.pop(); });
$('bagSlots').addEventListener('click', (e) => { const s = e.target.closest('.slot'); if (!s) return; bagTarget = +s.dataset.i; renderBag(); sfx.pop(); });
$('bagBody').addEventListener('click', (e) => {
  const it = e.target.closest('.bitem'); if (!it) return;
  const id = +it.dataset.id, j = slots.indexOf(id);
  if (j >= 0) slots[j] = slots[bagTarget];
  slots[bagTarget] = id; selSlot = bagTarget; bagTarget = (bagTarget + 1) % 6;
  renderBag(); renderHotbar(); sfx.pop();
});
$('btnBag').addEventListener('click', () => { bagTarget = selSlot; renderBag(); openModal('bag'); sfx.pop(); });

let toastT;
function toast(msg, ms = 2200) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
let lastHearts = -1, lastAir = -1;
function renderStatus() {
  const hp = Math.max(0, Math.ceil(player.hp));
  if (hp !== lastHearts) {
    const hit = hp < lastHearts;
    $('hearts').innerHTML = Array.from({ length: 10 }, (_, i) => `<span class="${hit && i === hp ? 'hit' : ''}">${i < hp ? '❤️' : '🤍'}</span>`).join('');
    lastHearts = hp;
  }
  const air = Math.ceil(player.air);
  if (air !== lastAir) { $('bubbles').textContent = air < 10 ? '🫧'.repeat(Math.max(0, air)) + '⚪'.repeat(10 - Math.max(0, air)) : ''; lastAir = air; }
}
function setMode(m) {
  mode = m; const b = $('btnMode');
  b.className = 'big ' + m; b.innerHTML = m === 'mine' ? '<i>⛏️</i><span>캐기</span>' : '<i>🧱</i><span>놓기</span>';
}
$('btnMode').addEventListener('click', () => { setMode(mode === 'mine' ? 'place' : 'mine'); sfx.pop(); });

// ================================================================ RECIPE BOOK
const HELP = [
  ['🕹️', '왼쪽 동그라미를 밀면 걸어요'], ['👆', '화면을 손가락으로 밀면 둘러봐요'],
  ['⛏️', '캐기 모드: 블록을 톡! 누르면 캐요'], ['🧱', '놓기 모드: 아래 칸에서 고르고 톡! 놓아요'],
  ['✋', '꾹 누르면 반대로 해요 (캐기↔놓기)'], ['⬆️', '점프! 물속에서는 위로 헤엄쳐요'],
  ['🎒', '가방에서 아래 6칸에 넣을 물건을 골라요'], ['🗺️', '오른쪽 위 지도를 누르면 크게 보여요'],
  ['⛰️', '산: 철, 금, 보석, 루비, 색깔 바위'], ['🌳', '숲: 참나무, 자작나무, 벚나무, 버섯'],
  ['🌼', '초원: 꽃, 풀, 호박, 수박, 건초'], ['❄️', '눈 나라: 눈, 얼음, 가문비나무, 에메랄드'],
  ['🏜️', '사막: 모래, 사암, 선인장, 붉은 흙벽'], ['🐠', '바다: 산호, 바다돌, 바다 등불'],
  ['🌙', '밤에는 좀비가 나와요! 집 안에 숨어요'], ['💗', '하트봉을 들고 화면을 누르면 하트가 뿅! 4번 맞히면 좀비를 물리쳐요 (맨손은 8번). 하트는 9칸까지 날아가요'], ['💥', '크립펑펑이는 가까이 오면 깜빡이다 2초 뒤 펑! 얼른 멀리 도망가요 (블록은 안 부서져요)'],
  ['🏹', '활을 들고 화면을 누르면 화살을 쏴요'], ['🔫', '터렛을 놓으면 좀비에게 하트를 자동으로 쏴요'],
  ['💖', '센 하트봉: 철, 황금(금 1개 선물), 얼음(꽁꽁), 불(활활), 보석(한 방!)'], ['🔨', '현무암 망치는 가까이 있는 괴물을 쾅! 옆 괴물도 같이 맞아요'], ['🎯', '불꽃 활, 얼음 활, 보석 활(화살 3개)은 활에 재료를 더해서 만들어요'],
  ['☃️', '눈덩이와 용암 폭탄은 들고 화면을 누르면 던져요. 용암 폭탄은 괴물만 맞고 블록은 안 부서져요'], ['📣', '왕확성기를 누르면 괴물이 뒤로 날아가요! 화난 왱왱이도 진정해요'],
  ['🤖', '터렛에 재료를 더하면 불꽃 터렛, 얼음 터렛, 레이저 터렛이 돼요'], ['🥤', '자판기와 돌 온천을 놓기 모드로 누르면 하트가 차요. 오락기와 스피커도 눌러 봐요!'], ['🤸', '트램펄린에 올라가면 슝! 점프를 누르고 있으면 더 높이 뛰어요'],
  ['🔥', '불빛 근처에는 좀비가 안 나와요'], ['🛏️', '침대를 누르면 잠자고 아침이 돼요'],
  ['🌊', '물속에 오래 있으면 숨(🫧)이 줄고 하트가 깎여요'], ['🐑', '양을 누르면 양털을 얻어요'],
  ['🎣', '바다 동물을 톡! 누르면 잡아서 가방에 넣어요'], ['💧', '캐기 모드로 물을 누르면 물을 퍼 담아요'],
  ['🏞️', '땅을 파고 물을 부어 연못을 만들고, 잡은 물고기를 물에 넣어 줘요'], ['🦈', '상어나 바다 괴물은 건드리면 화나서 계속 물어요! 땅으로 올라가면 진정해요'],
  ['🐋', '사막 바다엔 블룹, 초원 바다엔 엘그랜, 눈 나라 바다엔 메가 손괴물이 살아요! 멀리서 구경해요'], ['💥', '괴물 가까이 헤엄치면 하트가 3~4개 깎여요'], ['💡', '초원 바다 깊은 구덩이엔 전구 달팽이가 살아요! 쫓아오진 않지만 만지면 찌릿 ⚡ 하트 3개'],
  ['🎯', '블룹은 톡 누르면 50번에 1번 잡을 수 있어요'],
  ['🌋', '숲 아래쪽 땅길을 따라가면 화산섬! 빙글빙글 길로 꼭대기까지 올라가요. 용암은 뜨거워요'], ['🏙️', '사막 아래쪽 긴 다리를 건너면 도시! 빌딩 문으로 들어가면 계단으로 옥상까지 가요'],
  ['⛵', '판자 20개로 나무배를 만들어 들고 바다를 톡! 점프하면 내려요'], ['🚨', '도시에 가끔 왱왱이가 나타나 빌딩을 부숴요. 먼저 때리지 않으면 공격하지 않아요'], ['🌅', '산, 사막, 화산섬, 도시는 아침마다 처음 모습으로 돌아와요'],
  ['🌸', '양털 + 꽃 = 색깔 블록!'], ['🧨', '다이너마이트는 놓으면 2초 뒤 펑! 멀리 떨어져요'], ['🧟', '다이너마이트를 들고 좀비나 크립펑펑이를 누르면 몸에 붙어요! 한 방에 펑'],
];
let bookTab = '블록';
function renderBook() {
  document.querySelectorAll('#book .tab').forEach(t => t.classList.toggle('on', t.dataset.tab === bookTab));
  const body = $('bookBody');
  if (bookTab === 'help') { body.innerHTML = '<div class="help">' + HELP.map(h => `<div><b>${h[0]}</b>${h[1]}</div>`).join('') + '</div>'; return; }
  const list = RECIPES.map((r, i) => ({ r, i, ok: r.in.every(([id, n]) => has(id, n)) })).filter(o => o.r.cat === bookTab);
  list.sort((a, b) => b.ok - a.ok);
  body.innerHTML = '<div class="recipes">' + list.map(({ r, i, ok }) => {
    const ing = r.in.map(([id, n]) => `<span class="it">${img(id)}<span class="${has(id, n) ? 'ok' : 'no'}">${n}</span></span>`).join('<span>+</span>');
    return `<div class="card"><div class="cardTop">${img(r.out)}<div><div class="cardName">${BL[r.out].name}${r.n > 1 ? ' ×' + r.n : ''}</div><div class="cardDesc">${r.desc}</div></div></div>
      <div class="ing">${ing}<span>➜</span>${img(r.out)}</div>
      <button class="make" data-r="${i}" ${ok ? '' : 'disabled'}>${ok ? '🔨 만들기!' : '재료가 모자라요'}</button></div>`;
  }).join('') + '</div>';
}
$('bookBody').addEventListener('click', (e) => {
  const b = e.target.closest('.make'); if (!b || b.disabled) return;
  const r = RECIPES[+b.dataset.r];
  if (!r.in.every(([id, n]) => has(id, n))) return;
  if (!inf) r.in.forEach(([id, n]) => { inv[id] -= n; if (inv[id] <= 0) delete inv[id]; });
  if (!slots.includes(r.out) && slots.indexOf(0) < 0) slots[selSlot] = r.out;
  addItem(r.out, r.n, true); selSlot = Math.max(0, slots.indexOf(r.out)); renderHotbar(); sfx.craft();
  if (BL[r.out].shape !== 'item') setMode('place');
  toast(`${BL[r.out].name} ${r.n}개 만들었어요! 🎉`);
  const st = $('bookBody').scrollTop; renderBook(); $('bookBody').scrollTop = st;
});
document.querySelectorAll('#book .tab').forEach(t => t.addEventListener('click', () => { bookTab = t.dataset.tab; renderBook(); $('bookBody').scrollTop = 0; sfx.pop(); }));
const anyModal = () => ['book', 'menu', 'confirm', 'bag', 'coin', 'timePick', 'pin', 'parent'].some(id => !$(id).classList.contains('hidden'));
function openModal(id) { $(id).classList.remove('hidden'); paused = true; clearInputs(); }
function closeModal(id) { $(id).classList.add('hidden'); paused = anyModal(); }
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { closeModal(b.dataset.close); sfx.pop(); }));
$('btnBook').addEventListener('click', () => { renderBook(); openModal('book'); sfx.pop(); });
$('btnMenu').addEventListener('click', () => { renderMenu(); openModal('menu'); sfx.pop(); });
function renderMenu() {
  $('optInf').textContent = '♾️ 무한 블록: ' + (inf ? '켬' : '끔'); $('optInf').classList.toggle('on', inf);
  $('optSound').textContent = (soundOn ? '🔊' : '🔇') + ' 소리: ' + (soundOn ? '켬' : '끔');
}
$('optInf').addEventListener('click', () => { inf = !inf; renderMenu(); renderHotbar(); sfx.pop(); });
$('optSound').addEventListener('click', () => { soundOn = !soundOn; renderMenu(); sfx.pop(); });
$('optSave').addEventListener('click', () => { save(); toast('저장했어요! 💾'); closeModal('menu'); });
$('optTitle').addEventListener('click', () => { save(); closeModal('menu'); toTitle(); });
function ask(text, yes) {
  $('confirmText').textContent = text; openModal('confirm');
  $('confirmYes').onclick = () => { closeModal('confirm'); yes(); };
  $('confirmNo').onclick = () => closeModal('confirm');
}

// ================================================================ INTERACTION
const raycaster = new THREE.Raycaster(), _up = new V3(0, 1, 0);
function voxelRay(o, d, maxD, hitWater) {
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
  const sx = d.x > 0 ? 1 : -1, sy = d.y > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1;
  const tdx = Math.abs(1 / d.x), tdy = Math.abs(1 / d.y), tdz = Math.abs(1 / d.z);
  let tmx = d.x ? (d.x > 0 ? x + 1 - o.x : o.x - x) * tdx : Infinity;
  let tmy = d.y ? (d.y > 0 ? y + 1 - o.y : o.y - y) * tdy : Infinity;
  let tmz = d.z ? (d.z > 0 ? z + 1 - o.z : o.z - z) * tdz : Infinity;
  let t = 0, nx = 0, ny = 0, nz = 0;
  while (t <= maxD) {
    const id = get(x, y, z);
    if (id && (id !== B.water || hitWater)) return { x, y, z, id, nx, ny, nz, t };
    if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; nx = -sx; ny = 0; nz = 0; }
    else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; ny = -sy; nx = 0; nz = 0; }
    else { z += sz; t = tmz; tmz += tdz; nz = -sz; nx = 0; ny = 0; }
  }
  return null;
}
function planAt(sx, sy, alt) {
  raycaster.setFromCamera({ x: sx / innerWidth * 2 - 1, y: -(sy / innerHeight) * 2 + 1 }, camera);
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  const item = cur(), tool = item && BL[item].tool, animal = item && BL[item].animal;
  if ((tool === 'bow' || tool === 'throw' || tool === 'horn') && !alt) return { k: tool, o: o.clone(), d: d.clone() };
  if (tool === 'boat' && !alt && !boat.on) return { k: 'boat', hit: voxelRay(o, d, 7, true) };
  const m = alt ? (mode === 'mine' ? 'place' : 'mine') : mode;
  const camWet = get(Math.floor(o.x), Math.floor(o.y), Math.floor(o.z)) === B.water;
  const solidHit = voxelRay(o, d, 7);
  const hit = (!camWet && m === 'mine') || animal ? voxelRay(o, d, 7, true) : solidHit;
  let best = null, bt = solidHit ? solidHit.t : 6;
  const tmp = new V3();
  for (const mb of mobs) {
    if (mb.pos.distanceTo(o) > 9) continue;
    const c = mb.center(), hw = mb.w + .15, hh = mb.M.sea ? mb.h : mb.h / 2 + .1;
    hitBox.min.set(c.x - hw, c.y - hh, c.z - hw); hitBox.max.set(c.x + hw, c.y + hh, c.z + hw);
    if (raycaster.ray.intersectBox(hitBox, tmp)) { const t = tmp.distanceTo(o); if (t < bt) { bt = t; best = mb; } }
  }
  const mh = monsterHit(raycaster.ray, 90);
  if (mh && (!best || mh.t < bt) && (!solidHit || mh.t < solidHit.t) && !(animal && !alt)) return { k: 'monster', mon: mh.mon };
  if (best && !(animal && !alt)) return { k: 'mob', mob: best, tool };
  if (animal && !alt) return { k: 'release', hit, item };
  if (!hit) return { k: 'none', tool };
  if (hit.id === B.water && m === 'mine') return { k: 'scoop', hit };
  if (m === 'mine') return { k: 'mine', hit };
  return planPlace(hit);
}
function planPlace(h) {
  const o = BL[h.id];
  if (o.bed || o.door || o.use || h.id === B.tnt) return { k: 'use', hit: h };
  const sel = cur();
  if (!sel || !has(sel)) return { k: 'noitem', hit: h };
  if (BL[sel].shape === 'item') return { k: 'notplace', hit: h, sel };
  let tx = h.x + h.nx, ty = h.y + h.ny, tz = h.z + h.nz;
  if (o.plant && h.id !== sel) { tx = h.x; ty = h.y; tz = h.z; }
  const curId = get(tx, ty, tz);
  if (!inB(tx, ty, tz) || curId === sel || !(replaceable(curId) || (tx === h.x && ty === h.y && tz === h.z))) return { k: 'blocked', hit: h };
  const p = { k: 'place', hit: h, tx, ty, tz, sel, ok: true };
  if (BL[sel].solid && intersectsPlayer(tx, ty, tz)) { p.ok = false; p.why = '너무 가까워요! 한 걸음 뒤로 🚶'; }
  else if (BL[sel].door && (!inB(tx, ty + 1, tz) || !replaceable(get(tx, ty + 1, tz)))) { p.ok = false; p.why = '문은 2칸 높이가 필요해요'; }
  return p;
}
function act(sx, sy, alt) {
  if (player.dead || paused) return;
  const p = planAt(sx, sy, alt), hid = cur();
  if (hid && BL[hid].tool === 'wand' && wandAct(p)) return;
  switch (p.k) {
    case 'bow': {
      const w = BL[cur()], n = w.multi || 1, from = p.o.addScaledVector(p.d, .6); doSwing('bow'); sfx.bow();
      for (let i = 0; i < n; i++) shoot(from, p.d.clone().applyAxisAngle(_up, (i - (n - 1) / 2) * .09), 34, w.shot || 'arrow');
      return;
    }
    case 'throw': { const id = cur(); if (!has(id)) return; doSwing('place'); sfx.throwIt(); shoot(p.o.addScaledVector(p.d, .6), p.d.clone().setY(p.d.y + .12), 21, BL[id].shot); return useItem(id); }
    case 'horn': doSwing('bow'); return blowHorn();
    case 'mob':
      if (cur() === B.tnt && has(B.tnt) && p.mob.M.hostile) { doSwing('place'); return stickTnt(p.mob); }
      doSwing('mine'); sfx.swing(); return tapMob(p.mob, p.tool);
    case 'boat': return boardBoat(p.hit);
    case 'monster': doSwing('mine'); return tapMonster(p.mon);
    case 'release': doSwing('place'); return releaseAnimal(p.hit, p.item);
    case 'none': doSwing('mine'); sfx.swing(); return;
    case 'scoop': { // the sea never runs dry, ponds above sea level do
      const h = p.hit; doSwing('mine');
      if (h.y > SEA) setBlock(h.x, h.y, h.z, 0);
      addItem(B.water); sfx.splash(); burst(h.x + .5, h.y + .9, h.z + .5, 0x6ab8ff, 8, 1.5, .1, 2);
      return;
    }
    case 'mine': doSwing('mine'); return mine(p.hit);
    case 'use': doSwing('place'); return useBlock(p.hit);
    case 'noitem': toast('🎒 가방에서 블록을 골라요', 1500); return;
    case 'notplace': toast(BL[p.sel].tool === 'boat' ? '점프 버튼을 누르면 배에서 내려요 ⛵' : BL[p.sel].tool ? '들고 좀비를 눌러요!' : '만들기 재료예요 📖', 1500); return;
    case 'blocked': return;
    case 'place': if (!p.ok) { toast(p.why, 1300); return; } doSwing('place'); return doPlace(p);
  }
}
function releaseAnimal(hit, item) {
  if (!hit || hit.id !== B.water) { toast('물에 넣어 주세요 💧 (연못을 만들어 봐요)', 1800); return; }
  const type = BL[item].animal;
  const pm = new Mob(type, hit.x + .5, hit.y + (MOB[type].floor ? .2 : .5), hit.z + .5); pm.pet = true;
  useItem(item); sfx.splash(); burst(hit.x + .5, hit.y + .9, hit.z + .5, 0x6ab8ff, 14, 2, .12, 3);
  toast(MOB[type].name + '가 헤엄쳐요! 🐟', 1500);
}
function tapMob(m, tool) {
  const c = m.center();
  if (m.M.hostile) {
    const w = tool === 'hammer' ? BL[cur()] : null;
    if (w && w.slam) slam(m, w);
    damageZombie(m, w ? w.dmg || 1 : .5, m.pos.x - player.pos.x, m.pos.z - player.pos.z, w || {}); return;
  }
  if (m.M.sea) { // catch it into the bag
    burst(c.x, c.y, c.z, 0x9ad8ff, 14, 2, .12, 3); poof(m, 0xffffff); m.remove();
    addItem(ANIMAL_ID[m.type]); sfx.pop(); sfx.splash();
    toast(m.M.name + '를 잡았어요! 🎣 가방에 넣었어요', 1800);
    return;
  }
  if (m.type === 'sheep' && m.sheared <= 0) {
    m.sheared = 90; m.wool.visible = false; burst(c.x, c.y + .2, c.z, 0xffffff, 14, 2, .16, 3);
    addItem(B.wool, 1 + (rand() < .5 ? 1 : 0)); sfx.pop();
  } else sfx.animal();
  burst(c.x, c.y + .5, c.z, 0xff6fa8, 5, .6, .14, 2.5, 1, 1);
  if (!m.M.sea && m.onGround) m.vel.y = 5;
  toast(m.M.name + ' ' + ['💕', '😊', '✨'][(rand() * 3) | 0], 900);
}
function blockColor(id) { const o = BL[id]; if (o.shape === 'cube') return o.side === 0xffffff ? (o.top !== 0xffffff ? o.top : 0x9a9a9a) : o.side; return o.boxes ? o.boxes[o.boxes.length - 1][6] : (o.doorColor || 0x9a6a38); }
function removeBlock(x, y, z) {
  const id = get(x, y, z); const o = BL[id];
  let fill = 0;
  if (y <= SEA) for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) if (get(x + dx, y + dy, z + dz) === B.water) { fill = B.water; break; }
  setBlock(x, y, z, fill);
  if (o.door) { const py = o.top ? y - 1 : y + 1, pid = get(x, py, z); if (BL[pid] && BL[pid].door) setBlock(x, py, z, 0); }
}
function mine(h) {
  const o = BL[h.id];
  if (o.unbreak) { toast('이건 너무 단단해요! 💪', 1200); return; }
  if (litKey(h.x, h.y, h.z)) return;
  burst(h.x + .5, h.y + .5, h.z + .5, blockColor(h.id), 12);
  removeBlock(h.x, h.y, h.z);
  addItem(o.drop || h.id); sfx.dig(h.id);
  const up = get(h.x, h.y + 1, h.z);
  if (up && BL[up].shape === 'deco' && !BL[up].solid && !BL[up].door) { setBlock(h.x, h.y + 1, h.z, 0); addItem(BL[up].drop || up, 1, true); }
}
const replaceable = (id) => id === 0 || id === B.water;
function intersectsPlayer(x, y, z) {
  const p = player.pos;
  return x < p.x + player.w && x + 1 > p.x - player.w && z < p.z + player.w && z + 1 > p.z - player.w && y < p.y + player.h && y + 1 > p.y;
}
function useBlock(h) {
  const o = BL[h.id];
  if (o.bed) return useBed(h);
  if (o.door) return toggleDoor(h);
  if (o.use) return useFurniture(h, o.use);
  if (h.id === B.tnt) return lightTnt(h.x, h.y, h.z, 2);
}
function doPlace(p) {
  const { tx, ty, tz, sel } = p;
  if (BL[sel].door) { setBlock(tx, ty, tz, sel); setBlock(tx, ty + 1, tz, sel + 1); }
  else setBlock(tx, ty, tz, sel);
  useItem(sel);
  burst(tx + .5, ty + .5, tz + .5, blockColor(sel), 6, 1.5, .1, 1.5);
  sfx.place(sel);
  if (sel === B.tnt) lightTnt(tx, ty, tz, 2); // dynamite lights itself: boom 2 seconds after placing
}

// ---------- placing guide: see-through block where it will go, outline on the block you will dig
const ghostMat = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, transparent: true, opacity: .45, depthWrite: false });
const ghost = new THREE.Mesh(new THREE.BufferGeometry(), ghostMat); ghost.visible = false; ghost.renderOrder = 5; scene.add(ghost);
const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: .75 }));
outline.visible = false; outline.renderOrder = 6; scene.add(outline);
let aim = null, ghostId = 0;
function updatePreview(t) {
  ghost.visible = outline.visible = false;
  if (!aim || player.dead || paused) return;
  const p = planAt(aim.x, aim.y, false);
  if (p.k === 'mine' || p.k === 'scoop' || p.k === 'use') {
    outline.position.set(p.hit.x + .5, p.hit.y + .5, p.hit.z + .5); outline.scale.setScalar(1);
    outline.material.color.set(p.k === 'use' ? 0xffffff : 0x111111); outline.visible = true;
  } else if (p.k === 'place') {
    if (ghostId !== p.sel) { ghost.geometry = itemGeo(p.sel); ghostId = p.sel; }
    ghost.position.set(p.tx + .5, p.ty + .5, p.tz + .5); ghost.visible = true;
    ghostMat.color.set(p.ok ? 0xffffff : 0xff5050); ghostMat.opacity = .38 + Math.sin(t * 6) * .12;
    outline.position.copy(ghost.position); outline.scale.set(1, BL[p.sel].door ? 2 : 1, 1); if (BL[p.sel].door) outline.position.y += .5;
    outline.material.color.set(p.ok ? 0xffffff : 0xff3030); outline.visible = true;
  }
}
function toggleDoor(h) {
  const o = BL[h.id]; const by = o.top ? h.y - 1 : h.y; const base = o.base, open = !o.open;
  setBlock(h.x, by, h.z, base + (open ? 2 : 0));
  const tid = get(h.x, by + 1, h.z); if (BL[tid] && BL[tid].door) setBlock(h.x, by + 1, h.z, base + (open ? 3 : 1));
  tone(open ? 300 : 200, 0.12, 'triangle', 0.2, open ? 400 : 150);
}
function useBed(h) {
  spawn.set(h.x + .5, h.y + 1, h.z + .5);
  if (!isNight()) { toast('여기가 우리 집! 🏠 밤에 누르면 잘 수 있어요', 2200); sfx.pop(); return; }
  const s = $('sleep'); s.classList.remove('hidden'); requestAnimationFrame(() => s.classList.add('show')); paused = true;
  setTimeout(() => {
    time = 0.0; mobs.filter(m => m.M.hostile).forEach(m => m.remove()); player.hp = 10; regenZones();
    s.classList.remove('show'); setTimeout(() => { s.classList.add('hidden'); paused = anyModal(); }, 800);
    toast('좋은 아침이에요! ☀️'); sfx.day(); wasNight = false;
  }, 1800);
}

// ================================================================ DYNAMITE
const lit = [];
const litKey = (x, y, z) => lit.find(l => l.x === x && l.y === y && l.z === z);
const tntGeo = new THREE.BoxGeometry(1.04, 1.04, 1.04);
function lightTnt(x, y, z, t) {
  if (litKey(x, y, z)) return;
  const mesh = new THREE.Mesh(tntGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
  mesh.position.set(x + .5, y + .5, z + .5); scene.add(mesh);
  lit.push({ x, y, z, t, mesh }); if (t > 1) toast('🧨 2초 뒤에 펑! 멀리 도망가요!', 1500);
}
function updateTnt(dt) {
  for (let i = lit.length - 1; i >= 0; i--) {
    const l = lit[i]; l.t -= dt;
    l.mesh.visible = Math.sin(l.t * (l.t < 1 ? 30 : 12)) > 0;
    if (rand() < dt * 20) burst(l.x + .5, l.y + 1.05, l.z + .5, 0xffd040, 1, .5, .08, 2, 3, .4);
    if (rand() < dt * 6) sfx.fuse();
    if (get(l.x, l.y, l.z) !== B.tnt) { scene.remove(l.mesh); lit.splice(i, 1); continue; }
    if (l.t <= 0) { scene.remove(l.mesh); l.mesh.material.dispose(); lit.splice(i, 1); explode(l.x, l.y, l.z); }
  }
}
// dynamite stuck on a night monster: rides along on its body, then boom after 2 seconds
const stuck = [];
function stickTnt(m) {
  if (stuck.some(s => s.mob === m)) return;
  useItem(B.tnt); sfx.place(B.tnt);
  const mesh = new THREE.Mesh(itemGeo(B.tnt), matMob); mesh.scale.setScalar(.45);
  mesh.position.set(0, m.h * .55, m.w + .12); m.mesh.add(mesh);
  stuck.push({ mob: m, mesh, t: 2, last: m.center() });
  toast('🧨 ' + m.M.name + ' 몸에 다이너마이트를 붙였어요! 2초 뒤 펑! 도망가요!', 1800);
}
function updateStuck(dt) {
  for (let i = stuck.length - 1; i >= 0; i--) {
    const s = stuck[i]; s.t -= dt;
    const alive = mobs.includes(s.mob);
    if (alive) s.last = s.mob.center();
    s.mesh.visible = Math.sin(s.t * (s.t < 1 ? 30 : 12)) > 0;
    if (rand() < dt * 20) burst(s.last.x, s.last.y + .6, s.last.z, 0xffd040, 1, .5, .08, 2, 3, .4);
    if (rand() < dt * 6) sfx.fuse();
    if (s.t <= 0) {
      if (s.mesh.parent) s.mesh.parent.remove(s.mesh);
      stuck.splice(i, 1);
      explode(Math.floor(s.last.x), Math.floor(s.last.y), Math.floor(s.last.z));
    }
  }
}
function explode(cx, cy, cz) {
  setBlock(cx, cy, cz, 0);
  const removed = [];
  for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) for (let dz = -3; dz <= 3; dz++) {
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > 2.6 * 2.6 || (d2 > 2.0 * 2.0 && rand() < .5)) continue; // rough edge
    const x = cx + dx, y = cy + dy, z = cz + dz, id = get(x, y, z);
    if (!id || id === B.water || BL[id].unbreak) continue;
    if (id === B.tnt) { lightTnt(x, y, z, 0.3 + rand() * 0.4); continue; }
    setBlock(x, y, z, 0); removed.push([x, y, z]);
  }
  for (let pass = 0; pass < 4; pass++) for (const [x, y, z] of removed) {
    if (y > SEA || get(x, y, z) !== 0) continue;
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) if (get(x + dx, y + dy, z + dz) === B.water) { setBlock(x, y, z, B.water); break; }
  }
  burst(cx + .5, cy + .5, cz + .5, 0xffa030, 40, 7, .35, 6, 8, 1);
  burst(cx + .5, cy + .5, cz + .5, 0x555555, 30, 4, .45, 4, 2, 1.4);
  sfx.boom();
  const c = new V3(cx + .5, cy + .5, cz + .5);
  const pd = player.pos.distanceTo(c);
  shake = Math.max(shake, pd < 20 ? 0.6 * (1 - pd / 20) + .1 : 0);
  if (pd < 4.5) { hurtPlayer(2); const k = player.pos.clone().sub(c).normalize().multiplyScalar(10); player.vel.x += k.x; player.vel.z += k.z; player.vel.y = 7; }
  const sg = sirenOut(); if (sg && Math.hypot(sg.pos.x - c.x, sg.pos.z - c.z) < 5.5) hitSiren(sg, 10);
  for (const m of mobs.slice()) {
    const d = m.center().distanceTo(c); if (d > 5) continue;
    if (m.M.hostile) { poof(m, 0x6abf5a); m.remove(); }
    else if (!m.M.sea) { const k = m.pos.clone().sub(c).normalize().multiplyScalar(6); m.vel.x = k.x; m.vel.z = k.z; m.vel.y = 7; }
  }
}

// ================================================================ PLAYER + INPUT
function hurtPlayer(n) {
  if (player.dead || player.invul > 0) return;
  player.hp -= n; player.invul = 0.7; player.lastHurt = 0; shake = Math.max(shake, .25);
  sfx.hurt(); const f = $('flash'); f.style.opacity = 1; setTimeout(() => (f.style.opacity = 0), 160);
  if (player.hp <= 0) die();
}
function die() {
  fling = null;
  if (boat.on) leaveBoat(0, 0);
  player.dead = true; player.hp = 0; renderStatus();
  setTimeout(() => $('dead').classList.remove('hidden'), 500);
}
$('btnRespawn').addEventListener('click', () => {
  $('dead').classList.add('hidden');
  mobs.filter(m => m.M.hostile).forEach(m => m.remove());
  player.pos.copy(spawn); player.vel.set(0, 0, 0); player.hp = 10; player.air = 10; player.dead = false; zombieGrace = 25;
  for (let n = 0; boxHits(player) && n < 60; n++) player.pos.y += 1; // the bed was in a place that grew back
  sfx.day();
});

const keys = {};
let joyX = 0, joyY = 0, jumpHeld = false;
function clearInputs() { for (const k in keys) keys[k] = false; joyX = joyY = 0; jumpHeld = false; $('joyKnob').style.transform = ''; }
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (!running) return;
  if (e.code === 'KeyQ') setMode(mode === 'mine' ? 'place' : 'mine');
  if (e.code === 'KeyB') { if ($('book').classList.contains('hidden')) { renderBook(); openModal('book'); } else closeModal('book'); }
  if (e.code === 'KeyE') { if ($('bag').classList.contains('hidden')) { bagTarget = selSlot; renderBag(); openModal('bag'); } else closeModal('bag'); }
  if (e.code === 'KeyM') $('mapWrap').classList.toggle('big');
  if (/^Digit[1-6]$/.test(e.code)) { selSlot = +e.code.slice(5) - 1; renderHotbar(); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', clearInputs);
(function () {
  const joy = $('joy'), knob = $('joyKnob'); let pid = null, cx = 0, cy = 0;
  joy.addEventListener('pointerdown', (e) => { pid = e.pointerId; joy.setPointerCapture(pid); const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e); e.preventDefault(); });
  const move = (e) => {
    if (e.pointerId !== pid) return;
    let dx = e.clientX - cx, dy = e.clientY - cy; const R = 55, l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    joyX = dx / R; joyY = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
  };
  joy.addEventListener('pointermove', move);
  const end = (e) => { if (e.pointerId !== pid) return; pid = null; joyX = joyY = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
})();
(function () {
  const b = $('btnJump');
  b.addEventListener('pointerdown', (e) => { jumpHeld = true; b.setPointerCapture(e.pointerId); e.preventDefault(); });
  const up = () => { jumpHeld = false; };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
})();
(function () {
  const ptrs = new Map(); const SENS = 0.0055;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (!running) return;
    ac();
    if ($('mapWrap').classList.contains('big')) { $('mapWrap').classList.remove('big'); return; }
    if (e.button === 2) { act(e.clientX, e.clientY, true); return; }
    canvas.setPointerCapture(e.pointerId);
    const L = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, done: false };
    L.lp = setTimeout(() => { if (!L.moved && !L.done) { L.done = true; aim = null; act(L.sx, L.sy, true); } }, 480);
    ptrs.set(e.pointerId, L);
    aim = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    const L = ptrs.get(e.pointerId);
    if (!L) { if (e.pointerType === 'mouse' && running) aim = { x: e.clientX, y: e.clientY }; return; }
    if (paused) return;
    const dx = e.clientX - L.x, dy = e.clientY - L.y; L.x = e.clientX; L.y = e.clientY;
    if (Math.hypot(e.clientX - L.sx, e.clientY - L.sy) > 14) { L.moved = true; clearTimeout(L.lp); aim = null; }
    yaw -= dx * SENS; pitch = clamp(pitch - dy * SENS, -1.5, 1.5);
  });
  const end = (e) => {
    const L = ptrs.get(e.pointerId); if (!L) return; ptrs.delete(e.pointerId); clearTimeout(L.lp);
    if (!L.moved && !L.done && e.type === 'pointerup') act(L.sx, L.sy, false);
    aim = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null;
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') aim = null; });
})();
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

let moving = false;
function updatePlayer(dt) {
  if (player.dead) return false;
  let f = -joyY, s = joyX;
  if (keys.KeyW || keys.ArrowUp) f += 1; if (keys.KeyS || keys.ArrowDown) f -= 1;
  if (keys.KeyD || keys.ArrowRight) s += 1; if (keys.KeyA || keys.ArrowLeft) s -= 1;
  const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
  moving = l > 0.1 && player.onGround && !boat.on;
  const speed = player.inWater ? 2.6 : 4.4;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const wx = (fx * f + rx * s) * speed, wz = (fz * f + rz * s) * speed;
  const k = 1 - Math.pow(player.onGround ? 0.0005 : 0.05, dt);
  player.vel.x += (wx - player.vel.x) * k; player.vel.z += (wz - player.vel.z) * k;
  if (fling) updateFling(dt);
  else if (boat.on) updateBoat(dt, f, s);
  else {
  const jump = jumpHeld || keys.Space;
  if (jump && player.onGround && !player.inWater) player.vel.y = 8.2;
  if (jump && player.inWater) player.vel.y = Math.min(player.vel.y + 30 * dt, 3.6);
  const wasWater = player.inWater;
  const hit = physics(player, dt);
  if (hit && (f || s)) tryAutoJump(player, wx, wz);
  if (player.inWater && !wasWater && player.vel.y < -3) sfx.splash();
  if (player.pos.z > OD) touchLava();
  if (player.onGround && !fling) { // trampoline
    const id = get(Math.floor(player.pos.x), Math.floor(player.pos.y - .05), Math.floor(player.pos.z));
    if (id && BL[id].bounce) { player.vel.y = jump ? 17 : 12.5; player.onGround = false; sfx.boing(); burst(player.pos.x, player.pos.y, player.pos.z, 0xfdd835, 6, 1.5, .1, 2); }
  }
  }
  player.pos.x = clamp(player.pos.x, .4, W - .4); player.pos.z = clamp(player.pos.z, .4, D - .4);
  if (player.pos.y < -10) { player.pos.copy(spawn); player.vel.set(0, 0, 0); }

  const eye = player.pos.y + 1.55;
  const headWet = get(Math.floor(player.pos.x), Math.floor(eye), Math.floor(player.pos.z)) === B.water;
  if (headWet) {
    player.air = Math.max(0, player.air - dt / 1.2);
    if (player.air <= 0) { player.drown += dt; if (player.drown > 1.5) { player.drown = 0; player.invul = 0; hurtPlayer(1); } }
  } else { player.air = Math.min(10, player.air + dt * 5); player.drown = 0; }
  $('waterTint').style.opacity = headWet ? 1 : 0;
  scene.fog.near = headWet ? 1 : 45; scene.fog.far = headWet ? 22 : 95;

  player.invul -= dt; player.lastHurt += dt;
  if (player.lastHurt > 5 && player.hp < 10 && player.air > 0) { player.regen += dt; if (player.regen > 4) { player.regen = 0; player.hp = Math.min(10, player.hp + 1); } }

  camera.position.set(player.pos.x, eye, player.pos.z);
  if (shake > 0) { camera.position.x += (rand() - .5) * shake; camera.position.y += (rand() - .5) * shake; shake = Math.max(0, shake - dt * 1.5); }
  camera.rotation.y = yaw; camera.rotation.x = pitch;
  return headWet;
}

// ================================================================ DAY / NIGHT
const isNight = () => time >= 0.6 && time < 0.95;
let wasNight = false;
const SKY_DAY = new THREE.Color(0x8fd3ff), SKY_NIGHT = new THREE.Color(0x0b1330), SKY_DUSK = new THREE.Color(0xff9a6a), WATER_FOG = new THREE.Color(0x1f5fb0);
const sky = new THREE.Color();
function daylight(t) {
  if (t < 0.55) return 1; if (t < 0.63) return 1 - (t - 0.55) / 0.08 * 0.68;
  if (t < 0.92) return 0.32; return 0.32 + (t - 0.92) / 0.08 * 0.68;
}
function updateSky(dt, headWet) {
  time = (time + dt / DAY) % 1;
  const l = daylight(time);
  const dusk = Math.max(0, 1 - Math.abs(time - 0.59) / 0.05) + Math.max(0, 1 - Math.abs(time - 0.96) / 0.04);
  sky.copy(SKY_NIGHT).lerp(SKY_DAY, (l - .32) / .68).lerp(SKY_DUSK, Math.min(1, dusk) * .5);
  const fogc = headWet ? WATER_FOG : sky;
  renderer.setClearColor(fogc); scene.fog.color.copy(fogc);
  const lb = Math.min(1, l * (l < .9 ? 1.15 : 1));
  uDay.value.setRGB(l, l, lb);
  for (const m of tinted) {
    if (m.userData.base !== undefined) m.color.set(m.userData.base).multiplyScalar(l);
    else m.color.setRGB(l, l, lb);
  }
  const hid = cur(), handLight = hid && BL[hid].light;
  heldRoot.visible = !boat.on; // both hands are busy in the boat
  matHeld.color.setScalar(handLight ? 1 : Math.max(l, .75));
  const tt = performance.now() / 1000;
  uFlick.value = .93 + Math.sin(tt * 13) * Math.sin(tt * 7.3) * .07;
  if (handLight) uPL.value.set(player.pos.x, player.pos.y + 1.2, player.pos.z, handLight * .85); else uPL.value.set(0, -999, 0, 1);
  updateHalos(dt, l, tt);
  const cp = camera.position;
  const sa = time < 0.6 ? time / 0.6 * Math.PI : -1, ma = time >= 0.6 ? (time - 0.6) / 0.4 * Math.PI : -1;
  sun.visible = sa >= 0; moon.visible = ma >= 0;
  if (sun.visible) { sun.position.set(cp.x + Math.cos(sa) * 150, cp.y + Math.sin(sa) * 150, cp.z + 40); sun.lookAt(cp); }
  if (moon.visible) { moon.position.set(cp.x + Math.cos(ma) * 150, cp.y + Math.sin(ma) * 150, cp.z - 40); moon.lookAt(cp); }
  stars.position.copy(cp); stars.material.opacity = clamp((0.85 - l) * 1.6, 0, 1);
  clouds.position.x = ((performance.now() / 1000 * 0.8) % 420) - 80;
  const n = isNight();
  if (n && !wasNight) { toast('밤이 됐어요! 좀비와 크립펑펑이 조심! 🧟💥', 3000); sfx.night(); }
  if (!n && wasNight) { const r = regenZones(); toast(r ? '아침이 밝았어요! ☀️ 산, 사막, 화산섬, 도시가 새것처럼 돌아왔어요 🌋🏙️' : '아침이 밝았어요! ☀️', 2800); sfx.day(); }
  wasNight = n;
  $('clock').textContent = n ? '🌙' : (time > 0.52 ? '🌇' : '☀️');
}

// torch halos: soft warm glow sprites on the nearest lights at night
const haloTex = (function () {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,230,160,1)'); g.addColorStop(.35, 'rgba(255,190,90,.45)'); g.addColorStop(1, 'rgba(255,160,60,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const halos = [];
for (let i = 0; i < 24; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); sp.visible = false; sp.renderOrder = 4; scene.add(sp); halos.push(sp); }
let haloT = 0;
function updateHalos(dt, l, t) {
  const night = clamp((0.92 - l) / 0.55, 0, 1);
  haloT -= dt;
  if (haloT <= 0) {
    haloT = .4;
    const near = [];
    if (night > 0) for (const L of lights.values()) { const d = Math.hypot(L[0] - player.pos.x, L[2] - player.pos.z); if (d < 48) near.push([d, L]); }
    near.sort((a, b) => a[0] - b[0]);
    halos.forEach((h, i) => { const L = near[i] && near[i][1]; h.visible = !!L; if (L) { h.position.set(L[0], L[1] + .25, L[2]); h.userData.r = L[3]; } });
  }
  halos.forEach((h, i) => { if (!h.visible) return; h.material.opacity = night * (.55 + Math.sin(t * 9 + i * 1.7) * .08); h.scale.setScalar(1.6 + h.userData.r * .16); });
}

// ================================================================ MINIMAP
const mmCanvas = $('minimap'), mmCtx = mmCanvas.getContext('2d');
const mmOff = document.createElement('canvas'); mmOff.width = W; mmOff.height = D;
const mmOffCtx = mmOff.getContext('2d'); const mmImg = mmOffCtx.createImageData(W, D);
let mmReady = false, mmDirty = true, mmTimer = 0;
function mmSet(x, z) {
  let r = 30, g = 90, b = 180;
  for (let y = H - 1; y >= 0; y--) {
    const id = world[I(x, y, z)]; if (!id) continue;
    if (id === B.water) {
      let d = 0; while (y - d > 0 && world[I(x, y - d, z)] === B.water) d++;
      const t = clamp(d / 9, 0, 1); r = 90 - t * 60; g = 170 - t * 80; b = 240 - t * 40; break;
    }
    const o = BL[id]; let c = o.top !== undefined && o.top !== 0xffffff ? o.top : o.boxes ? o.boxes[o.boxes.length - 1][6] : o.doorColor || o.side || 0x888888;
    if (c === 0xffffff && o.side !== undefined) c = o.side === 0xffffff ? 0x9a9a9a : o.side;
    const sh = 0.72 + (y / H) * 0.6;
    r = ((c >> 16) & 255) * sh; g = ((c >> 8) & 255) * sh; b = (c & 255) * sh; break;
  }
  const o = (z * W + x) * 4; mmImg.data[o] = clamp(r, 0, 255); mmImg.data[o + 1] = clamp(g, 0, 255); mmImg.data[o + 2] = clamp(b, 0, 255); mmImg.data[o + 3] = 255;
  mmDirty = true;
}
function mmInit() { for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) mmSet(x, z); mmReady = true; }
function drawMinimap() {
  const wrap = $('mapWrap'), big = wrap.classList.contains('big');
  const cw = Math.round(mmCanvas.clientWidth * Math.min(2, devicePixelRatio || 1));
  if (mmCanvas.width !== cw) { mmCanvas.width = cw; mmCanvas.height = cw; }
  if (mmDirty) { mmOffCtx.putImageData(mmImg, 0, 0); mmDirty = false; }
  const ctx = mmCtx, span = big ? D : 150, sc = cw / span; // blocks shown from side to side
  const vx = big ? (W - D) / 2 : player.pos.x - span / 2, vz = big ? 0 : player.pos.z - span / 2;
  ctx.fillStyle = '#1f5fb0'; ctx.fillRect(0, 0, cw, cw);
  ctx.save(); ctx.translate(-vx * sc, -vz * sc);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mmOff, 0, 0, W * sc, D * sc);
  if (big) {
    ctx.font = `bold ${Math.round(cw / 26)}px sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.fillStyle = '#fff';
    ZONE_NAMES.forEach((n, i) => { const [x, z] = ZONE_CENTERS[i]; ctx.strokeText(n, x * sc, z * sc); ctx.fillText(n, x * sc, z * sc); });
    for (const m of mobs) { if (m.M.hostile) continue; ctx.fillStyle = m.M.sea ? '#bff' : '#fff'; ctx.fillRect(m.pos.x * sc - 1.5, m.pos.z * sc - 1.5, 3, 3); }
    ctx.fillStyle = '#ffd84a'; for (const t of turrets.values()) ctx.fillRect(t.x * sc - 3, t.z * sc - 3, 6, 6);
    ctx.fillStyle = '#ff6ab0'; ctx.fillRect(spawn.x * sc - 4, spawn.z * sc - 4, 8, 8);
  }
  ctx.fillStyle = '#ff2a2a';
  for (const m of mobs) if (m.M.hostile) { ctx.fillStyle = m.type === 'creep' ? '#7dff6a' : '#ff2a2a'; ctx.beginPath(); ctx.arc(m.pos.x * sc, m.pos.z * sc, Math.max(2.5, cw / 90), 0, 7); ctx.fill(); }
  for (const m of monsters) if (m.def.siren && m.gone <= 0) { ctx.fillStyle = '#ff9d2a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(m.pos.x * sc, m.pos.z * sc, Math.max(4, cw / 45), 0, 7); ctx.fill(); ctx.stroke(); }
  const px = player.pos.x * sc, pz = player.pos.z * sc, a = Math.atan2(-Math.cos(yaw), -Math.sin(yaw)), s = Math.max(6, cw / 30);
  ctx.save(); ctx.translate(px, pz); ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * .7, s * .65); ctx.lineTo(-s * .35, 0); ctx.lineTo(-s * .7, -s * .65); ctx.closePath();
  ctx.fillStyle = '#ffeb3b'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.restore();
  const zx = clamp(Math.floor(player.pos.x), 0, W - 1), zz = clamp(Math.floor(player.pos.z), 0, D - 1);
  $('zoneName').textContent = groundY(zx, zz) < 0 && player.pos.y < SEA + 1.5 ? '🌊 바다' : ZONE_NAMES[zoneMap[zz * W + zx]];
}
$('mapWrap').addEventListener('click', () => { $('mapWrap').classList.toggle('big'); sfx.pop(); drawMinimap(); });


// ================================================================ SAVE / LOAD
function save() {
  if (!running) return;
  try {
    const e = []; edits.forEach((v, k) => e.push(k, v));
    const pets = mobs.filter(m => m.pet).map(m => [m.type, +m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2)]);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ seed, d: D, edits: e, inv, slots, selSlot, pos: player.pos.toArray(), yaw, pitch, time, spawn: spawn.toArray(), inf, soundOn, hp: player.hp, pets }));
  } catch (err) { console.warn('save failed', err); }
}
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { return null; } }
setInterval(save, 15000);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
addEventListener('pagehide', save);

// ================================================================ PLAY TIME (parents) - same rules as 현동이 몬스터 (Merge)
// 시간 코인 확인 -> 30분/1시간 선택 -> 놀기. 시간이 끝나면 오늘은 잠김. 어른 비밀번호(4자리)로 열거나 다음날 0시에 저절로 풀림.
// 비밀번호와 시간 정보는 이 기기 안에만 저장됨 (인터넷으로 보내지 않음).
const PKEY = 'hyunicraft-parent';
function loadP() { const d = { pin: null, lockDate: null, sessionEnd: 0, warned: 0 }; try { return Object.assign(d, JSON.parse(localStorage.getItem(PKEY)) || {}); } catch (e) { return d; } }
let P = loadP();
function saveP() { try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch (e) { } }
const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
let lockedShown = false, lastTimerText = '';
function showOnly(id) { for (const s of ['lobbyStart', 'lobbyPlay']) $(s).classList.toggle('hidden', s !== id); }
function refreshLobby() {
  if (P.lockDate === dayKey()) return showLocked();
  if (P.sessionEnd > Date.now()) { showOnly('lobbyPlay'); $('btnContinue').classList.toggle('hidden', !loadSave()); }
  else if (P.sessionEnd && dayKey(P.sessionEnd) === dayKey()) return lockNow();
  else { if (P.lockDate || P.sessionEnd) { P.lockDate = null; P.sessionEnd = 0; saveP(); } showOnly('lobbyStart'); }
  $('pinHint').classList.toggle('hidden', !!P.pin);
}
function showLocked() {
  lockedShown = true; running = false;
  ['book', 'menu', 'confirm', 'bag', 'coin', 'timePick', 'parent'].forEach(id => $(id).classList.add('hidden'));
  paused = false;
  $('hud').classList.add('hidden'); $('title').classList.add('hidden'); $('dead').classList.add('hidden'); $('mapWrap').classList.remove('big');
  $('locked').classList.remove('hidden');
}
function lockNow() {
  save();
  P.lockDate = dayKey(); P.sessionEnd = 0; saveP();
  showLocked(); sfx.night();
}
function fmtLeft(ms) { const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return m + ':' + String(s).padStart(2, '0'); }
function checkTime() {
  if (lockedShown) {
    if (P.lockDate !== dayKey()) { P.lockDate = null; saveP(); lockedShown = false; $('locked').classList.add('hidden'); toTitle(); } // 다음날 0시 자동 풀림
    return;
  }
  if (!P.sessionEnd) return;
  const left = P.sessionEnd - Date.now();
  if (left <= 0) { lockNow(); return; }
  if (running) {
    if (left <= 60000 && P.warned < 2) { P.warned = 2; saveP(); toast('1분 남았어요!', 2500); tone(300, .3, 'square', .1, 200); }
    else if (left <= 300000 && P.warned < 1) { P.warned = 1; saveP(); toast('5분 남았어요!', 2500); sfx.pop(); }
  }
  const txt = fmtLeft(left);
  if (txt !== lastTimerText) {
    lastTimerText = txt;
    const t = $('timer'); t.textContent = '⏰ ' + txt;
    t.className = left <= 60000 ? 'warn' : left <= 300000 ? 'mid' : '';
    $('lobbyTime').textContent = '⏰ 남은 시간 ' + txt;
  }
}
// PIN pad
let PIN = null;
function openPin(purpose, onOk) { PIN = { purpose, step: 1, input: '', first: '', msg: '', onOk }; renderPin(); openModal('pin'); }
function renderPin() {
  if (!PIN) return;
  $('pinTitle').textContent = PIN.purpose === 'set' ? (PIN.step === 1 ? '어른 비밀번호 4자리를 정해요' : '한 번 더 눌러 주세요') : '어른 비밀번호를 눌러 주세요';
  $('pinDots').innerHTML = [0, 1, 2, 3].map(i => `<i class="${i < PIN.input.length ? 'on' : ''}"></i>`).join('');
  $('pinMsg').textContent = PIN.msg;
}
function pinShake() { const d = $('pinDots'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); tone(180, .2, 'square', .1, 120); }
function pinKey(k) {
  if (!PIN) return;
  if (k === '취소') { PIN = null; closeModal('pin'); sfx.pop(); return; }
  if (k === '←') { PIN.input = PIN.input.slice(0, -1); renderPin(); return; }
  if (PIN.input.length >= 4) return;
  PIN.input += k; tone(500 + Number(k) * 40, .06, 'sine', .12);
  if (PIN.input.length < 4) return renderPin();
  if (PIN.purpose === 'set') {
    if (PIN.step === 1) { PIN.first = PIN.input; PIN.input = ''; PIN.step = 2; PIN.msg = ''; }
    else if (PIN.input === PIN.first) { P.pin = PIN.input; saveP(); const f = PIN.onOk; PIN = null; closeModal('pin'); toast('비밀번호를 정했어요'); sfx.craft(); $('pinHint').classList.add('hidden'); if (f) f(); return; }
    else { PIN.step = 1; PIN.input = ''; PIN.first = ''; PIN.msg = '두 번 누른 숫자가 달라요. 다시 정해 주세요'; pinShake(); }
  } else if (PIN.input === P.pin) { const f = PIN.onOk; PIN = null; closeModal('pin'); sfx.craft(); if (f) f(); return; }
  else { PIN.input = ''; PIN.msg = '비밀번호가 달라요'; pinShake(); }
  renderPin();
}
$('pinPad').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '취소', '0', '←'].map(k => `<button data-k="${k}" class="${k === '취소' ? 'pc' : k === '←' ? 'pb' : ''}">${k}</button>`).join('');
$('pinPad').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) pinKey(b.dataset.k); });
addEventListener('keydown', (e) => {
  if ($('pin').classList.contains('hidden')) return;
  if (/^[0-9]$/.test(e.key)) pinKey(e.key); else if (e.key === 'Backspace') pinKey('←'); else if (e.key === 'Escape') pinKey('취소');
});
// lobby flow: 놀러 가기 -> (처음이면 비밀번호 정하기) -> 시간 코인? -> 30분/1시간 -> 새로 시작/이어하기
$('btnGo').addEventListener('click', () => {
  ac(); sfx.pop();
  if (!P.pin) openPin('set', () => openModal('coin')); else openModal('coin');
});
$('coinYes').addEventListener('click', () => { closeModal('coin'); openModal('timePick'); sfx.craft(); });
$('coinNo').addEventListener('click', () => { closeModal('coin'); tone(200, .25, 'triangle', .15, 150); toast('시간 코인을 넣고 다시 눌러 줘!', 2400); });
document.querySelectorAll('[data-mins]').forEach(b => b.addEventListener('click', () => {
  P.sessionEnd = Date.now() + (+b.dataset.mins) * 60000; P.warned = 0; saveP(); lastTimerText = '';
  closeModal('timePick'); sfx.day(); refreshLobby(); checkTime();
}));
function openParent() { sfx.pop(); openPin(P.pin ? 'ask' : 'set', () => { renderParent(); openModal('parent'); }); }
function renderParent() { const on = P.sessionEnd > Date.now(); $('optMore').classList.toggle('hidden', !on); $('optEnd').classList.toggle('hidden', !on); }
function refreshLobbyIfTitle() { if (!running && !lockedShown) refreshLobby(); }
$('btnParent').addEventListener('click', openParent);
$('optParent').addEventListener('click', () => { closeModal('menu'); openParent(); });
$('optMore').addEventListener('click', () => { P.sessionEnd += 600000; P.warned = 0; saveP(); lastTimerText = ''; toast('10분 늘었어요'); closeModal('parent'); refreshLobbyIfTitle(); });
$('optEnd').addEventListener('click', () => { closeModal('parent'); lockNow(); });
$('optPin').addEventListener('click', () => { closeModal('parent'); openPin('set', null); });
$('btnUnlock').addEventListener('click', () => openPin('ask', () => { P.lockDate = null; saveP(); lockedShown = false; $('locked').classList.add('hidden'); toTitle(); toast('잠금을 풀었어요'); }));

// ================================================================ LOBBY SCENE (title background, drawn in code)
const lobby = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .1, 400), t: 0, built: false, fish: [] };
lobby.scene.fog = new THREE.Fog(0x8fd3ff, 60, 140);
function buildLobby() {
  const S = 40, HH = 24, arr = new Uint8Array(S * HH * S), A = (x, y, z) => (y * S + z) * S + x;
  const ok = (x, y, z) => x >= 0 && z >= 0 && x < S && z < S && y >= 0 && y < HH;
  const g = (x, y, z) => ok(x, y, z) ? arr[A(x, y, z)] : 0, put = (x, y, z, id) => { if (ok(x, y, z)) arr[A(x, y, z)] = id; };
  const hs = [];
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const d = Math.hypot(x - S / 2 + .5, z - S / 2 + .5) / (S / 2);
    const mtn = Math.max(0, fbm(x / 8 + 30, z / 8, 2, 78) - .5) * 26 * (1 - d) * smoothstep(.2, .5, Math.hypot(x - 20, z - 20) / 20);
    let h = Math.floor(3 + (1 - smoothstep(.55, 1, d)) * (4 + fbm(x / 9, z / 9, 3, 77) * 4) + mtn);
    if (Math.hypot(x - 20, z - 21) < 6) h = 7;
    h = clamp(h, 1, HH - 4); hs[z * S + x] = h;
    for (let y = 0; y <= h; y++) put(x, y, z, y < h - 2 ? B.stone : y < h ? B.dirt : h <= 5 ? B.sand : h >= 15 ? B.snow : h >= 11 ? (hash2(x >> 1, z >> 1, 5) < .3 ? 14 + ((hash2(x >> 1, z >> 1, 6) * 10) | 0) : B.stone) : B.grass);
    for (let y = h + 1; y <= 5; y++) put(x, y, z, B.water);
  }
  // little house
  for (let x = 17; x <= 23; x++) for (let z = 18; z <= 24; z++) for (let y = 8; y <= 10; y++) if (x === 17 || x === 23 || z === 18 || z === 24) put(x, y, z, B.planks);
  for (let x = 16; x <= 24; x++) for (let z = 17; z <= 25; z++) put(x, 11, z, B.brick);
  for (let x = 17; x <= 23; x++) for (let z = 18; z <= 24; z++) put(x, 12, z, B.red);
  put(20, 8, 24, B.door); put(20, 9, 24, B.door + 1); put(17, 9, 21, B.glass); put(23, 9, 21, B.glass); put(21, 9, 24, B.glass); put(19, 9, 24, B.glass);
  put(22, 8, 25, B.torch); put(18, 8, 25, B.flower_r); put(19, 8, 26, B.flower_y); put(22, 8, 26, B.flower_p);
  const rr = mulberry32(5);
  for (let i = 0; i < 70; i++) {
    const x = (2 + rr() * (S - 4)) | 0, z = (2 + rr() * (S - 4)) | 0, h = hs[z * S + x];
    if (g(x, h, z) !== B.grass || g(x, h + 1, z) || Math.hypot(x - 20, z - 21) < 7) continue;
    if (i % 3 === 0) {
      const th = 4, log = i % 2 ? B.cherrylog : B.log, lf = i % 2 ? B.cherryleaves : B.leaves;
      for (let k = 1; k <= th; k++) put(x, h + k, z, log);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.abs(dx) + Math.abs(dz) <= (dy === 1 ? 1 : 3) && !g(x + dx, h + th + dy, z + dz)) put(x + dx, h + th + dy, z + dz, lf);
    } else put(x, h + 1, z, [B.flower_r, B.flower_y, B.flower_b, B.flower_p, B.tallgrass, B.tallgrass][i % 6]);
  }
  const mb = new MB(), mw = new MB(); let x, y, z;
  const nb = (dx, dy, dz) => { const X = x + dx, Y = y + dy, Z = z + dz; if (Y < 0) return B.stone; if (!ok(X, Y, Z)) return Y <= 5 ? B.water : 0; return arr[A(X, Y, Z)]; };
  curLights = [];
  for (y = 0; y < HH; y++) for (z = 0; z < S; z++) for (x = 0; x < S; x++) { const id = arr[A(x, y, z)]; if (id) emitBlock(mb, mw, id, x - S / 2, y, z - S / 2, nb); }
  lobby.scene.add(new THREE.Mesh(mb.geometry(), matSolid), new THREE.Mesh(mw.geometry(), matWater));
  // open sea around the island (a ring so it does not cover the island's own water)
  const seaMat = new THREE.MeshBasicMaterial({ color: 0x3d8fe8 });
  for (const [x0, z0, x1, z1] of [[-300, -300, 300, -S / 2], [-300, S / 2, 300, 300], [-300, -S / 2, -S / 2, S / 2], [S / 2, -S / 2, 300, S / 2]]) {
    const pg = new THREE.PlaneGeometry(x1 - x0, z1 - z0); pg.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(pg, seaMat); m.position.set((x0 + x1) / 2, 5.88, (z0 + z1) / 2); lobby.scene.add(m);
  }
  const place = (type, x0, z0, rot) => { const h = hs[(z0 + S / 2) * S + (x0 + S / 2)]; const m = new THREE.Mesh(mobGeo(type), matMob); m.position.set(x0 + .5, h + 1, z0 + .5); m.rotation.y = rot; lobby.scene.add(m); };
  place('sheep', -6, 4, .5); place('sheep', -8, 6, 2); place('pig', 5, 8, -1); place('cow', -4, -6, 1); place('chicken', 2, 7, 3); place('rabbit', -2, 9, 0); place('penguin', 8, -3, 2);
  const swim = (type, x0, y0, z0, rot) => { const m = new THREE.Mesh(mobGeo(type), matMob); m.position.set(x0, y0, z0); m.rotation.y = rot; lobby.scene.add(m); return m; };
  lobby.fish = [swim('dolphin', -26, 5.7, 4, 1.5), swim('greatwhite', 24, 5.5, -14, 3), swim('turtle', 22, 5.7, 20, 2.4), swim('whaleshark', -24, 5.2, -22, 0), swim('marlin', 6, 5.6, -28, 1.2)];
  lobby.built = true;
}
function renderLobby(dt) {
  if (!lobby.built) buildLobby();
  lobby.t += dt;
  const a = lobby.t * .07, r = 42;
  lobby.cam.aspect = innerWidth / innerHeight; lobby.cam.updateProjectionMatrix();
  lobby.cam.position.set(Math.cos(a) * r, 22, Math.sin(a) * r); lobby.cam.lookAt(0, 11, 0);
  lobby.fish.forEach((f, i) => { f.position.x += Math.sin(f.rotation.y) * dt * .8; f.position.z += Math.cos(f.rotation.y) * dt * .8; f.rotation.y += dt * .15; f.position.y += Math.sin(lobby.t * 2 + i) * dt * .15; });
  uDay.value.setRGB(1, 1, 1); matMob.color.setRGB(1, 1, 1);
  renderer.setClearColor(0x8fd3ff);
  renderer.clear(); renderer.render(lobby.scene, lobby.cam);
}

// ================================================================ START / TITLE
function buildLogo() {
  const cols = ['#ff5a5a', '#ff9d2a', '#ffd23a', '#5ccf5a', '#3ab8ff', '#7a6aff', '#ff7ac0'];
  $('logo').innerHTML = [...'혀니크라프트'].map((c, i) => `<span style="color:${cols[i % cols.length]};animation-delay:${i * 0.12}s">${c}</span>`).join('');
}
function toTitle() {
  running = false; $('hud').classList.add('hidden'); $('title').classList.remove('hidden'); $('mapWrap').classList.remove('big');
  refreshLobby();
}
function chunkDist(i) { const c = chunks[i]; return Math.hypot(c.cx - player.pos.x, c.cz - player.pos.z); }
function startGame(fresh) {
  ac();
  if (!(P.sessionEnd > Date.now())) { refreshLobby(); return; }
  try { const el = document.documentElement; if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => { }); } catch (e) { }
  $('title').classList.add('hidden'); $('loading').classList.remove('hidden');
  setTimeout(() => {
    const sv = fresh ? null : loadSave();
    fling = null; boat.on = false; if (boat.mesh) boat.mesh.visible = false;
    mobs.slice().forEach(m => m.remove()); lit.splice(0).forEach(l => scene.remove(l.mesh));
    projs.splice(0).forEach(p => scene.remove(p.mesh)); [...turrets.keys()].forEach(removeTurret);
    seed = sv ? sv.seed : (Math.random() * 1e9) | 0;
    edits = new Map(); mmReady = false;
    generate(seed);
    baseWorld = world.slice(); // the untouched world, used to regrow mountain and desert every morning
    scanLights();
    if (sv) for (let i = 0; i < sv.edits.length; i += 2) {
      const sd = sv.d || OD, k = sv.edits[i], v = sv.edits[i + 1], x = k % W, z = ((k / W) | 0) % sd, y = (k / (W * sd)) | 0;
      setBlock(x, y, z, v);
    }
    mmInit();
    spawn = sv && sv.spawn ? new V3().fromArray(sv.spawn) : findSpawn();
    player.pos.copy(sv ? new V3().fromArray(sv.pos) : spawn); player.vel.set(0, 0, 0);
    chunks.forEach(c => (c.dirty = true));
    for (let i = 0; i < chunks.length; i++) if (chunkDist(i) < (SMALL ? 40 : 56)) buildChunk(i);
    player.hp = sv && sv.hp > 0 ? sv.hp : 10; player.air = 10; player.dead = false; lastHearts = -1; lastAir = -1;
    yaw = sv ? sv.yaw : 0; pitch = sv ? sv.pitch : -0.15; time = sv ? sv.time : 0.03;
    inv = sv ? sv.inv : { [B.bed]: 1, [B.planks]: 6, [B.torch]: 4, [B.wand]: 1 };
    slots = sv && sv.slots ? sv.slots : [B.wand, B.planks, B.torch, B.bed, 0, 0];
    selSlot = sv && sv.selSlot !== undefined ? sv.selSlot : 1;
    inf = sv ? !!sv.inf : false; soundOn = sv ? sv.soundOn !== false : true;
    wasNight = isNight(); zombieGrace = 20;
    spawnAnimals(); initMonsters();
    if (sv && sv.pets) for (const [type, x, y, z] of sv.pets) if (MOB[type]) new Mob(type, x, y, z).pet = true;
    renderHotbar(); setMode('mine'); renderStatus(); lastTimerText = '';
    $('loading').classList.add('hidden'); $('hud').classList.remove('hidden');
    running = true; paused = false;
    if (fresh) { save(); toast('혀니크라프트에 온 걸 환영해요! 📖 책을 눌러 봐요', 3500); }
  }, 60);
}
$('btnNew').addEventListener('click', () => {
  if (loadSave()) ask('새 세상을 만들까요? 지금 세상은 사라져요!', () => { localStorage.removeItem(SAVE_KEY); startGame(true); });
  else startGame(true);
});
$('btnContinue').addEventListener('click', () => startGame(false));

// ================================================================ LOOP
let last = performance.now(), visT = 0;
const VIS = SMALL ? 96 : 118;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  checkTime();
  if (running && !paused) {
    const headWet = updatePlayer(dt);
    updateSky(dt, headWet);
    const t = now / 1000;
    for (const m of mobs.slice()) m.update(dt, t);
    updateZombieSpawns(dt);
    updateSeaRespawn(dt);
    updateMonsters(dt, t);
    updateVolcano(dt);
    updateTnt(dt);
    updateStuck(dt);
    updateProjectiles(dt);
    updateTurrets(dt);
    updateGear(dt);
    renderStatus();
    mmTimer -= dt; if (mmTimer <= 0) { mmTimer = 0.25; drawMinimap(); }
  }
  updateParticles(dt);
  if (running) {
    // build the nearest dirty chunks first, within a small time budget
    const t0 = performance.now(); let guard = 0;
    while (performance.now() - t0 < 8 && guard++ < 6) {
      let bi = -1, bd = 1e9;
      for (let i = 0; i < chunks.length; i++) if (chunks[i].dirty) { const d = chunkDist(i); if (d < bd && d < VIS + 24) { bd = d; bi = i; } }
      if (bi < 0) break; buildChunk(bi);
    }
    visT -= dt;
    if (visT <= 0) { visT = 0.3; for (let i = 0; i < chunks.length; i++) { const v = chunkDist(i) < VIS, c = chunks[i]; if (c.mesh) c.mesh.visible = v; if (c.wmesh) c.wmesh.visible = v; if ((c.mesh || c.wmesh) && chunkDist(i) > VIS + 70) dropChunk(c); } }
    updateHeld(dt, moving);
    updatePreview(now / 1000);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(heldScene, heldCam);
  } else if (!$('title').classList.contains('hidden') || lockedShown) renderLobby(dt);
}

buildLogo();
buildIcons();
toTitle();
requestAnimationFrame(frame);
// debug handle for testing in a browser console
window.HC = { get LANDS() { return LANDS; }, boat, boardBoat, leaveBoat, sirenArrive, sirenOut, hitSiren, tapSiren, findSmash, groundY, setYaw: (a, b = 0) => { yaw = a; pitch = b; }, setKey: (k, v) => { keys[k] = v; }, chunks, get player() { return player; }, get mobs() { return mobs; }, setTime: (t) => { time = t; }, noGrace: () => { zombieGrace = 0; zombieTimer = 0; },
  setBlock, get, lightTnt, B, BL, get inv() { return inv; }, get slots() { return slots; }, get turrets() { return turrets; }, zoneAt: (x, z) => zoneMap[z * W + x], addItem,
  get lights() { return lights; }, get projs() { return projs; }, get monsters() { return monsters; }, DEEP, deepDist, Mob, blowHorn, useFurniture, updateStuck, updateTnt, regenZones, get edits() { return edits; }, stepMonsters: (dt) => updateMonsters(dt, performance.now() / 1000), get P() { return P; }, saveP, MOB, act,
  look: (x, y, z) => { const e = player.pos.y + 1.55, dx = x - player.pos.x, dy = y - e, dz = z - player.pos.z; yaw = Math.atan2(-dx, -dz); pitch = Math.atan2(dy, Math.hypot(dx, dz)); },
  selectItem: (id) => { if (!slots.includes(id)) slots[selSlot] = id; selSlot = slots.indexOf(id); renderHotbar(); } };
})();
