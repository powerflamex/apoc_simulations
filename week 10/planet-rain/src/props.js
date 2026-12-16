// The things in the street that break: the yellow taxi at the kerb (facing you), the food cart with its gas flame, the red
// bus (facing you, stopped in traffic), the queue of cars. Their damage is set per world from local time.
//   taxi: TU.uPaint (acid runs the paint off), uFrost + uCrack (Titan: frost stars, the windscreen cracks right across),
//         uDents (Neptune: holes punched in the roof and bonnet), uChar (iron: charred, embers); carried off by the glass storm
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeBus } from './bus.js';
import { makeFleet } from './cars.js';
import { makeUmbrellas } from './umbrella.js';
import { TAXI, CART, BUS, CARS, LANE } from './layout.js';
import { B, LAND, stormD } from './timeline.js';
import { smooth, clamp, lerp } from './util.js';

export const TU = { uPaint: { value: 0 }, uFrost: { value: 0 }, uCrack: { value: 0 }, uDents: { value: 0 }, uChar: { value: 0 }, uT: { value: 0 } };

const NOISE = /* glsl */ `
float th(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float tn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(th(i), th(i + vec3(1,0,0)), f.x), mix(th(i + vec3(0,1,0)), th(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(th(i + vec3(0,0,1)), th(i + vec3(1,0,1)), f.x), mix(th(i + vec3(0,1,1)), th(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// a damage patch for the taxi's materials (body paint: part 0; glass: part 1; anything else: 2)
function taxiPatch(mat, part) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vOP; varying vec3 vON; uniform float uPaint, uFrost, uCrack, uDents, uChar, uT;
      ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 P = vOP; vec3 Nn = normalize(vON);
        float top = clamp((P.y - 0.3) / 1.2, 0.0, 1.0);
        ${part === 0 ? `
        // the acid runs the yellow paint off in streaks from the top down, grey primer and bare metal under it
        float col = tn(vec3(P.x * 3.0, P.z * 9.0, 0.0)) * 0.6 + tn(vec3(P.x * 11.0, P.z * 23.0, 4.0)) * 0.4;
        float run = smoothstep(0.0, 0.12, uPaint * 1.6 - (1.0 - top) * 1.1 - col * 0.6 + 0.1 * tn(P * vec3(2.0, 18.0, 2.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.42, 0.42, 0.4), vec3(0.6, 0.58, 0.52), tn(P * 30.0)), run);
        float drip = smoothstep(0.92, 1.0, tn(vec3(P.x * 2.0 + P.z * 14.0, P.y * 1.5, 1.0))) * smoothstep(0.0, 0.3, uPaint);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.6, 0.1), drip * (1.0 - run) * 0.7);
        ` : ''}
        // frost stars where the big drops land (Titan)
        float fc = tn(P * 3.3 + 7.0);
        float fr = smoothstep(1.0 - uFrost * 0.75, 1.05 - uFrost * 0.75, fc) * step(0.001, uFrost);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.94, 1.0), fr * ${part === 1 ? '0.8' : '0.9'});
        // dents and holes punched from above (Neptune): dark holes with a bright torn rim
        vec2 dc = floor(P.xz * 3.2); float dh = th(vec3(dc, 3.0));
        float dr = length(fract(P.xz * 3.2) - 0.5);
        float hole = step(dh, uDents * 0.55) * step(0.3, Nn.y) * (1.0 - smoothstep(0.1, 0.16, dr));
        float rim = step(dh, uDents * 0.55) * step(0.3, Nn.y) * smoothstep(0.1, 0.16, dr) * (1.0 - smoothstep(0.16, 0.22, dr));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02), hole);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75), rim * 0.6);
        // charred by the burning iron
        float ch = smoothstep(0.0, 0.25, uChar * 1.4 - tn(P * 4.0) * 0.8 - (1.0 - top) * 0.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04, 0.035, 0.03), ch);
        ${part === 1 ? `
        // the windscreen cracks right across from where the drop hit
        vec2 c0 = vec2(0.25, 1.29);
        vec2 q = vec2(P.x, P.y * 1.4 + P.z * 0.6) - c0;
        float a = atan(q.y, q.x), r = length(q);
        float sect = floor((a + 3.1416) / 6.2832 * 11.0);
        float aw = (a + 3.1416) / 6.2832 * 11.0 - sect;
        float line = 1.0 - smoothstep(0.0, 0.02, abs(aw - 0.5 + 0.2 * (tn(vec3(r * 8.0, sect, 1.0)) - 0.5)) * r * 0.6);
        float crk = line * step(r, uCrack * 1.6 * (0.5 + 0.5 * th(vec3(sect, 1.0, 2.0)))) * step(P.z, -0.25);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95), crk * 0.9);
        ` : ''}
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float em = smoothstep(0.55, 0.8, tn(vOP * 5.0 + vec3(0.0, -uT * 0.8, 0.0))) * smoothstep(0.2, 0.6, uChar);
          totalEmissiveRadiance += vec3(2.2, 0.6, 0.1) * em * (0.6 + 0.4 * sin(uT * 7.0 + vOP.x * 9.0));
        }`);
  };
  mat.customProgramCacheKey = () => 'taxi' + part;
  return mat;
}

