// The overlay: the opening title, the bar of five worlds (planet-weather's picker), the counter (the rain's temperature)
// with its one line, one caption per world, and the white flash. The bar: a small picture of each world with its name
// under it, in story order; a glassy cursor sits on the world whose rain is falling and slides to the next at each wipe;
// the track under the names lights up as far as the cursor; the last slot carries a finish ring.
import { STOPS, lineAt, tempAt, fmtF, captionAt } from './timeline.js';
import { smooth } from './util.js';

const PW = 1080, PH = 100;
const SLOT_X = (i) => 540 + (i - 2) * 160;      // centred on the frame
const ICON_R = [19, 18, 22, 21, 19];
const CY = 34;
export const SLIDE = 330;            // the bar, counter and line move up this far when the title goes

function icon(ctx, i, x, y, r) {
  const key = STOPS[i].key;
  const ball = (stops) => {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  const clipDisc = () => { ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip(); };
  const shade = (k = 0.5) => {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.3, x, y, r * 1.02);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${k})`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  const bands = (list) => { for (const [dy, hh, c] of list) { ctx.fillStyle = c; ctx.fillRect(x - r * 1.2, y + dy * r, r * 2.4, hh * r); } };
  if (key === 'venus') {          // pale sulphur-cream, soft swirls
    ball([[0, '#fff4cf'], [1, '#d6ae5c']]);
    clipDisc(); ctx.translate(x, y); ctx.rotate(-0.35); ctx.translate(-x, -y);
    bands([[-0.5, 0.18, 'rgba(190,140,60,0.35)'], [0.05, 0.22, 'rgba(200,150,70,0.3)'], [0.5, 0.15, 'rgba(180,130,60,0.3)']]);
    ctx.restore();
  } else if (key === 'titan') {   // hazy orange ball, a paler veil at the limb
    ball([[0, '#f2b45a'], [0.7, '#c97a2a'], [1, '#8f5218']]);
    clipDisc();
    const g = ctx.createRadialGradient(x, y, r * 0.75, x, y, r * 1.02);
    g.addColorStop(0, 'rgba(255,214,150,0)'); g.addColorStop(1, 'rgba(255,214,150,0.55)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.restore();
  } else if (key === 'neptune') { // deep blue, a dark spot and a white streak
    ball([[0, '#6a98ff'], [1, '#1a3fb8']]);
    clipDisc();
    ctx.fillStyle = 'rgba(15,25,80,0.7)';
    ctx.beginPath(); ctx.ellipse(x - 0.25 * r, y - 0.1 * r, 0.24 * r, 0.14 * r, -0.1, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(225,238,255,0.7)';
    ctx.beginPath(); ctx.ellipse(x + 0.05 * r, y + 0.35 * r, 0.42 * r, 0.06 * r, -0.1, 0, 7); ctx.fill();
    ctx.restore();
  } else if (key === 'iron') {    // WASP-76b: a glowing orange day side, the night side dark red
    ball([[0, '#ffd27a'], [0.45, '#f07a28'], [1, '#6a1408']]);
    clipDisc();
    const g = ctx.createLinearGradient(x - r, y, x + r, y);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(30,2,0,0.85)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    bands([[-0.45, 0.14, 'rgba(160,40,10,0.35)'], [0.2, 0.16, 'rgba(160,40,10,0.3)']]);
    ctx.restore();
  } else {                        // HD 189733b: cobalt blue, lit from the left
    ball([[0, '#5fa0ff'], [0.6, '#1f4fd0'], [1, '#0a1a60']]);
    clipDisc();
    bands([[-0.4, 0.1, 'rgba(160,200,255,0.25)'], [0.15, 0.12, 'rgba(140,190,255,0.22)'], [0.55, 0.08, 'rgba(160,200,255,0.2)']]);
    ctx.restore();
  }
  clipDisc(); shade(); ctx.restore();
}

export function makeOverlay() {
  const title = document.getElementById('title');
  const flash = document.getElementById('flash');
  const cover = document.getElementById('cover');
  const line = document.getElementById('line');
  const caption = document.getElementById('caption');
  const counter = document.getElementById('counter');
  const value = counter.querySelector('.value');
  const picker = document.getElementById('picker');
  const cv = document.createElement('canvas');
  cv.width = PW; cv.height = PH;
  cv.style.cssText = `position:absolute;left:0;top:0;width:${PW}px;height:${PH}px;`;
  picker.appendChild(cv);
  const ctx = cv.getContext('2d');
  const N = STOPS.length;

  function drawPicker(s) {
    ctx.clearRect(0, 0, PW, PH);
    const cur = s.cursor;
    const cx = SLOT_X(cur);
    // a thin track through the worlds, lit up to the cursor; a finish ring round the last one
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 6;
    ctx.strokeStyle = 'rgba(255,246,230,0.4)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(SLOT_X(0), CY); ctx.lineTo(SLOT_X(N - 1), CY); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,217,138,0.95)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(SLOT_X(0), CY); ctx.lineTo(cx, CY); ctx.stroke();
    ctx.strokeStyle = cur > N - 1.02 ? 'rgba(255,217,138,1)' : 'rgba(255,246,230,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(SLOT_X(N - 1), CY, ICON_R[N - 1] + 7, 0, 7); ctx.stroke();
    ctx.shadowBlur = 0;
    // the cursor: a dark glassy tile round the current world
    const k = 1 + 0.07 * s.snap;
    const bw = 78 * k, bh = 66 * k;
    ctx.fillStyle = 'rgba(10, 12, 18, 0.6)';
    ctx.beginPath(); ctx.roundRect(cx - bw / 2, CY - bh / 2, bw, bh, 16); ctx.fill();
    ctx.strokeStyle = `rgba(255, 236, 196, ${(0.8 + 0.2 * s.snap).toFixed(3)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(cx - bw / 2, CY - bh / 2, bw, bh, 16); ctx.stroke();
    STOPS.forEach((p, i) => {
      const mid = 1 - smooth(0.0, 0.6, Math.abs(i - cur));
      const x = SLOT_X(i), r = ICON_R[i] * (0.9 + 0.2 * mid) * (1 + 0.06 * s.snap * mid);
      ctx.save();
      ctx.globalAlpha = 0.7 + 0.3 * mid;
      icon(ctx, i, x, CY, r);
      ctx.restore();
    });
    // only the current world's name, under its icon
    const ci = Math.round(cur), a = 1 - Math.min(1, Math.abs(cur - ci) * 3);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = '700 30px Cormorant';
    ctx.letterSpacing = '2px';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,1)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 1;
    ctx.fillStyle = '#ffe2a0';
    const nx = Math.min(812, Math.max(150, SLOT_X(ci)));
    ctx.fillText(STOPS[ci].name, nx, 85);
    ctx.fillText(STOPS[ci].name, nx, 85);
    ctx.restore();
  }

  let lastValue = '';
  return function update(v, s) {
    if (window.__cover) {
      cover.style.opacity = '1';
      for (const el of [title, flash, picker, line, counter, caption]) el.style.opacity = '0';
      return;
    }
    const hide = s.flash || 0;
    drawPicker(s);
    // once the title has gone, the bar, the counter and its line slide up out of the picture
    const up = -SLIDE * (1 - (s.title || 0));
    picker.style.transform = `translateY(${up.toFixed(2)}px)`;
    counter.style.transform = `translateY(${up.toFixed(2)}px)`;
    picker.style.opacity = (1 - hide).toFixed(3);
    counter.style.opacity = (1 - hide).toFixed(3);
    const val = fmtF(tempAt(v));
    if (val !== lastValue) { value.textContent = val; lastValue = val; }
    const ln = lineAt(v);
    if (ln) {
      if (line.textContent !== ln.text) line.textContent = ln.text;
      line.style.opacity = (ln.alpha * (1 - hide)).toFixed(3);
      line.style.transform = `translateY(${(ln.rise + up).toFixed(2)}px)`;
    } else line.style.opacity = '0';
    const cp = captionAt(v);
    if (cp) {
      if (caption.textContent !== cp.text) caption.textContent = cp.text;
      caption.style.opacity = (cp.alpha * (1 - hide)).toFixed(3);
      caption.style.transform = `translateY(${cp.rise.toFixed(2)}px)`;
    } else caption.style.opacity = '0';
    title.style.opacity = (s.title || 0).toFixed(3);
    title.style.transform = `translateY(${((1 - (s.title || 0)) * -10).toFixed(2)}px)`;
    title.style.filter = (s.title || 0) < 1 ? `blur(${((1 - (s.title || 0)) * 8).toFixed(2)}px)` : 'none';
    flash.style.background = s.flashColor || '#fff';
    flash.style.opacity = Math.pow(hide, 1.6).toFixed(3);
  };
}
