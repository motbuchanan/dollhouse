// Builds a room: two walls, floor, trim and the low front edge. All sizes are metres; the room is centred on 0,0.
import * as T from './three-kit.js';
import { insideRoom, runs, strips } from './plan.js';
import { picture, plain, plaster, throwAway, tiles, wallpaper, wood } from './surfaces.js';

export const HEIGHT = 2.45, THICK = .3, SMALLEST = 2.5, LARGEST = 12;
// The next size up or down for the plus and minus buttons. Rooms drawn by hand can already be past either limit.
export const nextSize = (now, by) => { const to = Math.round((now + by) * 100) / 100; return by > 0 ? Math.max(now, Math.min(LARGEST, to)) : Math.min(now, Math.max(SMALLEST, to)); };
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + (b - a) * rnd();

// Collects boxes that share a material, so a wall of boards costs one draw instead of forty.
export class Boxes {
  constructor(material, sharp = false) { this.material = material; this.sharp = sharp; this.parts = []; }      // sharp: plain corners, for things seen from far away
  add(w, h, d, x, y, z, round = .005, shade = 1) {
    if (w < .004 || h < .004 || d < .002) return this;
    const g = this.sharp ? new T.BoxGeometry(w, h, d).toNonIndexed() : new T.RoundedBoxGeometry(w, h, d, 1, Math.min(round, w / 2.1, h / 2.1, d / 2.1)); g.translate(x, y + h / 2, z);
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(shade), 3)); this.parts.push(g); return this;
  }
  done(parent) {
    if (!this.parts.length) return null; this.material.vertexColors = true; const m = new T.Mesh(T.mergeGeometries(this.parts), this.material); for (const g of this.parts) g.dispose();
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  }
  // Wood grain that runs along the longest side.
  grain(mesh, along) { const p = mesh.geometry.attributes.position, uv = mesh.geometry.attributes.uv; for (let i = 0; i < p.count; i++) { const a = p.getComponent(i, along), b = p.getComponent(i, along === 0 ? 2 : 0) + p.getY(i); uv.setXY(i, b * 2.2, a * .55); } return mesh; }
}
// The parts of a strip that are left once the openings are taken out of it.
export function gaps(from, to, low, high, holes) {
  let runs = [[from, to]];
  for (const [a, b, c, d] of holes) if (c < high - .001 && d > low + .001) runs = runs.flatMap(([s, e]) => b <= s || a >= e ? [[s, e]] : [[s, Math.min(e, a)], [Math.max(s, b), e]].filter(([x, y]) => y - x > .012));
  return runs;
}

