// "House and yard": the lot seen from above. Rooms can be dragged, stretched and have corners pushed in,
// the outside of the house can be changed, and the yard can be laid out.
import * as T from './three-kit.js';
import { $, button, chips, el, group, shapeButton, swatches, toast } from './page.js';
import { throwAway } from './surfaces.js';
import { SWATCHES } from './catalog.js';
import { ROOM_TYPES, STYLES } from './homes.js';
import { centreOf, CORNERS, cutOf, findPlace, insideHouse, lotStrips, roomFits, runs, snapEdge, snapRoom, strips, tidyCuts, WALL } from './plan.js';
import { buildHouse, buildPlanRoom, LOOKS, OUTSIDE_WALLS, PLAN_LIFT, ROOF_COVERS, ROOF_SHAPES } from './house.js';
import { buildFence, buildGround, buildPath, FENCE_NAMES, GROUNDS, PATH_NAMES } from './ground.js';
import { LARGEST, SMALLEST } from './room.js';
import { refitContents } from './contents.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), copyOf = v => JSON.parse(JSON.stringify(v)), feet = m => Math.round(m * 3.281);
const LOT_MIN = [12, 10], LOT_MAX = 36, SIDES = ['left', 'right', 'back', 'front'], SIDE_NAMES = { left: 'left', right: 'right', back: 'back', front: 'front' }, CORNER_NAMES = { bl: 'back left', br: 'back right', fl: 'front left', fr: 'front right' };

