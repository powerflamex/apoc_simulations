// The overlay: the opening title (~5 s) with PEOPLE ON EARTH under it (racing down from 8.3 billion to 1), then the counter
// slides up into the title's place; its one line (the countdown to the jet, from 0:12); the gold popup; one caption per beat.
import { fmtPeople, lineAt, popupAt, captionAt } from './timeline.js';

export function makeOverlay() {
  const counter = document.getElementById('counter');
  const value = counter.querySelector('.value');
  const line = document.getElementById('line');
  const caption = document.getElementById('caption');
  const popup = document.getElementById('popup');
  const title = document.getElementById('title');
  const cover = document.getElementById('cover');
  const last = {};
  const text = (el, t) => { if (last[el.id] !== t) { el.textContent = t; last[el.id] = t; } };
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [counter, line, caption, popup, title]) el.style.opacity = '0';
      return;
    }
    const hide = s.hide || 0, up = s.stackUp || 0;
    counter.style.top = `${(790 + (300 - 790) * up).toFixed(1)}px`;
    counter.style.opacity = (1 - hide).toFixed(3);
    text(value, fmtPeople(s.people));
    const ln = lineAt(v);
    text(line, ln);
    line.style.opacity = (ln ? 1 - hide : 0).toFixed(3);
    const pp = popupAt(v);
    if (pp) {
      text(popup, pp.text);
      popup.style.opacity = (pp.alpha * (1 - hide)).toFixed(3);
      popup.style.transform = `translateY(${pp.rise.toFixed(2)}px)`;
    } else popup.style.opacity = '0';
    const cp = captionAt(v);
    if (cp) {
      text(caption, cp.text);
      caption.style.opacity = (cp.alpha * (1 - hide)).toFixed(3);
      caption.style.transform = `translateY(${cp.rise.toFixed(2)}px)`;
    } else caption.style.opacity = '0';
    title.style.opacity = ((s.title || 0) * (1 - hide)).toFixed(3);
    title.style.transform = `translateY(${((1 - (s.title || 0)) * -10).toFixed(2)}px)`;
    title.style.filter = (s.title || 0) < 1 ? `blur(${((1 - (s.title || 0)) * 8).toFixed(2)}px)` : 'none';
  };
}
