// Builds a room: two walls, floor, trim and the low front edge. All sizes are metres; the room is centred on 0,0.
import * as T from './three-kit.js';
import { picture, plain, plaster, throwAway, tiles, wallpaper, wood } from './surfaces.js';

export const HEIGHT = 2.45, THICK = .3, SMALLEST = 2.5, LARGEST = 9;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + (b - a) * rnd();

// Collects boxes that share a material, so a wall of boards costs one draw instead of forty.
export class Boxes {
  constructor(material) { this.material = material; this.parts = []; }
  add(w, h, d, x, y, z, round = .005, shade = 1) {
    if (w < .004 || h < .004 || d < .002) return this;
    const g = new T.RoundedBoxGeometry(w, h, d, 1, Math.min(round, w / 2.1, h / 2.1, d / 2.1)); g.translate(x, y + h / 2, z);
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
function gaps(from, to, low, high, holes) {
  let runs = [[from, to]];
  for (const [a, b, c, d] of holes) if (c < high - .001 && d > low + .001) runs = runs.flatMap(([s, e]) => b <= s || a >= e ? [[s, e]] : [[s, Math.min(e, a)], [Math.max(s, b), e]].filter(([x, y]) => y - x > .012));
  return runs;
}

function roughStone() {
  const g = new T.RoundedBoxGeometry(1, 1, 1, 3, .2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 7 + y * 5) * .018 + Math.sin(y * 11 - z * 6) * .014; p.setXYZ(i, x + n * .5, y + n, z + n * 2.2); }
  g.computeVertexNormals(); return g;
}
const MASONRY = {
  stone: { rows: [.08, .2], lengths: [.13, .44], gap: .012, tones: ['#cfc6b4', '#d8cbb2', '#b9b3a7', '#c4b69c', '#d3cec0', '#aca393'], geometry: roughStone },
  brick: { rows: [.075, .0751], lengths: [.215, .2151], gap: .011, tones: ['#a9624a', '#b5705a', '#96523d', '#8c5547', '#bd7d66', '#a4604c'], geometry: () => new T.RoundedBoxGeometry(1, 1, 1, 1, .04) },
};
// Stone or brick laid in rows, cut to fit around openings. "paint" turns it all one color.
export function masonry(parent, kind, length, height, depth, place = () => {}, holes = [], paint = null) {
  const k = MASONRY[kind], list = []; let y = 0, row = 0;
  while (y < height - .02) {
    const h = Math.min(height - y, between(...k.rows)); let x = -length / 2 - (kind === 'brick' ? (row % 2) * .108 : between(0, .15)); row++;
    while (x < length / 2) { const w = between(...k.lengths); for (const [a, b] of gaps(Math.max(x, -length / 2), Math.min(x + w, length / 2), y, y + h, holes)) if (b - a > .03) list.push([(a + b) / 2, y + h / 2, b - a - k.gap, h - k.gap]); x += w; }
    y += h;
  }
  const mesh = new T.InstancedMesh(k.geometry(), plaster('#ffffff', 1.3), list.length), o = new T.Object3D(), c = new T.Color();
  list.forEach(([x, yy, w, h], i) => { o.position.set(x, yy, between(-.006, .006)); o.scale.set(w, h, depth); if (kind === 'stone') o.rotation.set(between(-.04, .04), between(-.05, .05), between(-.02, .02)); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(paint ?? k.tones[Math.floor(rnd() * k.tones.length)]).multiplyScalar(between(.85, 1.08))); });
  mesh.castShadow = mesh.receiveShadow = true; place(mesh); parent.add(mesh); return mesh;
}

