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
import { createEffects } from './effects.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';

const canvas = document.getElementById('cv');
const hudCanvas = document.getElementById('hud');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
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
const effects = createEffects(scene);
const audio = createAudio();
const hud = createHud(hudCanvas);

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
  mode: 'title',
  t: 0, vt: 0, time: 0, score: 0, ring: 0, hull: 100,
  msg: '', msgT: 0,
  pos: { x: START.x, y: START.y, z: START.z },
  heading: START.heading, pitch: 0.02, roll: 0, speed: 58, throttle: 0.62,
  paused: false, muted: false, shot: 0, final: false,
  rollVel: 0, pitchVel: 0, shake: 0, titleT: 0, boost: 0,
};
const keys = {};
let mouseSteer = null;

function say(m, dur = 3.4) { S.msg = m; S.msgT = dur; }

function startFlight() {
  if (S.shot) return;
  audio.init();
  S.mode = 'fly'; S.time = 0; S.score = 0; S.ring = 0; S.hull = 100;
  S.final = false; S.paused = false; S.msgT = 0; S.shake = 0;
  RINGS.forEach(r => { r.done = false; r.missed = false; });
  S.pos = { x: START.x, y: START.y, z: START.z };
  S.heading = START.heading; S.pitch = 0.02; S.roll = 0; S.speed = 58; S.throttle = 0.62;
  S.rollVel = 0; S.pitchVel = 0;
  rings.group.visible = true;
  rings.setState(0, S.vt);
  effects.clear();
  CAM.init = false;
  say('Thread the golden rings — then land at Fjordhaven');
}

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (S.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) startFlight();
  else if ((S.mode === 'landed' || S.mode === 'crashed') && e.code === 'KeyR') startFlight();
  if (e.code === 'KeyP' && S.mode === 'fly') { S.paused = !S.paused; }
  if (e.code === 'KeyM') { S.muted = !S.muted; audio.setMuted(S.muted); }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k of Object.keys(keys)) keys[k] = false; });
window.addEventListener('pointermove', (e) => {
  mouseSteer = { x: (e.clientX / W - 0.5) * 2, y: (e.clientY / H - 0.5) * 2 };
});
window.addEventListener('pointerdown', () => {
  if (S.shot) return;
  audio.init();
  if (S.mode === 'title') startFlight();
  else if (S.mode === 'landed' || S.mode === 'crashed') startFlight();
});

// ---------------- title drift ----------------
function updateTitle(dt) {
  S.titleT += dt;
  const z = 300 + ((S.titleT * 34) % 3300);
  const x = fjordCx(z) - 18 + Math.sin(S.titleT * 0.23) * 20;
  S.pos.x = x; S.pos.z = z; S.pos.y = 166 + Math.sin(S.titleT * 0.37) * 9;
  S.heading = Math.atan2(fjordCx(z + 70) - fjordCx(z - 30), 100) + Math.sin(S.titleT * 0.25) * 0.07;
  S.roll = 0.24 + Math.sin(S.titleT * 0.34) * 0.20;
  S.pitch = 0.025 + Math.sin(S.titleT * 0.45) * 0.016;
  S.speed = 62; S.throttle = 0.7;
}

