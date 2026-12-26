// Dollhouse world builder. Everything you see that is not a menu is made here:
// the house shell, the yard, the people, the food plants, and the furniture loaded from furniture.bin.
// Units: 1 unit is roughly 0.6 m. The house sits 1 unit back from the middle of the lot.
// Furniture models: KayKit (Kay Lousberg) and Tiny Treats (Isa Lousberg), both CC0.
import * as THREE from './three-kit.js';

const { RoundedBoxGeometry, mergeGeometries } = THREE;
const UP = new THREE.Vector3(0, 1, 0);
export const HOUSE_Z = -1;

// ---------- small helpers ----------

// Seeded random numbers, so the same house always lays the same stones.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rand(rng, lo, hi) { return lo + (hi - lo) * rng(); }
function pick(rng, list) { return list[Math.floor(rng() * list.length) % list.length]; }

// A colour from a palette, nudged a little so no two pieces match exactly.
function variedColor(rng, palette, amount = 0.06) {
  const c = new THREE.Color(pick(rng, palette)), hsl = {};
  c.getHSL(hsl);
  return c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + rand(rng, -amount, amount), 0, 1));
}

// Three close shades of one picked colour, for roofs, floors and siding.
function shadesOf(color) {
  return [-0.035, 0, 0.035].map(step => '#' + new THREE.Color(color).offsetHSL(0, 0, step).getHexString());
}

// Every stone, plank and shingle is this one soft-edged cube, stretched.
let softCube = null;
function softCubeGeometry() {
  if (!softCube) softCube = new RoundedBoxGeometry(1, 1, 1, 1, 0.12);
  return softCube;
}

function softBox(w, h, d, radius = 0.06, segments = 2) {
  return new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
}

export function clay(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...extra });
}

// Many copies of one shape, drawn in a single call.
class InstanceBatch {
  constructor(geometry, material) { this.geometry = geometry; this.material = material; this.matrices = []; this.colors = []; }
  add(matrix, color) { this.matrices.push(matrix.clone()); this.colors.push(color.clone()); }
  build() {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, Math.max(1, this.matrices.length));
    mesh.count = this.matrices.length;
    this.matrices.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, this.colors[i]); });
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    return mesh;
  }
}

function shadowed(object) {
  object.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return object;
}

// ---------- baking: hundreds of small parts become one or two fast meshes ----------

const PAINTED = clay('#ffffff', { vertexColors: true });
const PAINTED_TWO_SIDED = clay('#ffffff', { vertexColors: true, side: THREE.DoubleSide });

function canBake(o) {
  const m = o.material;
  return o.isMesh && !o.isInstancedMesh && !Array.isArray(m) && !m.map && !m.transparent && m.emissiveIntensity * (m.emissive.r + m.emissive.g + m.emissive.b) === 0;
}

function paintedGeometry(o, toGroup) {
  const source = o.geometry, geo = new THREE.BufferGeometry(), count = source.attributes.position.count;
  geo.setAttribute('position', source.attributes.position.clone());
  geo.setAttribute('normal', source.attributes.normal.clone());
  const colors = new Float32Array(count * 3), own = o.material.vertexColors && source.attributes.color;
  for (let i = 0; i < count; i++) {
    colors[i * 3] = own ? own.getX(i) : o.material.color.r;
    colors[i * 3 + 1] = own ? own.getY(i) : o.material.color.g;
    colors[i * 3 + 2] = own ? own.getZ(i) : o.material.color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(source.index ? [...source.index.array] : Array.from({ length: count }, (_, i) => i));
  return geo.applyMatrix4(toGroup);
}

export function bake(group) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert(), out = new THREE.Group(), oneSided = [], twoSided = [];
  out.position.copy(group.position); out.quaternion.copy(group.quaternion); out.scale.copy(group.scale);
  const keep = [];
  group.traverse(o => {
    if (!o.isMesh) return;
    const toGroup = inverse.clone().multiply(o.matrixWorld);
    if (canBake(o)) (o.material.side === THREE.DoubleSide ? twoSided : oneSided).push(paintedGeometry(o, toGroup));
    else keep.push([o, toGroup]);
  });
  for (const [o, m] of keep) { m.decompose(o.position, o.quaternion, o.scale); out.add(o); }
  if (oneSided.length) out.add(new THREE.Mesh(mergeGeometries(oneSided), PAINTED));
  if (twoSided.length) out.add(new THREE.Mesh(mergeGeometries(twoSided), PAINTED_TWO_SIDED));
  shadowed(out);
  out.traverse(o => { if (o.isMesh && (o.material.transparent || o.userData.noShadow)) o.castShadow = false; });
  return out;
}

// Frees the phone's memory after something is rebuilt. Shapes shared by many things are kept.
export function disposeGroup(group) {
  group.traverse(o => {
    if (!o.geometry) return;
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry !== softCube) o.geometry.dispose();
    for (const material of [o.material].flat()) if (material !== PAINTED && material !== PAINTED_TWO_SIDED) { if (material.map) material.map.dispose(); material.dispose(); }
  });
}

// Copies of a furniture model share their shape, so let go of that first and free only this copy's colours.
export function disposeModel(mesh) {
  mesh.geometry.deleteAttribute('position'); mesh.geometry.deleteAttribute('normal'); mesh.geometry.setIndex(null);
  mesh.geometry.dispose();
}

// ---------- furniture.bin ----------

const models = new Map();

export async function loadFurniture(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('furniture did not load');
  const buffer = await response.arrayBuffer();
  const headLength = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headLength)));
  for (const [key, h] of Object.entries(head)) models.set(key, unpackModel(buffer, 4 + headLength, h));
}

function unpackModel(buffer, start, h) {
  const packed = new Uint16Array(buffer, start + h.p, h.v * 3), positions = new Float32Array(h.v * 3);
  for (let i = 0; i < positions.length; i++) positions[i] = h.min[i % 3] + packed[i] / 65535 * (h.max[i % 3] - h.min[i % 3]);
  const bytes = new Uint8Array(buffer, start + h.c, h.v * 3), colors = new Float32Array(h.v * 3);
  for (let i = 0; i < colors.length; i++) colors[i] = toLinear(bytes[i] / 255);
  return {
    min: h.min, max: h.max,
    parts: h.parts.filter(([, size], i) => i === 0 || size > 20).slice(0, 5).map(([color]) => color),
    position: new THREE.BufferAttribute(positions, 3),
    normal: new THREE.BufferAttribute(Float32Array.from(new Int8Array(buffer, start + h.n, h.v * 3), n => n / 127), 3),
    index: new THREE.BufferAttribute(new Uint16Array(buffer, start + h.x, h.i), 1),
    colors, partOf: new Uint8Array(buffer, start + h.k, h.v),
  };
}

