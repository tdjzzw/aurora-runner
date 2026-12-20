// Procedural textures drawn to offscreen canvases at boot: zero external assets.
import * as THREE from 'three';
import { TAU, fbm, hash2, clamp } from './config.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(c, { srgb = true, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function makeGlowTexture() {
  const c = canvas(128, 128), x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.16, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.42, 'rgba(255,255,255,0.26)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return toTexture(c, { srgb: false });
}

// Equirectangular dawn sky used as the PBR environment map (paint, chrome and glass highlights).
export function makeEnvironmentTexture(sunDir) {
  const w = 1024, h = 512;
  const c = canvas(w, h), x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#08102b');
  sky.addColorStop(0.24, '#142455');
  sky.addColorStop(0.38, '#3b467c');
  sky.addColorStop(0.455, '#8f6d88');
  sky.addColorStop(0.495, '#f3a06d');
  sky.addColorStop(0.515, '#c47e72');
  sky.addColorStop(0.56, '#3d4a69');
  sky.addColorStop(0.68, '#1c2839');
  sky.addColorStop(1.0, '#0b111b');
  x.fillStyle = sky;
  x.fillRect(0, 0, w, h);

  // A cool bright patch opposite the sun and a warm one around it: gives paint broad soft gradients.
  const u = ((Math.atan2(sunDir.z, sunDir.x) / TAU) + 0.5 + 1) % 1;
  const v = 0.5 - Math.asin(clamp(sunDir.y, -1, 1)) / Math.PI;
  const sx = u * w, sy = v * h;
  for (const ox of [-w, 0, w]) {
    const glow = x.createRadialGradient(sx + ox, sy, 0, sx + ox, sy, h * 0.46);
    glow.addColorStop(0, 'rgba(255,238,200,1)');
    glow.addColorStop(0.035, 'rgba(255,214,150,0.98)');
    glow.addColorStop(0.14, 'rgba(255,164,104,0.62)');
    glow.addColorStop(0.42, 'rgba(210,120,120,0.20)');
    glow.addColorStop(1, 'rgba(120,80,120,0)');
    x.fillStyle = glow;
    x.fillRect(0, 0, w, h);
  }
  const cool = x.createRadialGradient(w * 0.08, h * 0.30, 0, w * 0.08, h * 0.30, h * 0.45);
  cool.addColorStop(0, 'rgba(130,170,240,0.35)');
  cool.addColorStop(1, 'rgba(80,110,180,0)');
  x.fillStyle = cool;
  x.fillRect(0, 0, w, h);
  // Soft horizon clouds in the reflection.
  for (let i = 0; i < 18; i++) {
    const cx = hash2(i, 3) * w, cy = h * (0.43 + hash2(i, 5) * 0.06);
    const rw = 50 + hash2(i, 7) * 110, rh = 5 + hash2(i, 9) * 12;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rw);
    g.addColorStop(0, 'rgba(255,210,190,0.28)');
    g.addColorStop(1, 'rgba(255,190,170,0)');
    x.save(); x.translate(cx, cy); x.scale(1, rh / rw); x.translate(-cx, -cy);
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rw, 0, TAU); x.fill(); x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function makeCloudTexture(variant = 0) {
  const w = 256, h = 128;
  const c = canvas(w, h), x = c.getContext('2d');
  const rnd = (i) => hash2(i + variant * 31, variant * 7 + 2);
  for (let i = 0; i < 26; i++) {
    const px = w * (0.14 + rnd(i) * 0.72);
    const py = h * (0.42 + (rnd(i + 50) - 0.5) * 0.34);
    const r = (14 + rnd(i + 20) * 30) * (1 - Math.abs(px / w - 0.5) * 0.75);
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const top = 236 + rnd(i + 3) * 18;
    g.addColorStop(0, `rgba(${top | 0},${(top - 6) | 0},${(top + 2) | 0},${0.24 + rnd(i + 9) * 0.22})`);
    g.addColorStop(0.55, `rgba(${(top - 16) | 0},${(top - 26) | 0},${(top - 14) | 0},0.10)`);
    g.addColorStop(1, 'rgba(220,200,210,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
  }
  // Warm dawn light on the lower lip.
  const warm = x.createLinearGradient(0, h * 0.55, 0, h * 0.92);
  warm.addColorStop(0, 'rgba(255,180,140,0)');
  warm.addColorStop(0.55, 'rgba(255,176,138,0.20)');
  warm.addColorStop(1, 'rgba(255,150,120,0)');
  x.fillStyle = warm;
  x.fillRect(0, h * 0.5, w, h * 0.5);
  return toTexture(c);
}

export function makePropBlurTexture() {
  const s = 256, c = canvas(s, s), x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 8, 128, 128, 126);
  g.addColorStop(0, 'rgba(235,240,248,0)');
  g.addColorStop(0.3, 'rgba(225,234,246,0.10)');
  g.addColorStop(0.72, 'rgba(232,240,250,0.16)');
  g.addColorStop(0.9, 'rgba(246,249,255,0.30)');
  g.addColorStop(0.97, 'rgba(250,252,255,0.10)');
  g.addColorStop(1, 'rgba(250,252,255,0)');
  x.fillStyle = g;
  x.beginPath(); x.arc(128, 128, 126, 0, TAU); x.fill();
  // Faint smeared blade arcs.
  x.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const a0 = k * TAU / 3 + 0.2;
    for (let j = 0; j < 7; j++) {
      x.strokeStyle = `rgba(240,246,255,${0.05 + j * 0.012})`;
      x.lineWidth = 3 + j * 1.7;
      x.beginPath();
      x.arc(128, 128, 58 + j * 9, a0 + 0.12, a0 + 0.72);
      x.stroke();
    }
  }
  return toTexture(c, { srgb: false });
}

