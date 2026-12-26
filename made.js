// Pieces the game builds itself: kitchen units, fireplaces, inside walls, garden beds and the food that grows in them.
import * as T from './three-kit.js';
import { plain, plaster, wood } from './surfaces.js';
import { GARDEN, partsOfGarden } from './yard.js';
import { Boxes, HEIGHT, masonry } from './room.js';

const DEFAULTS = { cabinet: '#8fa08c', counter: '#a27f5c', metal: '#b48a4a', wall: '#f4ead9', wood: '#8a6a4b', clay: '#b5694a', mantel: '#5e4a3a' };
export const PART_KIND = { cabinet: 'paint', counter: 'wood', metal: 'metal', wall: 'paint', wood: 'wood', clay: 'paint', mantel: 'wood', leaves: 'leaves', petals: 'petals', bark: 'wood', stone: 'stone', trim: 'paint', door: 'paint', roof: 'paint', water: 'paint', sheet: 'cloth', towel: 'cloth', paint: 'paint' };
const shiny = c => plain(c, .3, 1), china = () => plain('#f4f1ea', .18);
function part(group, name, color, build, make = plain) { const b = new Boxes(make(color)); build(b); const m = b.done(group); if (m) { m.material.name = name; m.userData.part = name; } return m; }

// ---------- kitchen units: 60 cm deep, 92 cm tall, front toward +z ----------
const D = .6, TOP = .88;
function door(b, x, w, y, h, z) { b.add(w - .012, h, .02, x, y, z + .01, .004).add(w - .13, h - .13, .008, x, y + .065, z + .023, .003, .92); }
function unit(c, w, { drawers, sink, range, corner, island }) {
  const g = new T.Group(), front = D / 2 - .03, deep = island ? .86 : D;
  part(g, 'kick', '#2b2622', b => b.add(w, .08, deep - .1, 0, 0, -.02));
  part(g, 'cabinet', c.cabinet, b => {
    b.add(w, sink ? .6 : TOP - .08, deep - .04, 0, .08, -.01, .003); if (range) return; if (corner) { b.add(.3, .74, .02, -.12, .11, front - .005); return; }
    if (drawers) for (const [y, h] of [[.1, .3], [.41, .24], [.66, .2]]) b.add(w - .012, h, .02, 0, y, (island ? .4 : front) + .003, .004); else { const n = w > .55 ? 2 : 1, h = sink ? .54 : .74, z = island ? .4 : front - .005; for (let i = 0; i < n; i++) door(b, -w / 2 + (i + .5) * w / n, w / n, .11, h, z); if (island) for (let i = 0; i < 2; i++) door(b, -w / 2 + (i + .5) * w / 2, w / 2, .11, .74, -.45); }
  });
  if (!sink) part(g, 'counter', c.counter, b => { if (range) b.add(w, .04, .06, 0, TOP, -deep / 2 + .03); else b.add(w + (island ? .06 : 0), .04, deep + .03, 0, TOP, .005, .006); }, wood);
  if (sink) { part(g, 'counter', c.counter, b => b.add(.05, .04, D + .03, -w / 2 + .025, TOP, .005).add(.05, .04, D + .03, w / 2 - .025, TOP, .005).add(w, .04, .1, 0, TOP, -D / 2 + .04), wood); part(g, 'basin', '#f4f1ea', b => b.add(w - .1, .025, .5, 0, .69, .05, .01).add(w - .1, .24, .03, 0, .685, .3, .012).add(w - .1, .24, .03, 0, .685, -.2, .01).add(.03, .24, .5, -w / 2 + .065, .685, .05, .01).add(.03, .24, .5, w / 2 - .065, .685, .05, .01), () => china()); }
  part(g, 'metal', c.metal, b => {
    const z = (island ? .4 : front) + .045; if (range) { b.add(w - .12, .018, .02, 0, .7, z + .01, .008); return; } if (drawers) for (const y of [.3, .57, .79]) b.add(.14, .012, .02, 0, y, z, .005); else if (!corner) for (const s of w > .55 ? [-1, 1] : [1]) b.add(.012, .12, .02, w > .55 ? s * .045 : w / 2 - .06, sink ? .5 : .62, z, .005);
    if (sink) b.add(.03, .2, .03, 0, TOP + .04, -.24, .012).add(.024, .024, .2, 0, TOP + .22, -.15, .01).add(.022, .05, .022, 0, TOP + .19, -.06, .01).add(.02, .06, .02, -.11, TOP + .04, -.24, .008).add(.02, .06, .02, .11, TOP + .04, -.24, .008);
  }, shiny);
  if (range) {
    part(g, 'enamel', '#232527', b => b.add(w - .01, .72, .03, 0, .1, front + .002, .006).add(w - .01, .1, .035, 0, .8, front + .004, .006).add(w, .035, D, 0, TOP - .002, .0, .006), c2 => plain(c2, .25, .2)); part(g, 'window', '#0f1011', b => b.add(w - .2, .32, .006, 0, .28, front + .018, .003), c2 => plain(c2, .08));
    part(g, 'grate', '#17181a', b => { for (const x of [-w / 4, w / 4]) for (const z of [-.13, .13]) { b.add(.2, .014, .014, x, TOP + .045, z).add(.014, .014, .2, x, TOP + .045, z).add(.09, .012, .09, x, TOP + .032, z, .006); } }); part(g, 'knobs', c.metal, b => { for (let i = 0; i < 5; i++) b.add(.035, .035, .03, (i - 2) * w / 6.2, .83, front + .035, .012); }, shiny);
  }
  return g;
}
const cabinetOnWall = (c, w) => { const g = new T.Group(); part(g, 'cabinet', c.cabinet, b => { b.add(w, .7, .32, 0, 0, .16, .003); for (let i = 0; i < 2; i++) door(b, -w / 2 + (i + .5) * w / 2, w / 2, .02, .66, .32); }); part(g, 'metal', c.metal, b => b.add(.012, .1, .02, -.045, .08, .36, .005).add(.012, .1, .02, .045, .08, .36, .005), shiny); return g; };
const openShelf = c => { const g = new T.Group(); part(g, 'wood', c.wood, b => b.add(1.0, .035, .24, 0, .16, .12, .005), wood); part(g, 'metal', c.metal, b => { for (const x of [-.36, .36]) b.add(.018, .16, .018, x, 0, .012).add(.018, .018, .19, x, .142, .1); }, shiny); return g; };