function toLinear(s) { return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }
function brightness(r, g, b) { return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

export function modelInfo(key) { return models.get(key); }

// tint looks like { 0: '#74a7ff' }: colour-part number to new colour.
export function makeModel(key, tint) {
  const model = models.get(key), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', model.position); geo.setAttribute('normal', model.normal); geo.setIndex(model.index);
  geo.setAttribute('color', new THREE.BufferAttribute(model.colors.slice(), 3));
  const mesh = shadowed(new THREE.Mesh(geo, PAINTED));
  if (tint) tintModel(mesh, key, tint);
  return mesh;
}

// Repaints parts of a model but keeps its light-to-dark shading.
export function tintModel(mesh, key, tint) {
  const model = models.get(key), out = mesh.geometry.attributes.color;
  out.array.set(model.colors);
  for (const [part, color] of Object.entries(tint || {})) {
    const t = new THREE.Color(color), mean = new THREE.Color(model.parts[part] || '#888888'), base = brightness(mean.r, mean.g, mean.b) || 0.1;
    for (let i = 0; i < model.partOf.length; i++) {
      if (model.partOf[i] !== Number(part)) continue;
      const shade = THREE.MathUtils.clamp(brightness(model.colors[i * 3], model.colors[i * 3 + 1], model.colors[i * 3 + 2]) / base, 0.45, 1.5);
      out.array[i * 3] = Math.min(1, t.r * shade); out.array[i * 3 + 1] = Math.min(1, t.g * shade); out.array[i * 3 + 2] = Math.min(1, t.b * shade);
    }
  }
  out.needsUpdate = true;
}

function placeModel(parent, key, x, y, z, turnDeg = 0, scale = 1) {
  const mesh = makeModel(key);
  mesh.position.set(x, y, z); mesh.rotation.y = THREE.MathUtils.degToRad(turnDeg); mesh.scale.setScalar(scale);
  parent.add(mesh);
  return mesh;
}

// ==================== THE HOUSE ====================

export const DIM = { W: 14, D: 10, H: 4.4, TC: 0.5, RISE: 4.4, OV: 0.7, VERGE: 0.55, QUOIN: 0.7, CUT_V: 0.5 };
DIM.RIDGE_Y = DIM.H + DIM.RISE;
DIM.SLOPE = DIM.RISE / (DIM.D / 2);

const JOINT = 0.07;                       // mortar gap between stones
const FIELD_STONE = ['#dccaa4', '#d0bc92', '#c8b48c', '#e0d2b2', '#bdad8e', '#cfc3a3', '#c3b79d', '#d6c093', '#b1a691'];
const DRESSED_STONE = ['#e6dcc4', '#ded2b6', '#eae1cb'];
const SLATE = ['#6c7c8c', '#788795', '#61717e', '#8592a0', '#6e7f8a', '#7a8a7d', '#727f93'];
const OAK = ['#c99b68', '#bf915e', '#d1a373', '#ba8b59', '#c5965f'];
const STYLES = {
  stone: {},
  farmhouse: { skin: 'boards', wall: ['#f6f4ee', '#f1efe8'], roof: ['#4a4f57', '#535861', '#454a52'], RISE: 5, door: '#b8463a', groove: '#96362c', shutter: '#3d4b55', slat: '#33404a', trimStone: ['#ffffff'], trim: '#ffffff' },
  cabin: { skin: 'logs', wall: ['#a87243', '#b47c4a', '#9c683b', '#b98452'], roof: ['#4f6e55', '#5a7a60', '#48664e'], door: '#7d2f2a', groove: '#641f1c', shutter: '#4f6e55', slat: '#41604a', trimStone: ['#7d5231', '#865a37'], trim: '#e9d9bb' },
  tudor: { skin: 'timber', wall: ['#573a28', '#5f412d'], roof: ['#9a5f46', '#a56a4f', '#8d553e', '#ab7355'], RISE: 5.5, door: '#4d6b4a', groove: '#3c563a', shutter: '#573a28', slat: '#472e1f', trimStone: ['#573a28'], trim: '#6b4a34', plaster: '#f4ebd8' },
  victorian: { skin: 'boards', wall: ['#dd9fb4', '#d997ad'], roof: ['#6a5a86', '#75658f', '#5f507a', '#8573a0'], RISE: 5.8, door: '#5b3f78', groove: '#4a3163', shutter: '#7e6aa6', slat: '#6c5993', trimStone: ['#fff6ef'], trim: '#fff6ef' },
  midcentury: { skin: 'boards', wall: ['#5fa39f', '#599c98'], roof: ['#e9e4d8', '#e2dccf', '#efeae0'], RISE: 1.2, OV: 1.4, door: '#e8833a', groove: '#cb6c28', shutter: '#e9b44c', slat: '#d49f38', trimStone: ['#f4efe4'], trim: '#f7f3ea' },
};
// What the house looks like right now. applyLook() fills this in before building.
const BASE_COLORS = { groove: '#2f7572', slat: '#7a9d8d', plaster: '#efe6d3', trim: '#f7f1e3', door: '#3f8f8b', shutter: '#8fb0a0', iron: '#3b3b40' };
const COLORS = { ...BASE_COLORS };
const LOOK = { skin: 'stone', stone: FIELD_STONE, dressed: DRESSED_STONE, siding: null, roof: SLATE, floor: OAK, paint: null };
const SNOWY_ROOF = ['#f4f8fb', '#eaf1f6', '#ffffff'];

function darker(color, amount) { return '#' + new THREE.Color(color).offsetHSL(0, 0, -amount).getHexString(); }

export function applyLook(look, season) {
  const style = STYLES[look.style];
  Object.assign(DIM, { RISE: style.RISE || 4.4, OV: style.OV || 0.7 });
  DIM.RIDGE_Y = DIM.H + DIM.RISE; DIM.SLOPE = DIM.RISE / (DIM.D / 2);
  Object.assign(COLORS, BASE_COLORS);
  for (const key of ['door', 'groove', 'shutter', 'slat', 'trim', 'plaster']) if (style[key]) COLORS[key] = style[key];
  if (look.door) { COLORS.door = look.door; COLORS.groove = darker(look.door, 0.08); }
  if (look.shutter) { COLORS.shutter = look.shutter; COLORS.slat = darker(look.shutter, 0.07); }
  LOOK.skin = style.skin || 'stone';
  LOOK.stone = look.walls ? shadesOf(look.walls) : FIELD_STONE;
  LOOK.siding = look.walls ? shadesOf(look.walls) : style.wall;
  LOOK.dressed = style.trimStone || DRESSED_STONE;
  LOOK.roof = season === 'winter' ? SNOWY_ROOF : look.roof ? shadesOf(look.roof) : style.roof || SLATE;
  LOOK.floor = look.floor ? shadesOf(look.floor) : OAK;
  LOOK.paint = new THREE.MeshStandardMaterial({ map: wallpaperTexture(look), roughness: 0.9 });
}

// One wallpaper tile is 2.2 units wide and one storey tall: pattern above the rail, plain colour below.
function wallpaperTexture(look) {
  const upper = look.paper || '#f6efdf', lower = look.panel || '#b7c7ac', railY = 512 * (1 - 1.45 / DIM.H);
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  const tile = drawPattern(look.pattern || 'plain', upper, look.accent || '#ffffff');
  g.drawImage(tile, 0, 0); g.drawImage(tile, 0, 256);
  g.fillStyle = lower; g.fillRect(0, railY, 256, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 2.2, 1 / DIM.H); t.anisotropy = 4;
  return t;
}


// ---------- walls ----------

function makeWall(name, origin, uDir, nDir, length, kind, openings) {
  const basis = new THREE.Matrix4().makeBasis(uDir, UP, nDir);
  const quat = new THREE.Quaternion().setFromRotationMatrix(basis);
  const toWorld = (u, v, n) => origin.clone().addScaledVector(uDir, u).addScaledVector(UP, v).addScaledVector(nDir, n);
  return { name, origin, uDir, nDir, length, kind, openings, quat, toWorld };
}

// Openings are given along each wall, measured from its left end as you face it from outside.
function makeWalls() {
  const { W, D } = DIM;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  return [
    makeWall('front', V(-W / 2, 0, D / 2), V(1, 0, 0), V(0, 0, 1), W, 'eave', [
      { type: 'arch', u0: 3.85, u1: 6.15, v0: 0, v1: 2.5, r: 1.15, door: true },
      { type: 'rect', u0: 8.9, u1: 11.5, v0: 1.5, v1: 3.4, shutters: true, box: true, cols: 3 },
      { type: 'rect', u0: 1.35, u1: 2.75, v0: 1.5, v1: 3.4, box: true, cols: 2 },
    ]),
    makeWall('right', V(W / 2, 0, D / 2), V(0, 0, -1), V(1, 0, 0), D, 'gable', [
      { type: 'rect', u0: 3.8, u1: 6.2, v0: 1.5, v1: 3.4, shutters: true, box: true, cols: 3 },
      { type: 'round', uc: 5, vc: 6.15, r: 0.62 },
    ]),
    makeWall('back', V(W / 2, 0, -D / 2), V(-1, 0, 0), V(0, 0, -1), W, 'eave', [
      { type: 'rect', u0: 2.0, u1: 4.4, v0: 1.6, v1: 3.4, cols: 3 },
      { type: 'rect', u0: 9.3, u1: 11.1, v0: 1.9, v1: 3.4, cols: 2 },
    ]),
    makeWall('left', V(-W / 2, 0, -D / 2), V(0, 0, 1), V(-1, 0, 0), D, 'gable', [
      { type: 'rect', u0: 6.5, u1: 8.3, v0: 1.5, v1: 3.4, cols: 2 },
    ]),
  ];
}

// A group whose own x/y/z are the wall's along / up / outward directions, so parts can be placed simply.
function wallSpace(wall, ...children) {
  const g = new THREE.Group();
  g.position.copy(wall.origin); g.quaternion.copy(wall.quat);
  children.forEach(c => g.add(c));
  return g;
}

function openingTop(o) { return o.type === 'arch' ? o.v1 + o.r : o.type === 'round' ? o.vc + o.r : o.v1; }
function openingBottom(o) { return o.type === 'round' ? o.vc - o.r : o.v0; }

// The stretch of wall an opening removes between heights v0 and v1 (or null if it doesn't reach that band).
function openingCut(o, v0, v1) {
  if (v1 <= openingBottom(o) + 1e-3 || v0 >= openingTop(o) - 1e-3) return null;
  if (o.type === 'round') {
    const dy = Math.min(Math.abs(v0 - o.vc), Math.abs(v1 - o.vc));
    const inside = v0 < o.vc && v1 > o.vc ? o.r : Math.sqrt(Math.max(0, o.r * o.r - dy * dy));
    return [o.uc - inside, o.uc + inside];
  }
  if (o.type === 'arch' && v0 >= o.v1 - 1e-3) {
    const dy = v0 - o.v1, half = Math.sqrt(Math.max(0, o.r * o.r - dy * dy)), c = (o.u0 + o.u1) / 2;
    return [c - half, c + half];
  }
  return [o.u0, o.u1];
}

function subtractSpan(spans, cut) {
  const out = [];
  for (const [a, b] of spans) {
    if (cut[1] <= a || cut[0] >= b) { out.push([a, b]); continue; }
    if (cut[0] > a) out.push([a, cut[0]]);
    if (cut[1] < b) out.push([cut[1], b]);
  }
  return out;
}

// Heights where stone courses start and end. Courses line up with every sill, head and arch spring.
function courseLevels(wall, bottom, top, rng) {
  const breaks = new Set([bottom, top]);
  if (wall.kind === 'gable' && top > DIM.H) breaks.add(DIM.H);
  for (const o of wall.openings) {
    for (const v of [openingBottom(o), o.type === 'arch' ? o.v1 : null, openingTop(o)]) {
      if (v !== null && v > bottom + 0.05 && v < top - 0.05) breaks.add(v);
    }
  }
  const sorted = [...breaks].sort((a, b) => a - b);
  const levels = [sorted[0]];
  for (let i = 0; i < sorted.length - 1; i++) {
    const span = sorted[i + 1] - sorted[i];
    const n = Math.max(1, Math.round(span / rand(rng, 0.42, 0.5)));
    for (let k = 1; k <= n; k++) levels.push(sorted[i] + span * k / n);
  }
  return levels;
}

// The solid stretches of one course, after the gable slope and the openings are taken out.
function solidSpans(wall, v0, v1, isCut, quoin) {
  let lo = quoin, hi = wall.length - quoin;
  if (wall.kind === 'gable' && !isCut && v1 > DIM.H + 1e-6) {
    const half = (DIM.RIDGE_Y - v1) / DIM.SLOPE - 0.14;
    if (half < 0.22) return [];
    lo = Math.max(lo, wall.length / 2 - half); hi = Math.min(hi, wall.length / 2 + half);
  }
  let spans = [[lo, hi]];
  for (const o of wall.openings) {
    const cut = openingCut(o, v0, v1);
    if (cut) spans = subtractSpan(spans, cut);
  }
  return spans;
}

function stoneMatrix(wall, u, v, n, w, h, d, rz = 0, rx = 0, ry = 0) {
  const q = wall.quat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)));
  return new THREE.Matrix4().compose(wall.toWorld(u, v, n), q, new THREE.Vector3(w, h, d));
}

function addFieldStone(wall, uc, vc, w, h, stones, rng) {
  const depth = rand(rng, 0.26, 0.36);
  const proud = rand(rng, 0.07, 0.14);      // how far the stone's face stands out of the mortar
  const m = stoneMatrix(wall, uc, vc, proud - depth / 2, w - JOINT, h - JOINT, depth, rand(rng, -0.014, 0.014), rand(rng, -0.035, 0.035), rand(rng, -0.035, 0.035));
  stones.add(m, variedColor(rng, LOOK.stone, 0.05));
}

function fillSpan(wall, a, b, v0, v1, stones, rng) {
  const span = b - a;
  if (span < 0.18) return;
  const n = Math.max(1, Math.round(span / rand(rng, 0.72, 1.08)));
  const weights = Array.from({ length: n }, () => rand(rng, 0.62, 1.38));
  const total = weights.reduce((sum, x) => sum + x, 0);
  let u = a;
  for (const weight of weights) {
    const w = span * weight / total;
    addFieldStone(wall, u + w / 2, (v0 + v1) / 2, w, v1 - v0, stones, rng);
    u += w;
  }
}

