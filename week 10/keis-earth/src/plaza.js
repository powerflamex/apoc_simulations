// The plaza at night: paving, the steps you stand on, the middle fountain (the pod lands in it), the lit shops and screens
// round the far side, the tall tower with its big screen (the ruler; its squares turn into the Kei face from B.screen), food
// stalls with string lights, a news kiosk, the bus street with its stop, lamp posts, a skyline backdrop and the night sky.
// Static except: the fountain's jet (gone at the hit), the tower screen, the car alarms' blinking (main.js).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, smooth } from './util.js';
import { FOUNT, STALLS, KIOSK, BUSSTOP, STREET, TOWER, STEPS_W, B } from './timeline.js';

const std = (c, r = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0, ...extra });
const glow = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
const canvasTex = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};

// ---------- textures ----------
function pavingTex() {
  const r = rng(5);
  return canvasTex(1024, 1024, (g, W) => {
    g.fillStyle = '#6d6a66'; g.fillRect(0, 0, W, W);
    const n = 8, s = W / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const k = 96 + Math.floor(r() * 26), w = (i + j) % 5 === 0 ? 1.1 : 1;
      g.fillStyle = `rgb(${k * w | 0},${(k - 3) * w | 0},${(k - 8) * w | 0})`;
      g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
      for (let q = 0; q < 40; q++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,38,36' : '200,196,190'},${0.05 + r() * 0.06})`; g.fillRect(i * s + r() * s, j * s + r() * s, 2 + r() * 8, 2 + r() * 8); }
    }
  });
}
function windowsTex(seed, warm = true) {
  const r = rng(seed);
  return canvasTex(256, 512, (g, W, H) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const cols = 8, rows = 16, cw = W / cols, rh = H / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const on = r() < 0.55;
      if (!on) { g.fillStyle = '#0b0d12'; g.fillRect(i * cw + 4, j * rh + 5, cw - 8, rh - 10); continue; }
      const k = 0.5 + r() * 0.5, c = r() < 0.7 && warm ? [255, 190 + r() * 40, 120 + r() * 50] : [170 + r() * 40, 200 + r() * 40, 255];
      g.fillStyle = `rgb(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0})`; g.fillRect(i * cw + 4, j * rh + 5, cw - 8, rh - 10);
    }
  });
}
const ADS = [
  ['#ff2a6d', '#ffb000', 'NOVA', 'COLA'], ['#00c2ff', '#0034ff', 'ZIP 9', 'NEW PHONE'], ['#18d26e', '#004d40', 'FRESH', 'NOODLES'],
  ['#ffd400', '#ff5200', 'MEGA', 'SALE 50%'], ['#a020f0', '#ff3cac', 'LIVE', 'TONIGHT'], ['#ff6b00', '#ffd5a0', 'BURGER', 'BOX'],
  ['#00ffd5', '#0060ff', 'SKY', 'AIRWAYS'], ['#ff004c', '#2b0035', 'MOVIE', 'FRIDAY'],
];
function adTex(i, w = 512, h = 288) {
  const [a, b, t1, t2] = ADS[i % ADS.length];
  return canvasTex(w, h, (g, W, H) => drawAd(g, 0, 0, W, H, i));
}
function drawAd(g, x, y, W, H, i) {
  const [a, b, t1, t2] = ADS[i % ADS.length];
  const gr = g.createLinearGradient(x, y, x + W, y + H); gr.addColorStop(0, a); gr.addColorStop(1, b);
  g.fillStyle = gr; g.fillRect(x, y, W, H);
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.arc(x + W * 0.8, y + H * 0.3, H * 0.45, 0, 6.283); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${H * 0.36 | 0}px Arial Black, Arial`; g.fillText(t1, x + W / 2, y + H * 0.4, W * 0.9);
  g.font = `700 ${H * 0.16 | 0}px Arial`; g.fillText(t2, x + W / 2, y + H * 0.73, W * 0.9);
}
function stripesTex(c1, c2) {
  return canvasTex(256, 64, (g, W, H) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(i * W / 8, 0, W / 8, H); } });
}
function signTex(text, bg, fg) {
  return canvasTex(512, 128, (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.font = `900 ${H * 0.62 | 0}px Arial Black, Arial`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H * 0.54, W * 0.92); });
}
function skylineTex() {
  const r = rng(91);
  return canvasTex(4096, 512, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    let x = 0;
    while (x < W) {
      const bw = 30 + r() * 90, bh = H * (0.25 + Math.pow(r(), 1.6) * 0.7);
      g.fillStyle = `rgb(${10 + r() * 8 | 0},${12 + r() * 8 | 0},${22 + r() * 10 | 0})`; g.fillRect(x, H - bh, bw, bh);
      for (let wy = H - bh + 6; wy < H - 4; wy += 7) for (let wx = x + 4; wx < x + bw - 4; wx += 6) if (r() < 0.32) {
        g.fillStyle = r() < 0.75 ? `rgba(255,${200 + r() * 40 | 0},140,${0.5 + r() * 0.5})` : `rgba(170,210,255,${0.5 + r() * 0.5})`; g.fillRect(wx, wy, 3, 3); }
      if (r() < 0.2) { g.fillStyle = '#ff3030'; g.fillRect(x + bw / 2 - 2, H - bh - 4, 4, 4); }
      x += bw + r() * 6;
    }
  });
}

export function makePlaza(scene) {
  const out = { lights: [], screens: [] };
  const r = rng(42);
  // ---------- the sky ----------
  const skyM = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uGlow: { value: 0 }, uGlowDir: { value: new THREE.Vector3(0, 0.3, -1) } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: `uniform float uGlow; uniform vec3 uGlowDir; varying vec3 vD;
      float h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        float y = vD.y;
        vec3 top = vec3(0.012, 0.016, 0.045), mid = vec3(0.05, 0.045, 0.11), hor = vec3(0.24, 0.13, 0.16);
        vec3 c = mix(mid, top, smoothstep(0.05, 0.6, y));
        c = mix(c, hor, exp(-max(y, 0.0) * 14.0) * 0.9);
        vec3 q = floor(vD * 420.0); float s = h(q); c += vec3(0.9, 0.92, 1.0) * step(0.9975, s) * smoothstep(0.08, 0.3, y) * 0.8;
        c += vec3(1.0, 0.45, 0.15) * uGlow * pow(max(dot(vD, normalize(uGlowDir)), 0.0), 60.0);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), skyM); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  out.sky = sky; out.skyM = skyM;
  // the skyline: a ring 700 m out
  const skyl = new THREE.Mesh(new THREE.CylinderGeometry(700, 700, 140, 64, 1, true), new THREE.MeshBasicMaterial({ map: skylineTex(), transparent: true, side: THREE.BackSide, depthWrite: false, fog: false }));
  skyl.material.map.wrapS = THREE.RepeatWrapping; skyl.material.map.repeat.set(3, 1); skyl.position.y = 68; skyl.renderOrder = -9; scene.add(skyl);

  // ---------- the ground ----------
  const pav = pavingTex(); pav.wrapS = pav.wrapT = THREE.RepeatWrapping; pav.repeat.set(30, 30);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), std(0x8a8580, 0.62, { map: pav }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -40); ground.receiveShadow = true; scene.add(ground);
  // the street on the right and the cross street at the far end (asphalt, lane marks, kerbs)
  const asph = std(0x1c1d20, 0.5);
  const st1 = new THREE.Mesh(new THREE.PlaneGeometry(STREET.x1 - STREET.x0, 100), asph); st1.rotation.x = -Math.PI / 2; st1.position.set((STREET.x0 + STREET.x1) / 2, 0.012, -30); st1.receiveShadow = true; scene.add(st1);
  const st2 = new THREE.Mesh(new THREE.PlaneGeometry(200, 10), asph); st2.rotation.x = -Math.PI / 2; st2.position.set(0, 0.012, -72); st2.receiveShadow = true; scene.add(st2);
  const marks = [];
  for (let z = -66; z < 15; z += 6) marks.push(new THREE.BoxGeometry(0.15, 0.01, 3).translate((STREET.x0 + STREET.x1) / 2, 0.02, z));
  for (let x = -90; x < 90; x += 6) marks.push(new THREE.BoxGeometry(3, 0.01, 0.15).translate(x, 0.02, -72));
  scene.add(new THREE.Mesh(mergeGeometries(marks), std(0xd8d2c0, 0.6)));
  const kerb = mergeGeometries([
    new THREE.BoxGeometry(0.3, 0.15, 100).translate(STREET.x0, 0.075, -30), new THREE.BoxGeometry(0.3, 0.15, 100).translate(STREET.x1, 0.075, -30),
    new THREE.BoxGeometry(200, 0.15, 0.3).translate(0, 0.075, -67), new THREE.BoxGeometry(200, 0.15, 0.3).translate(0, 0.075, -77),
  ]);
  scene.add(new THREE.Mesh(kerb, std(0x9a958c, 0.8)));

  // ---------- the steps you stand on (three steps up to the big fountain behind you) ----------
  const stone = std(0x8a847a, 0.75);
  const stepG = mergeGeometries([
    new THREE.BoxGeometry(STEPS_W * 2, 0.33, 16).translate(0, 0.165, -1.8 + 8),
    new THREE.BoxGeometry(STEPS_W * 2 - 0.6, 0.33, 15.4).translate(0, 0.495, -1.2 + 7.7),
    new THREE.BoxGeometry(STEPS_W * 2 - 1.2, 0.34, 14.8).translate(0, 0.83, -0.6 + 7.4),
  ]);
  const steps = new THREE.Mesh(stepG, stone); steps.receiveShadow = true; steps.castShadow = true; scene.add(steps);
  // a lit brass strip on each step nose
  scene.add(new THREE.Mesh(mergeGeometries([[-1.8, 0.33], [-1.2, 0.66], [-0.6, 1.0]].map(([z, y]) => new THREE.BoxGeometry(STEPS_W * 2 - 0.4, 0.025, 0.04).translate(0, y - 0.03, z + 0.01))), glow(0xffd9a0, 1.6)));

  // ---------- the middle fountain (the pod lands in it) ----------
  const prof = [[FOUNT.r - 0.45, 0], [FOUNT.r - 0.45, FOUNT.rim], [FOUNT.r - 0.4, FOUNT.rim + 0.06], [FOUNT.r + 0.05, FOUNT.rim + 0.06], [FOUNT.r + 0.1, FOUNT.rim], [FOUNT.r + 0.1, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  const hl = (Math.PI - 1.1) / 2;      // (lathe angle 0 = +z: toward you)
  const rimNear = new THREE.Mesh(new THREE.LatheGeometry(prof, 48, -hl, Math.PI - 1.1), stone);
  const rimFar = new THREE.Mesh(new THREE.LatheGeometry(prof, 48, Math.PI - hl, Math.PI - 1.1), stone);
  const rimL = new THREE.Mesh(new THREE.LatheGeometry(prof, 16, -Math.PI / 2 - 0.55, 1.1), stone);
  const rimR = new THREE.Mesh(new THREE.LatheGeometry(prof, 16, Math.PI / 2 - 0.55, 1.1), stone);
  for (const m of [rimNear, rimFar, rimL, rimR]) { m.position.set(FOUNT.x, 0, FOUNT.z); m.castShadow = m.receiveShadow = true; scene.add(m); }
  out.rimFar = rimFar;
  const water = new THREE.Mesh(new THREE.CircleGeometry(FOUNT.r - 0.45, 48), new THREE.MeshStandardMaterial({ color: 0x0a1a24, roughness: 0.06, metalness: 0.2 }));
  water.rotation.x = -Math.PI / 2; water.position.set(FOUNT.x, 0.42, FOUNT.z); scene.add(water);
  out.water = water;
  // the centre: a bowl on a column, a glowing jet
  const ctr = new THREE.Group(); ctr.position.set(FOUNT.x, 0, FOUNT.z);
  ctr.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.4, 16).translate(0, 0.7, 0), stone));
  ctr.add(new THREE.Mesh(new THREE.CylinderGeometry(1.4, 0.5, 0.35, 24).translate(0, 1.55, 0), stone));
  const jetM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.9, 1.1), transparent: true, opacity: 0.55, depthWrite: false });
  ctr.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 3.2, 12, 1, true).translate(0, 3.2, 0), jetM));
  ctr.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10).scale(1, 0.5, 1).translate(0, 4.7, 0), jetM));
  ctr.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(ctr); out.fountainCtr = ctr;
  // underwater lights round the basin (blue)
  const ul = [];
  for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; ul.push(new THREE.SphereGeometry(0.09, 8, 6).translate(FOUNT.x + Math.sin(a) * (FOUNT.r - 0.7), 0.4, FOUNT.z + Math.cos(a) * (FOUNT.r - 0.7))); }
  scene.add(new THREE.Mesh(mergeGeometries(ul), glow(0x7fd0ff, 3)));

  // ---------- buildings ----------
  const bmats = [];
  const building = (x0, x1, z0, z1, h, seed, col = 0x2a2a30) => {
    const w = x1 - x0, d = z1 - z0;
    const tex = windowsTex(seed); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const m = std(col, 0.7, { emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.1 });
    tex.repeat.set(Math.max(1, Math.round(Math.max(w, d) / 14)), Math.max(1, Math.round(h / 28)));
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
    b.receiveShadow = true; scene.add(b); bmats.push(m);
    // the ground floor: a lit shopfront band
    return b;
  };
  // the far side (behind the cross street): low shops and offices, each with a shopfront and a sign or screen
  const far = [[-70, -48, 22], [-48, -30, 14], [-30, -14, 12], [-14, -2, 9], [-2, 8, 15], [30, 46, 24], [46, 70, 19]];
  far.forEach(([x0, x1, h], k) => {
    building(x0, x1, -98, -82, h, 100 + k, [0x2a2a33, 0x332c2a, 0x262a30][k % 3]);
    // shopfront: a warm lit band at street level
    const sf = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 1, 3.2), new THREE.MeshBasicMaterial({ map: canvasTex(512, 64, (g, W, H) => {
      const rr = rng(300 + k); for (let i = 0; i < 8; i++) { g.fillStyle = rr() < 0.8 ? `rgb(${230 + rr() * 25 | 0},${170 + rr() * 60 | 0},${110 + rr() * 60 | 0})` : '#1a1612'; g.fillRect(i * W / 8 + 3, 4, W / 8 - 6, H - 8); } }) }));
    sf.material.color.setScalar(1.6); sf.position.set((x0 + x1) / 2, 2.0, -81.95); scene.add(sf);
    // a screen or a sign above it
    const sw = Math.min(14, x1 - x0 - 3);
    if (k % 2 === 0) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 0.5625), new THREE.MeshBasicMaterial({ map: adTex(k) })); s.material.color.setScalar(1.5);
      s.position.set((x0 + x1) / 2, Math.min(h - sw * 0.3 - 1, 12), -81.9); scene.add(s); out.screens.push(s);
    } else {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw / 4), new THREE.MeshBasicMaterial({ map: signTex(['HOTEL', 'PIZZA', 'CINEMA', 'BANK'][k % 4], '#0d0d12', ['#ff4b6e', '#ffd24a', '#57d6ff', '#7dff8a'][k % 4]) }));
      s.material.color.setScalar(1.8); s.position.set((x0 + x1) / 2, 6.5, -81.9); scene.add(s);
    }
  });
  // the sides (mostly out of frame; seen in the turns)
  for (let k = 0; k < 6; k++) {
    const z0 = -80 + k * 15;
    building(-62, -36, z0, z0 + 14, 18 + r() * 22, 200 + k, 0x2c2a30);
    building(32, 58, z0, z0 + 14, 20 + r() * 26, 220 + k, 0x2a2d33);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(10, 5.6), new THREE.MeshBasicMaterial({ map: adTex(k + 3) })); s.material.color.setScalar(1.5);
    s.position.set(31.9, 9 + (k % 2) * 3, z0 + 7); s.rotation.y = -Math.PI / 2; scene.add(s); out.screens.push(s);
    const s2 = new THREE.Mesh(new THREE.PlaneGeometry(10, 5.6), new THREE.MeshBasicMaterial({ map: adTex(k + 5) })); s2.material.color.setScalar(1.5);
    s2.position.set(-35.9, 10 + (k % 2) * 3, z0 + 7); s2.rotation.y = Math.PI / 2; scene.add(s2); out.screens.push(s2);
  }
  // the tower: glass and steel, lit floors, a red beacon, the big screen
  {
    const { x0, x1, z, h } = TOWER;
    const t = building(x0, x1, z - 16, z + 6, h, 333, 0x1e2430);
    t.material.emissiveIntensity = 0.9;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 4, 10, 18), std(0x2a3040, 0.4, { metalness: 0.5 })); crown.position.set((x0 + x1) / 2, h + 5, z - 5); scene.add(crown);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.8, 30, 8), std(0x888c94, 0.5)); mast.position.set((x0 + x1) / 2, h + 25, z - 5); scene.add(mast);
    const bea = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 8), glow(0xff2020, 4)); bea.position.set((x0 + x1) / 2, h + 40.5, z - 5); scene.add(bea);
    // the big screen: 4 x 6 squares, each an ad until its turn, then the gold face
    const NX = 4, NY = 6;
    const atlas = canvasTex(1024, 1024, (g, W, H) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) drawAd(g, i * W / 4, j * H / 4, W / 4, H / 4, i + j * 4 + 1); });
    const scrM = new THREE.ShaderMaterial({
      uniforms: { uAds: { value: atlas }, uFace: { value: null }, uT: { value: 0 }, uOn: { value: B.screen }, uK: { value: 1.6 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `uniform sampler2D uAds; uniform sampler2D uFace; uniform float uT; uniform float uOn; uniform float uK; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec2 g = vec2(${NX}.0, ${NY}.0);
          vec2 cell = floor(vUv * g), f = fract(vUv * g);
          float idx = cell.x + cell.y * g.x;
          // the order the squares flip: a shuffled order over ~2.4 s, the first one in the middle
          float rank = (cell.x == 1.0 && cell.y == 3.0) ? 0.0 : 0.08 + 0.92 * hash(cell + 3.7);
          float ts = uOn + rank * 2.4;
          float a = mod(idx * 7.0, 16.0);
          vec2 auv = (vec2(mod(a, 4.0), floor(a / 4.0)) + vec2(f.x, f.y)) / 4.0;
          vec3 ad = texture2D(uAds, auv).rgb;
          vec3 face = texture2D(uFace, f).rgb;
          float on = step(ts, uT);
          vec3 c = mix(ad, face, on);
          // a white flash and a few scan lines as each one flips
          float fl = on * exp(-max(uT - ts, 0.0) * 14.0);
          c = mix(c, vec3(1.0), fl * 0.85);
          c *= 0.9 + 0.1 * step(0.5, fract(f.y * 60.0));
          // the black grid between the squares
          float edge = step(0.025, f.x) * step(f.x, 0.975) * step(0.02, f.y) * step(f.y, 0.98);
          c *= edge;
          gl_FragColor = vec4(c * uK, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const { scr } = TOWER;
    const sh = scr.y1 - scr.y0;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(scr.w, sh), scrM);
    screen.position.set(scr.x, (scr.y0 + scr.y1) / 2, z + 6.12); scene.add(screen);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(scr.w + 1.2, sh + 1.2, 0.5), std(0x111216, 0.5)); frame.position.set(scr.x, (scr.y0 + scr.y1) / 2, z + 5.75); scene.add(frame);
    out.towerScreen = scrM;
    // a name on the crown
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshBasicMaterial({ map: signTex('ORION TOWER', '#0b0d14', '#9fd8ff') })); nm.material.color.setScalar(1.8);
    nm.position.set((x0 + x1) / 2, h + 5, z + 4.05); scene.add(nm);
  }

  // ---------- food stalls (far left) with string lights ----------
  const stallPos = [[-16, -55.5], [-12.6, -56.2], [-9.2, -55.5], [-15.8, -49.4], [-7.0, -50.2]];
  const awn = [stripesTex('#d21f3c', '#f4efe6'), stripesTex('#1f8f4a', '#f4efe6'), stripesTex('#f0a020', '#3a2a18'), stripesTex('#2050c8', '#f4efe6'), stripesTex('#d21f3c', '#ffd24a')];
  const names = ['TACOS', 'RAMEN', 'CHURROS', 'BURGERS', 'BOBA'];
  out.stallSpots = [];
  stallPos.forEach(([x, z], k) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.rotation.y = z > -52 ? Math.PI : 0;          // (the near ones face away from you: their backs and awnings)
    if (k === 4 || k === 3) g.rotation.y = 0.0 + (k === 3 ? 0.5 : -0.5);
    const counter = new THREE.Mesh(new RoundedBoxGeometry(2.8, 1.05, 1.3, 2, 0.05).translate(0, 0.525, 0), std([0x6a4a30, 0x3a3a40, 0x8a2a20, 0x2a4a6a, 0x5a5a20][k], 0.7)); g.add(counter);
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.06, 1.4).translate(0, 1.08, 0), std(0xd8d0c4, 0.5)); g.add(top);
    const lit = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.55), glow(0xffd8a0, 1.4)); lit.position.set(0, 0.6, 0.66); g.add(lit);
    for (const sx of [-1.35, 1.35]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.5, 6).translate(sx, 1.25, -0.6), std(0x333333, 0.5)));
    const aw = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.7), new THREE.MeshStandardMaterial({ map: awn[k], roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: awn[k], emissiveIntensity: 0.25 }));
    aw.rotation.x = -Math.PI / 2 + 0.35; aw.position.set(0, 2.45, -0.05); g.add(aw);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: signTex(names[k], '#140e0a', ['#ffd24a', '#ff5a5a', '#ffb060', '#ffffff', '#ff8adf'][k]) })); sign.material.color.setScalar(1.6);
    sign.position.set(0, 2.95, 0.55); g.add(sign);
    const sign2 = sign.clone(); sign2.rotation.y = Math.PI; sign2.position.z = 0.53; g.add(sign2);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g); out.stallSpots.push(new THREE.Vector3(x, 0, z));
  });
  // string lights zig-zagging over the stalls
  {
    const pts = [], ends = [[[-18, 3.6, -58], [-5, 3.6, -47]], [[-18, 3.8, -47.5], [-5, 3.8, -58]], [[-11.5, 4.0, -59], [-11.5, 4.0, -46]]];
    for (const [a, b] of ends) for (let k = 0; k <= 22; k++) { const u = k / 22; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 0.7 * Math.sin(Math.PI * u), a[2] + (b[2] - a[2]) * u)); }
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 4), glow(0xffd48a, 5), pts.length);
    pts.forEach((p, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
    scene.add(bulbs);
  }
  // ---------- the news kiosk (left): CaseOh hides behind it ----------
  {
    const g = new THREE.Group(); g.position.set(KIOSK.x, 0, KIOSK.z);
    g.add(new THREE.Mesh(new RoundedBoxGeometry(2.6, 2.5, 2.0, 2, 0.06).translate(0, 1.25, 0), std(0x1f4a3a, 0.6)));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 2.6).translate(0, 2.6, 0.1), std(0x163428, 0.5)));
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.3), new THREE.MeshBasicMaterial({ map: adTex(2) })); p1.material.color.setScalar(1.5); p1.position.set(0, 1.5, 1.01); g.add(p1);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.3), new THREE.MeshBasicMaterial({ map: adTex(6) })); p2.material.color.setScalar(1.5); p2.position.set(1.31, 1.5, 0); p2.rotation.y = Math.PI / 2; g.add(p2);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.4), new THREE.MeshBasicMaterial({ map: signTex('NEWS', '#0c1a14', '#ffffff') })); s.material.color.setScalar(1.5); s.position.set(0, 2.82, 1.42); g.add(s);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g);
  }
  // ---------- the bus stop (right, by the street) ----------
  {
    const g = new THREE.Group(); g.position.set(BUSSTOP.x, 0, BUSSTOP.z);
    const steel = std(0x3a3d42, 0.4, { metalness: 0.5 });
    for (const [x, z] of [[-0.75, -2.2], [-0.75, 2.2], [0.75, -2.2], [0.75, 2.2]]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6).translate(x, 1.3, z), steel));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 4.8).translate(0, 2.65, 0), steel));
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fc0d0, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.22, depthWrite: false });
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.1, 4.4).translate(-0.75, 1.25, 0), glass));
    const ad = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.0), new THREE.MeshBasicMaterial({ map: canvasTex(256, 360, (gg, W, H) => drawAd(gg, 0, 0, W, H, 4)) })); ad.material.color.setScalar(1.6);
    ad.position.set(0, 1.3, -2.22); g.add(ad);
    const ad2 = ad.clone(); ad2.rotation.y = Math.PI; ad2.position.z = -2.24; g.add(ad2);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 3.0).translate(-0.45, 0.45, 0), steel));
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.6).translate(0.8, 3.2, 2.4), glow(0x2a7aff, 1.5)); g.add(sign);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    scene.add(g);
  }

  // ---------- lamp posts ----------
  const lampXZ = [[-8.5, -6], [8.5, -6], [-11, -20], [11, -20], [-11, -36], [11, -36], [-13, -60], [12, -60], [-24, -28], [-24, -50], [16.8, -12], [16.8, -50]];
  {
    const poles = [], heads = [];
    for (const [x, z] of lampXZ) {
      poles.push(new THREE.CylinderGeometry(0.07, 0.11, 5.6, 8).translate(x, 2.8, z));
      poles.push(new THREE.BoxGeometry(0.9, 0.08, 0.1).translate(x, 5.55, z));
      for (const s of [-1, 1]) heads.push(new THREE.SphereGeometry(0.2, 10, 8).translate(x + s * 0.45, 5.4, z));
    }
    const pm = new THREE.Mesh(mergeGeometries(poles), std(0x26282c, 0.5, { metalness: 0.4 })); pm.castShadow = true; scene.add(pm);
    scene.add(new THREE.Mesh(mergeGeometries(heads), glow(0xffd9a8, 4)));
  }
  // planters with small trees along the sides
  {
    const pots = [], crowns = [];
    for (const [x, z] of [[-14, -12], [14, -12], [-14, -44], [13.5, -44], [-20, -18], [-20, -40]]) {
      pots.push(new THREE.CylinderGeometry(0.9, 0.8, 0.6, 14).translate(x, 0.3, z));
      crowns.push(new THREE.IcosahedronGeometry(1.6, 1).scale(1, 1.3, 1).translate(x, 3.4, z));
      pots.push(new THREE.CylinderGeometry(0.1, 0.14, 2.4, 6).translate(x, 1.6, z));
    }
    const pm = new THREE.Mesh(mergeGeometries(pots), std(0x4a4640, 0.8)); pm.castShadow = true; scene.add(pm);
    const cm = new THREE.Mesh(mergeGeometries(crowns), std(0x203a20, 0.9, { flatShading: true })); cm.castShadow = true; scene.add(cm);
  }
  out.lampXZ = lampXZ;
  out.frame = (t) => {
    // the jet is gone from the hit
    out.fountainCtr.visible = t < B.hit;
    out.rimFar.visible = t < B.hit;
    if (out.towerScreen) out.towerScreen.uniforms.uT.value = t;
  };
  return out;
}
