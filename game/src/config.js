// AURORA RUNNER — shared world constants, deterministic noise and fjord terrain.
// Pure math, no Three.js import, so both the renderer and physics use the same ground.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const smoothstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));

export function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, z, oct = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * valueNoise(x * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

export function makeRng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The fjord bends gently and straightens toward Fjordhaven at z ~ 6350 (x = 0).
const rawFjord = (z) =>
  (190 * Math.sin(z * 0.0006) + 75 * Math.sin(z * 0.0015 + 0.8)) * (1 - 0.58 * smoothstep(3600, 6300, z));
const FJORD_ZERO = rawFjord(6350);
export const fjordCx = (z) => rawFjord(z) - FJORD_ZERO;
export const channelW = (z) => 200 + 22 * Math.sin(z * 0.0018 + 1.0) + 10 * Math.sin(z * 0.0047);

export const RUNWAY = { x: 0, z0: 6060, z1: 6760, w: 48, y: 6 };
export const SHELF = { x0: -150, x1: 150, z0: 5750, z1: 6890, blend: 230, y: 6 };

export const GEAR_OFFSET = 1.85;
export const WORLD = { x0: -2800, x1: 2800, z0: -600, z1: 8200 };

export function terrainH(x, z) {
  const d = Math.abs(x - fjordCx(z));
  const w = channelW(z);
  let h;
  if (d < w) {
    h = -18 - 8 * ((w - d) / w);
  } else {
    const t = (d - w) / 1000;
    const shore = smoothstep(0, 0.09, t) * (4 + 24 * smoothstep(0, 0.12, t));
    const mountain = Math.pow(Math.min(t, 1.8), 1.25) * 500;
    const ridged = Math.pow(1 - Math.abs(2 * fbm(x * 0.0017 + 11, z * 0.0017 + 5, 4) - 1), 1.7);
    const detail = fbm(x * 0.006 + 2, z * 0.006 + 7, 3);
    h = shore + mountain * (0.52 + 0.52 * ridged) + (detail - 0.5) * 70 * Math.min(1, t * 4);
    h = Math.min(h, 980);
  }
  const dx = Math.max(SHELF.x0 - x, x - SHELF.x1, 0);
  const dz = Math.max(SHELF.z0 - z, z - SHELF.z1, 0);
  const mask = 1 - smoothstep(0, SHELF.blend, Math.hypot(dx, dz));
  return lerp(h, SHELF.y, mask);
}

// Ground the wheels touch: water surface at 0, land above.
export const groundH = (x, z) => Math.max(terrainH(x, z), 0);

export function slopeAt(x, z) {
  const e = 8;
  const dx = (terrainH(x + e, z) - terrainH(x - e, z)) / (2 * e);
  const dz = (terrainH(x, z + e) - terrainH(x, z - e)) / (2 * e);
  return Math.hypot(dx, dz);
}

export const RINGS = [];
for (let i = 0; i < 8; i++) {
  const z = 750 + i * 640;
  RINGS.push({
    i,
    x: fjordCx(z) + (i % 2 ? 45 : -45),
    y: 135 + 42 * Math.sin(i * 1.7),
    z,
    r: 16,
    done: false,
    missed: false,
  });
}

export const START = {
  x: fjordCx(-80),
  y: 170,
  z: -80,
  heading: Math.atan2(fjordCx(600) - fjordCx(-80), 680),
};
