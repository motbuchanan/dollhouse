// Dollhouse: the game itself. Saving, the camera, picking things up, and every panel.
import * as T from './three-kit.js';
import { CATALOG, CATEGORIES, FOR_ROOM, CROPS, ITEMS, PACKS, SWATCHES } from './catalog.js';
import { FINISH, loadSurfaces, PAPER_NAMES, print, PRINT_NAMES, surface } from './surfaces.js';
import { ARCH, buildRoom, nextSize, FLOOR_NAMES, HEIGHT, LOWER_NAMES, removeRoom, THICK, WALL_NAMES } from './room.js';
import { buildMade, growPlant, madeParts, PART_KIND, plotsFor, SOIL } from './made.js';
import { makeHome, makeItem, settleHome, makeRoom, onWall, ROOM_TYPES, STYLES } from './homes.js';
import { BOTTOMS, EYES, FABRICS, HAIR, HAIRS, LAYERS, loadPeople, newPerson, SHOES, SKINS, SLIDERS, TOPS } from './person.js';
import { Life, TRAITS } from './life.js';
import { Painter, TIMES } from './painter.js';
import { $, button, chips, el, group, icon, keepWheelColor, shapeButton, swatches, toast } from './page.js';
import { clearOfCuts, CORNERS, insideRoom, lotStrips, placeRooms, roomFits, runAt, runs, WALL, findPlace, insideHouse, flipCorner, goodShape, lotRects, rectsOf, setLotShape, stretchBox } from './plan.js';
import { ontoFloor, placeFitting, refitContents, seatOnWall } from './contents.js';
import { makeLot } from './lot.js';
import { arrows, exactRow, feetInches, holdButton, stepChoice, stepSize } from './tune.js';
import { askFullScreen, lockPage } from './lockscreen.js';
import { lineUp, makeGuides, spaceAround } from './guides.js';
import { makeFeedback } from './feedback.js';

const SAVE_KEY = 'dollhouse_home_v1', UNDO_STEPS = 40, MAX_ITEMS = 120, MAX_HOMES = 12, MAX_ROOMS = 12, MAX_PEOPLE = 4;
const TAP_SLOP = 9, TAP_MS = 450, NEAREST = 1.2, FARTHEST = 32, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const query = new URLSearchParams(location.search), clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), copyOf = v => JSON.parse(JSON.stringify(v)), newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ==================== SAVING ====================
let store = null, home = null, canSave = true, mode = 'live', selected = null, touched = false; const undoStack = [], redoStack = [];
const room = () => home.room < 0 ? home.yard : home.rooms[home.room], outdoors = () => home.room < 0, spaces = h => [...h.rooms, h.yard];
const starter = () => makeHome('Fern\'s cottage', 'cottage', newPerson());
function loadStore() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s?.homes?.length) { s.homes = s.homes.filter(h => h.rooms?.length && h.people); s.homes.forEach(settleHome); if (s.homes.length) return s; } } catch { canSave = storageWorks(); }
  try { const old = localStorage.getItem(SAVE_KEY); if (old) localStorage.setItem(SAVE_KEY + '_backup', old); } catch { /* nothing to keep */ }
  const h = starter(); return { homes: [h], current: h.id, seen: {} };
}
function storageWorks() { try { localStorage.setItem('dollhouse_test', '1'); localStorage.removeItem('dollhouse_test'); return true; } catch { return false; } }
function saveNow() { clearTimeout(saveSoon.timer); if (!store) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(store)); canSave = true; } catch { if (canSave) toast('This phone is not letting the game save. Keep a copy from the menu.'); canSave = false; } }
function saveSoon() { clearTimeout(saveSoon.timer); saveSoon.timer = setTimeout(saveNow, 400); }
function remember() { rememberThis(JSON.stringify(home)); }
function rememberThis(before) { undoStack.push(before); if (undoStack.length > UNDO_STEPS) undoStack.shift(); redoStack.length = 0; showUndo(); }
function showUndo() { $('undo').disabled = !undoStack.length; $('redo').hidden = !redoStack.length; }
const undo = () => goBack(undoStack, redoStack), redo = () => goBack(redoStack, undoStack);
// Swaps the home for an earlier or later copy of itself. Plants keep growing and picked food stays picked.
async function goBack(from, to) {
  const at = home.room, last = from.pop(); if (!last) return; to.push(JSON.stringify(home)); showUndo(); const back = JSON.parse(last); back.basket = home.basket; for (const r of spaces(back)) for (const i of r.items) if (i.crop) { const now = spaces(home).flatMap(x => x.items).find(x => x.id === i.id); if (now?.crop === i.crop) i.since = now.since; }
  store.homes[store.homes.indexOf(home)] = back; home = back; paint.open = redress.open = tryLook.open = false; const kept = selected; select(null); saveSoon(); await showHome((home.room < 0) !== (at < 0));
  if (pieces.has(kept)) select(kept); if (['plant', 'ask', 'offer', 'newroom'].includes(sheet) || (['colors', 'tune'].includes(sheet) && !picked())) closeSheet(true); else refreshSheet(); if ((home.room < 0) !== (at < 0)) setMode(mode); if ((home.room < 0) !== (at < 0)) freshView(); drawBar();
}

// ==================== THE VIEW ====================
const canvas = document.querySelector('canvas'), scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, .1, 160), loader = new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder), ray = new T.Raycaster(), pointer = new T.Vector2();
let renderer, painter, life, lot, shell, sizes, lamps, view = { x: 0, y: .5, z: 0, turn: .68, tilt: .56, far: 14 }, goal = null, refit = false; const pieces = new Map(), itemGroup = new T.Group(), packs = {}, materials = new Map();
const wholeRoom = () => outdoors() ? wholeLot() : wholeInside();
// From above for the floor plan, from the front corner for the house itself.
function wholeLot() {
  view.turn = Math.atan2(Math.sin(view.turn), Math.cos(view.turn));      // so the camera never spins the long way round
  const all = home.rooms.flatMap(r => lotStrips(r)), x0 = Math.min(...all.map(s => s.x0)), x1 = Math.max(...all.map(s => s.x1)), z0 = Math.min(...all.map(s => s.z0)), z1 = Math.max(...all.map(s => s.z1)), a = camera.aspect, fov = 2 * Math.tan(camera.fov * Math.PI / 360), top = coveredTop(), x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  if (lot.planning()) return { x, y: 0, z: z - (z1 - z0) * top * .3, turn: 0, tilt: 1.18, far: Math.max((x1 - x0 + 4) / (fov * a), (z1 - z0 + 3) / (fov * (1 - top))) }; const span = Math.hypot(x1 - x0, z1 - z0) + 2.6; return { x, y: 1.3, z: z + 1, turn: .6, tilt: .34, far: Math.max(span * .86 / (fov * a), span * .62 / (fov * (1 - top))) };
}
const wholeInside = () => { const { w, d } = room(), a = camera.aspect, span = (w + d) / 2 + .9; return { x: .08, y: a < 1 ? .45 : .7, z: .05, turn: .7, tilt: .57, far: Math.max(span * 2.35, span * 2.3 / a) * 2 * LENS / spanNow() }; };
const TOP_BUTTONS = 64, LENS = Math.tan(13 * Math.PI / 180);        // px kept clear under the top buttons; half the view height per metre on a whole screen
// A panel covers part of the picture without shrinking it, so the lens narrows as the picture gets shorter.
const spanNow = () => 2 * Math.tan(camera.fov * Math.PI / 360);
const coveredTop = () => Math.min(.4, TOP_BUTTONS / Math.max(120, $('stage').clientHeight));
function closeUp(p) { const g = p.body.group.position, tall = p.body.high * p.body.group.scale.y, top = coveredTop(), span = Math.max(tall * 1.14 / (1 - top), tall * .6 / camera.aspect); return { x: g.x, y: tall * 1.03 + span * (top - .5), z: g.z, turn: p.body.group.rotation.y + .12, tilt: .05, far: span / spanNow() }; }
function faceView(p) { const g = p.body.group.position, tall = p.body.high * p.body.group.scale.y, top = coveredTop(), span = Math.max(.42 / (1 - top), .42 / camera.aspect); return { x: g.x, y: tall * .925 + span * top / 2, z: g.z, turn: p.body.group.rotation.y + .2, tilt: .04, far: span / spanNow() }; }
function aimCamera() { const flat = Math.cos(view.tilt), f = view.far; camera.position.set(view.x + f * Math.sin(view.turn) * flat, view.y + f * Math.sin(view.tilt), view.z + f * Math.cos(view.turn) * flat); camera.lookAt(view.x, view.y, view.z); camera.updateMatrixWorld(); hideNearWalls(); painter.moved(); lot?.placeHandles(); placeSpin(); aimArrows(); drawGuides(); }
// Walls between the camera and the room disappear, so she can walk the view all the way around.
const unseen = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const wallHidden = (side, at) => side === 'back' ? camera.position.z < at : camera.position.x < at;
function hideNearWalls() {
  if (!shell || outdoors()) return; let changed = false;
  shell.traverse(g => { const walls = g.userData.walls; if (!walls) return; const hide = walls.some(([side, at]) => wallHidden(side, at)); if (Boolean(g.userData.hidden) === hide) return; g.userData.hidden = hide; changed = true; g.traverse(m => { if (!m.isMesh) return; if (hide) { m.userData.look = m.material; m.material = unseen; } else m.material = m.userData.look; }); });
  for (const p of pieces.values()) if (p.item.wall) p.object.visible = !wallHidden(p.item.wall, runAt(room(), p.item.wall, p.item.u).at); if (changed) drawMark();
}
// Puts the real materials back before a room is thrown away.
function showAllWalls() { shell?.traverse(m => { if (m.userData.look) { m.material = m.userData.look; m.userData.look = null; } }); }

// ---------- jumping to a person and staying with them ----------
const FOLLOW_SPEED = 7, FOLLOW_HEIGHT = 3.9, SLIDE_AWAY = 46;      // how fast the view catches up; metres of picture around a person; px of two-finger slide that lets go
let follow = null;
const followed = () => follow === null || mode !== 'live' ? null : life.people[follow] ?? null;
function jumpTo(i) { if (follow === i) { stopFollow(); return; } follow = i; goal = { far: Math.min(view.far, FOLLOW_HEIGHT / spanNow()) }; drawPeopleButtons(); }
function stopFollow() { if (follow === null) return; follow = null; drawPeopleButtons(); }
// Moves the middle of the view onto the person. The angle and the distance stay hers to change.
function track(dt) {
  const p = followed(); if (!p) return; const g = p.body.group, part = CALM ? 1 : 1 - Math.exp(-dt * FOLLOW_SPEED), to = { x: g.position.x, y: g.position.y + (p.body.lying > .5 ? .6 : p.body.high * g.scale.y * .58), z: g.position.z }; let far = 0;
  for (const k in to) { const gap = to[k] - view[k]; view[k] += gap * part; far = Math.max(far, Math.abs(gap)); } if (far > .001) aimCamera();
}
function drawPeopleButtons() { const box = $('who'); box.hidden = mode !== 'live' || Boolean(sheet); if (!box.hidden) box.replaceChildren(...home.people.map((p, i) => el('button', { type: 'button', pressed: follow === i, label: follow === i ? `Stop following ${p.name}` : `Go to ${p.name} and follow`, onclick: () => jumpTo(i) }, icon('people'), el('span', { textContent: p.name })))); }

// ---------- the view buttons ----------
// People and the floor plan have views of their own. Everywhere else the view stays exactly where she left it.
let above = false, sideView = null, viewKind = 'free', freeView = null, locked = false;
const kindNow = () => mode === 'people' ? 'people' : lot.planning() ? 'plan' : 'free', viewFor = kind => kind === 'people' ? personView() : kind === 'plan' ? wholeLot() : freeView ?? wholeRoom();
function settleView() { const kind = kindNow(); if (kind === viewKind) return; if (viewKind === 'free') freeView = { ...view, ...goal }; viewKind = kind; goal = viewFor(kind); if (kind === 'free') above = goal.tilt > 1.2; }
function freshView() { freeView = null; viewKind = kindNow(); above = false; follow = null; view = viewFor(viewKind); goal = null; aimCamera(); drawViews(); }
function toScreen(x, y, z) { const v = new T.Vector3(x, y, z).project(camera), b = $('stage'); return [(v.x + 1) / 2 * b.clientWidth, (1 - v.y) / 2 * b.clientHeight]; }
const pixelSize = () => view.far * spanNow() / Math.max(1, $('stage').clientHeight), LOOK_DOWN = 1.5;
// Looks down on the same spot from the same distance, and back again.
function toggleAbove() { above = !above; if (above) sideView = { turn: view.turn, tilt: view.tilt }; goal = above ? { turn: 0, tilt: LOOK_DOWN } : sideView ?? { turn: .7, tilt: .57 }; drawViews(); }
function seeAll() { stopFollow(); goal = wholeRoom(); if (!above) return; const { w, d } = room(), top = coveredTop(); Object.assign(goal, { turn: 0, tilt: LOOK_DOWN, far: Math.max((w + 1.2) / (spanNow() * camera.aspect), (d + 1.2) / (spanNow() * (1 - top))) }); }
// Slides the view, without zooming, when a panel or the edge hides the picked piece.
function keepInSight(p) { if (!p) return; const o = p.object.position, y = o.y + p.half.y, [sx, sy] = toScreen(o.x, y, o.z), b = $('stage'); if (sx > 40 && sx < b.clientWidth - 64 && sy > TOP_BUTTONS && sy < b.clientHeight - 34) return; goal = { x: o.x, y: Math.min(y, 1.9), z: o.z }; }
// Full picture: the buttons go away and touches only move the camera, so nothing can be moved by mistake.
function lockView(on) { if (on === locked) return; if (on) { closeSheet(true); setMode('live'); } locked = on; document.body.classList.toggle('locked', on); askFullScreen(on); fitScreen(); drawViews(); if (on) toast('Only the camera moves now. Tap the lit button to go back.'); }
function drawViews() {
  $('views').hidden = mode === 'people' || lot?.planning(); $('above').setAttribute('aria-pressed', above); $('above').setAttribute('aria-label', above ? 'Look from the side' : 'Look from above'); $('above').replaceChildren(icon(above ? 'angle' : 'above')); $('house').replaceChildren(icon(outdoors() ? 'goin' : 'home')); $('house').setAttribute('aria-label', outdoors() ? 'Go back inside' : 'See the whole house'); $('full').setAttribute('aria-pressed', locked); $('full').setAttribute('aria-label', locked ? 'Show the buttons again' : 'Full screen, camera only'); drawPeopleButtons();
}
let lastRoom = 0; function toggleHouse() { if (outdoors()) goRoom(Math.min(lastRoom, home.rooms.length - 1)); else goRoom(-1); }
function listenViews() { $('fit').append(icon('fit')); $('fit').onclick = seeAll; $('above').onclick = toggleAbove; $('house').onclick = toggleHouse; $('full').append(icon('full')); $('full').onclick = () => lockView(!locked); drawViews(); }
const GLIDE_SPEED = 9, shortWay = a => Math.atan2(Math.sin(a), Math.cos(a));
function glide(dt) { if (!goal) return; const part = CALM ? 1 : 1 - Math.exp(-dt * GLIDE_SPEED); let left = 0; for (const k in goal) { const gap = k === 'turn' ? shortWay(goal[k] - view[k]) : goal[k] - view[k]; view[k] += gap * part; left = Math.max(left, Math.abs(gap)); } if (left < .003) goal = null; aimCamera(); }
let screenTall = 0;
function fitScreen() {
  const box = $('stage').getBoundingClientRect(); if (!box.width || !box.height) return; if (screenTall && screenTall !== innerHeight) for (const v of [view, goal, freeView]) if (v?.far) v.far *= innerHeight / screenTall;      // things keep their size when the phone turns
  screenTall = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, painter.sharpness)); renderer.setSize(box.width, box.height); camera.aspect = box.width / box.height; camera.fov = Math.atan(LENS * box.height / innerHeight) * 360 / Math.PI; camera.updateProjectionMatrix(); painter.resize(); aimCamera();
}

