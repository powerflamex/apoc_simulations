// A jointed person (jump-trillion's you.js, made reusable): 1.75 m tall in metres, facing +z, built round a pelvis. Every
// joint is set directly by setPose(P) (angles in radians), and place(pos, quat) puts the pelvis at a world point with the
// whole body turned by quat, so a figure can tumble, stream like a flag or float upright. Options: colours, the top
// ('hoodie' or 'shirt'), hair ('short', 'long', 'bun', 'cap'), and a face that can scream (mouth 0..1) and stare (eyes).
// Joint signs: hip/shoulder rotation.x < 0 swings the limb forward (up); knee > 0 flexes; elbow < 0 flexes; pelvis/torso
// rotation.x > 0 leans forward; neck/head rotation.x > 0 looks down; shoulder rotation.z = sx * a raises the arm out sideways.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mono } from './util.js';

const HIP_Y = 0.9, THIGH = 0.42, SHIN = 0.41, ANKLE_Y = 0.075;
const UPPER = 0.28, FORE = 0.25;
export const DIMS = { HIP_Y, THIGH, SHIN, ANKLE_Y, UPPER, FORE };

const DETAIL = /* glsl */ `
float yh(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float yn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(yh(i), yh(i + vec3(1,0,0)), f.x), mix(yh(i + vec3(0,1,0)), yh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(yh(i + vec3(0,0,1)), yh(i + vec3(1,0,1)), f.x), mix(yh(i + vec3(0,1,1)), yh(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// wind flutter shared by every figure (main.js sets it): uFlap 0..1, uFT time; each figure scales it with its own uWindK
export const FLAP = { uFlap: { value: 0 }, uFT: { value: 0 } };
// a soft fill/rim added to every figure (main.js): uFill colour added on surfaces facing uFillDir (world)
export const FILL = { uFillCol: { value: new THREE.Color(0, 0, 0) }, uFillDir: { value: new THREE.Vector3(0, 0, 1) } };

function fabric(color, rough, kind, windK) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
  m.userData.kind = kind;
  m.userData.uRim = { value: new THREE.Color(0, 0, 0) };
  m.userData.uWindK = windK;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = m.userData.uRim;
    sh.uniforms.uFlap = FLAP.uFlap; sh.uniforms.uFT = FLAP.uFT; sh.uniforms.uWindK = windK;
    sh.uniforms.uFillCol = FILL.uFillCol; sh.uniforms.uFillDir = FILL.uFillDir;
    const flap = kind === 1 ? `
        { float w = sin(position.y * 55.0 + uFT * 31.0 + position.x * 40.0) * 0.6 + sin(position.y * 23.0 - uFT * 19.0 + position.z * 37.0) * 0.4;
          transformed += normal * uFlap * uWindK * 0.016 * w; }`
      : kind === 3 ? `
        { float w = sin(position.x * 90.0 + uFT * 37.0) * sin(position.z * 70.0 + uFT * 29.0 + position.y * 60.0);
          transformed += normal * uFlap * uWindK * 0.014 * (0.4 + w) + vec3(0.0, 0.0, 1.0) * uFlap * uWindK * 0.012 * w; }` : '';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; uniform float uFlap; uniform float uFT; uniform float uWindK;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;' + flap);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; uniform vec3 uRim; uniform vec3 uFillCol; uniform vec3 uFillDir;\n${DETAIL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float k = ${kind.toFixed(1)};
          if (k < 0.5) {          // denim / trousers
            float tw = sin((vOP.x + vOP.y + vOP.z) * 2600.0) * 0.5 + 0.5;
            float fade = yn(vOP * 18.0) * 0.6 + yn(vOP * 70.0) * 0.4;
            diffuseColor.rgb *= 0.82 + 0.16 * tw + 0.3 * smoothstep(0.45, 0.85, fade);
          } else if (k < 1.5) {   // fleece / cotton
            diffuseColor.rgb *= 0.86 + 0.22 * yn(vOP * 160.0) + 0.1 * yn(vOP * 25.0);
          } else if (k < 2.5) {   // skin
            diffuseColor.rgb *= 0.93 + 0.12 * yn(vOP * 90.0);
          } else if (k < 3.5) {   // hair
            diffuseColor.rgb *= 0.7 + 0.6 * yn(vOP * vec3(400.0, 60.0, 400.0));
          } else {                // shoes, eyes, mouth
            diffuseColor.rgb *= 0.94 + 0.08 * yn(vOP * 300.0);
          }
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 nV = normalize(vNormal);
          totalEmissiveRadiance += diffuseColor.rgb * uRim * pow(1.0 - abs(dot(nV, normalize(vViewPosition))), 3.0);
          vec3 nW = normalize((vec4(nV, 0.0) * viewMatrix).xyz);
          totalEmissiveRadiance += diffuseColor.rgb * uFillCol * (0.35 + 0.65 * max(dot(nW, uFillDir), 0.0)); }`);
  };
  m.customProgramCacheKey = () => 'fig-' + kind;
  return m;
}

