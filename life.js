// What the people do all day: finding a way around the furniture, choosing something to do, and doing it.
import * as T from './three-kit.js';
import { CATALOG, CROPS } from './catalog.js';
import { Person } from './person.js';

const CELL = .16, BODY = .19, PACE = .85, NEEDS = { food: 'hungry', rest: 'tired', fun: 'bored' };
export const TRAITS = { gardener: ['Gardener', { tend: 3, water: 3 }], cook: ['Loves to cook', { cook: 3 }], reader: ['Bookworm', { read: 3, browse: 2 }], homebody: ['Homebody', { sit: 2, nap: 1.6 }], musician: ['Musician', { play: 4, dance: 1.5 }], tidy: ['Neat', { wash: 2.5, tidy: 3 }], painter: ['Paints', { paint: 4 }], dreamer: ['Daydreamer', { look: 3 }], dancer: ['Always dancing', { dance: 3 }] };
// verb: [what the status line says, the pose, seconds it lasts, what it does for them]
const DOING = {
  sit: ['is sitting down', 'sit', 16, { rest: .15, fun: .1 }], read: ['is reading', 'read', 24, { fun: .35, rest: .1 }], tv: ['is watching TV', 'watch', 26, { fun: .4 }], nap: ['is having a nap', 'sleep', 28, { rest: .8 }], cook: ['is cooking', 'cook', 14, {}], eat: ['is eating', 'eat', 15, { food: .9 }], wash: ['is washing up', 'wash', 8, {}],
  tend: ['is in the garden', 'tend', 12, { fun: .3 }], water: ['is watering the plants', 'water', 9, { fun: .15 }], play: ['is playing the piano', 'play', 24, { fun: .5 }], paint: ['is painting', 'paint', 22, { fun: .5 }], dance: ['is dancing', 'dance', 14, { fun: .45 }], look: ['is looking out of the window', 'look', 12, { fun: .12 }], browse: ['is choosing a book', 'browse', 7, { fun: .1 }], dress: ['is picking an outfit', 'browse', 7, { fun: .1 }], warm: ['is warming up by the fire', 'look', 13, { rest: .1, fun: .1 }], tidy: ['is putting things straight', 'browse', 9, { fun: .1 }], stand: ['is thinking', 'stand', 6, {}], wave: ['says hello', 'wave', 3, { fun: .1 }],
};
const turnTo = (from, to) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export class Life {
  // home: { room(), pieces() -> [{ item, info, object, box }], pickCrop(item), basket(), say(text) }
  constructor(home) { this.home = home; this.group = new T.Group(); this.people = []; this.taken = new Map(); }
  setPeople(specs) { for (const p of this.people) p.body.remove(); this.people = specs.map((spec, i) => { const body = new Person(spec); this.group.add(body.group); return { spec, body, needs: { food: .75 - i * .1, rest: .8, fun: .6 }, plan: [], at: 0, state: null, walk: 0, step: 0 }; }); this.settle(); }
  redress(spec) { const p = this.people.find(p => p.spec === spec); if (p) p.body.wear(spec); }
  // The floor as a grid of free and blocked squares.
  survey() {
    const { w, d } = this.home.room(), nx = Math.ceil(w / CELL), nz = Math.ceil(d / CELL), blocked = new Uint8Array(nx * nz); this.w = w; this.d = d; this.nx = nx; this.nz = nz;
    for (const { item, info, half } of this.home.pieces()) { if (info.kind !== 'floor' || info.walk) continue; const c = Math.cos(item.r * Math.PI / 180), s = Math.sin(item.r * Math.PI / 180), hx = (info.trunk ?? half.x) + BODY - .05, hz = (info.trunk ?? half.z) + BODY - .05, reach = Math.hypot(hx, hz); for (let j = Math.max(0, Math.floor((item.z - reach + d / 2) / CELL)); j <= Math.min(nz - 1, (item.z + reach + d / 2) / CELL); j++) for (let i = Math.max(0, Math.floor((item.x - reach + w / 2) / CELL)); i <= Math.min(nx - 1, (item.x + reach + w / 2) / CELL); i++) { const x = (i + .5) * CELL - w / 2 - item.x, z = (j + .5) * CELL - d / 2 - item.z, lx = x * c - z * s, lz = x * s + z * c; if (info.id === 'inner-arch' && Math.abs(lx) < .36) continue; if (Math.abs(lx) < hx && Math.abs(lz) < hz) blocked[j * nx + i] = 1; } }
    const walls = this.home.walls(BODY); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = (i + .5) * CELL, z = (j + .5) * CELL; if (x < BODY || z < BODY || x > w - BODY || z > d - BODY) blocked[j * nx + i] = 1; else if (!this.home.walkable(x - w / 2, z - d / 2, BODY, walls)) blocked[j * nx + i] = 1; } this.blocked = blocked;
  }
  cell(x, z) { return [Math.min(this.nx - 1, Math.max(0, Math.floor((x + this.w / 2) / CELL))), Math.min(this.nz - 1, Math.max(0, Math.floor((z + this.d / 2) / CELL)))]; }
  spot(i, j) { return new T.Vector3((i + .5) * CELL - this.w / 2, 0, (j + .5) * CELL - this.d / 2); }
  // Nearest free square to a point, searching outward.
  free(x, z, reach = 9) { const [ci, cj] = this.cell(x, z); let best = null, far = 1e9; for (let j = Math.max(0, cj - reach); j <= Math.min(this.nz - 1, cj + reach); j++) for (let i = Math.max(0, ci - reach); i <= Math.min(this.nx - 1, ci + reach); i++) if (!this.blocked[j * this.nx + i]) { const p = this.spot(i, j), f = (p.x - x) ** 2 + (p.z - z) ** 2; if (f < far) { far = f; best = [i, j]; } } return best; }
  // Shortest way by breadth-first search, then straightened.
  route(from, to) {
    const a = this.free(from.x, from.z, 14), b = this.free(to.x, to.z, 5); if (!a || !b) return null; const nx = this.nx, start = a[1] * nx + a[0], end = b[1] * nx + b[0], prev = new Int32Array(this.blocked.length).fill(-1), queue = [start]; prev[start] = start;
    for (let h = 0; h < queue.length && prev[end] < 0; h++) { const c = queue[h], i = c % nx, j = (c - i) / nx; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = i + dx, z = j + dz, n = z * nx + x; if (x < 0 || z < 0 || x >= nx || z >= this.nz || prev[n] >= 0 || this.blocked[n]) continue; if (dx && dz && (this.blocked[j * nx + x] || this.blocked[z * nx + i])) continue; prev[n] = c; queue.push(n); } }
    if (prev[end] < 0) return null; const path = []; for (let c = end; c !== start; c = prev[c]) path.push(this.spot(c % nx, (c - c % nx) / nx)); path.push(from.clone().setY(0)); path.reverse(); const short = [path[0]]; for (let k = 0; k < path.length - 1;) { let n = path.length - 1; while (n > k + 1 && !this.clear(path[k], path[n])) n--; short.push(path[n]); k = n; } return short.slice(1);
  }
  clear(a, b) { const n = Math.ceil(a.distanceTo(b) / (CELL * .45)); for (let k = 1; k < n; k++) { const [i, j] = this.cell(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n); if (this.blocked[j * this.nx + i]) return false; } return true; }
  // Puts everyone somewhere sensible, after the room or the furniture changes.
  settle() { this.survey(); this.taken.clear(); this.people.forEach((p, i) => { p.plan = []; p.step = null; p.holds = null; p.state = null; p.at = 0; const pos = p.body.group.position, want = pos.lengthSq() < .001 ? new T.Vector3(.1 + i * .5, 0, Math.min(1.3, this.d / 2 - .4)) : pos, c = this.free(want.x, want.z, Math.max(this.nx, this.nz)); if (c) pos.copy(this.spot(...c)); pos.y = 0; p.body.lying = 0; p.body.tilt.position.z = 0; p.body.group.rotation.y = .6 - i * .5; p.body.snap('stand'); }); }

  // ---------- choosing ----------
  options(p) {
    const list = [], pieces = this.home.pieces(), add = (verb, piece, name) => list.push({ verb, piece, name }); let tv = pieces.find(q => q.info.tv);
    for (const q of pieces) { const i = q.info; if (this.taken.get(q.item.id) >= (i.seats ?? 1)) continue; if (i.sleep) add('nap', q, 'Take a nap'); if (i.sit) { add('sit', q, 'Sit down'); if (pieces.some(b => b.info.read)) add('read', q, 'Read a book'); if (tv && this.faces(q, tv)) add('tv', q, 'Watch TV'); } if (i.cook) add('cook', q, 'Cook a meal'); if (i.wash) add('wash', q, 'Wash up'); if (i.crops) add('tend', q, 'Tend the garden'); if (i.water) add('water', q, 'Water the plants'); if (i.play) add('play', q, 'Play the piano'); if (i.paint) add('paint', q, 'Paint'); if (i.kind === 'window') add('look', q, 'Look outside'); if (i.read && i.kind === 'floor') add('browse', q, 'Choose a book'); if (i.dress) add('dress', q, 'Pick an outfit'); if (i.fire) add('warm', q, 'Sit by the fire'); if (['record-player', 'gramophone', 'turntable', 'radio'].includes(i.id)) add('dance', q, 'Dance'); } return list;
  }
  faces(seat, tv) { const a = seat.item.r * Math.PI / 180, dx = tv.item.x - seat.item.x, dz = tv.item.z - seat.item.z; return (dx * Math.sin(a) + dz * Math.cos(a)) / (Math.hypot(dx, dz) + .01) > .5; }
  choose(p) {
    const n = p.needs, score = o => { let s = { nap: 2.6 * (1 - n.rest) ** 2, cook: 3.2 * (1 - n.food) ** 1.6, wash: .08, sit: .5 * (1 - n.rest) + .15, read: .75 * (1 - n.fun) + .15, tv: .8 * (1 - n.fun) + .1, tend: .7 * (1 - n.fun) + .2, water: .35, play: .8 * (1 - n.fun) + .1, paint: .8 * (1 - n.fun) + .1, dance: .6 * (1 - n.fun) + .05, look: .28, browse: .12, dress: .1, warm: .3 }[o.verb] ?? .1; for (const t of p.spec.traits) s *= TRAITS[t]?.[1][o.verb] ?? 1; if (o.verb === p.last) s *= .25; return s * (.5 + Math.random()); };
    const best = this.options(p).map(o => [score(o), o]).sort((a, b) => b[0] - a[0]).slice(0, 6); for (const [, o] of best) if (this.begin(p, o)) return; this.wander(p);
  }
  wander(p) { const c = this.free((Math.random() - .5) * this.w * .8, (Math.random() - .5) * this.d * .8), way = c && this.route(p.body.group.position, this.spot(...c)); p.plan = way ? [{ go: way }, { verb: 'stand', time: 4 + Math.random() * 4 }] : [{ verb: 'stand', time: 5 }]; this.next(p); }
  // Turns a choice into steps: walk there, do it, and anything that follows.
  begin(p, { verb, piece }) {
    const place = this.placeFor(p, verb, piece); if (!place) return false; const way = this.route(p.body.group.position, place.stand); if (!way) return false; const act = { verb, piece, place };
    p.plan = [{ go: way }, act]; if (verb === 'cook') { const seat = this.options(p).filter(o => o.verb === 'sit' && o.piece.info.sit > .4 && this.placeFor(p, 'sit', o.piece)).sort((a, b) => this.apart(a.piece, piece) - this.apart(b.piece, piece))[0], sink = this.options(p).find(o => o.verb === 'wash'); act.then = [seat && { ...seat, verb: 'eat' }, sink].filter(Boolean); if (!seat) act.then = [{ verb: 'eat', standing: true }, sink].filter(Boolean); }
    p.last = verb; this.release(p); if (piece) { this.taken.set(piece.item.id, (this.taken.get(piece.item.id) ?? 0) + 1); p.holds = piece.item.id; p.slot = place.slot; } this.next(p); return true;
  }
  apart(a, b) { return Math.hypot(a.item.x - b.item.x, a.item.z - b.item.z); }
  release(p) { if (p.holds) { this.taken.set(p.holds, Math.max(0, (this.taken.get(p.holds) ?? 1) - 1)); p.holds = null; } }
  // A seat nobody else is using.
  openSlot(p, item, seats) { const used = this.people.filter(q => q !== p && q.holds === item.id).map(q => q.slot), open = [...Array(seats).keys()].filter(s => !used.includes(s)); return open[Math.floor(Math.random() * open.length)] ?? 0; }
  placeFor(p, verb, piece) {
    const { item, info } = piece, half = info.trunk ? new T.Vector3(info.trunk, 1, info.trunk) : piece.half, a = (item.wall ? (item.wall === 'left' ? 90 : 0) : item.r) * Math.PI / 180, front = new T.Vector3(Math.sin(a), 0, Math.cos(a)), side = new T.Vector3(Math.cos(a), 0, -Math.sin(a)), at = piece.object.position.clone().setY(0);
    if (['sit', 'read', 'tv', 'eat', 'play'].includes(verb) && verb !== 'play') { const n = info.seats ?? 1, slot = this.openSlot(p, item, n), off = n > 1 ? (slot - (n - 1) / 2) * (half.x * 1.42 / n) : 0, seat = at.clone().addScaledVector(side, off).addScaledVector(front, info.seats ? .12 : half.z > .33 ? .06 : .02), stand = this.reach([seat.clone().addScaledVector(front, half.z + .3), seat.clone().addScaledVector(side, half.x + .3), seat.clone().addScaledVector(side, -half.x - .3)]); return stand && { stand, seat, slot, face: a, height: info.sit * (item.s ?? 1) }; }
    if (verb === 'play') { const bench = this.home.pieces().find(q => q.info.sit && this.apart(q, piece) < 1.1), seat = bench ? bench.object.position.clone().setY(0) : at.clone().addScaledVector(front, half.z + .32), stand = this.reach([seat.clone().addScaledVector(front, .5), seat.clone().addScaledVector(side, .6), seat.clone().addScaledVector(side, -.6)]); return stand && { stand, seat, face: a + Math.PI, height: bench?.info.sit ?? .5 }; }
    if (verb === 'nap') { const slot = this.openSlot(p, item, info.seats ?? 1), stand = this.reach([1, -1].map(s => at.clone().addScaledVector(side, s * (half.x + .3)).addScaledVector(front, .1))), s = Math.min(half.x * .45, .42) * (slot ? -1 : 1); return stand && { stand, slot, seat: at.clone().addScaledVector(side, s), face: a, bed: info.sleep + .13, slide: p.body.high / 2 * p.body.group.scale.y - (half.z - .2) }; }
    const spots = [at.clone().addScaledVector(front, half.z + .34)]; if (['tend', 'water', 'dance'].includes(verb) || info.id === 'island') spots.push(at.clone().addScaledVector(side, half.x + .34), at.clone().addScaledVector(side, -half.x - .34), at.clone().addScaledVector(front, -half.z - .34)); if (info.kind === 'small') spots[0].addScaledVector(front, .5); const stand = this.reach(spots, .5); if (!stand) return null; return { stand, face: Math.atan2(at.x - stand.x, at.z - stand.z) };
  }
  reach(points, within = .42) { for (const p of points) { const c = this.free(p.x, p.z, 3); if (c) { const s = this.spot(...c); if (s.distanceTo(p) < within) return s; } } return null; }
  next(p) { p.step = p.plan.shift() ?? null; p.at = 0; p.done = false; if (p.step?.verb && p.step.verb !== 'stand') this.home.say(this.status(p)); }
  status(p) { const d = p.step?.verb && DOING[p.step.verb]; return `${p.spec.name} ${d ? d[0] : p.step?.go ? 'is on the move' : 'is thinking'}`; }
  mood(p) { const low = Object.entries(p.needs).filter(([, v]) => v < .35).sort((a, b) => a[1] - b[1])[0]; return low ? `A bit ${NEEDS[low[0]]}` : p.needs.fun > .7 ? 'Happy' : 'Content'; }
  ask(p, option) { this.standUp(p); if (!this.begin(p, option)) this.home.say(`${p.spec.name} can't get to that. Try moving something out of the way.`); }
  greet(p) { this.standUp(p); this.release(p); p.plan = [{ verb: 'wave', time: 3 }]; this.next(p); }
  standUp(p) { if (p.step?.place?.seat) { p.body.group.position.copy(p.step.place.stand); p.body.lying = 0; p.body.tilt.position.z = 0; } }

  // ---------- every frame ----------
  update(dt, still) {
    for (const p of this.people) {
      if (still) { p.body.pose('stand', dt); continue; } for (const n in p.needs) p.needs[n] = Math.max(.05, p.needs[n] - dt * { food: .0024, rest: .0018, fun: .003 }[n]); if (!p.step) { this.choose(p); continue; }
      if (p.step.go) this.walkOn(p, dt); else this.act(p, dt);
    }
  }
  walkOn(p, dt) {
    const g = p.body.group, goal = p.step.go[0]; if (!goal) { this.next(p); return; } const dx = goal.x - g.position.x, dz = goal.z - g.position.z, far = Math.hypot(dx, dz), turn = turnTo(g.rotation.y, Math.atan2(dx, dz)); g.rotation.y += turn * (1 - Math.exp(-dt * 9)); const pace = PACE * g.scale.x * Math.max(.15, 1 - Math.abs(turn) * .9), move = Math.min(far, pace * dt); if (far > .001) { g.position.x += dx / far * move; g.position.z += dz / far * move; }
    p.walk += move * 5.1 / g.scale.x; g.position.y = 0; p.body.pose(p.step.go.length ? 'walk' : 'stand', dt, { step: p.walk }); if (far < .06) p.step.go.shift();
  }
  act(p, dt) {
    const s = p.step, d = DOING[s.verb], g = p.body.group, place = s.place; p.at += dt; const time = s.time ?? d[2];
    if (place) { const seated = Boolean(place.seat), to = seated ? place.seat : place.stand, face = place.face; g.position.x += (to.x - g.position.x) * (1 - Math.exp(-dt * 5)); g.position.z += (to.z - g.position.z) * (1 - Math.exp(-dt * 5)); g.rotation.y += turnTo(g.rotation.y, face) * (1 - Math.exp(-dt * 6)); }
    p.body.pose(s.standing ? 'cook' : d[1], dt, { seat: place?.height, bed: place?.bed, slide: place?.slide }); if (p.at < time) return;
    if (!p.done) { p.done = true; for (const [n, v] of Object.entries(d[3])) p.needs[n] = Math.min(1, p.needs[n] + v); if (s.verb === 'eat' && !s.place) p.needs.food = 1; if (s.verb === 'tend') this.home.pickCrop(s.piece.item, p.spec.name); if (s.verb === 'cook') this.home.useFood(p.spec.name); if (place?.seat) { p.body.lying > .5 ? (p.rise = .9) : (p.rise = .45); } else p.rise = 0; }
    if ((p.rise -= dt) > 0) { p.body.pose('stand', dt); g.position.x += (place.stand.x - g.position.x) * .12; g.position.z += (place.stand.z - g.position.z) * .12; return; } if (place?.seat) g.position.copy(place.stand); this.follow(p, s.then);
  }
  // Cooking leads to eating, and eating always ends with the washing up.
  follow(p, then = []) { this.release(p); const [now, ...later] = then; if (!now) { p.plan = []; p.step = null; return; } if (now.standing) { p.plan = [{ verb: 'eat', standing: true, then: later, time: 8 }]; this.next(p); return; } if (!this.begin(p, now)) { this.follow(p, later); return; } const act = p.step?.verb ? p.step : p.plan.at(-1); if (act) act.then = [...later]; }
}
