// Fishing villages along both fjord shores: instanced clapboard houses with lit windows,
// gabled slate roofs, timber docks, warm village glow and a stave-style church.
import * as THREE from 'three';
import { TAU, fjordCx, channelW, terrainH, slopeAt, makeRng, RUNWAY } from './config.js';
import { makeSidingTexture, makeGlowTexture } from './textures.js';

export function inClearZone(x, z) {
  if (Math.abs(x) < 56 && z > 5900 && z < 6920) return true;
  if (x > 42 && x < 132 && z > 6090 && z < 6340) return true;
  if (Math.abs(x) < 44 && z > 5720 && z < 6060) return true;
  return false;
}

function gableRoofGeometry() {
  const v = [
    // left slope (-Z)
    -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 1, 0,
    -0.5, 0, -0.5, 0.5, 1, 0, 0.5, 0, -0.5,
    // right slope (+Z)
    0.5, 0, 0.5, 0.5, 1, 0, -0.5, 1, 0,
    0.5, 0, 0.5, -0.5, 1, 0, -0.5, 0, 0.5,
    // gable ends
    0.5, 0, -0.5, 0.5, 1, 0, 0.5, 0, 0.5,
    -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

const WALL_COLORS = [0x9b3a30, 0x7d2d26, 0xc6933f, 0xdcd2bc, 0x8ba0ad, 0x4e5661, 0xe6e0d2, 0x8f4a36];
const ROOF_COLORS = [0x272d35, 0x1e232a, 0x3a3438, 0x4c2b27, 0x2d3943];

export function createVillages(scene) {
  const rng = makeRng(20261220);
  const houses = [];
  const villages = [];

  const addHouse = (x, z, yaw, opts = {}) => {
    const y = opts.y ?? terrainH(x, z);
    houses.push({
      x, z, y,
      w: opts.w ?? 7.2 + rng() * 4.8,
      d: opts.d ?? 6.0 + rng() * 3.4,
      hgt: opts.hgt ?? 3.9 + rng() * 2.2,
      roofH: opts.roofH ?? 2.1 + rng() * 1.1,
      yaw: yaw + (rng() - 0.5) * 0.12,
      color: WALL_COLORS[(rng() * WALL_COLORS.length) | 0],
      roofColor: ROOF_COLORS[(rng() * ROOF_COLORS.length) | 0],
      lit: opts.lit ?? rng() < 0.8,
      glow: rng(),
    });
  };

  // Shoreline villages strung along the fjord.
  for (let v = 0; v < 7; v++) {
    const zc = 380 + v * 820 + (rng() - 0.5) * 180;
    const side = v % 2 ? 1 : -1;
    villages.push({ z: zc, side, main: false });
    let placed = 0, tries = 0;
    while (placed < 22 && tries < 260) {
      tries++;
      const z = zc + (rng() - 0.5) * 380;
      const off = channelW(z) + 18 + rng() * 155;
      const x = fjordCx(z) + side * off;
      if (x < -2620 || x > 2620) continue;
      const h = terrainH(x, z);
      if (h < 3.4 || h > 86) continue;
      if (slopeAt(x, z) > 0.92) continue;
      if (inClearZone(x, z)) continue;
      let tooClose = false;
      for (const o of houses) {
        if (Math.hypot(o.x - x, o.z - z) < 14.5) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const yaw = (side > 0 ? -Math.PI / 2 : Math.PI / 2) + (rng() - 0.5) * 0.7;
      addHouse(x, z, yaw);
      placed++;
    }
  }

  // Fjordhaven: both sides of the airstrip on the flat shelf.
  for (const side of [-1, 1]) {
    villages.push({ z: 6400, side, main: true });
    let placed = 0, tries = 0;
    while (placed < 14 && tries < 260) {
      tries++;
      const z = 5940 + rng() * 900;
      const x = side * (66 + rng() * 78);
      if (inClearZone(x, z)) continue;
      if (Math.hypot(x, z - RUNWAY.z0 - 340) < 80 && Math.abs(x) < 70) continue;
      let tooClose = false;
      for (const o of houses) {
        if (Math.hypot(o.x - x, o.z - z) < 15.5) { tooClose = true; break; }
      }
      if (tooClose) continue;
      addHouse(x, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, { y: 6, w: 8 + rng() * 4, d: 6.5 + rng() * 3 });
      placed++;
    }
  }

  // Instanced house bodies.
  const siding = makeSidingTexture();
  const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
  bodyGeo.translate(0, 0.5, 0);
  const bodyMat = new THREE.MeshStandardMaterial({ map: siding, roughness: 0.86, metalness: 0.02, envMapIntensity: 0.5 });
  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, houses.length);
  bodies.castShadow = true;
  bodies.receiveShadow = true;

  const roofGeo = gableRoofGeometry();
  const roofMat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.12, envMapIntensity: 0.55, side: THREE.DoubleSide });
  const roofs = new THREE.InstancedMesh(roofGeo, roofMat, houses.length);
  roofs.castShadow = true;
  roofs.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const windowSpecs = [];

  houses.forEach((h, i) => {
    dummy.position.set(h.x, h.y - 0.9, h.z);
    dummy.rotation.set(0, h.yaw, 0);
    dummy.scale.set(h.w, h.hgt + 0.9, h.d);
    dummy.updateMatrix();
    bodies.setMatrixAt(i, dummy.matrix);
    bodies.setColorAt(i, col.setHex(h.color));

    dummy.position.set(h.x, h.y + h.hgt - 0.05, h.z);
    dummy.rotation.set(0, h.yaw, 0);
    dummy.scale.set(h.w + 1.15, h.roofH, h.d + 1.35);
    dummy.updateMatrix();
    roofs.setMatrixAt(i, dummy.matrix);
    roofs.setColorAt(i, col.setHex(h.roofColor));

    // Windows: two on the front, one on the back and one on a gable side.
    const wy = h.y + h.hgt * 0.55;
    const specs = [
      { x: -h.w * 0.25, y: wy, z: h.d / 2 + 0.06, sx: 1.15, sy: 1.35, sz: 0.08, lit: h.lit },
      { x: h.w * 0.25, y: wy, z: h.d / 2 + 0.06, sx: 1.15, sy: 1.35, sz: 0.08, lit: h.lit },
      { x: 0, y: wy, z: -h.d / 2 - 0.06, sx: 1.1, sy: 1.3, sz: 0.08, lit: h.lit && h.glow > 0.3 },
      { x: h.w / 2 + 0.06, y: wy, z: 0, sx: 0.08, sy: 1.3, sz: 1.1, lit: h.lit && h.glow > 0.45 },
    ];
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
    for (const w of specs) {
      windowSpecs.push({
        x: h.x + w.x * c + w.z * s,
        y: w.y,
        z: h.z - w.x * s + w.z * c,
        yaw: h.yaw,
        sx: w.sx, sy: w.sy, sz: w.sz,
        lit: w.lit,
        warm: h.glow,
      });
    }
  });
  bodies.instanceMatrix.needsUpdate = true;
  if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  roofs.instanceMatrix.needsUpdate = true;
  if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
  scene.add(bodies, roofs);

  // Emissive window panes (instanced, warm amber for occupied homes).
  const winGeo = new THREE.BoxGeometry(1, 1, 1);
  const winMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const windows = new THREE.InstancedMesh(winGeo, winMat, windowSpecs.length);
  windowSpecs.forEach((w, i) => {
    dummy.position.set(w.x, w.y, w.z);
    dummy.rotation.set(0, w.yaw, 0);
    dummy.scale.set(w.sx, w.sy, w.sz);
    dummy.updateMatrix();
    windows.setMatrixAt(i, dummy.matrix);
    if (w.lit) {
      const warm = 0.72 + w.warm * 0.28;
      col.setRGB(1.0 * warm, (0.66 + w.warm * 0.14) * warm, 0.34 * warm);
    } else {
      col.setRGB(0.10, 0.14, 0.20);
    }
    windows.setColorAt(i, col);
  });
  windows.instanceMatrix.needsUpdate = true;
  if (windows.instanceColor) windows.instanceColor.needsUpdate = true;
  scene.add(windows);

  // Warm halos over occupied houses.
  const glowTex = makeGlowTexture();
  const glowPos = [], glowCol = [];
  for (const h of houses) {
    if (!h.lit) continue;
    glowPos.push(h.x, h.y + h.hgt * 0.6, h.z);
    const k = 0.55 + h.glow * 0.45;
    glowCol.push(1.0 * k, 0.62 * k, 0.28 * k);
  }
  const glowGeo = new THREE.BufferGeometry();
  glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3));
  glowGeo.setAttribute('color', new THREE.Float32BufferAttribute(glowCol, 3));
  const glows = new THREE.Points(glowGeo, new THREE.PointsMaterial({
    map: glowTex, size: 17, sizeAttenuation: true, transparent: true, opacity: 0.52,
    vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  glows.frustumCulled = false;
  scene.add(glows);

  // Timber docks and mooring posts in the shoreline villages.
  const dockGeo = new THREE.BoxGeometry(1, 1, 1);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3d2f27, roughness: 0.9, metalness: 0.0 });
  const dockCount = villages.length * 2;
  const docks = new THREE.InstancedMesh(dockGeo, woodMat, dockCount * 5);
  docks.castShadow = true;
  docks.receiveShadow = true;
  let di = 0;
  const addDock = (z, side) => {
    const shoreX = fjordCx(z) + side * (channelW(z) + 2);
    const len = 30;
    dummy.position.set(shoreX - side * len / 2, 1.25, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(len, 0.35, 3.2);
    dummy.updateMatrix();
    docks.setMatrixAt(di++, dummy.matrix);
    for (let p = 0; p < 4; p++) {
      dummy.position.set(shoreX - side * (4 + p * 8.2), 0.2, z + (p % 2 ? 1.35 : -1.35));
      dummy.scale.set(0.35, 2.6, 0.35);
      dummy.updateMatrix();
      docks.setMatrixAt(di++, dummy.matrix);
    }
  };
  for (const v of villages) {
    if (v.main) { addDock(6075, -1); addDock(6720, 1); }
    else { addDock(v.z - 46, v.side); addDock(v.z + 52, v.side); }
  }
  while (di < dockCount * 5) {
    dummy.position.set(0, -100, 0); dummy.scale.set(0.01, 0.01, 0.01); dummy.updateMatrix();
    docks.setMatrixAt(di++, dummy.matrix);
  }
  docks.instanceMatrix.needsUpdate = true;
  scene.add(docks);

  // A white stave church with a dark spire in the second village.
  const cv = villages[2];
  const churchZ = cv.z + 30;
  const churchX = fjordCx(churchZ) + cv.side * (channelW(churchZ) + 86);
  const churchY = terrainH(churchX, churchZ);
  const church = new THREE.Group();
  const whiteWood = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.8, metalness: 0.02 });
  const darkRoof = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.75, metalness: 0.15 });
  const nave = new THREE.Mesh(new THREE.BoxGeometry(9, 6.5, 17), whiteWood);
  nave.position.y = 3.25; nave.castShadow = true; nave.receiveShadow = true; church.add(nave);
  const naveRoof = new THREE.Mesh(gableRoofGeometry(), darkRoof);
  naveRoof.scale.set(10.5, 4.2, 19); naveRoof.position.y = 6.5; naveRoof.castShadow = true; church.add(naveRoof);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(5.2, 15, 5.2), whiteWood);
  tower.position.set(0, 7.5, 9.2); tower.castShadow = true; church.add(tower);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 10, 4), darkRoof);
  spire.rotation.y = Math.PI / 4; spire.position.set(0, 20, 9.2); spire.castShadow = true; church.add(spire);
  const towerWin = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), new THREE.MeshBasicMaterial({ color: 0xffc36b, toneMapped: false }));
  towerWin.position.set(0, 11.5, 11.83); church.add(towerWin);
  church.position.set(churchX, churchY, churchZ);
  church.rotation.y = cv.side > 0 ? -Math.PI / 2 : Math.PI / 2;
  scene.add(church);

  return { houses, villages, bodies, roofs, windows, glows, docks, church };
}
