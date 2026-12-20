// Fjord water: animated procedural normals, Fresnel sky reflection and sun glitter path.
import * as THREE from 'three';
import { SUN_DIR, FOG_COLOR, FOG_DENSITY } from './sky.js';

export function createWater(scene) {
  const geo = new THREE.PlaneGeometry(7600, 10600, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR.clone() },
      uSunColor: { value: new THREE.Color(1.0, 0.76, 0.5) },
      uZenith: { value: new THREE.Color(0x0a1434) },
      uHorizonCool: { value: new THREE.Color(0x33456e) },
      uHorizonWarm: { value: new THREE.Color(0xff9a5e) },
      uDeep: { value: new THREE.Color(0x0a3242) },
      uFogColor: { value: FOG_COLOR.clone() },
      uFogDensity: { value: FOG_DENSITY },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uZenith;
      uniform vec3 uHorizonCool;
      uniform vec3 uHorizonWarm;
      uniform vec3 uDeep;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;

      vec3 waveNormal(vec2 p, float t) {
        vec2 g = vec2(0.0);
        vec2 d1 = vec2(0.92, 0.38);
        g += d1 * 0.050 * cos(dot(p, d1) * 0.075 + t * 0.85);
        vec2 d2 = vec2(-0.55, 0.83);
        g += d2 * 0.044 * cos(dot(p, d2) * 0.135 - t * 1.25);
        vec2 d3 = vec2(0.35, -0.94);
        g += d3 * 0.036 * cos(dot(p, d3) * 0.26 + t * 1.75);
        vec2 d4 = vec2(-0.86, -0.51);
        g += d4 * 0.028 * cos(dot(p, d4) * 0.47 - t * 2.3);
        vec2 d5 = vec2(0.64, 0.77);
        g += d5 * 0.022 * cos(dot(p, d5) * 0.85 + t * 3.1);
        vec2 d6 = vec2(-0.28, 0.96);
        g += d6 * 0.016 * cos(dot(p, d6) * 1.55 - t * 3.9);
        // Fine cross ripples for glitter.
        g += vec2(sin(p.y * 1.9 + t * 2.7), cos(p.x * 1.7 - t * 2.3)) * 0.010;
        return normalize(vec3(-g.x, 1.0, -g.y));
      }

      vec3 skyReflection(vec3 r) {
        float h = max(r.y, 0.0);
        vec2 az = normalize(r.xz + vec2(1e-5));
        vec2 sunAz = normalize(uSunDir.xz);
        float toward = max(dot(az, sunAz), 0.0);
        vec3 hor = mix(uHorizonCool, uHorizonWarm, pow(toward, 4.0) * 0.96 + 0.04);
        return mix(hor, uZenith, smoothstep(0.015, 0.68, h));
      }

      void main() {
        vec2 p = vWorldPos.xz;
        vec3 N = waveNormal(p, uTime);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        float fres = 0.035 + 0.965 * pow(1.0 - ndv, 5.0);
        vec3 R = reflect(-V, N);
        R.y = abs(R.y);
        vec3 refl = skyReflection(R);

        float sunAmt = max(dot(R, uSunDir), 0.0);
        float spec = pow(sunAmt, 900.0) * 9.0 + pow(sunAmt, 110.0) * 0.85 + pow(sunAmt, 12.0) * 0.12;

        float ripple = 0.5 + 0.5 * sin(p.x * 0.085 + p.y * 0.05 + uTime * 0.7);
        vec3 deep = uDeep * (0.72 + 0.42 * ripple);
        vec3 col = mix(deep, refl, clamp(fres * 0.92 + 0.06, 0.0, 1.0));
        col += uSunColor * spec;
        col += uHorizonWarm * pow(1.0 - ndv, 3.0) * 0.045 * (0.35 + 0.65 * sunAmt);

        float dist = distance(cameraPosition, vWorldPos);
        float fog = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, fog);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0, 3900);
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    mesh,
    update(time) {
      mat.uniforms.uTime.value = time;
    },
  };
}
