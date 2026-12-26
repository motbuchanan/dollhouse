// Helps things line up: finds lines to snap to, measures the space around a piece, and draws both over the room.
import { edgesOf, OUTWARD, rectsOf } from './plan.js';
import { feetInches } from './tune.js';

const SVG = 'http://www.w3.org/2000/svg', LOOK_WITHIN = 3.2;      // metres: how far away a neighbour can be and still line things up
// box: [x, z, half width, half depth]. Returns the shift that lines the box up with a neighbour, and the line it lines up with.
export function lineUp(box, others, slack) {
  const [x, z, rx, rz] = box, near = others.filter(o => Math.abs(o[0] - x) < LOOK_WITHIN && Math.abs(o[1] - z) < LOOK_WITHIN), best = (mine, theirs, across, axis) => { let found = null; for (const o of near) for (const t of theirs(o)) for (const m of mine) { const gap = t - m; if (Math.abs(gap) < slack && (!found || Math.abs(gap) < Math.abs(found.gap))) found = { gap, at: t, from: Math.min(across, o[axis]), to: Math.max(across, o[axis]) }; } return found; };
  return { x: best([x, x - rx, x + rx], o => [o[0], o[0] - o[2], o[0] + o[2]], z, 1), z: best([z, z - rz, z + rz], o => [o[1], o[1] - o[3], o[1] + o[3]], x, 0) };
}
// Space between a box and the walls: { left, right, back, front }, each { gap, at }
export function spaceAround(room, [x, z, rx, rz]) {
  const out = {}; for (const side of ['left', 'right', 'back', 'front']) { const flat = side === 'back' || side === 'front', u = flat ? x : z, v = flat ? z : x, sign = OUTWARD[side], wall = edgesOf(rectsOf(room), side).filter(e => u >= e.from && u <= e.to && (e.at - v) * sign >= -.02).sort((a, b) => Math.abs(a.at - v) - Math.abs(b.at - v))[0]; if (wall) out[side] = { gap: Math.max(0, Math.abs(wall.at - v) - (flat ? rz : rx)), at: wall.at }; } return out;
}
// svg: where to draw. onScreen(x, y, z) gives a place in pixels.
export function makeGuides(svg, onScreen) {
  const node = (tag, props) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); return n; };
  function line(a, b, className) { const [x1, y1] = onScreen(...a), [x2, y2] = onScreen(...b); return node('line', { x1, y1, x2, y2, class: className }); }
  function measure(a, b, metres) { const [x1, y1] = onScreen(...a), [x2, y2] = onScreen(...b), t = node('text', { x: (x1 + x2) / 2, y: (y1 + y2) / 2 - 5, 'text-anchor': 'middle' }); t.textContent = feetInches(metres); return metres < .012 ? [] : [line(a, b, 'gap'), t]; }
  const show = parts => { svg.replaceChildren(...parts.flat()); };
  function floor(box, y, spaces, lined) {
    const [x, z, rx, rz] = box, out = [], side = spaces.left && (!spaces.right || spaces.left.gap <= spaces.right.gap) ? 'left' : 'right', end = spaces.back && (!spaces.front || spaces.back.gap <= spaces.front.gap) ? 'back' : 'front', s = spaces[side], e = spaces[end]; if (s) out.push(measure([x + OUTWARD[side] * rx, y, z], [s.at, y, z], s.gap)); if (e) out.push(measure([x, y, z + OUTWARD[end] * rz], [x, y, e.at], e.gap));
    if (lined?.x) out.push(line([lined.x.at, y, lined.x.from - .4], [lined.x.at, y, lined.x.to + .4], 'lined')); if (lined?.z) out.push(line([lined.z.from - .4, y, lined.z.at], [lined.z.to + .4, y, lined.z.at], 'lined')); show(out);
  }
  return { show, line, measure, floor, clear: () => svg.replaceChildren() };
}