function lathe(pts, zs = 1, seg = 24) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.scale(1, 1, zs);
  return g;
}
function shoePart(profile, width, bevel, plan, smoothOutline = false) {
  let shape;
  if (smoothOutline) {
    shape = new THREE.Shape();
    shape.moveTo(profile[0][0], profile[0][1]);
    shape.splineThru([...profile.slice(1), profile[0]].map(([a, y]) => new THREE.Vector2(a, y)));
  } else shape = new THREE.Shape(profile.map(([a, y]) => new THREE.Vector2(a, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 5, steps: 1 });
  g.translate(0, 0, -(width - 2 * bevel) / 2);
  g.rotateY(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); p.setX(i, p.getX(i) * plan(z, y)); }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const w = mergeVertices(g, 1e-5);
  w.computeVertexNormals();
  return w;
}
const footPlan = (z, y) => {
  const t = (z + 0.085) / 0.275;
  let w = 0.78 + 0.22 * Math.sin(Math.min(1, t / 0.72) * Math.PI / 2);
  if (t > 0.8) w *= Math.sqrt(Math.max(0.05, 1 - Math.pow((t - 0.8) / 0.215, 2)));
  if (t < 0.08) w *= 0.75 + 0.25 * Math.sqrt(Math.max(0, t / 0.08));
  return w * (1 - 0.15 * Math.max(0, y - 0.05) / 0.06);
};
// merge the plain mesh children of a group by material (fewer draw calls)
function mergeKids(group) {
  const by = new Map();
  for (const c of [...group.children]) {
    if (!c.isMesh || c.children.length) continue;
    c.updateMatrix();
    const g = c.geometry.clone().applyMatrix4(c.matrix);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (g.index) { /* keep */ } else { /* fine */ }
    const key = c.material.uuid;
    if (!by.has(key)) by.set(key, { mat: c.material, geos: [] });
    by.get(key).geos.push(g.index ? g.toNonIndexed() : g);
    group.remove(c);
  }
  for (const { mat, geos } of by.values()) group.add(new THREE.Mesh(mergeGeometries(geos), mat));
}

function makeShoe(M) {
  const g = new THREE.Group();
  const sole = shoePart([[-0.085, 0.006], [-0.07, 0], [0.16, 0], [0.183, 0.006], [0.192, 0.018], [0.188, 0.028], [0.15, 0.027], [-0.05, 0.034], [-0.088, 0.035]], 0.106, 0.006, footPlan);
  const upPts = [[-0.083, 0.03], [-0.09, 0.07], [-0.084, 0.098], [-0.065, 0.108], [-0.03, 0.094], [0.0, 0.088], [0.025, 0.104], [0.04, 0.1],
    [0.085, 0.08], [0.13, 0.062], [0.165, 0.048], [0.186, 0.032], [0.185, 0.026], [0.15, 0.027], [-0.05, 0.032]];
  const upper = shoePart(upPts, 0.094, 0.012, (z, y) => footPlan(z, y) * 0.97, true);
  const stripe = shoePart([[-0.06, 0.045], [-0.02, 0.05], [0.07, 0.07], [0.1, 0.066], [0.02, 0.043], [-0.05, 0.037]], 0.1, 0.004, (z, y) => footPlan(z, y) * 1.0);
  const laceG = [];
  for (let k = 0; k < 5; k++) { const z = 0.035 + k * 0.022, y = 0.097 - k * 0.0085; laceG.push(new THREE.BoxGeometry(0.05, 0.005, 0.007).rotateX(-0.45).translate(0, y + 0.002, z)); }
  g.add(new THREE.Mesh(sole, M.sole), new THREE.Mesh(upper, M.shoe), new THREE.Mesh(stripe, M.stripe), new THREE.Mesh(mergeGeometries(laceG), M.sole));
  return g;
}
function makeSock(M) {
  // a foot in a white sock: a padded foot shape, the toes rounded
  const g = shoePart([[-0.07, 0.0], [0.14, 0.0], [0.172, 0.014], [0.165, 0.035], [0.11, 0.05], [0.02, 0.075], [-0.03, 0.1], [-0.07, 0.09], [-0.08, 0.03]], 0.085, 0.02, footPlan, true);
  return new THREE.Mesh(g, M.sock);
}

