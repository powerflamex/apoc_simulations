// The overlay: the countdown THE POD LEAVES IN 0:46 with CREW CAUGHT: n of 4 under it, the question for the first ~5 s, the
// gold popups and the captions (never both at once), the roster down the left edge (black-and-white portraits that turn gold
// with the Kei face and a gold KEI band when caught; CaseOh's says ESCAPING in green) and the name tag over whoever you are
// after.
import { counterAt, lineAt, popupAt, captionAt, CREW, TAGS } from './timeline.js';
import { smooth, clamp } from './util.js';

export function makeOverlay(portraits) {
  const $ = (id) => document.getElementById(id);
  const title = $('title'), cover = $('cover'), line = $('line'), caption = $('caption'), popup = $('popup'), counter = $('counter'), tag0 = $('tag');
  // one name tag per crew member (two can show at once: Kreek and Mateo down the corridor past him)
  const TAG = {}; for (const C of CREW) { const t = tag0.cloneNode(); t.id = 'tag_' + C.id; t.className = 'tagc'; t.textContent = C.name; tag0.after(t); TAG[C.id] = t; }
  const label = counter.querySelector('.label'), value = counter.querySelector('.value');
  const roster = $('roster');
  const band = (cls, a) => { const d = document.createElement('div'); d.className = `band ${cls}`; d.textContent = a; return d; };
  const tiles = CREW.map((c, i) => {
    const t = document.createElement('div'); t.className = 'tile'; t.style.top = `${i * 184}px`;
    const cv = portraits[c.id]; t.appendChild(cv);
    let gold = null;
    if (portraits[c.id + 'Gold']) { gold = portraits[c.id + 'Gold']; gold.style.opacity = '0'; t.appendChild(gold); }
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = c.name; t.appendChild(nm);
    const esc = c.id === 'caseoh' ? band('esc', 'ESCAPING') : null;
    const kei = c.id === 'caseoh' ? null : band('kei', 'KEI');
    for (const b of [esc, kei]) if (b) t.appendChild(b);
    roster.appendChild(t);
    return { t, cv, esc, kei, gold, c };
  });
  let last = {};
  const text = (el, t) => { if (last[el.id || el.className] !== t) { el.textContent = t; last[el.id || el.className] = t; } };
  return function update(v, s, project) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [title, line, counter, caption, popup, roster, ...Object.values(TAG)]) el.style.opacity = '0';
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
      if (T.c.id === 'caseoh') { T.esc.style.opacity = '1'; continue; }
      const g = smooth(T.c.caught + 0.35, T.c.caught + 0.5, v);
      T.kei.style.opacity = g.toFixed(3);
      if (T.gold) T.gold.style.opacity = g.toFixed(3);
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
      caption.style.top = `${cp.top}px`;
    } else caption.style.opacity = '0';
    title.style.opacity = ((s.title || 0) * (1 - hide)).toFixed(3);
    // the name tag over whoever you are after
    for (const C of CREW) {
      const tag = TAG[C.id];
      let shown = 0;
      const win = (TAGS[C.id] || []).find(([a, b]) => v >= a && v < b);
      const p = win ? project(C.id) : null;
      if (!p) { tag.style.opacity = '0'; continue; }
      const [a, b] = win;
      const k = Math.min(clamp((v - a) / 0.2), clamp((b - v) / 0.2));
      const w = tag.offsetWidth || 200;
      const x = clamp(p.x - w / 2, 180, 890 - w), y = clamp(p.y - 64, (s.title || 0) > 0.05 ? 880 : 470, 1240);
      tag.style.left = `${x.toFixed(1)}px`; tag.style.top = `${y.toFixed(1)}px`;
      const busy = Math.max((s.title || 0) * (y < 850 && y + 60 > 520 ? 1 : 0), popupAt(v) && y < 720 && y + 60 > 520 ? 1 : 0);
      shown = k * (1 - hide) * (1 - busy) * (captionAt(v) && y < 760 ? 0 : 1);
      tag.style.opacity = shown.toFixed(3);
    }
  };
}
