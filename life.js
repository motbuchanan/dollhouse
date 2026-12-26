// What the person does all day: pick something, walk there, do it, tidy up, pick the next thing.
// She never leaves a mess. After cooking she always washes up.
import { YARD_EDGE } from './world.js';

const CELL = 0.5;                       // walking grid square
const COLS = Math.floor((YARD_EDGE.x1 - YARD_EDGE.x0) / CELL), ROWS = Math.floor((YARD_EDGE.z1 - YARD_EDGE.z0) / CELL);
const HOUSE = { x0: -7.2, x1: 7.2, z0: -6.2, z1: 4.2 }, INSIDE = { x0: -6.3, x1: 6.3, z0: -5.3, z1: 3.3 };
const DOOR = { x0: -2.8, x1: -1.2 };
const BODY = 0.28;                      // how much room she needs around furniture
const SEAT_REACH = 2.3, STAND_REACH = 1.1; // how far from the ideal spot she will start; she can hop onto a seat
const WALK_SPEED = 2.6, HOP_SECONDS = 0.45, INDOOR_Y = 0.15;
export const DOOR_SPOT = { x: -2, z: 3.7 };

const within = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
const cellX = c => YARD_EDGE.x0 + (c + 0.5) * CELL, cellZ = r => YARD_EDGE.z0 + (r + 0.5) * CELL;
const colOf = x => Math.min(COLS - 1, Math.max(0, Math.floor((x - YARD_EDGE.x0) / CELL)));
const rowOf = z => Math.min(ROWS - 1, Math.max(0, Math.floor((z - YARD_EDGE.z0) / CELL)));
const pickOne = list => list[Math.floor(Math.random() * list.length)];

export function floorHeight(x, z) { return within(HOUSE, x, z) ? INDOOR_Y : 0; }

function hitsWall(x, z) {
  if (!within(HOUSE, x, z) || within(INSIDE, x, z)) return false;
  return !(x > DOOR.x0 && x < DOOR.x1 && z > 0);
}

// ---------- finding a way ----------

export function buildWalkMap(footprints) {
  const blocked = new Uint8Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const x = cellX(c), z = cellZ(r);
    const inFurniture = footprints.some(f => x > f.x0 - BODY && x < f.x1 + BODY && z > f.z0 - BODY && z < f.z1 + BODY);
    if (inFurniture || hitsWall(x, z)) blocked[r * COLS + c] = 1;
  }
  return blocked;
}

// The closest open square, searching outward in rings.
export function nearestOpen(map, x, z) {
  const c0 = colOf(x), r0 = rowOf(z);
  for (let ring = 0; ring < 14; ring++) {
    let best = null, bestGap = Infinity;
    for (let r = r0 - ring; r <= r0 + ring; r++) for (let c = c0 - ring; c <= c0 + ring; c++) {
      if (Math.max(Math.abs(r - r0), Math.abs(c - c0)) !== ring || r < 0 || c < 0 || r >= ROWS || c >= COLS || map[r * COLS + c]) continue;
      const gap = Math.hypot(cellX(c) - x, cellZ(r) - z);
      if (gap < bestGap) { bestGap = gap; best = { x: cellX(c), z: cellZ(r) }; }
    }
    if (best) return best;
  }
  return null;
}

// Breadth-first search, eight directions, never cutting a blocked corner. Returns points or null.
export function findPath(map, from, to) {
  const start = rowOf(from.z) * COLS + colOf(from.x), goal = rowOf(to.z) * COLS + colOf(to.x);
  const cameFrom = new Int32Array(COLS * ROWS).fill(-1), queue = [start];
  cameFrom[start] = start;
  for (let i = 0; i < queue.length && cameFrom[goal] < 0; i++) addNeighbors(map, queue[i], cameFrom, queue);
  if (cameFrom[goal] < 0) return null;
  const path = [];
  for (let at = goal; at !== start; at = cameFrom[at]) path.push({ x: cellX(at % COLS), z: cellZ(Math.floor(at / COLS)) });
  return path.reverse();
}

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function addNeighbors(map, at, cameFrom, queue) {
  const c = at % COLS, r = Math.floor(at / COLS);
  const open = (cc, rr) => cc >= 0 && rr >= 0 && cc < COLS && rr < ROWS && !map[rr * COLS + cc];
  for (const [dc, dr] of STEPS) {
    const next = (r + dr) * COLS + c + dc;
    if (!open(c + dc, r + dr) || cameFrom[next] >= 0 || !open(c + dc, r) || !open(c, r + dr)) continue;
    cameFrom[next] = at; queue.push(next);
  }
}

// ---------- things to do ----------

// Turns a spot in front of or on a piece of furniture into world coordinates.
function spotOn(item, x, z) {
  const a = item.r * Math.PI / 180;
  return { x: item.x + x * Math.cos(a) + z * Math.sin(a), z: item.z - x * Math.sin(a) + z * Math.cos(a) };
}