// ==================== THE ROOM ====================
const FACING = { back: 0, left: Math.PI / 2 };
function sizeOf(item) {      // half width and depth, full height, and how the model sits around its middle
  const s = (item.s ?? 1) * (CATALOG.get(item.k).scale ?? 1), f = sizes[item.k]; if (!f) return { half: new T.Vector3(.2, .2, .2), low: new T.Vector3(), mid: new T.Vector3() };
  return { half: new T.Vector3((f.hi[0] - f.lo[0]) / 2 * s, (f.hi[1] - f.lo[1]) / 2 * s, (f.hi[2] - f.lo[2]) / 2 * s), low: new T.Vector3(...f.lo).multiplyScalar(s), mid: new T.Vector3((f.hi[0] + f.lo[0]) / 2 * s, 0, (f.hi[2] + f.lo[2]) / 2 * s) };
}
function openings() { const o = { back: [], left: [] }; for (const i of room().items) { const info = CATALOG.get(i.k); if (!['window', 'door'].includes(info.kind) || info.hung) continue; const { half } = sizeOf(i), u = i.u, trim = .03; o[i.wall].push([u - half.x + trim, u + half.x - trim, info.kind === 'door' ? 0 : i.y + trim, i.y + half.y * 2 - trim, info.kind === 'door' && !/french|dutch|panel/.test(i.k)]); } return o; }
function showShell() {
  showAllWalls(); if (shell) removeRoom(shell); shell = null; const r = room(); if (outdoors()) { lot.show(); painter.setReach(Math.hypot(r.w, r.d) / 2 + .6); return; } lot.show(); shell = buildRoom(r.look, r, openings()); scene.add(shell); colorOutside(); hideNearWalls(); painter.setReach(Math.hypot(r.w, r.d) / 2 + .9);
}
function colorOutside() { shell?.traverse(o => { const m = o.isMesh && (o.userData.look ?? o.material); if (m && m.name === 'outside') m.color.set(painter.time.out).multiplyScalar(painter.time === TIMES.night ? 1 : 1.35); }); }
function materialFor(name, item) {
  const to = item.t?.[name], p = item.p?.[name], key = `${name}|${to}|${p}`; if (materials.has(key)) return materials.get(key); const m = surface(name, to); if (p && p !== 'plain') { m.map = print(p, 3, '#ffffff', to ?? FINISH[name]?.c ?? '#888888'); m.color.set('#ffffff'); } materials.set(key, m); return m;
}
function buildObject(item) {
  const info = CATALOG.get(item.k); let o; if (info.pack) { const source = packs[info.pack]?.getObjectByName(item.k); if (!source) return new T.Group(); o = source.clone(); o.traverse(m => { if (!m.isMesh) return; const name = m.material.name; m.userData.part = name; m.material = materialFor(name, item); m.castShadow = !m.material.transparent && info.kind !== 'rug'; m.receiveShadow = true; if (lamps[item.k]?.e.includes(name)) { m.material = m.material.clone(); m.material.emissive.set('#ffd9a0'); m.userData.glow = true; } }); }
  else { o = buildMade(item.k, item.t); if (info.crops) { const bed = new T.Group(); bed.name = 'crop'; o.add(bed); } }
  const holder = new T.Group(); holder.add(o); o.scale.setScalar((item.s ?? 1) * (info.scale ?? 1)); if (item.crop) plantCrop(holder, item); return holder;
}
function placeObject(p) { placeIn(p, room()); }
function placeIn(p, r) {
  const { item, object, info } = p, { half, low } = sizeOf(item); p.half = half;
  if (item.wall) { const sunk = ['window', 'door'].includes(info.kind) && !info.hung, out = sunk ? -.09 : -low.z + .012 + (isRough(r, item.wall) ? .045 : 0), at = runAt(r, item.wall, item.u).at; object.rotation.y = FACING[item.wall]; if (item.wall === 'back') object.position.set(item.u, item.y, at + out); else object.position.set(at + out, item.y, item.u); }
  else { object.rotation.y = item.r * Math.PI / 180; object.position.set(item.x, info.kind === 'ceiling' ? HEIGHT - half.y * 2 : item.y ?? 0, item.z); if (info.kind === 'rug') object.position.y = .002; } object.updateMatrixWorld(true);
}
const isRough = (r, wall) => { const l = r.look, f = wall === 'back' ? l.accent ?? l.wall : l.wall; return ['brick', 'stone', 'panel', 'boards', 'shiplap'].includes(f?.kind); };
function addPiece(item) { const info = CATALOG.get(item.k); if (!info) return null; const p = { item, info, object: buildObject(item) }; p.object.userData.id = item.id; pieces.set(item.id, p); itemGroup.add(p.object); placeObject(p); if (item.wall && !outdoors()) p.object.visible = !wallHidden(item.wall, runAt(room(), item.wall, item.u).at); return p; }
function dropPiece(p) { p.object.removeFromParent(); if (!p.info.pack) p.object.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); if (o.isInstancedMesh) o.dispose(); } }); pieces.delete(p.item.id); }
function rebuildPiece(p) { dropPiece(p); const fresh = addPiece(p.item); lightLamps(); painter.sceneChanged(); return fresh; }
function lightLamps() {
  const spots = []; for (const p of pieces.values()) { const l = lamps[p.item.k]; if (!l) continue; p.object.traverse(m => { if (m.userData.glow) m.material.emissiveIntensity = .15 + 1.1 * painter.time.lamps; }); const at = new T.Vector3(...l.p[0]).divideScalar(1000).multiplyScalar(p.item.s ?? 1); if (p.info.kind === 'ceiling') at.y -= .08; at.y += .05; spots.push({ at: p.object.localToWorld(at), color: l.k > 3400 ? '#ffe3c0' : '#ffc07a', power: p.info.kind === 'ceiling' ? 3.2 : p.info.kind === 'floor' ? 2.6 : 1.5 }); }
  for (const p of pieces.values()) if (p.info.fire) { const lit = painter.time.lamps > .5; p.object.traverse(m => { if (m.name === 'fire') m.material.opacity = lit ? 1 : .8; }); if (lit) spots.push({ at: p.object.localToWorld(new T.Vector3(0, .35, .75)), color: '#ff8a3c', power: 2.2 }); } painter.setLamps(spots.sort((a, b) => b.power - a.power));
}
const loadingPacks = {};
function loadPack(p) { return loadingPacks[p] ??= loader.loadAsync(`pack-${p}.glb`).then(g => { g.scene.updateMatrixWorld(true); packs[p] = g.scene; }).catch(e => { delete loadingPacks[p]; throw e; }); }
async function needPacks(items) { const want = new Set(items.map(i => CATALOG.get(i.k)?.pack).filter(p => p && !packs[p])); await Promise.all([...want].map(loadPack)); }
function nameRoom() { $('where').firstChild.textContent = room().name; }
async function showHome(moveCamera) {
  const r = room(), mine = showHome.turn = (showHome.turn ?? 0) + 1; r.items = r.items.filter(i => CATALOG.has(i.k) && !(outdoors() && i.wall)); await needPacks(r.items); if (mine !== showHome.turn) return; for (const p of [...pieces.values()]) dropPiece(p); painter.setTime(home.time); lot.reset(); clearYard(); showShell(); for (const i of r.items) addPiece(i); lightLamps(); nameRoom();
  if (life.shown !== home.people || life.count !== home.people.length || moveCamera) { life.setPeople(home.people); life.shown = home.people; life.count = home.people.length; } else life.settle(); drawViews(); if (moveCamera) freshView(); painter.sceneChanged();
}

// ==================== GROWING FOOD ====================
const STAGES = 3, stageOf = i => { if (!i.crop) return 0; return clamp(Math.floor((Date.now() - (i.since || 0)) / (CROPS[i.crop].minutes * 60000) * STAGES), 0, STAGES); };
function plantCrop(holder, item) { const bed = holder.getObjectByName('crop'); if (!bed) return; for (const c of [...bed.children]) { c.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); bed.remove(c); } if (!item.crop) return; const stage = stageOf(item); holder.userData.stage = stage; plotsFor(item.k, item.crop).forEach(([x, z], i) => { const p = growPlant(item.crop, stage, i + 1); p.position.set(x, SOIL[item.k], z); p.rotation.y = i * 1.7; bed.add(p); }); }
function growAll() { let grew = false; for (const p of pieces.values()) if (p.item.crop && stageOf(p.item) !== p.object.userData.stage) { plantCrop(p.object, p.item); grew = true; } if (grew) painter.sceneChanged(); }
function pickCrop(item, who) { if (!item.crop || stageOf(item) < STAGES) return false; const n = plotsFor(item.k, item.crop).length * 2; home.basket[item.crop] = (home.basket[item.crop] ?? 0) + n; item.since = Date.now(); const p = pieces.get(item.id); if (p) plantCrop(p.object, item); toast(`${who ? who + ' picked' : 'Picked'} ${n} ${CROPS[item.crop].name.toLowerCase()}`); painter.sceneChanged(); saveSoon(); if (sheet === 'plant') refreshSheet(); return true; }
function useFood(who) { const [crop] = Object.entries(home.basket).sort((a, b) => b[1] - a[1])[0] ?? []; if (!crop || !home.basket[crop]) return; home.basket[crop] = Math.max(0, home.basket[crop] - 2); toast(`${who} is cooking with ${CROPS[crop].name.toLowerCase()} from the garden`); saveSoon(); }

