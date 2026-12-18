// The airliner (everyone-vanishes' wide-body twin, ~67 m, in a white livery with a blue tail) with faces at its windows,
// and the Space Station (jump-trillion's: a 109 m truss, eight pairs of gold solar wings, the module stack).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const LOGV = `
#include <common>\n#include <logdepthbuf_pars_vertex>\n`;
const LOGF = `
#include <logdepthbuf_pars_fragment>\n`;
const G = (g) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
function pmat(color, rough, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra }); }

export const NOSE = 35.4, PL = 66.8, R0 = 2.98;
export function makeAirliner() {
  const prof = [];
  for (let i = 0; i <= 60; i++) {
    const s = i / 60;
    let r = R0;
    if (s < 0.09) r = R0 * Math.pow(1 - Math.pow(1 - s / 0.09, 2.0), 0.55);
    if (s > 0.74) r = R0 * (1 - 0.82 * Math.pow((s - 0.74) / 0.26, 1.3));
    prof.push(new THREE.Vector2(Math.max(r, 0.08), -NOSE + s * PL));
  }
  const fus = new THREE.LatheGeometry(prof, 32).rotateX(Math.PI / 2).toNonIndexed();
  { const a = fus.attributes.position, t0 = -NOSE + 0.7 * PL; for (let i = 0; i < a.count; i++) { const z = a.getZ(i); if (z > t0) a.setY(i, a.getY(i) + Math.pow((z - t0) / (0.3 * PL), 1.6) * 2.0); } fus.computeVertexNormals(); }
  const plan = (pts, thick) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))), { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, thick / 2, 0).toNonIndexed();
  const wingR = plan([[2.4, -9.6], [32.0, 9.0], [32.0, 11.4], [2.4, 3.0]], 0.6); wingR.rotateZ(0.105).translate(0, -1.7, 0);
  const tipR = plan([[0, 0], [0.5, 2.6], [0.5, 4.0], [0, 2.4]], 0.25).rotateZ(-Math.PI / 2 + 0.3).translate(32.0, 1.7, 8.0);
  const wingL = wingR.clone().scale(-1, 1, 1), tipL = tipR.clone().scale(-1, 1, 1);
  const stabR = plan([[0.8, 21.5], [9.6, 27.6], [9.6, 29.4], [0.8, 27.4]], 0.32).translate(0, 1.0, 0);
  const stabL = stabR.clone().scale(-1, 1, 1);
  const finS = new THREE.Shape([[0, 18.5], [0, 30.6], [11.9, 31.2], [11.9, 28.3]].map(([y, z]) => new THREE.Vector2(z, y)));
  const fin = new THREE.ExtrudeGeometry(finS, { depth: 0.45, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.22, 1.6, 0).toNonIndexed();
  const ENG = [-15.9, 15.9];
  const nacelle = (x) => new THREE.CylinderGeometry(1.7, 1.45, 6.0, 24, 1, true).rotateX(Math.PI / 2).translate(x, -2.4, -2.6).toNonIndexed();
  const lip = (x) => new THREE.TorusGeometry(1.62, 0.16, 8, 28).translate(x, -2.4, -5.6).toNonIndexed();
  const fan = (x) => new THREE.CircleGeometry(1.55, 24).rotateY(Math.PI).translate(x, -2.4, -5.45).toNonIndexed();
  const pylon = (x) => new THREE.BoxGeometry(0.5, 1.5, 6.5).translate(x, -0.9, -0.6).toNonIndexed();
  const g = new THREE.Group();
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; g.add(m); return m; };
  // white fuselage with a blue belly stripe and cheat line (drawn in the material), a blue fin
  const fusM = pmat(0xf2f3f5, 0.35, { metalness: 0.15 });
  fusM.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float y = vOP.y; float stripe = smoothstep(-0.5, -0.45, y) * (1.0 - smoothstep(-0.2, -0.15, y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.22, 0.6), stripe);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.77, 0.8), smoothstep(-1.4, -2.2, y)); }`);
  };
  add(G([fus]), fusM);
  add(G([fin]), pmat(0x153a8a, 0.4, { metalness: 0.2 }));
  add(G([wingR, wingL, tipR, tipL, stabR, stabL, ...ENG.map(pylon)]), pmat(0xb4b9c0, 0.42, { metalness: 0.3 }));
  add(G(ENG.flatMap((x) => [nacelle(x), lip(x)])), pmat(0xe4e6ea, 0.35, { metalness: 0.25, side: THREE.DoubleSide }));
  add(G(ENG.map(fan)), pmat(0x0c0d10, 0.5, { metalness: 0.5 }));
  add(G([...[-1.15, -0.4, 0.4, 1.15].map((x) => new THREE.BoxGeometry(0.66, 0.5, 0.12).rotateX(-0.95).rotateY(-x * 0.32).translate(x * 1.02, 1.62, -NOSE + 0.72 + Math.abs(x * 1.02) * 0.38))]), pmat(0x0c1016, 0.2));
  // the cabin windows (both sides): small rounded panes, a face looking out of most of them
  const winN = 76, wins = [];
  for (const sx of [-1, 1]) for (let k = 0; k < winN; k++) wins.push({ sx, z: -NOSE + 8.5 + k * 0.53 });
  const quad = new THREE.PlaneGeometry(0.34, 0.46);
  const wg = new THREE.InstancedBufferGeometry();
  wg.index = quad.index; wg.setAttribute('position', quad.attributes.position); wg.setAttribute('uv', quad.attributes.uv); wg.setAttribute('normal', quad.attributes.normal);
  const aW = new Float32Array(wins.length * 4);
  wins.forEach((w, i) => aW.set([w.sx * (R0 + 0.012), 0.52, w.z, w.sx], i * 4));
  wg.setAttribute('aW', new THREE.InstancedBufferAttribute(aW, 4));
  wg.instanceCount = wins.length;
  const winMat = new THREE.ShaderMaterial({
    uniforms: { uLight: { value: 1 } }, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aW; varying vec2 vUv; varying float vSeed; ${LOGV}
      void main() { vUv = uv; vSeed = fract(sin(aW.z * 12.9898 + aW.w * 4.1) * 43758.5453);
        vec3 p = vec3(aW.x, aW.y + position.y, aW.z + position.x * aW.w);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform float uLight; varying vec2 vUv; varying float vSeed; ${LOGF}
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = (vUv - 0.5) * vec2(0.34, 0.46);
        float r = length(max(abs(p) - vec2(0.1, 0.16), 0.0)) - 0.065;
        if (r > 0.0) discard;
        vec3 col = vec3(0.05, 0.06, 0.08);
        if (vSeed < 0.82) {
          // a face filling the window: skin oval, hair on top, two eyes, an open mouth for some
          vec3 skin = mix(vec3(0.95, 0.75, 0.6), vec3(0.45, 0.28, 0.18), fract(vSeed * 7.3));
          vec2 f = p - vec2(0.0, -0.02);
          float face = step(length(f / vec2(0.1, 0.13)), 1.0);
          float hair = step(length((p - vec2(0.0, 0.07)) / vec2(0.115, 0.09)), 1.0) * step(0.02, p.y - 0.0);
          vec3 hairC = mix(vec3(0.08, 0.05, 0.03), vec3(0.6, 0.45, 0.25), step(0.7, fract(vSeed * 13.1)));
          col = mix(col, skin, face);
          col = mix(col, hairC, hair * (1.0 - step(p.y, 0.035)));
          float eyes = step(length(vec2(abs(f.x) - 0.04, f.y - 0.02) / vec2(0.016, 0.02)), 1.0);
          col = mix(col, vec3(0.05), eyes * face);
          float mouth = step(length((f - vec2(0.0, -0.065)) / vec2(0.028, 0.02 + 0.02 * step(0.4, vSeed))), 1.0);
          col = mix(col, vec3(0.2, 0.04, 0.04), mouth * face);
          // a hand pressed to the glass for some
          if (fract(vSeed * 3.7) < 0.3) col = mix(col, skin * 0.95, step(length((p - vec2(0.085, -0.1)) / vec2(0.04, 0.06)), 1.0));
        }
        // the cabin light inside, a glint on the glass
        col *= 0.9 + 0.5 * uLight;
        col += vec3(0.15, 0.17, 0.2) * smoothstep(0.05, 0.2, p.y + p.x * 0.5) * 0.35;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const wm = new THREE.Mesh(wg, winMat); wm.frustumCulled = false; g.add(wm);
  return { g, ENG, winMat };
}

export function makeISS() {
  const g = new THREE.Group();
  const S = (c, r = 0.5, m = 0.3) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const truss = S(0xb8bcc2, 0.5, 0.5), white = S(0xe8e8e4, 0.6, 0.1), gold = S(0xb88a2a, 0.3, 0.6), rad = S(0xf2f2f0, 0.7, 0);
  g.add(new THREE.Mesh(box(109, 1.6, 1.6, 0, 0, 0), truss));
  const wings = [];
  for (const sx of [-1, 1]) for (const dx of [44, 52]) for (const sz of [-1, 1]) wings.push(box(4.6, 0.12, 34, sx * dx, 0, sz * 19));
  const wingMat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3(0.5, 0.7, 0.5) } },
    vertexShader: `varying vec3 vP; varying vec3 vN; ${LOGV} void main(){ vP = position; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform vec3 uSun; varying vec3 vP; varying vec3 vN; ${LOGF} void main(){
      #include <logdepthbuf_fragment>
      vec2 c = fract(vec2(vP.x / 0.9, vP.z / 1.1)); float grid = step(0.08, c.x) * step(0.06, c.y);
      float l = 0.4 + 0.8 * abs(dot(normalize(vN), uSun));
      vec3 col = mix(vec3(0.35, 0.25, 0.08), vec3(0.95, 0.68, 0.24), grid) * l;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  g.add(new THREE.Mesh(mergeGeometries(wings), wingMat));
  g.add(new THREE.Mesh(mergeGeometries([box(1, 1, 76, -48, 0, 0), box(1, 1, 76, 48, 0, 0)]), truss));
  g.add(new THREE.Mesh(mergeGeometries([box(3, 0.1, 14, -18, 0, 8), box(3, 0.1, 14, 18, 0, 8), box(3, 0.1, 14, -22, 0, 8), box(3, 0.1, 14, 22, 0, 8)]), rad));
  const mods = [];
  const cyl = (r, l, x, y, z, ax = 'z') => { const c = new THREE.CylinderGeometry(r, r, l, 16); if (ax === 'z') c.rotateX(Math.PI / 2); if (ax === 'x') c.rotateZ(Math.PI / 2); return c.translate(x, y, z); };
  mods.push(cyl(2.1, 45, 0, -2.6, 2), cyl(2.2, 8.5, 0, -2.6, -22), cyl(2.1, 8, 6, -2.6, -8, 'x'), cyl(2.1, 8, -6, -2.6, -8, 'x'), cyl(1.6, 6, 0, -2.6, 27));
  g.add(new THREE.Mesh(mergeGeometries(mods), white));
  g.add(new THREE.Mesh(mergeGeometries([box(9, 0.1, 3, 0, -2.6, 20), box(9, 0.1, 3, 0, -2.6, 24)]), gold));
  g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return { g, wingMat };
}