// ---------------- flight physics & rules ----------------
function step(dt) {
  if (S.mode !== 'fly' || S.paused) return;
  S.time += dt;
  const bankIn = (keys.ArrowLeft || keys.KeyA ? -1 : 0) + (keys.ArrowRight || keys.KeyD ? 1 : 0) +
    (mouseSteer ? clamp(mouseSteer.x, -1, 1) * 0.85 : 0);
  const pitchIn = (keys.ArrowUp || keys.KeyW ? 1 : 0) + (keys.ArrowDown || keys.KeyS ? -1 : 0) +
    (mouseSteer ? clamp(-mouseSteer.y, -1, 1) * 0.6 : 0);
  if (keys.ShiftLeft || keys.ShiftRight || keys.Equal) S.throttle = clamp(S.throttle + dt * 0.55, 0, 1);
  if (keys.ControlLeft || keys.ControlRight || keys.Minus) S.throttle = clamp(S.throttle - dt * 0.55, 0, 1);
  const boost = keys.Space ? 1 : 0;
  S.boost = boost;

  const rollTarget = clamp(bankIn, -1, 1) * 0.95;
  S.rollVel += ((rollTarget - S.roll) * 11 - S.rollVel * 5.4) * dt;
  S.roll = clamp(S.roll + S.rollVel * dt, -1.08, 1.08);
  S.pitchVel = lerp(S.pitchVel, pitchIn * 0.62, 1 - Math.pow(0.06, dt));
  S.pitch = clamp(S.pitch + S.pitchVel * dt - S.pitch * dt * 0.16, -0.52, 0.5);
  S.pitch = clamp(S.pitch - Math.abs(S.roll) * dt * 0.045, -0.52, 0.5);
  S.heading += Math.sin(S.roll) * dt * 0.62 * clamp(52 / S.speed, 0.55, 1.25);
  const target = 26 + S.throttle * 62 + boost * 16 - Math.sin(S.pitch) * 30;
  S.speed = lerp(S.speed, clamp(target, 18, 118), 1 - Math.pow(0.25, dt));
  if (S.speed < 30) {
    S.pitch -= dt * 0.5; S.pitchVel -= dt * 0.4;
    if (S.msgT <= 0) say('STALL — nose down, add power!', 1.6);
  }
  const cp = Math.cos(S.pitch);
  const prevZ = S.pos.z;
  S.pos.x += Math.sin(S.heading) * cp * S.speed * dt;
  S.pos.z += Math.cos(S.heading) * cp * S.speed * dt;
  S.pos.y += Math.sin(S.pitch) * S.speed * dt - (S.speed < 34 ? (34 - S.speed) * dt * 0.55 : 0);
  if (S.pos.y > 640) { S.pos.y = 640; S.pitch = Math.min(S.pitch, 0); }
  if (S.pos.z > 7900) S.pos.z = 7900;
  if (S.pos.z < -520) S.pos.z = -520;
  if (Math.abs(S.pos.x) > 2650) S.pos.x = Math.sign(S.pos.x) * 2650;
  S.shake = Math.max(0, S.shake - dt * 2.2);

  // Golden gates: cross the ring plane inside its radius.
  const r = RINGS[S.ring];
  if (r && !r.done) {
    const crossed = (prevZ - r.z) * (S.pos.z - r.z) <= 0 && Math.abs(S.pos.z - prevZ) > 1e-4;
    if (crossed) {
      const d = Math.hypot(S.pos.x - r.x, S.pos.y - r.y);
      if (d < r.r) {
        r.done = true; S.ring++;
        S.score += 250 + Math.round((1 - d / r.r) * 250);
        rings.burst(r);
        rings.setState(S.ring, S.vt);
        audio.chime(880, 1320, 0.4, 0.14);
        if (S.ring >= RINGS.length) {
          S.final = true;
          say('All rings! Bring her home to Fjordhaven strip', 4.0);
        } else {
          say('Ring ' + S.ring + ' of 8 — lovely flying');
        }
      } else {
        r.missed = true;
        say('Missed that ring — loop back for it');
      }
    }
    if (r.missed && S.pos.z - r.z < -140) r.missed = false;
  }

  // Ground, runway landing, touch-and-go or crash.
  const g = groundH(S.pos.x, S.pos.z);
  if (S.pos.y <= g + GEAR_OFFSET) {
    const onStrip = Math.abs(S.pos.x - RUNWAY.x) < RUNWAY.w / 2 - 2 && S.pos.z > RUNWAY.z0 + 8 && S.pos.z < RUNWAY.z1 - 8;
    const gentle = S.speed < 82 && Math.abs(S.pitch) < 0.22 && Math.abs(S.roll) < 0.35;
    if (onStrip && gentle && S.final) {
      S.mode = 'landed';
      S.pos.y = g + GEAR_OFFSET + 0.02;
      S.pitch = 0.07; S.roll = 0; S.rollVel = 0; S.pitchVel = 0;
      S.score += 1000 + Math.max(0, 900 - Math.round(S.time * 4)) + S.hull * 5;
      audio.landChime();
    } else if (onStrip && gentle && !S.final) {
      S.pos.y = g + GEAR_OFFSET + 2.4;
      S.speed = Math.max(S.speed, 45);
      S.pitch = 0.16;
      audio.touch();
      say('Touch-and-go! The rings still wait');
    } else {
      S.mode = 'crashed';
      S.shake = 1;
      S.pos.y = g <= 0.5 ? 1.1 : g + 1.3;
      S.pitch = -0.22; S.roll = 0.5; S.speed = 0;
      audio.crash();
    }
  }
  if (S.msgT > 0) S.msgT -= dt;
}