function makeHand(M, side, simple = false) {
  const hand = new THREE.Group();
  hand.add(new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.094, 0.082, 3, 0.014).translate(0, -0.05, 0), M.skin));
  if (simple) {
    // (fingers fixed in a loose curl, one mesh with the palm: for the people round you)
    const geos = [];
    for (let f = 0; f < 4; f++) geos.push(new THREE.CapsuleGeometry(0.009, 0.07, 3, 6).translate(0, -0.035, 0).rotateZ(0.45).translate(0, -0.094, (f - 1.5) * 0.019));
    geos.push(new THREE.CapsuleGeometry(0.01, 0.06, 3, 6).translate(0, -0.03, 0).rotateX(-0.5 * side).rotateZ(0.35).translate(0.006, -0.03, 0.036 * -side));
    for (const g of geos) { g.deleteAttribute('uv'); }
    hand.add(new THREE.Mesh(mergeGeometries(geos.map((g) => g.index ? g.toNonIndexed() : g)), M.skin));
    return { hand, fingers: [], thumb: [] };
  }
  const fingers = [];
  const LEN = [[0.04, 0.025, 0.02], [0.044, 0.027, 0.021], [0.042, 0.026, 0.02], [0.033, 0.02, 0.017]];
  for (let f = 0; f < 4; f++) {
    const root = new THREE.Group();
    root.position.set(0, -0.094, (f - 1.5) * 0.019);
    hand.add(root);
    let parent = root;
    const segs = [];
    for (let k = 0; k < 3; k++) {
      const L = LEN[f][k], r = 0.0098 - k * 0.0011 - (f === 3 ? 0.001 : 0);
      const seg = new THREE.Group();
      if (k > 0) seg.position.y = -LEN[f][k - 1];
      parent.add(seg);
      seg.add(new THREE.Mesh(new THREE.CapsuleGeometry(r, L - r, 3, 8).translate(0, -L / 2, 0), M.skin));
      segs.push(seg);
      parent = seg;
    }
    fingers.push(segs);
  }
  const tRoot = new THREE.Group();
  tRoot.position.set(0.006, -0.03, 0.036 * -side);
  hand.add(tRoot);
  const thumb = [];
  {
    let parent = tRoot;
    const TL = [0.04, 0.03, 0.026];
    for (let k = 0; k < 3; k++) {
      const seg = new THREE.Group();
      if (k > 0) seg.position.y = -TL[k - 1];
      parent.add(seg);
      const r = 0.011 - k * 0.0012;
      seg.add(new THREE.Mesh(new THREE.CapsuleGeometry(r, TL[k] - r, 3, 8).translate(0, -TL[k] / 2, 0), M.skin));
      thumb.push(seg);
      parent = seg;
    }
    tRoot.rotation.set(-0.5 * side, 0, 0.35);
  }
  return { hand, fingers, thumb };
}