function standJob(item, depth, seconds, line, move) {
  return { item, approach: spotOn(item, 0, depth), face: item, seconds, line, move };
}

// items: [{ item, info, half }] where half is the depth from the middle to the front.
function possibleJobs(items, cropName) {
  const jobs = [];
  for (const { item, info, half } of items) {
    const front = half + 0.45;
    if (info.seat) for (const [sx, sz, h] of info.seat) jobs.push({ item, approach: spotOn(item, sx, front), seat: { ...spotOn(item, sx, sz), y: h, r: item.r }, seconds: 9 + Math.random() * 7, line: pickOne(['is sitting down with a book', 'is having a rest', 'is thinking about seeds']) });
    if (info.use === 'cook') jobs.push({ ...standJob(item, front, 7, pickOne(['is making soup', 'is baking something', 'is cooking what she picked']), 'busy'), next: 'wash' });
    if (info.use === 'snack') jobs.push(standJob(item, front, 4, 'is looking for a snack', 'busy'));
    if (info.use === 'nap') jobs.push({ item, approach: spotOn(item, 1.3, 0.4), other: spotOn(item, -1.3, 0.4), nap: { ...spotOn(item, 0, 1.25), y: info.bed, r: item.r }, seconds: 13, line: 'is taking a nap' });
    if (info.kind === 'veg') {
      const line = item.crop ? pickOne([`is watering the ${cropName(item)}`, `is checking on the ${cropName(item)}`]) : 'is turning over the soil';
      jobs.push({ ...standJob(item, 1.35, 8, line, 'garden'), other: spotOn(item, 0, -1.35), likely: 2 });
    }
  }
  return jobs;
}

export class Life {
  // hooks: items() -> furniture list, footprints() -> blocked rectangles, cropName(item), say(line)
  constructor(doll, hooks, start) {
    this.doll = doll; this.hooks = hooks; this.pos = { x: start.x, z: start.z, y: floorHeight(start.x, start.z) };
    this.turn = 0.4; this.clock = 0; this.mode = 'idle'; this.wait = 1.5; this.path = []; this.job = null; this.posing = false;
    this.refreshMap();
  }

  // Call after any furniture moves. If she was using that piece, she gets up.
  refreshMap(changedItem) {
    this.map = buildWalkMap(this.hooks.footprints());
    if (this.mode === 'walk' || (this.job && (!changedItem || this.job.item === changedItem))) this.stop();
    if (this.mode !== 'doing') this.stepClear();
  }

  stepClear() {
    if (!this.map[rowOf(this.pos.z) * COLS + colOf(this.pos.x)]) return;
    const open = nearestOpen(this.map, this.pos.x, this.pos.z);
    if (open) Object.assign(this.pos, open);
  }

  stop() { this.mode = 'idle'; this.job = null; this.wait = 0.8; this.path = []; this.pos.y = floorHeight(this.pos.x, this.pos.z); this.stepClear(); }

  chooseJob() {
    const jobs = possibleJobs(this.hooks.items(), this.hooks.cropName);
    const wanted = this.nextUse ? jobs.length && this.washJob() : null;
    this.nextUse = null;
    const bag = jobs.flatMap(j => (j.likely === 2 ? [j, j] : [j]));
    for (let tries = 0; tries < 6; tries++) {
      const job = tries === 0 && wanted ? wanted : pickOne(bag);
      if (job && this.startWalking(job)) return;
    }
    this.wait = 3;
    this.hooks.say('is looking around');
  }

  washJob() {
    const sink = this.hooks.items().find(({ info }) => info.use === 'wash');
    return sink ? standJob(sink.item, sink.half + 0.45, 5, 'is washing up. All clean', 'busy') : null;
  }

  startWalking(job) {
    for (const spot of [job.approach, job.other]) {
      const goal = spot && nearestOpen(this.map, spot.x, spot.z);
      if (!goal || Math.hypot(goal.x - spot.x, goal.z - spot.z) > (job.seat ? SEAT_REACH : STAND_REACH)) continue;
      const path = findPath(this.map, this.pos, goal);
      if (!path) continue;
      this.job = job; this.path = path; this.mode = 'walk';
      this.hooks.say(job.line);
      return true;
    }
    return false;
  }

  update(dt) {
    this.clock += dt;
    if (this.posing) return this.poseForPicture();
    if (this.mode === 'idle') { this.stand(); this.wait -= dt; if (this.wait <= 0) this.chooseJob(); }
    else if (this.mode === 'walk') this.walk(dt);
    else if (this.mode === 'doing') this.doJob(dt);
    this.applyPlace();
  }