// Boards and logs run the whole length of each solid stretch; timber framing adds posts between rails.
function layCladding(wall, batch, rng, { bottom = 0, top, isCut = false }) {
  const step = LOOK.skin === 'boards' ? 0.34 : LOOK.skin === 'logs' ? 0.5 : 1.1;
  const n = Math.max(1, Math.round((top - bottom) / step)), h = (top - bottom) / n;
  for (let i = 0; i < n; i++) {
    const v0 = bottom + i * h, v1 = v0 + h;
    for (const [a, b] of solidSpans(wall, v0, v1, isCut, 0.1)) {
      if (b - a < 0.15) continue;
      if (LOOK.skin === 'boards') batch.add(stoneMatrix(wall, (a + b) / 2, (v0 + v1) / 2, 0.02, b - a, h + 0.05, 0.12, 0, -0.16), variedColor(rng, LOOK.siding, 0.012));
      if (LOOK.skin === 'logs') batch.add(stoneMatrix(wall, (a + b) / 2, (v0 + v1) / 2, 0.02, b - a, h + 0.02, 0.5), variedColor(rng, LOOK.siding, 0.03));
      if (LOOK.skin === 'timber') {
        batch.add(stoneMatrix(wall, (a + b) / 2, v0 + 0.1, 0.03, b - a, 0.2, 0.16), variedColor(rng, LOOK.siding, 0.02));
        const posts = Math.max(1, Math.round((b - a) / 1.1));
        for (let k = 0; k <= posts; k++) batch.add(stoneMatrix(wall, a + 0.1 + (b - a - 0.2) * k / posts, (v0 + v1) / 2, 0.03, 0.2, h, 0.15), variedColor(rng, LOOK.siding, 0.02));
      }
    }
  }
}

function layStoneField(wall, stones, rng, { bottom = 0, top, isCut = false, quoin = DIM.QUOIN } = {}) {
  const levels = courseLevels(wall, bottom, top, rng);
  for (let i = 0; i < levels.length - 1; i++) {
    for (const [a, b] of solidSpans(wall, levels[i], levels[i + 1], isCut, quoin)) fillSpan(wall, a, b, levels[i], levels[i + 1], stones, rng);
  }
}

// Outline of a wall as a flat shape, with the doorways notched out of the bottom edge and windows as holes.
function wallOutline(wall, top, withGable) {
  const s = new THREE.Shape();
  const doors = wall.openings.filter(o => o.type === 'arch').sort((a, b) => a.u0 - b.u0);
  s.moveTo(0, 0);
  for (const d of doors) {
    s.lineTo(d.u0, 0); s.lineTo(d.u0, d.v1);
    s.absarc((d.u0 + d.u1) / 2, d.v1, d.r, Math.PI, 0, true);
    s.lineTo(d.u1, 0);
  }
  s.lineTo(wall.length, 0);
  if (withGable && wall.kind === 'gable') { s.lineTo(wall.length, DIM.H); s.lineTo(wall.length / 2, DIM.RIDGE_Y); s.lineTo(0, DIM.H); }
  else { s.lineTo(wall.length, top); s.lineTo(0, top); }
  s.closePath();
  for (const o of wall.openings) {
    if (o.type === 'arch' || openingTop(o) > (withGable ? DIM.RIDGE_Y : top)) continue;
    const hole = new THREE.Path();
    if (o.type === 'round') hole.absarc(o.uc, o.vc, o.r, 0, Math.PI * 2, false);
    else { hole.moveTo(o.u0, o.v0); hole.lineTo(o.u1, o.v0); hole.lineTo(o.u1, o.v1); hole.lineTo(o.u0, o.v1); hole.closePath(); }
    s.holes.push(hole);
  }
  return s;
}

function floorSpans(wall) {
  let spans = [[0, wall.length]];
  for (const o of wall.openings) if (o.type === 'arch') spans = subtractSpan(spans, [o.u0, o.u1]);
  return spans;
}

function wallCore(wall, isCut) {
  const mat = clay(COLORS.plaster, { roughness: 0.95 });
  if (isCut) {
    const boxes = floorSpans(wall).map(([a, b]) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(b - a, DIM.CUT_V, DIM.TC), mat);
      box.position.set((a + b) / 2, DIM.CUT_V / 2, -DIM.TC / 2);
      return box;
    });
    return shadowed(wallSpace(wall, ...boxes));
  }
  const geo = new THREE.ExtrudeGeometry(wallOutline(wall, DIM.H, true), { depth: DIM.TC, bevelEnabled: false, curveSegments: 24 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = -DIM.TC;
  return shadowed(wallSpace(wall, mesh));
}

function interiorFinish(wall) {
  const geo = new THREE.ExtrudeGeometry(wallOutline(wall, DIM.H, false), { depth: 0.03, bevelEnabled: false, curveSegments: 24 });
  const skin = new THREE.Mesh(geo, [LOOK.paint, clay(COLORS.plaster)]);
  skin.position.z = -DIM.TC - 0.03;
  const trimMat = clay(COLORS.trim, { roughness: 0.6 });
  const parts = [skin];
  for (const [a, b] of floorSpans(wall)) {
    const base = new THREE.Mesh(softBox(b - a, 0.3, 0.09, 0.03), trimMat); base.position.set((a + b) / 2, 0.15, -DIM.TC - 0.07);
    const rail = new THREE.Mesh(softBox(b - a, 0.1, 0.07, 0.03), trimMat); rail.position.set((a + b) / 2, 1.45, -DIM.TC - 0.06);
    parts.push(base, rail);
  }
  return shadowed(wallSpace(wall, ...parts));
}

// ---------- dressed stone around openings ----------

function addWindowStones(wall, o, stones, rng) {
  const uc = (o.u0 + o.u1) / 2, w = o.u1 - o.u0;
  stones.add(stoneMatrix(wall, uc, o.v1 + 0.24, 0.06, w + 0.9, 0.46, 0.4), variedColor(rng, LOOK.dressed, 0.02));   // lintel
  stones.add(stoneMatrix(wall, uc, o.v0 - 0.11, 0.14, w + 0.5, 0.22, 0.56), variedColor(rng, LOOK.dressed, 0.02));  // sill
}

function addArchStones(wall, o, stones, rng) {
  const uc = (o.u0 + o.u1) / 2, ring = 0.6, rm = o.r + ring / 2 - 0.03, count = 11;
  for (let k = 0; k < count; k++) {
    const a = Math.PI * (k + 0.5) / count, key = k === (count - 1) / 2;
    const reach = rm + (key ? 0.06 : 0);
    stones.add(stoneMatrix(wall, uc + Math.cos(a) * reach, o.v1 + Math.sin(a) * reach, 0.03, Math.PI * rm / count - 0.05 + (key ? 0.08 : 0), ring + (key ? 0.16 : 0), 0.4, a - Math.PI / 2),
      variedColor(rng, LOOK.dressed, 0.025));
  }
  const rows = 5, h = o.v1 / rows;                        // jamb blocks down both sides of the doorway
  for (let k = 0; k < rows; k++) {
    const w = k % 2 === 0 ? 0.95 : 0.62;
    for (const side of [-1, 1]) {
      stones.add(stoneMatrix(wall, uc + side * (o.r + w / 2 - 0.02), (k + 0.5) * h, 0.03, w, h - JOINT, 0.4), variedColor(rng, LOOK.dressed, 0.025));
    }
  }
}

function addRoundStones(wall, o, stones, rng) {
  const count = 12, ring = 0.38, rm = o.r + ring / 2 - 0.02;
  for (let k = 0; k < count; k++) {
    const a = Math.PI * 2 * (k + 0.5) / count;
    stones.add(stoneMatrix(wall, o.uc + Math.cos(a) * rm, o.vc + Math.sin(a) * rm, 0.03, Math.PI * 2 * rm / count - 0.05, ring, 0.38, a - Math.PI / 2), variedColor(rng, LOOK.dressed, 0.025));
  }
}

// ---------- windows and door ----------

function glassMaterial() {
  return new THREE.MeshStandardMaterial({ color: '#d5ecf7', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
}

function bar(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(softBox(w, h, d, 0.025, 2), mat); m.position.set(x, y, z); return m;
}

function flowerBox(width, rng) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(softBox(width, 0.36, 0.5, 0.06), clay('#a9744f')));
  const soil = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.05, 0.38), clay('#5a3f2e')); soil.position.y = 0.17; g.add(soil);
  const petals = ['#f58fa9', '#ffd1dc', '#fff4f0', '#f7c948', '#e86a8a', '#c9a3e6'];
  const leafGeo = new THREE.SphereGeometry(0.13, 10, 8), bloomGeo = new THREE.SphereGeometry(0.1, 12, 10);
  for (let x = -width / 2 + 0.16; x < width / 2 - 0.1; x += 0.19) {
    const leaf = new THREE.Mesh(leafGeo, clay(variedColor(rng, ['#6fae5c', '#7fbb66', '#5f9e55'], 0.04)));
    leaf.position.set(x + rand(rng, -0.04, 0.04), 0.25 + rand(rng, 0, 0.06), rand(rng, -0.1, 0.12)); leaf.scale.set(1.1, 0.75, 1); g.add(leaf);
    const bloom = new THREE.Mesh(bloomGeo, clay(variedColor(rng, petals, 0.03), { roughness: 0.6 }));
    bloom.position.set(x + rand(rng, -0.05, 0.05), 0.37 + rand(rng, 0, 0.1), rand(rng, -0.06, 0.16)); bloom.scale.setScalar(rand(rng, 0.8, 1.15)); g.add(bloom);
  }
  return g;
}

function makeWindow(o, rng) {
  const g = new THREE.Group();
  const w = o.u1 - o.u0, h = o.v1 - o.v0, uc = (o.u0 + o.u1) / 2, vc = (o.v0 + o.v1) / 2;
  const frame = clay(COLORS.trim, { roughness: 0.55 }), F = 0.17, n = -0.16, depth = 0.2;
  g.add(bar(w, F, depth, frame, uc, o.v1 - F / 2, n), bar(w, F, depth, frame, uc, o.v0 + F / 2, n));
  g.add(bar(F, h, depth, frame, o.u0 + F / 2, vc, n), bar(F, h, depth, frame, o.u1 - F / 2, vc, n));
  for (let c = 1; c < o.cols; c++) g.add(bar(0.08, h - F, 0.1, frame, o.u0 + w * c / o.cols, vc, n));
  g.add(bar(w - F, 0.08, 0.1, frame, uc, o.v0 + h * 0.62, n));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - F, h - F), glassMaterial()); glass.position.set(uc, vc, n);
  glass.userData.noShadow = true; g.add(glass);
  if (o.shutters) {
    const mat = clay(COLORS.shutter, { roughness: 0.7 });
    for (const side of [-1, 1]) {
      const x = side < 0 ? o.u0 - 0.36 : o.u1 + 0.36;
      g.add(bar(0.56, h + 0.16, 0.09, mat, x, vc, 0.2));
      for (let k = 0; k < 6; k++) g.add(bar(0.4, 0.045, 0.03, clay(COLORS.slat), x, o.v0 + 0.22 + k * (h - 0.3) / 5.5, 0.255));
    }
  }
  if (o.box) { const fb = flowerBox(w + 0.25, rng); fb.position.set(uc, o.v0 - 0.42, 0.42); g.add(fb); }
  return g;
}