// ==================== PICKING THINGS UP ====================
const mark = new T.Group(); let press = null; const fingers = new Map();
function drawMark() {
  mark.clear(); const p = selected && pieces.get(selected); if (!p) return; const { item } = p, h = p.half, pad = .04, flat = item.wall ? [h.x + pad, h.y + pad] : [h.x + pad, h.z + pad], s = new T.Shape(), r = .05, [a, b] = flat; s.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b).lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b);
  const inner = s.getPoints(6), hole = new T.Path(inner.map(q => new T.Vector2(q.x * (1 - .022 / a), q.y * (1 - .022 / b)))); s.holes.push(hole); const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide, depthTest: false, transparent: true, opacity: .95 })); m.renderOrder = 9; if (item.wall) { m.position.set(0, h.y, .05); } else { m.rotation.x = -Math.PI / 2; m.position.y = .015; } mark.add(m); mark.position.copy(p.object.position); mark.rotation.copy(p.object.rotation);
}
function select(id) { selected = id; drawMark(); drawBar(); placeSpin(); drawGuides(); painter?.sceneChanged(); }
function aim(e) { const b = canvas.getBoundingClientRect(); pointer.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(pointer, camera); }
function pieceUnder(e) { aim(e); const hits = ray.intersectObjects(itemGroup.children.filter(o => o.visible), true); for (const h of hits) { let o = h.object; while (o && !o.userData.id) o = o.parent; if (o) { const p = pieces.get(o.userData.id); if (p.info.kind === 'rug') { const better = hits.map(x => { let q = x.object; while (q && !q.userData.id) q = q.parent; return q && pieces.get(q.userData.id); }).find(q => q && q.info.kind !== 'rug'); return { piece: better ?? p, point: h.point }; } return { piece: p, point: h.point }; } } return null; }
function personUnder() { const box = new T.Box3(), at = new T.Vector3(); let best = null, near = 1e9; for (const p of life.people) { const g = p.body.group, s = g.scale.x, y = p.body.lying > .5 ? .5 : p.body.high * s; box.min.set(g.position.x - .26, 0, g.position.z - .26); box.max.set(g.position.x + .26, y, g.position.z + .26); if (ray.ray.intersectBox(box, at)) { const d = at.distanceTo(ray.ray.origin); if (d < near) { near = d; best = p; } } } return best && { person: best, near }; }
const riders = p => { const inv = p.object.matrixWorld.clone().invert(), v = new T.Vector3(); return [...pieces.values()].filter(q => q !== p && q.info.kind === 'small' && (q.item.y ?? 0) > .08 && (v.copy(q.object.position).applyMatrix4(inv), Math.abs(v.x) < p.half.x + .02 && Math.abs(v.z) < p.half.z + .02 && v.y > -.03 && v.y < p.half.y * 2 + .08)); };
function startPress(e) {
  touched = true; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); goal = null; if (fingers.size === 2) { pair = pairStart = fingerPair(); const p = press; press = null; if (p?.drag) endDrag(p); placeSpin(); lot.cancel(); return; } if (fingers.size > 2) return;
  press = { x: e.clientX, y: e.clientY, at: performance.now(), moved: false, lot: !locked && lot.pressRoom(e) }; if (press.lot || mode === 'live' || mode === 'people') return; const hit = pieceUnder(e); if (selected && (hit?.piece.item.id === selected || nearMark(e))) { press.grab = hit?.piece.item.id === selected ? hit.point : null; press.mine = true; } else if (mode === 'furnish' && hit && easyToMove(hit.piece)) { press.grab = hit.point; press.mine = true; press.pick = hit.piece.item.id; }
}
// Anything loose moves with one drag. Rugs, windows and built-in pieces have to be picked first, so they stay put while she looks around.
const easyToMove = p => !['rug', 'window', 'door'].includes(p.info.kind) && !['build', 'kitchen'].includes(p.info.cat);
function nearMark(e) { const p = pieces.get(selected); if (!p) return false; const v = p.object.position.clone().setY(p.object.position.y + p.half.y).project(camera), b = canvas.getBoundingClientRect(); return Math.hypot((v.x + 1) / 2 * b.width + b.left - e.clientX, (1 - v.y) / 2 * b.height + b.top - e.clientY) < 34; }
let pair = null, pairStart = null;
const fingerPair = () => { const [a, b] = [...fingers.values()]; return { gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
const spotUnder = q => { aim({ clientX: q.x, clientY: q.y }); const at = onLevel(view.y); return at && at.clone(); };
function holdNear() { const { w, d } = room(); view.x = clamp(view.x, -w / 2, w / 2); view.z = clamp(view.z, -d / 2, d / 2); view.y = clamp(view.y, 0, 2.2); }
// Slides the view so the spot that was under one place on the screen ends up under another.
function slideView(from, to) {
  const before = view.tilt > .3 && spotUnder(from), after = before && spotUnder(to); if (after) { view.x += before.x - after.x; view.z += before.z - after.z; }
  else { const s = pixelSize(), dx = to.x - from.x; view.x -= dx * s * Math.cos(view.turn); view.z += dx * s * Math.sin(view.turn); view.y += (to.y - from.y) * s; } holdNear(); aimCamera();
}
// Two fingers: apart or together to zoom, slide to move. What is between the fingers stays between them.
function moveTwo() {
  if (!pair) return; const now = fingerPair(), was = pair; pair = now; if (followed()) { const away = Math.hypot(now.x - pairStart.x, now.y - pairStart.y); if (away > SLIDE_AWAY && away > Math.abs(now.gap - pairStart.gap)) stopFollow(); }
  const free = !followed(), hold = free && view.tilt > .3 ? spotUnder(was) : null; view.far = clamp(view.far * was.gap / now.gap, NEAREST, Math.max(farthest(), view.far)); aimCamera(); if (!free) return;
  const after = hold && spotUnder(now); if (after) { view.x += hold.x - after.x; view.z += hold.z - after.z; holdNear(); aimCamera(); } else slideView(was, now);
}
// One finger: turns the view, or slides it over the floor plan.
function moveOne(dx, dy, e) {
  if (lot.planning()) { slideView({ x: e.clientX - dx, y: e.clientY - dy }, { x: e.clientX, y: e.clientY }); return; }
  view.turn = shortWay(view.turn - dx * .007); view.tilt = clamp(view.tilt + dy * .005, .03, LOOK_DOWN); if (above && view.tilt < 1.2) { above = false; drawViews(); } aimCamera();
}
function movePress(e) {
  const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
  if (fingers.size === 2) { moveTwo(); return; }
  if (!press) return; if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < TAP_SLOP) return; if (!press.moved) { press.moved = true; if (press.mine) { if (press.pick) select(press.pick); startDrag(e); } }
  if (press.lot) { lot.moveRoom(e); return; }
  if (press.drag) dragTo(e); else moveOne(dx, dy, e);
}
function endPress(e) { fingers.delete(e.pointerId); pair = pairStart = fingers.size === 2 ? fingerPair() : null; if (!press) return; const p = press; press = null; if (p.lot) { if (e.type === 'pointercancel') lot.cancel(); else lot.dropGrab(e, !p.moved && performance.now() - p.at < TAP_MS); return; } if (p.drag) { endDrag(p); return; } if (!locked && !p.moved && performance.now() - p.at < TAP_MS && e.type === 'pointerup') tapAt(e); }
function tapAt(e) {
  const hit = pieceUnder(e), who = personUnder(); if (mode === 'live') { if (who && (!hit || who.near < hit.point.distanceTo(ray.ray.origin) + .3)) { openAsk(who.person); return; } if (hit?.piece.item.crop && stageOf(hit.piece.item) === STAGES) { pickCrop(hit.piece.item); return; } if (hit?.piece.info.crops) { openPlant(hit.piece); return; } if (hit) offerFor(hit.piece); else if (outdoors() && lot.hitsHouse()) openRooms(); else closeSheet(); return; }
  if (mode === 'people') { if (who) { const i = life.people.indexOf(who.person); if (i !== personIndex) { personIndex = i; refreshSheet(); goal = personView(); } } return; } if (outdoors() && mode === 'room') { if (lot.planning()) { if (!lot.drawing()) lot.choose(null); } else lot.tapHouse(); return; } if (hit) { if (mode !== 'furnish') setMode('furnish', true); select(hit.piece.item.id); if (sheet === 'colors') openColors(); else if (sheet === 'tune') openTune(); else if (['plant', 'catalog', 'yardcatalog', 'sections'].includes(sheet)) closeSheet(true); } else { select(null); if (['colors', 'tune'].includes(sheet)) closeSheet(true); }
}
// ---------- dragging ----------
const plane = new T.Plane(), spot = new T.Vector3();
function onLevel(y) { plane.setComponents(0, 1, 0, -y); return ray.ray.intersectPlane(plane, spot); }
function startDrag(e) {
  const p = pieces.get(selected); if (!p) return; remember(); aim({ clientX: press.x, clientY: press.y }); if (p.info.kind === 'small') { const b = canvas.getBoundingClientRect(), [sx, sy] = toScreen(p.object.position.x, p.object.position.y, p.object.position.z); press.shift = [sx + b.left - press.x, sy + b.top - press.y]; } const { item, info } = p; press.drag = p; press.before = copyOf(item); const level = item.wall ? 0 : info.kind === 'ceiling' ? p.object.position.y : (press.grab?.y ?? p.object.position.y); press.level = level; const at = item.wall ? null : onLevel(level); press.off = at ? new T.Vector3(item.x - at.x, 0, item.z - at.z) : null;
  if (item.wall) { const w = underWall(); press.wallOff = w && w.wall === item.wall ? [item.u - w.u, item.y - w.y] : [0, -p.half.y]; } press.riders = item.wall || info.kind === 'small' ? [] : riders(p).map(q => ({ q, dx: q.item.x - item.x, dz: q.item.z - item.z }));
}
// The stretch of wall under the finger: the closest one it falls on, or else the one it just misses.
function underWall() {
  const found = []; for (const wall of ['back', 'left']) for (const run of runs(room(), wall).filter(r => !r.low && !wallHidden(wall, r.at))) { if (wall === 'back') plane.setComponents(0, 0, 1, -run.at); else plane.setComponents(1, 0, 0, -run.at); const h = ray.ray.intersectPlane(plane, new T.Vector3()); if (!h) continue; const u = wall === 'back' ? h.x : h.z; found.push({ wall, u, y: h.y, out: Math.max(0, run.from - u, u - run.to), far: h.distanceTo(ray.ray.origin) }); }
  return found.sort((a, b) => a.out - b.out || a.far - b.far)[0] ?? null;
}
function dragTo(e) {
  const [sx, sy] = press.shift ?? [0, 0]; aim({ clientX: e.clientX + sx, clientY: e.clientY + sy }); press.lined = null; const p = press.drag, { item, info } = p; if (item.wall) dragOnWall(p); else if (info.kind === 'small') dragSmall(p); else { const at = onLevel(press.level); if (at) { press.off ??= new T.Vector3(item.x - at.x, 0, item.z - at.z); item.x = at.x + press.off.x; item.z = at.z + press.off.z; keepInside(p); snapPiece(p); } } if (item.wall) snapOnWall(p); placeObject(p); for (const { q, dx, dz } of press.riders) { q.item.x = item.x + dx; q.item.z = item.z + dz; placeObject(q); } drawMark(); placeSpin(); drawGuides(); painter.sceneChanged();
}
function reachOf(p) { const a = p.item.r * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return [p.half.x * c + p.half.z * s, p.half.x * s + p.half.z * c]; }
function keepInside(p) { holdInRectangle(p); if (['rug', 'ceiling'].includes(p.info.kind)) return; const [rx, rz] = p.info.trunk ? [p.info.trunk, p.info.trunk] : reachOf(p); if (outdoors()) clearOfHouse(p.item, rx, rz); else if (room().shape) ontoFloor(room(), p.item, { sizeOf }); }
// Moves something in the yard to the nearest free ground beside the house, if it is standing in the house.
function clearOfHouse(item, rx, rz) {
  const walls = home.rooms.flatMap(r => lotStrips(r, WALL + .02)), hit = (x, z) => walls.some(s => x + rx > s.x0 && x - rx < s.x1 && z + rz > s.z0 && z - rz < s.z1); if (!hit(item.x, item.z)) return;
  const W = home.yard.w / 2 - .1, D = home.yard.d / 2 - .1, xs = [item.x, ...walls.flatMap(s => [s.x0 - rx, s.x1 + rx])], zs = [item.z, ...walls.flatMap(s => [s.z0 - rz, s.z1 + rz])]; let best = null, least = 1e9;
  for (const x of xs) for (const z of zs) { const far = Math.hypot(x - item.x, z - item.z); if (far < least && Math.abs(x) <= W && Math.abs(z) <= D && !hit(x, z)) { least = far; best = [x, z]; } } if (best) [item.x, item.z] = best;
}
// After the house moves or grows, whatever it now stands on is pushed out beside it.
function clearYard() {
  for (const i of home.yard.items) { const info = CATALOG.get(i.k); if (!info || i.wall || ['rug', 'ceiling'].includes(info.kind)) continue; const { half } = sizeOf(i), [rx, rz] = info.trunk ? [info.trunk, info.trunk] : reachOf({ item: i, half }); clearOfHouse(i, rx, rz); }
}
function yardMoved() { clearYard(); if (!outdoors()) return; for (const p of pieces.values()) placeObject(p); life.settle(); }
let exact = false;      // true while the exact buttons are at work, so the pull toward the walls is off
function exactly(act) { exact = true; try { return act(); } finally { exact = false; } }
function holdInRectangle(p) { const { item, info } = p, { w, d } = room(), [rx, rz] = p.info.trunk ? [p.info.trunk, p.info.trunk] : reachOf(p), lx = Math.max(0, w / 2 - rx), lz = Math.max(0, d / 2 - rz), back = info.back && item.r % 180 === 0; item.x = clamp(item.x, -lx, lx); item.z = clamp(item.z, back ? -d / 2 : -lz, lz); if (!exact) { if (item.x < -lx + .07) item.x = -lx; if (item.z < -lz + .07) item.z = back ? -d / 2 : -lz; } if (back) { const f = sizes[item.k]; item.z = Math.max(item.z, -d / 2 - f.lo[2]); if (item.z < -d / 2 + .15) item.z = -d / 2; } }
function dragSmall(p) {
  const others = [...pieces.values()].filter(q => q !== p && !['small', 'wall', 'window', 'door', 'ceiling', 'rug'].includes(q.info.kind)).map(q => q.object), shelves = [...pieces.values()].filter(q => q.item.k === 'shelf-open').map(q => q.object), n = new T.Vector3(); let best = null; for (const h of ray.intersectObjects([...others, ...shelves], true)) { if (!h.face) continue; n.copy(h.face.normal).transformDirection(h.object.matrixWorld); if (Math.abs(n.y) > .72 && h.point.y > .02) { best = h.point; break; } if (h.object.material?.transparent) continue; if (h.point.y > .02) break; }
  const { w, d } = room(), at = best ?? onLevel(0); if (!at) return; p.item.x = clamp(at.x, -w / 2 + .05, w / 2 - .05); p.item.z = clamp(at.z, -d / 2 + .05, d / 2 - .05); p.item.y = best ? at.y : 0;
}
function dragOnWall(p) {
  const at = underWall(); if (!at) return; const { item, info, half } = p, was = { wall: item.wall, u: item.u, y: item.y }, off = at.wall === item.wall ? press.wallOff : [0, -half.y]; item.wall = at.wall; item.u = at.u + off[0]; if (!seatOnWall(room(), item, half)) { Object.assign(item, was); return; } if (info.kind !== 'door') item.y = clamp(at.y + off[1], info.kind === 'window' ? .25 : .02, HEIGHT - half.y * 2 - .06); press.wallOff = off;
  if (['window', 'door'].includes(info.kind) && !info.hung && clashes(p)) Object.assign(item, was);
}
function clashes(p) { return [...pieces.values()].some(q => q !== p && ['window', 'door'].includes(q.info.kind) && !q.info.hung && q.item.wall === p.item.wall && Math.abs(q.item.u - p.item.u) < q.half.x + p.half.x + .04 && q.item.y < p.item.y + p.half.y * 2 + .04 && p.item.y < q.item.y + q.half.y * 2 + .04); }
function endDrag(p = press) { const d = p.drag; if (d && ['window', 'door'].includes(d.info.kind)) showShell(); if (d && outdoors() && d.info.kind === 'rug') lot.changeYard(); if (d) { drawGuides(); lightLamps(); life.settle(); saveSoon(); if (sheet === 'colors') openColors(); else if (sheet === 'plant' && p.pick) closeSheet(true); else refreshSheet(); painter.sceneChanged(); } }

// ==================== CHANGING THE PIECE ====================
const picked = () => pieces.get(selected);
function changed() { drawMark(); lightLamps(); life.settle(); painter.sceneChanged(); saveSoon(); }
function turnPiece() { const p = picked(); if (!p) return; if (p.item.wall) { toast('Drag it to the other wall to turn it'); return; } remember(); const t = startTurn(p); turnTo(t, t.r + (p.info.kind === 'small' ? 30 : 45)); changed(); refreshSheet(); }
// Turning always starts again from where the piece stood, so it does not creep along the wall.
function startTurn(p) { return { p, r: p.item.r, x: p.item.x, z: p.item.z, ride: (p.info.kind === 'small' ? [] : riders(p)).map(q => ({ q, r: q.item.r, x: q.item.x - p.item.x, z: q.item.z - p.item.z })) }; }
function turnTo(t, degrees) {
  const { p } = t, { item } = p, by = degrees - t.r, a = -by * Math.PI / 180; item.r = ((degrees % 360) + 360) % 360; item.x = t.x; item.z = t.z; exactly(() => keepInside(p)); placeObject(p); for (const { q, r, x, z } of t.ride) { q.item.x = item.x + x * Math.cos(a) - z * Math.sin(a); q.item.z = item.z + x * Math.sin(a) + z * Math.cos(a); q.item.r = (r + by + 360) % 360; placeObject(q); } drawMark(); placeSpin(); drawGuides(); painter.sceneChanged();
}
// Slides a wall piece back inside its wall after it changes size. False when it cannot fit.
function fitOnWall(p) { const i = p.item, h = p.half, none = h.y * 2 > HEIGHT - .06; if (none) return false; if (p.info.kind !== 'door') i.y = Math.min(i.y, HEIGHT - h.y * 2 - .06); if (!seatOnWall(room(), i, h)) return false; return !['window', 'door'].includes(p.info.kind) || p.info.hung || !clashes(p); }
// Makes the picked piece bigger or smaller, along with where things stand on it. False when there is no space.
function startSize(p) { return { s: p.item.s ?? 1, y: p.object.position.y, ride: startTurn(p).ride.map(k => ({ ...k, y: k.q.item.y })) }; }
// Something standing on a piece only moves when the top gets too small for where it stood.
function ontoTop(p, x, z) { const a = p.item.r * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), lx = clamp(x * c - z * n, -p.half.x * .95, p.half.x * .95), lz = clamp(x * n + z * c, -p.half.z * .95, p.half.z * .95); return [lx * c + lz * n, lz * c - lx * n]; }
function sizeTo(p, next, from) {
  const now = p.item.s ?? 1; p.item.s = next; const fresh = rebuildPiece(p); if (p.item.wall) { if (!fitOnWall(fresh)) { p.item.s = now; const old = rebuildPiece(fresh); fitOnWall(old); placeObject(old); return false; } } else exactly(() => keepInside(fresh)); placeObject(fresh);
  const grown = next / from.s; for (const { q, x, z, y } of from.ride) { const [dx, dz] = ontoTop(fresh, x, z); q.item.y = from.y + (y - from.y) * grown; q.item.x = p.item.x + dx; q.item.z = p.item.z + dz; placeObject(q); } drawMark(); placeSpin(); drawGuides(); return true;
}