// ---------------- chase camera ----------------
const CAM = { init: false, x: 0, y: 0, z: 0, roll: 0, fov: 52 };
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
const desired = new THREE.Vector3(), target = new THREE.Vector3();
function updateCamera(dt, immediate = false) {
  if (S.inspectCam) {
    const { off, tgt } = S.inspectCam;
    camera.position.set(S.pos.x + off[0], S.pos.y + off[1], S.pos.z + off[2]);
    camera.up.set(0, 1, 0);
    camera.lookAt(S.pos.x + tgt[0], S.pos.y + tgt[1], S.pos.z + tgt[2]);
    camera.updateMatrixWorld();
    return;
  }
  const cp = Math.cos(S.pitch), sp = Math.sin(S.pitch), sh = Math.sin(S.heading), ch = Math.cos(S.heading);
  fwd.set(sh * cp, sp, ch * cp);
  right.set(ch, 0, -sh);
  up.crossVectors(fwd, right).normalize();
  const title = S.mode === 'title';
  const dist = title ? 23.5 : 20 + S.speed * 0.07;
  const lift = title ? 6.6 : 4.8 + S.speed * 0.012;
  const sideOff = title ? 3.0 : -S.roll * 4.2;
  desired.set(
    S.pos.x - fwd.x * dist + up.x * lift + right.x * sideOff,
    S.pos.y - fwd.y * dist + up.y * lift + right.y * sideOff,
    S.pos.z - fwd.z * dist + up.z * lift + right.z * sideOff,
  );
  if (!CAM.init || immediate) {
    CAM.x = desired.x; CAM.y = desired.y; CAM.z = desired.z;
    CAM.roll = S.roll; CAM.init = true;
  } else {
    const k = 1 - Math.pow(title ? 0.006 : 0.0024, Math.max(0.001, dt));
    CAM.x = lerp(CAM.x, desired.x, k);
    CAM.y = lerp(CAM.y, desired.y, k);
    CAM.z = lerp(CAM.z, desired.z, k);
    CAM.roll = lerp(CAM.roll, S.roll, 1 - Math.pow(0.008, Math.max(0.001, dt)));
  }
  camera.position.set(CAM.x, CAM.y, CAM.z);
  if (S.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * S.shake * 1.6;
    camera.position.y += (Math.random() - 0.5) * S.shake * 1.6;
  }
  const lookAhead = title ? 11 : 8;
  const lookSide = title ? 6.8 : 0;
  target.set(
    S.pos.x + fwd.x * lookAhead + up.x * (title ? 2.0 : 1.2) + right.x * lookSide,
    S.pos.y + fwd.y * lookAhead + up.y * (title ? 2.0 : 1.2) + right.y * lookSide,
    S.pos.z + fwd.z * lookAhead + up.z * (title ? 2.0 : 1.2) + right.z * lookSide,
  );
  camera.up.set(Math.sin(CAM.roll * 0.22), Math.cos(CAM.roll * 0.22), 0);
  camera.lookAt(target);
  const targetFov = title ? 50 : 52 + clamp((S.speed - 62) / 56, 0, 1) * 5 + (S.boost ? 4 : 0);
  CAM.fov = immediate ? targetFov : lerp(CAM.fov, targetFov, 1 - Math.pow(0.05, Math.max(0.001, dt)));
  if (Math.abs(camera.fov - CAM.fov) > 0.01) { camera.fov = CAM.fov; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
}

// ---------------- guidance marker projection ----------------
const _v = new THREE.Vector3(), _camV = new THREE.Vector3();
function computeGuide() {
  if (S.mode !== 'fly') return null;
  const tgt = S.final ? { x: RUNWAY.x, y: 6.5, z: RUNWAY.z0 + 110 } : RINGS[S.ring];
  if (!tgt) return null;
  const dist = Math.round(Math.hypot(tgt.x - S.pos.x, tgt.y - S.pos.y, tgt.z - S.pos.z));
  _v.set(tgt.x, tgt.y, tgt.z).project(camera);
  const onScreen = _v.z < 1 && Math.abs(_v.x) < 0.86 && Math.abs(_v.y) < 0.76;
  if (onScreen) return { onScreen: true, x: (_v.x * 0.5 + 0.5) * W, y: (-_v.y * 0.5 + 0.5) * H, dist };
  _camV.set(tgt.x, tgt.y, tgt.z).applyMatrix4(camera.matrixWorldInverse);
  let dx = _camV.x, dy = -_camV.y;
  if (_camV.z > 0) {
    if (Math.hypot(dx, dy) < 1) { dx = 0; dy = 1; }
    else dy = Math.abs(dy) + 1;
  }
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const R = Math.min(W, H) * 0.30;
  const ax = W / 2 + dx * R * 1.12, ay = H * 0.46 + dy * R * 0.76;
  return { onScreen: false, ax, ay, angle: Math.atan2(dy, dx) + Math.PI / 2, dist };
}

// ---------------- stage shots (deterministic screenshots) ----------------
function stageShot(n) {
  S.shot = n; S.paused = false; S.shake = 0; S.msg = ''; S.msgT = 0;
  S.ring = 0; S.final = false; S.score = 0; S.time = 0; S.hull = 100;
  S.t = 0.35; S.titleT = 0; S.boost = 0;
  RINGS.forEach(r => { r.done = false; r.missed = false; });
  effects.clear();
  CAM.init = false;
  rings.group.visible = n !== 1;
  if (n === 1) {
    S.mode = 'title';
    S.pos = { x: fjordCx(360) - 22, y: 160, z: 360 };
    S.heading = 0.10; S.pitch = 0.03; S.roll = 0.34; S.speed = 64; S.throttle = 0.72;
  } else if (n === 2) {
    S.mode = 'fly'; RINGS[0].done = RINGS[1].done = true; S.ring = 2;
    const r = RINGS[2];
    S.pos = { x: r.x - 14, y: r.y - 4, z: r.z - 205 };
    S.heading = Math.atan2(r.x - S.pos.x, r.z - S.pos.z);
    S.pitch = 0.01; S.roll = -0.16; S.speed = 66; S.throttle = 0.74;
    S.time = 74; S.score = 1150;
  } else if (n === 3) {
    S.mode = 'fly'; for (let i = 0; i < 4; i++) RINGS[i].done = true; S.ring = 4;
    S.pos = { x: fjordCx(2600) + 55, y: 265, z: 2600 };
    S.heading = 0.22; S.pitch = -0.05; S.roll = 0.74; S.speed = 86; S.throttle = 0.9;
    S.time = 131; S.score = 2400;
  } else if (n === 4) {
    S.mode = 'fly'; for (let i = 0; i < 8; i++) RINGS[i].done = true; S.ring = 8; S.final = true;
    S.pos = { x: -12, y: 70, z: RUNWAY.z0 - 410 };
    S.heading = 0.035; S.pitch = -0.045; S.roll = 0.03; S.speed = 54; S.throttle = 0.36;
    S.time = 196; S.score = 3650;
  }
  rings.setState(S.ring, 0);
  plane.setPose(S.pos, S.heading, S.pitch, S.roll);
  if (n > 1) effects.seed(plane, n === 4 ? 10 : 11);
  updateCamera(0, true);
}
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) stageShot(clamp(parseInt(shotParam, 10) || 1, 1, 4));
else {
  rings.group.visible = false;
  updateTitle(0);
  plane.setPose(S.pos, S.heading, S.pitch, S.roll);
  updateCamera(0, true);
}

// ---------------- main loop ----------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  S.vt += dt;
  if (!S.shot) {
    S.t += dt;
    if (S.mode === 'title') updateTitle(dt);
    else step(dt);
  }
  plane.setPose(S.pos, S.heading, S.pitch, S.roll);
  plane.update(dt, S.vt, S.throttle, S.speed);
  updateCamera(dt, false);
  sky.update(camera, plane.root.position, S.vt);
  water.update(S.vt);
  runway.update(S.vt);
  rings.update(dt, S.vt);
  atmosphere.update(camera, S.vt);
  effects.update(dt, camera, plane, S.mode, S.vt);
  audio.update({ mode: S.mode, throttle: S.throttle, speed: S.speed, boost: !!keys.Space, paused: S.paused });
  hud.draw(S, { guide: computeGuide(), time: S.vt });
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__aurora = {
  S, RINGS, START, RUNWAY, stageShot, startFlight, camera, scene, renderer, plane, villages, forest, runway, rings, atmosphere, effects, audio,
  inspect(off, tgt = [0, 0, 0]) { S.inspectCam = off ? { off, tgt } : null; },
  setPaused(p) { S.paused = !!p; },
};
