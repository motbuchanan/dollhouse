// Keeps the things in a room sensible when the room changes shape: furniture stays by its wall,
// small things stay on what they were standing on, windows stay on a wall that can hold them.
import { centreOf, clearOfCuts, edgesOf, insideRoom, isFlat, OUTWARD, runAt, runs } from './plan.js';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function reach(item, half) { const a = (item.r ?? 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return [half.x * c + half.z * s, half.x * s + half.z * c]; }
// The middle of a piece's footprint. A few models, like the fireplaces, are built around their back edge instead.
function middleOf(item, help) { const { mid } = help.sizeOf(item), a = (item.r ?? 0) * Math.PI / 180; return [item.x + mid.x * Math.cos(a) + mid.z * Math.sin(a), item.z - mid.x * Math.sin(a) + mid.z * Math.cos(a)]; }
// The piece of furniture a small thing is standing on.
function supportOf(small, items, help) {
  if ((small.y ?? 0) <= .08) return null; return items.find(i => { if (i === small || i.wall || ['small', 'rug', 'ceiling'].includes(help.info(i.k)?.kind)) return false; const { half } = help.sizeOf(i), a = i.r * Math.PI / 180, [mx, mz] = middleOf(i, help), dx = small.x - mx, dz = small.z - mz, x = dx * Math.cos(a) - dz * Math.sin(a), z = dx * Math.sin(a) + dz * Math.cos(a); return Math.abs(x) < half.x + .02 && Math.abs(z) < half.z + .02 && small.y < half.y * 2 + .08; }) ?? null;
}
// Moves a wall piece to the nearest stretch of its wall that is long enough. False when there is none.
export function seatOnWall(room, item, half) {
  const fits = runs(room, item.wall).filter(r => !r.low && r.to - r.from > half.x * 2 + .06); if (!fits.length) return false;
  const near = r => Math.max(0, r.from - item.u, item.u - r.to), run = fits.sort((a, b) => near(a) - near(b))[0]; item.u = clamp(item.u, run.from + half.x + .03, run.to - half.x - .03); return true;
}
const isOpening = info => ['window', 'door'].includes(info?.kind) && !info.hung;
function openingsClash(a, b, help) { const p = help.sizeOf(a).half, q = help.sizeOf(b).half; return a.wall === b.wall && Math.abs(a.u - b.u) < p.x + q.x + .04 && a.y < b.y + q.y * 2 + .04 && b.y < a.y + p.y * 2 + .04; }
const follow = (v, old, now) => Math.abs(v) > old * .22 ? v + Math.sign(v) * (now - old) / 2 : v;      // near a wall: stay with that wall

// help: { info(k), sizeOf(item) }. Returns how many windows or doors no longer fit and were put away.
export function refitContents(room, oldW, oldD, help) {
  const riding = new Map(); for (const i of room.items) if (help.info(i.k)?.kind === 'small') { const on = supportOf(i, room.items, help); if (on) riding.set(i, { on, x: on.x, z: on.z }); }
  const gone = new Set(), kept = [];
  for (const i of room.items) {
    const info = help.info(i.k), { half } = help.sizeOf(i); if (i.wall) { i.u = i.wall === 'back' ? follow(i.u, oldW, room.w) : follow(i.u, oldD, room.d); if (!seatOnWall(room, i, half) || (isOpening(info) && kept.some(k => openingsClash(i, k, help)))) gone.add(i); else if (isOpening(info)) kept.push(i); continue; }
    if (riding.has(i)) continue; i.x = follow(i.x, oldW, room.w); i.z = follow(i.z, oldD, room.d); if (info?.kind === 'small') { i.x = clamp(i.x, -room.w / 2 + .1, room.w / 2 - .1); i.z = clamp(i.z, -room.d / 2 + .1, room.d / 2 - .1); continue; }
    const [rx, rz] = reach(i, half), lx = Math.max(0, room.w / 2 - rx), lz = Math.max(0, room.d / 2 - rz); i.x = clamp(i.x, -lx, lx); if (!(info?.back && i.r % 180 === 0)) i.z = clamp(i.z, -lz, lz); if (info?.kind !== 'rug' && info?.kind !== 'ceiling') if (room.shape) ontoFloor(room, i, help);
  }
  for (const [i, { on, x, z }] of riding) { i.x += on.x - x; i.z += on.z - z; } room.items = room.items.filter(i => !gone.has(i)); return gone.size;
}

// Moves a piece so its real footprint is on the floor. Some models are not centred on their own middle.
export function ontoFloor(room, item, help) {
  const [rx, rz] = reach(item, help.sizeOf(item).half), [mx, mz] = middleOf(item, help), [x, z] = clearOfCuts(room, mx, mz, rx, rz); item.x += x - mx; item.z += z - mz;
}
// When a wall moves, the furniture standing against it goes along. Measured on the lot.
export function followWall(room, wall, change, help) {
  const [cx, cz] = centreOf(room), flat = isFlat(wall.side), axis = flat ? 'z' : 'x', stands = i => { const info = help.info(i.k); if (i.wall || !info || info.kind === 'small') return false; const [rx, rz] = reach(i, help.sizeOf(i).half), [mx, mz] = middleOf(i, help), u = flat ? mx + cx : mz + cz, v = flat ? mz + cz : mx + cx, wide = flat ? rx : rz, deep = flat ? rz : rx; return Math.abs(Math.abs(v - wall.at) - deep) < .3 && u + wide > wall.from && u - wide < wall.to; };
  const moving = room.items.filter(stands), riders = room.items.filter(i => help.info(i.k)?.kind === 'small' && moving.includes(supportOf(i, room.items, help))); for (const i of [...moving, ...riders]) i[axis] += change;
}
// Shares out what was in a room between the parts it was divided into. parts: rectangles on the lot. Returns a list of items for each part.
export function shareOut(room, parts, help) {
  const [cx, cz] = centreOf(room), lists = parts.map(() => []), holds = (rects, x, z) => rects.some(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]), closest = (x, z) => { const far = rects => Math.min(...rects.map(r => Math.hypot(Math.max(0, r[0] - x, x - r[2]), Math.max(0, r[1] - z, z - r[3])))); return parts.map((p, k) => [far(p), k]).sort((a, b) => a[0] - b[0])[0][1]; };
  for (const i of room.items) { if (i.wall) { const flat = i.wall === 'back', run = runAt(room, i.wall, i.u), at = run.at + (flat ? cz : cx), u = i.u + (flat ? cx : cz), k = parts.findIndex(p => edgesOf(p, i.wall).some(e => Math.abs(e.at - at) < .03 && u > e.from && u < e.to)); lists[Math.max(0, k)].push(i); continue; } const on = help.info(i.k)?.kind === 'small' ? supportOf(i, room.items, help) ?? i : i, x = on.x + cx, z = on.z + cz, k = parts.findIndex(p => holds(p, x, z)); lists[k < 0 ? closest(x, z) : k].push(i); }
  return lists;
}
// Furniture for a room of any shape: keeps what fits, leaves out the rest.
export function placeFitting(items, room, help) {
  const kept = [], box = i => { const [rx, rz] = reach(i, help.sizeOf(i).half); const [x, z] = middleOf(i, help); return [x - rx, z - rz, x + rx, z + rz]; }, meet = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > .06 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > .06, first = new Map(items.filter(i => !i.wall).map(i => [i, box(i)])), support = new Map(items.map(i => [i, help.info(i.k)?.kind === 'small' ? supportOf(i, items, help) : null])), start = new Map(items.map(i => [i, [i.x, i.z]]));
  for (const i of items) {
    const info = help.info(i.k); if (!info) continue; if (i.wall) { const { half } = help.sizeOf(i); if (seatOnWall(room, i, half) && !kept.some(k => k.wall && openingsClash(i, k, help))) kept.push(i); continue; } if (info.kind === 'small') continue; ontoFloor(room, i, help); const whole = info.kind === 'rug' || insideRoom(room, ...middleOf(i, help)); const crowded = info.kind === 'floor' && kept.some(k => !k.wall && help.info(k.k).kind === 'floor' && meet(box(i), box(k)) && !meet(first.get(i), first.get(k))); if (whole && !crowded) kept.push(i);
  }
  for (const i of items) if (!i.wall && help.info(i.k)?.kind === 'small') { const on = support.get(i); if (on && !kept.includes(on)) continue; if (on) { i.x += on.x - start.get(on)[0]; i.z += on.z - start.get(on)[1]; } else if (!insideRoom(room, i.x, i.z)) continue; kept.push(i); } return kept;
}
