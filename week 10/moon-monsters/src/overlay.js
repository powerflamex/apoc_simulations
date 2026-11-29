// The overlay: the opening title, the counter (what hangs where the Moon was, in Moons' weight) with its one line
// (TIME-LAPSE, only where the stop speeds up), the gold popup naming each new thing, a caption now and then, the
// white flash at every reset. Cover mode (?cover=1): the frame with the big title only.
import { fmtMoons, moonsAt, lineAt, popupAt, captionAt, STOPS } from './timeline.js';

export function makeOverlay() {
  const title = document.getElementById('title');
  const flash = document.getElementById('flash');
  const cover = document.getElementById('cover');
  const line = document.getElementById('line');
  const caption = document.getElementById('caption');
  const stamp = document.getElementById('stamp');
  const counter = document.getElementById('counter');
  const value = counter.querySelector('.value');
  let lastValue = '';
  const show = (el, item, hide) => {
    if (item) {
      if (el.textContent !== item.text) el.textContent = item.text;
      el.style.opacity = (item.alpha * (1 - hide)).toFixed(3);
      el.style.transform = `translateY(${item.rise.toFixed(2)}px)`;
    } else el.style.opacity = '0';
  };
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [title, flash, line, counter, caption, stamp]) el.style.opacity = '0';
      return;
    }
    const hide = Math.min(1, s.flash || 0);
    counter.style.opacity = (1 - hide).toFixed(3);
    const val = fmtMoons(moonsAt(v));
    if (val !== lastValue) { value.textContent = val; lastValue = val; }
    show(line, lineAt(v), hide);
    show(stamp, popupAt(v), hide);
    show(caption, captionAt(v), hide);
    title.style.opacity = (s.title || 0).toFixed(3);
    title.style.transform = `translateY(${((1 - (s.title || 0)) * -10).toFixed(2)}px)`;
    title.style.filter = (s.title || 0) < 1 ? `blur(${((1 - (s.title || 0)) * 8).toFixed(2)}px)` : 'none';
    flash.style.background = s.flashColor || '#fff';
    flash.style.opacity = Math.pow(hide, 1.4).toFixed(3);
  };
}
