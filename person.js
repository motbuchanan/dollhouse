// The people: one adjustable body, a wardrobe that follows it, and a skeleton to move it all.
import * as T from './three-kit.js';
import { clothPicture, plain, print, surface } from './surfaces.js';

let info, bytes; const parsed = {};
const KINDS = { i8: Int8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array, u8: Uint8Array, f32: Float32Array };
export async function loadPeople() { [info, bytes] = await Promise.all([fetch('person.json').then(r => r.json()), fetch('person.bin').then(r => { if (!r.ok) throw new Error('person.bin did not load'); return r.arrayBuffer(); })]); }
const read = ([at, count, kind]) => new KINDS[kind](bytes, at, count);

export const TOPS = { tee: 'T-shirt', tank: 'Tank top', scoop: 'Scoop neck', longsleeve: 'Long sleeve', turtleneck: 'Turtleneck', sweater: 'Sweater', shirt: 'Loose shirt' };
export const BOTTOMS = { jeans: 'Slim', straight: 'Straight leg', wide: 'Wide leg', shorts: 'Shorts', dungarees: 'Dungarees', aline: 'Knee skirt', midi: 'Midi skirt', maxi: 'Long skirt' };
export const LAYERS = { none: 'None', cardigan: 'Cardigan', jacket: 'Jacket' };
export const SHOES = { none: 'Barefoot', clogs: 'Clogs', chelsea: 'Ankle boots', loafers: 'Loafers', sneakers: 'Sneakers', 'ballet-flats': 'Flats', oxfords: 'Oxfords', wellies: 'Rain boots' };
export const HAIR = { long: 'Long', waves: 'Waves', shoulder: 'Shoulder', bob: 'Bob', bun: 'Low bun', pony: 'Ponytail', short: 'Short' };
export const FABRICS = { linen: 'Linen', cotton: 'Cotton', denim: 'Denim', knit: 'Rib knit', wool: 'Wool', velvet: 'Velvet', leather: 'Leather' };
const FABRIC = {            // which picture, its size in metres, how strong the weave looks, and how shiny it is
  linen: ['flax', .16, 1.1, .92], cotton: ['chalkjersey', .12, .6, .9], denim: ['denim', .16, 1, .85], knit: ['cremeknit', .11, 1.4, .95], wool: ['graphite', .12, 1.3, 1], velvet: ['chalkjersey', .1, .25, .78], leather: ['hide', .25, .8, .42],
};
export const SKINS = ['#f3d2bb', '#e8bfa0', '#d8a583', '#c98f6b', '#b17a55', '#96613f', '#7a4a30', '#5a3524', '#432719'];
export const HAIRS = ['#1d1815', '#33231b', '#4a3226', '#6b4228', '#8a5a35', '#a87849', '#c79c63', '#dcc08b', '#8a3f22', '#b0552c', '#77716c', '#b9b4ad', '#e6e2da', '#6c3f56', '#3f5a63'];
export const EYES = ['#4a3423', '#6b5238', '#8a6b3c', '#6f8478', '#5a7d5f', '#6d87a0', '#4c6f96', '#7b8288'];
export const SLIDERS = {
  body: [['build', 'Build', 'Slim', 'Full'], ['height', 'Height', 'Short', 'Tall'], ['frame', 'Frame', 'Feminine', 'Masculine'], ['bust', 'Chest', 'Smaller', 'Larger'], ['hips', 'Hips', 'Narrow', 'Wide'], ['age', 'Age', 'Younger', 'Older']],
  face: [['face', 'Fullness', 'Lean', 'Round'], ['length', 'Shape', 'Rounder', 'Longer'], ['cheeks', 'Cheekbones', 'Soft', 'High'], ['jaw', 'Jaw', 'Narrow', 'Square'], ['chin', 'Chin', 'Short', 'Long'], ['smile', 'Smile', 'Serious', 'Smiling']],
  eyes: [['eyeSize', 'Eye size', 'Small', 'Large'], ['eyeSpace', 'Eye spacing', 'Close', 'Wide'], ['eyeTilt', 'Eye tilt', 'Down', 'Up']],
  nose: [['noseWidth', 'Width', 'Narrow', 'Wide'], ['noseLength', 'Length', 'Short', 'Long'], ['noseBridge', 'Bridge', 'Low', 'High'], ['noseTip', 'Tip', 'Down', 'Up'], ['mouth', 'Mouth width', 'Narrow', 'Wide'], ['lips', 'Lips', 'Thin', 'Full']],
};
export const newPerson = (extra = {}) => ({ name: 'Fern', body: { build: 0, height: 0, frame: -1, bust: 0, hips: 0, age: -1 }, face: {}, skin: SKINS[2], hair: 'bun', hairColor: '#6b4228', eyes: '#6f8478', lips: .5, top: { k: 'scoop', c: '#7f8f74', f: 'linen', p: 'plain' }, bottom: { k: 'midi', c: '#7f8f74', f: 'linen', p: 'plain' }, layer: { k: 'none', c: '#d9c8ab', f: 'knit', p: 'plain' }, shoes: { k: 'clogs', c: '#8a5a3a' }, belt: null, hat: null, glasses: null, traits: ['gardener', 'cook'], ...extra });

