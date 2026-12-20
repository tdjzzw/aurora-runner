// AURORA RUNNER — real-time Three.js dawn flight over a Norwegian-style fjord.
import * as THREE from 'three';
import {
  TAU, clamp, lerp, terrainH, groundH, fjordCx, RUNWAY, RINGS, START, GEAR_OFFSET,
} from './config.js';
import { createSky } from './sky.js';
import { createWater } from './water.js';
import { createTerrain } from './terrain.js';
import { createAircraft } from './aircraft.js';
import { createVillages } from './village.js';
import { createForest } from './forest.js';
import { createRunway } from './runway.js';
import { createRings } from './rings.js';
import { createAtmosphere } from './atmosphere.js';

const canvas = document.getElementById('cv');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, 1, 0.2, 20000);

const sky = createSky(scene);
const water = createWater(scene);
const terrain = createTerrain(scene);
const plane = createAircraft();
scene.add(plane.root);
const villages = createVillages(scene);
const forest = createForest(scene, villages.houses);
const runway = createRunway(scene);
const rings = createRings(scene);
const atmosphere = createAtmosphere(scene);

let W = 1, H = 1;
function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const S = {
  mode: 'fly',
  t: 0,
  time: 0,
  pos: { x: START.x, y: START.y, z: START.z },
  heading: START.heading,
  pitch: 0.02,
  roll: 0,
  speed: 58,
  throttle: 0.62,
  rollVel: 0,
  pitchVel: 0,
  shot: 0,
  ring: 0,
  final: false,
};
const keys = {};
let mouseSteer = null;
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('pointermove', (e) => {
  mouseSteer = { x: (e.clientX / W - 0.5) * 2, y: (e.clientY / H - 0.5) * 2 };
});

function step(dt) {
  S.time += dt;
  const bankIn = (keys.ArrowLeft || keys.KeyA ? -1 : 0) + (keys.ArrowRight || keys.KeyD ? 1 : 0) +
    (mouseSteer ? clamp(mouseSteer.x, -1, 1) * 0.85 : 0);
  const pitchIn = (keys.ArrowUp || keys.KeyW ? 1 : 0) + (keys.ArrowDown || keys.KeyS ? -1 : 0) +
    (mouseSteer ? clamp(-mouseSteer.y, -1, 1) * 0.6 : 0);
  if (keys.ShiftLeft || keys.ShiftRight || keys.Equal) S.throttle = clamp(S.throttle + dt * 0.55, 0, 1);
  if (keys.ControlLeft || keys.ControlRight || keys.Minus) S.throttle = clamp(S.throttle - dt * 0.55, 0, 1);
  const boost = keys.Space ? 1 : 0;
  const rollTarget = clamp(bankIn, -1, 1) * 0.95;
  S.rollVel += ((rollTarget - S.roll) * 11 - S.rollVel * 5.4) * dt;
  S.roll = clamp(S.roll + S.rollVel * dt, -1.08, 1.08);
  S.pitchVel = lerp(S.pitchVel, pitchIn * 0.62, 1 - Math.pow(0.06, dt));
  S.pitch = clamp(S.pitch + S.pitchVel * dt - S.pitch * dt * 0.16, -0.52, 0.5);
  S.pitch = clamp(S.pitch - Math.abs(S.roll) * dt * 0.045, -0.52, 0.5);
  S.heading += Math.sin(S.roll) * dt * 0.62 * clamp(52 / S.speed, 0.55, 1.25);
  const target = 26 + S.throttle * 62 + boost * 16 - Math.sin(S.pitch) * 30;
  S.speed = lerp(S.speed, clamp(target, 18, 118), 1 - Math.pow(0.25, dt));
  if (S.speed < 30) { S.pitch -= dt * 0.5; S.pitchVel -= dt * 0.4; }
  const cp = Math.cos(S.pitch);
  S.pos.x += Math.sin(S.heading) * cp * S.speed * dt;
  S.pos.z += Math.cos(S.heading) * cp * S.speed * dt;
  S.pos.y += Math.sin(S.pitch) * S.speed * dt - (S.speed < 34 ? (34 - S.speed) * dt * 0.55 : 0);
  S.pos.y = Math.min(S.pos.y, 640);
}