function roughStone() {
  const g = new T.RoundedBoxGeometry(1, 1, 1, 3, .2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 7 + y * 5) * .018 + Math.sin(y * 11 - z * 6) * .014; p.setXYZ(i, x + n * .5, y + n, z + n * 2.2); }
  g.computeVertexNormals(); return g;
}
// A stone seen only from the front: a flat face with softened edges, in 18 triangles.
function pillow() {
  const p = [], idx = []; for (const [k, z] of [[.5, -.5], [.5, .22], [.39, .5]]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(x * k, y * k, z);
  for (const r of [0, 4]) for (let i = 0; i < 4; i++) { const a = r + i, b = r + (i + 1) % 4; idx.push(a, b, b + 4, a, b + 4, a + 4); } idx.push(8, 9, 10, 8, 10, 11);
  const g = new T.BufferGeometry(), uv = []; for (let i = 0; i < p.length; i += 3) uv.push(p[i] + .5, p[i + 1] + .5); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const MASONRY = {
  stone: { rows: [.08, .2], lengths: [.13, .44], gap: .012, tones: ['#cfc6b4', '#d8cbb2', '#b9b3a7', '#c4b69c', '#d3cec0', '#aca393'], geometry: roughStone },
  brick: { rows: [.075, .0751], lengths: [.215, .2151], gap: .011, tones: ['#a9624a', '#b5705a', '#96523d', '#8c5547', '#bd7d66', '#a4604c'], geometry: () => new T.RoundedBoxGeometry(1, 1, 1, 1, .04) },
  fieldstone: { rows: [.14, .27], lengths: [.2, .58], gap: .018, tones: ['#cfc6b4', '#d8cbb2', '#b9b3a7', '#c4b69c', '#d3cec0', '#aca393'], geometry: pillow },
  housebrick: { rows: [.085, .0851], lengths: [.24, .2401], gap: .012, tones: ['#a9624a', '#b5705a', '#96523d', '#8c5547', '#bd7d66', '#a4604c'], geometry: () => new T.BoxGeometry(1, 1, 1) },
};
const ROUGH = ['stone', 'fieldstone'], BRICKS = ['brick', 'housebrick'];
// Stone or brick laid in rows, cut to fit around openings. "paint" turns it all one color.
// reach(y) gives half the length of the row at that height, for walls that narrow toward the top.
export function masonry(parent, kind, length, height, depth, place = () => {}, holes = [], paint = null, reach = () => length / 2) {
  const k = MASONRY[kind], list = []; let y = 0, row = 0;
  while (y < height - .02) {
    const h = Math.min(height - y, between(...k.rows)); let x = -length / 2 - (BRICKS.includes(kind) ? (row % 2) * k.lengths[0] / 2 : between(0, .15)), edge = reach(y + h / 2); row++;
    while (x < length / 2) { const w = between(...k.lengths); for (const [a, b] of gaps(Math.max(x, -edge), Math.min(x + w, edge), y, y + h, holes)) if (b - a > .03) list.push([(a + b) / 2, y + h / 2, b - a - k.gap, h - k.gap]); x += w; }
    y += h;
  }
  const mesh = new T.InstancedMesh(k.geometry(), plaster('#ffffff', 1.3), list.length), o = new T.Object3D(), c = new T.Color();
  list.forEach(([x, yy, w, h], i) => { o.position.set(x, yy, between(-.006, .006)); o.scale.set(w, h, depth); if (ROUGH.includes(kind)) o.rotation.set(between(-.04, .04), between(-.05, .05), between(-.02, .02)); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(paint ?? k.tones[Math.floor(rnd() * k.tones.length)]).multiplyScalar(between(.85, 1.08))); });
  mesh.castShadow = mesh.receiveShadow = true; place(mesh); parent.add(mesh); return mesh;
}

// ---------- walls. Inside each wall's own group, x runs along it, y up, and z points into the room ----------
function wallBody(group, length, holes, finish) {
  const s = new T.Shape(); s.moveTo(-length / 2, 0); s.lineTo(length / 2, 0); s.lineTo(length / 2, HEIGHT); s.lineTo(-length / 2, HEIGHT); s.closePath();
  for (const [a, b, c, d] of holes) { const p = new T.Path(), low = Math.max(c, .001); p.moveTo(a, low); p.lineTo(a, d); p.lineTo(b, d); p.lineTo(b, low); p.closePath(); s.holes.push(p); }
  const inside = finish.kind === 'paper' ? wallpaper(finish.pattern ?? 'vine', finish.color, finish.second ?? '#ffffff') : plaster(['brick', 'stone'].includes(finish.kind) ? '#9a907f' : finish.color);
  const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: THICK, bevelEnabled: false }), inside); m.position.z = -THICK; m.castShadow = m.receiveShadow = true; group.add(m);
}
export function verticalBoards(set, length, low, high, holes, count, thick, gap, varied) {
  const w = length / count; for (let i = 0; i < count; i++) { const a = -length / 2 + i * w; let runs = [[low, high]]; for (const [ha, hb, hc, hd] of holes) if (hb > a + .01 && ha < a + w - .01) runs = runs.flatMap(([s, e]) => hd <= s || hc >= e ? [[s, e]] : [[s, Math.min(e, hc)], [Math.max(s, hd), e]].filter(([p, q]) => q - p > .01)); for (const [s, e] of runs) set.add(w - gap, e - s, thick, a + w / 2, s, thick / 2, .004, varied ? between(.85, 1.1) : 1); }
}
const COVERINGS = {
  boards: (g, L, holes, f) => { const s = new Boxes(plain(f.color, .55)); verticalBoards(s, L, 0, HEIGHT, holes, Math.round(L / .11), .018, .004); s.done(g); },
  panel: (g, L, holes, f) => { const s = new Boxes(wood(f.color)); verticalBoards(s, L, 0, HEIGHT, holes, Math.round(L / .105), .03, .012, true); s.grain(s.done(g), 1); },
  shiplap: (g, L, holes, f) => { const s = new Boxes(plain(f.color, .55)); for (let y = 0; y < HEIGHT - .01; y += .175) { const h = Math.min(.171, HEIGHT - y); for (const [a, b] of gaps(-L / 2, L / 2, y, y + h, holes)) s.add(b - a, h, .016, (a + b) / 2, y, .008, .002); } s.done(g); },
  brick: (g, L, holes, f) => masonry(g, 'brick', L, HEIGHT, .05, m => { m.position.z = .012; }, holes, f.painted ? f.color : null),
  stone: (g, L, holes, f) => masonry(g, 'stone', L, HEIGHT, .08, m => { m.position.z = .01; }, holes, f.painted ? f.color : null),
};
const LOWER = {
  beadboard: (g, L, holes, f) => { const s = new Boxes(plain(f.color, .55)); verticalBoards(s, L, 0, .9, holes, Math.round(L / .11), .02, .004); for (const [a, b] of gaps(-L / 2, L / 2, .9, .935, holes)) s.add(b - a, .035, .045, (a + b) / 2, .9, .0225); s.done(g); },
  panelled: (g, L, holes, f) => { const s = new Boxes(plain(f.color, .5)), n = Math.max(1, Math.round(L / .62)), w = L / n; for (const [a, b] of gaps(-L / 2, L / 2, 0, .92, holes)) s.add(b - a, .92, .014, (a + b) / 2, 0, .007); for (let i = 0; i < n; i++) { const x = -L / 2 + (i + .5) * w; if (holes.some(([a, b, c]) => c < .85 && b > x - w / 2 && a < x + w / 2)) continue; for (const [pw, ph, px, py] of [[w - .14, .022, x, .2], [w - .14, .022, x, .78], [.022, .6, x - w / 2 + .08, .2], [.022, .6, x + w / 2 - .08, .2]]) s.add(pw, ph, .014, px, py, .02, .005); } for (const [a, b] of gaps(-L / 2, L / 2, .92, .96, holes)) s.add(b - a, .04, .045, (a + b) / 2, .92, .0225); s.done(g); },
};
function trim(group, L, holes, color, coated) {
  const s = new Boxes(plain(color, .5)); for (const [a, b] of gaps(-L / 2, L / 2, 0, .11, holes)) s.add(b - a, .11, .018 + coated, (a + b) / 2, 0, (.018 + coated) / 2, .004); s.add(L, .05, .045, 0, HEIGHT - .05, .0225, .01); s.done(group);
}
function wall(parent, look, finish, length, holes, bodyLength) {
  wallBody(parent, bodyLength, holes, finish); const g = new T.Group(); g.name = 'cover'; parent.add(g);
  COVERINGS[finish.kind]?.(g, length, holes, finish); if (look.lower && look.lower.kind !== 'none' && !['brick', 'stone'].includes(finish.kind)) LOWER[look.lower.kind]?.(g, length, holes, look.lower);
  if (!['brick', 'stone'].includes(finish.kind) || look.lower?.kind === 'none') trim(g, length, holes, look.trim, ['brick', 'stone'].includes(finish.kind) ? .03 : look.lower && look.lower.kind !== 'none' ? .008 : 0);
}

