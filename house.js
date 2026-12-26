// The outside of the house, built around the rooms: walls, windows, doors, roofs and chimneys.
// With the lid off it shows the same rooms from above, with low walls.
import * as T from './three-kit.js';
import { plain, plaster, wood } from './surfaces.js';
import { Boxes, buildFloor, gaps, HEIGHT, masonry, verticalBoards } from './room.js';
import { centreOf, insideHouse, outline, roofRects, runAt, runs, WALL } from './plan.js';

export const PLAN_LIFT = .05;      // floors sit just above the grass
export const EAVES = HEIGHT + .17, LOW = .85;
export const OUTSIDE_WALLS = { stone: 'Stone', brick: 'Brick', clapboard: 'Clapboard', batten: 'Board and batten', stucco: 'Plaster', timber: 'Tudor timber' };
export const ROOF_SHAPES = { gable: 'Gables', steep: 'Steep gables', hip: 'Hipped', low: 'Low and wide', flat: 'Flat' };
export const ROOF_COVERS = { slate: 'Slate', shingle: 'Wood shingle', clay: 'Clay tile', metal: 'Metal', thatch: 'Thatch' };
export const LOOKS = {
  stone: { name: 'Stone cottage', wall: { kind: 'stone', color: '#d8cbb2' }, roof: { kind: 'steep', cover: 'slate', color: '#6a6c6b' }, trim: '#ece4d4', door: '#5f7466', shutters: null, boxes: true, frame: '#ece4d4' },
  farmhouse: { name: 'White farmhouse', wall: { kind: 'batten', color: '#f3f1ea' }, roof: { kind: 'gable', cover: 'metal', color: '#3b3f42' }, trim: '#f3f1ea', door: '#34465a', shutters: null, boxes: false, frame: '#26282b' },
  tudor: { name: 'Storybook Tudor', wall: { kind: 'timber', color: '#efe4cf' }, roof: { kind: 'steep', cover: 'shingle', color: '#6e5746' }, trim: '#4a3426', door: '#7a3f2c', shutters: null, boxes: true, frame: '#4a3426' },
  midcentury: { name: 'Mid-century', wall: { kind: 'batten', color: '#8a5e3f' }, roof: { kind: 'low', cover: 'slate', color: '#4f4b47' }, trim: '#e9e2d2', door: '#c8642e', shutters: null, boxes: false, frame: '#3a2c22' },
  loft: { name: 'Brick loft', wall: { kind: 'brick', color: '#a9624a' }, roof: { kind: 'flat', cover: 'metal', color: '#4b4a4d' }, trim: '#2b2c2e', door: '#26282b', shutters: null, boxes: false, frame: '#1f2022' },
  seaside: { name: 'Shingled seaside', wall: { kind: 'clapboard', color: '#a9b9c4' }, roof: { kind: 'hip', cover: 'shingle', color: '#8d8377' }, trim: '#f5f3ee', door: '#f1efe9', shutters: '#34465a', boxes: true, frame: '#f5f3ee' },
};
const LOOK_FOR = { cottage: 'stone', midcentury: 'midcentury', industrial: 'loft', farmhouse: 'farmhouse' };
export const lookFor = style => { const { name, ...look } = LOOKS[LOOK_FOR[style] ?? 'stone']; return { ...JSON.parse(JSON.stringify(look)), slots: {} }; };

