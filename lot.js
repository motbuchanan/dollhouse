// "House and yard": the lot seen from above. Rooms can be dragged, stretched and have corners pushed in,
// the outside of the house can be changed, and the yard can be laid out.
import * as T from './three-kit.js';
import { $, button, chips, el, group, icon, shapeButton, swatches, toast } from './page.js';
import { throwAway } from './surfaces.js';
import { SWATCHES } from './catalog.js';
import { ROOM_TYPES, STYLES } from './homes.js';
import { areaOf, centreOf, cornerIsIn, CORNERS, findPlace, flipCorner, goodShape, insideHouse, onGrid, insideRoom, isFlat, lotRects, rectsOf, roomFits, round, setLotShape, snapRoom, stretchBox, strips, takeAway, WALL, YARD_EDGE } from './plan.js';
import { allWalls, behindWall, insideParts, joinRooms, moveWall, readDrawing, tidyDrawing } from './walls.js';
import { buildHouse, buildPlanRoom, LOOKS, OUTSIDE_WALLS, PLAN_LIFT, ROOF_COVERS, ROOF_SHAPES } from './house.js';
import { buildFence, buildGround, buildPath, FENCE_NAMES, GROUNDS, PATH_NAMES } from './ground.js';
import { nextSize, STANDING } from './room.js';
import { arrows, feetInches, holdButton, stepChoice, stepSize } from './tune.js';
import { followWall, refitContents, shareOut } from './contents.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), copyOf = v => JSON.parse(JSON.stringify(v));
const LOT_MIN = [12, 10], LOT_MAX = 36;

