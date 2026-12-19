// The overlay: the opening title (~4.7 s), the counter (YOU ARE / x1,000 LIGHTER) with its one line (your weight, then your
// speed), the TIME-LAPSE tag, the gold popups, the captions, the white flash. When the title goes, the counter stack slides
// up 330 px so the picture below it is free. Never a popup and a caption at once (captionAt returns null under a popup).
import { counterAt, captionAt, popupAt, POP } from './timeline.js';
import { smooth } from './util.js';

export const SLIDE = 330;

export function makeOverlay() {
  const title = document.getElementById('title');
  const flash = document.getElementById('flash');
  const cover = document.getElementById('cover');
  const line = document.getElementById('line');
  const tag = document.getElementById('tag');
  const popup = document.getElementById('popup');
  const caption = document.getElementById('caption');
  const counter = document.getElementById('counter');
  const label = counter.querySelector('.label');
  const value = counter.querySelector('.value');
  const valText = value.firstChild;
  const tail = value.querySelector('.tail');

  let lastV = '', lastL = '';
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [title, flash, line, counter, caption, popup, tag]) el.style.opacity = '0';
      return;
    }
    const hide = s.flash || 0;
    const up = -SLIDE * (1 - (s.title || 0));
    const c = counterAt(v);
    if (c.value !== lastV) {
      valText.textContent = c.value;
      lastV = c.value;
      // as big as it fits: 122 px until the number and LIGHTER get too wide, then shrunk
      value.style.fontSize = '122px'; tail.style.fontSize = '56px';
      const w = value.scrollWidth;
      if (w > 1010) { const k = 1010 / w; value.style.fontSize = `${Math.floor(122 * k)}px`; tail.style.fontSize = `${Math.floor(56 * k)}px`; }
    }
    if (label.textContent !== c.label) label.textContent = c.label;
    counter.style.transform = `translateY(${up.toFixed(2)}px)`;
    counter.style.opacity = (1 - hide).toFixed(3);
    if (c.line !== lastL) {
      line.textContent = c.line; lastL = c.line;
      line.style.fontSize = '46px';
      const w = line.scrollWidth;
      if (w > 1000) line.style.fontSize = `${Math.floor(46 * 1000 / w)}px`;
    }
    line.style.transform = `translateY(${up.toFixed(2)}px)`;
    line.style.opacity = (1 - hide).toFixed(3);
    tag.style.transform = `translateY(${up.toFixed(2)}px)`;
    tag.style.opacity = ((s.lapse || 0) * (1 - hide)).toFixed(3);
    if (s.tag && tag.textContent !== s.tag.text) tag.textContent = s.tag.text;
    // popups (gold, a phrase) rise in, steady size
    const p = popupAt(v);
    const pa = p ? smooth(0, 0.08, p.dt) * (1 - smooth(POP - 0.3, POP, p.dt)) * (1 - hide) : 0;
    popup.style.opacity = pa.toFixed(3);
    if (pa > 0) {
      if (popup.textContent !== p.say) {
        popup.textContent = p.say;
        popup.style.fontSize = '84px';
        const w = popup.scrollWidth;
        if (w > 720) popup.style.fontSize = `${Math.floor(84 * 720 / w)}px`;
      }
      popup.style.transform = `translateY(${(20 * (1 - smooth(0, 0.18, p.dt))).toFixed(1)}px)`;
    }
    const cp = captionAt(v);
    if (cp) {
      if (caption.textContent !== cp.text) caption.textContent = cp.text;
      caption.style.opacity = (cp.alpha * (1 - hide)).toFixed(3);
      caption.style.transform = `translateY(${cp.rise.toFixed(2)}px)`;
    } else caption.style.opacity = '0';
    title.style.opacity = (s.title || 0).toFixed(3);
    title.style.transform = `translateY(${((1 - (s.title || 0)) * -10).toFixed(2)}px)`;
    title.style.filter = (s.title || 0) < 1 ? `blur(${((1 - (s.title || 0)) * 8).toFixed(2)}px)` : 'none';
    flash.style.opacity = Math.pow(hide, 1.4).toFixed(3);
  };
}
