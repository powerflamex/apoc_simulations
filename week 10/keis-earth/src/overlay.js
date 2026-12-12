// The overlay: the counter (POD LANDS IN 0:03, then KEIS REACH YOU IN) with PEOPLE ON THE PLAZA under it, the question
// for the first ~5 s (and back as the loop's white clears), the gold popups and the captions (never both at once), and the
// jupiter-2011 roster down the left edge: the four PRESUMED DEAD; CaseOh EN ROUTE TO EARTH, then LANDED.
import { counterAt, lineAt, popupAt, captionAt, CREW, B, sceneT } from './timeline.js';
import { smooth } from './util.js';

export function makeOverlay(portraits) {
  const $ = (id) => document.getElementById(id);
  const title = $('title'), cover = $('cover'), line = $('line'), caption = $('caption'), popup = $('popup'), counter = $('counter');
  const label = counter.querySelector('.label'), value = counter.querySelector('.value');
  const roster = $('roster');
  let caseTag = null;
  CREW.forEach((c, i) => {
    const t = document.createElement('div'); t.className = 'tile'; t.style.top = `${i * 184}px`;
    t.appendChild(portraits[c.id]);
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = c.name; t.appendChild(nm);
    const tag = document.createElement('div');
    if (c.id === 'caseoh') { tag.className = 'live'; caseTag = tag; }
    else { tag.className = 'dead'; tag.innerHTML = '<div>PRESUMED</div><div>DEAD</div>'; portraits[c.id].style.opacity = '0.55'; }
    t.appendChild(tag);
    roster.appendChild(t);
  });
  let last = {};
  const text = (el, t) => { const k = el.id || el.className; if (last[k] !== t) { el.textContent = t; last[k] = t; } };
  const html = (el, h) => { if (el.__h !== h) { el.innerHTML = h; el.__h = h; } };
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [title, line, counter, caption, popup, roster]) el.style.opacity = '0';
      return;
    }
    const hide = s.hide || 0;
    counter.style.opacity = (1 - hide).toFixed(3);
    const c = counterAt(v);
    text(label, c.label); text(value, c.value);
    text(line, lineAt(v));
    line.style.opacity = (1 - hide).toFixed(3);
    roster.style.opacity = (1 - hide).toFixed(3);
    html(caseTag, sceneT(v) < B.hit ? '<div>EN ROUTE</div><div>TO EARTH</div>' : '<div>LANDED</div>');
    const pp = popupAt(v);
    if (pp) {
      text(popup, pp.text);
      const two = pp.text.length > 13;
      popup.style.whiteSpace = two ? 'normal' : 'nowrap';
      popup.style.lineHeight = '1.02';
      popup.style.fontSize = `${two ? 88 : Math.min(104, 700 / (0.74 * pp.text.length)).toFixed(1)}px`;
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
  };
}