// ==================== LINING THINGS UP ====================
let guides = null;
const floorBox = p => { const [rx, rz] = p.info.trunk ? [p.info.trunk, p.info.trunk] : reachOf(p), { mid } = sizeOf(p.item), a = p.item.r * Math.PI / 180; return [p.item.x + mid.x * Math.cos(a) + mid.z * Math.sin(a), p.item.z - mid.x * Math.sin(a) + mid.z * Math.cos(a), rx, rz]; };
const neighbours = p => [...pieces.values()].filter(q => q !== p && q.info.kind === 'floor' && !press?.riders?.some(r => r.q === q)).map(floorBox);
// A dragged piece clicks into line with its neighbours. The closer the view, the smaller the pull.
function snapPiece(p) { if (p.info.kind !== 'floor' && p.info.kind !== 'rug') return; const slack = clamp(9 * pixelSize(), .015, .12), lined = lineUp(floorBox(p), neighbours(p), slack), was = [p.item.x, p.item.z]; if (lined.x) p.item.x += lined.x.gap; if (lined.z) p.item.z += lined.z.gap; const want = [p.item.x, p.item.z]; keepInside(p); if (Math.hypot(p.item.x - want[0], p.item.z - want[1]) > .02) { [p.item.x, p.item.z] = was; return; } press.lined = lined; }
// Pictures and windows click to the middle of the wall, and to the middle of the furniture below them.
function snapOnWall(p) { const { item } = p, run = runAt(room(), item.wall, item.u), slack = clamp(9 * pixelSize(), .015, .12), axis = item.wall === 'back' ? 0 : 1, targets = [(run.from + run.to) / 2, ...[...pieces.values()].filter(q => q.info.kind === 'floor').map(floorBox).filter(b => Math.abs(b[1 - axis] - run.at) < 1.3).map(b => b[axis])], best = targets.map(t => t - item.u).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; if (Math.abs(best) > slack) return; const was = item.u; item.u += best; const want = item.u; if (!seatOnWall(room(), item, p.half) || Math.abs(item.u - want) > .001) { item.u = was; return; } if (['window', 'door'].includes(p.info.kind) && !p.info.hung && clashes(p)) item.u = was; else press.lined = { wall: true }; }
// Measurements show while a piece is dragged, turned or fine tuned.
function drawGuides() {
  if (!guides) return; const p = picked(); if (!p || (!press?.drag && sheet !== 'tune') || takePhoto.busy) { guides.clear(); return; } if (p.item.wall) { wallGuides(p); return; } guides.floor(floorBox(p), p.info.kind === 'ceiling' ? .02 : p.item.y ?? .02, outdoors() ? {} : spaceAround(room(), floorBox(p)), press?.lined);
}
function wallGuides(p) {
  const { item, half } = p, run = runAt(room(), item.wall, item.u), spot = (u, y) => item.wall === 'back' ? [u, y, run.at + .05] : [run.at + .05, y, u], left = item.u - half.x - run.from, right = run.to - item.u - half.x, y = item.y + half.y, out = [left <= right ? guides.measure(spot(run.from, y), spot(item.u - half.x, y), left) : guides.measure(spot(item.u + half.x, y), spot(run.to, y), right)]; if (item.y > .02) out.push(guides.measure(spot(item.u, 0), spot(item.u, item.y), item.y)); if (press?.lined?.wall) out.push(guides.line(spot(item.u, 0), spot(item.u, HEIGHT), 'lined')); guides.show(out);
}

// ==================== THE TURN HANDLE ====================
let spinning = null;
const canSpin = p => p && !p.item.wall && mode === 'furnish' && !(p.info.back || p.info.kind === 'ceiling');
const spinSpot = p => { const a = p.item.r * Math.PI / 180, far = p.half.z + clamp(60 * pixelSize(), .2, 2); return [p.item.x + Math.sin(a) * far, p.object.position.y, p.item.z + Math.cos(a) * far]; };
function placeSpin() { const p = picked(), b = $('spin'); b.hidden = !canSpin(p) || Boolean(press?.drag); if (b.hidden) return; const [sx, y] = toScreen(...spinSpot(p)), wide = $('stage').clientWidth, x = sx > wide - 84 && sx < wide + 40 ? wide - 84 : sx; b.style.transform = `translate(${x}px, ${y}px)`; }
// The handle clicks at every quarter turn and at every 15 degrees in between. Fine tune turns by single degrees.
function angleTo(e, p) { aim(e); const at = onLevel(p.object.position.y); if (!at) return null; const raw = Math.atan2(at.x - p.item.x, at.z - p.item.z) * 180 / Math.PI, square = Math.round(raw / 90) * 90; return Math.abs(raw - square) < 6 ? square : Math.round(raw / 15) * 15; }
function listenSpin() {
  guides = makeGuides($('guides'), toScreen); const b = $('spin'), stop = e => { if (!spinning) return; const t = spinning; spinning = null; if (!t.moved) { if (e.type === 'pointerup') turnPiece(); } else { changed(); refreshSheet(); } };
  b.addEventListener('pointerdown', e => { const p = picked(); if (!p || spinning) return; e.preventDefault(); b.setPointerCapture(e.pointerId); spinning = { ...startTurn(p), before: JSON.stringify(home), id: e.pointerId, moved: false }; });
  b.addEventListener('pointermove', e => { const t = spinning; if (!t || t.id !== e.pointerId) return; const to = angleTo(e, t.p); if (to === null || (!t.moved && ((to - t.r) % 360 + 360) % 360 === 0)) return; if (!t.moved) { t.moved = true; rememberThis(t.before); } turnTo(t, to); }); b.addEventListener('pointerup', stop); b.addEventListener('pointercancel', stop);
}

// ==================== FINE TUNE ====================
// The arrows always go the way they point on the screen, whichever side she is looking from.
const quarter = () => Math.round(view.turn / (Math.PI / 2)) * Math.PI / 2;
const worldStep = (x, y) => { const a = arrowTurn, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)); return [x * c + y * s, y * c - x * s]; };
let arrowTurn = 0;
function aimArrows() {
  const p = sheet === 'tune' && picked(); if (!p || p.item.wall) return; if (Math.abs(shortWay(view.turn - arrowTurn)) > .96) arrowTurn = quarter(); const o = p.object.position, [x0, y0] = toScreen(o.x, o.y, o.z);
  for (const [name, x, y] of [['a0', 0, -1], ['a270', -1, 0], ['a90', 1, 0], ['a180', 0, 1]]) { const pic = document.querySelector(`#body .${name} svg`), [dx, dz] = worldStep(x, y), [x1, y1] = toScreen(o.x + dx * .3, o.y, o.z + dz * .3); if (pic) pic.style.transform = `rotate(${Math.atan2(x1 - x0, y0 - y1)}rad)`; }
}
// The highest surface under a small thing, so a kettle steps down from the counter instead of floating.
let restTop = 0; const downRay = new T.Raycaster(), DOWN = new T.Vector3(0, -1, 0);
function restingHeight(p) { const under = [...pieces.values()].filter(q => q !== p && (q.item.k === 'shelf-open' || !['small', 'wall', 'window', 'door', 'ceiling', 'rug'].includes(q.info.kind))).map(q => q.object); downRay.set(new T.Vector3(p.item.x, restTop, p.item.z), DOWN); const hit = downRay.intersectObjects(under, true).find(h => h.face && h.face.normal.clone().transformDirection(h.object.matrixWorld).y > .72); return hit && hit.point.y > .02 ? hit.point.y : 0; }
function nudge(x, y) {
  const p = picked(); if (!p) return; const { item } = p, by = stepSize(); if (item.wall) { const was = { u: item.u, y: item.y }; item.u += x * by * (item.wall === 'back' ? Math.sign(Math.cos(view.turn)) : -Math.sign(Math.sin(view.turn)) || 1); if (p.info.kind !== 'door') item.y = clamp(item.y - y * by, .02, HEIGHT - p.half.y * 2 - .02); if (!seatOnWall(room(), item, p.half) || (['window', 'door'].includes(p.info.kind) && !p.info.hung && clashes(p))) Object.assign(item, was); }
  else { const ride = p.info.kind === 'small' ? [] : riders(p), was = [item.x, item.z]; [x, y] = worldStep(x, y); item.x += x * by; item.z += y * by; const want = [item.x, item.z]; exactly(() => keepInside(p)); if (p.info.kind === 'small') item.y = restingHeight(p); if (Math.sign(item.x - was[0]) === -x && x) item.x = was[0]; if (y && Math.abs(item.z - want[1]) > by * 1.5) item.z = was[1]; for (const q of ride) { q.item.x += item.x - was[0]; q.item.z += item.z - was[1]; placeObject(q); } }
  placeObject(p); drawMark(); placeSpin(); drawGuides(); showFacts(); painter.sceneChanged();
}
const tuneDone = () => { const p = picked(); if (p && ['window', 'door'].includes(p.info.kind)) showShell(); if (p && outdoors() && p.info.kind === 'rug') lot.changeYard(); changed(); };
function factsOf(p) {
  const { item, half } = p, say = (text, m) => el('div', {}, text, el('b', { textContent: feetInches(m) })), size = `${feetInches(half.x * 2)} wide, ${feetInches(item.wall ? half.y * 2 : half.z * 2)} ${item.wall ? 'tall' : 'deep'}`; if (item.wall) { const run = runAt(room(), item.wall, item.u); return [say('From the floor: ', item.y), say('From the left: ', item.wall === 'back' ? item.u - half.x - run.from : run.to - item.u - half.x), say('From the right: ', item.wall === 'back' ? run.to - item.u - half.x : item.u - half.x - run.from), el('div', { textContent: size })]; }
  const s = outdoors() ? {} : spaceAround(room(), floorBox(p)); return [...[['left', 'left'], ['right', 'right'], ['back', 'back wall'], ['front', 'front']].filter(([k]) => s[k]).map(([k, name]) => say(`From the ${name}: `, s[k].gap)), el('div', { textContent: size })];
}
function showFacts() { const n = $('facts'), p = picked(); if (n && p) n.replaceChildren(...factsOf(p)); }
function openTune() {
  const p = picked(); if (!p) return; if (sheet !== 'tune') arrowTurn = quarter(); let turn = null, size = null, before = null; const now = () => picked() ?? p, begin = () => { before = JSON.stringify(home); turn = startTurn(now()); size = startSize(now()); }, end = () => { if (before && before !== JSON.stringify(home)) rememberThis(before); before = null; tuneDone(); }; restTop = (p.item.y ?? 0) + .25;
  openSheet('tune', () => picked()?.info.name ?? '', () => { const q = picked(); if (!q) return []; return [stepChoice(), el('div', { className: 'tune' }, arrows(nudge, { begin, end, names: q.item.wall ? undefined : ['left', 'right', 'away', 'closer'] }), el('div', { id: 'facts', className: 'facts' }, ...factsOf(q))), el('div', { className: 'gap' }),
    !q.item.wall && !q.info.back && exactRow('Turn', { value: () => Math.round(now().item.r), min: 0, max: 359, step: 1, wrap: true, show: v => `${v} degrees`, set: v => { turnTo(turn, v); showFacts(); }, begin, end }), (q.info.pack || q.info.yard) && exactRow('Size', { value: () => Math.round((now().item.s ?? 1) * 100), min: 50, max: 160, step: 1, show: v => `${v}%`, set: v => { if (sizeTo(now(), v / 100, size)) { select(now().item.id); showFacts(); } }, begin, end })]; });
  keepInSight(p); aimArrows(); drawGuides(); placeSpin();
}
function copyPiece() { const p = picked(); if (!p) return; if (room().items.length >= MAX_ITEMS) { toast('This room is full'); return; } remember(); const item = { ...copyOf(p.item), id: newId() }; if (item.crop) item.since = Date.now(); if (item.wall) item.u += p.half.x * 2 + .05; else { item.x += .35; item.z += .35; } room().items.push(item); const q = addPiece(item); if (item.wall) { seatOnWall(room(), item, q.half); if (['window', 'door'].includes(q.info.kind) && !q.info.hung && !freeOnWall(q)) { room().items.pop(); dropPiece(q); undoStack.pop(); toast('There is no room on that wall'); return; } } else keepInside(q); placeObject(q); if (['window', 'door'].includes(q.info.kind)) showShell(); select(item.id); changed(); }
function putAway() { const p = picked(); if (!p) return; remember(); for (const q of p.item.wall ? [] : riders(p)) { q.item.y = 0; placeObject(q); } room().items = room().items.filter(i => i !== p.item); dropPiece(p); select(null); closeSheet(true); if (['window', 'door'].includes(p.info.kind)) showShell(); changed(); toast('Put away. Undo brings it back.'); }
function freeOnWall(q) { for (const wall of [q.item.wall, q.item.wall === 'back' ? 'left' : 'back']) { const long = wall === 'back' ? room().w : room().d; q.item.wall = wall; for (let k = 0; k < 60; k++) { const u = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .1; if (Math.abs(u) + q.half.x > long / 2 - .03) continue; const run = runAt(room(), wall, u); if (run.low || u - q.half.x < run.from + .02 || u + q.half.x > run.to - .02) continue; q.item.u = u; if (!clashes(q)) return true; } } return false; }
async function addToRoom(id) {
  const info = CATALOG.get(id), { w, d } = room(); if (room().items.length >= MAX_ITEMS) { toast('This room is full. Put something away first.'); return; } const here = room(); try { await needPacks([{ k: id }]); } catch { toast('That did not load. Check the connection and try again.'); return; } if (here !== room()) return; remember(); let item;
  if (['wall', 'window', 'door'].includes(info.kind)) item = onWall(id, 'back', 0, info.kind === 'door' ? 0 : info.y ?? 1.2); else item = makeItem(id, 0, 0, info.back ? 0 : 0); if (info.crops) { item.crop = 'tomato'; item.since = Date.now(); } room().items.push(item); store.recent = [id, ...(store.recent ?? []).filter(k => k !== id)].slice(0, 12); const p = addPiece(item);
  if (item.wall) { if (['window', 'door'].includes(info.kind) && !info.hung ? !freeOnWall(p) : false) { room().items.pop(); dropPiece(p); undoStack.pop(); toast('There is no space left on the walls. Move a window or door first.'); return; } if (info.kind !== 'window' && info.kind !== 'door' || info.hung) { item.u = view.x * .5; if (!seatOnWall(room(), item, p.half)) { item.wall = 'left'; seatOnWall(room(), item, p.half); } } } else if (info.kind === 'small') { const t = [...pieces.values()].find(q => q !== p && q.info.cat === 'tables' && q.half.y * 2 < 1); if (t) { item.x = t.item.x; item.z = t.item.z; item.y = t.half.y * 2; } } else if (info.back) { item.z = -d / 2; } else { const c = info.kind === 'floor' ? openFloor(p) : null; if (c) { item.x = c.x; item.z = c.z; } }
  if (!item.wall) keepInside(p); placeObject(p); if (['window', 'door'].includes(info.kind)) showShell(); select(item.id); if (item.wall && !p.object.visible) goal = { turn: .7 }; changed(); keepNewInSight(item.id); if (!store.seen.drag) { store.seen.drag = true; toast('Drag it where you want it'); }
}
const keepNewInSight = id => { if (!goal) keepInSight(pieces.get(id)); };
// Whether a footprint is on the floor of this room, or outdoors, clear of the house.
const freeGround = (x, z, half) => [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].every(([a, b]) => { const px = x + a * half.x * .98, pz = z + b * half.z * .98; return outdoors() ? !insideHouse(home.rooms, px, pz) : insideRoom(room(), px, pz); });
function openFloor(p) { life.survey(); const { w, d } = room(); let best = null, far = 1e9; for (let x = -w / 2 + p.half.x; x <= w / 2 - p.half.x; x += .2) for (let z = -d / 2 + p.half.z; z <= d / 2 - p.half.z; z += .2) { const hit = [...pieces.values()].some(q => q !== p && q.info.kind === 'floor' && Math.abs(q.item.x - x) < reachOf(q)[0] + p.half.x && Math.abs(q.item.z - z) < reachOf(q)[1] + p.half.z) || !freeGround(x, z, p.half); if (!hit) { const f = (x - view.x) ** 2 + (z - view.z - .4) ** 2; if (f < far) { far = f; best = { x, z }; } } } return best; }

