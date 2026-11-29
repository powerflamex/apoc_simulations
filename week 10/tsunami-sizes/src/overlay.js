// The overlay: the opening title, the counter (the wave's height) with its one line (the countdown), the gold popup
// with each new height, a caption now and then, and the white.
import { heightAt, countdownAt, popupAt, captionAt } from './timeline.js';

export function makeOverlay() {
  const title = document.getElementById('title');
  const flash = document.getElementById('flash');
  const cover = document.getElementById('cover');
  const line = document.getElementById('line');
  const caption = document.getElementById('caption');
  const popup = document.getElementById('popup');
  const counter = document.getElementById('counter');
  const value = counter.querySelector('.value');
  let last = {};
  const text = (el, t) => { if (last[el.id] !== t) { el.textContent = t; last[el.id] = t; } };
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [title, flash, line, counter, caption, popup]) el.style.opacity = '0';
      return;
    }
    const hide = s.white || 0;
    const foam = s.foam || 0;
    const show = (1 - hide) * (1 - 0.85 * foam);
    counter.style.opacity = show.toFixed(3);
    text(value, heightAt(v));
    line.style.opacity = show.toFixed(3);
    text(line, countdownAt(v));
    const pp = popupAt(v);
    if (pp) {
      text(popup, pp.text);
      popup.style.opacity = (pp.alpha * (1 - hide)).toFixed(3);
      popup.style.transform = `translateY(${pp.rise.toFixed(2)}px)`;
    } else popup.style.opacity = '0';
    const cp = captionAt(v);
    if (cp) {
      text(caption, cp.text);
      caption.style.opacity = (cp.alpha * (1 - hide) * (1 - 0.6 * foam)).toFixed(3);
      caption.style.transform = `translateY(${cp.rise.toFixed(2)}px)`;
    } else caption.style.opacity = '0';
    title.style.opacity = (s.title || 0).toFixed(3);
    title.style.transform = `translateY(${((1 - (s.title || 0)) * -10).toFixed(2)}px)`;
    title.style.filter = (s.title || 0) < 1 ? `blur(${((1 - (s.title || 0)) * 8).toFixed(2)}px)` : 'none';
    flash.style.opacity = Math.pow(hide, 1.4).toFixed(3);
  };
}
