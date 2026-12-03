// The world: a pure function of video time. frame(v, camera) lays everything out for that instant and returns what main.js
// needs (camera shake, the batter's head for the YOU tag, bloom/fringe/blind/haze amounts).
import * as THREE from 'three';
import { makeStadium } from './stadium.js';
import { makeSky } from './sky.js';
import { makeGlows } from './glows.js';
import { makeParts } from './parts.js';
import { makeSmoke } from './smoke.js';
import { makeFire } from './fire.js';
import { makePeople } from './people.js';
import { makeYou } from './you.js';
import { makeFX } from './fx.js';
import { FXU } from './fxfield.js';
import { state } from './timeline.js';
import { fireK } from './events.js';
import { makeBlobs } from './blobs.js';
import { BAT_X } from './layout.js';

export function makeWorld(scene) {
  const sky = makeSky(scene);
  const glows = makeGlows(scene, 3000);
  const parts = makeParts(scene, 4000);
  const smoke = makeSmoke(scene, 1200);
  const fire = makeFire(scene, 600);
  const stadium = makeStadium(scene, glows);
  // the floodlights, for the people and props
  const hemi = new THREE.HemisphereLight(0xb7c4ff, 0x4a5a38, 1.15);
  const sun = new THREE.DirectionalLight(0xfff2e0, 2.7);
  sun.position.set(-10, 40, 60);
  scene.add(hemi, sun);
  const people = makePeople(scene);
  const you = makeYou(scene);
  const fx = makeFX(scene, { parts, smoke, fire, glows, stadium, you });
  const blobs = makeBlobs(scene, 24);

  function frame(v, camera) {
    const s = state(v);
    FXU.uT.value = v;
    sky.mat.uniforms.uBurn.value = FXU.uChar.value;
    people.frame(v);
    you.frame(v);
    glows.begin();
    people.sparkles(glows, v);
    const o = fx.frame(v);
    glows.end();
    blobs.begin();
    const yo = you.out;
    if (yo.vis) { const p = yo.pelvis, lie = Math.max(yo.state.dive, yo.state.fall), air = Math.min(1, Math.max(yo.state.thrown, yo.state.lift) * 1.5); blobs.add(p.x + 0.15, p.z - 0.2 + 0.5 * yo.state.fall - 0.4 * yo.state.dive, 0.55 + 0.4 * lie, 0.95 + 0.3 * lie, 0.42 * (1 - 0.8 * air)); }
    people.players.pos.forEach((p) => { if (p.visible) blobs.add(p.x, p.z - 0.2, 0.55, 0.8, 0.4); });
    blobs.end();
    return { shake: Math.min(o.shake, 1.6), bloom: o.bloom, ab: o.ab, blind: o.blind, haze: o.haze, kick: o.kick, youAt: you.out.youAt };
  }
  return { frame, sky, stadium, glows, scene, people, you, fx };
}
