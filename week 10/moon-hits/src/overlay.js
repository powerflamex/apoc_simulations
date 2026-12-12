// The overlay: the countdown at the top (MARS HITS IN mm:ss; after the touch THE FIRE REACHES YOU IN n SEC), the question under
// it for the first ~5 s (frame 0 is the title and that one number), then the one line under the counter (TIME-LAPSE / SLOW
// MOTION), the gold popups and the captions (never both at once) where the title was, and the white at the end.
import { counterAt, lineAt, popupAt, captionAt } from './timeline.js';
import { smooth } from './util.js';

export function makeOverlay() {
  const title = document.getElementById('title');
  const flash = document.getElementById('flash');
  const cover = document.getElementById('cover');
  const line = document.getElementById('line');
  const caption = document.getElementById('caption');
  const popup = document.getElementById('popup');
  const counter = document.getElementById('counter');
  const label = counter.querySelector('.label');
  const value = counter.querySelector('.value');
  let last = {};
  const text = (el, t) => { if (last[el.id] !== t) { el.textContent = t; last[el.id] = t; } };
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [title, flash, line, counter, caption, popup]) el.style.opacity = '0';
      return;
    }
    const hide = s.hide || 0;
    counter.style.opacity = (1 - hide).toFixed(3);
    const c = counterAt(v);
    text(label, c.label); text(value, c.value);
    // the counter's label grows a little smaller when it gets long (THE FIRE REACHES YOU IN)
    label.style.fontSize = c.label.length > 16 ? '32px' : '36px';
    const ln = lineAt(v);
    text(line, ln);
    line.style.opacity = ((s.lineK || 0) * (1 - hide) * (ln ? 1 : 0)).toFixed(3);
    const pp = popupAt(v);
    if (pp) {
      text(popup, pp.text);
      popup.style.fontSize = `${Math.min(124, 720 / (0.58 * pp.text.length)).toFixed(1)}px`;
      popup.style.opacity = (pp.alpha * (1 - hide)).toFixed(3);
      popup.style.transform = `translateY(${pp.rise.toFixed(2)}px)`;
      popup.style.top = s.popTop != null ? `${s.popTop.toFixed(0)}px` : '';
    } else popup.style.opacity = '0';
    const cp = captionAt(v);
    if (cp) {
      text(caption, cp.text);
      caption.style.opacity = (cp.alpha * (1 - hide)).toFixed(3);
      caption.style.transform = `translateY(${cp.rise.toFixed(2)}px)`;
      caption.style.top = s.capTop != null ? `${s.capTop.toFixed(0)}px` : '';
    } else caption.style.opacity = '0';
    title.style.opacity = ((s.title || 0) * (1 - hide)).toFixed(3);
    title.style.transform = `translateY(${((1 - (s.title || 0)) * -10).toFixed(2)}px)`;
    title.style.filter = (s.title || 0) < 1 ? `blur(${((1 - (s.title || 0)) * 8).toFixed(2)}px)` : 'none';
    flash.style.opacity = '0';
    void smooth;
  };
}