export function makeFigure(scene, opts = {}) {
  const wk = { value: opts.windK ?? 1 };
  const M = {
    top: fabric(opts.top ?? 0xf2a516, 0.92, 1, wk), pants: fabric(opts.pants ?? 0x2f4d7d, 0.85, 0, wk), skin: fabric(opts.skin ?? 0xc98d68, 0.55, 2, wk),
    hair: fabric(opts.hair ?? 0x2a1a10, 0.7, 3, wk), shoe: fabric(opts.shoe ?? 0xf3f1ec, 0.55, 4, wk), sole: fabric(0xfbfaf6, 0.7, 4, wk),
    stripe: fabric(opts.stripe ?? 0xc8261e, 0.6, 4, wk), dark: fabric(0x161210, 0.5, 4, wk), white: fabric(0xf4f1ea, 0.35, 4, wk),
    cord: fabric(0xeeeeea, 0.8, 1, wk), mouth: fabric(0x3a0c0c, 0.9, 4, wk), teeth: fabric(0xf2eee4, 0.4, 4, wk), lip: fabric(opts.lip ?? 0xa8584c, 0.55, 2, wk),
    sock: fabric(0xf2f0ea, 0.95, 1, wk), iris: fabric(opts.eye ?? 0x3a2416, 0.3, 4, wk),
  };
  const mats = Object.values(M);
  const root = new THREE.Group();
  scene.add(root);
  const pelvis = new THREE.Group();
  root.add(pelvis);
  const S = opts.scale ?? 1;
  root.scale.setScalar(S);

  // ---- hips and legs ----
  pelvis.add(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12).scale(0.158, 0.1, 0.1).translate(0, -0.035, 0), M.pants));
  const legs = [];
  for (const side of [0, 1]) {
    const x = side === 0 ? -0.105 : 0.105;
    const hip = new THREE.Group(); hip.position.set(x, -0.01, 0); pelvis.add(hip);
    hip.add(new THREE.Mesh(lathe([[0.0, 0.03], [0.07, 0.025], [0.088, -0.02], [0.084, -0.12], [0.077, -0.25], [0.066, -0.36], [0.06, -0.42], [0.0, -0.43]], 0.92), M.pants));
    const knee = new THREE.Group(); knee.position.set(0, -THIGH, 0); hip.add(knee);
    knee.add(new THREE.Mesh(lathe([[0.0, 0.035], [0.056, 0.03], [0.059, -0.005], [0.057, -0.08], [0.052, -0.2], [0.049, -0.3], [0.052, -0.36], [0.056, -0.395], [0.054, -0.405], [0.0, -0.41]], 0.93), M.pants));
    const ankle = new THREE.Group(); ankle.position.set(0, -SHIN, 0); knee.add(ankle);
    const shoe = makeShoe(M); shoe.position.set(0, -ANKLE_Y, 0); ankle.add(shoe);
    const sock = makeSock(M); sock.position.set(0, -ANKLE_Y, 0); sock.visible = false; ankle.add(sock);
    legs.push({ hip, knee, ankle, shoe, sock, x });
  }
  // ---- torso ----
  const torso = new THREE.Group(); pelvis.add(torso);
  const T0 = -0.07;
  const shirt = opts.kind === 'shirt';
  torso.add(new THREE.Mesh(lathe([[0.0, T0 - 0.01], [0.158, T0], [0.165, T0 + 0.04], [0.16, 0.12], [0.156, 0.2], [0.165, 0.33], [0.176, 0.42], [0.168, 0.49], [0.136, 0.53], [0.08, 0.555], [0.05, 0.565], [0.0, 0.565]], shirt ? 0.62 : 0.64, 28), M.top));
  if (!shirt) {
    torso.add(new THREE.Mesh(lathe([[0.168, T0 - 0.005], [0.172, T0 + 0.045]], 0.66, 28), M.top));
    torso.add(new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.1, 0.012, 2, 0.005).translate(0, 0.1, 0.1), M.top));
    for (const sx of [-0.035, 0.035]) torso.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.15, 5).translate(sx, 0.42, 0.112), M.cord));
    const A = Math.PI * 1.22;
    const hoodM = new THREE.Matrix4().makeTranslation(0, 0.548, -0.012).multiply(new THREE.Matrix4().makeRotationX(0.38))
      .multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(1, 0.92, 1)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2 - A / 2));
    torso.add(new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.034, 8, 24, A).applyMatrix4(hoodM), M.top));
    for (const a of [0, A]) { const e = new THREE.Vector3(Math.cos(a) * 0.104, Math.sin(a) * 0.104, 0).applyMatrix4(hoodM); torso.add(new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8).translate(e.x, e.y - 0.004, e.z), M.top)); }
  } else {
    // a collar line
    torso.add(new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 6, 20).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, 0.552, 0.004), M.top));
  }
  for (const sx of [-1, 1]) torso.add(new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 10).scale(1.0, 0.85, 0.85).translate(sx * 0.17, 0.49, -0.005), M.top));
  // ---- neck and head ----
  const neck = new THREE.Group(); neck.position.set(0, 0.555, 0); torso.add(neck);
  neck.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.09, 12).translate(0, 0.03, 0), M.skin));
  const head = new THREE.Group(); head.position.set(0, 0.075, 0.005); neck.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 22, 16).scale(0.86, 1.08, 0.98).translate(0, 0.1, 0), M.skin));
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10).scale(1.05, 0.78, 0.92).translate(0, 0.05, 0.022), M.skin));
  head.add(new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.034, 8).rotateX(Math.PI / 2 + 0.25).translate(0, 0.085, 0.105), M.skin));
  for (const sx of [-1, 1]) {
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6).scale(0.45, 1, 0.8).translate(sx * 0.087, 0.095, -0.005), M.skin));
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.0125, 10, 8).scale(1.15, 0.8, 0.5).translate(sx * 0.034, 0.112, 0.088), M.white));   // eye whites
  }
  // irises (move with the gaze), brows (raise in fear), the mouth (opens to scream)
  const irises = [], brows = [];
  for (const sx of [-1, 1]) {
    const ir = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 8, 6).scale(1, 1, 0.5), M.iris);
    ir.position.set(sx * 0.034, 0.112, 0.0935); head.add(ir); irises.push(ir);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.008, 0.012), M.hair);
    b.position.set(sx * 0.034, 0.131, 0.093); b.userData.sx = sx; head.add(b); brows.push(b);
  }
  const mouthG = new THREE.Group(); mouthG.position.set(0, 0.056, 0.082); head.add(mouthG);
  const mouthIn = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 10).scale(1.0, 1.0, 0.45), M.mouth); mouthG.add(mouthIn);
  const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.006, 0.006), M.teeth); teeth.position.set(0, 0.012, 0.004); mouthG.add(teeth);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.006, 0.006), M.lip); lip.position.set(0, 0.058, 0.09); head.add(lip);
  // hair
  const style = opts.hairStyle ?? 'short';
  if (style !== 'cap') head.add(new THREE.Mesh(new THREE.SphereGeometry(0.106, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.42).scale(0.9, 1.0, 1.02).translate(0, 0.118, -0.012), M.hair));
  else {
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.108, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.2).scale(0.92, 1.0, 1.02).translate(0, 0.125, -0.006), M.stripe));
    head.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 18, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.0).translate(0, 0.142, 0.06), M.stripe));
  }
  const tufts = [];
  if (style === 'long') {
    // long hair: a fall down the back to the shoulders and two side locks (they stream in the wind with the tufts)
    const back = new THREE.Group(); back.position.set(0, 0.16, -0.04); head.add(back); back.userData.a = 0; tufts.push(back);
    back.add(new THREE.Mesh(lathe([[0.0, 0.03], [0.09, 0.0], [0.1, -0.1], [0.095, -0.2], [0.08, -0.27], [0.0, -0.3]], 0.6, 16).translate(0, 0, -0.01), M.hair));
    for (const sx of [-1, 1]) { const s = new THREE.Group(); s.position.set(sx * 0.075, 0.13, 0.0); head.add(s); s.userData.a = sx * 0.5; tufts.push(s); s.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.14, 3, 8).translate(0, -0.08, 0), M.hair)); }
  } else if (style === 'bun') {
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10).translate(0, 0.2, -0.08), M.hair));
  }
  if (style === 'short' || style === 'long') {
    for (let k = 0; k < 7; k++) {
      const a = -1.1 + k * 0.37, g = new THREE.Group();
      g.position.set(Math.sin(a) * 0.07, 0.19 - 0.03 * Math.abs(a), -0.035 - Math.cos(a) * 0.04);
      g.add(new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.1, 5).translate(0, 0.045, 0), M.hair));
      g.userData.a = a;
      head.add(g); tufts.push(g);
    }
  }
  // ---- arms ----
  const arms = [];
  for (const side of [0, 1]) {
    const sx = side === 0 ? -1 : 1;
    const sh = new THREE.Group(); sh.position.set(sx * 0.19, 0.48, -0.01); torso.add(sh);
    sh.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.052, UPPER - 0.04, 4, 12).translate(0, -UPPER / 2, 0), M.top));
    const el = new THREE.Group(); el.position.set(0, -UPPER, 0); sh.add(el);
    const sleeveM = opts.shortSleeves ? M.skin : M.top;
    el.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.044, FORE - 0.05, 4, 12).translate(0, -FORE / 2 + 0.01, 0), sleeveM));
    if (!opts.shortSleeves) el.add(new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.03, 12).translate(0, -FORE + 0.012, 0), M.top));
    const wr = new THREE.Group(); wr.position.set(0, -FORE + 0.005, 0); el.add(wr);
    const H = makeHand(M, side === 0 ? 1 : -1, !!opts.simpleHands);
    if (side === 1) H.hand.scale.x = -1;
    wr.add(H.hand);
    arms.push({ sh, el, wr, ...H, sx });
  }
  // fewer draw calls: merge the plain parts of each body segment
  for (const g of [pelvis, torso, neck, head, ...legs.flatMap((L) => [L.hip, L.knee]), ...arms.flatMap((A) => [A.sh, A.el, A.hand])]) mergeKids(g);
  for (const L of legs) mergeKids(L.shoe);
  for (const A of arms) { for (const f of A.fingers) for (const s of f) mergeKids(s); for (const s of A.thumb) mergeKids(s); }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });

  const tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3();
  const e3 = (o, a, order = 'XYZ') => { if (a) o.rotation.set(a[0] || 0, a[1] || 0, a[2] || 0, order); else o.rotation.set(0, 0, 0); };

  const fig = {
    root, M, mats, arms, legs, head, neck, torso, pelvis, tufts, irises, brows, mouthG, teeth, lip, windK: wk,
    // P: { hipY, pelvis, torso, neck, head: [x,y,z], shL/shR: [x,y,z], elL/elR (bend, < 0 flexes), wrL/wrR: [x,y,z],
    //      curlL/curlR 0..1, hipL/hipR: [x,y,z], kneeL/kneeR (> 0 flexes), ankL/ankR, mouth 0..1, brow -1..1, gaze [x, y],
    //      hairBlow: [x, z] (tufts swept toward -z by x and sideways by z) }
    // (L = the figure's left, at +x; R = its right, at -x)
    setPose(P) {
      pelvis.position.set(0, P.hipY ?? HIP_Y, 0);
      e3(pelvis, P.pelvis); e3(torso, P.torso); e3(neck, P.neck); e3(head, P.head);
      const sides = [['R', 0], ['L', 1]];
      for (const [s, i] of sides) {
        const A = arms[i];
        e3(A.sh, P['sh' + s] || [0.05, 0, A.sx * 0.12]);
        A.el.rotation.set(Math.min(P['el' + s] ?? -0.25, -0.03), 0, 0);        // (elbows never bend backwards)
        e3(A.wr, P['wr' + s]);
        const curl = P['curl' + s] ?? 0.35;
        A.fingers.forEach((f, j) => f.forEach((seg, k) => seg.rotation.set(0, 0, (k === 0 ? 0.6 : 0.85) * curl * (1 + j * 0.08))));
        A.thumb.forEach((seg) => seg.rotation.set(0, 0, 0.4 * curl));
        const Lg = legs[i];
        e3(Lg.hip, P['hip' + s] || [0, 0, (i === 0 ? -1 : 1) * 0.03]);
        Lg.knee.rotation.set(P['knee' + s] ?? 0.05, 0, 0);
        Lg.ankle.rotation.set(P['ank' + s] ?? 0, 0, 0);
      }
      // face
      const m = P.mouth ?? 0;
      mouthG.scale.set(0.55 + 0.6 * m, 0.12 + 1.25 * m, 1);
      mouthG.position.y = 0.058 - 0.014 * m;
      teeth.visible = m > 0.25; lip.visible = m < 0.12;
      const br = P.brow ?? 0;
      brows.forEach((b) => { b.position.y = 0.131 + 0.008 * br; b.rotation.z = b.userData.sx * (0.12 * br + 0.05); });
      const gz = P.gaze || [0, 0];
      irises.forEach((ir, k) => ir.position.set((k === 0 ? -1 : 1) * 0.034 + gz[0] * 0.006, 0.112 + gz[1] * 0.004, 0.0935));
      const hb = P.hairBlow || [0, 0], t = P.t || 0;
      tufts.forEach((g, k) => g.rotation.set(-hb[0] * (1.0 + 0.3 * Math.sin(t * 31 + k * 1.7)), 0, g.userData.a * 0.2 + hb[1] * (0.6 + 0.25 * Math.sin(t * 27 + k))));
    },
    // put the pelvis at world point pos, the body turned by quaternion q
    place(pos, q) {
      root.quaternion.copy(q);
      tmpV.copy(pelvis.position).multiplyScalar(S).applyQuaternion(q);
      root.position.copy(pos).sub(tmpV);
      root.updateMatrixWorld(true);
    },
    // move the whole figure up so its lowest shoe/sock point sits on y = g (after place)
    groundFix(g = 0) {
      root.updateMatrixWorld(true);
      let lo = Infinity;
      for (const L of legs) for (const z of [-0.085, 0.19]) { tmpV.set(0, -ANKLE_Y - 0.004, z).applyMatrix4(L.ankle.matrixWorld); lo = Math.min(lo, tmpV.y); }
      root.position.y += g - lo;
      root.updateMatrixWorld(true);
      return g - lo;
    },
    lowestY() { root.updateMatrixWorld(true); let lo = Infinity; root.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); lo = Math.min(lo, b.min.y); } }); return lo; },
    // reach arm i (0 = right, 1 = left) so the palm lands on world point T; the elbow bends toward the world vector pole
    armTo(i, T, { pole = null, wrist = 0, grip = 0.6, w = 1 } = {}) {
      const A = arms[i];
      root.updateMatrixWorld(true);
      const Sh = new THREE.Vector3(); A.sh.getWorldPosition(Sh);
      const a = UPPER * S, b = (FORE + 0.075) * S;
      const toT = new THREE.Vector3().subVectors(T, Sh);
      let d = toT.length();
      const u = toT.clone().divideScalar(Math.max(d, 1e-6));
      d = Math.min(Math.max(d, Math.abs(a - b) + 1e-3), a + b - 1e-4);
      // (by default the elbow points down, out to its own side and a little back, the way elbows bend)
      const Pl = (pole ? pole.clone() : new THREE.Vector3(A.sx * 0.45, -1, -0.55).applyQuaternion(root.quaternion)).normalize();
      const wv = Pl.clone().addScaledVector(u, -Pl.dot(u));
      if (wv.lengthSq() < 1e-6) wv.set(0, -1, 0).addScaledVector(u, u.y);
      wv.normalize();
      const ca = (a * a + d * d - b * b) / (2 * a * d), al = Math.acos(Math.min(1, Math.max(-1, ca)));
      const E = Sh.clone().addScaledVector(u, a * Math.cos(al)).addScaledVector(wv, a * Math.sin(al));
      const dSE = new THREE.Vector3().subVectors(E, Sh).normalize();
      const Tp = Sh.clone().addScaledVector(u, d);
      const dET = new THREE.Vector3().subVectors(Tp, E).normalize();
      const Y = dSE.clone().negate();
      const Z = dET.clone().addScaledVector(dSE, -dET.dot(dSE));
      if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1).addScaledVector(dSE, -dSE.z);
      Z.normalize();
      const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
      const qW = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
      const qP = new THREE.Quaternion(); A.sh.parent.getWorldQuaternion(qP);
      const qLoc = qP.invert().multiply(qW);
      if (w >= 1) A.sh.quaternion.copy(qLoc); else A.sh.quaternion.slerp(qLoc, w);
      const bend = Math.acos(Math.min(1, Math.max(-1, dSE.dot(dET))));
      // (the forearm swings toward local +z, which a negative x rotation does)
      A.el.rotation.x = A.el.rotation.x * (1 - w) + (-bend) * w;
      A.wr.rotation.set(wrist, 0, 0);
      A.fingers.forEach((f, j) => f.forEach((seg, k) => seg.rotation.set(0, 0, (k === 0 ? 0.5 : 0.7) * grip * (1 + j * 0.06))));
      A.thumb.forEach((seg) => seg.rotation.set(0, 0, 0.35 * grip));
      return E;
    },
    handPoint(i, out) { const A = arms[i]; A.hand.updateMatrixWorld(true); return out.set(0, -0.1, 0).applyMatrix4(A.hand.matrixWorld); },
    footPoint(i, out) { const L = legs[i]; L.ankle.updateMatrixWorld(true); return out.set(0, -0.03, 0.03).applyMatrix4(L.ankle.matrixWorld); },
    setRim(r, g, b) { for (const m of mats) m.userData.uRim.value.setRGB(r, g, b); },
    shoeOff(i, off) { legs[i].shoe.visible = !off; legs[i].sock.visible = off; },
    set visible(v) { root.visible = v; },
  };
  return fig;
}

