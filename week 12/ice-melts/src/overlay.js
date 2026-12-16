// The overlay: the opening title (~5 s) with FLOORS UNDER WATER racing under it; then the counter moves to the top with
// one line under it (YOU ARE 20 FLOORS UP) and the small TIME-LAPSE tag over it (REAL TIME for the last seconds); the gold
// popup; one caption per beat (never with a popup).
import { fmtFloors, popupAt, captionAt } from './timeline.js';

const smooth01 = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export function makeOverlay() {
  const counter = document.getElementById('counter');
  const value = counter.querySelector('.value');
  const unit = counter.querySelector('.unit');
  const tag = document.getElementById('tag');
  const caption = document.getElementById('caption');
  const popup = document.getElementById('popup');
  const title = document.getElementById('title');
  const cover = document.getElementById('cover');
  const last = {};
  const text = (el, t) => { if (last[el.id || el.className] !== t) { el.textContent = t; last[el.id || el.className] = t; } };
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [counter, tag, caption, popup, title]) el.style.opacity = '0';
      return;
    }
    const hide = s.hide || 0, up = s.stackUp || 0;
    counter.style.top = `${(800 - 654 * smooth01(up)).toFixed(1)}px`;
    counter.style.opacity = (1 - hide).toFixed(3);
    text(value, fmtFloors(v));
    unit.style.opacity = smooth01((up - 0.5) / 0.5).toFixed(3);
    tag.style.opacity = (smooth01((up - 0.6) / 0.4) * (1 - hide)).toFixed(3);
    text(tag, s.real > 0.5 ? 'REAL TIME' : 'TIME-LAPSE');
    tag.style.color = s.real > 0.5 ? '#ffd98a' : '#ffffff';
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
