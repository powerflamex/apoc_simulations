// What each gust carries down the street, so you see it coming before it reaches you: leaves and paper scraps lifting off the
// cobbles and tumbling toward the camera, dust kicked up in brown puffs, hats blown off people's heads. All of it starts
// moving when the gust's front reaches it (wind.js), speeds up, flies, and settles in the lull. Pure functions of v.
import * as THREE from 'three';
import { GUSTS, arrival, gustOne } from './wind.js';
import { rng, smooth, clamp } from './util.js';

const R = rng(31337);
// how far a gust carries something lying at z0 by time v (m, toward -z), how high it is lifted, and how fast it turns
function carried(z0, v, speed, lift, seed) {
  let d = 0, y = 0, spin = 0;
  for (const g of GUSTS) {
    if (g.k < 0.6) continue;
    const t0 = arrival(g, z0 - d) + 0.08 * seed;      // the front reaches it (it may already have been moved)
    const span = g.rise + g.hold + g.fall * 0.7;
    const t = v - t0;
    if (t <= 0) continue;
    const tt = Math.min(t, span);
    // it starts slowly, then flies at the gust's speed, then drops out as the gust fades
    const ramp = tt < 0.4 ? tt * tt / 0.8 : tt - 0.2;
    d += speed * g.k * ramp;
    if (t < span + 0.6) {
      const u = clamp(t / (span + 0.6));
      y = Math.max(y, lift * g.k * Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(t * 7 + seed * 9)));
      spin += t * (6 + 6 * seed) * g.k;
    } else spin += span * (6 + 6 * seed) * g.k;
  }
  return { d, y, spin };
}

