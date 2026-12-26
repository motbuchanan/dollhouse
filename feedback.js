// "Tell us what you think": one question at a time, answered with a tap. Nothing has to be typed.
import { button, el, toast } from './page.js';

const QUESTIONS = [
  { id: 'feel', short: 'Overall', ask: 'How is it so far?', one: true, options: ['Love it', 'Like it', 'Getting there', 'Not for me'] },
  { id: 'best', short: 'Enjoyed', ask: 'What do you enjoy most?', hint: 'Tap as many as you like', options: ['Shaping the house', 'Decorating rooms', 'Planting the yard', 'Making people', 'Choosing clothes', 'Watching them live', 'Growing food'] },
  { id: 'bugs', short: 'Bugged by', ask: 'Did anything bug you?', hint: 'Tap as many as you like', options: ['Nothing', 'It is slow', 'Hard to find things', 'Hard to drag things', 'Something looks off', 'Too many steps', 'Words are too small'] },
  { id: 'off', short: 'Looks off', ask: 'What looks off?', hint: 'Tap as many as you like', only: a => a.bugs?.includes('Something looks off'), options: ['Faces', 'Hair', 'Bodies', 'Clothes', 'Furniture', 'Rooms', 'House outside', 'Plants', 'Colors'] },
  { id: 'next', short: 'Wants next', ask: 'What should come next?', hint: 'Tap your favorites', options: ['Upstairs', 'More house styles', 'More furniture', 'More clothes and hair', 'More plants', 'Pets', 'A budget', 'Winter', 'A town', 'Music and sound'] },
];
const ASK_AFTER = 5 * 60;      // seconds of play before the game asks by itself, once for each version

// game: { store(), save(), openSheet, closeSheet, facts() } where facts() describes the phone and the home.
export function makeFeedback(game) {
  let at = 0, card = null;
  const answers = () => { const s = game.store(); if (s.feedback?.build !== game.build) s.feedback = { build: game.build, a: s.feedback && !s.feedback.sent ? s.feedback.a : {}, asked: false, played: 0 }; return s.feedback; };
  const list = () => QUESTIONS.filter(q => !q.only || q.only(answers().a)), known = q => answers().a[q.id] ?? [];
  function choose(q, option) {
    const a = answers().a, now = known(q); answers().sent = false; if (q.one || option === 'Nothing') a[q.id] = now.includes(option) && !q.one ? [] : [option]; else a[q.id] = now.includes(option) ? now.filter(o => o !== option) : [...now.filter(o => o !== 'Nothing'), option]; game.save(); if (q.one || option === 'Nothing') { step(1); return; } draw();
  }
  function step(by) { at = Math.max(0, Math.min(list().length, at + by)); draw(); }
  function open(from = 0) { at = from; hideCard(); answers().asked = true; draw(); }
  function draw() { game.openSheet('feedback', 'Tell us what you think', () => at < list().length ? question(list()[at]) : finish(), { tall: true }); }
  function question(q) {
    const picked = known(q), n = list().length; return [
      el('p', { className: 'step', textContent: `${at + 1} of ${n}` }), el('div', { className: 'ask', textContent: q.ask }), q.hint && el('p', { textContent: q.hint }),
      el('div', { className: 'answers' + (q.one ? ' one' : '') }, ...q.options.map(o => el('button', { type: 'button', textContent: o, pressed: picked.includes(o), onclick: () => choose(q, o) }))),
      el('div', { className: 'actions' }, at > 0 && button('Back', () => step(-1), 'plain'), button(picked.length ? 'Next' : 'Skip', () => step(1), picked.length ? 'solid' : 'plain'))];
  }
  function finish() {
    const s = game.store(), note = el('textarea', { placeholder: 'Tap the microphone on the keyboard to say it instead', label: 'Add a note', value: answers().a.note ?? '', hidden: !answers().a.note, oninput: e => { answers().a.note = e.target.value; answers().sent = false; game.save(); } }), more = button('Add a note', () => { note.hidden = false; more.hidden = true; note.focus(); }, 'plain'); more.hidden = !note.hidden;
    return [el('div', { className: 'ask', textContent: 'All done. Tap Send.' }), el('p', { textContent: list().map(q => known(q).join(', ')).filter(Boolean).join('. ') || 'No answers yet.' }), el('div', { className: 'actions' }, button('Send', send, 'solid big')), el('div', { className: 'actions' }, button('Back', () => step(-1), 'plain'), more), note,
      el('details', { className: 'number' }, el('summary', { textContent: s.sendTo ? `Goes to ${s.sendTo}` : 'Always send to the same phone number' }), el('input', { type: 'tel', value: s.sendTo ?? '', placeholder: 'Phone number', label: 'Phone number for feedback', oninput: e => { s.sendTo = e.target.value.replace(/[^\d+]/g, ''); game.save(); } }), el('p', { textContent: 'Set this once and Send opens a text message that is already filled in. The number stays on this phone.' }))];
  }
  function words() { const a = answers().a; return ['Dollhouse feedback', ...list().map(q => `${q.short}: ${known(q).join(', ') || 'skipped'}`), a.note?.trim() && `Note: ${a.note.trim()}`, game.facts()].filter(Boolean).join('\n'); }
  async function send() {
    const text = words(), to = game.store().sendTo; answers().sent = true; game.save(); if (to) { location.href = `sms:${to}?&body=${encodeURIComponent(text)}`; return; }
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into a message.'); } catch { toast('This phone would not send it. Take a picture of this screen instead.'); }
  }

  // ---------- the game asks by itself, once ----------
  function hideCard() { card?.remove(); card = null; }
  function showCard() { answers().asked = true; game.save(); const q = QUESTIONS[0]; card = el('div', { id: 'pulse', role: 'dialog', label: q.ask }, el('div', { className: 'ask', textContent: q.ask }), button('Not now', hideCard, 'text'), el('div', { className: 'answers' }, ...q.options.map(o => button(o, () => { answers().a[q.id] = [o]; game.save(); open(1); })))); document.getElementById('stage').append(card); }
  function tick(dt, quiet) { if (card) { if (!quiet) hideCard(); return; } const f = answers(); if (f.asked) return; f.played = (f.played ?? 0) + dt; if (f.played > ASK_AFTER && quiet) showCard(); }
  return { open, tick, words, hideCard };
}
