// The overlay: the countdown KEIS REACH YOU IN 0:47 with CREW LEFT: n under it, the question for the first ~5 s, the gold
// popups (the voice lines, while they are said) and the one closing caption (never both at once), the roster down the left
// edge (black-and-white portraits; PRESUMED DEAD when taken) and the name tag over whoever is in danger.
import { counterAt, lineAt, popupAt, captionAt, CREW } from './timeline.js';
import { smooth, clamp } from './util.js';

export function makeOverlay(portraits) {
  const $ = (id) => document.getElementById(id);
  const title = $('title'), cover = $('cover'), line = $('line'), caption = $('caption'), popup = $('popup'), counter = $('counter'), tag = $('tag');
  const label = counter.querySelector('.label'), value = counter.querySelector('.value');
  const roster = $('roster');
  const tiles = CREW.map((c, i) => {
    const t = document.createElement('div'); t.className = 'tile'; t.style.top = `${i * 184}px`;
    const cv = portraits[c.id]; t.appendChild(cv);
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = c.name; t.appendChild(nm);
    const dead = document.createElement('div'); dead.className = 'dead';
    const l1 = document.createElement('div'); l1.textContent = 'PRESUMED'; const l2 = document.createElement('div'); l2.textContent = 'DEAD';
    dead.appendChild(l1); dead.appendChild(l2); t.appendChild(dead);
    roster.appendChild(t);
    return { t, cv, dead, c };
  });
  let last = {};
  const text = (el, t) => { if (last[el.id || el.className] !== t) { el.textContent = t; last[el.id || el.className] = t; } };
  return function update(v, s, project) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [title, line, counter, caption, popup, roster, tag]) el.style.opacity = '0';
      return;
    }
    const hide = s.hide || 0;
    counter.style.opacity = (1 - hide).toFixed(3);
    const c = counterAt(v);
    text(label, c.label); text(value, c.value);
    text(line, lineAt(v));
    line.style.opacity = (1 - hide).toFixed(3);
    roster.style.opacity = (1 - hide).toFixed(3);
    for (const T of tiles) {
      const k = smooth(T.c.tile, T.c.tile + 0.15, v);
      T.dead.style.opacity = k.toFixed(3);
      T.cv.style.opacity = (1 - 0.45 * k).toFixed(3);
    }
    const pp = popupAt(v);
    if (pp) {
      text(popup, pp.text);
      popup.style.fontSize = `${Math.min(104, 700 / (0.74 * pp.text.length)).toFixed(1)}px`;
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
    // the name tag over whoever is in danger now
    let shown = 0;
    for (const C of CREW) {
      const [a, b] = C.danger;
      if (v < a || v >= b) continue;
      const p = project(C.id);
      if (!p) continue;
      const k = Math.min(clamp((v - a) / 0.2), clamp((b - v) / 0.2));
      text(tag, C.name);
      const w = tag.offsetWidth || 200;
      const x = clamp(p.x - w / 2, 180, 890 - w), y = clamp(p.y - 64, 470, 1240);
      tag.style.left = `${x.toFixed(1)}px`; tag.style.top = `${y.toFixed(1)}px`;
      // (not while the title or a popup holds the middle of the frame)
      const busy = Math.max((s.title || 0) * (y < 850 && y + 60 > 520 ? 1 : 0), popupAt(v) && y < 690 && y + 60 > 520 ? 1 : 0);
      shown = k * (1 - hide) * (1 - busy) * (captionAt(v) ? 0 : 1);
    }
    tag.style.opacity = shown.toFixed(3);
  };
}
