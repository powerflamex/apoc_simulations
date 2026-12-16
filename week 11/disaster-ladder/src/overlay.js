// The overlay: the opening title (held ~5 s), the disaster picker (a bar with six slots drawn on its own canvas: a small picture of
// each disaster with its name under it, a glassy cursor on the one that is happening, the track under the names lit as far as the
// cursor, a finish ring on the last), the counter (ENERGY in tons of TNT) with its one line (how far the danger is from you), the
// gold popup naming each disaster, one caption per stop, and the white. Once the title has gone the whole stack slides up.
import { STOPS, counterAt, meterAt, popupAt, captionAt } from './timeline.js';
import { smooth } from './util.js';

const PW = 1080, PH = 196;
const SLOT_X = (i) => 118 + i * 168.8;
const CY = 74;
const INK = 'rgba(246,240,228,0.96)';

// small pictures of the six disasters, centred on (x, y), size r
function icon(ctx, i, x, y, r) {
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (i === 0) {             // a dark cloud and a bolt
    ctx.fillStyle = '#6d7686';
    ctx.beginPath(); ctx.arc(x - r * 0.42, y - r * 0.22, r * 0.46, 0, 7); ctx.arc(x + r * 0.1, y - r * 0.42, r * 0.58, 0, 7); ctx.arc(x + r * 0.55, y - r * 0.12, r * 0.4, 0, 7); ctx.fill();
    ctx.fillRect(x - r * 0.85, y - r * 0.22, r * 1.7, r * 0.34);
    ctx.fillStyle = '#ffe26a';
    ctx.beginPath(); ctx.moveTo(x + r * 0.12, y - r * 0.08); ctx.lineTo(x - r * 0.28, y + r * 0.5); ctx.lineTo(x - r * 0.02, y + r * 0.5); ctx.lineTo(x - r * 0.2, y + r * 1.05); ctx.lineTo(x + r * 0.34, y + r * 0.3); ctx.lineTo(x + r * 0.06, y + r * 0.3); ctx.closePath(); ctx.fill();
  } else if (i === 1) {      // a funnel: bands narrowing to a point
    ctx.fillStyle = '#b4bcc6';
    for (let k = 0; k < 5; k++) {
      const w = r * (1.05 - k * 0.19), yy = y - r * 0.85 + k * r * 0.4;
      ctx.beginPath(); ctx.ellipse(x + (k % 2 ? 0.08 : -0.06) * r, yy + r * 0.16, w, r * 0.17, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#8c95a1'; ctx.beginPath(); ctx.moveTo(x - r * 0.18, y + r * 0.95); ctx.lineTo(x + r * 0.18, y + r * 0.95); ctx.lineTo(x + r * 0.05, y + r * 1.15); ctx.closePath(); ctx.fill();
  } else if (i === 2) {      // a road split by a crack, one side higher
    ctx.fillStyle = '#9b8a76';
    ctx.beginPath(); ctx.moveTo(x - r * 1.0, y - r * 0.1); ctx.lineTo(x - r * 0.12, y - r * 0.2); ctx.lineTo(x - r * 0.28, y + r * 0.3); ctx.lineTo(x - r * 0.05, y + r * 0.95); ctx.lineTo(x - r * 1.0, y + r * 0.95); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c4b39c';
    ctx.beginPath(); ctx.moveTo(x + r * 1.0, y - r * 0.45); ctx.lineTo(x + r * 0.2, y - r * 0.35); ctx.lineTo(x + r * 0.34, y + r * 0.2); ctx.lineTo(x + r * 0.12, y + r * 0.95); ctx.lineTo(x + r * 1.0, y + r * 0.95); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0c0a09';
    ctx.beginPath(); ctx.moveTo(x - r * 0.12, y - r * 0.2); ctx.lineTo(x + r * 0.2, y - r * 0.35); ctx.lineTo(x + r * 0.34, y + r * 0.2); ctx.lineTo(x + r * 0.12, y + r * 0.95); ctx.lineTo(x - r * 0.05, y + r * 0.95); ctx.lineTo(x - r * 0.28, y + r * 0.3); ctx.closePath(); ctx.fill();
  } else if (i === 3) {      // a volcano: a cone, lava, a plume
    ctx.fillStyle = '#4b3a34';
    ctx.beginPath(); ctx.moveTo(x - r * 1.05, y + r * 0.95); ctx.lineTo(x - r * 0.26, y - r * 0.2); ctx.lineTo(x + r * 0.26, y - r * 0.2); ctx.lineTo(x + r * 1.05, y + r * 0.95); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath(); ctx.moveTo(x - r * 0.26, y - r * 0.2); ctx.lineTo(x + r * 0.26, y - r * 0.2); ctx.lineTo(x + r * 0.12, y + r * 0.5); ctx.lineTo(x - r * 0.05, y + r * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7e7a78';
    ctx.beginPath(); ctx.arc(x - r * 0.1, y - r * 0.5, r * 0.3, 0, 7); ctx.arc(x + r * 0.22, y - r * 0.72, r * 0.34, 0, 7); ctx.arc(x - r * 0.3, y - r * 0.92, r * 0.26, 0, 7); ctx.fill();
  } else if (i === 4) {      // a wave curling over
    ctx.fillStyle = '#3c9ad6';
    ctx.beginPath(); ctx.moveTo(x - r * 1.05, y + r * 0.95); ctx.lineTo(x - r * 1.05, y + r * 0.35);
    ctx.bezierCurveTo(x - r * 0.7, y + r * 0.3, x - r * 0.5, y - r * 0.5, x - r * 0.0, y - r * 0.85);
    ctx.bezierCurveTo(x + r * 0.55, y - r * 1.0, x + r * 0.95, y - r * 0.5, x + r * 0.8, y - r * 0.15);
    ctx.bezierCurveTo(x + r * 0.55, y - r * 0.5, x + r * 0.1, y - r * 0.45, x + r * 0.1, y + r * 0.1);
    ctx.lineTo(x + r * 1.05, y + r * 0.4); ctx.lineTo(x + r * 1.05, y + r * 0.95); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(x + r * 0.62, y - r * 0.4, r * 0.1, 0, 7); ctx.arc(x + r * 0.28, y - r * 0.62, r * 0.09, 0, 7); ctx.arc(x + r * 0.78, y - r * 0.22, r * 0.07, 0, 7); ctx.fill();
  } else {                   // a burning rock
    const g = ctx.createLinearGradient(x + r * 0.9, y - r * 0.9, x - r * 0.6, y + r * 0.6);
    g.addColorStop(0, 'rgba(255,240,170,0.95)'); g.addColorStop(0.5, 'rgba(255,120,30,0.8)'); g.addColorStop(1, 'rgba(255,60,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x + r * 0.5, y - r * 0.5); ctx.lineTo(x + r * 1.25, y - r * 1.2); ctx.lineTo(x + r * 0.5, y - r * 0.1); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + r * 0.2, y - r * 0.4); ctx.lineTo(x + r * 1.1, y - r * 0.5); ctx.lineTo(x + r * 0.4, y + r * 0.2); ctx.closePath(); ctx.fill();
    const rg = ctx.createRadialGradient(x - r * 0.25, y + r * 0.2, r * 0.1, x - r * 0.1, y + r * 0.3, r * 0.8);
    rg.addColorStop(0, '#d8c8b8'); rg.addColorStop(0.55, '#7a5f50'); rg.addColorStop(1, '#3b2b24');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(x - r * 0.1, y + r * 0.25, r * 0.7, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(40,28,22,0.5)';
    for (const [dx, dy, cr] of [[-0.3, 0.1, 0.18], [0.1, 0.45, 0.14], [-0.05, -0.1, 0.1]]) { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, cr * r, 0, 7); ctx.fill(); }
  }
  ctx.restore();
}

export function makeOverlay() {
  const title = document.getElementById('title');
  const flash = document.getElementById('flash');
  const cover = document.getElementById('cover');
  const line = document.getElementById('line');
  const caption = document.getElementById('caption');
  const popup = document.getElementById('popup');
  const counter = document.getElementById('counter');
  const label = counter.querySelector('.label');
  const value = counter.querySelector('.value');
  const picker = document.getElementById('picker');
  const cv = document.createElement('canvas');
  cv.width = PW; cv.height = PH;
  cv.style.cssText = `position:absolute;left:0;top:0;width:${PW}px;height:${PH}px;`;
  picker.appendChild(cv);
  const ctx = cv.getContext('2d');

  function drawPicker(cur, snap) {
    ctx.clearRect(0, 0, PW, PH);
    const cx = SLOT_X(0) + (SLOT_X(1) - SLOT_X(0)) * cur;
    const ty = 170;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,246,230,0.3)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(SLOT_X(0), ty); ctx.lineTo(SLOT_X(5), ty); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,217,138,0.95)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(SLOT_X(0), ty); ctx.lineTo(cx, ty); ctx.stroke();
    STOPS.forEach((p, i) => {
      ctx.fillStyle = i <= cur + 0.02 ? 'rgba(255,217,138,1)' : 'rgba(255,246,230,0.5)';
      ctx.beginPath(); ctx.arc(SLOT_X(i), ty, i <= cur + 0.02 ? 6 : 4.5, 0, 7); ctx.fill();
    });
    ctx.strokeStyle = cur > 4.98 ? 'rgba(255,217,138,1)' : 'rgba(255,246,230,0.7)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(SLOT_X(5), ty, 11, 0, 7); ctx.stroke();
    const k = 1 + 0.07 * snap;
    const bw = 160 * k, bh = 150 * k, bx = cx - bw / 2, by = CY + 6 - bh / 2;
    ctx.fillStyle = 'rgba(10, 12, 18, 0.55)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 24); ctx.fill();
    ctx.strokeStyle = `rgba(255, 236, 196, ${(0.7 + 0.3 * snap).toFixed(3)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 24); ctx.stroke();
    STOPS.forEach((p, i) => {
      const mid = 1 - smooth(0.0, 0.6, Math.abs(i - cur));
      const x = SLOT_X(i), r = 30 * (0.9 + 0.16 * mid) * (1 + 0.06 * snap * mid);
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.45 * mid;
      ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 1;
      icon(ctx, i, x, CY - 6, r);
      ctx.shadowBlur = 0;
      ctx.font = `700 ${(20 + 3 * mid).toFixed(1)}px Cormorant`;
      ctx.letterSpacing = '1.6px';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 2;
      const sh = Math.round(170 + 85 * mid);
      ctx.fillStyle = mid > 0.5 ? '#ffe2a0' : `rgb(${sh + 4},${sh},${Math.round(sh * 0.94)})`;
      ctx.fillText(p.name, x + 0.8, 136);
      ctx.restore();
    });
  }

  let last = {};
  const text = (el, t) => { if (last[el.id] !== t) { el.textContent = t; last[el.id] = t; } };
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      const w = cover.querySelector('.w'), nm = ['storm', 'tornado', 'quake', 'volcano', 'tsunami', 'asteroid'][s.k];
      void nm; void w;
      for (const el of [title, flash, picker, line, counter, caption, popup]) el.style.opacity = '0';
      return;
    }
    const hide = s.hide || 0;
    const up = s.up || 0, L = (a, b) => (a + (b - a) * up).toFixed(1);
    picker.style.top = `${L(404, 214)}px`;
    counter.style.top = `${L(626, 424)}px`;
    value.style.fontSize = `${L(112, 124)}px`;
    line.style.top = `${L(796, 612)}px`;
    popup.style.top = `${L(872, 704)}px`;
    caption.style.top = `${L(884, 722)}px`;
    const cur = Math.max(0, s.k - 1 + smooth(0, 0.25, s.lv)) * (s.k === 0 ? 0 : 1);
    drawPicker(s.k === 0 ? 0 : cur, s.snap);
    const st = (s.stack ?? 1) * (1 - hide);
    picker.style.opacity = (st * (s.bar ?? 1)).toFixed(3);
    counter.style.opacity = st.toFixed(3);
    const c = counterAt(v);
    text(label, c.label); text(value, c.value);
    line.style.opacity = st.toFixed(3);
    text(line, meterAt(v));
    const pp = popupAt(v);
    if (pp) {
      text(popup, pp.text);
      popup.style.fontSize = `${Math.min(132, 700 / (0.66 * pp.text.length)).toFixed(1)}px`;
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
    flash.style.opacity = '0';
  };
}
