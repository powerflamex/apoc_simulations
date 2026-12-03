// The overlay: the opening title and the YOU tag, the counter (pitch speed) with its one line (the real time left before the
// ball reaches you), the gold popup, one caption per stop, and the white.
import { speedText, timeText, popupAt, captionAt } from './timeline.js';

export function makeOverlay() {
  const title = document.getElementById('title');
  const flash = document.getElementById('flash');
  const cover = document.getElementById('cover');
  const line = document.getElementById('line');
  const caption = document.getElementById('caption');
  const popup = document.getElementById('popup');
  const counter = document.getElementById('counter');
  const you = document.getElementById('you');
  const value = counter.querySelector('.value');
  const last = {};
  const text = (el, t) => { if (last[el.id] !== t) { el.textContent = t; last[el.id] = t; } };
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [title, flash, line, counter, caption, popup, you]) el.style.opacity = '0';
      return;
    }
    const hide = s.white || 0;
    const show = 1 - hide;
    counter.style.opacity = show.toFixed(3);
    const sp = speedText(v);
    text(value, sp);
    value.style.fontSize = `${Math.min(124, 920 / (sp.length * 0.56)).toFixed(1)}px`;
    line.style.opacity = show.toFixed(3);
    text(line, timeText(v));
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
    title.style.opacity = (s.title || 0).toFixed(3);
    title.style.transform = `translateY(${((1 - (s.title || 0)) * -10).toFixed(2)}px)`;
    title.style.filter = (s.title || 0) < 1 ? `blur(${((1 - (s.title || 0)) * 8).toFixed(2)}px)` : 'none';
    // the YOU tag over the batter's head, only while the title is up (frame 0 says who is in danger)
    if (s.you && s.title > 0.01) {
      you.style.opacity = (s.title * show).toFixed(3);
      you.style.transform = `translate(${(Math.min(Math.max(s.you.x, 140), 880) - 120).toFixed(1)}px, ${(s.you.y - 80).toFixed(1)}px)`;
    } else you.style.opacity = '0';
    flash.style.opacity = Math.pow(hide, 1.4).toFixed(3);
  };
}
