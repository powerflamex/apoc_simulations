// What stands on your half: the building fronts (they ride their slabs into the gap), the pools down the middle, the trees
// and lamps, the cafe umbrellas (the wind takes them first), the kiosk, benches, and the column on the block that goes first.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NEAR_B, POOLS, TREES, LAMPS, UMBRELLAS, BENCHES, COLUMN, KIOSK, groundY, POOL_X } from './layout.js';
import { makeBuildings, makeFacadeUniforms } from './facade.js';
import { B, CUT_Z } from './timeline.js';
import { smooth, clamp, wobble } from './util.js';

export const NU = makeFacadeUniforms();
export const PU = { uT: { value: 0 }, uSkyHi: { value: new THREE.Color() }, uSkyLo: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uGlow: { value: 0 } };

function waterMat(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...PU, ...U },
    vertexShader: /* glsl */ `varying vec3 vW; varying vec3 vL; void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uT; uniform vec3 uSkyHi; uniform vec3 uSkyLo; uniform vec3 uSun; uniform float uFlow; uniform float uLowZ; uniform float uClipZ; uniform float uGlow;
      varying vec3 vW; varying vec3 vL;
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      void main() {
        if (vL.z < uClipZ) discard;
        vec3 V = normalize(cameraPosition - vW);
        // ripples; when it pours they stretch into streaks running to the low end, faster nearer it
        float pull = uFlow * (1.0 + 2.5 * exp(-(vL.z - uLowZ) / 2.5));
        vec2 q = vec2(vL.x * 3.0, vL.z * mix(3.0, 0.7, uFlow) + uT * (0.4 + 3.2 * pull));
        float r1 = n2(q) + 0.5 * n2(q * 2.3 + 4.0);
        vec3 N = normalize(vec3((n2(q + vec2(0.3, 0.0)) - n2(q)) * 0.9, 1.0, (n2(q + vec2(0.0, 0.3)) - n2(q)) * 0.9));
        vec3 R = reflect(-V, N);
        vec3 sky = mix(uSkyLo, uSkyHi, pow(clamp(R.y, 0.0, 1.0), 0.6));
        float fr = 0.12 + 0.88 * pow(1.0 - max(dot(V, N), 0.0), 3.0);
        vec3 c = mix(vec3(0.06, 0.26, 0.3), sky, fr);
        c += vec3(1.0, 0.95, 0.85) * pow(max(dot(R, uSun), 0.0), 200.0) * 2.0;
        // foam: streaks drawn toward the low end, a white lip where it goes over
        float streak = smoothstep(0.8, 1.15, r1) * uFlow;
        float lip = uFlow * smoothstep(3.4, 0.0, vL.z - uLowZ) * (0.55 + 0.45 * n2(vec2(vL.x * 6.0, vL.z * 2.0 + uT * 6.0)));
        c = mix(c, vec3(0.92, 0.97, 1.0), clamp(streak * 0.7 + lip, 0.0, 1.0));
        c += vec3(1.0, 0.4, 0.12) * uGlow * 0.25;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function makeProps(scene, ctx, ground) {
  const { plainMat } = ctx;
  const sh = (m) => { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; return m; };
  const onSlab = (obj, x, z) => { ground.slabAt(x, z).group.add(obj); return obj; };

  // ---------------- the buildings ----------------
  const BL = makeBuildings(NEAR_B, NU, 3);
  BL.mesh.castShadow = true; BL.mesh.receiveShadow = true;
  scene.add(BL.mesh);
  const bSlab = NEAR_B.map((b) => (Math.abs(b.x) < 59 ? ground.slabAt(b.x, b.z) : null));
  const m4 = new THREE.Matrix4();

  // ---------------- the pools ----------------
  const rimMat = plainMat(0xd8d2c4, 0.7);
  const pools = POOLS.map((pl, i) => {
    const z0 = Math.max(pl.z0, CUT_Z), z1 = pl.z1, len = z1 - z0, zc = (z0 + z1) / 2;
    const yl = groundY(z0), top = groundY(z1) + 0.25;
    const side = (sx) => new THREE.BoxGeometry(0.3, top - yl + 0.4, len).translate(sx * (POOL_X + 0.15), (top + yl - 0.4) / 2, zc);
    const parts = [side(-1), side(1), new THREE.BoxGeometry(POOL_X * 2 + 0.6, 0.5, 0.3).translate(0, top - 0.25, z1 + 0.15)];
    const low = new THREE.BoxGeometry(POOL_X * 2 + 0.6, top - yl + 0.4, 0.3).translate(0, (top + yl - 0.4) / 2, z0 - 0.15);
    const U = { uFlow: { value: 0 }, uLowZ: { value: z0 }, uClipZ: { value: -1e6 } };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(POOL_X * 2, len, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, zc), waterMat(U));
    water.frustumCulled = false;
    if (i === 2) {
      // the third pool: its low wall stands on the sliver that breaks off at 0:12.3; the rest on the slab behind
      onSlab(sh(new THREE.Mesh(low, rimMat)), 0, -21.5);
      onSlab(sh(new THREE.Mesh(mergeGeometries(parts), rimMat)), 0, -16);
      onSlab(water, 0, -16);
    } else {
      if (!pl.cut) parts.push(low);
      onSlab(sh(new THREE.Mesh(mergeGeometries(parts), rimMat)), 0, zc);
      onSlab(water, 0, zc);
    }
    return { pl, water, U, top, yl, z0, z1 };
  });

  // ---------------- trees (they bend to the gap in the wind), lamps, benches, the kiosk, the column ----------------
  const trunkM = plainMat(0x4a3626, 0.9), leafM = plainMat(0x3f7a2c, 0.9), poleM = plainMat(0x30343a, 0.6);
  const trees = TREES.filter((t) => !t.far).map((t) => {
    const g = new THREE.Group();
    g.position.set(t.x, groundY(t.z), t.z);
    const trunk = sh(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, t.h * 0.6, 6).translate(0, t.h * 0.3, 0), trunkM));
    const crown = new THREE.Group(); crown.position.y = t.h * 0.55;
    const blobs = mergeGeometries([[0, 0.5, 0, 1], [0.6, 0.2, 0.3, 0.72], [-0.55, 0.25, -0.2, 0.7], [0.1, 0.9, -0.3, 0.6], [-0.2, 0.3, 0.6, 0.62]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r * t.r * 0.75, 1).translate(x * t.r, y * t.r, z * t.r)));
    crown.add(sh(new THREE.Mesh(blobs, leafM)));
    g.add(trunk, crown);
    onSlab(g, t.x, t.z);
    return { t, g, crown };
  });
  const lampG = mergeGeometries([new THREE.CylinderGeometry(0.07, 0.1, 6.4, 6).translate(0, 3.2, 0), new THREE.BoxGeometry(0.9, 0.12, 0.3).translate(-0.4, 6.4, 0)]);
  for (const l of LAMPS.filter((t) => !t.far)) { const m = sh(new THREE.Mesh(lampG, poleM)); m.position.set(l.x, groundY(l.z), l.z); m.rotation.y = l.x > 0 ? 0 : Math.PI; onSlab(m, l.x, l.z); }
  const benchG = mergeGeometries([new THREE.BoxGeometry(0.5, 0.08, 1.7).translate(0, 0.45, 0), new THREE.BoxGeometry(0.08, 0.5, 1.7).translate(-0.24, 0.72, 0), new THREE.BoxGeometry(0.45, 0.45, 0.08).translate(0, 0.22, -0.7), new THREE.BoxGeometry(0.45, 0.45, 0.08).translate(0, 0.22, 0.7)]);
  const benchM = plainMat(0x6a4a30, 0.8);
  for (const b of BENCHES) { const m = sh(new THREE.Mesh(benchG, benchM)); m.position.set(b.x, groundY(b.z), b.z); m.rotation.y = b.x > 0 ? Math.PI : 0; onSlab(m, b.x, b.z); }
  {
    const k = new THREE.Group(); k.position.set(KIOSK.x, groundY(KIOSK.z), KIOSK.z);
    k.add(sh(new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 2.4).translate(0, 1.15, 0), plainMat(0x1f5a4a, 0.6))));
    k.add(sh(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 2.9).translate(0, 2.4, 0), plainMat(0xe8e0c8, 0.7))));
    k.add(sh(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 2.0).translate(0.8, 1.3, 0), plainMat(0xf2ead8, 0.8))));
    onSlab(k, KIOSK.x, KIOSK.z);
    const c = new THREE.Group(); c.position.set(COLUMN.x, groundY(COLUMN.z), COLUMN.z);
    const stone = plainMat(0xd9d2c2, 0.75), bronze = plainMat(0x4a6a52, 0.5, { metalness: 0.4 });
    c.add(sh(new THREE.Mesh(mergeGeometries([
      new THREE.BoxGeometry(2.6, 1.0, 2.6).translate(0, 0.5, 0), new THREE.BoxGeometry(1.9, 1.5, 1.9).translate(0, 1.75, 0),
      new THREE.CylinderGeometry(0.5, 0.62, COLUMN.h - 3.4, 14).translate(0, 2.5 + (COLUMN.h - 3.4) / 2, 0),
      new THREE.BoxGeometry(1.5, 0.5, 1.5).translate(0, COLUMN.h - 0.65, 0),
    ]), stone)));
    c.add(sh(new THREE.Mesh(mergeGeometries([
      new THREE.CylinderGeometry(0.22, 0.34, 1.5, 8).translate(0, COLUMN.h + 0.35, 0), new THREE.SphereGeometry(0.24, 10, 8).translate(0, COLUMN.h + 1.3, 0),
      new THREE.BoxGeometry(0.12, 0.12, 1.0).rotateX(-0.5).translate(0.28, COLUMN.h + 0.95, -0.4),
    ]), bronze)));
    onSlab(c, COLUMN.x, COLUMN.z);
  }

  // ---------------- cafe tables (they stay) and umbrellas (the wind takes them, one after another) ----------------
  const tableG = mergeGeometries([new THREE.CylinderGeometry(0.45, 0.45, 0.05, 12).translate(0, 0.74, 0), new THREE.CylinderGeometry(0.04, 0.04, 0.74, 6).translate(0, 0.37, 0), new THREE.CylinderGeometry(0.25, 0.25, 0.03, 10).translate(0, 0.015, 0)]);
  const tableM = plainMat(0xe8e4dc, 0.5);
  const umbG = mergeGeometries([new THREE.ConeGeometry(1.35, 0.55, 8, 1, true).translate(0, 2.35, 0), new THREE.CylinderGeometry(0.025, 0.025, 2.5, 5).translate(0, 1.25, 0)]);
  const umbs = UMBRELLAS.map((u, i) => {
    const t = sh(new THREE.Mesh(tableG, tableM)); t.position.set(u.x, groundY(u.z), u.z); onSlab(t, u.x, u.z);
    const m = sh(new THREE.Mesh(umbG, plainMat(u.col, 0.8, { side: THREE.DoubleSide })));
    scene.add(m);
    return { u, m, go: B.wind + 0.15 + i * 0.27 + u.seed * 0.2 };
  });

  const E = new THREE.Euler();
  function frame(v, s) {
    const av = s.av;
    NEAR_B.forEach((b, i) => { const sl = bSlab[i]; if (!sl) return; if (sl.gone) m4.makeScale(0, 0, 0); else m4.multiplyMatrices(sl.M, BL.base[i]); BL.mesh.setMatrixAt(i, m4); });
    BL.mesh.instanceMatrix.needsUpdate = true;
    // the wind: nothing for the first moments, then it leans on everything and never lets up
    const wind = smooth(B.wind - 0.3, B.wind + 1.6, av);
    for (const t of trees) {
      const fl = wobble(av * 3.1 + t.t.seed * 20, 2) * 0.06 + wobble(av * 7.3 + t.t.seed * 9, 4) * 0.035;
      t.g.rotation.x = -(0.16 + fl) * wind;
      t.crown.rotation.x = -(0.42 + 2.0 * fl) * wind;
      t.crown.scale.set(1 - 0.12 * wind, 1 - 0.1 * wind, 1 + 0.35 * wind);
    }
    for (const o of umbs) {
      const u = av - o.go, x0 = o.u.x, z0 = o.u.z;
      if (u <= 0) { o.m.position.set(x0, groundY(z0), z0); o.m.rotation.set(-0.5 * smooth(-0.9, 0, u) * (0.6 + 0.4 * Math.sin(av * 23 + o.u.seed * 9)), 0, 0); o.m.visible = true; continue; }
      // torn out of its table: up, over and away down the street into the gap
      const z = z0 - 9.0 * u * u - 2.0 * u;
      const hop = 2.6 * Math.sin(Math.min(1, u / 1.3) * Math.PI) + 0.8 * Math.abs(Math.sin(u * 4.0)) * Math.exp(-u * 0.6);
      const x = x0 * (1 - 0.35 * smooth(0, 1.5, u)) + Math.sin(u * 2.3 + o.u.seed * 6) * 0.6;
      let y = groundY(Math.max(z, s.edge)) + 0.2 + hop;
      if (z < s.edge) y -= 4.0 * ((s.edge - z) / 6) ** 1.6;
      o.m.position.set(x, y, z);
      o.m.rotation.set(-1.2 - u * 5.0, u * 2.2 * (o.u.seed - 0.5), u * 3.1 * (o.u.seed - 0.3));
      o.m.visible = z > s.edge - 30;
    }
    // the pools: the one the cut went through empties through the cut at once; the third pours over the edge at 0:12.3
    {
      const p0 = pools[0], k = smooth(0.0, 1.7, av);
      p0.U.uFlow.value = smooth(0, 0.15, av) * (1 - smooth(1.2, 1.7, av));
      p0.water.position.y = p0.top - 0.12 - (p0.top - p0.yl - 0.05) * k; p0.water.visible = k < 0.99;
      const p1 = pools[1]; p1.water.position.y = p1.top - 0.12; p1.U.uFlow.value = 0;
      const p2 = pools[2], u = av - B.pool;
      const k2 = smooth(0.1, 3.6, u);
      p2.U.uFlow.value = smooth(0.0, 0.3, u) * (1 - smooth(3.2, 3.8, u));
      p2.U.uClipZ.value = u > 0 ? -20.55 : -1e6; p2.U.uLowZ.value = u > 0 ? -20.55 : p2.z0;
      p2.water.position.y = p2.top - 0.12 - (p2.top - groundY(-20.6) - 0.05) * k2; p2.water.visible = k2 < 0.99;
    }
    void E; void clamp;
    return { wind };
  }
  return { frame, pools, trees };
}