// ---------- where every window and door goes ----------
const TURN = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 }, FLIP = { front: 1, right: -1, back: -1, left: 1 }, OUT = { front: 1, right: 1, back: -1, left: -1 };
const SLOT = 2.4;
// Windows and doors that were hung in a room show on the outside too, when that wall is an outside wall.
function fromRooms(rooms, info, sizeOf) {
  const out = []; for (const r of rooms) { const [cx, cz] = centreOf(r); for (const i of r.items) { const c = info(i.k); if (!c || !['window', 'door'].includes(c.kind) || c.hung) continue; const side = i.wall, line = runAt(r, side, i.u); if (!line || i.u < line.from || i.u > line.to) continue; const { half } = sizeOf(i); out.push({ side, u: i.u + (side === 'back' ? cx : cz), at: line.at + (side === 'back' ? cz : cx) + OUT[side] * WALL, y: i.y, half, item: i, kind: c.kind }); } } return out;
}
// Rooms are open at the front and right, so those outside walls get evenly spaced places for a window or a door.
export function frontSlots(rooms, look, main) {
  const out = []; for (const r of rooms) { const [cx, cz] = centreOf(r); for (const side of ['front', 'right']) runs(r, side).forEach((q, k) => { const long = q.to - q.from, n = long < 1.3 ? 0 : Math.max(1, Math.round(long / SLOT)); for (let i = 0; i < n; i++) { const key = `${r.id}|${side}|${k}|${i}`, first = r.id === main && side === 'front' && k === 0 && i === Math.floor(n / 2); out.push({ key, side, u: q.from + (i + .5) * long / n + (side === 'front' ? cx : cz), at: q.at + (side === 'front' ? cz : cx) + WALL, kind: look.slots[key] ?? (first ? 'door' : 'window') }); } }); } return out;
}
const wallFor = (walls, o) => walls.find(w => w.side === o.side && Math.abs(w.at - o.at) < .32 && o.u > w.from + .35 && o.u < w.to - .35);

// ---------- wall coverings. In a wall's own group x runs along it, y up, z outward ----------
const COVER = {
  stone: (g, L, H, holes, c, reach) => masonry(g, 'fieldstone', L, H, .1, m => { m.position.z = .01; }, holes, c === '#d8cbb2' ? null : c, reach),
  brick: (g, L, H, holes, c, reach) => masonry(g, 'housebrick', L, H, .05, m => { m.position.z = .008; }, holes, c === '#a9624a' ? null : c, reach),
  clapboard: (g, L, H, holes, c, reach) => { const b = new Boxes(plain(c, .6), true); for (let y = 0; y < H - .02; y += .14) { const h = Math.min(.136, H - y), e = reach(y + h / 2); for (const [p, q] of gaps(-e, e, y, y + h, holes)) b.add(q - p, h, .022, (p + q) / 2, y, .011, .002); } b.done(g); },
  batten: (g, L, H, holes, c, reach) => { const b = new Boxes(plain(c, .6), true), n = Math.max(2, Math.round(L / .3)), w = L / n; for (let i = 0; i <= n; i++) { const x = -L / 2 + i * w; let top = H; while (top > 0 && reach(top - .01) < Math.abs(x)) top -= .06; let spans = [[0, top]]; for (const [p, q, r, s] of holes) if (x > p - .02 && x < q + .02) spans = spans.flatMap(([a, e]) => s <= a || r >= e ? [[a, e]] : [[a, r], [s, e]]); for (const [a, e] of spans) if (e - a > .03) b.add(.045, e - a, .024, x, a, .012, .002); } b.done(g); },
  stucco: () => {},
  timber: (g, L, H, holes, c, reach, trim) => { const b = new Boxes(wood(trim), true), n = Math.max(1, Math.round(L / .85)), w = L / n, add = (ww, hh, x, y) => { if (reach(y + hh) >= Math.abs(x) + ww / 2 - .06) for (const [p, q] of gaps(x - ww / 2, x + ww / 2, y, y + hh, holes)) b.add(q - p, hh, .04, (p + q) / 2, y, .02, .006); }; for (const y of H > 2 ? [0, 1.02, H - .14] : [0]) { const e = reach(y + .12); for (const [p, q] of gaps(-e, e, y, y + .12, holes)) b.add(q - p, .12, .045, (p + q) / 2, y, .0225, .006); } for (let i = 0; i <= n; i++) { const x = Math.max(-L / 2 + .06, Math.min(L / 2 - .06, -L / 2 + i * w)); for (let y = .12; y < H - .1; y += .3) add(.11, .3, x, y); } b.done(g); },
};
const BODY = { stone: '#9a907f', brick: '#9a8f84' };
const bodyMaterial = look => ['stucco', 'timber', 'stone', 'brick'].includes(look.wall.kind) ? plaster(BODY[look.wall.kind] ?? look.wall.color, 1) : plain(look.wall.color, .7);
function wallBody(g, L, H, holes, look) {
  const s = new T.Shape(); s.moveTo(-L / 2, 0).lineTo(L / 2, 0).lineTo(L / 2, H).lineTo(-L / 2, H).closePath(); for (const [a, b, c, d] of holes) { const p = new T.Path(), low = Math.max(.002, c); p.moveTo(a, low).lineTo(a, d).lineTo(b, d).lineTo(b, low).closePath(); s.holes.push(p); }
  const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: WALL - .01, bevelEnabled: false }), bodyMaterial(look)); m.position.z = -WALL; m.castShadow = m.receiveShadow = true; g.add(m);
}
function wallGroup(parent, w) { const g = new T.Group(), mid = (w.from + w.to) / 2; g.rotation.y = TURN[w.side]; if (w.side === 'front' || w.side === 'back') g.position.set(mid, 0, w.at); else g.position.set(w.at, 0, mid); parent.add(g); return g; }

