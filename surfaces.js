// Every material in the game: library surfaces, wall paint, printed cloth and wallpaper.
import * as T from './three-kit.js';

export const FINISH = {};                     // plain facts about each library surface: color, shine, name
const library = {}, pictures = {}, printed = {};
const SOFTER = { walnut: '#75563f', birch: '#c9a67c', oakroot: '#5a3f2c', mahogany: '#5b3527' };
const BRIGHT = { milk: ['#fff3d8', 0, .3], frost: ['#eef4f8', 0, .3], silvered: ['#c9d2d4', .95, .07], signalwhite: ['#f4f2ec', 0, .5] };     // lamp glass and mirrors keep these exact colors     // the library's woods are too orange for these rooms

export async function loadSurfaces(loader) {
  const [scene, facts] = await Promise.all([loader.loadAsync('surfaces.glb'), fetch('finishes.json').then(r => r.json())]);
  Object.assign(FINISH, facts); for (const [name, color] of Object.entries(SOFTER)) FINISH[name].c = color;
  scene.scene.traverse(o => { if (o.isMesh) library[o.material.name] = o.material; });
  await Promise.all(['plaster', 'plaster-bumps', 'parquet', 'parquet-bumps'].map(async n => { pictures[n] = await new T.TextureLoader().loadAsync(n + '.jpg'); }));
}
export function picture(name, repeat, isColor) {
  const t = pictures[name].clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4; if (isColor) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
}
// A copy of a library surface in any color. "to" is another surface's name or a color.
export function surface(name, to) {
  const m = (library[name] ?? library[FINISH[to] ? to : ''] ?? new T.MeshStandardMaterial({ color: FINISH[name]?.c ?? '#ffffff', roughness: FINISH[name]?.r ?? .7, metalness: FINISH[name]?.m ?? 0 })).clone(); m.name = name;
  if (BRIGHT[name]) { const [c, metal, rough] = BRIGHT[name]; m.map = m.roughnessMap = m.metalnessMap = null; m.color.set(c); m.metalness = metal; m.roughness = rough; }
  if (m.transmission) { m.transmission = 0; m.transparent = true; m.opacity = .16; m.roughness = .05; m.depthWrite = false; }
  const look = to ?? (SOFTER[name] ? name : null);
  if (look) { const f = FINISH[look]; m.color.set(f ? f.c : look); if (f) { m.roughness = f.r; m.metalness = f.m; } }
  if (name.startsWith('ph-') && /leaves|_04/.test(name)) { m.transparent = false; m.alphaTest = .45; m.side = T.DoubleSide; }
  return m;
}
export const clothPicture = name => library[name] ?? library.linen;
export const plain = (color, roughness = .6, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
const LIFT = 1.55;                             // the plaster picture is a little dark, so paint is lifted to match its swatch
export const plaster = (color, bump = .8, scale = .45) => new T.MeshStandardMaterial({ color: new T.Color(color).multiplyScalar(LIFT), roughness: .95, map: picture('plaster', scale, true), normalMap: picture('plaster-bumps', scale), normalScale: new T.Vector2(bump, bump) });
export const wood = color => { const m = surface('birch', color); m.roughness = .55; return m; };

// ---------- prints, drawn once and reused ----------
const PRINTS = {
  stripes: (g, s, ink) => { g.fillStyle = ink; for (let x = 0; x < s; x += s / 8) g.fillRect(x, 0, s / 16, s); },
  pinstripe: (g, s, ink) => { g.fillStyle = ink; for (let x = s / 32; x < s; x += s / 16) g.fillRect(x, 0, 2, s); },
  gingham: (g, s, ink) => { g.fillStyle = ink; g.globalAlpha = .5; for (let i = 0; i < s; i += s / 4) { g.fillRect(i, 0, s / 8, s); g.fillRect(0, i, s, s / 8); } g.globalAlpha = 1; },
  plaid: (g, s, ink) => { g.fillStyle = ink; for (const [at, w, a] of [[.06, .2, .45], [.33, .03, .9], [.4, .03, .9], [.6, .2, .45], [.86, .03, .9]]) { g.globalAlpha = a; g.fillRect(at * s, 0, w * s, s); g.fillRect(0, at * s, s, w * s); } g.globalAlpha = 1; },
  dots: (g, s, ink) => { g.fillStyle = ink; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc((i + .25 + (j % 2) * .5) * s / 4, (j + .5) * s / 4, s * .026, 0, 7); g.fill(); } },
  meadow: (g, s, ink) => scatter(g, s, 26, (x, y, i) => flower(g, x, y, s * (.022 + (i % 3) * .008), i % 4 ? 5 : 6, ink, i)),
  vine: (g, s, ink) => { g.strokeStyle = ink; g.lineWidth = s * .006; for (const x0 of [.25, .75]) { g.beginPath(); for (let y = 0; y <= s; y += 4) g.lineTo((x0 + .09 * Math.sin(y / s * 6.283)) * s, y); g.stroke(); for (let k = 0; k < 10; k++) { const y = (k + .5) / 10, x = x0 + .09 * Math.sin(y * 6.283); leaf(g, x * s, y * s, s * .075, (k % 2 ? 1 : -1) * 1.0 + (k % 2 ? 0 : Math.PI), ink); } } },
  damask: (g, s, ink) => { for (const [cx, cy] of [[.25, .25], [.75, .75], [.25, 1.25], [1.25, .25], [-.25, .75], [.75, -.25]]) for (let k = 0; k < 8; k++) leaf(g, cx * s, cy * s, s * (k % 2 ? .1 : .17), k * Math.PI / 4 - Math.PI / 2, ink); },
  herringbone: (g, s, ink) => { g.strokeStyle = ink; g.lineWidth = s * .012; for (let c = 0; c < 8; c++) for (let y = -1; y < 17; y++) { const x = c * s / 8, u = c % 2 ? 1 : -1; g.beginPath(); g.moveTo(x, (y + (u > 0 ? 0 : 1)) * s / 16); g.lineTo(x + s / 8, (y + (u > 0 ? 1 : 0)) * s / 16); g.stroke(); } },
  arches: (g, s, ink) => { g.strokeStyle = ink; g.lineWidth = s * .014; for (let i = 0; i < 4; i++) for (let j = -1; j < 5; j++) for (const r of [.12, .085, .05]) { g.beginPath(); g.arc((i + .5 + (j % 2 ? .5 : 0)) * s / 4, (j + 1) * s / 4 * .999, r * s, Math.PI, 0); g.stroke(); if (i === 3 && j % 2) { g.beginPath(); g.arc(0, (j + 1) * s / 4, r * s, Math.PI, 0); g.stroke(); } } },
};
export const PRINT_NAMES = { plain: 'Plain', stripes: 'Stripes', pinstripe: 'Pinstripe', gingham: 'Gingham', plaid: 'Plaid', dots: 'Dots', meadow: 'Small flowers', herringbone: 'Herringbone' };
export const PAPER_NAMES = { vine: 'Climbing vine', damask: 'Damask', meadow: 'Meadow', stripes: 'Wide stripe', pinstripe: 'Pinstripe', arches: 'Arches', gingham: 'Gingham', herringbone: 'Herringbone' };
function scatter(g, s, n, draw) { let seed = 5; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, spots = []; for (let tries = 0; spots.length < n && tries < 900; tries++) { const x = r(), y = r(); if (spots.every(([a, b]) => { const dx = Math.min(Math.abs(a - x), 1 - Math.abs(a - x)), dy = Math.min(Math.abs(b - y), 1 - Math.abs(b - y)); return dx * dx + dy * dy > .019; })) spots.push([x, y]); } spots.forEach(([x, y], i) => { for (const ox of [-1, 0, 1]) for (const oy of [-1, 0, 1]) draw((x + ox) * s, (y + oy) * s, i); }); }
function flower(g, x, y, r, petals, ink, i) { g.fillStyle = ink; for (let k = 0; k < petals; k++) { const a = k * 6.283 / petals + i; g.beginPath(); g.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r * .72, r * .42, a, 0, 7); g.fill(); } leaf(g, x, y + r, r * 2.6, 1.2 + (i % 2) * .8, ink); }
function leaf(g, x, y, length, angle, ink) { g.fillStyle = ink; g.save(); g.translate(x, y); g.rotate(angle); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(length * .5, -length * .34, length, 0); g.quadraticCurveTo(length * .5, length * .34, 0, 0); g.fill(); g.restore(); }
// The print is baked as ground plus a second tone, so one swatch recolors the whole cloth.
export function print(name, perMetre, second = '#ffffff', ground = null) {
  const key = name + second + ground; if (!printed[key]) { const s = 512, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'); g.fillStyle = ground ?? '#ffffff'; g.fillRect(0, 0, s, s); PRINTS[name](g, s, second); const kept = Object.keys(printed); if (kept.length >= 24) delete printed[kept[0]]; printed[key] = c; }
  const t = new T.CanvasTexture(printed[key]); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(perMetre, perMetre); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const wallpaper = (name, color, second) => new T.MeshStandardMaterial({ roughness: .9, map: print(name, 1.7, second, color), normalMap: picture('plaster-bumps', .45), normalScale: new T.Vector2(.25, .25) });
// Square tiles with grout. "second" makes a checkerboard.
export function tiles(color, second, size = .4) {
  const s = 512, n = 4, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'); g.fillStyle = '#b3ada2'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const base = new T.Color((i + j) % 2 && second ? second : color).offsetHSL(0, 0, (((i * 7 + j * 13) % 5) - 2) * .008); g.fillStyle = '#' + base.getHexString(); g.fillRect(i * s / n + 2, j * s / n + 2, s / n - 4, s / n - 4); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.repeat.setScalar(1 / (n * size)); return new T.MeshStandardMaterial({ map: t, roughness: .32 });
}
export function throwAway(m) { for (const k of ['map', 'normalMap']) if (m[k] && !Object.values(library).some(l => l[k] === m[k])) m[k].dispose(); m.dispose(); }
