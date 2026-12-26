// The shape of a room and where rooms sit on the lot. Plain geometry, nothing is drawn here.
// A room is centred on 0,0 inside a box of w by d metres. "shape" lists the rectangles [x0, z0, x1, z1] it is made of;
// a room without one fills its whole box. "at" is the back left corner of the box on the lot. "walls" are walls that stand
// inside the room: { a: [x, z], b: [x, z], kind }. x runs left to right, z runs back to front.
export const CORNERS = ['bl', 'br', 'fl', 'fr'], NARROWEST = .8, WALL = .3, YARD_EDGE = .8;
export const round = v => Math.round(v * 1000) / 1000; const EPS = .005;
const GRID = .1524; export const onGrid = v => round(Math.round(v / GRID) * GRID);      // six inches, so drawn rooms come out in tidy sizes
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const OUTWARD = { front: 1, right: 1, back: -1, left: -1 }, isFlat = side => side === 'back' || side === 'front';      // flat walls run along x

// ---------- adding and taking away rectangles ----------
const sorted = list => [...new Set(list.map(v => Math.round(v * 1000) / 1000))].sort((a, b) => a - b), covers = (rects, x, z) => rects.some(r => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
// Rebuilds a shape as strips from back to front, keeping every spot where keep(x, z) says yes.
function build(rects, keep) {
  const zs = sorted(rects.flatMap(r => [r[1], r[3]])), xs = sorted(rects.flatMap(r => [r[0], r[2]])), out = []; let open = [];
  for (let j = 0; j < zs.length - 1; j++) {
    const z = (zs[j] + zs[j + 1]) / 2, row = []; for (let i = 0; i < xs.length - 1; i++) { if (!keep((xs[i] + xs[i + 1]) / 2, z)) continue; const last = row.at(-1); if (last && last[1] === xs[i]) last[1] = xs[i + 1]; else row.push([xs[i], xs[i + 1]]); }
    open = row.map(([x0, x1]) => { const same = open.find(r => r[0] === x0 && r[2] === x1 && r[3] === zs[j]); if (same) { same[3] = zs[j + 1]; return same; } const r = [x0, zs[j], x1, zs[j + 1]]; out.push(r); return r; });
  }
  return out;
}
export const join = (a, b) => build([...a, ...b], (x, z) => covers(a, x, z) || covers(b, x, z));
export const takeAway = (a, b) => build([...a, ...b], (x, z) => covers(a, x, z) && !covers(b, x, z));
export const common = (a, b) => build([...a, ...b], (x, z) => covers(a, x, z) && covers(b, x, z));
export const areaOf = rects => rects.reduce((s, r) => s + (r[2] - r[0]) * (r[3] - r[1]), 0);
const turned = rects => build(rects.map(([a, b, c, d]) => [b, a, d, c]), (x, z) => covers(rects, z, x));
export const tooThin = rects => !rects.length || rects.some(r => r[2] - r[0] < NARROWEST - EPS) || turned(rects).some(r => r[2] - r[0] < NARROWEST - EPS);
export function inOnePiece(rects) { const seen = [0]; for (const i of seen) rects.forEach((r, k) => { const q = rects[i], x = Math.min(r[2], q[2]) - Math.max(r[0], q[0]), z = Math.min(r[3], q[3]) - Math.max(r[1], q[1]); if (!seen.includes(k) && ((x > .5 && z > -EPS) || (z > .5 && x > -EPS))) seen.push(k); }); return seen.length === rects.length; }
export const goodShape = rects => rects.length > 0 && !tooThin(rects) && inOnePiece(rects) && areaOf(rects) >= 1.4;

// ---------- one room ----------
export const rectsOf = room => room.shape ?? [[-room.w / 2, -room.d / 2, room.w / 2, room.d / 2]];
export const strips = room => rectsOf(room).map(([x0, z0, x1, z1]) => ({ x0, x1, z0, z1 }));
export const insideRoom = (room, x, z) => rectsOf(room).some(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
// Every straight wall on one side of any shape: { from, to, at }
export function edgesOf(rects, side) {
  const flat = isFlat(side), out = [], sign = OUTWARD[side], lines = sorted(rects.flatMap(r => flat ? [r[1], r[3]] : [r[0], r[2]])), stops = sorted(rects.flatMap(r => flat ? [r[0], r[2]] : [r[1], r[3]])), has = (u, v) => flat ? covers(rects, u, v) : covers(rects, v, u);
  for (const at of lines) { let run = null; for (let i = 0; i < stops.length - 1; i++) { const u = (stops[i] + stops[i + 1]) / 2, on = has(u, at - sign * .004) && !has(u, at + sign * .004); if (on && run) run.to = stops[i + 1]; else if (on) out.push(run = { from: stops[i], to: stops[i + 1], at }); else run = null; } }
  return out.sort((a, b) => a.from - b.from || a.at - b.at);
}
// Some back and left walls would stand between you and the rest of the room. Those are kept low and hold no pictures or windows.
export function runs(room, side) {
  const rects = rectsOf(room), out = edgesOf(rects, side); if (side === 'back') for (const r of out) r.low = rects.some(q => q[3] <= r.at + EPS && q[0] < r.to - EPS); if (side === 'left') for (const r of out) r.low = rects.some(q => q[2] <= r.at + EPS && q[1] < r.to - EPS); return out;
}
export function runAt(room, side, u) { const tall = runs(room, side).filter(r => !r.low), off = r => Math.max(0, r.from - u, u - r.to); return tall.sort((a, b) => off(a) - off(b))[0]; }
// Moves a footprint (half sizes rx, rz) to the nearest place where all of it is on the floor.
export function clearOfCuts(room, x, z, rx, rz) {
  const rects = rectsOf(room), whole = 4 * rx * rz, fits = (px, pz) => areaIn(rects, [px - rx, pz - rz, px + rx, pz + rz]) > whole * .97; if (fits(x, z)) return [x, z];
  const xs = [x, ...rects.flatMap(r => [r[0] + rx, r[2] - rx])], zs = [z, ...rects.flatMap(r => [r[1] + rz, r[3] - rz])]; let best = null, least = 1e9; for (const px of xs) for (const pz of zs) { const far = Math.hypot(px - x, pz - z); if (far < least && fits(px, pz)) { least = far; best = [px, pz]; } } if (best) return best;
  if (insideRoom(room, x, z)) return [x, z]; const near = rects.map(r => [clamp(x, r[0] + .1, r[2] - .1), clamp(z, r[1] + .1, r[3] - .1)]); return near.sort((p, q) => Math.hypot(p[0] - x, p[1] - z) - Math.hypot(q[0] - x, q[1] - z))[0];
}
const areaIn = (rects, [a, b, c, d]) => rects.reduce((s, r) => s + Math.max(0, Math.min(c, r[2]) - Math.max(a, r[0])) * Math.max(0, Math.min(d, r[3]) - Math.max(b, r[1])), 0);

// ---------- changing one room ----------
const cornerSpot = (room, c, inset = .05) => [c[1] === 'l' ? -room.w / 2 + inset : room.w / 2 - inset, c[0] === 'b' ? -room.d / 2 + inset : room.d / 2 - inset];
export const cornerIsIn = (room, c) => !insideRoom(room, ...cornerSpot(room, c));
const cornerRect = (room, c, a, b) => { const x0 = c[1] === 'l' ? -room.w / 2 : room.w / 2 - a, z0 = c[0] === 'b' ? -room.d / 2 : room.d / 2 - b; return [x0, z0, x0 + a, z0 + b]; };
// The rectangles this room would have with a corner pushed in, or squared off again.
export function flipCorner(room, c) { const own = rectsOf(room); if (!cornerIsIn(room, c)) return takeAway(own, [cornerRect(room, c, onGrid(room.w * .35), onGrid(room.d * .35))]); const empty = takeAway([[-room.w / 2, -room.d / 2, room.w / 2, room.d / 2]], own), [x, z] = cornerSpot(room, c); return join(own, reachable(empty, x, z)); }
function reachable(rects, x, z) { const seen = [rects.findIndex(r => x > r[0] && x < r[2] && z > r[1] && z < r[3])]; for (const i of seen) rects.forEach((r, k) => { const q = rects[i]; if (q && !seen.includes(k) && Math.min(r[2], q[2]) - Math.max(r[0], q[0]) > -EPS && Math.min(r[3], q[3]) - Math.max(r[1], q[1]) > -EPS) seen.push(k); }); return seen.map(i => rects[i]).filter(Boolean); }
// Makes the box longer or shorter down its middle, so walls on the far side move and pushed-in corners keep their size.
export function stretchBox(room, key, change) { const i = key === 'w' ? 0 : 1, move = v => round(v + (v > .01 ? change / 2 : -change / 2)); if (room.shape) room.shape = room.shape.map(r => r.map((v, k) => k % 2 === i ? move(v) : v)).filter(r => r[2] - r[0] > EPS && r[3] - r[1] > EPS); for (const w of room.walls ?? []) for (const p of [w.a, w.b]) if (Math.abs(p[i]) > .01) p[i] = move(p[i]); room[key] = round(room[key] + change); }
// Gives a room new rectangles, measured on the lot. Everything in the room stays exactly where it was on the lot.
export function setLotShape(room, rects) {
  const was = room.at ? centreOf(room) : null, x0 = Math.min(...rects.map(r => r[0])), z0 = Math.min(...rects.map(r => r[1])), x1 = Math.max(...rects.map(r => r[2])), z1 = Math.max(...rects.map(r => r[3])); room.at = [round(x0), round(z0)]; room.w = round(x1 - x0); room.d = round(z1 - z0); const [cx, cz] = centreOf(room);
  if (rects.length === 1) delete room.shape; else room.shape = rects.map(r => [r[0] - cx, r[1] - cz, r[2] - cx, r[3] - cz].map(v => Math.round(v * 1000) / 1000)); if (!was) return room;
  const dx = was[0] - cx, dz = was[1] - cz; for (const i of room.items) if (i.wall) i.u += i.wall === 'back' ? dx : dz; else { i.x += dx; i.z += dz; } for (const w of room.walls ?? []) for (const p of [w.a, w.b]) { p[0] += dx; p[1] += dz; } return room;
}
// Homes saved before walls could be drawn kept a list of pushed-in corners.
export function fromOldCuts(room) { if (!room.cut) return; let rects = rectsOf(room); for (const c of CORNERS) { const cut = room.cut[c]; if (cut && cut[0] > .1 && cut[1] > .1) rects = takeAway(rects, [cornerRect(room, c, ...cut)]); } delete room.cut; if (rects.length > 1) room.shape = rects; }

// ---------- rooms on the lot ----------
export const lotRects = room => { const [cx, cz] = centreOf(room); return rectsOf(room).map(r => [r[0] + cx, r[1] + cz, r[2] + cx, r[3] + cz].map(round)); };
export const centreOf = room => [room.at[0] + room.w / 2, room.at[1] + room.d / 2];
export function lotStrips(room, grow = 0) { const [cx, cz] = centreOf(room); return strips(room).map(s => ({ x0: s.x0 + cx - grow, x1: s.x1 + cx + grow, z0: s.z0 + cz - grow, z1: s.z1 + cz + grow, id: room.id })); }
const overlap = (a, b) => a.x0 < b.x1 - .02 && a.x1 > b.x0 + .02 && a.z0 < b.z1 - .02 && a.z1 > b.z0 + .02;
export const roomsTouch = (a, b) => lotStrips(a).some(p => lotStrips(b).some(q => overlap(p, q)));
export function onLot(room, yard) { const [x, z] = room.at, e = YARD_EDGE; return x >= -yard.w / 2 + e - EPS && z >= -yard.d / 2 + e - EPS && x + room.w <= yard.w / 2 - e + EPS && z + room.d <= yard.d / 2 - e + EPS; }
export const roomFits = (room, rooms, yard) => onLot(room, yard) && !rooms.some(r => r !== room && r.id !== room.id && r.at && roomsTouch(room, r));
// Edges of a room's rectangle, used to line rooms up with each other.
function lines(rooms, room, axis) { const out = []; for (const r of rooms) if (r.id !== room.id && r.at) for (const s of lotStrips(r)) out.push(axis ? s.z0 : s.x0, axis ? s.z1 : s.x1); return out; }
const NEAR = .35;
function pull(v, size, targets) { let best = null; for (const t of targets) for (const gap of [t - v, t - (v + size)]) if (Math.abs(gap) < NEAR && (best === null || Math.abs(gap) < Math.abs(best))) best = gap; return round(best === null ? onGrid(v) : v + best); }
// Where a dragged room should land: lined up with its neighbours when it is close to them.
export function snapRoom(room, x, z, rooms, yard) { const e = YARD_EDGE, at = [clamp(pull(x, room.w, lines(rooms, room, 0)), -yard.w / 2 + e, yard.w / 2 - e - room.w), clamp(pull(z, room.d, lines(rooms, room, 1)), -yard.d / 2 + e, yard.d / 2 - e - room.d)]; return at.map(round); }
export function snapEdge(v, room, rooms, axis) { let best = onGrid(v), far = .25; for (const t of lines(rooms, room, axis)) if (Math.abs(t - v) < far) { far = Math.abs(t - v); best = t; } return round(best); }
// Finds a free place for a new room, as close to the rest of the house as it can.
export function findPlace(room, rooms, yard) {
  const others = rooms.filter(r => r !== room && r.at); if (!others.length) { room.at = [round(-room.w / 2), round(-room.d / 2 - 1)]; return true; }
  let best = null, least = 1e9; const xs = lines(others, room, 0), zs = lines(others, room, 1), tries = (list, size) => [...new Set(list.flatMap(v => [v, v - size]).map(round))], mid = others.map(centreOf).reduce((a, b) => [a[0] + b[0] / others.length, a[1] + b[1] / others.length], [0, 0]);
  for (const x of tries(xs, room.w)) for (const z of tries(zs, room.d)) { room.at = [x, z]; if (!roomFits(room, others, yard) || shared(room, others) < .8) continue; const [cx, cz] = centreOf(room), far = Math.hypot(cx - mid[0], cz - mid[1]) + looseness(room, others); if (far < least) { least = far; best = room.at; } }
  room.at = best; return Boolean(best);
}
// How much wall this room shares with the others, in metres.
function shared(room, others) { let most = 0; for (const p of lotStrips(room)) for (const o of others) for (const q of lotStrips(o)) { const x = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), z = Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0); if (Math.abs(x) < .02 && z > 0) most = Math.max(most, z); if (Math.abs(z) < .02 && x > 0) most = Math.max(most, x); } return most; }
function looseness(room, others) { const all = [room, ...others], box = i => Math.max(...all.map(r => r.at[i] + (i ? r.d : r.w))) - Math.min(...all.map(r => r.at[i])); return box(0) * box(1) * .06; }
// Places every room that has no place yet, growing the lot when it has to.
export function placeRooms(rooms, yard) { for (const r of rooms) if (!r.at) { while (!findPlace(r, rooms, yard) && yard.w < 34) { yard.w += 2; yard.d += 2; } r.at ??= [round(-yard.w / 2 + YARD_EDGE), round(-yard.d / 2 + YARD_EDGE)]; } }