// ---------- what fills an opening ----------
function pane(g, x, y, w, h, night) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ color: night > .6 ? '#e8b878' : '#5f7075', roughness: .08, metalness: .25, emissive: '#ffbf6e', emissiveIntensity: night > .6 ? .85 : 0 })); m.position.set(x, y + h / 2, -.17); g.add(m); }
function surround(b, x, y, w, h, isDoor) { const t = .085; b.add(t, h + (isDoor ? 0 : .02), .05, x - w / 2 - t / 2 + .01, y, .025).add(t, h + (isDoor ? 0 : .02), .05, x + w / 2 + t / 2 - .01, y, .025).add(w + t * 2.6, .11, .06, x, y + h - .01, .03, .008); if (!isDoor) b.add(w + t * 2.8, .055, .12, x, y - .05, .05, .01); }
function shutters(b, x, y, w, h) { const s = Math.min(.42, w * .42); for (const k of [-1, 1]) { const cx = x + k * (w / 2 + s / 2 + .09); b.add(s, h, .025, cx, y, .03, .004); const n = Math.round(h / .075); for (let i = 1; i < n; i++) b.add(s - .1, .03, .018, cx, y + i * h / n, .046, .004, .9); } }
function flowerBox(g, x, y, w, look, seed) {
  const b = new Boxes(wood(look.trim)); b.add(w + .1, .17, .2, x, y - .24, .13, .01).done(g); const leaves = new T.InstancedMesh(new T.IcosahedronGeometry(.055, 0), plain('#5f8047', .9), 26), petals = new T.InstancedMesh(new T.IcosahedronGeometry(.032, 0), plain('#ffffff', .7), 22), o = new T.Object3D(), c = new T.Color(), at = i => ((i * 73 + seed * 31) % 100) / 100 - .5;
  for (let i = 0; i < 26; i++) { o.position.set(x + at(i) * w, y - .05 + at(i * 3 + 1) * .07, .14 + at(i * 7 + 2) * .16); o.scale.set(1.3, .8, 1.2); o.rotation.set(i, i * 2, 0); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix); if (i < 22) { o.position.y += .055; o.position.z += .03; o.scale.setScalar(1); o.updateMatrix(); petals.setMatrixAt(i, o.matrix); petals.setColorAt(i, c.set(['#d9a0a0', '#f4f1e8', '#c76f74'][i % 3])); } } leaves.castShadow = petals.castShadow = true; g.add(leaves, petals);
}
function porch(g, x, w, look) {
  const step = new Boxes(plain('#b3aa9a', .95)); step.add(w + .7, .12, .8, x, -.02, .42, .02).add(w + 1.1, .06, 1.15, x, -.03, .58, .02).done(g); const t = new Boxes(plain(look.trim, .55), true); for (const k of [-1, 1]) t.add(.07, .07, .52, x + k * (w / 2 + .22), 2.28, .27).add(.07, .42, .07, x + k * (w / 2 + .22), 1.9, .05); t.add(w + .7, .07, .62, x, 2.34, .3, .01).done(g); const top = new Boxes(plain(look.roof.color, .7)); top.add(w + .82, .045, .72, x, 2.41, .33, .01).done(g);
}
function openingsOn(w, list, sizeOf, look, style) {
  return list.filter(o => o.wall === w).map(o => { const u = (o.u - (w.from + w.to) / 2) * FLIP[w.side]; if (o.item) { const h = o.half; return { ...o, x: u, w: h.x * 2 - .06, h: h.y * 2 - .03, y: o.kind === 'door' ? 0 : o.y + .03 }; } const spec = o.kind === 'door' ? { k: style.door, s: 1 } : style.window, { half } = sizeOf(spec); return { ...o, x: u, w: half.x * 2 - .06, h: half.y * 2 - .03, y: o.kind === 'door' ? 0 : EAVES - half.y * 2 - .32, item: { ...spec, t: spec.t ?? {} }, own: true }; });
}
function clearOfEachOther(list) { const kept = []; for (const o of [...list].sort((a, b) => (a.own ? 1 : 0) - (b.own ? 1 : 0) || (a.kind === 'door' ? -1 : 1))) if (kept.every(k => Math.abs(k.x - o.x) > (k.w + o.w) / 2 + .12)) kept.push(o); return kept; }

