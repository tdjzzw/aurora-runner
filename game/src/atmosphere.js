// High atmosphere: twinkling star field, flowing aurora curtains and layered dawn clouds.
import * as THREE from 'three';
import { TAU, makeRng, fjordCx } from './config.js';
import { makeCloudTexture } from './textures.js';

function createStars() {
  const rng = makeRng(4242);
  const count = 900;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const az = rng() * TAU;
    const el = 0.14 + Math.pow(rng(), 0.7) * 1.32; // keep stars above the horizon haze
    const r = 9000;
    pos[i * 3] = Math.cos(el) * Math.cos(az) * r;
    pos[i * 3 + 1] = Math.sin(el) * r;
    pos[i * 3 + 2] = Math.cos(el) * Math.sin(az) * r;
    const warm = rng();
    const b = 0.55 + rng() * 0.45;
    col[i * 3] = b * (0.85 + warm * 0.15);
    col[i * 3 + 1] = b * 0.92;
    col[i * 3 + 2] = b * (1.0 - warm * 0.12);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 2.3, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.8,
    depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = -8;
  return { pts, mat };
}

const AURORA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURORA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float x = vUv.x;
    float y = vUv.y;
    float base = 0.12 + 0.065 * sin(x * 7.5 + uTime * 0.16 + uPhase)
               + 0.038 * sin(x * 17.0 - uTime * 0.24 + uPhase * 2.0);
    // Vertical rays: long curtains with bright folds.
    float fold = sin(x * 46.0 + sin(x * 9.0 + uTime * 0.32 + uPhase) * 3.8 + uTime * 0.22);
    float rays = 0.52 + 0.48 * fold;
    rays *= 0.55 + 0.45 * noise2(vec2(x * 34.0 + uPhase, uTime * 0.22));
    float curtain = smoothstep(base - 0.07, base + 0.035, y) * (1.0 - smoothstep(base + 0.34, 0.98, y));
    float topFade = 1.0 - smoothstep(0.74, 0.99, y) * 0.65;
    float sideFade = smoothstep(0.0, 0.10, x) * (1.0 - smoothstep(0.88, 1.0, x));
    float alpha = curtain * topFade * sideFade * (0.36 + 0.64 * rays);
    vec3 green = vec3(0.03, 0.95, 0.34);
    vec3 teal = vec3(0.02, 0.72, 0.72);
    vec3 violet = vec3(0.32, 0.16, 0.78);
    vec3 col = mix(green, teal, smoothstep(base, base + 0.34, y));
    col = mix(col, violet, smoothstep(0.78, 0.99, y));
    col *= 0.55 + 1.05 * rays;
    gl_FragColor = vec4(col, alpha * uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createAurora() {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1, 1, 1);
  const make = (w, h, x, y, z, phase, opacity) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPhase: { value: phase }, uOpacity: { value: opacity } },
      vertexShader: AURORA_VERT,
      fragmentShader: AURORA_FRAG,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, 1);
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mat;
  };
  const mats = [
    make(7600, 1500, 0, 1550, 5100, 0.0, 0.72),
    make(6400, 1380, -520, 1760, 5500, 2.3, 0.40),
    make(5200, 1220, 760, 1440, 4900, 4.1, 0.26),
  ];
  return { group, mats };
}

function createClouds(scene) {
  const rng = makeRng(7719);
  const texs = [makeCloudTexture(0), makeCloudTexture(1), makeCloudTexture(2)];
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    const z = 900 + rng() * 6900;
    const x = fjordCx(z) + (rng() - 0.5) * 2900;
    const y = 470 + rng() * 760;
    const w = 520 + rng() * 760;
    const h = w * (0.28 + rng() * 0.12);
    const mat = new THREE.SpriteMaterial({
      map: texs[i % 3], transparent: true, opacity: 0.14 + rng() * 0.18,
      depthWrite: false, fog: true, color: new THREE.Color().setHSL(0.055 + rng() * 0.04, 0.34, 0.52 + rng() * 0.14),
    });
    const spr = new THREE.Sprite(mat);
    spr.position.set(x, y, z);
    spr.scale.set(w, h, 1);
    spr.material.rotation = (rng() - 0.5) * 0.18;
    spr.renderOrder = 2;
    scene.add(spr);
    clouds.push({ spr, baseX: x, speed: 1.5 + rng() * 2.2 });
  }
  // A few high cold cirrus far above.
  for (let i = 0; i < 8; i++) {
    const z = 3200 + rng() * 5200;
    const mat = new THREE.SpriteMaterial({
      map: texs[i % 3], transparent: true, opacity: 0.10 + rng() * 0.10,
      depthWrite: false, fog: false, color: new THREE.Color(0x9fb0d8),
    });
    const spr = new THREE.Sprite(mat);
    spr.position.set(fjordCx(z) + (rng() - 0.5) * 3800, 1250 + rng() * 800, z);
    spr.scale.set(1100 + rng() * 1100, 190 + rng() * 130, 1);
    spr.renderOrder = 2;
    scene.add(spr);
    clouds.push({ spr, baseX: spr.position.x, speed: 0.7 + rng() * 1.2 });
  }
  return clouds;
}

export function createAtmosphere(scene) {
  const stars = createStars();
  const aurora = createAurora();
  scene.add(stars.pts);
  scene.add(aurora.group);
  const clouds = createClouds(scene);

  return {
    update(camera, time) {
      stars.pts.position.copy(camera.position);
      stars.mat.opacity = 0.68 + 0.1 * Math.sin(time * 1.3);
      aurora.group.position.copy(camera.position);
      aurora.mats.forEach((m, i) => {
        m.uniforms.uTime.value = time;
        m.uniforms.uOpacity.value = (i === 0 ? 0.72 : i === 1 ? 0.40 : 0.26) * (0.88 + 0.12 * Math.sin(time * 0.5 + i));
      });
      for (const c of clouds) {
        c.spr.position.x = c.baseX + Math.sin(time * 0.018 * c.speed + c.baseX * 0.01) * 70 + time * c.speed * 0.35;
      }
    },
  };
}
