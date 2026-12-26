// The ground of the lot: grass, the fence around it and the path to the front door.
import * as T from './three-kit.js';
import { plaster } from './surfaces.js';
import { Crown, Dice, GARDEN, gravel, grey, piece, stones } from './yard.js';

const TAU = Math.PI * 2;
let lawnPicture;
function lawn() {
  if (lawnPicture) return lawnPicture; const s = 512, c = document.createElement('canvas'), g = c.getContext('2d'), d = new Dice(12345); c.width = c.height = s; g.fillStyle = '#dedede'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const x = d.roll(0, s), y = d.roll(0, s), t = Math.round(d.roll(165, 255)), a = d.roll(0, TAU), l = d.roll(4, 11); g.strokeStyle = `rgba(${t},${t},${t},.55)`; g.lineWidth = d.roll(.7, 1.7); for (const ox of [0, x > s - 12 ? -s : 0]) for (const oy of [0, y > s - 12 ? -s : 0]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return lawnPicture = t;
}
export const GROUNDS = { lawn: ['Lawn', '#93a767'], meadow: ['Meadow', '#acaf70'], clover: ['Clover', '#82a468'], gravel: ['Gravel', '#b9ae9c'], sand: ['Sand', '#d6c5a2'], snow: ['Snow', '#eef1f3'] };
// clear(x, z) says whether a tuft of grass may stand there.
export function buildGround(yard, clear) {
  const g = new T.Group(), kind = yard.look.ground, color = yard.look.color ?? GROUNDS[kind][1], { w, d } = yard, green = ['lawn', 'meadow', 'clover'].includes(kind); g.name = 'ground';
  const top = new T.Mesh(new T.PlaneGeometry(w, d, 40, 32), green ? new T.MeshStandardMaterial({ map: lawn(), color, roughness: 1, vertexColors: true }) : Object.assign(plaster(color, kind === 'gravel' ? 3 : 1, kind === 'gravel' ? 3 : .6), { vertexColors: true })), p = top.geometry.attributes.position, uv = top.geometry.attributes.uv, tone = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); uv.setXY(i, x * .42, y * .42); tone.fill(.93 + .09 * Math.sin(x * .9 + 1.3 * Math.sin(y * .6)) * Math.cos(y * .7), i * 3, i * 3 + 3); } top.geometry.setAttribute('color', new T.BufferAttribute(tone, 3)); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; g.add(top);
  piece(g, 'soil', '#6b5442', b => b.add(w, .24, d, 0, -.3, 0, .01), c => plaster(c, 2, 1)); piece(g, 'sod', kind === 'lawn' ? '#66794a' : color, b => b.add(w + .02, .06, d + .02, 0, -.062, 0, .015)); if (green) g.add(blades(yard, clear, color, kind)); return g;
}
function blades(yard, clear, color, kind) { const c = new Crown(9001), d = c.dice, tall = kind === 'meadow' ? [.16, .34] : [.05, .1], n = Math.min(5200, Math.round(yard.w * yard.d * (kind === 'meadow' ? 13 : 15))); for (let i = 0; i < n; i++) { const x = d.roll(-.5, .5) * (yard.w - .1), z = d.roll(-.5, .5) * (yard.d - .1); if (clear(x, z)) c.tuft(x, -.005, z, d.roll(...tall), grey(d.roll(1.15, 1.5)), 1.9); } const m = c.mesh('grass', 'blades', color, false); m.receiveShadow = false; return m; }

// ---------- fence and path ----------
export const FENCE_NAMES = { none: 'None', 'fence-picket': 'Picket', 'fence-rail': 'Rail', 'fence-panel': 'Wood', 'fence-iron': 'Iron', 'stone-wall': 'Stone', hedge: 'Hedge' };
export const PATH_NAMES = { none: 'None', stones: 'Stepping stones', gravel: 'Gravel', slabs: 'Stone slabs' };
const SECTION = { hedge: 1.5 }, GATE = 1.25;
// Draws one model many times for the price of one.
function repeat(model, places) {
  const g = new T.Group(), one = new T.Matrix4(), all = new T.Matrix4(), tone = new T.Color(); model.updateMatrixWorld(true);
  model.traverse(m => { if (!m.isMesh) return; const inner = m.isInstancedMesh ? m.count : 1, list = new T.InstancedMesh(m.geometry, m.material, inner * places.length); places.forEach((p, i) => { for (let k = 0; k < inner; k++) { all.multiplyMatrices(p, m.matrixWorld); if (m.isInstancedMesh) { m.getMatrixAt(k, one); all.multiply(one); if (m.instanceColor) { m.getColorAt(k, tone); list.setColorAt(i * inner + k, tone); } } list.setMatrixAt(i * inner + k, all); } }); list.castShadow = m.castShadow; list.receiveShadow = true; g.add(list); }); return g;
}
function along(out, from, to, fixed, flatWay, section) { const long = to - from; if (long < .3) return; const n = Math.max(1, Math.round(long / section)), k = long / n / section; for (let i = 0; i < n; i++) { const at = from + (i + .5) * long / n, m = new T.Matrix4().makeRotationY(flatWay ? 0 : Math.PI / 2); m.scale(new T.Vector3(k, 1, 1)); m.setPosition(flatWay ? at : fixed, 0, flatWay ? fixed : at); out.push(m); } }
export function buildFence(yard, gateX) {
  const kind = yard.look.fence, e = .25, w = yard.w / 2 - e, d = yard.d / 2 - e, s = SECTION[kind] ?? 1.8, places = [], gx = Math.max(-w + 1, Math.min(w - 1, gateX)); along(places, -w, w, -d, true, s); along(places, -d, d, -w, false, s); along(places, -d, d, w, false, s); along(places, -w, gx - GATE / 2, d, true, s); along(places, gx + GATE / 2, w, d, true, s);
  const g = repeat(GARDEN[kind]({}), places), gate = GARDEN.gate({ paint: { 'fence-panel': '#9a7450', 'fence-rail': '#8a7a66', 'fence-iron': '#26282b' }[kind] }); gate.position.set(gx, 0, d); g.add(gate); return g;
}
export function buildPath(yard, door) {
  const from = door.z + .95, long = yard.d / 2 - from, g = new T.Group(); if (long < .5) return g; g.position.set(door.x, 0, from + long / 2); const kind = yard.look.path; if (kind === 'gravel') g.add(gravel({}, 1.1, long)); else if (kind === 'stones') g.add(stones({}, Math.max(2, Math.round(long / .52)), long));
  else { const n = Math.max(1, Math.round(long / .62)), dice = new Dice(41); piece(g, 'slabs', '#b3aa9a', b => { for (let i = 0; i < n; i++) b.add(1.05, .045, long / n - .05, dice.roll(-.03, .03), -.01, -long / 2 + (i + .5) * long / n, .012, dice.roll(.88, 1.08)); }, c => plaster(c, 1.4, 1)); } return g;
}
