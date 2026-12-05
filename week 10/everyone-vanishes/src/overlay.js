// The overlay: the opening title (~5 s) with PEOPLE ON EARTH under it (racing down from 8.3 billion to 1); then the big
// countdown to the jet at the top with PEOPLE ON EARTH: 1 as a small line above it; the gold popup; one caption per beat.
import { fmtPeople, countdownAt, popupAt, captionAt } from './timeline.js';

const smooth01 = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export function makeOverlay() {
  const counter = document.getElementById('counter');
  const value = counter.querySelector('.value');
  const small = document.getElementById('small');
  const count2 = document.getElementById('count2');
  const value2 = count2.querySelector('.value');
  const caption = document.getElementById('caption');
  const popup = document.getElementById('popup');
  const title = document.getElementById('title');
  const cover = document.getElementById('cover');
  const last = {};
  const text = (el, t) => { if (last[el.id] !== t) { el.textContent = t; last[el.id] = t; } };
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [counter, small, count2, caption, popup, title]) el.style.opacity = '0';
      return;
    }
    const hide = s.hide || 0, up = s.stackUp || 0;
    // under the title: PEOPLE ON EARTH racing to 1; once the title has gone it shrinks to a line at the top and the big number
    // is the countdown to the jet
    counter.style.top = `${(790 - 120 * up).toFixed(1)}px`;
    counter.style.opacity = ((1 - smooth01(up * 1.6)) * (1 - hide)).toFixed(3);
    text(value, fmtPeople(s.people));
    small.style.opacity = (smooth01((up - 0.3) / 0.7) * (1 - hide)).toFixed(3);
    count2.style.opacity = (smooth01((up - 0.25) / 0.75) * (1 - hide)).toFixed(3);
    count2.style.transform = `translateY(${((1 - up) * 18).toFixed(2)}px)`;
    text(value2, countdownAt(v));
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