// ---------- roofs ----------
const LIFT = .1;      // roofs sit this far above the walls, so no trim shows through
const PITCH = { gable: .72, steep: 1.12, hip: .7, low: .2 }, OVER = { gable: .34, steep: .26, hip: .42, low: .75, flat: 0 };
const TILES = { slate: [.27, .21, .018, .004], shingle: [.17, .19, .026, .006], clay: [.21, .3, .05, .024], thatch: [.085, .3, .05, .004] };
// A tile with a curved face, for clay and thatch. The underside is never seen.
function roundTile() { const g = new T.PlaneGeometry(1, 1, 4, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 2; p.setZ(i, p.getY(i) < 0 ? .5 - x * x * .9 : .1 - x * x * .5); } const front = g.clone(), f = front.attributes.position; for (let i = 0; i < f.count; i++) if (f.getY(i) > 0) f.setXYZ(i, f.getX(i), -.5, .5 - (f.getX(i) * 2) ** 2 * .9); else f.setZ(i, -.6); const all = T.mergeGeometries([g, front]); all.computeVertexNormals(); return all; }
// One slope, described by its bottom edge, how far it runs in, and how fast it narrows at each end (hipped roofs).
function slope(parent, { long, run, rise, narrow }, cover, color, place) {
  const holder = new T.Group(), len = Math.hypot(run, rise), tilt = Math.atan2(rise, run); place(holder); parent.add(holder); const tip = new T.Group(); tip.rotation.x = -(Math.PI / 2 - tilt); holder.add(tip);      // in "tip" y goes up the slope and z out of it
  const s = new T.Shape(), n = narrow * run; s.moveTo(-long / 2, 0).lineTo(long / 2, 0).lineTo(Math.max(.01, long / 2 - n), len).lineTo(-Math.max(.01, long / 2 - n), len).closePath(); const under = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .05, bevelEnabled: false }), plain(cover === 'metal' ? color : new T.Color(color).multiplyScalar(.55), cover === 'metal' ? .4 : .95, cover === 'metal' ? .5 : 0)); under.position.z = -.05; under.castShadow = under.receiveShadow = true; tip.add(under);
  const half = y => Math.max(0, long / 2 - n * y / len); if (cover === 'metal') { const b = new Boxes(plain(color, .4, .5)), c = Math.max(2, Math.round(long / .46)); for (let i = 0; i <= c; i++) { const x = -long / 2 + .01 + i * (long - .02) / c; let top = len; while (top > .05 && half(top) < Math.abs(x) - .02) top -= .08; b.add(.022, top, .035, x, 0, .0175, .003); } b.done(tip); return; }
  const [w, step, thick, round] = TILES[cover], list = []; for (let k = 0, y = -.03; y < len - .02; k++, y += step) { const e = half(Math.max(0, y)); for (let x = -e - (k % 2) * w / 2; x < e; x += w) { const a = Math.max(x, -e), b = Math.min(x + w, e); if (b - a > .03) list.push([(a + b) / 2, y, b - a - .006, k]); } }
  const long2 = step * 1.45, mesh = new T.InstancedMesh(round > .02 ? roundTile() : new T.BoxGeometry(1, 1, 1), cover === 'thatch' ? plaster('#ffffff', 3, 2.2) : plain('#ffffff', .85), list.length), o = new T.Object3D(), c = new T.Color(); list.forEach(([x, y, ww], i) => { const j = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1; o.position.set(x, y + long2 / 2 - (cover === 'thatch' ? j * .1 : 0), thick * .75 + j * (cover === 'thatch' ? .02 : .004)); o.rotation.x = -thick / step * .8; o.scale.set(ww, long2, thick * (.85 + j * .3)); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(color).multiplyScalar(.84 + j * .3)); }); mesh.castShadow = mesh.receiveShadow = true; tip.add(mesh);
}
function ridgeCap(parent, length, y, alongX, x, z, color, cover) { const b = new Boxes(plain(new T.Color(color).multiplyScalar(.85), .8, cover === 'metal' ? .4 : 0)), s = cover === 'thatch' ? .3 : .13; b.add(alongX ? length : s, cover === 'thatch' ? .14 : .06, alongX ? s : length, x, y, z, .02).done(parent); }
// How high another roof is above a point on the lot. Nothing there: far below the ground.
function roofHeight(q, look, x, z) { const pitch = PITCH[look.roof.kind], over = OVER[look.roof.kind], alongX = q.axis === 'x', half = (alongX ? q.z1 - q.z0 : q.x1 - q.x0) / 2, across = Math.abs(alongX ? z - (q.z0 + q.z1) / 2 : x - (q.x0 + q.x1) / 2), [lo, hi] = alongX ? [q.x0, q.x1] : [q.z0, q.z1], v = alongX ? x : z, a = q.inner.includes(alongX ? 'x0' : 'z0') ? 0 : over, b = q.inner.includes(alongX ? 'x1' : 'z1') ? 0 : over; return v < lo - a || v > hi + b || across > half + over ? -9 : EAVES + LIFT + (half - across) * pitch; }
function pitched(parent, r, look, others) {
  const { kind, cover, color } = look.roof, wide = r.x1 - r.x0, deep = r.z1 - r.z0, alongX = r.axis === 'x', long = alongX ? wide : deep, span = alongX ? deep : wide, over = OVER[kind], pitch = PITCH[kind], run = span / 2 + over, rise = run * pitch, base = EAVES + LIFT - over * pitch, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, hip = kind === 'hip' && !r.inner.length;
  // An end that runs in under another roof has no overhang and no trim. In the roof's own group the ridge runs along x.
  const ends = alongX ? { [1]: 'x1', [-1]: 'x0' } : { [1]: 'z0', [-1]: 'z1' }, open = s => !r.inner.includes(ends[s]), o1 = open(1) ? over : 0, o0 = open(-1) ? over : 0, L = long + o1 + o0, shift = (o1 - o0) / 2, under = (x, y, z) => { const wx = alongX ? cx + x : cx + z, wz = alongX ? cz + z : cz - x; return others.some(q => roofHeight(q, look, wx, wz) > y - .06); };
  const g = new T.Group(); g.position.set(cx, 0, cz); if (!alongX) g.rotation.y = Math.PI / 2; parent.add(g); const narrow = hip ? 1 : 0;
  for (const s of [1, -1]) slope(g, { long: L, run, rise, narrow }, cover, color, h => { h.position.set(shift, base, s * run); if (s < 0) h.rotation.y = Math.PI; });
  if (hip) for (const s of [1, -1]) slope(g, { long: span + over * 2, run, rise, narrow: 1 }, cover, color, h => { h.position.set(s * L / 2, base, 0); h.rotation.y = s * Math.PI / 2; }); else gables(g, long, span, pitch, look, s => open(s) && !under(s * long / 2, EAVES + span / 2 * pitch * .75, 0));
  ridgeCap(g, hip ? Math.max(.2, L - 2 * run) : L, base + rise - .02, true, hip ? 0 : shift, 0, color, cover); const f = new Boxes(plain(look.trim, .55), true); for (const s of [1, -1]) { const n = Math.max(1, Math.round(L / .3)); for (let i = 0; i < n; i++) { const x = shift - L / 2 + (i + .5) * L / n; if (!under(x, base, s * (run - .02))) f.add(L / n + .002, .12, .03, x, base - .1, s * (run - .02), .001); } } f.done(g); if (!hip) bargeBoards(g, L, shift, run, rise, base, look, open, under);
}
function gables(g, long, span, pitch, look, open) {
  const H = span / 2 * pitch, reach = y => Math.max(0, (1 - y / H) * span / 2 - .12); for (const s of [1, -1]) { if (!open(s)) continue; const w = new T.Group(); w.position.set(s * long / 2, EAVES + LIFT / 2, 0); w.rotation.y = s * Math.PI / 2; g.add(w); const t = new T.Shape(); t.moveTo(-span / 2, 0).lineTo(span / 2, 0).lineTo(0, H).closePath(); const m = new T.Mesh(new T.ExtrudeGeometry(t, { depth: .1, bevelEnabled: false }), bodyMaterial(look)); m.position.z = -.11; m.castShadow = m.receiveShadow = true; w.add(m); COVER[look.wall.kind](w, span, H, [], look.wall.color, reach, look.trim); if (H > 1.5) atticVent(w, H, look); }
}
function atticVent(w, H, look) { const b = new Boxes(plain(look.trim, .55), true), y = H * .3; b.add(.5, .62, .05, 0, y, .05, .01).done(w); const d = new Boxes(plain('#4b4f4d', .6)); for (let i = 0; i < 6; i++) d.add(.4, .06, .03, 0, y + .06 + i * .085, .07, .004); d.done(w); }
// The boards that follow the slope at a gable end, in short pieces so none show through another roof.
function bargeBoards(g, L, shift, run, rise, base, look, open, under) { const tilt = Math.atan2(rise, run), n = 8, len = Math.hypot(run, rise) / n + .01, parts = []; for (const e of [1, -1]) if (open(e)) for (const s of [1, -1]) for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = shift + e * (L / 2 - .01); if (under(x, base + rise * t, s * run * (1 - t))) continue; const b = new T.BoxGeometry(.035, .15, len); b.rotateX(s * tilt); b.translate(x, base + rise * t - .06, s * run * (1 - t)); parts.push(b); } if (!parts.length) return; const m = new T.Mesh(T.mergeGeometries(parts), plain(look.trim, .55)); m.castShadow = true; g.add(m); }
function flatRoof(parent, r, look, walls) { const top = new Boxes(plain('#8d8a84', 1)); top.add(r.x1 - r.x0 - .1, .08, r.z1 - r.z0 - .1, (r.x0 + r.x1) / 2, EAVES - .02, (r.z0 + r.z1) / 2, .002).done(parent); }
function parapet(parent, walls, look) { const b = new Boxes(plain(look.wall.color, .9)), c = new Boxes(plain(look.roof.color, .6)); for (const w of walls) { const flatWay = w.side === 'front' || w.side === 'back', L = w.to - w.from, mid = (w.from + w.to) / 2, at = w.at - OUT[w.side] * .1; b.add(flatWay ? L : .2, .42, flatWay ? .2 : L, flatWay ? mid : at, EAVES, flatWay ? at : mid, .004); c.add(flatWay ? L + .08 : .3, .05, flatWay ? .3 : L + .08, flatWay ? mid : at, EAVES + .42, flatWay ? at : mid, .01); } b.done(parent); c.done(parent); }
function chimneys(parent, rooms, rects, look, info) {
  const peak = look.roof.kind === 'flat' ? 1 : Math.max(...rects.map(r => Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2 * PITCH[look.roof.kind]), .6); for (const r of rooms) { const [cx, cz] = centreOf(r); for (const i of r.items) { if (!info(i.k)?.fire) continue; const g = new T.Group(), h = peak + .75; g.position.set(cx + i.x, EAVES - .5, cz + i.z + .1); const kind = look.wall.kind === 'brick' || look.wall.kind === 'batten' ? 'housebrick' : 'fieldstone', body = new Boxes(plain('#9a907f', 1)); body.add(.66, h + .5, .5, 0, 0, 0).done(g); for (const [L, x, z, t] of [[.7, 0, .26, 0], [.7, 0, -.26, 0], [.54, .34, 0, 1], [.54, -.34, 0, 1]]) masonry(g, kind, L, h + .5, .06, m => { m.position.set(x, 0, z); m.rotation.y = t * Math.PI / 2; }); const cap = new Boxes(plain('#8d8a84', .9)); cap.add(.86, .08, .7, 0, h + .5, 0, .015).add(.2, .26, .2, -.15, h + .58, 0, .03).add(.2, .26, .2, .15, h + .58, 0, .03).done(g); parent.add(g); } }
}

