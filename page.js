// Small helpers for building the page: buttons, chips, color swatches, icons and short messages.
import * as T from './three-kit.js';
import { cornerIsIn } from './plan.js';
export const $ = id => document.getElementById(id);
// ==================== PAGE HELPERS ====================
export function el(tag, props = {}, ...children) { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k === 'pressed') n.setAttribute('aria-pressed', Boolean(v)); else if (k === 'label') n.setAttribute('aria-label', v); else if (k === 'style') Object.assign(n.style, v); else n[k] = v; n.append(...children.filter(c => c !== null && c !== undefined && c !== false)); return n; }
export const button = (text, onclick, className = '') => el('button', { type: 'button', textContent: text, onclick, className });
const ICON = {
  goin: '<path d="M5 4h9v16H5M14 12h7M18 9l3 3-3 3"/>', home: '<path d="M3 11l9-7 9 7M6 9v11h12V9M10 20v-6h4v6"/>',
  draw: '<path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4"/>', move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>', erase: '<path d="M8 20l-5-5L14 4l6 6-10 10zM8 9l7 7M8 20h12"/>', wall: '<path d="M4 5h16v14H4zM4 12h16M10 5v7M15 12v7"/>',
  tune: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', arrow: '<path d="M12 19V6M6 12l6-6 6 6"/>', above: '<path d="M4 4h16v16H4zM4 12h7M11 4v16M15 9h5"/>', angle: '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>', fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9z"/>', full: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>', redo: '<path d="M15 7l5 5-5 5M20 12H10a5 5 0 000 10h2"/>', down: '<path d="M7 10l5 5 5-5"/>',
  live: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>', furnish: '<path d="M5 12V8a2 2 0 012-2h10a2 2 0 012 2v4M3 12h3v3h12v-3h3v6H3zM6 18v2M18 18v2"/>', room: '<path d="M4 5h11v5H4zM15 7h5v5h-9v3M11 15v5"/>', people: '<circle cx="12" cy="8" r="4"/><path d="M5 21c0-5 3-7 7-7s7 2 7 7"/>',
  undo: '<path d="M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-2"/>', photo: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  turn: '<path d="M19 12a7 7 0 11-2.5-5.4M19 4v4h-4"/>', color: '<path d="M12 3c4 5 6 7.5 6 11a6 6 0 01-12 0c0-3.500 2-6 6-11z"/>', copy: '<path d="M8 8h11v11H8zM5 15V5h10"/>', away: '<path d="M4 8h16v12H4zM3 4h18v4H3zM10 12h4"/>', done: '<path d="M5 13l5 5L20 7"/>', plant: '<path d="M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 14c0-3 2.500-5 7-5 0 3-3 5-7 5z"/>', size: '<path d="M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7"/>',
};
export const icon = name => { const s = el('span'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`; return s.firstChild; };
export function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('on'), 3000); }
export function chips(options, picked, act) { return el('div', { className: 'chips' }, ...options.map(([key, label]) => { const b = button(label, () => { for (const o of b.parentNode.children) o.setAttribute('aria-pressed', o === b); act(key); }); b.setAttribute('aria-pressed', key === picked); return b; })); }
// Plain names for colors, for anyone using the phone's screen reader.
function colorName(hex) {
  const { h, s, l } = new T.Color(hex).getHSL({}, T.SRGBColorSpace), shade = l < .28 ? 'Dark ' : l > .72 ? 'Pale ' : ''; if (s < .1) return l < .15 ? 'Black' : l > .9 ? 'White' : shade + 'gray';
  const d = h * 360, hue = d < 15 || d >= 345 ? 'red' : d < 45 ? (l < .45 ? 'brown' : 'tan') : d < 70 ? 'yellow' : d < 165 ? 'green' : d < 255 ? 'blue' : d < 300 ? 'purple' : 'pink'; return (shade + hue).replace(/^./, x => x.toUpperCase());
}
// Swatches first, then the wheel. "live" previews while the wheel is open; "act" keeps the choice.
export function swatches(colors, picked, act, live = act) {
  const box = el('div', { className: 'swatches' }), mark = n => { for (const o of box.children) o.setAttribute('aria-pressed', o === n); }; for (const c of colors) { const b = el('button', { type: 'button', label: colorName(c), style: { background: c }, onclick: () => { mark(b); act(c); } }); b.setAttribute('aria-pressed', c === picked); box.append(b); }
  const own = picked && !colors.includes(picked), input = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(picked ?? '') ? picked : '#8f9473', label: 'Pick any color', oninput: () => pick(), onchange: () => pick() }), wheel = el('label', { className: 'wheel' }, input); wheel.setAttribute('aria-pressed', Boolean(own)); box.append(wheel);
  // iPhone reports "change" on every step of the wheel, so the choice is kept once the finger rests.
  const pick = () => { mark(wheel); live(input.value); clearTimeout(swatches.timer); swatches.pending = () => act(input.value); swatches.timer = setTimeout(keepWheelColor, 500); };
  return box;
}
export function keepWheelColor() { clearTimeout(swatches.timer); const keep = swatches.pending; swatches.pending = null; keep?.(); }
export const group = (title, ...children) => el('div', {}, el('h3', { textContent: title }), ...children);


const CORNER_NAMES = { bl: 'back left', br: 'back right', fl: 'front left', fr: 'front right' }, OUTLINES = { bl: '14,5 27,5 27,27 5,27 5,14 14,14', br: '5,5 18,5 18,14 27,14 27,27 5,27', fl: '5,5 27,5 27,27 14,27 14,18 5,18', fr: '5,5 27,5 27,18 18,18 18,27 5,27' };
// A little drawing of a room with one corner pushed in. Pressed means this room has that corner pushed in.
export function shapeButton(room, corner, act) { const on = cornerIsIn(room, corner), b = el('button', { type: 'button', pressed: on, label: `${on ? 'Square off' : 'Push in'} the ${CORNER_NAMES[corner]} corner`, onclick: act }); b.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="${OUTLINES[corner]}"/></svg>`; return b; }