const extrude = (pts, width, bevel = 0.03) => {
  const sh = new THREE.Shape(pts.map(([s, y]) => new THREE.Vector2(s, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -(width - 2 * bevel) / 2);
  g.rotateY(-Math.PI / 2);
  return g.toNonIndexed();
};
const arch = (s0, s1, y, r, n = 10) => { const out = []; for (let k = 0; k <= n; k++) { const a = Math.PI - (k / n) * Math.PI; out.push([(s0 + s1) / 2 + Math.cos(a) * r, y + Math.sin(a) * r]); } return out; };

function makeTaxi() {
  const g = new THREE.Group();
  const len = TAXI.len, h = len / 2, wid = 1.84;
  const wf = -h + 0.9, wr = h - 0.95;
  const prof = [[h - 0.05, 0.3], ...arch(wr - 0.4, wr + 0.4, 0.3, 0.42).reverse(), ...arch(wf - 0.4, wf + 0.4, 0.3, 0.42).reverse(),
    [-h + 0.05, 0.3], [-h - 0.04, 0.52], [-h + 0.06, 0.8], [-h + 1.2, 0.95], [h - 0.8, 0.98], [h + 0.02, 0.88], [h + 0.05, 0.52]];
  const paint = taxiPatch(new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.32, metalness: 0.2 }), 0);
  const glassM = taxiPatch(new THREE.MeshStandardMaterial({ color: 0x141a20, roughness: 0.06, metalness: 0.6 }), 1);
  const darkM = taxiPatch(new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.7 }), 2);
  g.add(new THREE.Mesh(extrude(prof, wid, 0.06), paint));
  const cab = [[-1.0, 0.94], [-0.3, 1.46], [0.95, 1.48], [1.55, 0.98]];
  g.add(new THREE.Mesh(extrude(cab, wid - 0.22, 0.04), glassM));
  const roofPts = [[cab[1][0] + 0.06, cab[1][1] - 0.04], [cab[1][0] + 0.06, cab[1][1] + 0.03], [cab[2][0] - 0.04, cab[2][1] + 0.03], [cab[2][0] - 0.04, cab[2][1] - 0.04]];
  g.add(new THREE.Mesh(extrude(roofPts, wid - 0.16, 0.02), paint));
  // pillars between the windows
  for (const s of [-0.28, 0.33]) g.add(new THREE.Mesh(new THREE.BoxGeometry(wid - 0.18, 0.5, 0.07).translate(0, 1.2, s), paint));
  // the checker strip along each side
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 16;
  { const c = cv.getContext('2d'); for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#111' : '#eee'; c.fillRect(i * 8, j * 8, 8, 8); } }
  const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
  for (const s of [-1, 1]) g.add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.1).rotateY(s * Math.PI / 2).translate(s * (wid / 2 + 0.065), 0.72, 0.1), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.5 })));
  // the roof sign: TAXI, lit
  const sc = document.createElement('canvas'); sc.width = 256; sc.height = 64;
  { const c = sc.getContext('2d'); c.fillStyle = '#fff6c0'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#1a1a1a'; c.font = 'bold 50px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TAXI', 128, 34); }
  const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
  const signM = new THREE.MeshStandardMaterial({ color: 0xffffff, map: st, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0.9, roughness: 0.4 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.2).translate(0, 1.6, 0.3), [darkM, darkM, darkM, darkM, signM, signM]);
  g.add(sign);
  // wheels, bumpers, lights (front at -z in the model; the group is turned to face you)
  const wl = [];
  for (const sx of [-1, 1]) for (const sz of [wf, wr]) wl.push(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 16).rotateZ(Math.PI / 2).translate(sx * (wid / 2 - 0.12), 0.33, sz).toNonIndexed());
  g.add(new THREE.Mesh(mergeGeometries(wl), new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.9 })));
  g.add(new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(wid + 0.04, 0.18, 0.15).translate(0, 0.42, -h - 0.07), new THREE.BoxGeometry(wid + 0.04, 0.18, 0.15).translate(0, 0.42, h + 0.08)].map((x) => x.toNonIndexed())), darkM));
  const headM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d8, emissiveIntensity: 2.5 });
  g.add(new THREE.Mesh(mergeGeometries([-1, 1].map((sx) => new THREE.BoxGeometry(0.36, 0.13, 0.05).translate(sx * (wid / 2 - 0.3), 0.72, -h - 0.09).toNonIndexed())), headM));
  g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return { group: g, headM, signM };
}

