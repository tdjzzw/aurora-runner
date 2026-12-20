// Dawn sky dome, sun/hemisphere lighting, PBR environment and fog.
import * as THREE from 'three';
import { makeEnvironmentTexture } from './textures.js';

export const SUN_DIR = new THREE.Vector3(-0.46, 0.22, 0.86).normalize();
export const FOG_COLOR = new THREE.Color(0x8c98b6);
export const FOG_DENSITY = 0.000135;

export function createSky(scene) {
  scene.fog = new THREE.FogExp2(FOG_COLOR.getHex(), FOG_DENSITY);
  scene.background = new THREE.Color(0x0c1430);

  const envTex = makeEnvironmentTexture(SUN_DIR);
  scene.environment = envTex;
  scene.environmentIntensity = 1.22;

  const skyGeo = new THREE.SphereGeometry(11000, 48, 28);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: SUN_DIR.clone() },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vDir;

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
      float fbm2(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { s += a * noise2(p); p = p * 2.03 + 7.1; a *= 0.5; }
        return s;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        float sunAmt = max(dot(dir, uSunDir), 0.0);

        vec3 zenith = vec3(0.0025, 0.008, 0.042);
        vec3 mid = vec3(0.010, 0.032, 0.115);
        vec3 horizonCool = vec3(0.085, 0.12, 0.26);
        vec3 horizonWarm = vec3(0.98, 0.35, 0.13);
        vec3 hor = mix(horizonCool, horizonWarm, pow(sunAmt, 3.2) * 0.96 + 0.04);

        float hz = exp(-max(h, 0.0) * 11.5);
        vec3 col = mix(mid, zenith, smoothstep(0.03, 0.72, h));
        col = mix(col, hor, hz);
        col += vec3(0.14, 0.065, 0.05) * exp(-max(h, 0.0) * 6.5) * (0.12 + 0.88 * pow(sunAmt, 2.0));

        // High thin cirrus, lit from below by the low sun.
        if (h > 0.015) {
          vec2 p = dir.xz / (h + 0.16) * 1.55;
          float c = fbm2(p * vec2(0.62, 1.5) + vec2(uTime * 0.006, 0.0));
          float streak = smoothstep(0.50, 0.78, c) * smoothstep(0.02, 0.24, h) * (1.0 - smoothstep(0.58, 0.95, h));
          vec3 cloudCol = mix(vec3(0.11, 0.12, 0.25), vec3(0.82, 0.40, 0.27), 0.2 + 0.8 * pow(sunAmt, 1.6));
          col = mix(col, cloudCol, streak * 0.30);
        }

        // Low sun: broad warm haze, tight corona, bright disc.
        col += vec3(1.0, 0.48, 0.20) * pow(sunAmt, 14.0) * 0.14;
        col += vec3(1.0, 0.68, 0.38) * pow(sunAmt, 70.0) * 0.52;
        col += vec3(1.0, 0.90, 0.74) * pow(sunAmt, 1500.0) * 4.5;

        col = mix(col, vec3(0.016, 0.020, 0.032), smoothstep(0.0, -0.10, h));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -20;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0x9ab8e8, 0x45414e, 1.0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffcf9f, 4.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 520;
  sun.shadow.camera.left = -30;
  sun.shadow.camera.right = 30;
  sun.shadow.camera.top = 30;
  sun.shadow.camera.bottom = -30;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);
  scene.add(sun.target);

  // Cool fill from the opposite sky so shadowed paint never goes black.
  const fill = new THREE.DirectionalLight(0xffcbb0, 0.85);
  fill.position.set(0.35, 0.55, -0.75);
  scene.add(fill);

  return {
    sky, sun, hemi, fill, envTex,
    update(camera, planePos, time) {
      sky.position.copy(camera.position);
      skyMat.uniforms.uTime.value = time;
      sun.position.copy(planePos).addScaledVector(SUN_DIR, 190);
      sun.target.position.copy(planePos);
      sun.target.updateMatrixWorld();
    },
  };
}
