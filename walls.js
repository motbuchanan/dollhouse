// Turns a finger drawing into walls, and moves or removes the walls of a floor plan. Plain geometry, nothing is drawn here.
// Everything is measured on the lot. A wall is { id, side, from, to, at }: one straight side of one room.
import { areaOf, centreOf, common, edgesOf, goodShape, insideRoom, isFlat, join, lotRects, OUTWARD, round, setLotShape, takeAway } from './plan.js';

const SMOOTH = .3, SHORT = .45, ALIGN = .45, REACH = .9, OVERSHOOT = .5, STUB = .6;      // metres

// ---------- from a wobbly line to straight walls ----------
function simplify(points, slack) {
  if (points.length < 3) return points; const [a, b] = [points[0], points.at(-1)], long = Math.hypot(b[0] - a[0], b[1] - a[1]); let far = 0, at = 0;
  points.forEach((p, i) => { const off = long < .05 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / long; if (off > far) { far = off; at = i; } });
  return far < slack ? [a, b] : [...simplify(points.slice(0, at + 1), slack).slice(0, -1), ...simplify(points.slice(at), slack)];
}
// Each piece becomes level or upright, whichever it is closest to: { flat, at, from, to }
function straighten(points) {
  const out = []; for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], flat = Math.abs(dx) >= Math.abs(dz), long = Math.max(Math.abs(dx), Math.abs(dz)); if (long < SHORT && points.length > 2) continue; const s = { flat, at: flat ? (a[1] + b[1]) / 2 : (a[0] + b[0]) / 2, from: flat ? a[0] : a[1], to: flat ? b[0] : b[1], long }, last = out.at(-1);
    if (last && last.flat === flat) { last.at = (last.at * last.long + s.at * long) / (last.long + long); last.to = s.to; last.long += long; } else out.push(s);
  } return out;
}
const near = (v, list, slack) => { let best = null, far = slack; for (const t of list) if (Math.abs(t - v) < far) { far = Math.abs(t - v); best = t; } return best; };
const linesOf = (rooms, flat) => rooms.flatMap(r => lotRects(r).flatMap(q => flat ? [q[1], q[3]] : [q[0], q[2]]));
const wallsAcross = (rooms, flat, v) => rooms.flatMap(r => (flat ? ['left', 'right'] : ['back', 'front']).flatMap(side => edgesOf(lotRects(r), side))).filter(e => v > e.from - .05 && v < e.to + .05).map(e => e.at);
// The end of a line reaches for a wall just ahead of it, or drops back to one it has just crossed.
function reachWall(rooms, s, end) { const way = Math.sign(s.to - s.from) * (end === 'to' ? 1 : -1), v = s[end], ahead = wallsAcross(rooms, s.flat, s.at).filter(w => (w - v) * way < REACH && (w - v) * way > -OVERSHOOT).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]; s[end] = ahead ?? Math.round(v * 10) / 10; }
function closeLoop(list) {
  const a = list[0], b = list.at(-1); if (list.length < 3) return false; const start = a.flat ? [a.from, a.at] : [a.at, a.from], end = b.flat ? [b.to, b.at] : [b.at, b.to], long = list.reduce((s, q) => s + Math.abs(q.to - q.from), 0); if (Math.hypot(start[0] - end[0], start[1] - end[1]) > Math.max(1.1, long * .14)) return false;
  if (a.flat === b.flat) { a.from = b.from; list.pop(); if (list.length < 4) return false; } return true;
}
// points: [[x, z], ...] as drawn. Returns { walls: [{ flat, at, from, to }], closed }.
export function tidyDrawing(points, rooms) {
  const list = straighten(simplify(points, SMOOTH)); if (!list.length) return { walls: [], closed: false }; const closed = closeLoop(list);
  for (const s of list) s.at = round(near(s.at, linesOf(rooms, s.flat), ALIGN) ?? Math.round(s.at * 10) / 10); for (let i = 0; i < list.length - 1; i++) list[i].to = list[i + 1].at, list[i + 1].from = list[i].at;
  if (closed) { list[0].from = list.at(-1).at; list.at(-1).to = list[0].at; } else { reachWall(rooms, list[0], 'from'); reachWall(rooms, list.at(-1), 'to'); }
  return { walls: list.filter(s => Math.abs(s.to - s.from) > .05).map(s => ({ flat: s.flat, at: s.at, from: round(Math.min(s.from, s.to)), to: round(Math.max(s.from, s.to)) })), closed, path: pathOf(list) };
}
const pathOf = list => list.length ? [...list.map(s => s.flat ? [s.from, s.at] : [s.at, s.from]), list.at(-1).flat ? [list.at(-1).to, list.at(-1).at] : [list.at(-1).at, list.at(-1).to]] : [];

