// Effects, all pure functions of scene time: soft billboard puffs (smoke, fire, steam, dust, water spray) from a list of
// specs made once at boot; paving chunks; the shockwave ring; CaseOh's shots (bolt, burst, ~34 coins each that fall and stay
// on the ground or the steps); the phones left spinning on the ground where someone was taken.
import * as THREE from 'three';
import { rng, smooth, clamp, lerp } from './util.js';
import { groundY } from './timeline.js';

// ---------------- puffs ----------------
export function makePuffs(scene, max, additive) {
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.attributes.position);
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), iCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), iSz = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
  for (const a of [iPos, iCol, iSz]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iPos', iPos); g.setAttribute('iCol', iCol); g.setAttribute('iSz', iSz);
  g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `attribute vec3 iPos; attribute vec4 iCol; attribute vec2 iSz; varying vec2 vUv; varying vec4 vCol; varying float vSeed;
      void main(){ vUv = position.xy; vCol = iCol; vSeed = iSz.y;
        vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
        float a = iSz.y * 6.2831; vec2 p = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
        mv.xy += p * iSz.x; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec4 vCol; varying float vSeed;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float r = length(vUv) * 2.0;
        if (r > 1.0) discard;
        float nn = 0.55 * n(vUv * 4.0 + vSeed * 17.0) + 0.3 * n(vUv * 9.0 - vSeed * 11.0) + 0.15;
        float a = smoothstep(1.0, 0.25, r) * mix(1.0, nn * 1.4, ${additive ? '0.5' : '0.75'});
        gl_FragColor = vec4(vCol.rgb, clamp(vCol.a * a, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = additive ? 5 : 4; scene.add(mesh);
  const specs = [];
  const tmp = new THREE.Vector3(), order = [];
  return {
    specs, mesh,
    add(s) { const n = specs.length; specs.push({ acc: null, drag: 0, fin: 0.05, fo: 0.6, k: 2, seed: ((n * 0.6180339887) % 1 + 1) % 1, ...s }); },
    frame(t, camera) {
      const live = [];
      for (const s of specs) {
        const u = t - s.t0;
        if (u < 0 || u >= s.life) continue;
        const dr = s.drag > 0 ? (1 - Math.exp(-s.drag * u)) / s.drag : u;
        tmp.copy(s.p).addScaledVector(s.v, dr);
        if (s.acc) tmp.addScaledVector(s.acc, 0.5 * u * u);
        if (s.floor !== undefined && tmp.y < s.floor) continue;
        const al = s.a * smooth(0, s.fin, u) * (1 - smooth(s.life * (1 - s.fo), s.life, u));
        if (al <= 0.002) continue;
        const sz = s.r0 + (s.r1 - s.r0) * (1 - Math.exp(-u * s.k));
        live.push({ x: tmp.x, y: tmp.y, z: tmp.z, sz, al, s, d: 0 });
      }
      if (!additive) {
        const cp = camera.position;
        for (const L of live) L.d = (L.x - cp.x) ** 2 + (L.y - cp.y) ** 2 + (L.z - cp.z) ** 2;
        live.sort((a, b) => b.d - a.d);
      }
      const n = Math.min(live.length, max);
      for (let i = 0; i < n; i++) {
        const L = live[i], c = L.s.col;
        iPos.array[i * 3] = L.x; iPos.array[i * 3 + 1] = L.y; iPos.array[i * 3 + 2] = L.z;
        iCol.array[i * 4] = c.r; iCol.array[i * 4 + 1] = c.g; iCol.array[i * 4 + 2] = c.b; iCol.array[i * 4 + 3] = L.al;
        iSz.array[i * 2] = L.sz * 2; iSz.array[i * 2 + 1] = L.s.seed;
      }
      g.instanceCount = n;
      iPos.needsUpdate = iCol.needsUpdate = iSz.needsUpdate = true;
      iPos.addUpdateRange && (iPos.clearUpdateRanges(), iCol.clearUpdateRanges(), iSz.clearUpdateRanges());
    },
  };
}

// ---------------- debris, the ring, coins, phones, shots ----------------
export function makeFX(scene, { hitP, hitT, shots, lensShot = -1, cam = null, shotPos, muzzle }) {
  const r = rng(77);
  const dm = new THREE.Object3D();
  // paving chunks thrown out by the hit
  const ND = 140;
  const chunkM = new THREE.MeshStandardMaterial({ color: 0x8c8780, roughness: 0.85 });
  const chunks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), chunkM, ND); chunks.castShadow = true; chunks.frustumCulled = false; scene.add(chunks);
  const D = [];
  for (let i = 0; i < ND; i++) {
    const th = r() * 6.283, sp = 4 + r() * 16, up = 4 + r() * 14;
    const v0 = new THREE.Vector3(Math.cos(th) * sp, up, Math.sin(th) * sp * 0.8 + 2.0);
    const p0 = new THREE.Vector3(hitP.x + (r() - 0.5) * 2, 0.6, hitP.z + (r() - 0.5) * 2);
    const tl = (v0.y + Math.sqrt(v0.y * v0.y + 2 * 9.8 * p0.y)) / 9.8;
    const land = p0.clone().addScaledVector(v0, tl); land.y = groundY(land.x, land.z);
    const s = 0.12 + Math.pow(r(), 2) * 0.5;
    D.push({ p0, v0, tl, land, s: new THREE.Vector3(s * (1 + r()), s * 0.5, s * (1 + r())), spin: new THREE.Vector3(r() * 12, r() * 12, r() * 12), rest: new THREE.Euler(0, r() * 6, 0) });
  }
  // the shockwave ring on the ground
  const ringM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 1.0), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 64), ringM); ring.rotation.x = -Math.PI / 2; ring.position.set(hitP.x, 0.08, hitP.z); scene.add(ring);
  // coins
  const PER = 34, NC = shots.length * PER;
  const coinM = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.0, 0.74, 0.28), metalness: 1, roughness: 0.25 });
  const coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.014, 18), coinM, NC); coins.frustumCulled = false; scene.add(coins);
  const C = [];
  const hit = new THREE.Vector3();
  const GR = 7.5;
  for (let j = 0; j < shots.length; j++) {
    shotPos(j, hit);
    for (let k = 0; k < PER; k++) {
      const th = r() * 6.283, up = 0.6 + r() * 2.6, sp = 0.6 + r() * 2.2;
      const p0 = hit.clone().add(new THREE.Vector3((r() - 0.5) * 0.5, (r() - 0.5) * 0.7, (r() - 0.5) * 0.3));
      // (a good share thrown your way: they pile on the steps round your feet)
      let v0 = new THREE.Vector3(Math.cos(th) * sp, up, Math.sin(th) * sp * 0.6 + (k % 3 === 0 ? 1.6 + r() * 1.2 : 0.4));
      // (the one blasted right in front of you: its coins fly at the lens, spread round it)
      if (j === lensShot && cam) { const tgt = new THREE.Vector3(cam.x + (r() - 0.5) * 2.2, cam.y + (r() - 0.5) * 1.8, cam.z); const fl = 0.3 + r() * 0.25;
        v0 = tgt.sub(p0).divideScalar(fl); v0.y += 0.5 * GR * fl; }
      let land = null, tl = 0;
      for (let u = 0.02; u < 4; u += 0.01) {
        const x = p0.x + v0.x * u, z = p0.z + v0.z * u, y = p0.y + v0.y * u - 0.5 * GR * u * u;
        const gy = groundY(x, z) + 0.008;
        if (y <= gy && v0.y - GR * u < 0) { tl = u; land = new THREE.Vector3(x, gy + (k % 4) * 0.01, z); break; }
      }
      if (!land) { tl = 4; land = p0.clone(); }
      C.push({ t0: shots[j], p0, v0, tl, land, spin: new THREE.Vector3(r() * 20, r() * 20, r() * 20), rest: new THREE.Euler((r() - 0.5) * 0.15, r() * 6, (r() - 0.5) * 0.15) });
    }
  }
  const boltM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.4, 0.4), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), boltM); bolt.frustumCulled = false; scene.add(bolt);
  const burstM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 0.9), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const burst = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), burstM); scene.add(burst);
  const shotL = new THREE.PointLight(0xffc060, 0, 14, 1.5); scene.add(shotL);
  // phones left on the ground (registered by people.js: [t, x, z, seed])
  const PH = [];
  const NP = 420;
  const phoneM = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.4 });
  const phones = new THREE.InstancedMesh(new THREE.BoxGeometry(0.075, 0.012, 0.15), phoneM, NP); phones.frustumCulled = false; scene.add(phones);
  const scrs = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.066, 0.14).rotateX(-Math.PI / 2).translate(0, 0.0075, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.8, 2.2) }), NP); scrs.frustumCulled = false; scene.add(scrs);
  const tmp = new THREE.Vector3();
  const hideM = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    phones: PH,
    frame(t) {
      // chunks
      for (let i = 0; i < ND; i++) {
        const c = D[i], u = t - hitT;
        if (u < 0) { chunks.setMatrixAt(i, hideM); continue; }
        if (u < c.tl) { dm.position.copy(c.p0).addScaledVector(c.v0, u); dm.position.y -= 4.9 * u * u; dm.rotation.set(c.spin.x * u, c.spin.y * u, c.spin.z * u); }
        else { dm.position.copy(c.land); dm.position.y += c.s.y * 0.5; dm.rotation.copy(c.rest); }
        dm.scale.copy(c.s); dm.updateMatrix(); chunks.setMatrixAt(i, dm.matrix);
      }
      chunks.instanceMatrix.needsUpdate = true;
      // ring
      { const u = t - hitT; if (u > 0 && u < 1.2) { ring.scale.setScalar(2 + u * 55); ringM.opacity = 0.9 * (1 - smooth(0.05, 1.1, u)); } else ringM.opacity = 0; }
      // coins
      for (let i = 0; i < NC; i++) {
        const c = C[i], u = t - c.t0;
        if (u < 0) { coins.setMatrixAt(i, hideM); continue; }
        if (u < c.tl) { dm.position.copy(c.p0).addScaledVector(c.v0, u); dm.position.y -= 0.5 * GR * u * u; dm.rotation.set(c.spin.x * u, c.spin.y * u, c.spin.z * u); }
        else { dm.position.copy(c.land); dm.rotation.copy(c.rest); }
        dm.scale.setScalar(1); dm.updateMatrix(); coins.setMatrixAt(i, dm.matrix);
      }
      coins.instanceMatrix.needsUpdate = true;
      // the latest shot's bolt and burst
      let j = -1; for (let k = 0; k < shots.length; k++) if (t >= shots[k]) j = k;
      boltM.opacity = 0; burstM.opacity = 0; shotL.intensity = 0;
      if (j >= 0) {
        const u = t - shots[j];
        shotPos(j, hit);
        if (u < 0.09) {
          const a = muzzle(), d = tmp.copy(hit).sub(a), len = d.length();
          const k = clamp(u / 0.05);
          bolt.position.copy(a).addScaledVector(d, 0.5 * k + 0.05); bolt.scale.set(1.6, len * Math.min(k + 0.15, 1) * 0.6, 1.6);
          bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
          boltM.opacity = 0.95 * (1 - smooth(0.05, 0.09, u));
        }
        if (u < 0.3) {
          burst.position.copy(hit); burst.scale.setScalar(0.4 + u * 6); burstM.opacity = 0.9 * (1 - smooth(0.02, 0.3, u));
          shotL.position.copy(hit); shotL.intensity = 25 * (1 - smooth(0.0, 0.25, u));
        }
      }
      // phones
      for (let i = 0; i < NP; i++) {
        const P = PH[i];
        if (!P || t < P[0]) { phones.setMatrixAt(i, hideM); scrs.setMatrixAt(i, hideM); continue; }
        const u = t - P[0];
        dm.position.set(P[1], groundY(P[1], P[2]) + 0.006 + 0.25 * Math.max(0, Math.sin(Math.min(u * 7, Math.PI))) * Math.exp(-u * 2), P[2]);
        dm.rotation.set(0, P[3] * 6.28 + 14 * (1 - Math.exp(-u * 0.6)) * (P[3] < 0.5 ? 1 : -1), 0.25 * Math.sin(u * 9) * Math.exp(-u * 1.5));
        dm.scale.setScalar(1.8); dm.updateMatrix();
        phones.setMatrixAt(i, dm.matrix); scrs.setMatrixAt(i, dm.matrix);
      }
      phones.instanceMatrix.needsUpdate = true; scrs.instanceMatrix.needsUpdate = true;
    },
  };
}