  walk(dt) {
    const next = this.path[0];
    if (!next) return this.beginJob();
    const dx = next.x - this.pos.x, dz = next.z - this.pos.z, gap = Math.hypot(dx, dz), step = WALK_SPEED * dt;
    if (gap <= step) { this.pos.x = next.x; this.pos.z = next.z; this.path.shift(); }
    else { this.pos.x += dx / gap * step; this.pos.z += dz / gap * step; this.turnToward(Math.atan2(dx, dz), dt); }
    this.pos.y = floorHeight(this.pos.x, this.pos.z);
    const swing = Math.sin(this.clock * 9) * 0.6;
    this.pose({ legs: [swing, -swing], arms: [-swing * 0.8, swing * 0.8], bob: Math.abs(Math.sin(this.clock * 9)) * 0.06 });
  }

  beginJob() { this.mode = 'doing'; this.jobTime = 0; this.from = { ...this.pos, turn: this.turn }; }

  doJob(dt) {
    const job = this.job, spot = job.seat || job.nap;
    this.jobTime += dt;
    if (spot) this.settle(spot, Boolean(job.nap)); else this.work(job, dt);
    if (this.jobTime > job.seconds) this.finishJob();
  }

  settle(spot, lying) {
    const t = Math.min(1, this.jobTime / HOP_SECONDS), left = Math.min(1, (this.job.seconds - this.jobTime) / HOP_SECONDS), k = Math.max(0, Math.min(t, left));
    const base = floorHeight(spot.x, spot.z) + spot.y - (lying ? 0 : 0.5);
    this.pos.x = this.from.x + (spot.x - this.from.x) * k; this.pos.z = this.from.z + (spot.z - this.from.z) * k;
    this.pos.y = this.from.y + (base - this.from.y) * k + Math.sin(k * Math.PI) * 0.4;
    this.turn = spot.r * Math.PI / 180;
    const breathe = Math.sin(this.clock * 1.6) * 0.03;
    this.pose(lying ? { lie: k, legs: [0, 0], arms: [0, 0], bob: 0 } : { legs: [-1.45 * k, -1.45 * k], arms: [-0.7 * k + breathe, -0.7 * k - breathe], bob: breathe });
  }

  work(job, dt) {
    this.turnToward(Math.atan2(job.face.x - this.pos.x, job.face.z - this.pos.z), dt);
    const beat = Math.sin(this.clock * 5);
    if (job.move === 'garden') this.pose({ legs: [0, 0], arms: [-1.1 + beat * 0.25, -1.1 - beat * 0.25], lean: 0.32 + beat * 0.06, bob: 0 });
    else this.pose({ legs: [0, 0], arms: [-1.25 + beat * 0.2, -1.1 - beat * 0.2], bob: Math.abs(beat) * 0.02 });
  }

  finishJob() {
    this.nextUse = this.job.next || null;
    Object.assign(this.pos, { x: this.from.x, z: this.from.z, y: this.from.y });
    this.job = null; this.mode = 'idle'; this.wait = this.nextUse ? 0.2 : 1 + Math.random() * 2;
  }

  stand() { const breathe = Math.sin(this.clock * 2) * 0.02; this.pose({ legs: [0, 0], arms: [breathe, -breathe], bob: breathe }); }

  // Used while she is being dressed: stand still, face the camera, wave now and then.
  poseForPicture() {
    this.pos.y = floorHeight(this.pos.x, this.pos.z);
    this.turn = this.faceAngle || 0;
    const waving = this.clock % 6 < 1.6, breathe = Math.sin(this.clock * 2) * 0.02;
    this.pose({ legs: [0, 0], arms: [0, 0], bob: breathe, wave: waving ? 2.4 + Math.sin(this.clock * 12) * 0.2 : 0 });
    this.applyPlace();
  }

  startPosing(faceAngle) { this.stop(); this.posing = true; this.faceAngle = faceAngle; this.clock = 0; }
  stopPosing() { this.posing = false; this.wait = 1; }

  turnToward(angle, dt) {
    let gap = angle - this.turn;
    gap = Math.atan2(Math.sin(gap), Math.cos(gap));
    this.turn += gap * Math.min(1, dt * 10);
  }

  pose({ legs, arms, bob = 0, lean = 0, lie = 0, wave = 0 }) {
    const d = this.doll;
    legs.forEach((a, i) => { d.legs[i].rotation.x = a; });
    arms.forEach((a, i) => { d.arms[i].rotation.x = a; d.arms[i].rotation.z = (i === 0 ? -1 : 1) * 0.24; });
    if (wave) d.arms[1].rotation.z = wave;
    d.body.position.y = bob; d.body.rotation.x = lean;
    this.lie = lie;
  }

  applyPlace() {
    const root = this.doll.root;
    root.position.set(this.pos.x, this.pos.y, this.pos.z);
    root.rotation.set(-Math.PI / 2 * (this.lie || 0), this.turn, 0, 'YXZ');
    this.doll.footShadow.visible = !this.lie;
    this.doll.hat.visible = !this.lie;
  }

  get indoors() { return within(HOUSE, this.pos.x, this.pos.z); }
}