function makeRoundWindow(o) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(o.r - 0.05, 0.09, 12, 40), clay(COLORS.trim, { roughness: 0.55 })); ring.position.set(o.uc, o.vc, -0.14);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(o.r - 0.08, 40), glassMaterial()); glass.position.set(o.uc, o.vc, -0.16); glass.userData.noShadow = true;
  const cross = clay(COLORS.trim);
  g.add(ring, glass, bar(0.07, o.r * 2 - 0.1, 0.08, cross, o.uc, o.vc, -0.15), bar(o.r * 2 - 0.1, 0.07, 0.08, cross, o.uc, o.vc, -0.15));
  return g;
}

function archShape(half, spring) {
  const s = new THREE.Shape();
  s.moveTo(-half, 0); s.lineTo(half, 0); s.lineTo(half, spring);
  s.absarc(0, spring, half, 0, Math.PI, false);
  s.lineTo(-half, 0);
  return s;
}

// Returns the parts that stay put and, separately, the leaf that swings.
function makeDoor(o) {
  const fixed = new THREE.Group(), g = new THREE.Group();
  const uc = (o.u0 + o.u1) / 2, half = o.r - 0.1;
  const leafGeo = new THREE.ExtrudeGeometry(archShape(half, o.v1), { depth: 0.12, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 28 });
  const leaf = new THREE.Mesh(leafGeo, clay(COLORS.door, { roughness: 0.6 })); leaf.position.set(uc, 0.04, -0.34); g.add(leaf);
  const groove = clay(COLORS.groove);
  for (const x of [-0.63, -0.21, 0.21, 0.63]) {
    const top = o.v1 + Math.sqrt(half * half - x * x) - 0.06;
    g.add(bar(0.035, top - 0.08, 0.02, groove, uc + x, 0.04 + top / 2, -0.19));
  }
  const iron = clay(COLORS.iron, { roughness: 0.5, metalness: 0.3 });
  for (const y of [0.62, 2.28]) g.add(bar(0.95, 0.1, 0.035, iron, uc - half + 0.5, y, -0.18));
  const brass = new THREE.MeshStandardMaterial({ color: '#e0b860', roughness: 0.3, metalness: 0.7 });
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 16), brass); knob.position.set(uc + half - 0.3, 1.6, -0.15); g.add(knob);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 12, 36), clay(COLORS.trim)); ring.position.set(uc, 2.82, -0.19);
  const pane = new THREE.Mesh(new THREE.CircleGeometry(0.3, 36), new THREE.MeshStandardMaterial({ color: '#ffe9b0', emissive: '#ffcf70', emissiveIntensity: 0.25, roughness: 0.2 })); pane.position.set(uc, 2.82, -0.195);
  g.add(ring, pane);
  const frameShape = archShape(o.r, o.v1); frameShape.holes.push(archShape(half - 0.02, o.v1 - 0.0));
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(frameShape, { depth: 0.3, bevelEnabled: false, curveSegments: 28 }), clay('#6b4b34', { roughness: 0.8 }));
  frame.position.set(uc, 0, -0.42); fixed.add(frame);
  const step = new THREE.Mesh(softBox(3.3, 0.24, 1.2, 0.08), clay('#d9cdb3', { roughness: 0.9 })); step.position.set(uc, 0.12, 0.62); fixed.add(step);
  // wall lantern beside the door
  const lx = o.u1 + 0.98, ly = 2.85;
  fixed.add(bar(0.08, 0.08, 0.34, iron, lx, ly + 0.28, 0.3), bar(0.3, 0.06, 0.3, iron, lx, ly + 0.25, 0.44), bar(0.26, 0.05, 0.26, iron, lx, ly - 0.22, 0.44));
  const glow = new THREE.Mesh(softBox(0.2, 0.4, 0.2, 0.04), new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffc35c', emissiveIntensity: 1.2, roughness: 0.4 }));
  glow.position.set(lx, ly, 0.44); fixed.add(glow);
  const hinge = new THREE.Group();
  hinge.position.set(uc - half, 0, -0.3); g.position.set(half - uc, 0, 0.3); hinge.add(g);
  return { fixed, hinge };
}

// ---------- corners, floor, roof, chimney ----------

// Big corner stones. Each corner can be drawn full height or cut low.
function buildCorner(rng, c, isCut) {
  const stones = new InstanceBatch(softCubeGeometry(), clay('#ffffff', { roughness: 0.9 }));
  const { H, CUT_V } = DIM;
  const top = isCut ? CUT_V : H;
  const plain = LOOK.skin !== 'stone', n = plain ? 1 : Math.max(1, Math.round(top / 0.62)), h = top / n;
  for (let k = 0; k < n; k++) {
    const lx = plain ? 0.5 : k % 2 === 0 ? 1.5 : 0.9, lz = plain ? 0.5 : k % 2 === 0 ? 0.9 : 1.5;
    const sx = Math.sign(c.x), sz = Math.sign(c.z);
    const pos = new THREE.Vector3(c.x + sx * (0.13 - lx / 2), (k + 0.5) * h, c.z + sz * (0.13 - lz / 2));
    stones.add(new THREE.Matrix4().compose(pos, new THREE.Quaternion(), new THREE.Vector3(lx, h - JOINT, lz)), variedColor(rng, LOOK.dressed, 0.03));
  }
  return stones.build();
}

function buildFloor(rng) {
  const { W, D, TC } = DIM;
  const g = new THREE.Group();
  const x0 = -W / 2 + TC, x1 = W / 2 - TC, z0 = -D / 2 + TC, z1 = D / 2 - TC, PW = 0.5;
  const under = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.1, D - 0.2), clay('#6a4a33')); under.position.y = 0.03; under.receiveShadow = true; g.add(under);
  const planks = new InstanceBatch(softCubeGeometry(), clay('#ffffff', { roughness: 0.62 }));
  for (let z = z0; z < z1 - 1e-6; z += PW) {
    let x = x0 - rand(rng, 0, 2.6);
    while (x < x1) {
      const len = rand(rng, 2.6, 4.8), a = Math.max(x, x0), b = Math.min(x + len, x1);
      if (b - a > 0.12) {
        planks.add(new THREE.Matrix4().compose(new THREE.Vector3((a + b) / 2, 0.1, z + PW / 2), new THREE.Quaternion(), new THREE.Vector3(b - a - 0.02, 0.1, PW - 0.02)), variedColor(rng, LOOK.floor, 0.035));
      }
      x += len;
    }
  }
  g.add(planks.build());
  return g;
}

function buildRoof(rng) {
  const { W, D, OV, VERGE, RIDGE_Y, SLOPE } = DIM;
  const g = new THREE.Group();
  const shingles = new InstanceBatch(softCubeGeometry(), clay('#ffffff', { roughness: 0.72 }));
  const RW = W + 2 * VERGE, eaveZ = D / 2 + OV, theta = Math.atan(SLOPE), L = eaveZ / Math.cos(theta);
  const trim = clay(COLORS.trim, { roughness: 0.6 });
  for (const side of [1, -1]) {
    const a = new THREE.Vector3(side, 0, 0), b = new THREE.Vector3(0, Math.sin(theta), -side * Math.cos(theta));
    const nrm = new THREE.Vector3().crossVectors(a, b);
    const eave0 = new THREE.Vector3(-side * RW / 2, RIDGE_Y - eaveZ * SLOPE, side * eaveZ);
    const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, nrm));
    const at = (x, s, n) => eave0.clone().addScaledVector(a, x).addScaledVector(b, s).addScaledVector(nrm, n);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(RW - 0.12, L, 0.24), clay('#5d4737')); deck.quaternion.copy(quat); deck.position.copy(at(RW / 2, L / 2, -0.04)); g.add(deck);
    const rows = 12, e = L / rows, count = Math.round(RW / 0.92), sw = RW / count;
    for (let k = 0; k < rows; k++) {
      const len = Math.min(e * 1.55, L - k * e + 0.14);
      for (let i = -1; i <= count; i++) {
        const xa = Math.max(0, (i + (k % 2) * 0.5) * sw), xb = Math.min(RW, (i + 1 + (k % 2) * 0.5) * sw);
        if (xb - xa < 0.1) continue;
        const q = quat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08 + rand(rng, -0.012, 0.012), 0, rand(rng, -0.016, 0.016))));
        shingles.add(new THREE.Matrix4().compose(at((xa + xb) / 2, k * e + len / 2 - 0.14, 0.17 + rand(rng, 0, 0.02)), q, new THREE.Vector3(xb - xa - 0.04, len, 0.14)), variedColor(rng, LOOK.roof, 0.045));
      }
    }
    const fascia = new THREE.Mesh(softBox(RW + 0.1, 0.16, 0.44, 0.04), trim); fascia.quaternion.copy(quat); fascia.position.copy(at(RW / 2, -0.04, -0.06)); g.add(fascia);
    for (const x of [0.02, RW - 0.02]) {
      const board = new THREE.Mesh(softBox(0.18, L + 0.16, 0.52, 0.04), trim); board.quaternion.copy(quat); board.position.copy(at(x, L / 2, 0.0)); g.add(board);
    }
  }
  const caps = new InstanceBatch(new THREE.CylinderGeometry(0.31, 0.31, 1, 16), clay('#ffffff', { roughness: 0.7 }));
  const n = Math.round(RW / 0.95), cw = RW / n, lay = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
  for (let i = 0; i < n; i++) {
    caps.add(new THREE.Matrix4().compose(new THREE.Vector3(-RW / 2 + (i + 0.5) * cw, RIDGE_Y + 0.13, 0), lay, new THREE.Vector3(1, cw - 0.04, 1)), variedColor(rng, LOOK.roof, 0.03));
  }
  g.add(shingles.build(), caps.build());
  return shadowed(g);
}