const TUCKED = ['tee', 'tank', 'scoop', 'longsleeve', 'turtleneck'], TALL_BOOTS = ['chelsea', 'wellies'];
function part(name) {        // unpacks one piece the first time it is worn
  if (parsed[name]) return parsed[name]; const p = info.parts[name], o = { ...p }; for (const k of ['pos', 'src', 'index', 'uv', 'bone', 'weight', 'paint', 'foot', 'shin', 'tone', 'near']) if (p[k]) o[k] = read(p[k]); if (p.hair) return parsed[name] = growLocks(o);
  if (o.uv) o.uv = Float32Array.from(o.uv, v => v * p.uvStep); o.plain = Uint32Array.from(o.index, i => o.src[i]);
  o.shapes = Object.fromEntries(Object.entries(p.shapes).map(([k, v]) => [k, read(v)])); o.moves = Object.fromEntries(Object.entries(p.moves).map(([k, [a, b]]) => [k, [read(a), read(b)]])); return parsed[name] = o;
}
// Hair is saved as locks: rows of three points. The triangles and picture positions are worked out here.
function growLocks(o) {
  const n = o.hair, rows = o.rows, uv = new Float32Array(n * rows * 6), index = new Uint32Array(n * (rows - 1) * 12), tone = new Float32Array(n * rows * 3); let at = 0;
  for (let l = 0; l < n; l++) for (let r = 0; r < rows; r++) for (let j = 0; j < 3; j++) { const v = (l * rows + r) * 3 + j; uv[v * 2] = (l % 4) / 4 + j / 8; uv[v * 2 + 1] = 1 - r / (rows - 1); tone[v] = o.tone[l] / 127; if (r < rows - 1 && j < 2) { index.set([v, v + 1, v + 4, v, v + 4, v + 3], at); at += 6; } } return { ...o, uv, index, tone };
}
// How much of each measured body and each slider end goes into this person.
function mix(spec) {
  const b = spec.body, shapes = { slim: Math.max(0, -b.build) * 1, full: Math.max(0, b.build), man: ((b.frame ?? -1) + 1) / 2 }, moves = {};
  for (const n of info.sliders) { let v = b[n] ?? spec.face[n] ?? 0; if (n === 'age') v = (v + 1) / 2; if (n === 'bust') v *= 1 - shapes.man; if (v) moves[n + (v < 0 ? '-' : '+')] = Math.abs(v); } return { shapes, moves };
}
function shaped(p, m) {
  const out = new Float32Array(p.pos.length), s = info.step; for (let i = 0; i < out.length; i++) out[i] = p.pos[i] * s;
  for (const [n, w] of Object.entries(m.shapes)) if (w && p.shapes[n]) { const d = p.shapes[n]; for (let i = 0; i < out.length; i++) out[i] += d[i] * s * w; }
  for (const [n, w] of Object.entries(m.moves)) if (p.moves[n]) { const [on, d] = p.moves[n]; for (let i = 0; i < on.length; i++) for (let k = 0; k < 3; k++) out[on[i] * 3 + k] += d[i * 3 + k] * s * w; } return out;
}
function smoothNormals(pos, index) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(new T.BufferAttribute(index, 1)); g.computeVertexNormals(); return g.attributes.normal.array; }
// Clothes hide what is under them, so nothing pokes through.
function shownTriangles(p, name, worn, skipPoint) {
  const covers = worn.map(w => info.covers[`${w}>${name}`]).filter(Boolean).map(read); if (!covers.length && !skipPoint) return p.index; const keep = [];
  for (let t = 0; t < p.index.length / 3; t++) { if (covers.some(c => c[t >> 3] & (1 << (t & 7)))) continue; const a = p.index[t * 3], b = p.index[t * 3 + 1], c = p.index[t * 3 + 2]; if (skipPoint && skipPoint[p.src[a]] && skipPoint[p.src[b]] && skipPoint[p.src[c]]) continue; keep.push(a, b, c); } return new Uint32Array(keep);
}
// Whatever lies beneath a garment is drawn in by a few millimetres, so the edge of the cloth always sits on top.
function tuckIn(p, name, pos, normals, worn) { for (const w of worn) { const u = info.under[`${w}>${name}`]; if (!u) continue; const under = read(u), deep = name === 'skin' ? .006 : .008; for (let i = 0; i < pos.length / 3; i++) if (under[i >> 3] & (1 << (i & 7))) for (let k = 0; k < 3; k++) pos[i * 3 + k] -= normals[i * 3 + k] * deep; } return pos; }
// The eyelids close with a shape the graphics chip blends, so blinking costs nothing.
function addBlink(g, p) { const [on, d] = p.moves['blink+'], at = new Float32Array(p.pos.length), out = new Float32Array(p.src.length * 3); for (let i = 0; i < on.length; i++) for (let k = 0; k < 3; k++) at[on[i] * 3 + k] = d[i * 3 + k] * info.step; for (let i = 0; i < p.src.length; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = at[p.src[i] * 3 + k]; g.morphAttributes.position = [new T.BufferAttribute(out, 3)]; g.morphTargetsRelative = true; }
function geometry(p, pos, normals, index) {
  const n = p.src.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), B = new Uint8Array(n * 4), W = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const s = p.src[i]; for (let k = 0; k < 3; k++) { P[i * 3 + k] = pos[s * 3 + k]; N[i * 3 + k] = normals[s * 3 + k]; } for (let k = 0; k < 4; k++) { B[i * 4 + k] = p.bone[s * 4 + k]; W[i * 4 + k] = p.weight[s * 4 + k]; } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('skinIndex', new T.BufferAttribute(B, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(W, 4, true)); if (p.uv) g.setAttribute('uv', new T.BufferAttribute(p.uv, 2)); g.setIndex(new T.BufferAttribute(index, 1)); return g;
}
export function clothMaterial({ c, f = 'linen', p = 'plain' }) {
  const [source, size, weave, rough] = FABRIC[f] ?? FABRIC.linen, from = clothPicture(source), m = new T.MeshStandardMaterial({ color: c, roughness: rough, side: T.DoubleSide }), tile = (t) => { const k = t.clone(); k.wrapS = k.wrapT = T.RepeatWrapping; k.repeat.set(1 / size, 1 / size); k.needsUpdate = true; return k; };
  if (from.normalMap) { m.normalMap = tile(from.normalMap); m.normalScale.set(weave, weave); } if (p !== 'plain') m.map = print(p, p === 'meadow' ? 3.6 : 4.5, '#ffffff', c); else if (from.map) m.map = tile(from.map); if (p !== 'plain') m.color.set('#ffffff'); return m;
}
const IRISES = [[.293, .708], [.71, .296]], IRIS_SIZE = .117;        // where the two eyes sit on their picture
const eyePictures = {};
function eyeMaterial(color) { return new T.MeshStandardMaterial({ map: eyePicture(color), roughness: .12 }); }
function eyePicture(color) {
  if (eyePictures[color]) return eyePictures[color]; const kept = Object.keys(eyePictures); if (kept.length >= 12) { eyePictures[kept[0]].dispose(); delete eyePictures[kept[0]]; }
  const c = document.createElement('canvas'), s = 512, r = IRIS_SIZE * s, k = new T.Color(color); c.width = c.height = s; const g = c.getContext('2d'); g.fillStyle = '#ece7e1'; g.fillRect(0, 0, s, s);
  for (const [px, py] of IRISES) {
    const x = px * s, y = py * s, ring = g.createRadialGradient(x, y, r * .3, x, y, r); ring.addColorStop(0, '#' + k.clone().lerp(new T.Color('#d8c48a'), .28).getHexString()); ring.addColorStop(.75, color); ring.addColorStop(1, '#' + k.clone().multiplyScalar(.28).getHexString());
    g.fillStyle = ring; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 40; i++) { const a = i * .157 + .05 * Math.sin(i * 9); g.beginPath(); g.moveTo(x + Math.cos(a) * r * .45, y + Math.sin(a) * r * .45); g.lineTo(x + Math.cos(a) * r * .9, y + Math.sin(a) * r * .9); g.stroke(); } g.fillStyle = '#0c0908'; g.beginPath(); g.arc(x, y, r * .4, 0, 7); g.fill();
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return eyePictures[color] = t;
}
let strands;
function strandPicture() {   // four locks side by side: fine light and dark hairs that thin out toward the tip
  if (strands) return strands; const s = 512, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'); let seed = 11; const r = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
  for (let k = 0; k < 4; k++) { const x0 = k * 128; g.fillStyle = 'rgb(140,140,140)'; g.beginPath(); g.moveTo(x0 + 7, 0); g.lineTo(x0 + 121, 0); g.quadraticCurveTo(x0 + 116, 380, x0 + 72, 476); g.lineTo(x0 + 56, 476); g.quadraticCurveTo(x0 + 12, 380, x0 + 7, 0); g.fill(); for (let i = 0; i < 120; i++) { const x = r(6, 122), v = Math.round(r(75, 250)), end = r(.72, 1.0) * s, w = r(-4, 4); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = r(1, 2.6); g.beginPath(); g.moveTo(x0 + x, 0); g.quadraticCurveTo(x0 + x + w, end * .5, x0 + 64 + (x - 64) * .55 + w, end); g.stroke(); } }
  strands = new T.CanvasTexture(c); strands.colorSpace = T.SRGBColorSpace; strands.anisotropy = 4; return strands;
}
const flatLight = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; return m; };       // keeps thin ribbons of hair from going dark on one side