export function makeRegistrationTexture(text = 'LN-AR8') {
  const w = 512, h = 128, c = canvas(w, h), x = c.getContext('2d');
  x.clearRect(0, 0, w, h);
  x.font = '700 78px "Helvetica Neue", Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = 'rgba(18,36,46,0.92)';
  x.fillText(text, w / 2, h / 2 + 4);
  return toTexture(c);
}

export function makeFinRoundelTexture() {
  const s = 256, c = canvas(s, s), x = c.getContext('2d');
  x.clearRect(0, 0, s, s);
  x.beginPath(); x.arc(128, 128, 112, 0, TAU);
  x.fillStyle = '#0e5f66'; x.fill();
  x.lineWidth = 12; x.strokeStyle = '#f1e7d0'; x.stroke();
  x.font = '900 148px Georgia, "Times New Roman", serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#f6ecd6';
  x.fillText('A', 128, 140);
  return toTexture(c);
}

export function makeRunwayNumberTexture(text = '09') {
  const w = 256, h = 256, c = canvas(w, h), x = c.getContext('2d');
  x.clearRect(0, 0, w, h);
  x.font = '900 210px Arial, Helvetica, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(238,240,238,0.92)';
  x.fillText(text, w / 2, h / 2 + 8);
  return toTexture(c);
}