function buildChimney(rng) {
  const g = new THREE.Group();
  const cx = 3.7, cz = -1.6, S = 1.5, bottom = DIM.H, top = DIM.RIDGE_Y + 2.1, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const stones = new InstanceBatch(softCubeGeometry(), clay('#ffffff', { roughness: 0.9 }));
  const faces = [
    makeWall('cf', V(cx - S / 2, 0, cz + S / 2), V(1, 0, 0), V(0, 0, 1), S, 'eave', []),
    makeWall('cr', V(cx + S / 2, 0, cz + S / 2), V(0, 0, -1), V(1, 0, 0), S, 'eave', []),
    makeWall('cb', V(cx + S / 2, 0, cz - S / 2), V(-1, 0, 0), V(0, 0, -1), S, 'eave', []),
    makeWall('cl', V(cx - S / 2, 0, cz - S / 2), V(0, 0, 1), V(-1, 0, 0), S, 'eave', []),
  ];
  for (const f of faces) layStoneField(f, stones, rng, { bottom, top, quoin: 0.03 });
  const core = new THREE.Mesh(new THREE.BoxGeometry(S - 0.04, top - bottom, S - 0.04), clay(COLORS.plaster)); core.position.set(cx, (top + bottom) / 2, cz);
  const cap = new THREE.Mesh(softBox(S + 0.5, 0.3, S + 0.5, 0.08), clay('#e3d8bf', { roughness: 0.9 })); cap.position.set(cx, top + 0.12, cz);
  g.add(core, cap, stones.build());
  for (const dx of [-0.36, 0.36]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.62, 20), clay('#c9744f')); pot.position.set(cx + dx, top + 0.56, cz); g.add(pot);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.05, 10, 24), clay('#b9643f')); lip.rotation.x = Math.PI / 2; lip.position.set(cx + dx, top + 0.86, cz); g.add(lip);
  }
  return shadowed(g);
}

// ---------- the whole house, in pieces that can be hidden or cut low ----------

function buildWall(wall, isCut) {
  const rng = makeRng(wall.length * 100 + wall.name.length), g = new THREE.Group();
  const stones = new InstanceBatch(softCubeGeometry(), clay('#ffffff', { roughness: 0.9 }));
  const layer = LOOK.skin === 'stone' ? layStoneField : layCladding;
  layer(wall, stones, rng, { top: isCut ? DIM.CUT_V : (wall.kind === 'gable' ? DIM.RIDGE_Y : DIM.H), isCut });
  g.add(wallCore(wall, isCut));
  let hinge = null;
  if (!isCut) {
    g.add(interiorFinish(wall));
    for (const o of wall.openings) {
      if (o.type === 'rect') { addWindowStones(wall, o, stones, rng); g.add(wallSpace(wall, makeWindow(o, rng))); }
      if (o.type === 'round') { addRoundStones(wall, o, stones, rng); g.add(wallSpace(wall, makeRoundWindow(o))); }
      if (o.type === 'arch') {
        addArchStones(wall, o, stones, rng);
        const door = makeDoor(o);
        g.add(wallSpace(wall, door.fixed));
        hinge = bake(door.hinge);
      }
    }
  }
  const baked = bake(g);
  baked.add(stones.build());
  if (hinge) baked.add(wallSpace(wall, hinge));
  return { group: baked, hinge };
}

const CORNERS = [
  { sx: 1, sz: 1, walls: ['front', 'right'] }, { sx: -1, sz: 1, walls: ['front', 'left'] },
  { sx: 1, sz: -1, walls: ['back', 'right'] }, { sx: -1, sz: -1, walls: ['back', 'left'] },
];

// Returns { group, walls: [{ name, facing, full, low }], corners: [...], roof, hinge }.
export function buildHouse(look, season) {
  applyLook(look, season);
  const group = new THREE.Group(), walls = [], corners = [];
  let hinge = null;
  for (const wall of makeWalls()) {
    const full = buildWall(wall, false), low = buildWall(wall, true);
    if (full.hinge) hinge = full.hinge;
    group.add(full.group, low.group);
    walls.push({ name: wall.name, facing: wall.nDir.clone(), full: full.group, low: low.group });
  }
  for (const c of CORNERS) {
    const spot = { x: c.sx * DIM.W / 2, z: c.sz * DIM.D / 2 };
    const full = buildCorner(makeRng(5), spot, false), low = buildCorner(makeRng(5), spot, true);
    group.add(full, low);
    corners.push({ walls: c.walls, full, low });
  }
  const roof = new THREE.Group();
  roof.add(bake(buildRoof(makeRng(9))), bake(buildChimney(makeRng(10))));
  group.add(bake(buildFloor(makeRng(8))), roof);
  group.position.z = HOUSE_Z;
  return { group, walls, corners, roof, hinge };
}

// Holes in the inside walls, in world coordinates, so pictures do not hang over windows.
export function wallHoles() {
  const toWorld = { front: u => -DIM.W / 2 + u, back: u => DIM.W / 2 - u, right: u => DIM.D / 2 - u + HOUSE_Z, left: u => -DIM.D / 2 + u + HOUSE_Z };
  const holes = {};
  for (const wall of makeWalls()) {
    holes[wall.name] = wall.openings.filter(o => o.type !== 'round').map(o => {
      const a = toWorld[wall.name](o.u0), b = toWorld[wall.name](o.u1);
      return { lo: Math.min(a, b) - 0.1, hi: Math.max(a, b) + 0.1, bottom: o.v0, top: openingTop(o) + 0.1 };
    });
  }
  return holes;
}

// ==================== THE YARD ====================

const SUMMER_PETALS = ['#f58fa9', '#ffd1dc', '#ffffff', '#f7c948', '#e86a8a', '#c9a3e6', '#f4a259', '#b9a2ea'];
const GREENS = ['#6fae5c', '#7fbb66', '#5f9e55', '#86c06d'];

function roundedRect(w, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

const SEASONS = {
  spring: { lawn: '#b4d98a', tree: '#f4b6c9', petals: ['#f7a8c0', '#ffffff', '#f7d154', '#c9a3e6'] },
  summer: { lawn: '#a5d17c' },
  autumn: { lawn: '#b9bd72', tree: '#dd8536', petals: ['#d9622b', '#e8a03a', '#a83c2c', '#f0c75a'] },
  winter: { lawn: '#eef4f8', tree: '#dfeaf0', bare: true },
};
const YARD = { petals: SUMMER_PETALS, lawn: '#a5d17c' };

// Repaints a tree model: foliage in one colour, the bottom of the trunk stays brown.
function repaintTree(tree, foliage) {
  tree.traverse(o => {
    if (!o.isMesh) return;
    o.geometry = o.geometry.clone();
    const pos = o.geometry.attributes.position, colors = [], c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const r = Math.hypot(pos.getX(i), pos.getZ(i)); c.set(r < 0.36 && pos.getY(i) < 1.5 ? '#7a5238' : foliage); colors.push(c.r, c.g, c.b); }
    o.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  });
}

function ball(g, color, r, x, y, z, sy = 1) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), clay(color)); m.position.set(x, y, z); m.scale.y = sy; g.add(m); return m; }

function seasonProps(season, frontZ) {
  const g = new THREE.Group();
  if (season === 'autumn') [[0.6, 2.5, 0.5], [1.5, 2.9, 0.36], [-3.9, 2.4, 0.45], [4.4, 3.2, 0.6], [5.4, 3.0, 0.4]].forEach(([x, z, r]) => { ball(g, '#e8792b', r, x, r * 0.75, frontZ + z, 0.78); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.25, 8), clay('#5f7a3a')); st.position.set(x, r * 1.55, frontZ + z); g.add(st); });
  if (season === 'winter') {
    const x = 3.6, z = frontZ + 3.0;
    ball(g, '#ffffff', 0.85, x, 0.7, z); ball(g, '#ffffff', 0.6, x, 1.8, z); ball(g, '#ffffff', 0.43, x, 2.6, z);
    [-0.14, 0.14].forEach(d => ball(g, '#2b2b30', 0.055, x + d + 0.12, 2.7, z + 0.38));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.4, 10), clay('#ec7f2c')); nose.position.set(x + 0.15, 2.58, z + 0.55); nose.rotation.x = Math.PI / 2; g.add(nose);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.12, 10, 28), clay('#c8433f')); scarf.rotation.x = Math.PI / 2; scarf.position.set(x, 2.25, z); g.add(scarf);
    const bulbs = ['#ff5a4d', '#ffd24d', '#58c46a', '#5aa9ff'];
    for (let i = 0; i < 34; i++) { const b = ball(g, bulbs[i % 4], 0.13, -7.3 + i * 0.443, 3.62 - (i % 2) * 0.12, frontZ + 0.95); b.material.emissive = new THREE.Color(bulbs[i % 4]); b.material.emissiveIntensity = 0.6; }
  }
  return shadowed(g);
}

function buildPlinth() {
  const g = new THREE.Group();
  const bevel = 0.2, depth = 1.15;
  const geo = new THREE.ExtrudeGeometry(roundedRect(27, 23, 3.2), { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 20 });
  geo.rotateX(Math.PI / 2);
  const top = new THREE.Mesh(geo, [clay(YARD.lawn, { roughness: 0.95 }), clay('#b98a62', { roughness: 0.95 })]);
  top.position.y = -bevel;
  const base = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRect(27.8, 23.8, 3.5), { depth: 0.45, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3, curveSegments: 20 }).rotateX(Math.PI / 2), clay('#8a6248'));
  base.position.y = -depth - bevel - 0.05;
  g.add(top, base);
  return shadowed(g);
}

// Stems, leaves and blooms for many flowers are drawn as three fast batches.
function makeFlowerBatches() {
  return {
    stems: new InstanceBatch(new THREE.CylinderGeometry(0.028, 0.034, 1, 6), clay('#ffffff')),
    leaves: new InstanceBatch(new THREE.SphereGeometry(0.5, 8, 6), clay('#ffffff')),
    blooms: new InstanceBatch(new THREE.SphereGeometry(0.5, 12, 10), clay('#ffffff', { roughness: 0.6 })),
  };
}

