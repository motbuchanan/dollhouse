// The shape of a room and where rooms sit on the lot. Plain geometry, nothing is drawn here.
// A room is w by d metres and centred on 0,0. "cut" pushes in a corner: { bl: [across, deep], br, fl, fr }
// where b is the back, f the front, l the left and r the right. "at" is its back left corner on the lot.
export const CORNERS = ['bl', 'br', 'fl', 'fr'], NARROWEST = 1.5, WALL = .3, YARD_EDGE = .8;
const round = v => Math.round(v * 100) / 100, EPS = .005;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const cutOf = (room, corner) => room.cut?.[corner] ?? [0, 0];

// ---------- one room ----------
// The floor as strips from back to front: { x0, x1, z0, z1 }
export function strips(room) {
  const { w, d } = room, lines = new Set([-d / 2, d / 2]);
  for (const c of CORNERS) { const [a, b] = cutOf(room, c); if (a && b) lines.add(c[0] === 'b' ? -d / 2 + b : d / 2 - b); }
  const zs = [...lines].sort((a, b) => a - b), out = [];
  for (let i = 0; i < zs.length - 1; i++) { if (zs[i + 1] - zs[i] < EPS) continue; const mid = (zs[i] + zs[i + 1]) / 2, [x0, x1] = widthAt(room, mid); out.push({ x0, x1, z0: zs[i], z1: zs[i + 1] }); }
  return out;
}
function widthAt(room, z) {
  const { w, d } = room; let x0 = -w / 2, x1 = w / 2;
  for (const c of CORNERS) { const [a, b] = cutOf(room, c); if (!a || !b) continue; const inCut = c[0] === 'b' ? z < -d / 2 + b : z > d / 2 - b; if (!inCut) continue; if (c[1] === 'l') x0 = Math.max(x0, -w / 2 + a); else x1 = Math.min(x1, w / 2 - a); }
  return [x0, x1];
}
function depthAt(room, x) {
  const { w, d } = room; let z0 = -d / 2, z1 = d / 2;
  for (const c of CORNERS) { const [a, b] = cutOf(room, c); if (!a || !b) continue; const inCut = c[1] === 'l' ? x < -w / 2 + a : x > w / 2 - a; if (!inCut) continue; if (c[0] === 'b') z0 = Math.max(z0, -d / 2 + b); else z1 = Math.min(z1, d / 2 - b); }
  return [z0, z1];
}
// The straight pieces of one side: { from, to, at }. Back and front run along x, left and right along z.
export function runs(room, side) {
  const along = side === 'back' || side === 'front', half = (along ? room.w : room.d) / 2, stops = new Set([-half, half]);
  for (const c of CORNERS) { const [a, b] = cutOf(room, c); if (!a || !b) continue; if (along) stops.add(c[1] === 'l' ? -half + a : half - a); else stops.add(c[0] === 'b' ? -half + b : half - b); }
  const s = [...stops].sort((a, b) => a - b), out = [];
  for (let i = 0; i < s.length - 1; i++) {
    if (s[i + 1] - s[i] < EPS) continue; const mid = (s[i] + s[i + 1]) / 2, at = along ? depthAt(room, mid)[side === 'back' ? 0 : 1] : widthAt(room, mid)[side === 'left' ? 0 : 1], last = out.at(-1);
    if (last && Math.abs(last.at - at) < EPS) last.to = s[i + 1]; else out.push({ from: s[i], to: s[i + 1], at });
  }
  // Some walls would stand between you and the rest of the room. Those are kept low and hold no pictures or windows.
  if (side === 'back' || side === 'left') out.forEach((r, i) => { if (out.slice(0, i).some(q => q.at < r.at - EPS)) r.low = true; }); return out;
}
export const runAt = (room, side, u) => { const all = runs(room, side); return all.find(r => u <= r.to + EPS) ?? all.at(-1); };
export const insideRoom = (room, x, z) => strips(room).some(s => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1);
// Pushes a footprint (half sizes rx, rz) out of any pushed-in corner, the shortest way.
export function clearOfCuts(room, x, z, rx, rz) {
  for (const c of CORNERS) {
    const [a, b] = cutOf(room, c); if (!a || !b) continue; const edgeX = c[1] === 'l' ? -room.w / 2 + a : room.w / 2 - a, edgeZ = c[0] === 'b' ? -room.d / 2 + b : room.d / 2 - b, sx = c[1] === 'l' ? 1 : -1, sz = c[0] === 'b' ? 1 : -1;
    const overX = sx > 0 ? edgeX - (x - rx) : x + rx - edgeX, overZ = sz > 0 ? edgeZ - (z - rz) : z + rz - edgeZ; if (overX <= EPS || overZ <= EPS) continue; if (overX < overZ) x += sx * overX; else z += sz * overZ;
  }
  return [x, z];
}
// Keeps pushed-in corners small enough that every part of the room can still be walked through.
export function tidyCuts(room) {
  for (const c of CORNERS) { const cut = room.cut?.[c]; if (!cut) continue; cut[0] = round(clamp(cut[0], 0, room.w - NARROWEST)); cut[1] = round(clamp(cut[1], 0, room.d - NARROWEST)); if (cut[0] < .4 || cut[1] < .4) delete room.cut[c]; }
  const both = (a, b, i, room_) => { const p = room.cut?.[a], q = room.cut?.[b]; if (p && q && p[i] + q[i] > room_ - NARROWEST) { const k = Math.max(.1, (room_ - NARROWEST) / (p[i] + q[i])); p[i] = round(p[i] * k); q[i] = round(q[i] * k); } };
  both('bl', 'br', 0, room.w); both('fl', 'fr', 0, room.w); both('bl', 'fl', 1, room.d); both('br', 'fr', 1, room.d); both('bl', 'fr', 0, room.w); both('br', 'fl', 0, room.w); if (room.cut && !Object.keys(room.cut).length) delete room.cut;
}