// ---------- floor ----------
function planks(parent, W, D, color, wide) {
  const s = new Boxes(wood(color)); for (let z = -D / 2; z < D / 2 - .005; z += wide) { const w = Math.min(wide, D / 2 - z); let x = -W / 2 - between(0, 1.2); while (x < W / 2) { const len = between(1.1, 1.9), a = Math.max(x, -W / 2), b = Math.min(x + len, W / 2); if (b > a + .02) s.add(b - a - .003, .02, w - .003, (a + b) / 2, -.02, z + w / 2, .002, between(.78, 1.12)); x += len; } }
  const m = s.done(parent), p = m.geometry.attributes.position, uv = m.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) * 2.2 + Math.floor((p.getZ(i) + D) / wide) * .37, p.getX(i) * .55); m.castShadow = false; return m;
}
const FLOORS = {
  planks: (g, W, D, f) => planks(g, W, D, f.color, .19), narrow: (g, W, D, f) => planks(g, W, D, f.color, .085),
  parquet: (g, W, D, f) => sheet(g, W, D, Object.assign(new T.MeshStandardMaterial({ roughness: .6, map: picture('parquet', .38, true), normalMap: picture('parquet-bumps', .38) }), { color: new T.Color(f.color).multiplyScalar(1.5) })),
  tile: (g, W, D, f) => sheet(g, W, D, tiles(f.color, null, .4)), check: (g, W, D, f) => sheet(g, W, D, tiles(f.color, f.second ?? '#2f3133', .3)),
  concrete: (g, W, D, f) => sheet(g, W, D, Object.assign(plaster(f.color, .35), { roughness: .5 })), flagstone: (g, W, D, f) => { sheet(g, W, D, plain('#8f887a', 1)).position.y = -.012; const m = masonry(g, 'stone', W, D, .03, o => { o.rotation.x = -Math.PI / 2; o.position.set(0, -.012, D / 2); }); m.scale.set(1, 1, 1); m.castShadow = false; return m; },
};
function sheet(parent, W, D, material) { const s = new T.PlaneGeometry(W, D), uv = s.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W, uv.getY(i) * D); const m = new T.Mesh(s, material); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; parent.add(m); return m; }
export const FLOOR_NAMES = { planks: 'Wide boards', narrow: 'Narrow boards', parquet: 'Herringbone', tile: 'Tile', check: 'Checkerboard', flagstone: 'Flagstone', concrete: 'Concrete' };
export const WALL_NAMES = { paint: 'Paint', paper: 'Wallpaper', boards: 'Upright boards', shiplap: 'Shiplap', panel: 'Wood panels', brick: 'Brick', stone: 'Stone' };
export const LOWER_NAMES = { none: 'None', beadboard: 'Beadboard', panelled: 'Panelled' };