// ---------- fireplaces ----------
let flames;
function flamePicture() {
  if (flames) return flames; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 192; g.globalCompositeOperation = 'lighter';
  for (const [x, h, w, tone] of [[128, 176, 46, '255,96,20'], [82, 128, 36, '255,84,16'], [176, 138, 38, '255,84,16'], [46, 78, 24, '230,60,10'], [212, 84, 24, '230,60,10'], [122, 126, 28, '255,170,60'], [166, 92, 22, '255,160,50'], [90, 84, 20, '255,160,50'], [128, 78, 18, '255,230,150']]) { const f = g.createLinearGradient(0, 192, 0, 192 - h); f.addColorStop(0, `rgba(${tone},.95)`); f.addColorStop(.6, `rgba(${tone},.6)`); f.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = f; g.beginPath(); g.moveTo(x - w * .7, 192); g.bezierCurveTo(x - w * 1.3, 192 - h * .4, x - w * .1, 192 - h * .55, x + w * .12, 192 - h); g.bezierCurveTo(x + w * .3, 192 - h * .6, x + w * 1.3, 192 - h * .4, x + w * .7, 192); g.fill(); }
  flames = new T.CanvasTexture(c); flames.colorSpace = T.SRGBColorSpace; return flames;
}
function fire(g, y, z) { const glow = new T.Mesh(new T.PlaneGeometry(.62, .46), new T.MeshBasicMaterial({ map: flamePicture(), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); glow.name = 'fire'; glow.position.set(0, y + .25, z + .03); g.add(glow); part(g, 'logs', '#4a3527', b => b.add(.5, .09, .09, 0, y, z - .05, .04).add(.42, .08, .08, .03, y + .08, z - .02, .035).add(.46, .08, .08, -.04, y, z + .06, .035)); }
function hearth(c, kind) {
  const g = new T.Group(), H = HEIGHT - .02, W = 1.4;
  if (kind === 'white') {
    part(g, 'wall', c.wall, b => { b.add(.24, 1.08, .26, -.56, 0, .13).add(.24, 1.08, .26, .56, 0, .13).add(1.36, .2, .26, 0, 1.0, .13).add(.3, .1, .3, -.56, 0, .15).add(.3, .1, .3, .56, 0, .15).add(.13, .74, .02, -.56, .2, .265).add(.13, .74, .02, .56, .2, .265).add(.9, .1, .02, 0, 1.05, .265).add(1.52, .03, .32, 0, 1.2, .16).add(1.62, .05, .37, 0, 1.23, .185, .012); }, x => plain(x, .45));
    part(g, 'surround', '#5a5f5d', b => b.add(.1, .92, .2, -.41, 0, .1).add(.1, .92, .2, .41, 0, .1).add(.9, .12, .2, 0, .88, .1), x => plain(x, .2)); part(g, 'dark', '#1f1b18', b => b.add(.76, .9, .02, 0, 0, .015), x => plain(x, 1)); part(g, 'slab', '#5a5f5d', b => b.add(1.5, .035, .72, 0, 0, .36), x => plain(x, .25)); fire(g, .05, .14); return g;
  }
  const hole = [[-.4, .4, -.1, .95]]; part(g, 'mortar', '#9a907f', b => b.add(.26, H, .4, -.55, 0, .2).add(.26, H, .4, .55, 0, .2).add(1.36, H - .95, .4, 0, .95, .2), x => plain(x, 1));
  const paint = c.paint ?? null; for (const m of [masonry(g, kind, W, H, .08, o => o.position.set(0, 0, .41), hole, paint), masonry(g, kind, .42, H, .07, o => { o.position.set(W / 2 - .02, 0, .21); o.rotation.y = Math.PI / 2; }, [], paint), masonry(g, kind, .42, H, .07, o => { o.position.set(-W / 2 + .02, 0, .21); o.rotation.y = Math.PI / 2; }, [], paint)]) m.userData.part = 'stone';
  part(g, 'dark', '#231e1a', b => b.add(.8, .95, .02, 0, 0, .02), x => plain(x, 1)); part(g, 'mantel', c.mantel, b => b.add(1.62, .11, .26, 0, 1.18, .5, .015), wood); part(g, 'slab', '#8f887c', b => b.add(1.5, .05, .55, 0, 0, .7, .015), x => plain(x, .9)); fire(g, .05, .2); return g;
}

// ---------- inside walls ----------
function innerWall(c, kind) {
  const g = new T.Group(), T1 = .12, L = 1.5, tall = kind === 'half' ? 1.05 : HEIGHT; let m;
  if (kind === 'arch') { const s = new T.Shape(); s.moveTo(-L / 2, 0); s.lineTo(-L / 2, tall); s.lineTo(L / 2, tall); s.lineTo(L / 2, 0); s.lineTo(.52, 0); s.lineTo(.52, 1.55); s.absarc(0, 1.55, .52, 0, Math.PI, false); s.lineTo(-.52, 0); s.closePath(); const e = new T.ExtrudeGeometry(s, { depth: T1, bevelEnabled: false, curveSegments: 20 }); e.translate(0, 0, -T1 / 2); m = new T.Mesh(e, plaster(c.wall)); }
  else m = new T.Mesh(new T.BoxGeometry(L, tall, T1).translate(0, tall / 2, 0), plaster(c.wall));
  m.castShadow = m.receiveShadow = true; m.material.name = 'wall'; m.userData.part = 'wall'; g.add(m);
  part(g, 'trim', '#efe9dc', b => { const runs = kind === 'arch' ? [[-.635, .23], [.635, .23]] : [[0, L]]; for (const [x, w] of runs) b.add(w, .11, T1 + .036, x, 0, 0, .004); if (kind === 'half') b.add(L + .04, .04, T1 + .08, 0, tall, 0, .01); }); return g;
}

// ---------- garden ----------
const leafPictures = {};
const LEAVES = {        // shapes drawn from the stem at the bottom to the tip at the top, in a unit square
  tomato: ['#4f7a35', g => { for (const [x, y, r, a] of [[.5, .86, .2, 0], [.27, .66, .16, -.9], [.73, .66, .16, .9], [.24, .42, .15, -1.1], [.76, .42, .15, 1.1], [.33, .22, .1, -1.2], [.67, .22, .1, 1.2]]) ragged(g, x, y, r, a, 5); }], strawberry: ['#4d8038', g => { for (const [x, y, r, a] of [[.5, .72, .26, 0], [.24, .5, .22, -1.2], [.76, .5, .22, 1.2]]) ragged(g, x, y, r, a, 7, .8); }],
  lettuce: ['#8cb552', g => { g.beginPath(); g.moveTo(.42, 0); for (let i = 0; i <= 40; i++) { const t = i / 40, a = Math.PI * (1.12 - 1.24 * t), r = .42 + .03 * Math.sin(i * 2.4); g.lineTo(.5 + Math.cos(a) * r, .53 + Math.sin(a) * r * 1.02); } g.lineTo(.58, 0); g.fill(); }], carrot: ['#5d8f3c', g => { g.lineWidth = .014; for (let k = 0; k < 13; k++) { const y = .22 + k * .058, w = .36 * Math.sin(Math.min(1, (1.03 - y) * 1.7)); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(.5, y - .06); g.lineTo(.5 + s * w, y + .06); g.stroke(); for (let j = 1; j < 5; j++) { const x = .5 + s * w * j / 5, yy = y - .06 + .12 * j / 5; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s * .035, yy + .07); g.stroke(); g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s * .06, yy - .015); g.stroke(); } } } }],
  corn: ['#6f9a44', g => { g.beginPath(); g.moveTo(.44, 0); g.quadraticCurveTo(.36, .45, .5, 1); g.quadraticCurveTo(.64, .45, .56, 0); g.fill(); }], pumpkin: ['#4c7a3c', g => { g.beginPath(); g.moveTo(.5, .12); for (let i = 0; i <= 50; i++) { const a = -Math.PI / 2 + .25 + (Math.PI * 2 - .5) * i / 50, r = .4 + .075 * Math.cos(a * 5 - 1.57) + .012 * Math.sin(i * 2.1); g.lineTo(.5 + Math.cos(a) * r, .5 + Math.sin(a) * r); } g.fill(); }],
  beans: ['#5b8c3d', g => { for (const [x, y, r, a] of [[.5, .7, .3, 0], [.26, .42, .24, -1.0], [.74, .42, .24, 1.0]]) ragged(g, x, y, r, a, 0, .72); }], basil: ['#5c9440', g => ragged(g, .5, .5, .46, 0, 0, .62)],
};
function ragged(g, x, y, r, turn, teeth, wide = .62) { g.save(); g.translate(x, y); g.rotate(-turn); g.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60 * Math.PI * 2, up = Math.cos(t), k = teeth ? 1 - .16 * Math.abs(Math.sin(t * teeth)) : 1; g.lineTo(Math.sin(t) * r * wide * k * (up > 0 ? 1 - up * .35 : 1), up * r * k); } g.fill(); g.restore(); }
function leafMaterial(kind) {
  if (!leafPictures[kind]) { const s = 256, c = document.createElement('canvas'), [color, draw] = LEAVES[kind]; c.width = c.height = s; const g = c.getContext('2d'); g.save(); g.translate(0, s); g.scale(s, -s); g.fillStyle = g.strokeStyle = color; g.lineWidth = .025; g.beginPath(); g.moveTo(.5, 0); g.lineTo(.5, .85); g.stroke(); draw(g); g.globalCompositeOperation = 'source-atop'; g.strokeStyle = 'rgba(214,232,170,.55)'; g.lineWidth = .016; g.beginPath(); g.moveTo(.5, 0); g.lineTo(.5, .92); g.stroke(); g.lineWidth = .008; for (let i = 1; i < 8; i++) for (const q of [-1, 1]) { g.beginPath(); g.moveTo(.5, i * .1); g.quadraticCurveTo(.5 + q * .2, i * .1 + .06, .5 + q * .36, i * .1 + .16); g.stroke(); } g.restore(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; leafPictures[kind] = t; }
  return new T.MeshStandardMaterial({ map: leafPictures[kind], alphaTest: .5, side: T.DoubleSide, roughness: .62, vertexColors: true });
}
// Leaves are curved cards: long and wide, bending down along their length and up at the sides.
class Foliage {
  constructor(seed) { this.seed = seed; this.pos = []; this.uv = []; this.color = []; this.index = []; }
  rnd(a = 0, b = 1) { this.seed = (this.seed * 16807) % 2147483647; return a + (b - a) * this.seed / 2147483647; }
  leaf(x, y, z, turn, lift, long, wide, bend = .5, cup = .15, tone = 1) {
    const n = this.pos.length / 3, c = Math.cos(turn), s = Math.sin(turn), rows = 4; let px = 0, py = 0, a = lift;
    for (let i = 0; i <= rows; i++) { if (i) { px += Math.cos(a) * long / rows; py += Math.sin(a) * long / rows; a -= bend / rows * 1.6; } for (let j = -1; j <= 1; j++) { const side = j * wide / 2, up = Math.abs(j) * cup * wide; this.pos.push(x + c * (px - Math.sin(a) * up) - s * side, y + py + Math.cos(a) * up, z + s * (px - Math.sin(a) * up) + c * side); this.uv.push(.5 + j / 2, i / rows); const t = tone * (.72 + .3 * i / rows); this.color.push(t, t, t); } }
    for (let i = 0; i < rows; i++) for (let j = 0; j < 2; j++) { const k = n + i * 3 + j; this.index.push(k, k + 3, k + 1, k + 1, k + 3, k + 4); } return [x + c * px, y + py, z + s * px];
  }
  mesh(kind) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3)); g.setIndex(this.index); g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) { const v = new T.Vector3().fromBufferAttribute(nn, i); if (v.y < 0) v.negate(); v.y += .6; v.normalize(); nn.setXYZ(i, v.x, v.y, v.z); } const m = new T.Mesh(g, leafMaterial(kind)); m.castShadow = m.receiveShadow = true; m.name = 'leaves'; m.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; return m; }
}
class Solids {              // stems, fruit and roots, one mesh with colors
  constructor() { this.parts = []; }
  add(g, color, x, y, z, rx = 0, ry = 0, rz = 0) { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1))); const c = new T.Color(color), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); g.setAttribute('color', new T.BufferAttribute(a, 3)); this.parts.push(g); return this; }
  stem(x, y, z, x2, y2, z2, r, color) { const a = new T.Vector3(x, y, z), b = new T.Vector3(x2, y2, z2), d = b.clone().sub(a), g = new T.CylinderGeometry(r * .75, r, d.length(), 6); g.translate(0, d.length() / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(T.Object3D.DEFAULT_UP, d.normalize())); return this.add(g, color, x, y, z); }
  mesh() { if (!this.parts.length) return null; const m = new T.Mesh(T.mergeGeometries(this.parts), new T.MeshStandardMaterial({ vertexColors: true, roughness: .42 })); m.castShadow = m.receiveShadow = true; return m; }
}
const ball = (r, squash = 1) => new T.SphereGeometry(r, 12, 9).scale(1, squash, 1);
const GROW = {              // k is size, 0 to 1. ripe adds the food.
  tomato(f, s, k, ripe) { const h = .95 * k; s.stem(.03, 0, 0, .03, h + .12 * k, 0, .008, '#b08d5e').stem(0, 0, 0, .01, h, .01, .008 * k + .003, '#5f7f3c'); for (let i = 0; i < 4 + 13 * k; i++) { const y = h * (.1 + .88 * i / (4 + 13 * k)); f.leaf(0, y, 0, i * 2.4, .5 + f.rnd(-.2, .3), .3 * k * f.rnd(.75, 1.1), .24 * k, 1.1, .08, f.rnd(.8, 1.15)); } if (ripe) for (let i = 0; i < 9; i++) { const a = i * 2.4 + .7, y = h * (.18 + i * .075), r = f.rnd(.026, .036); s.add(ball(r, .88), f.rnd() > .2 ? '#c2331f' : '#d9772c', Math.cos(a) * .1, y, Math.sin(a) * .1); } },
  lettuce(f, s, k) { for (let i = 0; i < 10 + 16 * k; i++) { const t = i / 26; f.leaf(0, .01, 0, i * 2.4, .2 + t * 1.25, .19 * k * (1.1 - t * .3), .19 * k, -.25 + t * .3, .26, .82 + .3 * t); } },
  carrot(f, s, k, ripe) { for (let i = 0; i < 5 + 8 * k; i++) f.leaf(0, .02, 0, i * 2.4, 1.1 + f.rnd(-.25, .25), .34 * k * f.rnd(.8, 1.1), .2 * k, .5, .05, f.rnd(.85, 1.15)); if (ripe) s.add(new T.SphereGeometry(.024, 10, 8).scale(1, .9, 1), '#d9742a', 0, .012, 0); },
  strawberry(f, s, k, ripe) { for (let i = 0; i < 6 + 10 * k; i++) { const a = i * 2.4, r = .03 + .05 * f.rnd(), h = .1 * k * f.rnd(.6, 1.2); s.stem(0, 0, 0, Math.cos(a) * r * 1.6, h, Math.sin(a) * r * 1.6, .003, '#6d9446'); f.leaf(Math.cos(a) * r * 1.6, h, Math.sin(a) * r * 1.6, a, .25, .13 * k, .14 * k, .5, .12, f.rnd(.85, 1.15)); } if (ripe) for (let i = 0; i < 7; i++) { const a = i * .9 + .3, g = new T.SphereGeometry(.019, 10, 8), p = g.attributes.position; for (let j = 0; j < p.count; j++) if (p.getY(j) < 0) p.setY(j, p.getY(j) * 1.6); g.computeVertexNormals(); s.add(g, '#c1272d', Math.cos(a) * .13, .035, Math.sin(a) * .13).add(new T.ConeGeometry(.014, .01, 6), '#5d8f3c', Math.cos(a) * .13, .055, Math.sin(a) * .13); } },
  corn(f, s, k, ripe) { const h = 1.45 * k; s.stem(0, 0, 0, 0, h, 0, .013 * k + .004, '#7c9b4c'); for (let i = 0; i < 4 + 8 * k; i++) f.leaf(0, h * (.08 + .8 * i / (4 + 8 * k)), 0, (i % 2) * Math.PI + f.rnd(-.4, .4), 1.05, .6 * k * f.rnd(.8, 1.1), .11 * k + .02, 1.5, .22, f.rnd(.85, 1.12)); if (k > .75) for (let i = 0; i < 7; i++) s.stem(0, h, 0, Math.cos(i * .9) * .08, h + .16, Math.sin(i * .9) * .08, .003, '#c9b06a'); if (ripe) for (const [y, a] of [[.55, .5], [.7, 3.5]]) { const x = Math.cos(a) * .035, z = Math.sin(a) * .035; s.add(new T.CapsuleGeometry(.026, .15, 4, 10), '#9db45c', x * 1.6, h * y, z * 1.6, Math.sin(a) * .3, 0, -Math.cos(a) * .3).add(new T.CapsuleGeometry(.02, .07, 4, 10), '#e4bd45', x * 2.7, h * y + .105, z * 2.7, Math.sin(a) * .3, 0, -Math.cos(a) * .3); } },
  pumpkin(f, s, k, ripe) { for (let i = 0; i < 4 + 12 * k; i++) { const a = i * 2.4, r = .34 * k * Math.sqrt((i + 1) / 16), h = .16 * k * f.rnd(.7, 1.3); s.stem(Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(a) * r, h, Math.sin(a) * r, .005, '#7d9a55'); f.leaf(Math.cos(a) * (r - .06), h, Math.sin(a) * (r - .06), a, .12, .24 * k, .24 * k, .35, .12, f.rnd(.8, 1.15)); } if (ripe) for (const [x, z, r] of [[.16, .2, .11], [-.2, -.08, .085]]) { const g = new T.SphereGeometry(r, 30, 14), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const a = Math.atan2(p.getZ(j), p.getX(j)), w = 1 - .075 * Math.abs(Math.cos(a * 5)) ** .6; p.setXYZ(j, p.getX(j) * w, p.getY(j) * .78, p.getZ(j) * w); } g.computeVertexNormals(); s.add(g, '#d0702a', x, r * .72, z).stem(x, r * 1.35, z, x + .02, r * 1.35 + .05, z, .013, '#7c7a45'); } },
  beans(f, s, k, ripe) { const h = 1.25 * k; for (let i = 0; i < 3; i++) s.stem(Math.cos(i * 2.1) * .13, 0, Math.sin(i * 2.1) * .13, 0, 1.4, 0, .006, '#a98a5f'); for (let i = 0; i < 5 + 20 * k; i++) { const t = i / 25, a = i * 2.4, r = .13 * (1 - t * .8); f.leaf(Math.cos(a) * r, h * t + .04, Math.sin(a) * r, a, .3, .15 * (.6 + .4 * k), .16 * (.6 + .4 * k), .7, .1, f.rnd(.82, 1.15)); } if (ripe) for (let i = 0; i < 14; i++) { const a = i * 2.4 + 1, y = .2 + i * .065; s.add(new T.CapsuleGeometry(.006, .1, 3, 6), '#7fa84a', Math.cos(a) * .15, y, Math.sin(a) * .15, .15, 0, .1); } },
  basil(f, s, k) { for (let j = 0; j < 3 + 4 * k; j++) { const a = j * 2.4, r = .035 * Math.sqrt(j), h = .2 * k * f.rnd(.75, 1.1), x = Math.cos(a) * r, z = Math.sin(a) * r; s.stem(x, 0, z, x * 1.6, h, z * 1.6, .003, '#7fa257'); for (let i = 0; i < 8; i++) f.leaf(x * 1.4, h * (.35 + .65 * (i >> 1) / 3), z * 1.4, a + i * 1.57 + (i >> 1) * .8, .45, .06 * k + .012, .042 * k + .008, .5, .25, f.rnd(.85, 1.2)); } },
};
// stage 0 to 3; 3 is ready to pick
export function growPlant(crop, stage, seed) { const f = new Foliage(seed * 7919 + 13), s = new Solids(), g = new T.Group(); GROW[crop](f, s, [.22, .5, .82, 1][stage], stage === 3); g.add(f.mesh(crop)); const m = s.mesh(); if (m) g.add(m); return g; }
export const PLOTS = { 'bed-long': [[-.7, -.17], [-.23, -.17], [.23, -.17], [.7, -.17], [-.7, .17], [-.23, .17], [.23, .17], [.7, .17]], 'bed-square': [[-.22, -.22], [.22, -.22], [-.22, .22], [.22, .22]], 'crop-pot': [[0, 0]] };
export const SOIL = { 'bed-long': .33, 'bed-square': .33, 'crop-pot': .34 };
const WIDE_CROPS = { pumpkin: 2, corn: 1, tomato: 1 };
export function plotsFor(id, crop) { const all = PLOTS[id]; return crop === 'pumpkin' && all.length > 4 ? [all[1], all[6]].map(([x], i) => [i ? .5 : -.5, 0]) : crop === 'pumpkin' && all.length > 1 ? [[0, 0]] : all; }
function bed(c, w, d) { const g = new T.Group(); part(g, 'wood', c.wood, b => { for (const y of [0, .12, .24]) b.add(w, .115, .035, 0, y, d / 2 - .018, .006, .92 + y).add(w, .115, .035, 0, y, -d / 2 + .018, .006, 1.05 - y).add(.035, .115, d - .07, w / 2 - .018, y, 0, .006).add(.035, .115, d - .07, -w / 2 + .018, y, 0, .006, .95); for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(.06, .38, .06, x * (w / 2 - .05), 0, z * (d / 2 - .05)); }, wood); soil(g, w - .07, d - .07, .33); return g; }
function soil(g, w, d, y, round) { const s = round ? new T.CircleGeometry(w / 2, 24) : new T.PlaneGeometry(w, d, 14, 8), p = s.attributes.position; if (!round) for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(i * 12.9) * .008); s.computeVertexNormals(); const m = new T.Mesh(s, plaster('#4a372a', 2.2, 2)); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; g.add(m); }
function pot(c, r, h) { const g = new T.Group(), pts = [[0, 0], [r * .68, 0], [r * .7, .01], [r * .9, h * .8], [r, h * .8], [r * 1.02, h], [r * .9, h], [r * .86, h * .86]].map(([x, y]) => new T.Vector2(x, y)), m = new T.Mesh(new T.LatheGeometry(pts, 28), plain(c.clay, .85)); m.material.side = T.DoubleSide; m.material.name = 'clay'; m.userData.part = 'clay'; m.castShadow = m.receiveShadow = true; g.add(m); soil(g, r * 1.78, 0, h * .87, true); return g; }