export function makeDebris(scene, people) {
  // ---- leaves and scraps of paper ----
  const NL = 220;
  const leafG = new THREE.PlaneGeometry(0.09, 0.06);
  const leafM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
  const leaves = new THREE.InstancedMesh(leafG, leafM, NL);
  leaves.frustumCulled = false; leaves.castShadow = true;
  const LC = [0xc8862a, 0xa8551e, 0xd8b23a, 0x7a8a2a, 0xf2efe8, 0xe8e2d0, 0x9a3a1e, 0xd85a8a];
  const L = [];
  const c = new THREE.Color();
  for (let i = 0; i < NL; i++) {
    const paper = R() < 0.25;
    L.push({ x: -4.2 + 8.4 * R(), z: -14 + 40 * R(), s: paper ? 1.6 + R() : 0.8 + 0.6 * R(), seed: R(), sp: 5 + 3 * R(), lift: 0.6 + 1.8 * R(), dx: (R() - 0.5) * 0.25 });
    leaves.setColorAt(i, c.set(paper ? LC[4 + Math.floor(R() * 2)] : LC[Math.floor(R() * LC.length)]));
  }
  scene.add(leaves);
  // ---- dust: soft brown puffs kicked up where each front passes ----
  const ND = 90;
  const dustM = new THREE.ShaderMaterial({
    uniforms: {}, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aP; attribute float aA; varying vec2 vUv; varying float vA; varying float vDist;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { vUv = uv * 2.0 - 1.0; vA = aA; vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); vDist = -mv.z; mv.xy += position.xy * aP.w; gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `varying vec2 vUv; varying float vA; varying float vDist;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float r = length(vUv); float a = smoothstep(1.0, 0.2, r) * vA * smoothstep(1.0, 3.0, vDist);
        gl_FragColor = vec4(vec3(0.5, 0.43, 0.34), a); }`,
  });
  const dg = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  dg.index = quad.index; dg.setAttribute('position', quad.attributes.position); dg.setAttribute('uv', quad.attributes.uv);
  const aP = new Float32Array(ND * 4), aA = new Float32Array(ND);
  dg.setAttribute('aP', new THREE.InstancedBufferAttribute(aP, 4)); dg.setAttribute('aA', new THREE.InstancedBufferAttribute(aA, 1));
  dg.instanceCount = ND;
  const dust = new THREE.Mesh(dg, dustM); dust.frustumCulled = false; dust.renderOrder = 4;
  scene.add(dust);
  const D = [];
  for (let i = 0; i < ND; i++) D.push({ g: 1 + (i % 2), x: -4 + 8 * R(), z: -12 + 34 * R(), seed: R() });
  // ---- hats blown off heads (a sun hat, caps, a straw hat): people up the street, taken by gusts 2 and 3 ----
  // (on the heads of people standing at the stalls up the street: the ones nearest the given spots)
  const SPOTS = [[1.6, 9.5, 1], [-1.7, 12.0, 1], [1.7, 15.5, 1], [-1.6, 7.4, 2], [1.8, 6.6, 2], [-1.8, 18.0, 1]];
  const HATS = SPOTS.map(([x, z, g], i) => {
    let best = null, bd = 1e9;
    for (const p of people) { if (p.kind !== 'shop') continue; const d = Math.hypot(p.x0 - x, p.z0 - z); if (d < bd && !p.hat) { bd = d; best = p; } }
    if (best) best.hat = true;
    return { x: best ? best.x0 : x, z: best ? best.z0 : z, y: (best ? best.s : 1) * 1.73 + 0.01, kind: i % 3, g, who: best };
  });
  const hatM = [new THREE.MeshStandardMaterial({ color: 0xe8d8a8, roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: 0xc8302a, roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: 0x2a4a8a, roughness: 0.7 })];
  const hatGeo = [
    new THREE.CylinderGeometry(0.11, 0.12, 0.1, 16).translate(0, 0.05, 0),                          // crown
    new THREE.CylinderGeometry(0.22, 0.22, 0.012, 24),                                             // brim
  ];
  const hats = HATS.map((h) => {
    const grp = new THREE.Group();
    const m = hatM[h.kind];
    grp.add(new THREE.Mesh(hatGeo[0], m));
    if (h.kind !== 1) grp.add(new THREE.Mesh(hatGeo[1], m)); else grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.12).translate(0, 0, 0.12), m));
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    scene.add(grp);
    return { ...h, grp, seed: R() };
  });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  return {
    hats: HATS,
    update(v, on = true) {
      leaves.visible = on; dust.visible = on; for (const h of hats) h.grp.visible = on;
      if (!on) return;
      L.forEach((l, i) => {
        const k = carried(l.z, v, l.sp, l.lift, l.seed);
        const y = 0.012 + k.y;
        p.set(l.x + l.dx * k.d, y, l.z - k.d);
        const air = smooth(0.03, 0.15, k.y);
        e.set(-Math.PI / 2 * (1 - air) + k.spin * air, l.seed * 6 + k.spin * 0.7 * air, k.spin * 0.4 * air);
        q.setFromEuler(e); sc.setScalar(l.s);
        m4.compose(p, q, sc); leaves.setMatrixAt(i, m4);
      });
      leaves.instanceMatrix.needsUpdate = true;
      D.forEach((d, i) => {
        const g = GUSTS[d.g];
        const t = v - arrival(g, d.z) - 0.1 * d.seed;
        const life = 1.4;
        if (t < 0 || t > life) { aA[i] = 0; aP.set([0, -100, 0, 0], i * 4); return; }
        const u = t / life;
        aP.set([d.x, 0.15 + 0.9 * u, d.z - 6 * g.k * t, 0.6 + 2.2 * u], i * 4);
        aA[i] = 0.2 * Math.sin(Math.PI * u) * g.k;
      });
      dg.attributes.aP.needsUpdate = true; dg.attributes.aA.needsUpdate = true;
      hats.forEach((h) => {
        const g = GUSTS[h.g];
        const t = v - arrival(g, h.z) - 0.15 * h.seed;
        if (t < 0) { h.grp.position.set(h.x, h.y, h.z); h.grp.rotation.set(0, h.seed * 6, 0); return; }
        // lifted off and flung down the street, tumbling, falling back as the gust passes
        const d = (t < 0.3 ? t * t / 0.6 : t - 0.15) * 7 * g.k;
        const up = 1.2 * Math.sin(Math.PI * clamp(t / 1.8)) * g.k;
        const fall = t > 1.8 ? Math.min(h.y, (t - 1.8) * (t - 1.8) * 4) : 0;
        h.grp.position.set(h.x + 0.3 * Math.sin(t * 3 + h.seed * 7), Math.max(0.03, h.y + up - fall), h.z - Math.min(d, 9 + 6 * h.seed));
        h.grp.rotation.set(t * 9 * (0.5 + h.seed), h.seed * 6 + t * 4, t * 6);
      });
    },
  };
}