export class Person {
  constructor(spec) {
    this.group = new T.Group(); this.tilt = new T.Group(); this.group.add(this.tilt); this.bones = info.bones.map(b => { const o = new T.Bone(); o.name = b.name; return o; }); info.bones.forEach((b, i) => (b.parent < 0 ? this.tilt : this.bones[b.parent]).add(this.bones[i]));
    this.bone = Object.fromEntries(this.bones.map(b => [b.name, b])); this.skeleton = new T.Skeleton(this.bones, this.bones.map(() => new T.Matrix4())); this.meshes = new T.Group(); this.tilt.add(this.meshes); this.goal = {}; this.lift = 0; this.clock = Math.random() * 9; this.beat = Math.random() * 4; this.wear(spec);
  }
  wear(spec) {
    this.spec = spec; this.clear(); this.lidded = []; const m = mix(spec), joints = info.joints.base.map((j, i) => new T.Vector3(...j)); for (const [n, w] of Object.entries(m.shapes)) if (w) info.joints[n].forEach((j, i) => joints[i].add(new T.Vector3(...j).sub(new T.Vector3(...info.joints.base[i])).multiplyScalar(w)));
    const feet = shaped(part('skin'), m); let low = 9, high = -9; for (let i = 1; i < feet.length; i += 3) { if (feet[i] < low) low = feet[i]; if (feet[i] > high) high = feet[i]; }
    const sole = spec.shoes.k === 'none' ? 0 : .012; this.ground = -low + sole; this.high = high - low; this.joints = joints; info.bones.forEach((b, i) => { this.bones[i].position.copy(joints[i]); if (b.parent >= 0) this.bones[i].position.sub(joints[b.parent]); this.skeleton.boneInverses[i].makeTranslation(-joints[i].x, -joints[i].y, -joints[i].z); });
    this.rootY = joints[0].y; this.group.scale.setScalar(1 + .075 * (spec.body.height ?? 0)); const { top, bottom, layer, shoes } = spec, worn = [bottom.k, top.k, ...(layer.k === 'none' ? [] : [layer.k])]; this.worn = worn;
    this.skinMesh(m, feet, worn); this.simple('eyes', m, eyeMaterial(spec.eyes)); this.simple('lashes', m, plain('#221813', .8)).castShadow = false;
    for (const [piece, look] of [[bottom.k, bottom], [top.k, top], [layer.k, layer]]) if (piece !== 'none') this.simple(piece, m, clothMaterial(look), worn);
    this.hairMeshes(m, feet); if (shoes.k !== 'none') this.rigid('shoe-' + shoes.k, m, { cognac: shoes.c, burgundy: shoes.c, raven: shoes.c, fjord: shoes.c, milk: '#eeeae2', ochre: shoes.c }); if (spec.hat) this.rigid('sunhat', m, { raffia: spec.hat }); if (spec.glasses) this.rigid('glasses', m, { chrome: spec.glasses });
  }
  mesh(g, material) { const o = new T.SkinnedMesh(g, material); o.bind(this.skeleton, new T.Matrix4()); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.meshes.add(o); return o; }
  simple(name, m, material, worn = []) { const p = part(name), pos = shaped(p, m), nor = smoothNormals(pos, p.plain), over = worn.filter(w => w !== name); const g = geometry(p, tuckIn(p, name, pos, nor, over), nor, shownTriangles(p, name, over)); if (name === 'lashes') addBlink(g, p); return this.lids(this.mesh(g, material)); }
  lids(o) { if (o.geometry.morphAttributes.position) { o.updateMorphTargets(); this.lidded.push(o); } return o; }
  rigid(name, m, tint) { const p = part(name), pos = shaped(p, m), g = geometry(p, pos, smoothNormals(pos, p.plain), p.index); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(p.src.length * 2), 2)); let at = 0; const mats = p.groups.map(([n, count], i) => { g.addGroup(at, count, i); at += count; const x = surface(n, tint[n]); x.map = x.normalMap = x.roughnessMap = x.metalnessMap = null; x.side = T.DoubleSide; return x; }); return this.mesh(g, mats); }
  skinMesh(m, pos, worn) {
    const p = part('skin'), skip = this.spec.shoes.k === 'none' ? null : TALL_BOOTS.includes(this.spec.shoes.k) ? p.shin : p.foot, nor = smoothNormals(pos, p.plain), g = geometry(p, tuckIn(p, 'skin', pos.slice(), nor, worn), nor, shownTriangles(p, 'skin', worn, skip)), base = new T.Color(this.spec.skin), rose = base.clone().multiply(new T.Color(1.08, .62, .6)), lip = base.clone().lerp(new T.Color('#a03c40'), .25 + .55 * (this.spec.lips ?? .5)), lid = base.clone().multiplyScalar(.86), n = p.src.length, col = new Float32Array(n * 3), c = new T.Color();
    for (let i = 0; i < n; i++) { const s = p.src[i] * 3; c.copy(base).lerp(rose, p.paint[s + 1] / 255 * .32).lerp(lid, p.paint[s + 2] / 255 * .4).lerp(lip, p.paint[s] / 255 * .85).toArray(col, i * 3); } g.setAttribute('color', new T.BufferAttribute(col, 3)); addBlink(g, p); this.lids(this.mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .55 })));
  }
  hairMeshes(m, skin) {
    const color = new T.Color(this.spec.hairColor), shade = (n, tone, k) => { const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const t = k * tone(i); c[i * 3] = color.r * t; c[i * 3 + 1] = color.g * t; c[i * 3 + 2] = color.b * t; } return new T.BufferAttribute(c, 3); };
    for (const name of ['scalp', 'brows']) { const p = part(name), pos = shaped(p, m), g = geometry(p, pos, smoothNormals(pos, p.plain), p.index), brow = name === 'brows', x = plain('#ffffff', .85); x.vertexColors = true; x.side = T.DoubleSide; g.setAttribute('color', shade(p.src.length, i => p.tone ? p.tone[p.src[i]] / 127 : 1, brow ? .7 : .62)); this.mesh(g, x).castShadow = !brow; }
    const p = part('hair-' + this.spec.hair), n = p.pos.length / 3, base = part('skin').pos, P = new Float32Array(n * 3), N = new Float32Array(n * 3), B = new Uint8Array(n * 4), W = new Uint8Array(n * 4), head = info.bones.findIndex(b => b.name === 'head'), centre = new T.Vector3(...info.headCentre), v = new T.Vector3(), s = info.step;
    for (let r = 0; r < n / 3; r++) { const d = [0, 0, 0]; for (let j = 0; j < 3; j++) { const k = p.near[r * 3 + j] * 3; for (let a = 0; a < 3; a++) d[a] += (skin[k + a] - base[k + a] * s) / 3; } for (let j = 0; j < 3; j++) { const i = r * 3 + j; for (let a = 0; a < 3; a++) P[i * 3 + a] = p.pos[i * 3 + a] * s + d[a]; v.fromArray(p.pos, i * 3).multiplyScalar(s).sub(centre); v.y = Math.max(v.y, -.015); v.normalize().toArray(N, i * 3); B[i * 4] = head; W[i * 4] = 255; } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(p.uv, 2)); g.setAttribute('skinIndex', new T.BufferAttribute(B, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(W, 4, true)); g.setAttribute('color', shade(n, i => p.tone[i], 1.55)); g.setIndex(new T.BufferAttribute(p.index, 1));
    this.mesh(g, flatLight(new T.MeshStandardMaterial({ map: strandPicture(), vertexColors: true, alphaTest: .4, roughness: .62, envMapIntensity: .45, side: T.DoubleSide }))).receiveShadow = false;
  }
  clear() { for (const o of [...this.meshes.children]) { o.geometry.dispose(); for (const x of [o.material].flat()) { if (x.map && x.map !== strands && !Object.values(eyePictures).includes(x.map)) x.map.dispose(); x.normalMap?.dispose(); x.dispose(); } this.meshes.remove(o); } }
  remove() { this.clear(); this.skeleton.dispose(); this.group.removeFromParent(); }

  // ---------- moving. A pose names bones and turns; every frame eases toward it ----------
  pose(name, dt, detail = {}) {
    const t = this.clock += dt, target = POSES[name](t, detail, this), ease = 1 - Math.exp(-dt * (name === 'walk' ? 14 : 7)); for (const b of this.bones) { const [x, y, z] = target[b.name] ?? ZERO; q.setFromEuler(e.set(x, y, z)); b.quaternion.slerp(q, ease); }
    const shut = target.lie ? 1 : Math.max(0, 1 - Math.abs(((t + this.beat) % 4.3) - 4.1) / .11); for (const o of this.lidded) o.morphTargetInfluences[0] = target.lie ? Math.min(1, (o.morphTargetInfluences[0] ?? 0) + dt * 2) : shut;
    this.lift += ((target.lift ?? 0) - this.lift) * ease; this.lying = (this.lying ?? 0) + ((target.lie ? 1 : 0) - (this.lying ?? 0)) * (1 - Math.exp(-dt * 4)); this.tilt.rotation.x = -Math.PI / 2 * this.lying; this.bones[0].position.y = this.rootY + this.lift * (1 - this.lying); this.tilt.position.y = this.ground * (1 - this.lying) + (target.lie ?? 0) * this.lying / this.group.scale.x; this.tilt.position.z = this.lying * (target.slide ?? 0);
  }
  snap(name, detail) { for (let i = 0; i < 40; i++) this.pose(name, .1, detail); }
}
const e = new T.Euler(), q = new T.Quaternion(), ZERO = [0, 0, 0], both = (n, l, r = [l[0], -l[1], -l[2]]) => ({ [n + '.L']: l, [n + '.R']: r });
const breathe = t => ({ spine03: [.018 * Math.sin(t * 1.5), 0, 0], spine01: [.014 * Math.sin(t * 1.5), 0, 0], head: [.03 * Math.sin(t * .6), .16 * Math.sin(t * .37), .02 * Math.sin(t * .5)] });
const seated = (t, d, p) => { const drop = (d.seat ?? .45) + .085 - (p.rootY + p.ground) * 1, low = Math.max(0, .42 - (d.seat ?? .45)); return { ...breathe(t), lift: drop / 1, ...both('upperleg01', [-1.5 - low * .7, .04, .02]), ...both('lowerleg01', [1.5 + low * 1.6, 0, 0]), ...both('foot', [-low * .6, 0, 0]), ...both('upperarm01', [-.35, 0, .06]), ...both('lowerarm01', [-.75, .25, 0]), spine05: [-.05, 0, 0] }; };
const working = (t, lean = .12) => ({ ...breathe(t), spine03: [lean, 0, 0], head: [.28, .08 * Math.sin(t * .7), 0], ...both('upperarm01', [-.55, 0, -.04]), ...both('lowerarm01', [-1.0, .2, 0]) });
export const POSES = {
  stand: t => ({ ...breathe(t), spine05: [0, 0, .015 * Math.sin(t * .4)], ...both('upperarm01', [.03 * Math.sin(t * .8), 0, 0]) }),
  walk: (t, d) => { const p = d.step ?? t * 6, s = Math.sin(p), c = Math.cos(p); return { lift: .018 * Math.cos(p * 2) - .012, 'upperleg01.L': [-.46 * s, 0, 0], 'upperleg01.R': [.46 * s, 0, 0], 'lowerleg01.L': [.12 + .78 * Math.max(0, c), 0, 0], 'lowerleg01.R': [.12 + .78 * Math.max(0, -c), 0, 0], 'foot.L': [.12 * s - .2 * Math.max(0, c), 0, 0], 'foot.R': [-.12 * s - .2 * Math.max(0, -c), 0, 0], 'upperarm01.L': [.38 * s, 0, 0], 'upperarm01.R': [-.38 * s, 0, 0], 'lowerarm01.L': [-.28 + .16 * s, 0, 0], 'lowerarm01.R': [-.28 - .16 * s, 0, 0], spine05: [.03, .05 * s, 0], spine01: [0, -.09 * s, 0], head: [.02, .04 * s, 0] }; },
  sit: seated, read: (t, d, p) => ({ ...seated(t, d, p), head: [.42, .05 * Math.sin(t * .8), 0], ...both('upperarm01', [-.55, 0, -.05]), ...both('lowerarm01', [-1.25, .38, 0]) }), watch: (t, d, p) => ({ ...seated(t, d, p), head: [.02, .04 * Math.sin(t * .4), 0], ...both('upperarm01', [-.25, 0, .1]) }),
  eat: (t, d, p) => { const up = Math.max(0, Math.sin(t * 1.4)); return { ...seated(t, d, p), head: [.16, 0, 0], 'upperarm01.R': [-.5 - .35 * up, 0, 0], 'lowerarm01.R': [-1.1 - .95 * up, -.25, 0] }; }, play: (t, d, p) => ({ ...seated(t, d, p), head: [.18, .1 * Math.sin(t * 1.1), .05 * Math.sin(t * 1.7)], spine03: [.06, 0, .03 * Math.sin(t * 1.3)], ...both('upperarm01', [-.62, 0, -.02]), 'lowerarm01.L': [-.95 + .07 * Math.sin(t * 9), .1 + .15 * Math.sin(t * .9), 0], 'lowerarm01.R': [-.95 + .07 * Math.sin(t * 11 + 1), -.1 - .15 * Math.sin(t * .7), 0] }),
  sleep: (t, d) => ({ lie: d.bed ?? .6, slide: d.slide ?? 0, spine03: [.02 * Math.sin(t * 1.1), 0, 0], head: [.1, .3, 0], ...both('upperarm01', [.05, 0, .1]), ...both('lowerarm01', [-.12, .25, 0]), 'upperleg01.L': [-.14, 0, .05], 'lowerleg01.L': [.25, 0, 0] }),
  cook: t => { const w = working(t); w['lowerarm01.R'] = [-1.0 + .1 * Math.sin(t * 4), -.25 + .22 * Math.cos(t * 4), 0]; return w; }, wash: t => { const w = working(t, .16); w['lowerarm01.L'] = [-.85 + .1 * Math.sin(t * 5), .35, 0]; w['lowerarm01.R'] = [-.85 - .1 * Math.sin(t * 5), -.35, 0]; return w; },
  water: t => ({ ...breathe(t), spine03: [.16, 0, 0], head: [.35, -.1, 0], 'upperarm01.R': [-.75, 0, .05], 'lowerarm01.R': [-.55 + .06 * Math.sin(t * 2), 0, 0], 'upperarm01.L': [.05, 0, .05] }), tend: t => ({ lift: -.02, spine05: [.42, 0, 0], spine03: [.32, 0, 0], head: [.05, .1 * Math.sin(t), 0], ...both('upperleg01', [-.1, 0, 0]), ...both('lowerleg01', [.12, 0, 0]), ...both('upperarm01', [-.95, 0, 0]), 'lowerarm01.L': [-.35 + .14 * Math.sin(t * 3), .2, 0], 'lowerarm01.R': [-.35 - .14 * Math.sin(t * 3), -.2, 0] }),
  look: t => ({ ...breathe(t), head: [-.05, .22 * Math.sin(t * .5), 0], 'upperarm01.L': [.12, 0, .1], 'lowerarm01.L': [-1.35, .75, 0], 'upperarm01.R': [.12, 0, -.1], 'lowerarm01.R': [-1.35, -.75, 0] }), browse: t => ({ ...breathe(t), head: [.1, .2 * Math.sin(t * .8), 0], 'upperarm01.R': [-1.15 + .1 * Math.sin(t * .9), 0, 0], 'lowerarm01.R': [-.55, -.1, 0] }), paint: t => ({ ...breathe(t), head: [.05, .06 * Math.sin(t), 0], 'upperarm01.R': [-1.0 + .12 * Math.sin(t * 1.6), .1, 0], 'lowerarm01.R': [-.75 + .15 * Math.cos(t * 2.1), -.15, 0], 'upperarm01.L': [-.35, 0, 0], 'lowerarm01.L': [-1.2, .4, 0] }),
  dance: t => { const p = t * 4.2, s = Math.sin(p); return { lift: -.03 - .02 * Math.cos(p * 2), spine05: [0, .12 * s, .06 * s], spine01: [0, -.18 * s, -.04 * s], head: [.05, .1 * s, .06 * Math.sin(p * 2)], 'upperleg01.L': [-.16 - .1 * s, 0, .03], 'upperleg01.R': [-.16 + .1 * s, 0, -.03], 'lowerleg01.L': [.32 + .2 * s, 0, 0], 'lowerleg01.R': [.32 - .2 * s, 0, 0], ...both('foot', [-.16, 0, 0]), 'upperarm01.L': [-.3 - .2 * s, 0, .22], 'upperarm01.R': [-.3 + .2 * s, 0, -.22], 'lowerarm01.L': [-1.35 - .2 * s, .2, 0], 'lowerarm01.R': [-1.35 + .2 * s, -.2, 0] }; },
  wave: t => ({ ...breathe(t), 'upperarm01.R': [-.5, 0, -1.6], 'lowerarm01.R': [-.9, 0, -.7 + .3 * Math.sin(t * 7)] }),
};