function addFlower(b, rng, x, z, tall) {
  const h = tall ? rand(rng, 0.95, 1.45) : rand(rng, 0.38, 0.7), q = new THREE.Quaternion();
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(rng, -0.09, 0.09), 0, rand(rng, -0.09, 0.09)));
  b.stems.add(new THREE.Matrix4().compose(new THREE.Vector3(x, h / 2, z), lean, new THREE.Vector3(1, h, 1)), variedColor(rng, GREENS, 0.03));
  const leafTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand(rng, 0, 6.28), 0.5));
  b.leaves.add(new THREE.Matrix4().compose(new THREE.Vector3(x + rand(rng, -0.05, 0.05), h * 0.35, z), leafTurn, new THREE.Vector3(0.3, 0.09, 0.15)), variedColor(rng, GREENS, 0.04));
  const color = variedColor(rng, YARD.petals, 0.03);
  if (tall) {                      // a spire of little blooms, like a foxglove or lupin
    for (let k = 0; k < 6; k++) {
      const s = 0.2 - k * 0.022;
      b.blooms.add(new THREE.Matrix4().compose(new THREE.Vector3(x + rand(rng, -0.03, 0.03), h * 0.55 + k * 0.13, z + rand(rng, -0.03, 0.03)), q, new THREE.Vector3(s, s * 0.9, s)), color);
    }
  } else {
    const s = rand(rng, 0.2, 0.3);
    b.blooms.add(new THREE.Matrix4().compose(new THREE.Vector3(x, h + 0.03, z), q, new THREE.Vector3(s, s * 0.72, s)), color);
    b.blooms.add(new THREE.Matrix4().compose(new THREE.Vector3(x, h + 0.03 + s * 0.3, z), q, new THREE.Vector3(s * 0.42, s * 0.3, s * 0.42)), new THREE.Color('#f6d04d'));
  }
}

function flowerBed(b, rng, x0, x1, z0, z1, count) {
  for (let i = 0; i < count; i++) {
    const z = rand(rng, z0, z1);
    addFlower(b, rng, rand(rng, x0, x1), z, z < z0 + (z1 - z0) * 0.45 && rng() < 0.55);
  }
}

// A rose trained up the wall and over the door: a stem, lots of small leaves, clusters of blooms.
function climbingRose(rng, zWall) {
  const g = new THREE.Group();
  const P = (x, y) => new THREE.Vector3(x, Math.min(y, 3.6), zWall + 0.29);
  // the door centre is at x = -2 in house space; the arch stones reach about 1.75 out from it
  const arch = deg => P(-2 + Math.cos(deg * Math.PI / 180) * 1.93, 2.5 + Math.sin(deg * Math.PI / 180) * 1.93);
  const paths = [
    [P(0.38, 0), P(0.3, 1.3), P(0.12, 2.6), arch(30), arch(60), arch(90), arch(120), arch(150), arch(172)],
    [P(0.38, 0), P(0.72, 1.2), P(0.98, 2.4), P(0.86, 3.5), P(1.5, 4.1), P(2.6, 4.2)],
    [P(0.3, 1.3), P(0.62, 1.9), P(0.9, 2.2), P(1.02, 3.0)],
  ];
  const leaves = new InstanceBatch(new THREE.SphereGeometry(0.5, 8, 6), clay('#ffffff'));
  const blooms = new InstanceBatch(new THREE.SphereGeometry(0.5, 12, 10), clay('#ffffff', { roughness: 0.55 }));
  const ROSE = ['#f28ba6', '#f7b3c4', '#ee7696', '#fbd0da'];
  for (const pts of paths) {
    const curve = new THREE.CatmullRomCurve3(pts);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.045, 6), clay('#7a5b3c')));
    const steps = Math.round(curve.getLength() * 16);
    for (let i = 0; i < steps; i++) {
      const p = curve.getPointAt(i / steps);
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(rng, -0.5, 0.5), rand(rng, 0, 6.28), rand(rng, -0.5, 0.5)));
      leaves.add(new THREE.Matrix4().compose(new THREE.Vector3(p.x + rand(rng, -0.3, 0.3), p.y + rand(rng, -0.26, 0.26), p.z + rand(rng, -0.02, 0.08)), turn, new THREE.Vector3(0.24, 0.07, 0.16)), variedColor(rng, GREENS, 0.05));
      if (rng() < 0.3 && p.y > 0.7) {
        const s = rand(rng, 0.17, 0.27);
        blooms.add(new THREE.Matrix4().compose(new THREE.Vector3(p.x + rand(rng, -0.26, 0.26), p.y + rand(rng, -0.2, 0.2), p.z + 0.1), new THREE.Quaternion(), new THREE.Vector3(s, s, s * 0.8)), variedColor(rng, ROSE, 0.03));
      }
    }
  }
  g.add(leaves.build(), blooms.build());
  return shadowed(g);
}

// Fence run between two points, with the model pieces stretched slightly so they fit exactly.
function fenceRun(parent, x0, z0, x1, z1) {
  const length = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(length / 2.5)), piece = length / n;
  const angle = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const f = placeModel(parent, 'house/fence_straight_long', x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, THREE.MathUtils.radToDeg(angle));
    f.scale.x = piece / 2.49;
  }
}

function scatter(parent, rng, key, count, zone, scale = [0.9, 1.3]) {
  for (let i = 0; i < count; i++) {
    const p = zone(rng);
    if (p) placeModel(parent, key, p[0], 0, p[1], rand(rng, 0, 360), rand(rng, scale[0], scale[1]));
  }
}

export const YARD_EDGE = { x0: -11.3, x1: 12.1, z0: -9.9, z1: 10.2 };

// Fences, path, flowers and lawn. Trees, benches and vegetable beds are furniture, so she can move them.
export function buildYard(seasonName) {
  const season = SEASONS[seasonName], rng = makeRng(77123), g = new THREE.Group();
  YARD.lawn = season.lawn; YARD.petals = season.petals || SUMMER_PETALS;
  const frontZ = HOUSE_Z + DIM.D / 2, doorX = -2, fz = 10.55, fxL = -12.4, fxR = 12.45;
  g.add(buildPlinth(), seasonProps(seasonName, frontZ));
  [[doorX + 0.1, frontZ + 2.0, 6], [doorX - 0.15, frontZ + 3.75, 184], [doorX + 0.1, frontZ + 5.5, -4]].forEach(([x, z, r]) => placeModel(g, 'park/cobble_stones_large', x, 0.02, z, r, 1.12));
  placeModel(g, 'house/doormat', doorX, 0.25, frontZ + 0.75, 0, 1.25);
  fenceRun(g, fxL, fz, doorX - 1.25, fz); fenceRun(g, doorX + 1.25, fz, fxR, fz); fenceRun(g, fxR, fz, fxR, -8.2);
  placeModel(g, 'house/gate_single', doorX + 1.0, 0, fz, -28);
  [[doorX - 1.25, fz], [doorX + 1.25, fz], [fxR, fz]].forEach(([x, z]) => placeModel(g, 'house/fence_post', x, 0, z, 0, 1.1));
  for (let z = -8.6; z < 3; z += 4.02) {
    const hedge = placeModel(g, 'park/hedge_straight_long', -12.2, 0, z + 2, 90);
    if (season.bare) repaintTree(hedge, season.tree);
  }
  if (season.bare) return bake(g);
  addPlanting(g, rng, frontZ, doorX);
  return g;
}

function addPlanting(g, rng, frontZ, doorX) {
  const b = makeFlowerBatches();
  flowerBed(b, rng, -6.9, -3.75, frontZ + 0.55, frontZ + 1.5, 34);
  flowerBed(b, rng, -0.2, 6.9, frontZ + 0.55, frontZ + 1.5, 60);
  const lawn = r => {
    const x = rand(r, -11.5, 11.8), z = rand(r, -9.8, 9.8);
    const onHouse = Math.abs(x) < DIM.W / 2 + 0.8 && z > HOUSE_Z - DIM.D / 2 - 0.8 && z < frontZ + 1.8;
    return onHouse || (Math.abs(x - doorX) < 1.6 && z > frontZ) ? null : [x, z];
  };
  scatter(g, rng, 'park/grass_A', 26, lawn); scatter(g, rng, 'park/grass_B', 24, lawn);
  scatter(g, rng, 'park/flower_A', 22, lawn, [1, 1.5]); scatter(g, rng, 'park/flower_B', 18, lawn, [1, 1.5]);
  const still = bake(g);
  g.clear();
  g.add(still, b.stems.build(), b.leaves.build(), b.blooms.build());
}

// The climbing rose belongs to the front wall, so it hides when that wall is cut low.
export function buildRose() { return bake(climbingRose(makeRng(4242), DIM.D / 2)); }

const TREES = { 'house/tree_large': 1, 'house/tree': 1, 'park/tree_large': 1, 'park/tree': 1, 'park/bush_large': 1, 'park/bush': 1 };
export function snowOnTree(mesh, key) { if (TREES[key]) repaintTree(mesh, SEASONS.winter.tree); }

export function buildSnowfall(count) {
  const rng = makeRng(3), spots = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { spots[i * 3] = rand(rng, -15, 15); spots[i * 3 + 1] = rand(rng, 0, 16); spots[i * 3 + 2] = rand(rng, -13, 13); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(spots, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.17, transparent: true, opacity: 0.9, depthWrite: false }));
}

export function moveSnowfall(snow, seconds) {
  const p = snow.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) - seconds * (0.9 + (i % 5) * 0.16);
    p.setY(i, y < 0 ? y + 16 : y);
    p.setX(i, p.getX(i) + Math.sin(y + i) * seconds * 0.25);
  }
  p.needsUpdate = true;
}

// ==================== PEOPLE AND PETS ====================

const HEAD = { rx: 0.55, ry: 0.52, rz: 0.53, y: 2.08 };

// ---------- fabric patterns (the "any colour, any pattern" idea) ----------

// Draws one repeating 256 pixel tile.
export function drawPattern(kind, base, accent) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  g.fillStyle = accent; g.strokeStyle = accent;
  if (kind === 'stripes') for (let y = 8; y < 256; y += 32) g.fillRect(0, y, 256, 13);
  if (kind === 'dots') for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(x * 32 + (y % 2 ? 16 : 0) + 8, y * 32 + 16, 6.5, 0, 7); g.fill(); }
  if (kind === 'gingham') { g.globalAlpha = 0.45; for (let i = 0; i < 256; i += 32) { g.fillRect(i, 0, 16, 256); g.fillRect(0, i, 256, 16); } g.globalAlpha = 1; }
  if (kind === 'floral') for (let i = 0; i < 26; i++) {
    const x = (i * 97) % 256, y = (i * 61 + (i % 3) * 23) % 256;
    for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(x + Math.cos(p * 1.257) * 7, y + Math.sin(p * 1.257) * 7, 5, 0, 7); g.fill(); }
    g.fillStyle = '#f6d04d'; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); g.fillStyle = accent;
  }
  return c;
}

