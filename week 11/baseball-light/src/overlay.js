// The overlay: the opening title and the YOU tag, the counter (pitch speed) with its one line (the real time left before the
// pitch reaches you) and the tag that says how much the picture is slowed, the gold popup, one caption per stop, and the white.
import { speedText, timeText, slowInfo, popupAt, captionAt } from './timeline.js';

export function makeOverlay() {
  const title = document.getElementById('title');
  const flash = document.getElementById('flash');
  const cover = document.getElementById('cover');
  const line = document.getElementById('line');
  const slow = document.getElementById('slow');
  const slowWrap = document.getElementById('slowwrap');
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
      for (const el of [title, flash, line, counter, caption, popup, you, slowWrap]) el.style.opacity = '0';
      return;
    }
    const hide = s.white || 0;
    const show = 1 - hide;
    counter.style.opacity = show.toFixed(3);
    const sp = speedText(v);
    text(value, sp);
    value.style.fontSize = `${Math.min(124, 920 / (sp.length * 0.6)).toFixed(1)}px`;
    const tt = timeText(v);
    if (tt) { text(line, tt); line.style.opacity = show.toFixed(3); } else line.style.opacity = '0';
    const si = slowInfo(v);
    if (si) {
      text(slow, si.text);
      slow.style.color = si.real ? '#9ff2c0' : '#ffd36b';
      slowWrap.style.opacity = (si.alpha * show).toFixed(3);
    } else slowWrap.style.opacity = '0';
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
    // the title leaves cleanly (a short fade, no blur drifting over the action)
    // the YOU tag over the batter's head, only while the title is up (frame 0 says who is in danger)
    if (s.you && s.title > 0.01) {
      you.style.opacity = (s.title * show).toFixed(3);
      you.style.transform = `translate(${(Math.min(Math.max(s.you.x + 30, 140), 880) - 120).toFixed(1)}px, ${(s.you.y - 70).toFixed(1)}px)`;
    } else you.style.opacity = '0';
    flash.style.opacity = Math.pow(hide, 1.4).toFixed(3);
  };
}