const CAM = { init: false, x: 0, y: 0, z: 0 };
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
const desired = new THREE.Vector3(), target = new THREE.Vector3();
function updateCamera(dt, immediate = false) {
  if (S.inspectCam) {
    const { off, tgt } = S.inspectCam;
    camera.position.set(S.pos.x + off[0], S.pos.y + off[1], S.pos.z + off[2]);
    camera.up.set(0, 1, 0);
    camera.lookAt(S.pos.x + tgt[0], S.pos.y + tgt[1], S.pos.z + tgt[2]);
    return;
  }
  const cp = Math.cos(S.pitch), sp = Math.sin(S.pitch), sh = Math.sin(S.heading), ch = Math.cos(S.heading);
  fwd.set(sh * cp, sp, ch * cp);
  right.set(ch, 0, -sh);
  up.crossVectors(fwd, right).normalize();
  const dist = 23 + S.speed * 0.06;
  const lift = 5.4;
  desired.set(
    S.pos.x - fwd.x * dist + up.x * lift + right.x * (-S.roll * 4.2),
    S.pos.y - fwd.y * dist + up.y * lift + right.y * (-S.roll * 4.2),
    S.pos.z - fwd.z * dist + up.z * lift + right.z * (-S.roll * 4.2),
  );
  if (!CAM.init || immediate) {
    CAM.x = desired.x; CAM.y = desired.y; CAM.z = desired.z; CAM.init = true;
  } else {
    const k = 1 - Math.pow(0.002, Math.max(0.001, dt));
    CAM.x = lerp(CAM.x, desired.x, k);
    CAM.y = lerp(CAM.y, desired.y, k);
    CAM.z = lerp(CAM.z, desired.z, k);
  }
  camera.position.set(CAM.x, CAM.y, CAM.z);
  target.set(S.pos.x + fwd.x * 8, S.pos.y + fwd.y * 8 + 1.2, S.pos.z + fwd.z * 8);
  camera.up.set(Math.sin(S.roll * 0.22), Math.cos(S.roll * 0.22), 0);
  camera.lookAt(target);
}

function stageShot(n) {
  S.shot = n;
  RINGS.forEach(r => { r.done = false; r.missed = false; });
  S.ring = 0; S.final = false;
  if (n === 1) {
    S.pos = { x: fjordCx(320) - 15, y: 158, z: 320 };
    S.heading = 0.10; S.pitch = 0.025; S.roll = 0.32; S.speed = 64; S.throttle = 0.72;
  } else if (n === 2) {
    RINGS[0].done = RINGS[1].done = true; S.ring = 2;
    const r = RINGS[2];
    S.pos = { x: r.x - 24, y: r.y - 6, z: r.z - 330 };
    S.heading = Math.atan2(r.x - S.pos.x, r.z - S.pos.z);
    S.pitch = 0.01; S.roll = -0.14; S.speed = 66; S.throttle = 0.74;
  } else if (n === 3) {
    for (let i = 0; i < 4; i++) RINGS[i].done = true; S.ring = 4;
    S.pos = { x: fjordCx(2600) + 55, y: 265, z: 2600 };
    S.heading = 0.22; S.pitch = -0.05; S.roll = 0.74; S.speed = 86; S.throttle = 0.9;
  } else if (n === 4) {
    for (let i = 0; i < 8; i++) RINGS[i].done = true; S.ring = 8; S.final = true;
    S.pos = { x: RUNWAY.x - 24, y: 96, z: RUNWAY.z0 - 620 };
    S.heading = 0.035; S.pitch = -0.06; S.roll = 0.04; S.speed = 54; S.throttle = 0.36;
  }
  rings.setState(S.ring, 0);
  updateCamera(0, true);
}
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) stageShot(parseInt(shotParam, 10) || 1);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  S.t += dt;
  if (!S.shot) step(dt);
  plane.setPose(S.pos, S.heading, S.pitch, S.roll);
  plane.update(dt, S.t, S.throttle, S.speed);
  updateCamera(dt, false);
  sky.update(camera, plane.root.position, S.t);
  water.update(S.t);
  runway.update(S.t);
  rings.update(dt, S.t);
  atmosphere.update(camera, S.t);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__aurora = {
  S, RINGS, stageShot, camera, scene, renderer, plane, villages, forest, runway, rings, atmosphere,
  inspect(off, tgt = [0, 0, 0]) { S.inspectCam = off ? { off, tgt } : null; },
};