// ---------- the house as one shape ----------
// A grid of cells made from every edge there is. Each cell is inside the house or not.
function gridOf(rects) {
  const uniq = list => [...new Set(list.map(round))].sort((a, b) => a - b), xs = uniq(rects.flatMap(r => [r.x0, r.x1])), zs = uniq(rects.flatMap(r => [r.z0, r.z1])), full = [];
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2; full.push(rects.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)); }
  const nx = xs.length - 1, nz = zs.length - 1; return { xs, zs, nx, nz, has: (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && full[j * nx + i] };
}
// The outside walls: { side, from, to, at }, with the outside face at "at".
export function outline(rooms) {
  const g = gridOf(rooms.flatMap(r => lotStrips(r, WALL))), out = [];
  const walk = (side, lines_, steps, inside, outside) => { for (let k = 0; k < lines_.length; k++) { let open = null; for (let i = 0; i <= steps.length - 1; i++) { const on = i < steps.length - 1 && inside(i, k) && !outside(i, k); if (on && open === null) open = steps[i]; if (!on && open !== null) { out.push({ side, from: open, to: steps[i], at: lines_[k] }); open = null; } } } };
  walk('front', g.zs, g.xs, (i, k) => g.has(i, k - 1), (i, k) => g.has(i, k)); walk('back', g.zs, g.xs, (i, k) => g.has(i, k), (i, k) => g.has(i, k - 1));
  walk('right', g.xs, g.zs, (j, k) => g.has(k - 1, j), (j, k) => g.has(k, j)); walk('left', g.xs, g.zs, (j, k) => g.has(k, j), (j, k) => g.has(k - 1, j)); return out;
}
// Covers the house with as few big rectangles as it can. Each one gets a roof.
export function roofRects(rooms) {
  const g = gridOf(rooms.flatMap(r => lotStrips(r, WALL))), left = new Set(), out = []; for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) if (g.has(i, j)) left.add(j * g.nx + i);
  const all = []; for (let i = 0; i < g.nx; i++) for (let j = 0; j < g.nz; j++) if (g.has(i, j)) { let wide = g.nx; for (let j2 = j; j2 < g.nz && g.has(i, j2); j2++) { let i2 = i; while (i2 < wide && g.has(i2, j2)) i2++; wide = i2; all.push([i, j, wide, j2 + 1]); } }
  const area = ([a, b, c, d], only) => { let s = 0; for (let j = b; j < d; j++) for (let i = a; i < c; i++) if (!only || left.has(j * g.nx + i)) s += (g.xs[i + 1] - g.xs[i]) * (g.zs[j + 1] - g.zs[j]); return s; };
  while (left.size && out.length < 14) { let best = null, most = -1; for (const r of all) { const fresh = area(r, true); if (fresh < .05) continue; const score = fresh + area(r) * .15; if (score > most) { most = score; best = r; } } if (!best) break; const had = new Set(left); for (let j = best[1]; j < best[3]; j++) for (let i = best[0]; i < best[2]; i++) left.delete(j * g.nx + i); out.push(wing(g, best, had, out.length)); }
  return out;
}
// A later roof only needs to reach far enough under the bigger one to disappear in it. "inner" lists the ends that do.
function wing(g, [a, b, c, d], fresh, count) {
  const r = { x0: g.xs[a], x1: g.xs[c], z0: g.zs[b], z1: g.zs[d], inner: [], axis: null }; if (count) { const is = [], js = []; for (let j = b; j < d; j++) for (let i = a; i < c; i++) if (fresh.has(j * g.nx + i)) { is.push(i); js.push(j); } const n = { x0: g.xs[Math.min(...is)], x1: g.xs[Math.max(...is) + 1], z0: g.zs[Math.min(...js)], z1: g.zs[Math.max(...js) + 1] };
    const half = axis => (axis === 'x' ? r.z1 - r.z0 : r.x1 - r.x0) / 2; for (const [end, axis, sign] of [['x0', 'x', -1], ['x1', 'x', 1], ['z0', 'z', -1], ['z1', 'z', 1]]) { const reach = Math.abs(n[end] - r[end]); if (reach < .05) continue; r.inner.push(end); r[end] = n[end] + sign * Math.min(reach, half(axis) + .15); } if (r.inner.length) { const x = r.inner.some(e => e[0] === 'x'), z = r.inner.some(e => e[0] === 'z'); if (x !== z) r.axis = x ? 'x' : 'z'; } }
  const long = r.x1 - r.x0 >= r.z1 - r.z0 ? 'x' : 'z', span = r.axis === 'x' ? r.z1 - r.z0 : r.x1 - r.x0; if (!r.axis || span > 7.2) r.axis = long; r.inner = r.inner.filter(e => e[0] === r.axis); return r;
}
export const insideHouse = (rooms, x, z, grow = WALL) => rooms.some(r => r.at && lotStrips(r, grow).some(s => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1));