// ---- poses: plain objects of joint angles; blend(a, b, k) mixes two of them ----
// what setPose uses for a joint a pose leaves out (so a blend never jumps when only one of two poses names a joint)
export const POSE_DEF = {
  hipY: HIP_Y, pelvis: [0, 0, 0], torso: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], shR: [0.05, 0, -0.12], shL: [0.05, 0, 0.12],
  elR: -0.25, elL: -0.25, wrR: [0, 0, 0], wrL: [0, 0, 0], curlR: 0.35, curlL: 0.35, hipR: [0, 0, -0.03], hipL: [0, 0, 0.03],
  kneeR: 0.05, kneeL: 0.05, ankR: 0, ankL: 0, mouth: 0, brow: 0, gaze: [0, 0],
};
export function blend(a, b, k) {
  if (k <= 0) return a; if (k >= 1) return b;
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    let x = a[key], y = b[key];
    if (x === undefined) x = POSE_DEF[key];
    if (y === undefined) y = POSE_DEF[key];
    if (x === undefined) { out[key] = y; continue; }
    if (y === undefined) { out[key] = x; continue; }
    if (Array.isArray(x)) out[key] = x.map((xv, i) => xv + ((y[i] ?? 0) - xv) * k);
    else if (typeof x === 'number') out[key] = x + (y - x) * k;
    else out[key] = k < 0.5 ? x : y;
  }
  return out;
}
// a pose moving smoothly through keyed poses (ts ascending): every joint follows a monotone cubic, so the body never
// stops dead at a key and never snaps between poses
export function poseAt(ts, poses, t) {
  const keys = new Set();
  for (const P of poses) for (const k of Object.keys(P)) if (POSE_DEF[k] !== undefined) keys.add(k);
  const out = {};
  for (const key of keys) {
    const vals = poses.map((P) => P[key] ?? POSE_DEF[key]);
    if (Array.isArray(vals[0])) out[key] = vals[0].map((_, j) => mono(ts, vals.map((x) => x[j] ?? 0), t));
    else out[key] = mono(ts, vals, t);
  }
  return out;
}
// add small joint movements (so nobody holds a pose): amp radians, f Hz, seed
export function alive(P, t, amp = 0.08, f = 1, seed = 0) {
  const out = { ...P };
  const n = (k) => Math.sin(t * f * 2.1 + k * 1.7 + seed) * 0.6 + Math.sin(t * f * 3.7 + k * 2.9 + seed * 1.3) * 0.4;
  let k = 0;
  for (const key of ['shL', 'shR', 'hipL', 'hipR', 'torso', 'head']) {
    const base = out[key] || [0, 0, 0];
    out[key] = base.map((v, i) => v + amp * n(k++ + i * 5) * (key === 'torso' || key === 'head' ? 0.4 : 1));
  }
  for (const key of ['elL', 'elR']) out[key] = (out[key] ?? -0.25) + amp * n(k++) * 0.8;
  for (const key of ['kneeL', 'kneeR']) out[key] = Math.max(0, (out[key] ?? 0.05) + amp * n(k++) * 0.8);
  return out;
}