// ---------- putting the shape together ----------
const FACE = { back: 0, left: Math.PI / 2 };
// A group for one straight wall piece. Inside it, x runs along the wall from its middle and z points into the room.
function wallPiece(parent, side, run, extra = 0) {
  const g = new T.Group(), mid = (run.from + run.to) / 2; g.rotation.y = FACE[side]; if (side === 'back') g.position.set(mid, 0, run.at + extra); else g.position.set(run.at + extra, 0, mid); g.userData.walls = [[side, run.at]]; parent.add(g); return g;
}
// The openings that belong to one wall piece, measured from its middle.
function holesIn(run, side, list) { const mid = (run.from + run.to) / 2, turn = side === 'left' ? -1 : 1; return list.filter(([a, b]) => (a + b) / 2 > run.from && (a + b) / 2 < run.to).map(([a, b, c, d, solid]) => { const p = (a - mid) * turn, q = (b - mid) * turn; return [Math.min(p, q), Math.max(p, q), c, d, solid]; }); }
function tallWalls(room, look, shape, openings) {
  const outside = new T.MeshBasicMaterial({ color: '#eef4f2' }); outside.name = 'outside';
  for (const side of ['back', 'left']) for (const run of runs(shape, side)) {
    if (run.low) { lowWall(room, look, side, run); continue; }
    const g = wallPiece(room, side, run), L = run.to - run.from, holes = holesIn(run, side, openings[side]); wall(g, look, side === 'back' ? look.accent ?? look.wall : look.wall, L, holes, L - .001);
    for (const [a, b, c, d, solid] of holes) { if (solid) continue; const p = new T.Mesh(new T.PlaneGeometry(b - a, d - c), outside); p.position.set((a + b) / 2, (c + d) / 2, -THICK + .015); g.add(p); }
  }
}
const LOW_WALL = .95;
function lowWall(room, look, side, run) { const g = wallPiece(room, side, run), L = run.to - run.from, face = new Boxes(plain(look.lower?.kind !== 'none' && look.lower ? look.lower.color : look.wall.color, .7)), cap = new Boxes(wood(look.beam)); face.add(L - .002, LOW_WALL, THICK - .1, 0, 0, -(THICK - .1) / 2, .004).done(g); cap.add(L + .04, .05, THICK - .04, 0, LOW_WALL, -(THICK - .1) / 2, .01).done(g); }
// Fills the gap behind the walls where a back wall meets a left wall.
function cornerPosts(room, look, shape) {
  for (const b of runs(shape, 'back')) for (const l of runs(shape, 'left')) if (!b.low && !l.low && Math.abs(b.from - l.at) < .01 && Math.abs(l.from - b.at) < .01) { const post = new T.Mesh(new T.BoxGeometry(THICK, HEIGHT, THICK), plaster(look.wall.color)); post.position.set(l.at - THICK / 2, HEIGHT / 2, b.at - THICK / 2); post.castShadow = true; post.userData.walls = [['back', b.at], ['left', l.at]]; room.add(post); }
}
function beams(room, look, shape) {
  for (const side of ['back', 'left']) for (const r of runs(shape, side).filter(r => !r.low)) { const g = new T.Group(), b = new Boxes(wood(look.beam)); g.userData.walls = [[side, r.at]]; if (side === 'back') b.add(r.to - r.from + THICK + .02, .06, THICK + .02, (r.from + r.to - THICK) / 2, HEIGHT, r.at - THICK / 2, .008); else b.add(THICK + .02, .058, r.to - r.from, r.at - THICK / 2, HEIGHT, (r.from + r.to) / 2, .008); b.done(g); room.add(g); }
}
// Open sides: a low edge along the front and right. Ends reach out around outer corners and stop short at inner ones.
function edgeSpans(shape, side, outerEnd) {
  const deeper = (r, u) => side === 'front' ? insideRoom(shape, u, r.at + .02) : insideRoom(shape, r.at + .02, u); return runs(shape, side).map(r => ({ at: r.at, from: r.from + (deeper(r, r.from - .02) ? THICK : -THICK), to: r.to + (deeper(r, r.to + .02) ? -THICK : outerEnd) })).filter(r => r.to - r.from > .05);
}
function lowEdges(g, look, shape) {
  const kind = ['stone', 'brick'].includes(look.edge) ? look.edge : null, base = new Boxes(plain(kind ? '#9a907f' : look.edge === 'boards' ? '#efece5' : '#d9d3c7', .9)), cap = new Boxes(plain(kind === 'brick' ? '#8d8a84' : '#a39c90', .9));
  for (const s of strips(shape)) base.add(s.x1 - s.x0, .26, s.z1 - s.z0, (s.x0 + s.x1) / 2, -.3, (s.z0 + s.z1) / 2, .002);
  for (const e of edgeSpans(shape, 'front', THICK)) { const L = e.to - e.from, x = (e.from + e.to) / 2; base.add(L, .27, THICK, x, -.3, e.at + THICK / 2, .01); cap.add(L, .04, THICK, x, -.025, e.at + THICK / 2, .012); if (kind) masonry(g, kind, L, .27, .07, m => m.position.set(x, -.3, e.at + THICK)); }
  for (const e of edgeSpans(shape, 'right', 0)) { const L = e.to - e.from, z = (e.from + e.to) / 2; base.add(THICK, .27, L, e.at + THICK / 2, -.3, z, .01); cap.add(THICK, .04, L, e.at + THICK / 2, -.025, z, .012); if (kind) masonry(g, kind, L, .27, .07, m => { m.position.set(e.at + THICK, -.3, z); m.rotation.y = Math.PI / 2; }); }
  base.done(g); cap.done(g); if (kind) wallEnds(g, kind, shape);
}
// Stone or brick on the cut end of a wall, wherever it can be seen.
function wallEnds(g, kind, shape) {
  const seen = (side, r) => !(side === 'back' ? insideRoom(shape, r.to + .02, r.at - .02) : insideRoom(shape, r.at - .02, r.to + .02)); for (const side of ['back', 'left']) for (const r of runs(shape, side)) if (!r.low && seen(side, r)) { const end = new T.Group(); end.userData.walls = [[side, r.at]]; g.add(end); masonry(end, kind, THICK, HEIGHT, .07, m => { if (side === 'back') { m.position.set(r.to, 0, r.at - THICK / 2); m.rotation.y = Math.PI / 2; } else m.position.set(r.at - THICK / 2, 0, r.to); }); }
}
// ---------- walls that stand inside a room ----------
export const STANDING = { full: 'Full wall', arch: 'With an archway', half: 'Half wall' }, HALF = 1.05, ARCH = .5;      // metres: height of a half wall, half the width of an archway
const STAND = .12;
export function standingWall(look, w) {
  const g = new T.Group(), L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), flatWay = Math.abs(w.b[0] - w.a[0]) > Math.abs(w.b[1] - w.a[1]), kind = w.kind === 'arch' && L < ARCH * 2 + .3 ? 'full' : w.kind, tall = kind === 'half' ? HALF : HEIGHT; g.position.set((w.a[0] + w.b[0]) / 2, 0, (w.a[1] + w.b[1]) / 2); if (!flatWay) g.rotation.y = Math.PI / 2;
  const s = new T.Shape(); s.moveTo(-L / 2, 0); s.lineTo(-L / 2, tall); s.lineTo(L / 2, tall); s.lineTo(L / 2, 0); if (kind === 'arch') { s.lineTo(ARCH, 0); s.lineTo(ARCH, 1.55); s.absarc(0, 1.55, ARCH, 0, Math.PI, false); s.lineTo(-ARCH, 0); } s.closePath();
  const body = new T.Mesh(new T.ExtrudeGeometry(s, { depth: STAND, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -STAND / 2), plaster(look.wall.color)); body.castShadow = body.receiveShadow = true; g.add(body);
  const base = new Boxes(plain(look.trim, .5)), top = new Boxes(wood(look.beam)), spans = kind === 'arch' ? [[-L / 2, -ARCH], [ARCH, L / 2]] : [[-L / 2, L / 2]]; for (const [a, b] of spans) base.add(b - a, .11, STAND + .036, (a + b) / 2, 0, 0, .004); top.add(L + .04, .05, STAND + .06, 0, tall, 0, .01); base.done(g); top.done(g); return g;
}
export function buildFloor(look, shape) {
  const f = new T.Group(); f.name = 'floor'; for (const s of strips(shape)) { const g = new T.Group(), w = s.x1 - s.x0, d = s.z1 - s.z0; g.position.set((s.x0 + s.x1) / 2, 0, (s.z0 + s.z1) / 2); (FLOORS[look.floor.kind] ?? FLOORS.planks)(g, w, d, look.floor); lineUp(g, s); f.add(g); } return f;
}
// Tiles and herringbone carry on from one strip to the next instead of starting again.
function lineUp(g, s) { g.traverse(m => { if (!m.isMesh || m.geometry.type !== 'PlaneGeometry') return; const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + s.x0, uv.getY(i) - s.z1); }); }
// shape: the room itself, see plan.js. openings: { back: [[from, to, low, high]], left: [...] } measured along x and along z.
export function buildRoom(look, shape, openings) {
  seed = 7; const room = new T.Group(); tallWalls(room, look, shape, openings); cornerPosts(room, look, shape); room.add(buildFloor(look, shape)); beams(room, look, shape); lowEdges(room, look, shape); for (const w of shape.walls ?? []) room.add(standingWall(look, w)); return room;
}
export function removeRoom(room) { room.removeFromParent(); room.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); throwAway(o.material); }); }