function patternTexture(kind, base, accent) {
  const t = new THREE.CanvasTexture(drawPattern(kind, base, accent)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

function fabric(cloth, repeatU = 6, repeatV = 3) {
  if (!cloth.pattern || cloth.pattern === 'plain') return clay(cloth.color, { roughness: 0.85, side: THREE.DoubleSide });
  const map = patternTexture(cloth.pattern, cloth.color, cloth.accent || '#ffffff'); map.repeat.set(repeatU, repeatV);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide });
}

// ---------- body ----------

function lathe(profile, segments = 40) {
  const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
  return new THREE.LatheGeometry(curve.getPoints(36), segments);
}

function limb(radius, length, material) {       // a capsule hanging down from its top end
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 8, 18), material);
  m.position.y = -length / 2;
  return m;
}

function makeTorso(spec) {
  const g = new THREE.Group();
  if (spec.outfit.type === 'dress') {
    const dress = new THREE.Mesh(lathe([[0.001, 0.6], [0.5, 0.6], [0.58, 0.64], [0.5, 0.86], [0.345, 1.16], [0.36, 1.36], [0.3, 1.5], [0.13, 1.585], [0.001, 1.6]]), fabric(spec.outfit.top));
    dress.scale.z = 0.84; g.add(dress);
    if (spec.outfit.collar) { const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 10, 28), clay(spec.outfit.collar)); collar.rotation.x = Math.PI / 2; collar.position.y = 1.56; collar.scale.y = 0.84; g.add(collar); }
    if (spec.outfit.belt) { const belt = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 36), clay(spec.outfit.belt)); belt.rotation.x = Math.PI / 2; belt.position.y = 1.17; belt.scale.y = 0.84; g.add(belt); }
  } else {
    const hips = new THREE.Mesh(lathe([[0.001, 0.56], [0.33, 0.57], [0.385, 0.72], [0.375, 0.95], [0.001, 0.97]]), fabric(spec.outfit.bottom, 2, 1)); hips.scale.z = 0.84; g.add(hips);
    const top = new THREE.Mesh(lathe([[0.001, 0.86], [0.39, 0.86], [0.41, 0.95], [0.385, 1.2], [0.375, 1.38], [0.3, 1.5], [0.13, 1.585], [0.001, 1.6]]), fabric(spec.outfit.top)); top.scale.z = 0.86; g.add(top);
  }
  return g;
}

function makeArm(spec, skin, side) {
  const g = new THREE.Group();
  const sleeve = fabric(spec.outfit.top, 2, 2);
  if (spec.outfit.sleeves === 'short') { g.add(limb(0.125, 0.16, sleeve), limb(0.098, 0.56, skin)); }
  else g.add(limb(0.115, 0.56, sleeve));
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 14), skin); hand.position.y = -0.7; g.add(hand);
  g.position.set(side * 0.39, 1.47, 0);
  return g;
}

// ---------- head and face ----------

// A point on the front of the head at (dx, dy) from its centre, plus which way the surface faces there.
function onHead(dx, dy, lift = 0) {
  const t = 1 - (dx / HEAD.rx) ** 2 - (dy / HEAD.ry) ** 2;
  const z = HEAD.rz * Math.sqrt(Math.max(0.0001, t));
  const normal = new THREE.Vector3(dx / HEAD.rx ** 2, dy / HEAD.ry ** 2, z / HEAD.rz ** 2).normalize();
  return { position: new THREE.Vector3(dx, dy, z).addScaledVector(normal, lift), quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal) };
}

function stick(mesh, dx, dy, lift) {
  const spot = onHead(dx, dy, lift);
  mesh.position.copy(spot.position); mesh.quaternion.copy(spot.quaternion);
  return mesh;
}

function makeFace(spec, skin) {
  const g = new THREE.Group();
  const eyeMat = new THREE.MeshStandardMaterial({ color: spec.eyes || '#2f241f', roughness: 0.2 });
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.25 });
  for (const side of [-1, 1]) {
    const eye = stick(new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 16), eyeMat), side * 0.2, -0.03, -0.012); eye.scale.set(0.135, 0.185, 0.07); g.add(eye);
    const glint = stick(new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), white), side * 0.2 - 0.03, 0.025, 0.018); g.add(glint);
    const brow = stick(new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.1, 4, 8), clay(spec.hair.brow || spec.hair.color)), side * 0.2, 0.165, 0.004); brow.rotateZ(Math.PI / 2 + side * 0.12); g.add(brow);
    const blush = stick(new THREE.Mesh(new THREE.CircleGeometry(0.085, 24), clay(new THREE.Color(spec.skin).lerp(new THREE.Color('#f2707e'), 0.38))), side * 0.34, -0.17, 0.006);
    g.add(blush);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12), skin); ear.scale.set(0.5, 1, 0.8); ear.position.set(side * (HEAD.rx - 0.01), -0.03, 0); g.add(ear);
  }
  const mouth = stick(new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.017, 8, 20, Math.PI), clay('#b4524f')), 0, -0.19, 0.0); mouth.rotateZ(Math.PI); g.add(mouth);
  const nose = stick(new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), skin), 0, -0.1, 0.012); g.add(nose);
  return g;
}

function hairCap(mat, tilt = -0.56, cover = 0.5) {
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.585, 40, 20, 0, Math.PI * 2, 0, Math.PI * cover), mat);
  cap.scale.set(1, HEAD.ry / HEAD.rx + 0.02, HEAD.rz / HEAD.rx + 0.02); cap.rotation.x = tilt;
  return cap;
}

function blob(mat, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  return m;
}

const HAIR_STYLES = {
  bun(mat) {
    return [hairCap(mat), blob(mat, 0.56, 0.52, 0.56, 0, 0.56, -0.2), blob(mat, 0.78, 0.3, 0.36, -0.1, 0.33, 0.33, -0.55, 0, 0.3), blob(mat, 0.3, 0.42, 0.3, 0.44, 0.14, 0.18, 0, 0, -0.2)];
  },
  bob(mat) {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.63, 40, 16, Math.PI / 2 + 0.72, Math.PI * 2 - 1.44, Math.PI * 0.28, Math.PI * 0.44), mat); shell.scale.y = 1.05;
    const bangs = new THREE.Mesh(new THREE.SphereGeometry(0.592, 28, 8, Math.PI / 2 - 0.86, 1.72, Math.PI * 0.17, Math.PI * 0.19), mat);
    return [hairCap(mat, -0.5, 0.52), shell, bangs];
  },
  long(mat) {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.625, 40, 16, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, Math.PI * 0.28, Math.PI * 0.4), mat);
    const back = new THREE.Mesh(softBox(0.98, 1.25, 0.34, 0.16, 5), mat); back.position.set(0, -0.62, -0.36);
    return [hairCap(mat, -0.5, 0.52), shell, back, blob(mat, 0.24, 0.9, 0.26, -0.5, -0.45, 0.06), blob(mat, 0.24, 0.9, 0.26, 0.5, -0.45, 0.06), blob(mat, 0.7, 0.3, 0.34, 0.12, 0.34, 0.33, -0.55, 0, -0.32)];
  },
  curls(mat) {
    const parts = [hairCap(mat, -0.45, 0.5)];
    const count = 46;
    for (let i = 0; i < count; i++) {
      const y = 1 - 2 * (i + 0.5) / count, r = Math.sqrt(1 - y * y), a = i * 2.39996;
      const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      if (d.y < -0.35 || (d.z > 0.32 && d.y < 0.55)) continue;
      const s = 0.36 + ((i * 37) % 10) / 80;
      parts.push(blob(mat, s, s, s, d.x * 0.6, d.y * 0.6 + 0.05, d.z * 0.58));
    }
    return parts;
  },
  short(mat) {
    return [hairCap(mat, -0.42, 0.47), blob(mat, 0.74, 0.3, 0.44, 0.03, 0.44, 0.24, -0.4, 0, -0.12)];
  },
};

function makeAccessory(kind, spec) {
  const g = new THREE.Group();
  if (kind === 'glasses') {
    const mat = clay('#3a3038', { roughness: 0.35 });
    for (const side of [-1, 1]) g.add(stick(new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.017, 8, 28), mat), side * 0.2, -0.03, 0.05));
    const bridge = stick(new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.1, 4, 8), mat), 0, -0.01, 0.055); bridge.rotateZ(Math.PI / 2); g.add(bridge);
  }
  if (kind === 'sunhat') {
    const straw = clay('#ecd49c', { roughness: 0.9 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.0, 0.05, 48), straw); brim.position.y = 0.3;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.56, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), straw); crown.scale.y = 0.72; crown.position.y = 0.3;
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.555, 0.045, 8, 40), clay(spec.outfit.belt || '#e86a8a')); ribbon.rotation.x = Math.PI / 2; ribbon.position.y = 0.37;
    g.add(brim, crown, ribbon); g.rotation.x = -0.2; g.position.z = -0.03;
  }
  if (kind === 'bow') {
    const mat = clay('#e86a8a', { roughness: 0.6 });
    g.add(blob(mat, 0.26, 0.2, 0.12, -0.13, 0, 0, 0, 0, 0.4), blob(mat, 0.26, 0.2, 0.12, 0.13, 0, 0, 0, 0, -0.4), blob(mat, 0.1, 0.1, 0.1, 0, 0, 0.03));
    g.position.set(0.3, 0.47, 0.22); g.rotation.z = -0.5;
  }
  return g;
}

function makeHead(spec, skin) {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(HEAD.rx, 48, 36), skin); head.scale.set(1, HEAD.ry / HEAD.rx, HEAD.rz / HEAD.rx); g.add(head);
  g.add(makeFace(spec, skin));
  const hairMat = clay(spec.hair.color, { roughness: 0.6 });
  const underHat = part => spec.accessory !== 'sunhat' || part.position.y < 0.36;      // buns and high curls tuck under a hat
  HAIR_STYLES[spec.hair.style](hairMat).filter(underHat).forEach(part => g.add(part));
  if (spec.accessory && spec.accessory !== 'sunhat') g.add(makeAccessory(spec.accessory, spec));
  g.position.y = HEAD.y;
  return g;
}

const HIP_Y = 0.56;

function makeLeg(spec, skin, side) {
  const g = new THREE.Group(), isDress = spec.outfit.type === 'dress';
  const cloth = isDress ? (spec.outfit.tights ? clay(spec.outfit.tights) : skin) : fabric(spec.outfit.bottom, 2, 2);
  const leg = new THREE.Group(); leg.add(limb(isDress ? 0.12 : 0.155, 0.6, cloth)); leg.position.y = -0.04;
  const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 12), clay(spec.shoes, { roughness: 0.5 }));
  shoe.scale.set(0.9, 0.62, 1.45); shoe.position.set(0, 0.125 - HIP_Y, 0.07);
  g.add(leg, shoe); g.position.set(side * 0.2, HIP_Y, 0);
  return g;
}