// Whether a wall inside the room is in someone's way. An archway lets them through the middle.
function blocksWay(w, x, z, body) { const flat = Math.abs(w.b[0] - w.a[0]) > Math.abs(w.b[1] - w.a[1]), i = flat ? 0 : 1, u = flat ? x : z, v = flat ? z : x, lo = Math.min(w.a[i], w.b[i]), hi = Math.max(w.a[i], w.b[i]), at = w.a[1 - i]; if (Math.abs(v - at) > body + .06 || u < lo - body || u > hi + body) return false; return !(w.kind === 'arch' && hi - lo > ARCH * 2 + .3 && Math.abs(u - (lo + hi) / 2) < ARCH - body * .6); }

// ==================== HOUSE AND YARD ====================
const farthest = () => outdoors() ? 95 : FARTHEST;
// Everything lot.js needs from this file.
function lotHelp() {
  return { scene, camera, ray, aim, sizeOf, openSheet, refreshSheet, drawBar, setMode, saveSoon, remember, rememberThis, goRoom, outdoors, home: () => home, mode: () => mode, info: k => CATALOG.get(k), night: () => painter.time.lamps, model: windowModel, furniture: roomFurniture, sceneChanged: () => painter.sceneChanged(), touch: () => { touched = true; }, view: () => { settleView(); drawViews(); }, redraw: () => showHome(), yardMoved, maxRooms: MAX_ROOMS, ready: r => needPacks(r.items), newRoom, copyRoom, dressRoom, closeSheet, plainRoom, metresPerPixel: pixelSize };
}
function windowModel(item) { const o = buildObject(item); o.traverse(m => { m.userData.shared = true; }); return o; }
function newRoom(type) { const same = home.rooms.filter(r => r.type === type).length, r = makeRoom(type, home.style, same ? `${ROOM_TYPES[type][0]} ${same + 1}` : undefined); for (const i of r.items) if (i.crop) i.since = Date.now(); return r; }
// A room drawn by hand starts empty, with the look of the room it came from or of the home.
function plainRoom(from) { const style = from?.style ?? home.style, n = home.rooms.filter(r => /^New room/.test(r.name)).length; return { id: newId(), name: n ? `New room ${n + 1}` : 'New room', type: 'empty', style, look: from ? copyOf(from.look) : makeRoom('empty', style).look, items: [] }; }
// Turns a drawn room into a bedroom, bathroom and so on, with the furniture that fits its shape.
function dressRoom(r, type) { const fresh = newRoom(type); r.type = type; r.name = fresh.name; r.look = fresh.look; const own = makeRoom(type, r.style, r.name, r.w, r.d); r.look = own.look; for (const i of own.items) if (i.crop) i.since = Date.now(); r.items = placeFitting([...r.items, ...own.items], r, { info: k => CATALOG.get(k), sizeOf }); }
function copyRoom(r) { const c = copyOf(r); c.id = newId(); c.name = `${r.name} copy`.slice(0, 28); delete c.at; for (const i of c.items) i.id = newId(); return c; }
// Everything in a room, placed around the middle of the room, for the floor plan.
function roomFurniture(r) { const g = new T.Group(); for (const item of r.items) { const info = CATALOG.get(item.k); if (!info || info.kind === 'ceiling' || item.wall) continue; const p = { item, info, object: buildObject(item) }; placeIn(p, r); if (!info.pack) p.object.traverse(m => { m.userData.made = true; }); g.add(p.object); } return g; }

// ==================== PANELS ====================
let sheet = null, drawSheet = null, tab = {}, personIndex = 0;
function openSheet(name, title, draw, { tall = false, strip = null, extra = null } = {}) {
  const same = sheet === name, top = $('body').scrollTop;  const resized = !same && $('sheet').style.height !== ''; if (!same) $('sheet').style.height = ''; sheet = name; drawSheet = () => openSheet(name, title, draw, { tall, strip, extra }); $('title').textContent = typeof title === 'function' ? title() : title; $('extra').replaceChildren(...(extra ? [extra()] : [])); const s = $('strip'); s.hidden = !strip; if (strip) { const [list, key, start] = strip; tab[name] ??= start ?? list[0][0]; const at = s.scrollLeft; s.replaceChildren(...list.map(([k, label]) => { const b = button(label, () => { tab[name] = k; $('body').scrollTop = 0; drawSheet(); if (key) key(k); }); b.setAttribute('aria-pressed', tab[name] === k); return b; })); s.scrollLeft = same ? at : 0; }
  $('sheet').classList.toggle('tall', tall); const wasHidden = $('sheet').hidden || $('sheet').dataset.tall !== String(tall); $('sheet').hidden = false; $('sheet').dataset.tall = tall; $('body').replaceChildren(...draw(tab[name]).filter(Boolean)); $('body').scrollTop = same ? top : 0; if (wasHidden || resized) fitScreen(); if (!same) drawPeopleButtons(); if (name === 'tune') aimArrows();
}
// The panel can be pulled taller, shorter, or down and away by its top edge.
const SHEET_STOPS = [.27, .42, .58, .78], CLOSE_BELOW = .17;
function listenSheet() {
  const s = $('sheet'); let pull = null; const parts = [s.querySelector('.grip'), s.querySelector('.head')], wide = () => innerWidth > innerHeight && innerHeight < 561;
  const move = e => { if (!pull || pull.id !== e.pointerId) return; const h = pull.from + pull.y - e.clientY; if (!pull.moved && Math.abs(e.clientY - pull.y) < 7) return; pull.moved = true; s.classList.add('dragging'); s.style.height = `${clamp(h, 60, innerHeight * .8)}px`; refit = true; };
  const stop = e => { if (!pull || pull.id !== e.pointerId) return; const { moved } = pull; pull = null; s.classList.remove('dragging'); if (!moved) return; const part = s.offsetHeight / innerHeight; if (part < CLOSE_BELOW) { closeSheet(); return; } s.style.height = `${SHEET_STOPS.reduce((a, b) => Math.abs(b - part) < Math.abs(a - part) ? b : a) * 100}dvh`; fitScreen(); };
  for (const n of parts) { n.addEventListener('pointerdown', e => { if (wide() || e.target.closest('button')) return; n.setPointerCapture(e.pointerId); pull = { id: e.pointerId, y: e.clientY, from: s.offsetHeight, moved: false }; }); n.addEventListener('pointermove', move); n.addEventListener('pointerup', stop); n.addEventListener('pointercancel', stop); }
}
// One short tip the first time each part of the game is opened.
const TIPS = { furnish: 'Drag a piece to move it. Drag the floor to look around.', room: 'Tap a tab to change that part of the room', people: 'Drag to turn them around', live: 'Tap a name to follow someone. One finger looks around.', plan: 'Drag walls and rooms, or tap Draw walls', yard: 'Tap the house to go inside' };
function offerTip(m) { const key = m === 'room' && outdoors() ? 'plan' : m === 'live' && outdoors() ? 'yard' : m; store.seen ??= {}; if (store.seen['tip-' + key] || !TIPS[key]) return; store.seen['tip-' + key] = true; saveSoon(); setTimeout(() => toast(TIPS[key]), 500); }
function refreshSheet() { if (sheet && drawSheet) drawSheet(); }
function closeSheet(quiet) { if (!sheet) return; const was = sheet;  sheet = drawSheet = null; $('sheet').hidden = true; $('sheet').style.height = ''; $('body').replaceChildren(); fitScreen(); drawGuides(); drawPeopleButtons(); if (!quiet && was === 'lot') lot.choose(null); if (!quiet && was === 'people') setMode('live'); else if (!quiet) drawBar(); saveSoon(); }
function setMode(m, keepView) { const was = mode; mode = m; life.group.visible = m === 'live' || m === 'people'; painter.live = m === 'live'; if (m !== 'live') follow = null; if (m !== 'furnish') select(null); if (m !== 'live') $('status').textContent = ''; if (m !== 'room') lot.leave(); lot.show(); if ((m === 'people') !== (was === 'people')) life.settle(); closeSheet(true); drawBar(); if (m === 'furnish' && !keepView) openCatalog(); if (m === 'room') { if (outdoors()) lot.open(); else openRoom(); } if (m === 'people') openPeople(); settleView(); drawViews(); offerTip(m); painter.sceneChanged(); }
function drawBar() {
  const bar = $('bar'), p = selected && picked(), own = !p && lot.bar(); bar.className = p || (own && !lot.drawing()) ? 'bar item' : 'bar'; const b = (name, label, act, pressed) => el('button', { type: 'button', onclick: act, pressed }, icon(name), el('span', { textContent: label }));
  if (own) bar.replaceChildren(...own.map(([name, label, act, on]) => b(name, label, act, on))); else if (p) bar.replaceChildren(...[!p.item.wall && b('turn', 'Turn', turnPiece), p.info.crops ? b('plant', 'Plant', () => openPlant(p)) : b('color', 'Color', openColors), b('tune', 'Fine tune', openTune, sheet === 'tune'), b('copy', 'Copy', copyPiece), b('away', 'Put away', putAway), b('done', 'Done', () => { select(null); closeSheet(true); })].filter(Boolean));
  else bar.replaceChildren(...[['live', 'Live'], ['furnish', 'Furnish'], ['room', 'Build'], ['people', 'People']].map(([m, label]) => b(m, label, () => m === mode && sheet && m !== 'live' ? closeSheet(m !== 'people') : setMode(m), m === mode)));
}

