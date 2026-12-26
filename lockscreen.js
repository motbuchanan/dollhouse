// Keeps the page itself still: no page zoom, no bounce, no double-tap zoom. Only the game's own camera moves.
const SCROLLS = '#body, .strip, #who, textarea';
export function lockPage() {
  const stop = e => e.preventDefault(), firm = { passive: false };
  for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(t, stop, firm);
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || !e.target.closest?.(SCROLLS)) { if (e.cancelable && e.target.type !== 'range') e.preventDefault(); } }, firm);
  document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, firm);
  // The phone may lift the page to show a text box above its keyboard. Everything goes back when typing ends.
  const typing = () => document.activeElement?.matches('input[type=text], input[type=tel], textarea'), settle = () => { if (!typing() && (scrollX || scrollY)) scrollTo(0, 0); };
  addEventListener('scroll', settle); document.addEventListener('focusout', () => setTimeout(settle, 80));
}
// Computers and Android phones can also hide their own bars. An iPhone already does when the game is on the Home Screen.
export function askFullScreen(on) { const d = document; if (on) d.documentElement.requestFullscreen?.().catch(() => {}); else if (d.fullscreenElement) d.exitFullscreen().catch(() => {}); }