// ---------- rooms on the lot ----------
export const centreOf = room => [room.at[0] + room.w / 2, room.at[1] + room.d / 2];
export function lotStrips(room, grow = 0) { const [cx, cz] = centreOf(room); return strips(room).map(s => ({ x0: s.x0 + cx - grow, x1: s.x1 + cx + grow, z0: s.z0 + cz - grow, z1: s.z1 + cz + grow, id: room.id })); }
const overlap = (a, b) => a.x0 < b.x1 - .02 && a.x1 > b.x0 + .02 && a.z0 < b.z1 - .02 && a.z1 > b.z0 + .02;
export const roomsTouch = (a, b) => lotStrips(a).some(p => lotStrips(b).some(q => overlap(p, q)));
export function onLot(room, yard) { const [x, z] = room.at, e = YARD_EDGE; return x >= -yard.w / 2 + e - EPS && z >= -yard.d / 2 + e - EPS && x + room.w <= yard.w / 2 - e + EPS && z + room.d <= yard.d / 2 - e + EPS; }
export const roomFits = (room, rooms, yard) => onLot(room, yard) && !rooms.some(r => r !== room && r.id !== room.id && r.at && roomsTouch(room, r));
// Edges of a room's rectangle, used to line rooms up with each other.
function lines(rooms, room, axis) { const out = []; for (const r of rooms) if (r.id !== room.id && r.at) for (const s of lotStrips(r)) out.push(axis ? s.z0 : s.x0, axis ? s.z1 : s.x1); return out; }
const NEAR = .35;
function pull(v, size, targets) { let best = null; for (const t of targets) for (const gap of [t - v, t - (v + size)]) if (Math.abs(gap) < NEAR && (best === null || Math.abs(gap) < Math.abs(best))) best = gap; return round(best === null ? Math.round(v * 10) / 10 : v + best); }
// Where a dragged room should land: lined up with its neighbours when it is close to them.
export function snapRoom(room, x, z, rooms, yard) { const e = YARD_EDGE, at = [clamp(pull(x, room.w, lines(rooms, room, 0)), -yard.w / 2 + e, yard.w / 2 - e - room.w), clamp(pull(z, room.d, lines(rooms, room, 1)), -yard.d / 2 + e, yard.d / 2 - e - room.d)]; return at.map(round); }
export function snapEdge(v, room, rooms, axis) { let best = Math.round(v * 10) / 10, far = .25; for (const t of lines(rooms, room, axis)) if (Math.abs(t - v) < far) { far = Math.abs(t - v); best = t; } return round(best); }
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