// ---------- furniture ----------
let thumbs = {};
function thumb(id) { const i = thumbs.at?.[id], s = el('i'); if (i === undefined) return s; const n = thumbs.across, rows = Math.ceil(thumbs.count / n); Object.assign(s.style, { backgroundImage: 'url(thumbs.jpg)', backgroundSize: `${n * 100}% ${rows * 100}%`, backgroundPosition: `${(i % n) / (n - 1) * 100}% ${Math.floor(i / n) / (rows - 1) * 100}%` }); return s; }
const RECENT = 6;
function forThisRoom() { const list = outdoors() ? FOR_ROOM.yard : FOR_ROOM[room().type] ?? FOR_ROOM.living, recent = (store.recent ?? []).map(k => CATALOG.get(k)).filter(i => i && belongs(i)).slice(0, RECENT), good = list.map(k => CATALOG.get(k)).filter(i => i && belongs(i)); return [recent.length > 0 && group('Used lately', thingGrid(recent)), group(outdoors() ? 'Good outside' : 'Good in this room', thingGrid(good))]; }
const thingGrid = list => el('div', { className: 'grid' }, ...list.map(i => el('button', { type: 'button', className: 'thing', onclick: () => addToRoom(i.id) }, thumb(i.id), i.name)));
// Every section on one screen, for finding something without sliding along the tabs.
function openSections() { const name = outdoors() ? 'yardcatalog' : 'catalog'; openSheet('sections', 'All sections', () => [el('div', { className: 'answers' }, ...sections().map(([k, label]) => button(label, () => { tab[name] = k; openCatalog(); })))]); }
const sections = () => (outdoors() ? OUTDOORS.map(k => CATEGORIES.find(c => c[0] === k)) : CATEGORIES).filter(([k]) => ITEMS.some(i => i.cat === k && belongs(i)));
function openCatalog() { openSheet(outdoors() ? 'yardcatalog' : 'catalog', 'Add something', cat => cat === 'good' ? forThisRoom() : [el('div', { className: 'grid' }, ...ITEMS.filter(i => i.cat === cat && belongs(i)).map(i => el('button', { type: 'button', className: 'thing', onclick: () => addToRoom(i.id) }, thumb(i.id), i.name)))], { strip: [[['good', outdoors() ? 'Suggested' : 'For this room'], ...sections()]], extra: () => button('All sections', openSections, 'text') }); }
// Yard pieces stay outside, and nothing that needs a wall or a ceiling goes there.
const belongs = i => outdoors() ? OUTDOORS.includes(i.cat) && !['wall', 'window', 'door', 'ceiling'].includes(i.kind) : !i.yard;
const OUTDOORS = ['trees', 'shrubs', 'fences', 'outside', 'garden', 'seats', 'tables', 'rugs', 'little', 'lights'];
const SURFACE_KIND = { hide: 'Leather', calfskin: 'Leather', veneer: 'Wood', coat: 'Paint', oxide: 'Metal', enamel: 'Enamel', satin: 'Metal', glasswork: 'Glass', lens: 'Glass', glaze: 'Ceramic', ceramic: 'Ceramic', splint: 'Straw', kilim: 'Fabric', inkrock: 'Stone', granule: 'Cork', veins: 'Marble' }, CLOTHS = ['twill', 'boucle', 'knit', 'ribknit', 'damask', 'fleece', 'stitched', 'twist', 'jersey', 'denim', 'stripweave', 'pebble'];
const kindOf = name => PART_KIND[name] ? { paint: 'Paint', wood: 'Wood', metal: 'Metal' }[PART_KIND[name]] : name === 'stone' ? 'Stone' : CLOTHS.includes(FINISH[name]?.s) ? 'Fabric' : SURFACE_KIND[FINISH[name]?.s] ?? (name.startsWith('ph-') ? 'Pot' : 'Detail');
function partsOf(p) { if (!p.info.pack) return madeParts(p.item.k); const area = {}; p.object.traverse(m => { if (m.isMesh && !['clear', 'glow'].includes(m.userData.part) && !/leaves|_04/.test(m.userData.part)) area[m.userData.part] = (area[m.userData.part] ?? 0) + m.geometry.index.count; }); return Object.keys(area).sort((a, b) => area[b] - area[a]).slice(0, 6); }
let part = null;
function openColors() {
  const p = picked(); if (!p) return; const parts = partsOf(p); if (!parts.includes(part)) part = parts[0]; const say = n => { const k = kindOf(n), same = parts.filter(x => kindOf(x) === k); return same.length > 1 ? `${k} ${same.indexOf(n) + 1}` : k; };
  openSheet('colors', () => picked()?.info.name ?? '', () => { const q = picked(); if (!q) return []; const k = kindOf(part), cloth = ['Fabric', 'Leather', 'Straw'].includes(k), now = q.item.t?.[part] ?? null, shade = now && !FINISH[now] ? now : FINISH[now ?? part]?.c;
    return [parts.length > 1 && chips(parts.map(n => [n, say(n)]), part, n => { part = n; refreshSheet(); }), parts.length > 1 && el('div', { style: { height: '14px' } }), swatches(SWATCHES[k === 'Wood' ? 'wood' : cloth ? 'cloth' : 'paint'], shade, c => paint(c, true), c => paint(c, false)), k === 'Metal' && group('Metal', chips([['brasswork', 'Brass'], ['chrome', 'Steel'], ['blackcoat', 'Black'], ['copperwork', 'Copper'], ['pewter', 'Pewter']], now, m => paint(p.info.pack ? m : { brasswork: '#b48a4a', chrome: '#b9bbbd', blackcoat: '#26282b', copperwork: '#b56a45', pewter: '#7f8283' }[m], true))), k === 'Fabric' && group('Print', chips(Object.entries(PRINT_NAMES), q.item.p?.[part] ?? 'plain', v => { remember(); q.item.p = { ...q.item.p, [part]: v }; rebuildPiece(q); select(q.item.id); saveSoon(); })), el('div', { className: 'actions' }, button('Original colors', () => { remember(); const r = picked(); r.item.t = {}; delete r.item.p; rebuildPiece(r); select(r.item.id); saveSoon(); refreshSheet(); }, 'plain'))]; });
}
function paint(c, keep) { const p = picked(); if (!p) return; if (!paint.open) { remember(); paint.open = true; } p.item.t = { ...p.item.t, [part]: c }; if (keep || performance.now() - (paint.last ?? 0) > 90) { paint.last = performance.now(); if (!keep && p.info.pack) p.object.traverse(m => { if (m.isMesh && m.userData.part === part) { if (!m.userData.own) { m.material = m.material.clone(); m.userData.own = true; } m.material.color.set(c); } }); else rebuildPiece(p); painter.sceneChanged(); } if (keep) { paint.open = false; drawMark(); saveSoon(); } }

// ---------- garden ----------
function openPlant(p) { openSheet('plant', () => p.info.name, () => { const i = p.item, stage = stageOf(i), left = i.crop ? Math.ceil(CROPS[i.crop].minutes - (Date.now() - (i.since || 0)) / 60000) : 0; return [el('p', { textContent: !i.crop ? 'Nothing planted yet.' : stage === STAGES ? `The ${CROPS[i.crop].name.toLowerCase()} are ready. They keep until you pick them.` : `${CROPS[i.crop].name}: ready in about ${left} ${left === 1 ? 'minute' : 'minutes'}.` }), i.crop && stage === STAGES && el('div', { className: 'actions', style: { margin: '0 0 12px' } }, button('Pick them', () => pickCrop(i), 'solid')), group('Plant something else', chips(Object.entries(CROPS).map(([k, c]) => [k, c.name]), i.crop, k => { remember(); i.crop = k; i.since = Date.now(); const q = pieces.get(i.id); if (q) plantCrop(q.object, i); painter.sceneChanged(); saveSoon(); refreshSheet(); })), basketLine()]; }); }
function basketLine() { const list = Object.entries(home.basket).filter(([, n]) => n); return group('In the pantry', el('p', { textContent: list.length ? list.map(([k, n]) => `${n} ${CROPS[k].name.toLowerCase()}`).join(', ') : 'Nothing picked yet.' })); }

// ---------- building the room ----------
function look(change) { if (!tryLook.open) remember(); tryLook.open = false; change(room().look); showShell(); for (const p of pieces.values()) if (p.item.wall) placeObject(p); painter.sceneChanged(); saveSoon(); }
let trying = 0; function tryLook(change) { if (!tryLook.open) { remember(); tryLook.open = true; } change(room().look); if (performance.now() - trying > 160) { trying = performance.now(); showShell(); painter.sceneChanged(); } }
function finishPanel(get, set, names, colors) {
  const f = get(), color = f.color, setColor = (c, keep) => keep ? look(() => { set({ ...get(), color: c, painted: true }); }) : tryLook(() => set({ ...get(), color: c, painted: true })), rough = ['brick', 'stone'].includes(f.kind); return [chips(Object.entries(names), f.kind, k => { look(() => set({ ...get(), kind: k, ...(k === 'paper' && !get().pattern ? { pattern: 'vine', second: '#b9c2a2' } : {}), ...(['brick', 'stone'].includes(k) ? { painted: false } : {}), ...(k === 'panel' && !['brick', 'stone', 'panel'].includes(f.kind) ? { color: '#7a5238' } : {}) })); refreshSheet(); }), f.kind === 'paper' && group('Pattern', chips(Object.entries(PAPER_NAMES), f.pattern, k => { look(() => set({ ...get(), pattern: k })); })), f.kind !== 'none' && group(f.kind === 'paper' ? 'Background' : rough ? 'Paint it' : 'Color', swatches(SWATCHES[f.kind === 'panel' ? 'wood' : colors], rough && !f.painted ? null : color, c => setColor(c, true), c => setColor(c, false))), rough && f.painted && el('div', { className: 'actions' }, button('Bare ' + f.kind, () => { look(() => set({ ...get(), painted: false })); refreshSheet(); }, 'plain')), f.kind === 'paper' && group('Pattern color', swatches(SWATCHES.paint, f.second, c => look(() => set({ ...get(), second: c })), c => tryLook(() => set({ ...get(), second: c }))))];
}
function openRoom() {
  const L = () => room().look; openSheet('room', () => room().name, t => {
    if (t === 'walls') return finishPanel(() => L().wall, v => { L().wall = v; }, WALL_NAMES, 'paint'); if (t === 'accent') return [el('div', { className: 'actions', style: { margin: '0 0 12px' } }, button(L().accent ? 'Match the other wall' : 'Give this wall its own look', () => { look(l => { l.accent = l.accent ? null : copyOf(l.wall); }); refreshSheet(); }, 'plain')), ...(L().accent ? finishPanel(() => L().accent, v => { L().accent = v; }, WALL_NAMES, 'paint') : [])]; if (t === 'lower') return finishPanel(() => L().lower, v => { L().lower = v; }, LOWER_NAMES, 'paint');
    if (t === 'floor') { const f = L().floor, woody = ['planks', 'narrow', 'parquet'].includes(f.kind); return [chips(Object.entries(FLOOR_NAMES), f.kind, k => { look(l => { l.floor = { ...l.floor, kind: k, color: ['planks', 'narrow'].includes(k) ? '#b99468' : k === 'parquet' ? '#c3b7ab' : ['tile', 'check'].includes(k) ? '#ece2d0' : '#a8a398' }; }); refreshSheet(); }), f.kind !== 'flagstone' && group('Color', swatches(SWATCHES[woody ? 'wood' : 'paint'], f.color, c => look(l => { l.floor.color = c; }), c => tryLook(l => { l.floor.color = c; }))), f.kind === 'check' && group('Second color', swatches(SWATCHES.paint, f.second ?? '#2f3133', c => look(l => { l.floor.second = c; }), c => tryLook(l => { l.floor.second = c; })))]; }
    if (t === 'trim') return [group('Baseboards and molding', swatches(SWATCHES.paint, L().trim, c => look(l => { l.trim = c; }), c => tryLook(l => { l.trim = c; }))), group('Top beam', swatches(SWATCHES.wood, L().beam, c => look(l => { l.beam = c; }), c => tryLook(l => { l.beam = c; }))), group('Outside edge', chips([['stone', 'Stone'], ['brick', 'Brick'], ['boards', 'White boards'], ['smooth', 'Smooth']], L().edge, k => look(l => { l.edge = k; })))];
    if (t === 'size') { const step = (label, key) => el('div', { className: 'steps' }, el('span', { textContent: `${label}: ${feetInches(room()[key])}` }), el('button', { type: 'button', textContent: '−', label: `Make ${label.toLowerCase()} smaller`, onclick: () => resize(key, -stepSize()) }), el('button', { type: 'button', textContent: '+', label: `Make ${label.toLowerCase()} bigger`, onclick: () => resize(key, stepSize()) })); return [stepChoice(), step('Width', 'w'), step('Depth', 'd'), group('Push in a corner', el('div', { className: 'shapes' }, ...CORNERS.map(c => shapeButton(room(), c, () => pushCorner(c))))), el('p', { style: { marginTop: '14px' }, textContent: 'Inside walls, half walls and archways are under Furnish, Building. Doors and windows have their own section there.' }), group('Room name', el('input', { type: 'text', value: room().name, maxLength: 28, label: 'Room name', onchange: e => { remember(); room().name = e.target.value.trim() || 'Room'; nameRoom(); $('title').textContent = room().name; saveSoon(); } }))]; }
    return [el('p', { textContent: 'Give this room a whole new look. Your furniture stays unless you ask for it to be changed too.' }), chips(Object.entries(STYLES).map(([k, s]) => [k, s.name]), room().style, k => { remember(); const fresh = makeRoom(room().type, k); room().style = k; room().look = fresh.look; showShell(); for (const p of pieces.values()) if (p.item.wall) placeObject(p); painter.sceneChanged(); saveSoon(); refreshSheet(); }), el('div', { className: 'actions' }, button('Refurnish in this style', async () => { remember(); const r = room(); r.items = placeFitting(makeRoom(r.type, r.style, r.name, r.w, r.d).items, r, { info: k => CATALOG.get(k), sizeOf }); await showHome(); saveSoon(); toast('Undo brings the old furniture back'); }, 'plain'))];
  }, { strip: [[['style', 'Style'], ['walls', 'Walls'], ['accent', 'Back wall'], ['lower', 'Lower wall'], ['floor', 'Floor'], ['trim', 'Trim'], ['size', 'Size and shape']]], extra: () => button('Whole house', () => goRoom(-1), 'text') });
}
const feet = m => `${Math.round(m * 3.281)} ft`;
// Makes the room bigger or smaller from inside it. The lot has to have space for it.
async function resize(key, by) {
  const r = room(), to = nextSize(r[key], by), change = Math.round((to - r[key]) * 100) / 100; if (!change) { toast(by > 0 ? 'That is as big as a room gets' : 'That is as small as a room gets'); return; }
  const before = JSON.stringify(home), old = copyOf({ w: r.w, d: r.d, at: r.at, shape: r.shape ?? null, walls: r.walls ?? null }), back = () => { Object.assign(r, copyOf(old)); if (!r.shape) delete r.shape; if (!r.walls) delete r.walls; }, i = key === 'w' ? 0 : 1;
  stretchBox(r, key, change); if (!goodShape(rectsOf(r))) { back(); toast('Part of this room would get too narrow'); return; } if (!roomFits(r, home.rooms, home.yard)) r.at[i] = Math.round((r.at[i] - change) * 100) / 100; if (!roomFits(r, home.rooms, home.yard)) { back(); toast('Another room is in the way. Move it in House and yard.'); return; }
  await reshaped(r, before, old.w, old.d);
}
async function reshaped(r, before, w, d) { lot.trimStands(r); const gone = refitContents(r, w, d, { info: k => CATALOG.get(k), sizeOf }); rememberThis(before); await showHome(); saveSoon(); refreshSheet(); if (gone) toast('A window no longer fit, so it was put away'); }
async function pushCorner(c) {
  const r = room(), before = JSON.stringify(home), [cx, cz] = [r.at[0] + r.w / 2, r.at[1] + r.d / 2], rects = flipCorner(r, c); if (!goodShape(rects)) { toast('This room is too small for that'); return; }
  const kept = lotRects(r); setLotShape(r, rects.map(q => [q[0] + cx, q[1] + cz, q[2] + cx, q[3] + cz])); if (!roomFits(r, home.rooms, home.yard)) { setLotShape(r, kept); toast('Another room is in that corner. Move it in House and yard.'); return; } await reshaped(r, before, r.w, r.d);
}

