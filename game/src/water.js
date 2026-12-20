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
      uZenith: { value: new THREE.Color(0x08122f) },
      uHorizonCool: { value: new THREE.Color(0x2f4c7e) },
      uHorizonWarm: { value: new THREE.Color(0xffa060) },
      uDeep: { value: new THREE.Color(0x0a3346) },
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

      vec3 waveNormal(vec2 p, float t, float dist) {
        // Warp the wave field so crests never form a regular grid.
        vec2 w = p + vec2(
          sin(p.y * 0.027 + t * 0.32) * 15.0 + sin(p.x * 0.011 - t * 0.19) * 9.0,
          cos(p.x * 0.023 - t * 0.27) * 14.0 + cos(p.y * 0.013 + t * 0.21) * 8.0);
        vec2 g = vec2(0.0);
        vec2 d1 = normalize(vec2(0.92, 0.38));
        g += d1 * 0.034 * cos(dot(w, d1) * 0.062 + t * 0.82);
        vec2 d2 = normalize(vec2(-0.61, 0.79));
        g += d2 * 0.032 * cos(dot(w, d2) * 0.113 - t * 1.21);
        vec2 d3 = normalize(vec2(0.31, -0.95));
        g += d3 * 0.032 * cos(dot(w, d3) * 0.217 + t * 1.67);
        vec2 d4 = normalize(vec2(-0.88, -0.47));
        g += d4 * 0.032 * cos(dot(w, d4) * 0.389 - t * 2.18);
        vec2 d5 = normalize(vec2(0.59, 0.81));
        g += d5 * 0.030 * cos(dot(w, d5) * 0.731 + t * 2.93);
        vec2 d6 = normalize(vec2(-0.26, 0.97));
        g += d6 * 0.024 * cos(dot(w, d6) * 1.29 - t * 3.6);
        vec2 d7 = normalize(vec2(0.83, -0.56));
        g += d7 * 0.018 * cos(dot(w, d7) * 2.11 + t * 4.4);
        // Fine cross ripples for glitter.
        float fine = 1.0 / (1.0 + dist * 0.004);
        g += vec2(sin(w.y * 1.71 + t * 2.7), cos(w.x * 1.53 - t * 2.3)) * 0.014 * fine;
        return normalize(vec3(-g.x, 1.0, -g.y));
      }

      vec3 skyReflection(vec3 r) {
        float h = max(r.y, 0.0);
        vec2 az = normalize(r.xz + vec2(1e-5));
        vec2 sunAz = normalize(uSunDir.xz);
        float toward = max(dot(az, sunAz), 0.0);
        vec3 hor = mix(uHorizonCool, uHorizonWarm, pow(toward, 6.0) * 0.96 + 0.04);
        return mix(hor, uZenith, smoothstep(0.015, 0.68, h));
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float dist = distance(cameraPosition, vWorldPos);
        vec3 N = waveNormal(p, uTime, dist);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        float fres = 0.04 + 0.96 * pow(1.0 - ndv, 3.2);
        vec3 R = reflect(-V, N);
        R.y = abs(R.y);
        vec3 refl = skyReflection(R);

        float sunAmt = max(dot(R, uSunDir), 0.0);
        float spec = pow(sunAmt, 900.0) * 10.0 + pow(sunAmt, 120.0) * 1.2 + pow(sunAmt, 16.0) * 0.12;
        // Broad sun path on the rippled surface plus moving sparkles along it.
        vec3 R0 = reflect(-V, vec3(0.0, 1.0, 0.0));
        float flatSpec = pow(max(dot(R0, uSunDir), 0.0), 150.0);
        float sparkle = 0.5 + 0.5 * sin(p.x * 0.31 + p.y * 0.23 + uTime * 3.1) * sin(p.x * 0.17 - p.y * 0.29 - uTime * 2.2);
        float pathGlow = flatSpec * (2.8 + 4.6 * sparkle);

        float ripple = 0.5 + 0.5 * sin(p.x * 0.085 + p.y * 0.05 + uTime * 0.7);
        vec3 deep = uDeep * (0.72 + 0.42 * ripple);
        vec3 col = mix(deep, refl, clamp(fres * 0.92 + 0.06, 0.0, 1.0));
        col += uSunColor * (spec + pathGlow);
        col += uHorizonWarm * pow(1.0 - ndv, 3.0) * 0.045 * (0.35 + 0.65 * sunAmt);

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
