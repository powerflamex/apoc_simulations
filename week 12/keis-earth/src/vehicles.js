// The bus (from spin-stops-5s, lit inside, with doors): it comes along the far cross street, turns the corner toward you
// at B.bus, the swarm flows over it, it rolls to a stop at the bus stop with nobody aboard, the doors open. And the cars
// parked along the street, their alarms flashing after the hit.
import * as THREE from 'three';
import { makeBus } from './bus.js';
import { makeFleet } from './cars.js';
import { smooth, clamp, lerp } from './util.js';
import { B } from './timeline.js';

const R = 9, CX = 29.5, CZ = -65.5, LANE = 20.5, STOP_Z = -48.0;
const SA = 6.5, SB = R * Math.PI / 2, SC = STOP_Z - CZ;      // (17.5 m)
const S_TOT = SA + SB + SC;
const V = 13, DEC = 1.2;
const T_STOP = B.busStop, T_DEC = T_STOP - DEC, T_START = T_DEC - (S_TOT - V * DEC / 2) / V;
function sAt(t) {
  if (t >= T_STOP) return S_TOT;
  if (t >= T_DEC) { const u = t - T_DEC; return S_TOT - V * DEC / 2 + V * u - 0.5 * (V / DEC) * u * u; }
  return (t - T_START) * V;
}
export function busAt(t, out = {}) {
  const s = sAt(t);
  let x, z, hx, hz;
  if (s < SA) { x = CX + SA - s; z = CZ - R; hx = -1; hz = 0; }
  else if (s < SA + SB) { const k = (s - SA) / SB, a = -Math.PI / 2 - k * Math.PI / 2; x = CX + R * Math.cos(a); z = CZ + R * Math.sin(a); hx = Math.sin(a); hz = -Math.cos(a); }
  else { x = LANE; z = CZ + (s - SA - SB); hx = 0; hz = 1; }
  out.x = x; out.z = z; out.yaw = Math.atan2(-hx, -hz); out.visible = t > T_START - 3; out.s = s;
  return out;
}

export function makeVehicles(scene, plainMat, glowMat) {
  const bus = makeBus(scene, { color: 0x1d6fd0 });
  bus.glassM.emissiveIntensity = 0.55;
  // doors on its kerb side (local +x: world -x when heading toward you)
  const { L, W, H } = bus;
  const doorM = new THREE.MeshStandardMaterial({ color: 0x18222c, roughness: 0.1, metalness: 0.5, emissive: 0xffc890, emissiveIntensity: 0.25 });
  const litM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.9) });
  const leaves = [];
  for (const zc of [-L / 2 + 1.15, 0.2]) {
    const lit = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.0), litM); lit.position.set(W / 2 + 0.005, -1.8, zc); lit.rotation.y = Math.PI / 2; bus.group.add(lit);
    for (const s of [-1, 1]) {
      const lf = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.05, 0.56), doorM); lf.position.set(W / 2 + 0.03, -1.8, zc + s * 0.28); bus.group.add(lf);
      leaves.push({ m: lf, z0: zc + s * 0.28, s });
    }
  }
  // the parked cars
  const n = 8;
  const fleet = makeFleet(scene, n, { plainMat, glowMat, shadowy: (m) => { m.castShadow = true; m.receiveShadow = true; } });
  const CARS = [[25.6, -16, 0], [25.6, -23.5, 0], [25.6, -31, 0], [25.6, -56, 0], [25.6, -63.5, 0], [40, -78.8, 1], [10, -78.8, 1], [-12, -78.8, 1]];
  const COL = [0xb8bcc4, 0x1a1a1e, 0xc81e24, 0xf2f2f2, 0x2a4a7a, 0x606468, 0xd8a020, 0x1e5a3a];
  CARS.forEach((c, i) => fleet.color(i, COL[i], i % 4));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const b = {};
  return {
    bus,
    frame(t) {
      busAt(t, b);
      bus.group.visible = b.visible;
      bus.group.position.set(b.x, 3.15, b.z);
      // a little body roll in the turn and a dip as it brakes
      const brake = t > B.busStop - DEC && t < B.busStop + 0.4 ? Math.sin(clamp((t - (B.busStop - DEC)) / (DEC + 0.4)) * Math.PI) : 0;
      bus.group.rotation.set(-0.025 * brake, b.yaw, b.s > SA && b.s < SA + SB ? -0.03 : 0, 'YXZ');
      const op = smooth(B.doors, B.doors + 0.6, t);
      for (const L of leaves) L.m.position.z = L.z0 + L.s * 0.5 * op;
      // cars: alarms flash from the hit (hazard lights on/off) for ~13 s
      CARS.forEach(([x, z, cross], i) => {
        e.set(0, cross ? Math.PI / 2 : Math.PI, 0); q.setFromEuler(e); p.set(x, 0, z); m4.compose(p, q, one);
        const on = t > B.hit + 0.25 && t < 16 + i * 0.4 ? Math.sin((t - B.hit) * 13.8 + i * 1.3) > 0 : (t < B.hit);
        fleet.set(i, m4, on);
      });
      fleet.commit();
    },
  };
}