// ---------- walls. Inside each wall's own group, x runs along it, y up, and z points into the room ----------
function wallBody(group, length, holes, finish) {
  const s = new T.Shape(); s.moveTo(-length / 2, 0); s.lineTo(length / 2, 0); s.lineTo(length / 2, HEIGHT); s.lineTo(-length / 2, HEIGHT); s.closePath();
  for (const [a, b, c, d] of holes) { const p = new T.Path(), low = Math.max(c, .001); p.moveTo(a, low); p.lineTo(a, d); p.lineTo(b, d); p.lineTo(b, low); p.closePath(); s.holes.push(p); }
  const inside = finish.kind === 'paper' ? wallpaper(finish.pattern ?? 'vine', finish.color, finish.second ?? '#ffffff') : plaster(['brick', 'stone'].includes(finish.kind) ? '#9a907f' : finish.color);
  const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: THICK, bevelEnabled: false }), inside); m.position.z = -THICK; m.castShadow = m.receiveShadow = true; group.add(m);
}
function verticalBoards(set, length, low, high, holes, count, thick, gap, varied) {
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

function edges(g, look, W, D) {
  const beam = new Boxes(wood(look.beam)), L = -W / 2, B = -D / 2; beam.add(W + THICK + .02, .06, THICK + .02, -THICK / 2, HEIGHT, B - THICK / 2, .008).add(THICK + .02, .06, D, L - THICK / 2, HEIGHT, 0, .008); beam.done(g);
  const kind = ['stone', 'brick'].includes(look.edge) ? look.edge : null, base = new Boxes(plain(kind ? '#9a907f' : look.edge === 'boards' ? '#efece5' : '#d9d3c7', .9)); base.add(W + 2 * THICK, .27, D + 2 * THICK, 0, -.3, 0, .01).done(g);
  if (kind) { masonry(g, kind, W + 2 * THICK, .27, .07, m => m.position.set(0, -.3, D / 2 + THICK)); masonry(g, kind, D + 2 * THICK, .27, .07, m => { m.position.set(W / 2 + THICK, -.3, 0); m.rotation.y = Math.PI / 2; }); masonry(g, kind, THICK, HEIGHT, .07, m => { m.position.set(W / 2, 0, B - THICK / 2); m.rotation.y = Math.PI / 2; }); masonry(g, kind, THICK, HEIGHT, .07, m => m.position.set(L - THICK / 2, 0, D / 2)); }
  const cap = new Boxes(plain(kind === 'brick' ? '#8d8a84' : '#a39c90', .9)); cap.add(W + 2 * THICK, .04, THICK, 0, -.025, D / 2 + THICK / 2, .012).add(THICK, .04, D + THICK, W / 2 + THICK / 2, -.025, -THICK / 2, .012).done(g);
}
// openings: { back: [[from, to, low, high]], left: [...] } measured along each wall
export function buildRoom(look, W, D, openings) {
  seed = 7; const room = new T.Group(), back = new T.Group(), left = new T.Group(); back.position.z = -D / 2; left.position.x = -W / 2; left.rotation.y = Math.PI / 2; room.add(back, left);
  wall(back, look, look.accent ?? look.wall, W, openings.back, W + .0001); wall(left, look, look.wall, D, openings.left, D);
  const corner = new T.Mesh(new T.BoxGeometry(THICK, HEIGHT, THICK), plaster(look.wall.color)); corner.position.set(-W / 2 - THICK / 2, HEIGHT / 2, -D / 2 - THICK / 2); corner.castShadow = true; room.add(corner);
  const outside = new T.MeshBasicMaterial({ color: '#eef4f2' }); outside.name = 'outside';
  for (const [g, list] of [[back, openings.back], [left, openings.left]]) for (const [a, b, c, d, solid] of list) { if (solid) continue; const p = new T.Mesh(new T.PlaneGeometry(b - a, d - c), outside); p.position.set((a + b) / 2, (c + d) / 2, -THICK + .015); g.add(p); }
  const f = new T.Group(); f.name = 'floor'; (FLOORS[look.floor.kind] ?? FLOORS.planks)(f, W, D, look.floor); room.add(f); edges(room, look, W, D); return room;
}
export function removeRoom(room) { room.removeFromParent(); room.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); throwAway(o.material); }); }