const BUILD = {
  unit: c => unit(c, .8, {}), 'unit-drawers': c => unit(c, .5, { drawers: true }), 'unit-sink': c => unit(c, .84, { sink: true }), 'unit-range': c => unit(c, .76, { range: true }), 'unit-corner': c => unit(c, .6, { corner: true }), island: c => unit(c, 1.5, { island: true }),
  'unit-wall': c => cabinetOnWall(c, .8), 'shelf-open': openShelf, 'hearth-stone': c => hearth(c, 'stone'), 'hearth-brick': c => hearth(c, 'brick'), 'hearth-white': c => hearth(c, 'white'),
  'inner-wall': c => innerWall(c, 'full'), 'inner-half': c => innerWall(c, 'half'), 'inner-arch': c => innerWall(c, 'arch'), column: c => { const g = new T.Group(); part(g, 'wood', c.wood, b => b.add(.16, HEIGHT, .16, 0, 0, 0, .01).add(.22, .16, .22, 0, 0, 0, .01).add(.22, .1, .22, 0, HEIGHT - .1, 0, .01), wood); return g; },
  'bed-long': c => bed(c, 1.95, .8), 'bed-square': c => bed(c, .95, .95), 'crop-pot': c => pot(c, .22, .39), 'herb-pot': c => { const g = pot(c, .065, .11), p = growPlant('basil', 3, 5); p.position.y = .095; p.scale.setScalar(.85); g.add(p); return g; },
};
export function buildMade(id, tint = {}) { if (GARDEN[id]) return GARDEN[id](tint); return BUILD[id]({ ...DEFAULTS, ...(id.startsWith('hearth') ? { wall: '#f1efe9', paint: tint.stone } : {}), ...tint }); }
export function madeParts(id) { if (GARDEN[id]) return partsOfGarden(id); const names = { unit: ['cabinet', 'counter', 'metal'], 'unit-wall': ['cabinet', 'metal'], 'shelf-open': ['wood', 'metal'], 'hearth-stone': ['mantel', 'stone'], 'hearth-brick': ['mantel', 'stone'], 'hearth-white': ['wall'], column: ['wood'], 'crop-pot': ['clay'], 'herb-pot': ['clay'] }; return names[id] ?? (id.startsWith('unit') || id === 'island' ? names.unit : id.startsWith('inner') ? ['wall'] : ['wood']); }