function makeCart() {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.28, metalness: 0.85 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.6 });
  // body along z (1.9 m), a red panel with the menu, the steel counter with a griddle and a gas burner
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.78, 1.9).translate(0, 0.62, 0), steel));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 1.92).translate(0, 0.62, 0), red));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 2.0).translate(0, 1.03, 0), steel));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.7).translate(0, 1.07, -0.4), dark));      // griddle
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.12, 14).translate(0.05, 1.11, 0.45), dark));   // wok ring
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.1, 18, 1, true).translate(0.05, 1.26, 0.45), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide })));
  // a glass sneeze-guard, a lit menu sign, two wheels, a handle, the pole for the canopy
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.32, 1.4).translate(0.42, 1.24, -0.1), new THREE.MeshStandardMaterial({ color: 0xaac0c8, transparent: true, opacity: 0.3, roughness: 0.05 })));
  const mc = document.createElement('canvas'); mc.width = 256; mc.height = 64;
  { const c = mc.getContext('2d'); c.fillStyle = '#ffde59'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#b01818'; c.font = 'bold 40px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HOT FOOD', 128, 34); }
  const mt = new THREE.CanvasTexture(mc); mt.colorSpace = THREE.SRGBColorSpace;
  const menuM = new THREE.MeshStandardMaterial({ map: mt, emissive: 0xffffff, emissiveMap: mt, emissiveIntensity: 0.7 });
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.36).rotateY(Math.PI / 2).translate(0.465, 0.62, 0), menuM));
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.36).rotateY(-Math.PI / 2).translate(-0.465, 0.62, 0), menuM));
  for (const s of [-1, 1]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 16).rotateZ(Math.PI / 2).translate(s * 0.48, 0.22, 0.5), dark));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 8).translate(-0.3, 1.6, 0.0), steel));
  // the flame: a ring of blue-cored tongues on the burner (scaled and flickered every frame)
  const fm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.2, 0.35), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = [];
  for (let k = 0; k < 7; k++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 6).translate(0, 0.11, 0), fm);
    const a = (k / 7) * Math.PI * 2;
    m.position.set(0.05 + Math.cos(a) * 0.1, 1.17, 0.45 + Math.sin(a) * 0.1);
    g.add(m); flames.push(m);
  }
  const blue = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 20).rotateX(Math.PI / 2).translate(0.05, 1.18, 0.45), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.7, 3.0), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(blue);
  g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return { group: g, flames, blue, fm };
}