// game: what the rest of the app lends this file. See the list where makeLot is called in app.js.
export function makeLot(game) {
  const group3 = new T.Group(), handles = el('div', { id: 'handles', hidden: true }), planes = new T.Plane(new T.Vector3(0, 1, 0), 0), spot = new T.Vector3(); game.scene.add(group3); $('stage').insertBefore(handles, $('top'));
  let ground = null, house = null, plan = new Map(), outline3 = null, tab = 'rooms', chosen = null, grab = null, openPart = 'looks';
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
    group3.visible = game.outdoors(); if (!group3.visible) { handles.hidden = true; return; } if (!house) { drawHouse(); drawGround(); } const inPlan = planning(); house.visible = !inPlan; if (inPlan && !plan.size) drawPlan(); for (const g of plan.values()) g.visible = inPlan; mark(); game.sceneChanged();
  }
  // Throws away what was drawn, for when the home, a room or the look has changed.
  function reset() { clear(house); clear(ground); house = ground = null; for (const g of plan.values()) dropRoom(g); plan = new Map(); if (!picked()) chosen = null; }
  function refresh() { reset(); show(); }

  // ---------- the chosen room: outline and handles ----------
  function mark() { clear(outline3); outline3 = null; const r = picked(); handles.hidden = !(planning() && r); if (handles.hidden) return; outline3 = outlineOf(r, roomFits(r, rooms(), yard())); group3.add(outline3); placeHandles(); }
  function outlineOf(r, ok) { const g = new T.Group(), [cx, cz] = centreOf(r), m = new T.MeshBasicMaterial({ color: ok ? '#ffffff' : '#d8573c', transparent: true, opacity: ok ? .2 : .5, depthTest: false }); for (const s of strips(r)) { const p = new T.Mesh(new T.PlaneGeometry(s.x1 - s.x0, s.z1 - s.z0), m); p.rotation.x = -Math.PI / 2; p.position.set(cx + (s.x0 + s.x1) / 2, .95, cz + (s.z0 + s.z1) / 2); p.renderOrder = 8; g.add(p); } return g; }
  const KNOBS = [...SIDES.map(id => ({ id, label: `Drag the ${SIDE_NAMES[id]} wall`, kind: 'side' })), ...CORNERS.map(id => ({ id, label: `Push in the ${CORNER_NAMES[id]} corner`, kind: 'corner' }))];
  for (const k of KNOBS) { const b = el('button', { type: 'button', className: 'knob ' + k.kind, label: k.label }); b.addEventListener('pointerdown', e => startKnob(e, k)); b.addEventListener('pointermove', moveKnob); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, endKnob); k.node = b; handles.append(b); }
  const sizeLabel = el('div', { className: 'sizes' }); handles.append(sizeLabel);
  function knobSpot(r, k) { const [cx, cz] = centreOf(r), x = { left: -r.w / 2, right: r.w / 2 }[k.id], z = { back: -r.d / 2, front: r.d / 2 }[k.id]; if (k.kind === 'side') { const outer = runs(r, k.id).find(q => Math.abs(q.at - (x ?? z)) < .01), m = outer ? (outer.from + outer.to) / 2 : 0; return x !== undefined ? [cx + x, cz + m] : [cx + m, cz + z]; } const [a, b] = cutOf(r, k.id); return [cx + (k.id[1] === 'l' ? -r.w / 2 + a : r.w / 2 - a), cz + (k.id[0] === 'b' ? -r.d / 2 + b : r.d / 2 - b)]; }
  function onScreen(x, y, z) { const v = new T.Vector3(x, y, z).project(game.camera), c = $('stage'); return [(v.x + 1) / 2 * c.clientWidth, (1 - v.y) / 2 * c.clientHeight]; }
  function placeHandles() { const r = picked(); if (handles.hidden || !r) return; for (const k of KNOBS) { const [x, z] = knobSpot(r, k), [sx, sy] = onScreen(x, .3, z); k.node.style.transform = `translate(${sx}px, ${sy}px)`; } const [cx, cz] = centreOf(r), [sx, sy] = onScreen(cx, .3, cz); sizeLabel.style.transform = `translate(${sx}px, ${sy}px)`; sizeLabel.textContent = `${feet(r.w)} by ${feet(r.d)} ft`; }

  // ---------- dragging a wall or a corner ----------
  function floorAt(e) { game.aim(e); return game.ray.ray.intersectPlane(planes, spot); }
  function startKnob(e, k) { if (grab) return; const r = picked(), at = floorAt(e); if (!r || !at) return; e.preventDefault(); k.node.setPointerCapture(e.pointerId); const [x, z] = knobSpot(r, k); grab = { k, id: e.pointerId, cut0: copyOf(r.cut ?? null), before: JSON.stringify(home()), w: r.w, d: r.d, off: [x - at.x, z - at.z], good: copyOf({ w: r.w, d: r.d, at: r.at, cut: r.cut ?? null }), moved: false }; game.touch(); }
  function moveKnob(e) { if (!grab?.k || grab.id !== e.pointerId) return; const r = picked(), at = floorAt(e); if (!r || !at) return; const x = at.x + grab.off[0], z = at.z + grab.off[1]; r.cut = copyOf(grab.cut0) ?? undefined; if (grab.k.kind === 'side') stretch(r, grab.k.id, x, z); else pushCorner(r, grab.k.id, x, z); if (roomFits(r, rooms(), yard())) grab.good = copyOf({ w: r.w, d: r.d, at: r.at, cut: r.cut ?? null }); grab.moved = true; redrawSoon(r); }
  function stretch(r, side, x, z) {
    const flat = side === 'left' || side === 'right', i = flat ? 0 : 1, key = flat ? 'w' : 'd', v = snapEdge(flat ? x : z, r, rooms(), i), near = side === 'left' || side === 'back', far = r.at[i] + r[key], biggest = LARGEST; if (near) { const size = clamp(Math.round((far - v) * 100) / 100, SMALLEST, biggest); r.at[i] = Math.round((far - size) * 100) / 100; r[key] = size; } else r[key] = clamp(Math.round((v - r.at[i]) * 100) / 100, SMALLEST, biggest); tidyCuts(r);
  }
  function pushCorner(r, corner, x, z) { const [cx, cz] = centreOf(r), a = corner[1] === 'l' ? x - (cx - r.w / 2) : cx + r.w / 2 - x, b = corner[0] === 'b' ? z - (cz - r.d / 2) : cz + r.d / 2 - z, step = v => Math.round(Math.max(0, v) * 10) / 10; r.cut ??= {}; r.cut[corner] = [step(a), step(b)]; tidyCuts(r); }
  let lastDraw = 0; function redrawSoon(r) { placeHandles(); if (performance.now() - lastDraw < 70) return; lastDraw = performance.now(); drawRoom(r, true); mark(); game.sceneChanged(); }
  function endKnob(e) { if (!grab?.k || grab.id !== e.pointerId) return; const g = grab, r = picked(); grab = null; if (!r || !g.moved) return; if (!roomFits(r, rooms(), yard())) { Object.assign(r, { w: g.good.w, d: g.good.d, at: g.good.at }); r.cut = g.good.cut ?? undefined; toast('Another room is in the way, so the wall stopped there'); } finish(r, g.before, g.w, g.d); }
  function finish(r, before, oldW, oldD) { const gone = refitContents(r, oldW, oldD, help); game.yardMoved(); game.rememberThis(before); drawRoom(r); clear(house); clear(ground); house = ground = null; mark(); show(); game.saveSoon(); game.refreshSheet(); if (gone) toast(`${gone === 1 ? 'A window or door' : gone + ' windows or doors'} no longer fit, so ${gone === 1 ? 'it was' : 'they were'} put away`); }

  // ---------- dragging a whole room ----------
  function roomUnder(e) { const at = floorAt(e); if (!at) return null; return rooms().find(r => lotStrips(r, .1).some(s => at.x > s.x0 && at.x < s.x1 && at.z > s.z0 && at.z < s.z1)) ?? null; }
  function pressRoom(e) { if (!planning()) return false; if (grab) return true; const r = roomUnder(e); if (!r) return false; grab = { room: r, before: JSON.stringify(home()), good: [...r.at], off: [r.at[0] - spot.x, r.at[1] - spot.z], moved: false }; return true; }
  function moveRoom(e) { if (!grab?.room) return false; const at = floorAt(e); if (!at) return true; const r = grab.room; if (!grab.moved) { grab.moved = true; choose(r.id); } r.at = snapRoom(r, at.x + grab.off[0], at.z + grab.off[1], rooms(), yard()); if (roomFits(r, rooms(), yard())) grab.good = [...r.at]; const [cx, cz] = centreOf(r); plan.get(r.id)?.position.set(cx, PLAN_LIFT, cz); mark(); game.sceneChanged(); return true; }
  function dropGrab(e, tapped) { const g = grab; if (!g?.room) return false; grab = null; if (!g.moved) { if (tapped) choose(chosen === g.room.id ? null : g.room.id); return true; } if (!roomFits(g.room, rooms(), yard())) { g.room.at = g.good; const [cx, cz] = centreOf(g.room); plan.get(g.room.id)?.position.set(cx, PLAN_LIFT, cz); toast('Rooms cannot overlap, so it went back to the last free spot'); } game.rememberThis(g.before); game.yardMoved(); clear(house); clear(ground); house = ground = null; show(); game.saveSoon(); return true; }
  function choose(id) { if (chosen === id) return; chosen = id; mark(); game.drawBar(); game.refreshSheet(); game.sceneChanged(); }

  // ---------- windows and doors on the open sides ----------
  function tapHouse() { if (!game.outdoors() || game.mode() !== 'room' || tab === 'rooms') return false; const hit = game.ray.intersectObjects(targets(), false)[0]; if (!hit) return false; game.remember(); const { slot, now } = hit.object.userData, next = { window: 'door', door: 'none', none: 'window' }[now]; home().out.slots[slot] = next; changeHouse(); toast({ door: 'A door', none: 'Plain wall', window: 'A window' }[next]); return true; }
  function repaint() { drawHouse(); game.sceneChanged(); game.saveSoon(); }
  function changeHouse() { clear(house); clear(ground); house = ground = null; show(); game.saveSoon(); }
  function changeYard() { clear(ground); drawGround(); game.sceneChanged(); game.saveSoon(); }

  // ---------- panels ----------
  function open(which = tab) { tab = which; game.openSheet('lot', () => picked() && tab === 'rooms' ? picked().name : 'House and yard', t => { tab = t; return { rooms: roomsPanel, house: housePanel, yard: yardPanel }[t](); }, { strip: [[['rooms', 'Rooms'], ['house', 'House'], ['yard', 'Yard']], t => { tab = t; if (t !== 'rooms') chosen = null; show(); game.drawBar(); game.view(); }, which] }); show(); }
  function roomsPanel() {
    const r = picked(); if (!r) return [el('p', { textContent: 'Drag a room to move it. Tap a room, then drag its walls or push in its corners.' }), group('Add a room', chips(Object.entries(ROOM_TYPES).map(([k, [name]]) => [k, name]), null, addRoom))];
    return [group('Corners', el('div', { className: 'shapes' }, ...CORNERS.map(c => shapeButton(r, c, () => toggleCorner(r, c))))), group('Size', stepper('Width', r.w, v => step(r, 'w', v)), stepper('Depth', r.d, v => step(r, 'd', v)))];
  }
  function toggleCorner(r, corner) { const before = JSON.stringify(home()); r.cut ??= {}; if (r.cut[corner]) { const was = r.cut[corner]; delete r.cut[corner]; if (!roomFits(r, rooms(), yard())) { r.cut[corner] = was; toast('Another room is in that corner. Move it first.'); return; } } else r.cut[corner] = [Math.round(r.w * 3.5) / 10, Math.round(r.d * 3.5) / 10]; tidyCuts(r); finish(r, before, r.w, r.d); }
  function stepper(label, value, act) { return el('div', { className: 'steps' }, el('span', { textContent: `${label}: ${feet(value)} ft` }), el('button', { type: 'button', textContent: '−', label: `Make ${label.toLowerCase()} smaller`, onclick: () => act(-1) }), el('button', { type: 'button', textContent: '+', label: `Make ${label.toLowerCase()} bigger`, onclick: () => act(1) })); }
  function step(r, key, way) { const before = JSON.stringify(home()), [w, d] = [r.w, r.d], was = [...r.at], i = key === 'w' ? 0 : 1, size = clamp(Math.round((r[key] + way * .5) * 10) / 10, SMALLEST, LARGEST), change = size - r[key]; if (!change) { toast(way > 0 ? 'That is as big as a room gets' : 'That is as small as a room gets'); return; } r[key] = size; if (!roomFits(r, rooms(), yard())) { r.at[i] = Math.round((r.at[i] - change) * 100) / 100; if (!roomFits(r, rooms(), yard())) { r.at = was; r[key] = key === 'w' ? w : d; toast('No space that way. Move a room or make the lot bigger.'); return; } } tidyCuts(r); finish(r, before, w, d); }
  function addRoom(type) { if (rooms().length >= game.maxRooms) { toast('That is as many rooms as a house can hold'); return; } const before = JSON.stringify(home()), r = game.newRoom(type); rooms().push(r); placeNew(r); game.yardMoved(); game.rememberThis(before); house = clear(house) ?? null; ground = clear(ground) ?? null; chosen = r.id; game.ready(r).then(() => { drawRoom(r); show(); game.drawBar(); game.refreshSheet(); game.saveSoon(); toast(`${r.name} added`); }).catch(() => { home().rooms = rooms().filter(x => x !== r); chosen = null; refresh(); toast('That did not load. Check the connection and try again.'); }); }
  function placeNew(r) { while (!findPlace(r, rooms(), yard())) { yard().w += 2; yard().d += 2; if (yard().w > LOT_MAX + 6) { r.at = [-yard().w / 2 + 1, -yard().d / 2 + 1]; return; } } }
  function copyRoom() { const r = picked(); if (!r) return; if (rooms().length >= game.maxRooms) { toast('That is as many rooms as a house can hold'); return; } const before = JSON.stringify(home()), c = game.copyRoom(r); rooms().push(c); placeNew(c); game.yardMoved(); game.rememberThis(before); chosen = c.id; reset(); show(); game.drawBar(); game.refreshSheet(); game.saveSoon(); }
  function removeRoom() { const r = picked(); if (!r) return; if (rooms().length === 1) { toast('A house needs at least one room'); return; } game.remember(); home().rooms = rooms().filter(x => x !== r); chosen = null; reset(); show(); game.drawBar(); game.refreshSheet(); game.saveSoon(); toast('Room removed. Undo brings it back.'); }
  const bar = () => planning() && picked() ? [['goin', 'Go in', () => game.goRoom(rooms().indexOf(picked()))], ['copy', 'Copy', copyRoom], ['away', 'Remove', removeRoom], ['done', 'Done', () => choose(null)]] : null;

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

  return { show, reset, refresh, open, bar, choose, placeHandles, pressRoom, moveRoom, dropGrab, tapHouse, planning, changeYard, leave: () => { chosen = null; grab = null; handles.hidden = true; }, cancel: () => { if (grab?.room) { grab.room.at = JSON.parse(grab.before).rooms.find(r => r.id === grab.room.id).at; grab = null; drawPlan(); } }, tab: () => tab, get chosen() { return chosen; }, set chosen(id) { chosen = id; }, group: group3 };
}