// ---------- the rooms of the house ----------
function openRooms() { select(null); openSheet('rooms', () => home.name, () => [el('div', { className: 'row' }, el('button', { type: 'button', onclick: () => goRoom(-1) }, el('b', { textContent: 'House and yard' }), el('small', { textContent: `Move and shape rooms, change the outside, plant the yard${outdoors() ? ', you are here' : ''}` }))), ...home.rooms.map((r, i) => el('div', { className: 'row' }, el('button', { type: 'button', onclick: () => goRoom(i) }, el('b', { textContent: r.name }), el('small', { textContent: `${STYLES[r.style].name}, ${feet(r.w)} by ${feet(r.d)}${i === home.room ? ', you are here' : ''}` })), home.rooms.length > 1 && button('Remove', e => confirmTap(e.target, () => { remember(); home.rooms.splice(i, 1); home.room = clamp(home.room > i ? home.room - 1 : home.room, home.room < 0 ? -1 : 0, home.rooms.length - 1); showHome(true); refreshSheet(); saveSoon(); toast('Room removed. Undo brings it back.'); }), 'text'))), home.rooms.length < MAX_ROOMS && group('Add a room', chips(Object.entries(ROOM_TYPES).map(([k, [name]]) => [k, name]), null, k => addRoom(k)))], { tall: true }); }
function confirmTap(b, act) { if (b.dataset.sure) { act(); return; } b.dataset.sure = 1; b.textContent = 'Tap to remove'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Remove'; }, 3000); }
async function goRoom(i) { const from = home.room; if (from >= 0) lastRoom = from; above = false; home.room = i; try { await needPacks(room().items); } catch { home.room = from; toast('That room did not load. Check the connection and try again.'); return; } select(null); closeSheet(true); lot.leave(); const missing = i < 0 && home.rooms.flatMap(r => r.items).some(x => { const p = CATALOG.get(x.k)?.pack; return p && !packs[p]; }); if (missing) needPacks(home.rooms.flatMap(r => r.items)).then(() => outdoors() && lot.refresh()).catch(() => {}); if (mode === 'people') setMode('live', true); await showHome(true); if (mode !== 'live') setMode(mode); else drawBar(); freshView(); saveSoon(); }
async function addRoom(type) { remember(); const r = newRoom(type); home.rooms.push(r); while (!findPlace(r, home.rooms, home.yard) && home.yard.w < 40) { home.yard.w += 2; home.yard.d += 2; } placeRooms(home.rooms, home.yard); await goRoom(home.rooms.length - 1); toast(`${r.name} added`); }

// ---------- people ----------
const who = () => home.people[personIndex] ?? home.people[0], personTab = () => tab.people ?? 'clothes', personView = () => { const p = life.people[personIndex] ?? life.people[0]; return p ? (['face', 'hair'].includes(personTab()) ? faceView(p) : closeUp(p)) : wholeRoom(); };
function redress(keep = true, change = () => {}) { if (keep && !redress.open) remember(); change(who()); if (!keep && !redress.open) { redress.open = true; } life.redress(who()); painter.sceneChanged(); if (keep) { redress.open = false; saveSoon(); } }
let dressing = 0; function slide(change) { if (!redress.open) { remember(); redress.open = true; } change(who()); const now = performance.now(); if (now - dressing > 70) { dressing = now; life.redress(who()); painter.sceneChanged(); } } function slideDone() { redress.open = false; life.redress(who()); painter.sceneChanged(); saveSoon(); }
function slider([key, name, low, high], where) {
  const p = who(), input = el('input', { type: 'range', min: -100, max: 100, value: Math.round((p[where][key] ?? 0) * 100), label: name, oninput: e => slide(q => { q[where][key] = Math.abs(e.target.value) < 6 ? 0 : e.target.value / 100; }), onchange: slideDone }), step = by => slide(q => { q[where][key] = clamp(Math.round((q[where][key] ?? 0) * 100) + by, -100, 100) / 100; input.value = Math.round(q[where][key] * 100); });
  return el('div', { className: 'slide' }, el('b', { textContent: name }), el('span', { textContent: `${low} to ${high.toLowerCase()}` }), el('div', { className: 'exactline' }, holdButton('−', `${name}, toward ${low.toLowerCase()}`, { act: () => step(-2), end: slideDone }), input, holdButton('+', `${name}, toward ${high.toLowerCase()}`, { act: () => step(2), end: slideDone })));
}
function garment(slot, names, fabrics = true) { const p = who(), g = p[slot]; return [chips(Object.entries(names), g.k, k => { redress(true, q => { q[slot].k = k; }); refreshSheet(); }), g.k !== 'none' && group('Color', swatches(SWATCHES.cloth, g.c, c => redress(true, q => { q[slot].c = c; }), c => slide(q => { q[slot].c = c; }))), fabrics && g.k !== 'none' && group('Fabric', chips(Object.entries(FABRICS), g.f, f => redress(true, q => { q[slot].f = f; }))), fabrics && g.k !== 'none' && group('Print', chips(Object.entries(PRINT_NAMES), g.p, v => redress(true, q => { q[slot].p = v; })))]; }
let slot = 'top';
function openPeople() {
  openSheet('people', () => who().name, t => { const p = who();
    if (t === 'body') return [...SLIDERS.body.map(s => slider(s, 'body')), group('Skin', swatches(SKINS, p.skin, c => redress(true, q => { q.skin = c; }), c => slide(q => { q.skin = c; })))];
    if (t === 'face') return [...SLIDERS.face.map(s => slider(s, 'face')), group('Eyes', ...SLIDERS.eyes.map(s => slider(s, 'face')), swatches(EYES, p.eyes, c => redress(true, q => { q.eyes = c; }), c => slide(q => { q.eyes = c; }))), group('Nose and mouth', ...SLIDERS.nose.map(s => slider(s, 'face'))), group('Lip color', el('input', { type: 'range', min: 0, max: 100, value: (p.lips ?? .5) * 100, style: { width: '100%', height: '36px' }, label: 'Lip color', oninput: e => slide(q => { q.lips = e.target.value / 100; }), onchange: slideDone })), group('Glasses', chips([['', 'None'], ['chrome', 'Silver'], ['brasswork', 'Gold'], ['blackcoat', 'Black']], p.glasses ?? '', v => redress(true, q => { q.glasses = v || null; })))];
    if (t === 'hair') return [chips(Object.entries(HAIR), p.hair, k => redress(true, q => { q.hair = k; })), group('Color', swatches(HAIRS, p.hairColor, c => redress(true, q => { q.hairColor = c; }), c => slide(q => { q.hairColor = c; }))), group('Straw hat', chips([['', 'None'], ['raffia', 'Natural'], ['flax', 'Pale'], ['#4a4b4d', 'Dark']], p.hat ?? '', v => redress(true, q => { q.hat = v || null; })))];
    if (t === 'name') return [group('Name', el('input', { type: 'text', value: p.name, maxLength: 18, label: 'Name', onchange: e => { remember(); who().name = e.target.value.trim() || 'Someone'; saveSoon(); refreshSheet(); } })), group('What they are like (up to three)', el('div', { className: 'chips' }, ...Object.entries(TRAITS).map(([k, [name]]) => el('button', { type: 'button', textContent: name, pressed: p.traits.includes(k), onclick: () => { if (!p.traits.includes(k) && p.traits.length > 2) { toast('Three is plenty. Take one off first.'); return; } remember(); const q = who(); q.traits = q.traits.includes(k) ? q.traits.filter(x => x !== k) : [...q.traits, k]; saveSoon(); refreshSheet(); } })))), group('People in this home', ...home.people.map((q, i) => el('div', { className: 'row' }, el('button', { type: 'button', onclick: () => { personIndex = i; refreshSheet(); goal = personView(); } }, el('b', { textContent: q.name }), el('small', { textContent: i === personIndex ? 'Changing now' : 'Tap to change' })), home.people.length > 1 && button('Remove', e => confirmTap(e.target, () => { remember(); home.people.splice(i, 1); personIndex = 0; life.setPeople(home.people); life.count = home.people.length; goal = personView(); refreshSheet(); saveSoon(); }), 'text')))), home.people.length < MAX_PEOPLE && el('div', { className: 'actions' }, button('Add someone', addPerson, 'solid'))];
    const what = { top: () => garment('top', TOPS), bottom: () => garment('bottom', BOTTOMS), layer: () => garment('layer', LAYERS), shoes: () => garment('shoes', SHOES, false), outfits: () => [chips(Object.entries(OUTFITS).map(([k, o]) => [k, o.name]), null, k => redress(true, q => { const { name, ...o } = copyOf(OUTFITS[k]); Object.assign(q, o); }))] }; return [chips([['outfits', 'Outfits'], ['top', 'Top'], ['bottom', 'Bottom'], ['layer', 'Layer'], ['shoes', 'Shoes']], slot, k => { slot = k; refreshSheet(); }), el('div', { style: { height: '14px' } }), ...what[slot]()];
  }, { tall: true, strip: [[['clothes', 'Clothes'], ['body', 'Body'], ['face', 'Face'], ['hair', 'Hair'], ['name', 'Name and ways']], () => { goal = { ...personView(), turn: view.turn }; }], extra: () => home.people.length > 1 ? button('Next', () => { personIndex = (personIndex + 1) % home.people.length; refreshSheet(); goal = personView(); }, 'text') : el('span') });
}
const wearing = (k, c, f, p = 'plain') => ({ k, c, f, p }), NONE = wearing('none', '#d9c8ab', 'knit');
const OUTFITS = {
  garden: { name: 'Garden dress', top: wearing('scoop', '#7f8f74', 'linen'), bottom: wearing('midi', '#7f8f74', 'linen'), layer: NONE, shoes: { k: 'clogs', c: '#8a5a3a' } }, weekend: { name: 'Sweater and jeans', top: wearing('sweater', '#e6dac3', 'knit'), bottom: wearing('jeans', '#3d5475', 'denim'), layer: NONE, shoes: { k: 'chelsea', c: '#7a4a2c' } }, linen: { name: 'Wide leg linen', top: wearing('tee', '#ece6da', 'cotton'), bottom: wearing('wide', '#8a6043', 'linen'), layer: NONE, shoes: { k: 'loafers', c: '#3a2417' } }, dungarees: { name: 'Dungarees', top: wearing('longsleeve', '#f0e8da', 'cotton', 'stripes'), bottom: wearing('dungarees', '#4a607a', 'denim'), layer: NONE, shoes: { k: 'sneakers', c: '#e6dac3' } },
  floral: { name: 'Flowered dress', top: wearing('scoop', '#8d4a52', 'cotton', 'meadow'), bottom: wearing('maxi', '#8d4a52', 'cotton', 'meadow'), layer: NONE, shoes: { k: 'ballet-flats', c: '#c9a67c' } }, office: { name: 'Jacket and trousers', top: wearing('turtleneck', '#2f2e30', 'cotton'), bottom: wearing('straight', '#8c7b68', 'wool'), layer: wearing('jacket', '#8c7b68', 'wool'), shoes: { k: 'oxfords', c: '#4a2f20' } }, cozy: { name: 'Cardigan and skirt', top: wearing('tee', '#f0e8da', 'cotton'), bottom: wearing('aline', '#a65f43', 'wool', 'plaid'), layer: wearing('cardigan', '#b7a78e', 'knit'), shoes: { k: 'loafers', c: '#5e3a26' } }, summer: { name: 'Summer shirt', top: wearing('shirt', '#dfe6ea', 'linen', 'pinstripe'), bottom: wearing('shorts', '#b7a78e', 'linen'), layer: NONE, shoes: { k: 'none', c: '#8a5a3a' } }, evening: { name: 'Velvet evening', top: wearing('tank', '#3f5a4c', 'velvet'), bottom: wearing('maxi', '#3f5a4c', 'velvet'), layer: NONE, shoes: { k: 'ballet-flats', c: '#2a2420' } },
};
const SECOND = [{ name: 'Rowan', body: { build: .1, height: .3, frame: 1, bust: 0, hips: 0, age: -.6 }, hair: 'short', hairColor: '#4a3226', skin: '#c98f6b', eyes: '#6b5238', lips: .15, outfit: 'office', traits: ['reader', 'musician'] }, { name: 'June', body: { build: .5, height: -.4, frame: -1, bust: .2, hips: .3, age: .6 }, hair: 'bob', hairColor: '#b9b4ad', skin: '#e8bfa0', eyes: '#6d87a0', outfit: 'cozy', traits: ['homebody', 'cook'] }, { name: 'Ivy', body: { build: -.5, height: .1, frame: -1, bust: 0, hips: 0, age: -1 }, hair: 'waves', hairColor: '#1d1815', skin: '#7a4a30', eyes: '#4a3423', outfit: 'floral', traits: ['painter', 'dancer'] }];
function addPerson() { remember(); const { outfit, ...base } = copyOf(SECOND[(home.people.length - 1) % SECOND.length]), { name, ...clothes } = copyOf(OUTFITS[outfit]); home.people.push(newPerson({ ...base, ...clothes })); personIndex = home.people.length - 1; life.setPeople(home.people); life.count = home.people.length; tab.people = 'clothes'; refreshSheet(); goal = personView(); saveSoon(); toast(`${base.name} moved in`); }

// ---------- living ----------
function openAsk(p) { const seen = new Set(), list = life.options(p).filter(o => !seen.has(o.verb) && seen.add(o.verb)); openSheet('ask', () => p.spec.name, () => [el('p', { textContent: `${life.mood(p)}. ${life.status(p).replace(p.spec.name + ' is', 'Right now:').replace(p.spec.name, 'Right now:')}.` }), group('Ask them to', chips(list.map((o, i) => [i, o.name]), null, i => { life.ask(p, list[i]); closeSheet(true); })), el('div', { className: 'actions' }, button('Say hello', () => { life.greet(p); closeSheet(true); }, 'plain'), button('Change clothes', () => { personIndex = life.people.indexOf(p); tab.people = 'clothes'; setMode('people'); }, 'plain'))]); }
function offerFor(piece) { const p = life.people[0]; if (!p) return; const o = life.options(p).filter(x => x.piece === piece); if (!o.length) { closeSheet(true); return; } openSheet('offer', piece.info.name, () => [group('Who should use it?', ...life.people.map(q => { const mine = life.options(q).filter(x => x.piece === piece); return mine.length ? el('div', { style: { marginBottom: '12px' } }, el('p', { textContent: q.spec.name, style: { margin: '0 0 6px' } }), chips(mine.map((x, i) => [i, x.name]), null, i => { life.ask(q, mine[i]); closeSheet(true); })) : null; }))]); }

// ---------- menu ----------
const BUILD = document.querySelector('meta[name=build]').content;
function openMenu() {
  select(null); openSheet('menu', 'Dollhouse', () => [group('Time of day', chips(Object.entries(TIMES).map(([k, t]) => [k, t.name]), home.time, k => { home.time = k; painter.setTime(k); if (outdoors()) lot.refresh(); colorOutside(); lightLamps(); painter.sceneChanged(); saveSoon(); })), el('div', { style: { height: '10px' } }), line('Start a new home', 'Your other homes are kept', openNewHome), line('My homes', `${store.homes.length} saved`, openHomes), line('What is in the pantry', 'Food picked from the garden', () => openSheet('pantry', 'Pantry', () => [basketLine()])), line('How to play', null, openGuide), line('Tell us what you think', 'A few taps, no typing', () => feedback.open()), line('Keep a copy', 'Saves all your homes to a file', saveCopy), line('Open a copy', null, () => picker.click()), line(BUILD, 'Tap to check for a newer version', checkForUpdate), line('Credits', null, openCredits)], { tall: true });
}
const line = (title, detail, act) => el('button', { type: 'button', className: 'line', onclick: act }, title, detail && el('small', { textContent: detail }));
let draft = { style: 'cottage' };
function openNewHome() { openSheet('new', 'A new home', () => [group('Name', el('input', { type: 'text', value: draft.name ?? '', placeholder: 'Name this home', maxLength: 28, label: 'Name of the home', oninput: e => { draft.name = e.target.value; } })), group('Style', chips(Object.entries(STYLES).map(([k, s]) => [k, s.name]), draft.style, k => { draft.style = k; })), group('Who lives there', chips([['new', 'Someone new'], ['same', `Bring ${home.people.map(p => p.name).join(' and ')}`]], draft.who ?? 'new', k => { draft.who = k; })), el('div', { className: 'actions' }, button('Move in', createHome, 'solid'))], { tall: true }); }
function createHome() { if (store.homes.length >= MAX_HOMES) { toast('That is twelve homes. Remove one first.'); return; } const h = makeHome(draft.name?.trim() || `${STYLES[draft.style].name} home`, draft.style, newPerson()); if (draft.who === 'same') h.people = copyOf(home.people); for (const r of h.rooms) for (const i of r.items) if (i.crop) i.since = Date.now(); store.homes.push(h); draft = { style: 'cottage' }; openHome(h); }
async function openHome(h) { home = h; store.current = h.id; undoStack.length = redoStack.length = 0; showUndo(); personIndex = 0; closeSheet(true); await showHome(true); setMode('live'); saveNow(); }
function openHomes() { openSheet('homes', 'My homes', () => store.homes.map(h => el('div', { className: 'row' }, el('button', { type: 'button', onclick: () => openHome(h) }, el('b', { textContent: h.name }), el('small', { textContent: `${STYLES[h.style].name}, ${h.rooms.length} ${h.rooms.length === 1 ? 'room' : 'rooms'}${h === home ? ', open now' : ''}` })), store.homes.length > 1 && button('Remove', e => confirmTap(e.target, () => { store.homes = store.homes.filter(x => x !== h); if (h === home) openHome(store.homes[0]); else refreshSheet(); saveNow(); }), 'text'))), { tall: true }); }
function openGuide() { openSheet('guide', 'How to play', () => [['Looking around', 'One finger turns the view, all the way around. Two fingers zoom and slide, and what is between your fingers stays there. The view never moves by itself when you open a panel. Buttons on the right: full screen, the whole house, look from above, and fit everything in.'], ['Following someone', 'In Live, tap a name to go to that person and stay with them. Keep turning and zooming as you like. Slide two fingers or tap the name again to let go.'], ['Moving things', 'In Furnish, drag any piece. It clicks into line with what is near it and shows how far it is from the walls. Drag the round arrow to turn it. Rugs, windows and built-in pieces need a tap first.'], ['Being exact', 'Pick a piece and tap Fine tune. The arrows move it by one inch, six inches or a foot, and there are exact buttons for turning and size. Hold a button to keep going. Walls and rooms have the same arrows.'], ['Walls and rooms', 'Tap the house button, then Build, then Draw walls. Draw around a new room, across a room to divide it, or partway for an inside wall. Drag any wall to move it. Tap a room twice to go inside.'], ['The panel', 'Pull the top edge up for more space or down to put it away.'], ['Mistakes', 'Undo takes back the last thing. Redo appears next to it.'], ['Live', 'Tap a person to ask them to do something. Tap furniture to see who could use it.'], ['The garden', 'Plants grow on their own and never spoil. Pick them and they get cooked.']].map(([t, d]) => el('div', { style: { marginBottom: '12px' } }, el('b', { textContent: t }), el('div', { textContent: d }))), { tall: true }); }
async function openCredits() { const text = await fetch('credits.txt').then(r => r.text()).catch(() => 'The credits did not load.'); openSheet('credits', 'Credits', () => [el('p', { textContent: text, style: { whiteSpace: 'pre-wrap', fontSize: '13px' } })], { tall: true }); }
function facts() { const s = Math.min(120, painter.speed()); return `${BUILD}, ${home.rooms.length} rooms, ${room().items.length} pieces here, ${s ? s + ' frames a second' : 'speed not measured'}, picture level ${painter.level}`; }
const feedback = makeFeedback({ build: BUILD, store: () => store, save: saveSoon, openSheet, facts });

// ---------- save files and pictures ----------
async function share(file, title) { try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title }); return; } } catch (e) { if (e.name === 'AbortError') return; } const a = el('a', { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
function saveCopy() { saveNow(); share(new File([JSON.stringify({ game: 'dollhouse', v: 1, store: { homes: store.homes, current: store.current, seen: {} } })], 'dollhouse-homes.json', { type: 'application/json' }), 'Dollhouse homes'); }
const isHome = h => STYLES[h.style] && h.rooms?.length && h.people?.length && h.rooms.every(r => r.look?.wall && Array.isArray(r.items) && ROOM_TYPES[r.type] && STYLES[r.style] && r.w > 0 && r.d > 0) && h.people.every(p => p.body && p.face && p.top && p.bottom && Array.isArray(p.traits));
const picker = el('input', { type: 'file', accept: '.json,application/json', onchange: async () => { const f = picker.files[0]; picker.value = ''; if (!f) return; try { const d = JSON.parse(await f.text()); if (d.game !== 'dollhouse' || !d.store?.homes?.every(isHome)) throw new Error('not ours'); const fresh = d.store.homes.map(h => ({ ...h, id: newId(), room: 0, basket: h.basket ?? {} })).map(settleHome).slice(0, Math.max(0, MAX_HOMES - store.homes.length)); if (!fresh.length) { toast('You already have twelve homes. Remove one first.'); return; } store.homes.push(...fresh); await openHome(fresh[0]); toast(`${fresh.length} ${fresh.length === 1 ? 'home' : 'homes'} added`); } catch { toast('That file is not a Dollhouse copy'); } } });
const PHOTO_WIDTH = 1500;
async function takePhoto() {
  if (takePhoto.busy) return; takePhoto.busy = true; $('spin').hidden = true; guides.clear(); toast('Taking a picture'); await new Promise(r => setTimeout(r, 60)); const box = $('stage').getBoundingClientRect(), wasSelected = selected, live = painter.live; selected = null; drawMark(); painter.live = false;
  try { renderer.setPixelRatio(Math.min(3, PHOTO_WIDTH / box.width)); renderer.setSize(box.width, box.height); painter.resize(); painter.quickLight(); for (let i = 0; i < 40; i++) { painter.sample(); if (i % 5 === 4) await new Promise(r => setTimeout(r)); } painter.show(1); const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', .93)); openSheet('picture', 'Your picture', () => { const url = URL.createObjectURL(blob), img = el('img', { src: url, alt: 'Your room', style: { width: '100%', display: 'block', borderRadius: '3px' }, onload: () => URL.revokeObjectURL(url) }); return [el('div', { className: 'actions', style: { margin: '0 0 12px' } }, button('Save or send', () => share(new File([blob], 'dollhouse.jpg', { type: 'image/jpeg' }), 'Dollhouse'), 'solid')), img]; }, { tall: true }); } catch { toast('The picture did not work. Try again.'); } finally { takePhoto.busy = false; painter.live = live; selected = wasSelected; drawMark(); fitScreen(); painter.sceneChanged(); }
}

// ==================== OFFLINE AND UPDATES ====================
let registration = null, reloading = false;
async function startOffline() { if (!('serviceWorker' in navigator)) return; try { let had = Boolean(navigator.serviceWorker.controller); navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) { had = true; return; } if (!reloading) { reloading = true; saveNow(); location.reload(); } }); registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); watchForUpdate(); registration.addEventListener('updatefound', watchForUpdate); } catch { /* the game still plays, it only needs a connection */ } }
// A new version installs by itself: right away if nothing has been touched, otherwise when the game is left.
function watchForUpdate() { const ready = w => { if (w && navigator.serviceWorker.controller) { if (!touched) useNewVersion(); else toast('A new version is ready. It switches over next time you leave.'); } }; if (registration.waiting) { ready(registration.waiting); return; } const w = registration.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); }
function useNewVersion() { if (registration?.waiting) { saveNow(); registration.waiting.postMessage('use-new-version'); return true; } return false; }
async function checkForUpdate() { if (useNewVersion()) return; try { const page = await fetch('index.html?check=' + Date.now(), { cache: 'no-store' }); if (!page.ok) throw new Error('no page'); const newest = (await page.text()).match(/name="build" content="([^"]+)"/)?.[1]; if (!newest || newest === BUILD) { toast('You have the newest version'); return; } toast('Getting ' + newest); if (registration) { touched = false; await registration.update(); } else { saveNow(); location.reload(); } } catch { toast('Could not check. Try again when you are online.'); } }

// ==================== STARTING UP ====================
let lastTick = 0, lastGrow = 0;
function frame(now) { if (takePhoto.busy) { lastTick = now; return; } const dt = Math.min(.05, (now - lastTick) / 1000 || .016); lastTick = now; if (refit) { refit = false; fitScreen(); } glide(dt); if (life.group.visible) life.update(dt, mode !== 'live'); track(dt); if (mode === 'people' && now - painter.lastMove < 9e9) painter.lastMove = Math.max(painter.lastMove, now - 60); feedback.tick(dt, mode === 'live' && !sheet && !locked); if (now - lastGrow > 4000) { lastGrow = now; growAll(); if (sheet === 'plant') refreshSheet(); } if (painter.frame(now)) refit = true; }
function listen() {
  lockPage(); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && locked) lockView(false); });
  document.addEventListener('pointerdown', () => { touched = true; keepWheelColor(); }, true);
  canvas.addEventListener('pointerdown', startPress); canvas.addEventListener('pointermove', movePress); for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, endPress); canvas.addEventListener('wheel', e => { e.preventDefault(); goal = null; view.far = clamp(view.far * Math.exp(e.deltaY * .001), NEAREST, Math.max(farthest(), view.far)); aimCamera(); }, { passive: false }); canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('resize', fitScreen); addEventListener('pagehide', saveNow); document.addEventListener('visibilitychange', () => { if (document.hidden) { saveNow(); useNewVersion(); } else { growAll(); painter.sceneChanged(); } }); canvas.addEventListener('webglcontextrestored', () => { painter.makeRoomLight(); fitScreen(); painter.setTime(home.time); });
  for (const [id, act] of [['undo', undo], ['redo', redo], ['photo', takePhoto], ['menu', openMenu]]) { $(id).append(icon(id)); $(id).onclick = act; } $('close').append(icon('close')); $('close').onclick = () => closeSheet(); $('where').append(icon('down')); $('where').onclick = openRooms; $('where').setAttribute('aria-label', 'Go to another room'); listenViews(); listenSpin(); listenSheet(); document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
}
const measure = id => { const f = sizes[id]; if (f) return; const i = CATALOG.get(id), box = new T.Box3(); if (i.pack) { const o = packs[i.pack]?.getObjectByName(id); if (!o) return; box.setFromObject(o); } else { const o = buildMade(id); box.setFromObject(o); o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); } sizes[id] = { lo: box.min.toArray(), hi: box.max.toArray(), f: [] }; };
async function start() {
  let done = 0; const steps = 9, tick = p => p.then(v => { done++; if ($('meter')) $('meter').style.transform = `scaleX(${done / steps})`; return v; }), json = f => fetch(f).then(r => r.json()); renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: query.has('test') }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.autoClear = false;
  store = loadStore(); home = store.homes.find(h => h.id === store.current) ?? store.homes[0]; home.room = clamp(home.room ?? 0, -1, home.rooms.length - 1); canSave = storageWorks();
  [sizes, lamps, thumbs] = await Promise.all([tick(json('sizes.json')), tick(json('lamps.json').then(l => ({ ...l, lantern: { p: [[0, 1880, 0]], k: 2700, e: [] } }))), tick(json('thumbs.json').catch(() => ({}))), tick(loadSurfaces(loader)), tick(loadPeople()), tick(needPacks(room().items)), tick(needPacks([{ k: 'potted_plant_01' }]))]); for (const i of ITEMS) if (!i.pack || /potted|ceramic/.test(i.id)) measure(i.id);
  painter = new Painter(renderer, scene, camera, query); scene.add(itemGroup, mark); life = new Life({ room, walls: body => outdoors() ? home.rooms.flatMap(r => lotStrips(r, WALL + body)) : [], walkable: (x, z, body, walls) => outdoors() ? !walls.some(s => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) : (!room().shape || [[-1, -1], [1, 1], [-1, 1], [1, -1]].every(([a, b]) => insideRoom(room(), x + a * body, z + b * body))) && !(room().walls ?? []).some(w => blocksWay(w, x, z, body)), pieces: () => [...pieces.values()], pickCrop, useFood, say: t => { if (mode === 'live') $('status').textContent = t; } }); scene.add(life.group); lot = makeLot(lotHelp()); fitScreen(); showUndo(); $('loadtext').textContent = 'Putting the lights on'; await showHome(true); setMode('live', true); listen(); fitScreen(); freshView(); tick(Promise.resolve()); $('loading').remove(); if (!query.has('test')) renderer.setAnimationLoop(frame); if (!canSave) toast('This phone is not letting the game save. Keep a copy from the menu.'); saveSoon(); if (!query.has('test')) startOffline();
  needPacks(PACKS.map(p => ({ k: ITEMS.find(i => i.pack === p).id }))).then(() => { if (outdoors()) lot.refresh(); }).catch(() => {}); window.ready = true;
}
window.dollhouse = { get home() { return home; }, get store() { return store; }, get view() { return view; }, set view(v) { view = v; goal = null; aimCamera(); }, get painter() { return painter; }, get renderer() { return renderer; }, get life() { return life; }, get mode() { return mode; }, get lot() { return lot; }, feedback, goRoom, outdoors, get selected() { return selected; }, pieces, packs, frame, showHome, setMode, select, jumpTo, lockView, get follow() { return follow; }, get goal() { return goal; }, get locked() { return locked; }, get shell() { return shell; }, openHome, makeHome, makeRoom, newPerson, addToRoom, wholeRoom, closeUp, faceView, camera, sizes: () => sizes, buildObject, OUTFITS, undo, redress, resize };
start().catch(e => { console.error(e); $('loadtext').textContent = 'The house did not open. Check the connection, then close and open the game again.'; window.failed = String(e.stack ?? e); });
