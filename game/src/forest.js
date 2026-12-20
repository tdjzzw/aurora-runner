// Instanced snow-dusted pines clothing the lower fjord slopes (one draw call).
import * as THREE from 'three';
import { TAU, fjordCx, channelW, terrainH, slopeAt, fbm, makeRng } from './config.js';
import { inClearZone } from './village.js';

function mergeParts(parts) {
  const pos = [], norm = [], col = [];
  for (const p of parts) {
    const g = p.geo.toNonIndexed();
    g.computeVertexNormals();
    const gp = g.attributes.position.array, gn = g.attributes.normal.array;
    const c = new THREE.Color(p.color);
    for (let i = 0; i < gp.length; i += 3) {
      pos.push(gp[i], gp[i + 1], gp[i + 2]);
      norm.push(gn[i], gn[i + 1], gn[i + 2]);
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

function pineGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.13, 0.24, 1.8, 5, 1, true);
  trunk.translate(0, 0.9, 0);
  parts.push({ geo: trunk, color: 0x3b2c22 });
  const tiers = [
    [1.55, 2.95, 2.35, 0x1b3528],
    [1.16, 2.55, 3.65, 0x244233],
    [0.80, 2.25, 4.85, 0x355845],
  ];
  for (const [r, h, y, c] of tiers) {
    const g = new THREE.ConeGeometry(r, h, 7, 1, true);
    g.translate(0, y, 0);
    parts.push({ geo: g, color: c });
  }
  const snow = new THREE.ConeGeometry(0.50, 1.35, 7, 1, true);
  snow.translate(0, 5.28, 0);
  parts.push({ geo: snow, color: 0xdde6f2 });
  return mergeParts(parts);
}

export function createForest(scene, houses) {
  const rng = makeRng(8817);
  const spots = [];
  let tries = 0;
  while (spots.length < 2400 && tries < 22000) {
    tries++;
    const z = -250 + rng() * 7600;
    const side = rng() < 0.5 ? -1 : 1;
    const off = channelW(z) + 14 + Math.pow(rng(), 1.35) * 720;
    const x = fjordCx(z) + side * off;
    if (x < -2700 || x > 2700) continue;
    if (inClearZone(x, z)) continue;
    const h = terrainH(x, z);
    if (h < 3.2 || h > 205) continue;
    if (slopeAt(x, z) > 1.15) continue;
    // Natural forest patches rather than an even sprinkle.
    const patch = fbm(x * 0.0045 + 31, z * 0.0045 + 17, 3);
    if (patch < 0.43 && rng() < 0.82) continue;
    let nearHouse = false;
    for (const o of houses) {
      if (Math.abs(o.z - z) < 18 && Math.hypot(o.x - x, o.z - z) < 15) { nearHouse = true; break; }
    }
    if (nearHouse) continue;
    spots.push({ x, y: h - 0.18, z, s: 0.78 + rng() * 0.95, rot: rng() * TAU, tint: 0.82 + rng() * 0.3 });
  }

  const geo = pineGeometry();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.35 });
  const trees = new THREE.InstancedMesh(geo, mat, spots.length);
  trees.castShadow = true;
  trees.receiveShadow = true;
  trees.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  spots.forEach((t, i) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, t.rot, 0);
    const sx = t.s * (0.86 + (t.rot % 1) * 0.22);
    dummy.scale.set(sx, t.s, sx);
    dummy.updateMatrix();
    trees.setMatrixAt(i, dummy.matrix);
    col.setRGB(t.tint * 0.97, t.tint * 1.02, t.tint * 0.98);
    trees.setColorAt(i, col);
  });
  trees.instanceMatrix.needsUpdate = true;
  if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
  scene.add(trees);
  return { trees, count: spots.length };
}