export function makeProps(scene, parts) {
  const taxi = makeTaxi();
  scene.add(taxi.group);
  const cart = makeCart();
  scene.add(cart.group);
  const canopy = makeUmbrellas(scene, 1);
  canopy.color(0, 0xd8262a, 0.37);
  const bus = makeBus(scene, { color: 0xc81e24 });
  // the queue: cars.js fleet
  const plainMat = (c, r, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
  const glowMat = (c) => new THREE.MeshBasicMaterial({ color: c });
  const fleet = makeFleet(scene, CARS.length, { plainMat, glowMat, shadowy: (m) => { m.frustumCulled = false; } });
  CARS.forEach((c, i) => fleet.color(i, c.col, c.kind));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
  const S2 = new THREE.Vector3(2.3, 2.0, 2.3);

  function placeCars(key, t, v) {
    const D = stormD(v);
    CARS.forEach((c, i) => {
      let x = c.x, y = 0, z = c.z, yaw = c.yaw, rx = 0, rz = 0;
      if (key === 'glass') {
        // shoved along and rolled once the storm's front has passed them
        const pass = Math.max(0, (-c.z) - D);
        if (pass > 0) { const k = Math.min(1, pass / 14); z += 6 * k + pass * 0.15; rz = (c.x > 6 ? 1 : -1) * 1.6 * k; y = 0.8 * Math.sin(k * Math.PI); yaw += 0.6 * k; }
      }
      E.set(rx, yaw, rz); Q.setFromEuler(E);
      M.compose(V.set(x, y, z), Q, S1);
      fleet.set(i, M, key === 'iron' || key === 'titan');
    });
    fleet.commit();
  }

  return {
    taxi, cart, bus,
    update(key, t, v) {
      TU.uT.value = t;
      // ---- taxi ----
      TU.uPaint.value = key === 'venus' ? smooth(-0.4, 5.5, v) : 0;
      TU.uFrost.value = key === 'titan' ? smooth(0.4, 2.5, t) * 0.7 + smooth(2.5, 5.5, t) * 0.3 : 0;
      TU.uCrack.value = key === 'titan' ? smooth(B.titanCatch - LAND.titan + 0.2, B.titanCatch - LAND.titan + 0.9, t) : 0;
      TU.uDents.value = key === 'neptune' ? smooth(0.2, 2.8, t) * 0.4 + smooth(3.0, 3.8, t) * 0.6 : 0;
      TU.uChar.value = key === 'iron' ? smooth(B.ironTaxi - LAND.iron - 0.3, B.ironTaxi - LAND.iron + 2.5, t) : 0;
      taxi.signM.emissiveIntensity = key === 'iron' ? 0.2 : 0.9;
      taxi.headM.emissiveIntensity = key === 'iron' || key === 'titan' ? 3 : 1.2;
      let tx = TAXI.x, ty = 0, tz = TAXI.z, tyaw = Math.PI, trx = 0, trz = 0;
      if (key === 'neptune') {
        // the roof caves in under the volley: it sinks on its springs
        const k = smooth(B.nepVolley - LAND.neptune, B.nepVolley - LAND.neptune + 0.25, t);
        ty = -0.08 * k; trx = 0.03 * k;
      }
      if (key === 'glass') {
        // picked up and carried off: up, over to the right, tumbling (out of the frame in ~1 s)
        const tc = t - (B.glassCarry - LAND.glass);
        const rock = Math.max(0, Math.min(1, (t - (B.glassCarry - LAND.glass) + 1.6) / 1.6));
        trz = 0.06 * Math.sin(t * 17) * rock;
        if (tc > 0) { tz += 7 * tc * tc + 2 * tc; ty += 3.5 * tc * tc + 1.2 * tc; tx += 4 * tc * tc; trz += 2.4 * tc; trx = -1.5 * tc; tyaw += 1.2 * tc; }
      }
      taxi.group.position.set(tx, ty, tz);
      taxi.group.rotation.set(trx, tyaw, trz, 'YXZ');
      // ---- the cart ----
      let cx = CART.x, cy = 0.12, cz = CART.z, cyaw = CART.yaw, crx = 0, crz = 0;
      if (key === 'glass') {
        const tc = t - (B.glassCarry - LAND.glass) - 0.25;
        crz = 0.05 * Math.sin(t * 19) * smooth(5, 7.5, t);
        if (tc > 0) { cz += 8 * tc * tc + 2 * tc; cy += 4 * tc * tc + 1.5 * tc; cx -= 3.5 * tc * tc; crz -= 2.8 * tc; crx = -2 * tc; }
      }
      cart.group.position.set(cx, cy, cz);
      cart.group.rotation.set(crx, cyaw, crz);
      // the gas flame: on in every world until the glass storm blows it out; it flares when the fog lights (Titan)
      const flameOn = key !== 'glass' || t < 1.4;
      const flare = key === 'titan' ? smooth(B.titanFire - LAND.titan - 0.15, B.titanFire - LAND.titan, t) * (1 - smooth(B.titanFire - LAND.titan + 1.5, B.titanFire - LAND.titan + 2.5, t)) : 0;
      cart.flames.forEach((f, k) => {
        const fl = 0.75 + 0.35 * Math.sin(v * 23 + k * 2.3) * Math.sin(v * 13.7 + k);
        f.scale.set(1, flameOn ? fl * (1 + 3 * flare) : 0, 1);
      });
      cart.blue.visible = flameOn;
      // a little heat shimmer / glow over the burner
      cart.group.updateMatrixWorld(true);
      if (flameOn) {
        const p = new THREE.Vector3(0.05, 1.3, 0.45).applyMatrix4(cart.group.matrixWorld);
        parts.puff(p.x, p.y, p.z, 0.22, 1.0, 0.45, 0.12, 0.55, 1, 0.3);
        for (let k = 0; k < 2; k++) { const ph = (v * 1.3 + k * 0.5) % 1; parts.puff(p.x, p.y + 0.1 + ph * 0.9, p.z, 0.12 + ph * 0.3, 0.6, 0.6, 0.62, 0.18 * (1 - ph), 0, k * 0.3); }
      }
      // the canopy (a big umbrella on the cart's pole), damaged like the others
      const cd = [key === 'venus' ? clamp(0.15 + 0.85 * smooth(-0.5, 6.0, v), 0, 0.97) : 0, key === 'titan' ? smooth(1.0, 3.5, t) : 0,
        key === 'neptune' ? smooth(0.3, 3.5, t) : 0, key === 'iron' ? smooth(0.6, 3.0, t) : 0];
      const cp = new THREE.Vector3(-0.3, 2.28, 0.0).applyMatrix4(cart.group.matrixWorld);
      E.set(0.04 + crx, cyaw, crz); Q.setFromEuler(E);
      M.compose(cp, Q, S2);
      canopy.set(0, M, cd, !(key === 'glass' && t > B.glassCarry - LAND.glass - 1.2));
      canopy.commit();
      // ---- the bus: facing you, stopped; shoved over by the storm ----
      let bx = BUS.x, by = 3.15, bz = BUS.z, byaw = Math.PI, brz = 0, bry = 0;
      if (key === 'glass') {
        const tb = t - (B.glassBus - LAND.glass);
        const rock = smooth(-1.5, 0, tb) * (tb < 0 ? 1 : 0);
        brz = 0.04 * Math.sin(t * 9) * rock;
        if (tb > 0) {
          const k = smooth(0, 1.0, tb);
          bry = 0.5 * k; bz += 3.5 * k + 1.5 * tb;
          const roll = Math.min(Math.PI / 2, 0.4 * tb + 2.6 * tb * tb);
          // tip over onto its right side (away from you): pivot about the right-hand bottom edge
          const W = 1.275, x2 = -W * Math.cos(roll) + 3.15 * Math.sin(roll), y2 = W * Math.sin(roll) + 3.15 * Math.cos(roll);
          bx = BUS.x + W + x2; by = y2;
          brz = roll;
        }
      }
      bus.group.position.set(bx, by, bz);
      bus.group.rotation.set(0, byaw + bry, brz, 'YXZ');
      bus.glassM.emissiveIntensity = key === 'iron' ? 0.25 : 0.05;
      placeCars(key, t, v);
    },
  };
}