// Returns { root, body, head, legs: [left, right], arms: [left, right], hat, footShadow } so the game can move each part.
export function buildDoll(spec) {
  const skin = clay(spec.skin, { roughness: 0.62 }), root = new THREE.Group(), body = new THREE.Group();
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.13, 0.16, 14), skin); neck.position.y = 1.6;
  const trunk = new THREE.Group(); trunk.add(makeTorso(spec), neck);
  const head = bake(makeHead(spec, skin)), hat = new THREE.Group();
  if (spec.accessory === 'sunhat') hat.add(bake(makeAccessory('sunhat', spec)));
  head.add(hat);                  // kept apart so she can take it off for a nap
  const arms = [-1, 1].map(side => bake(makeArm(spec, skin, side)));
  const legs = [-1, 1].map(side => bake(makeLeg(spec, skin, side)));
  body.add(bake(trunk), head, ...arms);
  root.add(body, ...legs);
  root.traverse(o => { if (o.isMesh) o.castShadow = false; });     // she moves, so she gets a soft round shadow of her own
  const footShadow = makeFootShadow();
  root.add(footShadow);
  return { root, body, head, legs, arms, hat, footShadow };
}

function makeFootShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), fade = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, 'rgba(40,30,30,.5)'); fade.addColorStop(1, 'rgba(40,30,30,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; disc.name = 'footShadow';
  return disc;
}

export function buildCat(color = '#e9a25e', belly = '#fff3e3') {
  const g = new THREE.Group();
  const fur = clay(color, { roughness: 0.8 }), light = clay(belly, { roughness: 0.8 });
  g.add(blob(fur, 0.62, 0.74, 0.66, 0, 0.36, 0), blob(light, 0.4, 0.5, 0.3, 0, 0.32, 0.22));
  g.add(blob(fur, 0.6, 0.52, 0.52, 0, 0.9, 0.08));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 12), fur); ear.position.set(side * 0.17, 1.2, 0.06); ear.rotation.z = -side * 0.25; g.add(ear);
    g.add(blob(clay('#2f241f', { roughness: 0.2 }), 0.07, 0.09, 0.04, side * 0.11, 0.93, 0.32));
    g.add(blob(fur, 0.2, 0.14, 0.26, side * 0.15, 0.07, 0.26));
  }
  g.add(blob(clay('#f2939b'), 0.05, 0.04, 0.04, 0, 0.86, 0.345), blob(light, 0.26, 0.18, 0.14, 0, 0.82, 0.3));
  const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.18, 0.12, -0.26), new THREE.Vector3(0.46, 0.1, -0.2), new THREE.Vector3(0.56, 0.22, 0.12), new THREE.Vector3(0.44, 0.34, 0.34)]), 24, 0.065, 10), fur);
  g.add(tail);
  return shadowed(g);
}


// ==================== FOOD GARDEN ====================

function add(g, geo, color, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, clay(color)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); g.add(m); return m;
}
const BALL = new THREE.SphereGeometry(0.5, 10, 8), ROD = new THREE.CylinderGeometry(0.03, 0.03, 1, 6), CONE = new THREE.ConeGeometry(0.1, 0.3, 12);

// Each plant gets a grown flag: fruit only shows once it is ready to pick.
const PLANTS = {
  tomato(g, r, grown) {
    add(g, ROD, '#b98a5a', 0, 0.7, 0, 1.3, 1.4, 1.3);
    for (let i = 0; i < 7; i++) add(g, BALL, i % 2 ? '#5f9e4e' : '#6fae5c', rand(r, -0.16, 0.16), 0.3 + i * 0.14, rand(r, -0.16, 0.16), 0.38, 0.26, 0.38);
    if (grown) for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; add(g, BALL, '#e0432f', Math.cos(a) * 0.27, 0.32 + i * 0.13, Math.sin(a) * 0.27, 0.19, 0.18, 0.19); }
  },
  lettuce(g) {
    for (let i = 0; i < 7; i++) { const a = i * 0.9; add(g, BALL, i % 2 ? '#9fd06a' : '#86c057', Math.cos(a) * 0.17, 0.13, Math.sin(a) * 0.17, 0.34, 0.3, 0.12, 0.35, -a + Math.PI / 2, 0); }
    add(g, BALL, '#c4e58d', 0, 0.17, 0, 0.3, 0.28, 0.3);
  },
  carrot(g, r, grown) {
    if (grown) add(g, BALL, '#ef8232', 0, 0.05, 0, 0.17, 0.2, 0.17);
    for (let i = 0; i < 6; i++) add(g, ROD, '#5fa84f', rand(r, -0.07, 0.07), 0.3, rand(r, -0.07, 0.07), 1.2, 0.42, 1.2, rand(r, -0.4, 0.4), 0, rand(r, -0.4, 0.4));
  },
  corn(g, r, grown) {
    add(g, ROD, '#7fae4f', 0, 0.85, 0, 1.6, 1.7, 1.6);
    for (let i = 0; i < 6; i++) add(g, BALL, '#74a848', Math.cos(i * 2.4) * 0.2, 0.4 + i * 0.19, Math.sin(i * 2.4) * 0.2, 0.55, 0.07, 0.12, 0, -i * 2.4, 0.5);
    if (grown) add(g, BALL, '#f4cf4a', 0.1, 0.95, 0.08, 0.16, 0.42, 0.16, 0, 0, -0.3); add(g, CONE, '#e2c577', 0, 1.8, 0);
  },
  pumpkin(g, r, grown) {
    if (grown) for (let i = 0; i < 6; i++) add(g, BALL, i % 2 ? '#ea8130' : '#f0903d', Math.cos(i * 1.05) * 0.13, 0.24, Math.sin(i * 1.05) * 0.13, 0.4, 0.46, 0.4);
    if (grown) add(g, ROD, '#5f7a3a', 0, 0.52, 0, 1.6, 0.18, 1.6);
    add(g, BALL, '#6fae5c', 0.36, 0.1, 0.18, 0.4, 0.1, 0.36); add(g, BALL, '#5f9e4e', -0.34, 0.1, -0.16, 0.4, 0.1, 0.36);
  },
  strawberry(g, r, grown) {
    for (let i = 0; i < 6; i++) add(g, BALL, i % 2 ? '#5f9e4e' : '#74b35c', Math.cos(i * 1.05) * 0.18, 0.14, Math.sin(i * 1.05) * 0.18, 0.3, 0.12, 0.24, 0.3, -i * 1.05, 0);
    if (grown) for (let i = 0; i < 4; i++) add(g, BALL, '#e23a45', Math.cos(i * 1.6 + 0.5) * 0.3, 0.12, Math.sin(i * 1.6 + 0.5) * 0.3, 0.16, 0.2, 0.16);
  },
  pepper(g, r, grown) {
    add(g, ROD, '#6fa04f', 0, 0.35, 0, 1.2, 0.7, 1.2);
    for (let i = 0; i < 6; i++) add(g, BALL, i % 2 ? '#4f9148' : '#5fa552', Math.cos(i * 2.4) * 0.16, 0.35 + i * 0.09, Math.sin(i * 2.4) * 0.16, 0.36, 0.2, 0.3);
    if (grown) ['#e2382f', '#f2b02e', '#e2382f', '#f2b02e'].forEach((color, i) => add(g, BALL, color, Math.cos(i * 1.6) * 0.28, 0.34 + (i % 2) * 0.16, Math.sin(i * 1.6) * 0.28, 0.17, 0.26, 0.17));
  },
  blueberry(g, r, grown) {
    for (let i = 0; i < 8; i++) add(g, BALL, i % 2 ? '#4d8f55' : '#63a65f', rand(r, -0.2, 0.2), 0.25 + i * 0.07, rand(r, -0.2, 0.2), 0.42, 0.32, 0.42);
    if (grown) for (let i = 0; i < 12; i++) add(g, BALL, i % 3 ? '#4460b8' : '#5b78d0', Math.cos(i * 2.4) * 0.3, 0.22 + i * 0.045, Math.sin(i * 2.4) * 0.3, 0.11, 0.11, 0.11);
  },
};

const PER_ROW = { tomato: 4, lettuce: 5, carrot: 7, corn: 5, pumpkin: 3, strawberry: 5, pepper: 5, blueberry: 4 };
const BED_DEPTH = 1.7;
const STAGE_SIZE = [0.3, 0.58, 0.85, 1];

// stage: -1 is empty soil, 0 sprout, 1 and 2 growing, 3 ready to pick.
export function buildVegBed(width, crop, stage) {
  const rng = makeRng(31), g = makeBedBox(width, BED_DEPTH);
  if (stage < 0 || !crop) return bake(g);
  const rows = crop === 'pumpkin' ? 1 : 2, count = Math.max(1, Math.round(PER_ROW[crop] * width / 4));
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < count; i++) {
      const plant = new THREE.Group();
      PLANTS[crop](plant, rng, stage === 3);
      plant.position.set(-width / 2 + (i + 0.5) * width / count, 0.34, -BED_DEPTH / 2 + (row + 0.5) * BED_DEPTH / rows);
      plant.rotation.y = rand(rng, -0.6, 0.6); plant.scale.setScalar(STAGE_SIZE[stage]);
      g.add(plant);
    }
  }
  return bake(g);
}

function makeBedBox(w, d) {
  const g = new THREE.Group(), wood = clay('#b07a4c');
  for (const [bw, bd, x, z] of [[w, 0.16, 0, d / 2], [w, 0.16, 0, -d / 2], [0.16, d, w / 2, 0], [0.16, d, -w / 2, 0]]) {
    const board = new THREE.Mesh(softBox(bw + 0.1, 0.42, bd, 0.04), wood); board.position.set(x, 0.21, z); g.add(board);
  }
  const soil = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.34, d - 0.1), clay('#5a3f2e')); soil.position.y = 0.18; g.add(soil);
  return g;
}

export function buildVase() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.12, 0.16, 0.36, 14), '#8fc7d6', 0, 0.18, 0);
  ['#f58fa9', '#ffffff', '#f7c948', '#e86a8a', '#c9a3e6'].forEach((color, i) => {
    const a = i * 1.26, r = i === 0 ? 0 : 0.11;
    add(g, ROD, '#6fae5c', Math.cos(a) * r * 0.6, 0.48, Math.sin(a) * r * 0.6, 0.5, 0.34, 0.5);
    add(g, BALL, color, Math.cos(a) * r, 0.66 + (i === 0 ? 0.06 : 0), Math.sin(a) * r, 0.17, 0.17, 0.17);
  });
  return bake(g);
}
