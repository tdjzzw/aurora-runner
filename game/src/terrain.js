// Procedural fjord heightfield: vertex-coloured rock, pine belt and snowline with sunlit relief.
import * as THREE from 'three';
import { WORLD, terrainH, fbm, smoothstep, clamp, lerp } from './config.js';
import { SUN_DIR } from './sky.js';
import { makeTerrainDetailTexture } from './textures.js';

const C = (hex) => new THREE.Color(hex);
const PAL = {
  seabed: C(0x10232a),
  shore: C(0x3d4b35),
  forest: C(0x213a2c),
  forestLight: C(0x38543b),
  meadow: C(0x646a49),
  alpine: C(0x666867),
  rockDark: C(0x464b52),
  rockLight: C(0x8b8276),
  wetRock: C(0x2c3338),
  snow: C(0xf3f6fc),
  snowShade: C(0xc2d0e4),
};

const tmpA = new THREE.Color(), tmpB = new THREE.Color();

function colorAt(x, z, h, ny, out) {
  if (h < 0.4) { out.copy(PAL.seabed); return out; }
  const slope = 1 - ny;
  const n1 = fbm(x * 0.0031 + 5, z * 0.0031 + 9, 3);
  const n2 = fbm(x * 0.0125 + 1, z * 0.0125 + 4, 2);
  const strata = 0.5 + 0.5 * Math.sin(h * 0.075 + x * 0.004 + z * 0.003 + n1 * 5.0);

  // Low shore: wet rock at the waterline, meadow and pine forest above it.
  if (h < 150) {
    tmpA.copy(PAL.forest).lerp(PAL.forestLight, clamp(n2 * 1.25 - 0.1, 0, 1));
    if (n1 > 0.52 || h < 24) {
      tmpA.lerp(PAL.meadow, clamp((n1 - 0.45) * 1.7 + (24 - h) / 55, 0, 0.7));
    }
    // Exposed rock on steep faces.
    tmpB.copy(PAL.rockDark).lerp(PAL.rockLight, strata * 0.6 + n2 * 0.3);
    tmpA.lerp(tmpB, smoothstep(0.28, 0.62, slope) * 0.9);
    // Snow dusting on high forest shoulders.
    const dust = smoothstep(112, 165, h) * (1 - smoothstep(0.35, 0.65, slope)) * (0.35 + 0.65 * n2);
    tmpA.lerp(PAL.snowShade, dust * 0.7);
    out.copy(tmpA);
  } else {
    // Alpine rock with strata, then snow above a wandering snowline.
    tmpA.copy(PAL.rockDark).lerp(PAL.rockLight, clamp(strata * 0.75 + n2 * 0.35, 0, 1));
    tmpA.lerp(PAL.alpine, clamp(1 - (h - 150) / 190, 0, 1) * 0.6);
    tmpB.copy(PAL.rockDark).multiplyScalar(0.8);
    tmpA.lerp(tmpB, smoothstep(0.5, 0.9, slope) * 0.55);

    const snowline = 206 + 36 * Math.sin(x * 0.0023 + z * 0.0017) + 32 * (n1 - 0.5) * 2;
    const snow = smoothstep(snowline - 18, snowline + 30, h + (n2 - 0.5) * 26) *
      (1 - 0.72 * smoothstep(0.36, 0.78, slope));
    tmpB.copy(PAL.snowShade).lerp(PAL.snow, clamp(0.35 + 0.5 * n2 + 0.25 * (strata - 0.5), 0, 1));
    tmpA.lerp(tmpB, clamp(snow, 0, 1));
    out.copy(tmpA);
  }

  // Dark wet band where the fjord laps the shore.
  if (h < 9) {
    tmpA.copy(PAL.wetRock).lerp(PAL.shore, smoothstep(3, 9, h));
    out.lerp(tmpA, 1 - smoothstep(2.5, 9, h));
  }
  // Subtle altitude coolness and sun-facing warmth baked into albedo.
  const sunDot = ny * 0.7 + 0.3 * clamp(0.5 + 0.5 * (n1 - 0.5), 0, 1);
  const shade = lerp(0.9, 1.06, sunDot);
  out.multiplyScalar(shade);
  // Keep snow bright regardless of the low sun angle.
  if (h > 200) out.r = Math.min(1, out.r * 1.04), out.g = Math.min(1, out.g * 1.04), out.b = Math.min(1, out.b * 1.06);
  return out;
}

export function createTerrain(scene) {
  const SEG_X = 260, SEG_Z = 400;
  const cols = SEG_X + 1, rows = SEG_Z + 1;
  const count = cols * rows;
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const colors = new Float32Array(count * 3);

  let p = 0, u = 0;
  for (let iz = 0; iz < rows; iz++) {
    const z = lerp(WORLD.z0, WORLD.z1, iz / SEG_Z);
    for (let ix = 0; ix < cols; ix++) {
      const x = lerp(WORLD.x0, WORLD.x1, ix / SEG_X);
      positions[p++] = x;
      positions[p++] = terrainH(x, z);
      positions[p++] = z;
      uvs[u++] = x / 86;
      uvs[u++] = z / 86;
    }
  }

  const indices = new Uint32Array(SEG_X * SEG_Z * 6);
  let k = 0;
  for (let iz = 0; iz < SEG_Z; iz++) {
    for (let ix = 0; ix < SEG_X; ix++) {
      const a = iz * cols + ix, b = a + 1, c = a + cols, d = c + 1;
      // CCW when viewed from above (+Y): a -> c -> b, b -> c -> d.
      indices[k++] = a; indices[k++] = c; indices[k++] = b;
      indices[k++] = b; indices[k++] = c; indices[k++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();

  const normals = geo.attributes.normal.array;
  const col = new THREE.Color();
  let ci = 0;
  for (let i = 0; i < count; i++) {
    const x = positions[i * 3], h = positions[i * 3 + 1], z = positions[i * 3 + 2];
    colorAt(x, z, h, normals[i * 3 + 1], col);
    colors[ci++] = col.r; colors[ci++] = col.g; colors[ci++] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();

  const detail = makeTerrainDetailTexture();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: detail,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.3,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  scene.add(mesh);

  return { mesh, material: mat };
}