export function makeTerrainDetailTexture() {
  const s = 512, c = canvas(s, s), x = c.getContext('2d');
  const img = x.createImageData(s, s);
  const d = img.data;
  const hashP = (ix, iz, per) => {
    ix = ((ix % per) + per) % per; iz = ((iz % per) + per) % per;
    return hash2(ix + 13, iz + 7);
  };
  const tileNoise = (u, v, per) => {
    const ix = Math.floor(u), iz = Math.floor(v);
    const fx = u - ix, fz = v - iz;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const a = hashP(ix, iz, per), b = hashP(ix + 1, iz, per);
    const cc = hashP(ix, iz + 1, per), dd = hashP(ix + 1, iz + 1, per);
    return a + (b - a) * sx + (cc - a) * sz + (a - b - cc + dd) * sx * sz;
  };
  const tileFbm = (u, v) => {
    let sum = 0, amp = 0.5, norm = 0;
    for (let o = 0, f = 4; o < 4; o++, f *= 2) {
      sum += amp * tileNoise(u * f, v * f, f);
      norm += amp; amp *= 0.5;
    }
    return sum / norm;
  };
  for (let py = 0; py < s; py++) {
    for (let px = 0; px < s; px++) {
      // Seamless multi-octave grain: no repeating seams across the terrain.
      const u = px / s, v0 = py / s;
      let n = tileFbm(u, v0) * 0.72 + tileFbm(u * 4, v0 * 4) * 0.28;
      n = n * 0.9 + hash2(px, py) * 0.1;
      const v = clamp(208 + (n - 0.5) * 88, 158, 255);
      const i = (py * s + px) * 4;
      d[i] = v * 0.98; d[i + 1] = v * 0.99; d[i + 2] = v; d[i + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  // Fine cracks / rock grain.
  const rnd = (i) => hash2(i, 91);
  for (let i = 0; i < 260; i++) {
    const px = rnd(i) * s, py = rnd(i + 500) * s;
    x.strokeStyle = rnd(i + 900) > 0.5 ? 'rgba(70,78,84,0.12)' : 'rgba(255,255,255,0.10)';
    x.lineWidth = 0.6 + rnd(i + 1300) * 1.4;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + (rnd(i + 1700) - 0.5) * 22, py + (rnd(i + 2100) - 0.5) * 12);
    x.stroke();
  }
  return toTexture(c, { repeat: true });
}

export function makeAsphaltTexture() {
  const w = 256, h = 512, c = canvas(w, h), x = c.getContext('2d');
  const img = x.createImageData(w, h), d = img.data;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const g = 34 + hash2(px * 0.73, py * 0.91) * 20 + (fbm(px / 40, py / 40, 3) - 0.5) * 16;
      const i = (py * w + px) * 4;
      d[i] = g * 0.96; d[i + 1] = g * 0.98; d[i + 2] = g * 1.03; d[i + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  // Subtle tar seams and wear.
  x.strokeStyle = 'rgba(12,14,18,0.45)';
  x.lineWidth = 2;
  x.beginPath(); x.moveTo(w * 0.42, 0); x.lineTo(w * 0.46, h); x.stroke();
  x.strokeStyle = 'rgba(20,22,26,0.4)';
  x.beginPath(); x.moveTo(0, h * 0.36); x.lineTo(w, h * 0.37); x.stroke();
  for (let i = 0; i < 160; i++) {
    x.fillStyle = `rgba(${hash2(i, 3) > 0.5 ? '150,155,160' : '10,12,14'},${0.06 + hash2(i, 7) * 0.08})`;
    x.fillRect(hash2(i, 11) * w, hash2(i, 13) * h, 1 + hash2(i, 17) * 3, 1 + hash2(i, 19) * 3);
  }
  return toTexture(c, { repeat: true });
}

export function makeSidingTexture() {
  const w = 128, h = 128, c = canvas(w, h), x = c.getContext('2d');
  x.fillStyle = '#e7e3da';
  x.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) {
    const g = x.createLinearGradient(0, y, 0, y + 16);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.72, 'rgba(0,0,0,0.0)');
    g.addColorStop(0.9, 'rgba(0,0,0,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0.42)');
    x.fillStyle = g;
    x.fillRect(0, y, w, 16);
  }
  for (let i = 0; i < 240; i++) {
    x.fillStyle = `rgba(${hash2(i, 41) > 0.5 ? '255,255,255' : '40,36,30'},${0.02 + hash2(i, 43) * 0.05})`;
    x.fillRect(hash2(i, 47) * w, hash2(i, 53) * h, 1 + hash2(i, 59) * 14, 1);
  }
  return toTexture(c, { repeat: true });
}

export function makeRingNumberTexture(n) {
  const s = 128, c = canvas(s, s), x = c.getContext('2d');
  x.clearRect(0, 0, s, s);
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 58);
  g.addColorStop(0, 'rgba(255,210,120,0.30)');
  g.addColorStop(1, 'rgba(255,170,60,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, s, s);
  x.font = '800 86px "Helvetica Neue", Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.shadowColor = 'rgba(255,170,60,0.95)';
  x.shadowBlur = 16;
  x.fillStyle = '#fff2cf';
  x.fillText(String(n), 64, 68);
  return toTexture(c, { srgb: true });
}