// ---------- what the new walls enclose ----------
const uniq = list => [...new Set(list.map(round))].sort((a, b) => a - b);
// The whole lot cut into a grid along every wall, old and new. Each square knows its room.
function lotGrid(rooms, yard, walls) {
  const shapes = rooms.map(lotRects), all = shapes.flat(), xs = uniq([-yard.w / 2, yard.w / 2, ...all.flatMap(r => [r[0], r[2]]), ...walls.flatMap(w => w.flat ? [w.from, w.to] : [w.at])]), zs = uniq([-yard.d / 2, yard.d / 2, ...all.flatMap(r => [r[1], r[3]]), ...walls.flatMap(w => w.flat ? [w.at] : [w.from, w.to])]), nx = xs.length - 1, nz = zs.length - 1, owner = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2; owner.push(shapes.findIndex(s => s.some(r => x > r[0] && x < r[2] && z > r[1] && z < r[3]))); }
  const blocked = (flat, at, u) => walls.some(w => w.flat === flat && Math.abs(w.at - at) < .004 && u > w.from && u < w.to); return { xs, zs, nx, nz, owner, blocked };
}
function regionsOf(g) {
  const mark = new Int32Array(g.nx * g.nz).fill(-1), out = [];
  for (let start = 0; start < mark.length; start++) { if (mark[start] >= 0) continue; const id = out.length, room = g.owner[start], cells = [start]; let edge = false, drawn = false; mark[start] = id; for (const c of cells) { const i = c % g.nx, j = (c - i) / g.nx, x = (g.xs[i] + g.xs[i + 1]) / 2, z = (g.zs[j] + g.zs[j + 1]) / 2; for (const [a, b, flat, at, u] of [[i - 1, j, false, g.xs[i], z], [i + 1, j, false, g.xs[i + 1], z], [i, j - 1, true, g.zs[j], x], [i, j + 1, true, g.zs[j + 1], x]]) { if (g.blocked(flat, at, u)) { drawn = true; continue; } if (a < 0 || b < 0 || a >= g.nx || b >= g.nz) { edge = true; continue; } const n = b * g.nx + a; if (mark[n] >= 0 || g.owner[n] !== room) continue; mark[n] = id; cells.push(n); } } out.push({ room, edge, drawn, rects: join(cells.map(c => { const i = c % g.nx, j = (c - i) / g.nx; return [g.xs[i], g.zs[j], g.xs[i + 1], g.zs[j + 1]]; }), []) }); }
  return out;
}
// What a drawing does: rooms it makes outside, rooms it divides, and walls that only stand inside a room.
export function readDrawing(walls, rooms, yard) {
  const regions = regionsOf(lotGrid(rooms, yard, walls)), made = regions.filter(r => r.room < 0 && !r.edge && r.drawn && goodShape(r.rects)).map(r => r.rects), divided = [], tight = [];
  rooms.forEach((room, k) => { const parts = regions.filter(r => r.room === k); if (parts.length < 2) return; if (parts.every(p => goodShape(p.rects))) divided.push({ room, parts: parts.map(p => p.rects).sort((a, b) => areaOf(b) - areaOf(a)) }); else tight.push(room); });
  const standing = []; for (const w of walls) for (const room of rooms) { if (divided.some(d => d.room === room) || tight.includes(room)) continue; for (const [from, to] of insideParts(w, room)) if (to - from >= STUB) standing.push({ room, wall: { ...w, from, to } }); }
  return { made, divided, standing, tight: tight.length > 0 };
}
// The stretches of a line that have floor of this room on both sides.
export function insideParts(w, room) { const [cx, cz] = centreOf(room), has = (u, side) => w.flat ? insideRoom(room, u - cx, w.at + side - cz) : insideRoom(room, w.at + side - cx, u - cz), stops = uniq([w.from, w.to, ...linesOf([room], !w.flat)]).filter(v => v >= w.from && v <= w.to), out = []; for (let i = 0; i < stops.length - 1; i++) { const u = (stops[i] + stops[i + 1]) / 2; if (!has(u, .02) || !has(u, -.02)) continue; const last = out.at(-1); if (last && last[1] === stops[i]) last[1] = stops[i + 1]; else out.push([stops[i], stops[i + 1]]); } return out; }