// game: what the rest of the app lends this file. See the list where makeLot is called in app.js.
export function makeLot(game) {
  const group3 = new T.Group(), handles = el('div', { id: 'handles', hidden: true }), planes = new T.Plane(new T.Vector3(0, 1, 0), 0), spot = new T.Vector3(); game.scene.add(group3); $('stage').insertBefore(handles, $('top')); const ink = document.getElementById('ink');
  let ground = null, house = null, plan = new Map(), outline3 = null, tab = 'rooms', chosen = null, grab = null, openPart = 'looks', tool = null, wall = null;
  const home = () => game.home(), yard = () => home().yard, rooms = () => home().rooms, help = { info: game.info, sizeOf: game.sizeOf };
  const picked = () => rooms().find(r => r.id === chosen);
  const planning = () => game.outdoors() && game.mode() === 'room' && tab === 'rooms';

  // ---------- drawing ----------
  function clear(o) { if (!o) return; o.removeFromParent(); o.traverse(m => { if (!m.isMesh) return; if (m.userData.shared) { if (m.userData.own) m.material.dispose(); return; } m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); for (const x of [m.material].flat()) throwAway(x); }); }
  function styleHelp() { const S = STYLES[home().style]; return { ...help, model: game.model, night: game.night(), style: { door: S.door, window: { k: S.window, s: S.window === 'picture-window' ? .8 : 1 }, tint: color => ({ [{ casement: 'walnut', sash: 'chalk', 'picture-window': 'ink' }[S.window]]: color }) } }; }
  function drawGround() { clear(ground); const y = yard(), door = frontDoor(); ground = new T.Group(); const flats = y.items.filter(i => game.info(i.k)?.kind === 'rug'), free = (x, z) => !insideHouse(rooms(), x, z, WALL + .05) && !onPath(door, x, z) && !flats.some(i => { const h = game.sizeOf(i).half, a = i.r * Math.PI / 180, dx = x - i.x, dz = z - i.z; return Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < h.x && Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < h.z; }); ground.add(buildGround(y, free)); if (y.look.fence !== 'none') ground.add(buildFence(y, door?.x ?? 0)); if (door && y.look.path !== 'none') ground.add(buildPath(y, door)); group3.add(ground); }
  function drawHouse() { clear(house); house = buildHouse(rooms(), home().out, styleHelp()); group3.add(house); }
  // The path starts at the first door on the front of the house.
  function frontDoor() { if (house) for (const t of targets()) if (t.userData.now === 'door' && Math.abs(t.parent.rotation.y) < .01) { t.updateWorldMatrix(true, false); const p = t.getWorldPosition(new T.Vector3()); return { x: p.x, z: p.z }; } return null; }
  const onPath = (door, x, z) => door && yard().look.path !== 'none' && Math.abs(x - door.x) < .62 && z > door.z - .1;
  const targets = () => { const out = []; house?.traverse(m => { if (m.userData.slot) out.push(m); }); return out; };
  function drawPlan() { for (const g of plan.values()) dropRoom(g); plan = new Map(); for (const r of rooms()) drawRoom(r); mark(); }
  function dropRoom(g) { const f = g.userData.furniture; f?.removeFromParent(); clear(g); f?.traverse(m => { if (!m.isMesh || !m.userData.made) return; m.geometry.dispose(); m.material.dispose(); if (m.isInstancedMesh) m.dispose(); }); }
  function drawRoom(r, bare = false) { const was = plan.get(r.id); if (was) dropRoom(was); const f = bare ? null : game.furniture(r), g = buildPlanRoom(r, f); g.userData.furniture = f; plan.set(r.id, g); group3.add(g); return g; }
  function show() {
    group3.visible = game.outdoors(); if (!group3.visible) { handles.hidden = ink.hidden = true; return; } if (!house) { drawHouse(); drawGround(); } const inPlan = planning(); house.visible = !inPlan; if (inPlan && !plan.size) drawPlan(); for (const g of plan.values()) g.visible = inPlan; mark(); game.sceneChanged();
  }
  // Throws away what was drawn, for when the home, a room or the look has changed.
  function reset() { clear(house); clear(ground); house = ground = null; for (const g of plan.values()) dropRoom(g); plan = new Map(); if (!picked()) chosen = null; wall = null; }
  function refresh() { reset(); show(); game.drawBar(); game.refreshSheet(); }

  // ---------- what is picked: a room or a wall ----------
  function mark() { clear(outline3); outline3 = null; const r = picked(); handles.hidden = !(planning() && (r || wall)); ink.hidden = !planning() || !(wall || grab); if (handles.hidden) return; if (r && !wall) { outline3 = outlineOf(r, roomFits(r, rooms(), yard())); group3.add(outline3); } makeKnobs(); placeHandles(); }
  function outlineOf(r, ok) { const g = new T.Group(), [cx, cz] = centreOf(r), m = new T.MeshBasicMaterial({ color: ok ? '#ffffff' : '#d8573c', transparent: true, opacity: ok ? .2 : .5, depthTest: false }); for (const s of strips(r)) { const p = new T.Mesh(new T.PlaneGeometry(s.x1 - s.x0, s.z1 - s.z0), m); p.rotation.x = -Math.PI / 2; p.position.set(cx + (s.x0 + s.x1) / 2, .95, cz + (s.z0 + s.z1) / 2); p.renderOrder = 8; g.add(p); } return g; }
  function choose(id) { if (chosen === id && !wall) return; chosen = id; wall = null; mark(); game.drawBar(); game.refreshSheet(); game.sceneChanged(); }
  function chooseWall(w) { wall = w; chosen = null; mark(); drawInk(); game.drawBar(); game.refreshSheet(); game.sceneChanged(); }
  // A wall inside a room, as ends on the lot: { stand, room, flat, at, from, to }
  function standOnLot(room, stand) { const [cx, cz] = centreOf(room), flat = Math.abs(stand.b[0] - stand.a[0]) > Math.abs(stand.b[1] - stand.a[1]), i = flat ? 0 : 1, c = [cx, cz]; return { stand, room, flat, at: round(stand.a[1 - i] + c[1 - i]), from: round(Math.min(stand.a[i], stand.b[i]) + c[i]), to: round(Math.max(stand.a[i], stand.b[i]) + c[i]) }; }
  function putStand(s) { const [cx, cz] = centreOf(s.room); s.stand.a = s.flat ? [s.from - cx, s.at - cz] : [s.at - cx, s.from - cz]; s.stand.b = s.flat ? [s.to - cx, s.at - cz] : [s.at - cx, s.to - cz]; }
  const stands = () => rooms().flatMap(r => (r.walls ?? []).map(w => standOnLot(r, w)));
  const flatOf = w => w.stand ? w.flat : isFlat(w.side), endsOf = w => flatOf(w) ? [[w.from, w.at], [w.to, w.at]] : [[w.at, w.from], [w.at, w.to]], middleOf = w => { const [p, q] = endsOf(w); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
  const awayFrom = (w, x, z) => { const [u, v] = flatOf(w) ? [x, z] : [z, x]; return Math.hypot(Math.max(0, w.from - u, u - w.to), v - w.at); };
  // The wall closest to a finger. Walls inside a room win, then the picked room's own walls.
  function wallNear(x, z) { const slack = clamp(14 * game.metresPerPixel(), .16, .5), list = [...stands().map(w => [awayFrom(w, x, z) - .12, w]), ...allWalls(rooms()).map(w => [awayFrom(w, x, z) - (w.id === chosen ? .05 : 0), w])].filter(([d]) => d < slack).sort((a, b) => a[0] - b[0]); return list[0]?.[1] ?? null; }

  // ---------- handles: a round one on every wall, a square one on every corner that can be pushed in ----------
  let knobs = []; const sizeLabel = el('div', { className: 'sizes' });
  function makeKnobs() {
    for (const k of knobs) k.node.remove(); knobs = []; const r = picked(); if (wall) { if (wall.stand) for (const part of ['from', 'to']) knobs.push({ kind: 'corner', label: 'Drag this end of the wall', spot: () => endsOf(wall)[part === 'from' ? 0 : 1], start: () => ({ wall, part }) }); knobs.push({ kind: 'side', label: 'Drag this wall', spot: () => middleOf(wall), start: () => ({ wall }) }); }
    else if (r) { for (const w of allWalls([r])) if (w.to - w.from > Math.max(.7, 100 * game.metresPerPixel())) knobs.push({ kind: 'side', label: `Drag the ${w.side} wall`, spot: () => middleOf(w), start: () => ({ wall: w }) }); for (const c of CORNERS) if (!cornerIsIn(r, c)) knobs.push({ kind: 'corner', label: 'Push in this corner', spot: () => [c[1] === 'l' ? r.at[0] : r.at[0] + r.w, c[0] === 'b' ? r.at[1] : r.at[1] + r.d], start: () => ({ corner: c, room: r }) }); }
    for (const k of knobs) { k.node = el('button', { type: 'button', className: 'knob ' + k.kind, label: k.label }); k.node.addEventListener('pointerdown', e => startKnob(e, k)); k.node.addEventListener('pointermove', e => { if (grab?.id === e.pointerId) dragGrab(e); }); for (const t of ['pointerup', 'pointercancel']) k.node.addEventListener(t, e => { if (grab?.id !== e.pointerId) return; if (t === 'pointercancel') cancel(); else endGrab(false); }); } handles.replaceChildren(...knobs.map(k => k.node), sizeLabel);
  }
  function onScreen(x, y, z) { const v = new T.Vector3(x, y, z).project(game.camera), c = $('stage'); return [(v.x + 1) / 2 * c.clientWidth, (1 - v.y) / 2 * c.clientHeight]; }
  function placeHandles() { if (!ink.hidden) drawInk(); if (handles.hidden) return; for (const k of knobs) { const [x, z] = k.spot(), [sx, sy] = onScreen(x, .3, z); k.node.style.transform = `translate(${sx}px, ${sy}px)`; } const r = picked(); sizeLabel.hidden = !r || Boolean(wall); if (sizeLabel.hidden) return; const [cx, cz] = centreOf(r), [sx, sy] = onScreen(cx, .3, cz); sizeLabel.style.transform = `translate(${sx}px, ${sy}px)`; sizeLabel.textContent = `${feetInches(r.w)}\nby ${feetInches(r.d)}`; }
  function startKnob(e, k) { if (grab) return; const at = floorAt(e); if (!at) return; e.preventDefault(); k.node.setPointerCapture(e.pointerId); const [x, z] = k.spot(); startGrab({ ...k.start(), id: e.pointerId, off: [x - at.x, z - at.z] }); for (const other of knobs) other.node.classList.toggle('quiet', other !== k); game.touch(); }

  // ---------- the lines on top of the plan: a wall being drawn, or the wall that is picked ----------
  const line = (points, className) => { const n = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); n.setAttribute('points', points.map(([x, z]) => onScreen(x, .3, z).map(v => v.toFixed(1)).join(',')).join(' ')); n.setAttribute('class', className); return n; };
  function lengthLabel(w) { const [p, q] = endsOf(w), [x, y] = onScreen((p[0] + q[0]) / 2, .3, (p[1] + q[1]) / 2), t = document.createElementNS('http://www.w3.org/2000/svg', 'text'); t.setAttribute('x', x + (flatOf(w) ? 0 : 12)); t.setAttribute('y', y - (flatOf(w) ? 26 : 0)); t.setAttribute('text-anchor', flatOf(w) ? 'middle' : 'start'); t.textContent = feetInches(w.to - w.from); return t; }
  function drawInk() {
    if (!planning()) { ink.hidden = true; return; } const out = []; if (grab?.line) { const t = tidyDrawing(grab.line, rooms()); out.push(line(grab.line, 'finger')); if (t.path?.length > 1) out.push(line(t.closed ? [...t.path.slice(0, -1), t.path[0]] : t.path, 'wall')); for (const w of t.walls) if (w.to - w.from > .8) out.push(lengthLabel({ ...w, stand: true })); } else { const w = grab?.now ?? wall; if (w) out.push(line(endsOf(w), 'wall'), lengthLabel(w)); } ink.hidden = !out.length; ink.firstChild.replaceChildren(...out);
  }

  // ---------- dragging ----------
  const floorAt = e => { game.aim(e); return game.ray.ray.intersectPlane(planes, spot); };
  const frozen = r => ({ id: r.id, w: r.w, d: r.d, at: [...r.at], shape: copyOf(r.shape ?? null) ?? undefined, look: r.look, walls: copyOf(r.walls ?? []), items: [] });
  function startGrab(g) { grab = { before: JSON.stringify(home()), old: rooms().map(frozen), moved: false, ...g }; if (grab.wall?.stand) grab.start = { ...grab.wall }; if (grab.room && !grab.corner) grab.good = [...grab.room.at]; }
  function pressPlan(e) {
    if (!planning()) return false; if (grab) { cancel(); return true; } const at = floorAt(e); if (!at) return false; const here = [at.x, at.z]; if (tool === 'draw') { startGrab({ line: [here] }); return true; }
    const w = wallNear(...here); if (w) { startGrab({ wall: w, off: middleOf(w).map((v, i) => v - here[i]), tap: 'wall' }); return true; } const r = rooms().find(q => insideRoom(q, here[0] - centreOf(q)[0], here[1] - centreOf(q)[1])); if (!r) return tool === 'erase'; startGrab({ room: r, off: [r.at[0] - here[0], r.at[1] - here[1]], tap: 'room' }); return true;
  }
  function dragGrab(e) {
    if (!grab) return false; const at = floorAt(e); if (!at) return true; if (tool === 'erase') return true; grab.moved = true; if (grab.line) { const last = grab.line.at(-1); if (Math.hypot(at.x - last[0], at.z - last[1]) > .06) grab.line.push([at.x, at.z]); ink.hidden = false; drawInk(); return true; }
    const x = at.x + grab.off[0], z = at.z + grab.off[1]; if (grab.corner) pushCorner(x, z); else if (grab.wall?.stand) moveStand(x, z); else if (grab.wall) slideWall(x, z); else moveRoom(x, z); return true;
  }
  function endGrab(tapped) {
    const g = grab; if (!g) return false; grab = null; if (g.line) { ink.hidden = true; if (g.moved) finishDrawing(g.line); return true; } if (tapped && !g.moved) { tapPlan(g); return true; } if (!g.moved) { mark(); return true; }
    if (g.wall?.stand) finishStand(g); else if (g.shapes) finishShapes(g); else if (g.room && !g.corner) finishRoom(g); else { drawPlan(); game.sceneChanged(); } return true;
  }
  function cancel() { const g = grab; if (!g) return; grab = null; ink.hidden = true; if (g.room && !g.corner) g.room.at = JSON.parse(g.before).rooms.find(r => r.id === g.room.id).at; if (g.wall?.stand) { Object.assign(g.wall, g.start); putStand(g.wall); } if (!g.line) { drawPlan(); game.sceneChanged(); } }
  let lastTap = {};      // a second quick tap on a room goes inside it
  function tapPlan(g) { if (tool === 'erase') { if (g.tap === 'wall') removeWall(g.wall); else toast('Tap a wall to take it away'); return; } if (g.tap === 'wall') { if (wall && sameWall(wall, g.wall)) choose(null); else chooseWall(g.wall); } else { const again = lastTap.id === g.room.id && performance.now() - lastTap.at < 380; lastTap = { id: g.room.id, at: performance.now() }; if (again) { game.goRoom(rooms().indexOf(g.room)); return; } choose(chosen === g.room.id ? null : g.room.id); } }
  const sameWall = (a, b) => a.stand ? a.stand === b.stand : !b.stand && a.id === b.id && a.side === b.side && a.from === b.from && a.at === b.at;

  function moveRoom(x, z) { const r = grab.room; if (chosen !== r.id) choose(r.id); r.at = snapRoom(r, x, z, rooms(), yard()); if (roomFits(r, rooms(), yard())) grab.good = [...r.at]; const [cx, cz] = centreOf(r); plan.get(r.id)?.position.set(cx, PLAN_LIFT, cz); mark(); game.sceneChanged(); }
  function finishRoom(g) { if (!roomFits(g.room, rooms(), yard())) { g.room.at = g.good; const [cx, cz] = centreOf(g.room); plan.get(g.room.id)?.position.set(cx, PLAN_LIFT, cz); toast('Rooms cannot overlap, so it went back to the last free spot'); } game.rememberThis(g.before); game.yardMoved(); redoHouse(); }
  const onTheLot = rects => { const x = yard().w / 2 - YARD_EDGE + .01, z = yard().d / 2 - YARD_EDGE + .01; return rects.every(r => r[0] >= -x && r[1] >= -z && r[2] <= x && r[3] <= z); };
  // Slides one straight wall. A room on the other side gives up space or gains it.
  function slideWall(x, z) { const w = grab.wall, flat = isFlat(w.side), at = snapWall(flat ? z : x, flat, w), shapes = moveWall(w, at, grab.old); if (shapes && [...shapes.values()].every(onTheLot)) { grab.shapes = shapes; grab.at = at; grab.now = { ...w, at }; previewSoon(); } }
  function snapWall(v, flat, w) { const r = grab.old.find(q => q.id === w.id), i = flat ? 1 : 0, far0 = r.at[i] + (['right', 'front'].includes(w.side) ? 0 : i ? r.d : r.w); let best = far0 + onGrid(v - far0), far = Math.min(.22, 12 * game.metresPerPixel()); for (const o of allWalls(grab.old)) if (isFlat(o.side) === flat && Math.abs(o.at - w.at) > .03 && Math.abs(o.at - v) < far) { far = Math.abs(o.at - v); best = o.at; } return round(best); }
  function pushCorner(x, z) { const r = grab.old.find(q => q.id === grab.room.id), c = grab.corner, x0 = r.at[0], z0 = r.at[1], a = c[1] === 'l' ? x - x0 : x0 + r.w - x, b = c[0] === 'b' ? z - z0 : z0 + r.d - z, tidy = onGrid; if (a < .4 || b < .4) { grab.shapes = null; dragPreview([r]); return; } const rect = [c[1] === 'l' ? x0 : tidy(x), c[0] === 'b' ? z0 : tidy(z), c[1] === 'l' ? tidy(x) : x0 + r.w, c[0] === 'b' ? tidy(z) : z0 + r.d], left = takeAway(lotRects(r), [rect]); if (!goodShape(left)) return; grab.shapes = new Map([[r, left]]); previewSoon(); }
  let lastDraw = 0; function previewSoon() { drawInk(); if (performance.now() - lastDraw < 60) return; lastDraw = performance.now(); dragPreview([...grab.shapes].map(([r, rects]) => setLotShape(frozen(r), rects))); }
  function dragPreview(list) { const ids = new Set(list.map(r => r.id)); for (const r of grab.old) if (grab.shown?.has(r.id) && !ids.has(r.id)) drawRoom(r, true); for (const r of list) drawRoom(r, true); grab.shown = new Set([...(grab.shown ?? []), ...ids]); drawInk(); game.sceneChanged(); }
  function finishShapes(g) {
    game.rememberThis(g.before); let gone = 0; for (const [old, rects] of g.shapes) { const r = rooms().find(q => q.id === old.id); if (g.wall) followWall(r, g.wall, g.at - g.wall.at, help); setLotShape(r, rects); trimStands(r); gone += refitContents(r, r.w, r.d, help); }
    if (g.wall) wall = wall ? allWalls(rooms()).find(w => w.id === g.wall.id && w.side === g.wall.side && Math.abs(w.at - g.at) < .01 && w.to > g.wall.from && w.from < g.wall.to) ?? null : null; settled(gone);
  }
  // After walls have changed: draw everything again, save, and say if a window had to go.
  function settled(gone = 0) { game.yardMoved(); for (const g of plan.values()) dropRoom(g); plan = new Map(); redoHouse(); game.drawBar(); game.refreshSheet(); if (gone) toast(`${gone === 1 ? 'A window or door' : gone + ' windows or doors'} no longer fit, so ${gone === 1 ? 'it was' : 'they were'} put away`); }
  function redoHouse() { clear(house); clear(ground); house = ground = null; show(); game.saveSoon(); }
  function finish(r, before, oldW, oldD) { const gone = refitContents(r, oldW, oldD, help); trimStands(r); game.rememberThis(before); settled(gone); }

  // ---------- walls inside a room ----------
  function moveStand(x, z, exact) { const s = grab.wall, o = grab.start, fit = exact ? round : onGrid, u = fit(s.flat ? x : z), v = fit(s.flat ? z : x), half = (o.to - o.from) / 2, next = grab.part ? { ...s, [grab.part]: grab.part === 'from' ? Math.min(u, o.to - .5) : Math.max(u, o.from + .5) } : { ...s, at: v, from: exact ? s.from : round(u - half), to: exact ? s.to : round(u + half) }, part = longest(insideParts(next, s.room)); if (!part || part[1] - part[0] < .5) return; Object.assign(s, next, { from: part[0], to: part[1] }); putStand(s); if (performance.now() - lastDraw > 60) { lastDraw = performance.now(); drawRoom(s.room, true); } grab.now = s; ink.hidden = false; placeHandles(); drawInk(); game.sceneChanged(); }
  const longest = parts => parts.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
  function finishStand(g) { if (JSON.stringify(home()) !== g.before) game.rememberThis(g.before); wall = standOnLot(g.wall.room, g.wall.stand); settled(); }
  // Cuts walls inside a room back to the room when it gets smaller.
  function trimStands(r) { if (!r.walls) return; r.walls = r.walls.filter(w => { const s = standOnLot(r, w), part = longest(insideParts(s, r)); if (!part || part[1] - part[0] < .5) return false; Object.assign(s, { from: part[0], to: part[1] }); putStand(s); return true; }); if (!r.walls.length) delete r.walls; }
  function setKind(k) { game.remember(); wall.stand.kind = k; settled(); }
  // Taking a wall away opens two rooms into one. The outside of the house has to stay closed.
  function removeWall(w) {
    if (w.stand) { game.remember(); w.room.walls = w.room.walls.filter(q => q !== w.stand); if (!w.room.walls.length) delete w.room.walls; wall = null; settled(); return; } const next = behindWall(w, rooms()).sort((a, b) => b.to - b.from - (a.to - a.from))[0]; if (!next || next.to - next.from < .5) { toast('That is an outside wall. Drag it to move it.'); return; }
    game.remember(); const own = rooms().find(r => r.id === w.id), [a, b] = areaOf(rectsOf(own)) >= areaOf(rectsOf(next.room)) ? [own, next.room] : [next.room, own]; joinRooms(a, b); home().rooms = rooms().filter(r => r !== b); const gone = refitContents(a, a.w, a.d, help); wall = null; chosen = null; settled(gone); toast(`${b.name} is now part of ${a.name}`);
  }

  // ---------- drawing new walls ----------
  function setTool(t) { tool = t; chosen = wall = null; if (t) game.closeSheet(true); if (!t) open('rooms'); mark(); drawInk(); $('hint').textContent = { draw: 'Draw a wall with your finger. Pinch to see more.', move: 'Drag a wall or a room', erase: 'Tap a wall to take it away' }[t] ?? ''; game.drawBar(); game.sceneChanged(); }
  function finishDrawing(points) {
    const before = JSON.stringify(home()), { walls, closed } = tidyDrawing(points, rooms()), found = readDrawing(walls, rooms(), yard()), made = found.made.filter(onTheLot), extra = made.length + found.divided.reduce((n, d) => n + d.parts.length - 1, 0);
    if (!extra && !found.standing.length) { toast(found.made.length > made.length ? 'That is too close to the edge of the lot' : found.tight || closed ? 'That space is too small for a room' : 'Start and end on a wall, or draw all the way around a new room'); mark(); return; } if (rooms().length + extra > game.maxRooms) { toast('That is as many rooms as a house can hold'); mark(); return; }
    const fresh = [...made.map(newFrom), ...found.divided.flatMap(divide)]; for (const { room, wall: w } of found.standing) { const [cx, cz] = centreOf(room), at = u => w.flat ? [u - cx, w.at - cz] : [w.at - cx, u - cz]; (room.walls ??= []).push({ a: at(w.from), b: at(w.to), kind: 'full' }); } let gone = 0; for (const { room } of found.divided) gone += refitContents(room, room.w, room.d, help); for (const r of fresh) gone += refitContents(r, r.w, r.d, help); game.rememberThis(before); settled(gone);
    if (fresh.length === 1) askWhat(fresh[0]); else if (!gone) toast(fresh.length ? `${fresh.length} new rooms` : 'Wall added');
  }
  function newFrom(rects) { const beside = rooms().map(r => [Math.min(...lotRects(r).map(q => Math.hypot(Math.max(0, q[0] - rects[0][2], rects[0][0] - q[2]), Math.max(0, q[1] - rects[0][3], rects[0][1] - q[3])))), r]).sort((a, b) => a[0] - b[0])[0]?.[1], r = setLotShape(game.plainRoom(beside), rects); rooms().push(r); return r; }
  function divide({ room, parts }) {
    const lists = shareOut(room, parts, help), was = centreOf(room), walls = room.walls ?? [], out = parts.slice(1).map((rects, k) => { const r = setLotShape(game.plainRoom(room), rects), [cx, cz] = centreOf(r); r.items = lists[k + 1]; for (const i of r.items) if (i.wall) i.u += i.wall === 'back' ? was[0] - cx : was[1] - cz; else { i.x += was[0] - cx; i.z += was[1] - cz; } r.walls = walls.map(w => ({ ...w, a: [w.a[0] + was[0] - cx, w.a[1] + was[1] - cz], b: [w.b[0] + was[0] - cx, w.b[1] + was[1] - cz] })); trimStands(r); rooms().push(r); return r; }); room.items = lists[0]; setLotShape(room, parts[0]); trimStands(room); return out;
  }
  // One tap says what a new room is for. It can also stay as it is.
  function askWhat(r) {
    const done = () => { game.closeSheet(true); game.view(); }, empty = !r.items.length; game.openSheet('newroom', 'What is this room?', () => [el('div', { className: 'answers' }, button(empty ? 'Leave it empty' : 'Keep it like this', done), ...Object.entries(ROOM_TYPES).filter(([k]) => k !== 'empty').map(([k, [name]]) => button(name, () => { if (!rooms().includes(r)) { done(); return; } const before = JSON.stringify(home()); game.dressRoom(r, k); game.rememberThis(before); game.ready(r).then(() => { settled(); toast(`${r.name} added`); }).catch(() => toast('Some furniture did not load. Check the connection.')); done(); })))]);
  }

  // ---------- windows and doors on the open sides ----------
  function tapHouse() { if (!game.outdoors() || game.mode() !== 'room' || tab === 'rooms') return false; const hit = game.ray.intersectObjects(targets(), false)[0]; if (!hit) return false; game.remember(); const { slot, now } = hit.object.userData, next = { window: 'door', door: 'none', none: 'window' }[now]; home().out.slots[slot] = next; changeHouse(); toast({ door: 'A door', none: 'Plain wall', window: 'A window' }[next]); return true; }
  function repaint() { drawHouse(); game.sceneChanged(); game.saveSoon(); }
  function changeHouse() { clear(house); clear(ground); house = ground = null; show(); game.saveSoon(); }
  function changeYard() { clear(ground); drawGround(); game.sceneChanged(); game.saveSoon(); }

  // ---------- panels ----------
  function open(which = tab) { tab = which; game.openSheet('lot', () => tab === 'rooms' && wall ? (wall.stand ? 'Inside wall' : 'Wall') : picked() && tab === 'rooms' ? picked().name : 'House and yard', t => { tab = t; return { rooms: roomsPanel, house: housePanel, yard: yardPanel }[t](); }, { strip: [[['rooms', 'Rooms'], ['house', 'House'], ['yard', 'Yard']], t => { tab = t; chosen = wall = null; show(); game.drawBar(); game.view(); }, which] }); show(); }
  // ---------- exact control over the wall or room that is picked ----------
  function nudgeWall(x, y) { if (!grab) return; const w = grab.wall, flat = flatOf(w), by = (flat ? y : x) * stepSize(); if (!by) return; if (w.stand) { grab.exact = round((grab.exact ?? w.at) + by); moveStand(...(flat ? [middleOf(w)[0], grab.exact] : [grab.exact, middleOf(w)[1]]), true); showNumbers(); return; }
    const at = round((grab.at ?? w.at) + by), shapes = moveWall(w, at, grab.old); if (!shapes || ![...shapes.values()].every(onTheLot)) return; grab.shapes = shapes.size ? shapes : null; grab.at = at; grab.now = { ...w, at }; if (grab.shapes) previewSoon(); showNumbers(); }
  function nudgeEnd(part, by) { if (!grab) return; const s = grab.wall, next = { ...s, [part]: round(s[part] + by) }, got = longest(insideParts(next, s.room)); if (!got || got[1] - got[0] < .5) return; Object.assign(s, { from: got[0], to: got[1] }); putStand(s); grab.now = s; placeHandles(); drawInk(); showNumbers(); }
  const pressing = () => ({ begin: () => { if (!grab && wall) { startGrab({ wall }); grab.moved = true; } }, end: () => { if (grab?.moved) endGrab(false); } });
  // The numbers in the panel follow along while a button is held.
  function showNumbers() { const n = document.getElementById('wallfacts'); if (n) n.replaceChildren(...wallFacts()); }
  function wallFacts() { const w = grab?.now ?? wall; if (!w) return []; if (w.stand) return [el('div', {}, 'This wall is ', el('b', { textContent: feetInches(w.to - w.from) }), ' long')]; const ids = [w.id, ...behindWall(wall ?? w, grab?.old ?? rooms()).map(n => n.room.id)]; return [...new Set(ids)].map(id => { const r = rooms().find(q => q.id === id), rects = [...(grab?.shapes ?? [])].find(([o]) => o.id === id)?.[1], size = rects ? setLotShape(frozen(r), rects) : r; return el('div', {}, `${r.name}: `, el('b', { textContent: `${feetInches(size.w)} by ${feetInches(size.d)}` })); }); }
  function wallPanel() {
    const flat = flatOf(wall), stand = wall.stand, only = flat ? 'y' : 'x', names = stand ? undefined : ['left', 'right', 'back', 'forward'], pad = arrows(nudgeWall, { ...pressing(), only, ...(names ? { names } : {}) }), facts = el('div', { id: 'wallfacts', className: 'facts' }, ...wallFacts());
    return [stand && chips(Object.entries(STANDING), stand.kind, k => { if (wall?.stand) setKind(k); }), stand && el('div', { className: 'gap' }), stepChoice(), el('div', { className: 'tune' }, pad, el('div', {}, facts, stand && el('div', { className: 'steps' }, el('span', { textContent: 'Length' }), holdButton('−', 'Make the wall shorter', { ...pressing(), act: () => nudgeEnd('to', -stepSize()) }), holdButton('+', 'Make the wall longer', { ...pressing(), act: () => nudgeEnd('to', stepSize()) })), !stand && el('p', { textContent: behindWall(wall, rooms()).length ? 'One room gives up the space the other gains.' : 'This is an outside wall.', style: { margin: '6px 0 0' } })))];
  }
  function nudgeRoom(x, y) { const r = picked(); if (!r) return; const was = [...r.at]; r.at = [round(r.at[0] + x * stepSize()), round(r.at[1] + y * stepSize())]; if (!roomFits(r, rooms(), yard())) { r.at = was; return; } const [cx, cz] = centreOf(r); plan.get(r.id)?.position.set(cx, PLAN_LIFT, cz); mark(); game.sceneChanged(); }
  function roomsPanel() {
    if (wall) return wallPanel(); const r = picked(); if (!r) return [el('div', { className: 'actions', style: { margin: '2px 0 12px' } }, el('button', { type: 'button', className: 'solid big withicon', onclick: () => setTool('draw') }, icon('draw'), 'Draw walls')), el('p', { textContent: 'You can also drag any wall to move it, drag a room to a new place, or tap one for exact sizes. Tap a room twice to go inside.' }), group('Add a room', chips(Object.entries(ROOM_TYPES).map(([k, [name]]) => [k, name]), null, addRoom))];
    let before = null; const pad = arrows(nudgeRoom, { begin: () => { before = JSON.stringify(home()); }, end: () => { if (JSON.stringify(home()) === before) { toast('Another room is in the way'); return; } game.rememberThis(before); game.yardMoved(); redoHouse(); } });
    return [r.type === 'empty' && el('div', { className: 'actions', style: { margin: '2px 0 0' } }, button('What is this room?', () => askWhat(r), 'solid')), stepChoice(), stepper('Width', r.w, v => step(r, 'w', v)), stepper('Depth', r.d, v => step(r, 'd', v)), el('div', { className: 'tune', style: { marginTop: '14px' } }, pad, group('Push in a corner', el('div', { className: 'shapes' }, ...CORNERS.map(c => shapeButton(r, c, () => toggleCorner(r, c))))))];
  }
  function toggleCorner(r, corner) { const before = JSON.stringify(home()), [cx, cz] = centreOf(r), rects = flipCorner(r, corner), kept = lotRects(r); if (!goodShape(rects)) { toast('This room is too small for that'); return; } setLotShape(r, rects.map(q => [q[0] + cx, q[1] + cz, q[2] + cx, q[3] + cz])); if (!roomFits(r, rooms(), yard())) { setLotShape(r, kept); toast('Another room is in that corner. Move it first.'); return; } finish(r, before, r.w, r.d); }
  function stepper(label, value, act) { return el('div', { className: 'steps' }, el('span', {}, `${label}: `, el('b', { textContent: feetInches(value) })), el('button', { type: 'button', textContent: '−', label: `Make ${label.toLowerCase()} smaller`, onclick: () => act(-1) }), el('button', { type: 'button', textContent: '+', label: `Make ${label.toLowerCase()} bigger`, onclick: () => act(1) })); }
  function step(r, key, way) {
    const before = JSON.stringify(home()), old = frozen(r), back = () => { Object.assign(r, { w: old.w, d: old.d, at: old.at, shape: old.shape }); if (!r.shape) delete r.shape; if (r.walls) r.walls = old.walls; }, i = key === 'w' ? 0 : 1, size = nextSize(r[key], way * stepSize()), change = round(size - r[key]); if (!change) { toast(way > 0 ? 'That is as big as a room gets' : 'That is as small as a room gets'); return; }
    stretchBox(r, key, change); if (!goodShape(rectsOf(r))) { back(); toast('Part of this room would get too narrow'); return; } if (!roomFits(r, rooms(), yard())) r.at[i] = round(r.at[i] - change); if (!roomFits(r, rooms(), yard())) { back(); toast('No space that way. Move a room or make the lot bigger.'); return; } finish(r, before, old.w, old.d);
  }
  function addRoom(type) { if (rooms().length >= game.maxRooms) { toast('That is as many rooms as a house can hold'); return; } const before = JSON.stringify(home()), r = game.newRoom(type); rooms().push(r); placeNew(r); game.yardMoved(); game.rememberThis(before); house = clear(house) ?? null; ground = clear(ground) ?? null; chosen = r.id; game.ready(r).then(() => { drawRoom(r); show(); game.drawBar(); game.refreshSheet(); game.saveSoon(); toast(`${r.name} added`); }).catch(() => { home().rooms = rooms().filter(x => x !== r); chosen = null; refresh(); toast('That did not load. Check the connection and try again.'); }); }
  function placeNew(r) { while (!findPlace(r, rooms(), yard())) { yard().w += 2; yard().d += 2; if (yard().w > LOT_MAX + 6) { r.at = [-yard().w / 2 + 1, -yard().d / 2 + 1]; return; } } }
  function copyRoom() { const r = picked(); if (!r) return; if (rooms().length >= game.maxRooms) { toast('That is as many rooms as a house can hold'); return; } const before = JSON.stringify(home()), c = game.copyRoom(r); rooms().push(c); placeNew(c); game.yardMoved(); game.rememberThis(before); chosen = c.id; reset(); show(); game.drawBar(); game.refreshSheet(); game.saveSoon(); }
  function removeRoom() { const r = picked(); if (!r) return; if (rooms().length === 1) { toast('A house needs at least one room'); return; } game.remember(); home().rooms = rooms().filter(x => x !== r); chosen = null; reset(); show(); game.drawBar(); game.refreshSheet(); game.saveSoon(); toast('Room removed. Undo brings it back.'); }
  function bar() {
    if (!planning()) return null; if (wall && !tool) return [...(wall.stand || behindWall(wall, rooms()).length ? [['erase', 'Take away', () => removeWall(wall)]] : []), ['done', 'Done', () => choose(null)]];
    if (tool) return [...[['draw', 'Draw'], ['move', 'Move'], ['erase', 'Erase']].map(([k, name]) => [k, name, () => setTool(k), tool === k]), ['done', 'Done', () => setTool(null)]];
    return picked() ? [['goin', 'Go in', () => game.goRoom(rooms().indexOf(picked()))], ['copy', 'Copy', copyRoom], ['away', 'Remove', removeRoom], ['done', 'Done', () => choose(null)]] : null;
  }

  const O = () => home().out;
  function change(fn) { game.remember(); fn(O()); changeHouse(); game.refreshSheet(); }
  // Trying a color on the wheel repaints without filling up Undo.
  let trying = null, lastTry = 0; const tint = set => ({ keep: c => { if (trying) { game.rememberThis(trying); trying = null; } else game.remember(); set(c); }, live: c => { trying ??= JSON.stringify(home()); set(c, performance.now() - lastTry > 200 && Boolean(lastTry = performance.now())); } });
  function houseColor(title, list, now, set) { const t = tint((c, draw = true) => { set(O(), c); if (draw) repaint(); }); return group(title, swatches(list, now, t.keep, t.live)); }
  function housePanel() {
    const parts = [['looks', 'Whole look'], ['walls', 'Walls'], ['roof', 'Roof'], ['trim', 'Trim'], ['windows', 'Windows and doors']], top = [chips(parts, openPart, k => { openPart = k; game.refreshSheet(); }), el('div', { className: 'gap' })], o = O();
    const body = { looks: () => [chips(Object.entries(LOOKS).map(([k, l]) => [k, l.name]), Object.keys(LOOKS).find(k => LOOKS[k].wall.kind === o.wall.kind && LOOKS[k].roof.kind === o.roof.kind && LOOKS[k].roof.cover === o.roof.cover) ?? null, k => change(x => { const { name, ...l } = copyOf(LOOKS[k]); Object.assign(x, l); }))],
      walls: () => [chips(Object.entries(OUTSIDE_WALLS), o.wall.kind, k => change(x => { x.wall = { kind: k, color: k === 'stone' ? '#d8cbb2' : k === 'brick' ? '#a9624a' : ['stone', 'brick'].includes(x.wall.kind) ? '#f3f1ea' : x.wall.color }; })), houseColor('Color', [{ stone: '#d8cbb2', brick: '#a9624a' }[o.wall.kind], ...SWATCHES.paint].filter(Boolean), o.wall.color, (x, c) => { x.wall.color = c; })],
      roof: () => [chips(Object.entries(ROOF_SHAPES), o.roof.kind, k => change(x => { x.roof.kind = k; })), o.roof.kind !== 'flat' && group('Covered in', chips(Object.entries(ROOF_COVERS), o.roof.cover, k => change(x => { x.roof.cover = k; x.roof.color = { slate: '#6a6c6b', shingle: '#8d7a66', clay: '#b0654a', metal: '#3b3f42', thatch: '#a3926f' }[k]; }))), houseColor('Color', ['#6a6c6b', '#4b4e50', '#3b3f42', '#5d6b62', '#6e5746', '#8d7a66', '#8d8377', '#b0654a', '#8c4a38', '#a3926f', '#4a607a'], o.roof.color, (x, c) => { x.roof.color = c; })],
      trim: () => [houseColor('Trim', SWATCHES.paint, o.trim, (x, c) => { x.trim = c; }), houseColor('Front door', SWATCHES.paint, o.door, (x, c) => { x.door = c; }), houseColor('Window frames', SWATCHES.paint, o.frame, (x, c) => { x.frame = c; })],
      windows: () => [el('p', { textContent: 'Tap a window or door on the house to swap it: window, door, then plain wall. This works on the front and right side. The other windows are the ones you hang inside.' }), group('Flower boxes', chips([['yes', 'Yes'], ['no', 'No']], o.boxes ? 'yes' : 'no', k => change(x => { x.boxes = k === 'yes'; }))), group('Shutters', chips([['no', 'None'], ['yes', 'Shutters']], o.shutters ? 'yes' : 'no', k => change(x => { x.shutters = k === 'yes' ? '#34465a' : null; }))), o.shutters && houseColor('Shutter color', SWATCHES.paint, o.shutters, (x, c) => { x.shutters = c; })] }[openPart]();
    return [...top, ...body];
  }
  function yardPanel() {
    const y = yard(), pick = fn => { game.remember(); fn(y.look); changeYard(); game.refreshSheet(); };
    return [group('Size of the lot', stepper('Width', y.w, v => resizeLot('w', v)), stepper('Depth', y.d, v => resizeLot('d', v))), group('Ground', chips(Object.entries(GROUNDS).map(([k, [n]]) => [k, n]), y.look.ground, k => pick(l => { l.ground = k; delete l.color; }))), group('Fence all the way around', chips(Object.entries(FENCE_NAMES), y.look.fence, k => pick(l => { l.fence = k; }))), group('Path to the front door', chips(Object.entries(PATH_NAMES), y.look.path, k => pick(l => { l.path = k; }))), el('div', { className: 'actions' }, button('Add trees, flowers and more', () => game.setMode('furnish'), 'solid'))];
  }
  function resizeLot(key, way) { const y = yard(), i = key === 'w' ? 0 : 1, size = clamp(y[key] + way * 2, LOT_MIN[i], LOT_MAX), was = y[key]; if (size === was) { toast(way > 0 ? 'That is as big as the lot gets' : 'That is as small as the lot gets'); return; } const before = JSON.stringify(home()); y[key] = size; if (rooms().some(r => !roomFits(r, rooms(), y))) { y[key] = was; toast('The house would not fit. Move a room toward the middle first.'); return; } for (const it of y.items) { it.x = clamp(it.x, -y.w / 2 + .3, y.w / 2 - .3); it.z = clamp(it.z, -y.d / 2 + .3, y.d / 2 - .3); } game.rememberThis(before); game.redraw(); game.saveSoon(); game.refreshSheet(); }

  const hitsHouse = () => Boolean(house?.visible && game.ray.intersectObject(house, true).length);
  return { hitsHouse, show, reset, refresh, open, bar, choose, setTool, trimStands, drawing: () => Boolean(tool), placeHandles, pressRoom: pressPlan, moveRoom: dragGrab, dropGrab: (e, tapped) => endGrab(tapped), cancel, tapHouse, planning, changeYard, leave: () => { chosen = wall = tool = null; $('hint').textContent = ''; grab = null; handles.hidden = ink.hidden = true; }, tab: () => tab, get tool() { return tool; }, get wall() { return wall; }, get chosen() { return chosen; }, set chosen(id) { chosen = id; }, group: group3 };
}
