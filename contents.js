// Keeps the things in a room sensible when the room changes shape: furniture stays by its wall,
// small things stay on what they were standing on, windows stay on a wall that can hold them.
import { clearOfCuts, runs } from './plan.js';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function reach(item, half) { const a = (item.r ?? 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return [half.x * c + half.z * s, half.x * s + half.z * c]; }
// The piece of furniture a small thing is standing on.
function supportOf(small, items, help) {
  if ((small.y ?? 0) <= .08) return null; return items.find(i => { if (i === small || i.wall || ['small', 'rug', 'ceiling'].includes(help.info(i.k)?.kind)) return false; const { half } = help.sizeOf(i), a = i.r * Math.PI / 180, dx = small.x - i.x, dz = small.z - i.z, x = dx * Math.cos(a) - dz * Math.sin(a), z = dx * Math.sin(a) + dz * Math.cos(a); return Math.abs(x) < half.x + .02 && Math.abs(z) < half.z + .02 && small.y < half.y * 2 + .08; }) ?? null;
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
    const [rx, rz] = reach(i, half), lx = Math.max(0, room.w / 2 - rx), lz = Math.max(0, room.d / 2 - rz); i.x = clamp(i.x, -lx, lx); if (!(info?.back && i.r % 180 === 0)) i.z = clamp(i.z, -lz, lz); if (info?.kind !== 'rug' && info?.kind !== 'ceiling') [i.x, i.z] = clearOfCuts(room, i.x, i.z, rx, rz);
  }
  for (const [i, { on, x, z }] of riding) { i.x += on.x - x; i.z += on.z - z; } room.items = room.items.filter(i => !gone.has(i)); return gone.size;
}