// ---------- the whole thing ----------
// help: { info(k), sizeOf(item), model(item), style: { window, door }, night }
export function buildHouse(rooms, look, help) {
  const g = new T.Group(); g.name = 'house'; if (!rooms.length) return g; const walls = outline(rooms), main = (rooms.find(r => r.type === 'living') ?? rooms[0]).id;
  const all = [...fromRooms(rooms, help.info, help.sizeOf), ...frontSlots(rooms, look, main)].map(o => ({ ...o, wall: wallFor(walls, o) })).filter(o => o.wall);
  for (const w of walls) {
    const group = wallGroup(g, w), L = w.to - w.from, list = clearOfEachOther(openingsOn(w, all, help.sizeOf, look, help.style)).filter(o => Math.abs(o.x) + o.w / 2 < L / 2 - .1), shown = list.filter(o => o.kind !== 'none'), holes = shown.map(o => [o.x - o.w / 2, o.x + o.w / 2, o.kind === 'door' ? 0 : o.y, o.y + o.h]);
    wallBody(group, L, EAVES + (look.roof.kind === 'flat' ? 0 : LIFT / 2), holes, look); COVER[look.wall.kind](group, L, EAVES, holes.map(([a, b, c, d]) => [a - .07, b + .07, c - .05, d + .09]), look.wall.color, () => L / 2, look.trim); const trim = new Boxes(plain(look.trim, .55), true), shut = new Boxes(plain(look.shutters ?? '#fff', .6), true); trim.add(L + .04, .1, .05, 0, EAVES - .1, .03, .006); if (!['stone', 'brick', 'timber'].includes(look.wall.kind)) for (const s of [-1, 1]) trim.add(.09, EAVES, .045, s * (L / 2 - .025), 0, .012, .006);
    shown.forEach((o, i) => { surround(trim, o.x, o.kind === 'door' ? 0 : o.y, o.w, o.h, o.kind === 'door'); if (o.kind === 'door') { pane(group, o.x, .02, o.w, o.h - .04, 0); porch(group, o.x, o.w, look); } else { pane(group, o.x, o.y, o.w, o.h, help.night); if (look.shutters) shutters(shut, o.x, o.y, o.w, o.h); if (look.boxes && o.w > .5) flowerBox(group, o.x, o.y, o.w, look, i + 1); } hang(group, o, look, help); }); trim.done(group); shut.done(group); for (const o of list) if (o.key) tapTarget(group, o);
    const foot = new Boxes(plain('#a39c90', .95)); foot.add(L + .06, .16, .06, 0, -.03, .03, .01).done(group);
  }
  roofOver(g, rooms, walls, look, help.info); return g;
}
function hang(group, o, look, help) { const item = o.own ? { ...o.item, t: { ...o.item.t, ...(o.kind === 'door' ? {} : help.style.tint(look.frame)) } } : o.item, m = help.model(item), { half, low, mid } = help.sizeOf(item); m.position.set(o.x - mid.x, o.kind === 'door' ? 0 : o.own ? o.y - .015 : o.item.y, -.09); if (o.kind === 'door') tintDoor(m, look.door); group.add(m); }
function tintDoor(model, color) { model.traverse(m => { if (m.isMesh && !/glass|clear|brass|chrome|metal|coat$/i.test(m.material.name)) { m.material = m.material.clone(); m.material.color.set(color); m.userData.own = true; } }); }
function tapTarget(group, o) { const m = new T.Mesh(new T.PlaneGeometry(Math.max(.9, o.w + .3), 2.2), new T.MeshBasicMaterial({ visible: false })); m.position.set(o.x, 1.25, .16); m.userData.slot = o.key; m.userData.now = o.kind; group.add(m); }
function roofOver(g, rooms, walls, look, info) { const lid = new T.Group(), rects = roofRects(rooms); lid.name = 'roof'; if (look.roof.kind === 'flat') { for (const r of rects) flatRoof(lid, r, look); parapet(lid, walls, look); } else for (const r of rects) pitched(lid, r, look, rects.filter(q => q !== r)); chimneys(lid, rooms, rects, look, info); g.add(lid); }

