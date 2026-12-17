// The overlay: the counter KEIS LEFT with CREW STANDING: 5 of 5 under it, the question for the first ~4 s, the popups and the
// captions (never both at once; white on a dark backing as wide as the text), the roster down the left edge (black-and-white
// portraits, a green STANDING band on each) and the name tag over whoever's stand it is.
import { COUNT_LABEL, lineAt, popupAt, CREW, TAGS, fmt, storyV } from './timeline.js';
import { plan } from './plan.js';
import { clamp } from './util.js';

export function makeOverlay(portraits) {
  const $ = (id) => document.getElementById(id);
  const title = $('title'), cover = $('cover'), line = $('line'), caption = $('caption'), popup = $('popup'), counter = $('counter'), tag = $('tag');
  const label = counter.querySelector('.label'), value = counter.querySelector('.value');
  const roster = $('roster');
  const P = plan();
  const band = (cls, a) => { const d = document.createElement('div'); d.className = `band ${cls}`; d.textContent = a; return d; };
  CREW.forEach((c, i) => {
    const t = document.createElement('div'); t.className = 'tile'; t.style.top = `${i * 184}px`;
    t.appendChild(portraits[c.id]);
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = c.name; t.appendChild(nm);
    t.appendChild(band('ok', 'STANDING'));
    roster.appendChild(t);
  });
  const captionAt = (sv) => {
    if (popupAt(sv)) return null;
    for (const [a, b, text] of P.caps) {
      if (sv >= a - 0.01 && sv <= b + 0.01) {
        const fadeIn = clamp((sv - a) / 0.2), fadeOut = clamp((b - sv) / 0.15);
        return { text, alpha: Math.min(fadeIn, fadeOut), rise: (1 - fadeIn) * 14 };
      }
    }
    return null;
  };
  const last = {};
  const text = (el, t) => { if (last[el.id || el.className] !== t) { el.textContent = t; last[el.id || el.className] = t; } };
  return function update(v, s, project) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [title, line, counter, caption, popup, roster, tag]) el.style.opacity = '0';
      return;
    }
    const sv = storyV(v);
    const hide = s.hide || 0;
    counter.style.opacity = (1 - hide).toFixed(3);
    text(label, COUNT_LABEL); text(value, fmt(P.countAt(sv)));
    text(line, lineAt(sv));
    line.style.opacity = (1 - hide).toFixed(3);
    roster.style.opacity = (1 - hide).toFixed(3);
    const pp = popupAt(sv);
    if (pp) {
      text(popup, pp.text);
      popup.style.fontSize = `${Math.min(96, 660 / (0.74 * pp.text.length)).toFixed(1)}px`;
      popup.style.opacity = (pp.alpha * (1 - hide)).toFixed(3);
      popup.style.transform = `translateY(${pp.rise.toFixed(2)}px)`;
    } else popup.style.opacity = '0';
    const cp = captionAt(sv);
    if (cp) {
      text(caption, cp.text);
      caption.style.opacity = (cp.alpha * (1 - hide)).toFixed(3);
      caption.style.transform = `translateY(${cp.rise.toFixed(2)}px)`;
    } else caption.style.opacity = '0';
    title.style.opacity = ((s.title || 0) * (1 - hide)).toFixed(3);
    // the name tag over whoever's stand it is (kept out of the title, the popup and the caption)
    let shown = 0;
    for (const [a, b, id] of TAGS) {
      if (sv < a || sv >= b) continue;
      const p = project(id);
      if (!p) continue;
      const k = Math.min(clamp((sv - a) / 0.2), clamp((b - sv) / 0.2));
      text(tag, CREW.find((c) => c.id === id).name);
      const w = tag.offsetWidth || 200;
      const x = clamp(p.x - w / 2, 180, 890 - w), y = clamp(p.y - 64, 470, 1200);
      tag.style.left = `${x.toFixed(1)}px`; tag.style.top = `${y.toFixed(1)}px`;
      const busyTitle = (s.title || 0) > 0.05 && y < 840 && y + 56 > 520;
      const busyText = (pp || cp) && y < 860 && y + 56 > 520;
      shown = k * (1 - hide) * (busyTitle || busyText ? 0 : 1);
    }
    tag.style.opacity = shown.toFixed(3);
  };
}