// ---------- the walls that are there ----------
export const allWalls = rooms => rooms.flatMap(r => ['back', 'front', 'left', 'right'].flatMap(side => edgesOf(lotRects(r), side).map(e => ({ ...e, side, id: r.id }))));
export const offWall = (w, x, z) => { const [u, v] = isFlat(w.side) ? [x, z] : [z, x]; return Math.hypot(Math.max(0, w.from - u, u - w.to), v - w.at); };
const OPPOSITE = { back: 'front', front: 'back', left: 'right', right: 'left' };
// Rooms on the other side of a wall: [{ room, from, to }]
export function behindWall(w, rooms) { return rooms.filter(r => r.id !== w.id).flatMap(room => edgesOf(lotRects(room), OPPOSITE[w.side]).filter(e => Math.abs(e.at - w.at) < .02).map(e => ({ room, from: Math.max(e.from, w.from), to: Math.min(e.to, w.to) })).filter(e => e.to - e.from > .1)); }
const band = (w, from, to, at) => { const lo = Math.min(w.at, at), hi = Math.max(w.at, at); return [isFlat(w.side) ? [from, lo, to, hi] : [lo, from, hi, to]]; };
// The new shapes when a wall moves to "at": Map of room to rectangles, or null when some room would get too small.
export function moveWall(w, at, rooms) {
  const room = rooms.find(r => r.id === w.id), out = new Map(); if (!room || Math.abs(at - w.at) < .005) return out; const swept = band(w, w.from, w.to, at);
  if ((at - w.at) * OUTWARD[w.side] > 0) { out.set(room, join(lotRects(room), swept)); for (const r of rooms) if (r !== room) { const own = lotRects(r); if (common(own, swept).length) out.set(r, takeAway(own, swept)); } }
  else { out.set(room, takeAway(lotRects(room), swept)); for (const n of behindWall(w, rooms)) out.set(n.room, join(out.get(n.room) ?? lotRects(n.room), common(lotRects(room), band(w, n.from, n.to, at)))); }
  return [...out.values()].every(goodShape) ? out : null;
}
// Two rooms become one. Everything from the second room moves into the first.
export function joinRooms(a, b) {
  const rects = join(lotRects(a), lotRects(b)), [ax, az] = centreOf(a), [bx, bz] = centreOf(b), dx = bx - ax, dz = bz - az; for (const i of b.items) { if (i.wall) i.u += i.wall === 'back' ? dx : dz; else { i.x += dx; i.z += dz; } a.items.push(i); } for (const w of b.walls ?? []) (a.walls ??= []).push({ ...w, a: [w.a[0] + dx, w.a[1] + dz], b: [w.b[0] + dx, w.b[1] + dz] }); return setLotShape(a, rects);
}
