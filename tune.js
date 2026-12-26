// Exact control: small steps, press-and-hold buttons, and measurements in feet and inches.
import { chips, el, icon } from './page.js';

export const INCH = .0254, HALF_FOOT = INCH * 6;
const STEPS = { 1: '1 inch', 6: '6 inches', 12: '1 foot' }, HOLD_AFTER = 380, REPEAT_MS = 90;
let inches = 1;
export const stepSize = () => inches * INCH, onHalfFoot = v => Math.round(v / HALF_FOOT) * HALF_FOOT;
export function feetInches(metres) { const all = Math.round(Math.abs(metres) / INCH), ft = Math.floor(all / 12), rest = all % 12; return ft ? rest ? `${ft} ft ${rest} in` : `${ft} ft` : `${rest} in`; }
export const stepChoice = () => el('div', { className: 'steprow' }, el('span', { textContent: 'Each tap' }), chips(Object.entries(STEPS), String(inches), k => { inches = Number(k); }));

// A button that acts at once and keeps going while it is held. begin and end wrap the whole press, so Undo takes it back in one go.
export function holdButton(content, label, { begin = () => {}, act, end = () => {}, className = '' }) {
  const b = el('button', { type: 'button', className: 'hold ' + className, label }, ...[content].flat()); let timer = null, down = false;
  const stop = () => { if (!down) return; down = false; clearTimeout(timer); clearInterval(timer); b.classList.remove('on'); end(); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); if (down) return; down = true; b.setPointerCapture(e.pointerId); b.classList.add('on'); begin(); act(); timer = setTimeout(() => { timer = setInterval(() => { if (!b.isConnected) stop(); else act(); }, REPEAT_MS); }, HOLD_AFTER); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, stop); b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); begin(); act(); end(); } }); b.addEventListener('click', e => { if (e.detail === 0) { begin(); act(); end(); } }); return b;
}
// Four arrows. go(x, y) gets -1, 0 or 1 for each; y grows toward the bottom of the screen. only: 'x', 'y' or both.
export function arrows(go, { begin, end, only = 'xy', names = ['left', 'right', 'up', 'down'] }) {
  const one = (name, x, y, spin) => { const i = icon('arrow'); i.style.transform = `rotate(${spin}deg)`; return holdButton(i, `Move ${name}`, { begin, end, act: () => go(x, y), className: 'arrow a' + spin }); };
  return el('div', { className: 'pad' + (only.length < 2 ? ' ' + only : '') }, ...(only.includes('y') ? [one(names[2], 0, -1, 0)] : []), ...(only.includes('x') ? [one(names[0], -1, 0, 270), one(names[1], 1, 0, 90)] : []), ...(only.includes('y') ? [one(names[3], 0, 1, 180)] : []));
}
// A value with a slider for quick changes and buttons for exact ones.
export function exactRow(label, { value, min, max, step, show, set, begin, end, wrap = false }) {
  const out = el('b', { textContent: show(value()) }), slide = el('input', { type: 'range', min, max, step, value: value(), label }), put = v => { set(Math.min(max, Math.max(min, v))); slide.value = value(); out.textContent = show(value()); }; let sliding = false; const by = d => { const v = value() + d; put(!wrap ? v : v > max ? min : v < min ? max : v); };
  slide.addEventListener('input', () => { if (!sliding) { sliding = true; begin(); } put(Number(slide.value)); }); slide.addEventListener('change', () => { if (sliding) { sliding = false; end(); } });
  return el('div', { className: 'exact' }, el('div', { className: 'exacthead' }, el('span', { textContent: label }), out), el('div', { className: 'exactline' }, holdButton('−', `${label}, a little less`, { begin, end, act: () => by(-step) }), slide, holdButton('+', `${label}, a little more`, { begin, end, act: () => by(step) })));
}