// ---------- lid off: floors, low walls, and whatever the rooms hold ----------
export function buildPlanRoom(room, furniture) {
  const g = new T.Group(), [cx, cz] = centreOf(room); g.position.set(cx, PLAN_LIFT, cz); g.userData.room = room.id; g.add(buildFloor(room.look, room)); if (furniture) g.add(furniture);
  const b = new Boxes(plaster(room.look.wall.color)), cap = new Boxes(plain('#4b4a45', .8)), t = .1; for (const side of ['back', 'front', 'left', 'right']) for (const r of runs(room, side)) { const flatWay = side === 'back' || side === 'front', L = r.to - r.from, mid = (r.from + r.to) / 2, at = r.at - OUT[side] * (t / 2 - .001), low = side === 'front' || side === 'right' ? .3 : LOW; b.add(flatWay ? L : t, low, flatWay ? t : L - .002, flatWay ? mid : at, 0, flatWay ? at : mid, .002); cap.add(flatWay ? L : t + .004, .018, flatWay ? t + .004 : L, flatWay ? mid : at, low, flatWay ? at : mid, .002); } for (const w of room.walls ?? []) { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), flatWay = Math.abs(w.b[0] - w.a[0]) > .01, x = (w.a[0] + w.b[0]) / 2, z = (w.a[1] + w.b[1]) / 2, gap = w.kind === 'arch' && L > 1.3 ? .5 : 0, low = w.kind === 'half' ? .45 : LOW * .8; for (const k of gap ? [-1, 1] : [0]) { const long = gap ? L / 2 - gap : L, off = k * (L / 2 - long / 2), px = x + (flatWay ? off : 0), pz = z + (flatWay ? 0 : off); b.add(flatWay ? long : .14, low, flatWay ? .14 : long, px, 0, pz, .002); cap.add(flatWay ? long : .144, .018, flatWay ? .144 : long, px, low, pz, .002); } }
  b.done(g); cap.done(g); return g;
}
export { insideHouse };
