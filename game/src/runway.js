// Fjordhaven strip: asphalt runway with markings and numbers, edge/threshold/PAPI lights,
// chasing approach lights, apron, hangar, control tower and windsock.
import * as THREE from 'three';
import { TAU, RUNWAY } from './config.js';
import { makeAsphaltTexture, makeGlowTexture, makeRunwayNumberTexture } from './textures.js';

export function createRunway(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const { x: RX, z0, z1, w: RW } = RUNWAY;
  const LEN = z1 - z0;
  const ZC = (z0 + z1) / 2;
  const Y = 6.06;
  const asphalt = makeAsphaltTexture();

  // Runway surface.
  asphalt.repeat.set(2.6, 14);
  const surfGeo = new THREE.PlaneGeometry(RW, LEN);
  surfGeo.rotateX(-Math.PI / 2);
  const surfMat = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.84, metalness: 0.05, envMapIntensity: 0.6 });
  const surf = new THREE.Mesh(surfGeo, surfMat);
  surf.position.set(RX, Y, ZC);
  surf.receiveShadow = true;
  group.add(surf);

  // Apron and taxiway.
  const concrete = makeAsphaltTexture();
  concrete.repeat.set(4, 4);
  const apronMat = new THREE.MeshStandardMaterial({ map: concrete, color: 0xb8bcc0, roughness: 0.9, metalness: 0.02 });
  const apronGeo = new THREE.PlaneGeometry(76, 86);
  apronGeo.rotateX(-Math.PI / 2);
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.set(88, 6.03, 6210);
  apron.receiveShadow = true;
  group.add(apron);
  const taxiGeo = new THREE.PlaneGeometry(36, 17);
  taxiGeo.rotateX(-Math.PI / 2);
  const taxi = new THREE.Mesh(taxiGeo, apronMat);
  taxi.position.set(42, 6.04, 6240);
  taxi.receiveShadow = true;
  group.add(taxi);

  // White paint markings (one instanced mesh).
  const paintMat = new THREE.MeshStandardMaterial({ color: 0xe9e8df, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.7 });
  const markGeo = new THREE.PlaneGeometry(1, 1);
  markGeo.rotateX(-Math.PI / 2);
  const marks = [];
  const addMark = (x, z, w, len) => marks.push({ x, z, w, len });
  // Threshold piano keys.
  const keys = 8, keyW = (RW - 10) / keys - 2.2;
  for (let k = 0; k < keys; k++) {
    addMark(RX - (RW - 10) / 2 + keyW / 2 + 0.4 + k * ((RW - 10) / keys), z0 + 9 + 26, keyW, 52);
  }
  addMark(RX, z0 + 3.5, RW - 8, 2.2);
  // Centreline dashes.
  for (let i = 0; i < 13; i++) addMark(RX, z0 + 92 + i * 44, 2.2, 26);
  // Touchdown zone blocks and aiming bars.
  for (const zz of [z0 + 185, z0 + 248, z0 + 311]) {
    for (const s of [-1, 1]) addMark(RX + s * RW * 0.25, zz, 4.2, 27);
  }
  for (const s of [-1, 1]) addMark(RX + s * 6.0, z0 + 230, 6.8, 34);
  // Edge lines.
  for (const s of [-1, 1]) addMark(RX + s * (RW / 2 - 1.4), ZC, 0.5, LEN - 20);

  const markingMesh = new THREE.InstancedMesh(markGeo, paintMat, marks.length);
  const dummy = new THREE.Object3D();
  marks.forEach((m, i) => {
    dummy.position.set(m.x, Y + 0.045, m.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(m.w, 1, m.len);
    dummy.updateMatrix();
    markingMesh.setMatrixAt(i, dummy.matrix);
  });
  markingMesh.instanceMatrix.needsUpdate = true;
  markingMesh.receiveShadow = true;
  group.add(markingMesh);

  // Runway designator "36" at the approach end.
  const numGeo = new THREE.PlaneGeometry(17, 22);
  numGeo.rotateX(-Math.PI / 2);
  numGeo.rotateY(Math.PI);
  const numMat = new THREE.MeshStandardMaterial({
    map: makeRunwayNumberTexture('36'), transparent: true, roughness: 0.68, metalness: 0.02,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
  });
  const num = new THREE.Mesh(numGeo, numMat);
  num.position.set(RX, Y + 0.055, z0 + 116);
  group.add(num);

  // ---------------- lights ----------------
  const glowTex = makeGlowTexture();
  const bulbs = [];
  const glowPts = [];
  const glowCols = [];
  const addGlow = (x, y, z, r, g, b) => { glowPts.push(x, y, z); glowCols.push(r, g, b); };
  const addBulb = (x, y, z, color) => bulbs.push({ x, y, z, color });

  // Edge lights every 29 m.
  const edgeCount = 24;
  for (let i = 0; i <= edgeCount; i++) {
    const z = z0 + (i / edgeCount) * LEN;
    for (const s of [-1, 1]) {
      const x = RX + s * (RW / 2 + 1.6);
      addBulb(x, 6.78, z, 0xffe6b8);
      addGlow(x, 6.82, z, 1.0, 0.78, 0.44);
    }
  }
  // Green threshold bar and red runway end bar.
  for (let k = 0; k < 9; k++) {
    const x = RX - (RW / 2 - 3) + k * ((RW - 6) / 8);
    addBulb(x, 6.7, z0 - 2, 0x54ff9a);
    addGlow(x, 6.76, z0 - 2, 0.25, 1.0, 0.52);
    addBulb(x, 6.7, z1 + 2, 0xff4c3a);
    addGlow(x, 6.76, z1 + 2, 1.0, 0.18, 0.10);
  }
  // PAPI: two red, two white left of the strip.
  for (let k = 0; k < 4; k++) {
    const x = RX - (RW / 2 + 9.5), z = z0 + 214 + k * 13;
    const red = k < 2;
    addBulb(x, 7.6, z, red ? 0xff3a2c : 0xfff4dc);
    addGlow(x, 7.7, z, red ? 1.0 : 1.0, red ? 0.16 : 0.94, red ? 0.08 : 0.80);
  }
  // Hangar doorway glow.
  addGlow(67.5, 11.5, 6195, 1.0, 0.62, 0.28);
  addGlow(67.5, 9.0, 6184, 0.9, 0.52, 0.22);
  addGlow(67.5, 9.0, 6206, 0.9, 0.52, 0.22);

  const bulbGeo = new THREE.SphereGeometry(0.36, 8, 6);
  const bulbMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbs.length);
  const col = new THREE.Color();
  bulbs.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bulbMesh.setMatrixAt(i, dummy.matrix);
    bulbMesh.setColorAt(i, col.setHex(b.color));
  });
  bulbMesh.instanceMatrix.needsUpdate = true;
  if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;
  group.add(bulbMesh);

  const glowGeo = new THREE.BufferGeometry();
  glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(glowPts, 3));
  glowGeo.setAttribute('color', new THREE.Float32BufferAttribute(glowCols, 3));
  const glowMat = new THREE.PointsMaterial({
    map: glowTex, size: 8.5, sizeAttenuation: true, transparent: true, opacity: 0.95,
    vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const glowPoints = new THREE.Points(glowGeo, glowMat);
  glowPoints.frustumCulled = false;
  group.add(glowPoints);

  // Chasing approach lighting system on the spit before the threshold.
  const appPos = [], appCol = [], appRow = [];
  for (let row = 0; row < 8; row++) {
    const z = z0 - 300 + row * 40;
    const xs = row % 2 === 1 ? [-22, -11, 0, 11, 22] : [-11, 0, 11];
    for (const dx of xs) {
      appPos.push(RX + dx, 6.72, z);
      const bright = dx === 0 ? 1.0 : 0.82;
      appCol.push(0.58 * bright, 1.0 * bright, 0.74 * bright);
      appRow.push(row);
    }
  }
  const appGeo = new THREE.BufferGeometry();
  appGeo.setAttribute('position', new THREE.Float32BufferAttribute(appPos, 3));
  appGeo.setAttribute('color', new THREE.Float32BufferAttribute(appCol, 3));
  const appMat = new THREE.PointsMaterial({
    map: glowTex, size: 12.5, sizeAttenuation: true, transparent: true, opacity: 1.0,
    vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const appPoints = new THREE.Points(appGeo, appMat);
  appPoints.frustumCulled = false;
  group.add(appPoints);
  const appBase = new Float32Array(appCol);

  // ---------------- hangar, tower, windsock ----------------
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x4b5c63, roughness: 0.55, metalness: 0.38, envMapIntensity: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x66747a, roughness: 0.5, metalness: 0.45, envMapIntensity: 1.0, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x171d23, roughness: 0.8, metalness: 0.2 });
  const hx = 86, hz = 6195;
  const hangarBody = new THREE.Mesh(new THREE.BoxGeometry(34, 11, 26), hangarMat);
  hangarBody.position.set(hx, 6 + 5.5, hz);
  hangarBody.castShadow = true; hangarBody.receiveShadow = true;
  group.add(hangarBody);
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 34, 24, 1, false, 0, Math.PI), roofMat);
  arch.rotation.z = Math.PI / 2;
  arch.position.set(hx, 17, hz);
  arch.castShadow = true; arch.receiveShadow = true;
  group.add(arch);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(20, 9.5), darkMat);
  door.position.set(hx - 17.06, 10.75, hz);
  door.rotation.y = -Math.PI / 2;
  group.add(door);
  const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(16, 6.2), new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0.55, toneMapped: false }));
  doorGlow.position.set(hx - 17.1, 9.4, hz);
  doorGlow.rotation.y = -Math.PI / 2;
  group.add(doorGlow);

  const towerX = 72, towerZ = 6315;
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xd7d3c9, roughness: 0.7, metalness: 0.08 });
  const towerBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, 12, 5.2), towerMat);
  towerBase.position.set(towerX, 6 + 6, towerZ);
  towerBase.castShadow = true; towerBase.receiveShadow = true;
  group.add(towerBase);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.2, 7.4), new THREE.MeshStandardMaterial({ color: 0x1c3244, roughness: 0.12, metalness: 0.4, envMapIntensity: 1.6 }));
  cab.position.set(towerX, 18.6, towerZ);
  cab.castShadow = true;
  group.add(cab);
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.5, 8.4), darkMat);
  cabRoof.position.set(towerX, 20.45, towerZ);
  cabRoof.castShadow = true;
  group.add(cabRoof);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.2, 6), darkMat);
  mast.position.set(towerX, 22.7, towerZ);
  group.add(mast);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 8.5, 6), new THREE.MeshStandardMaterial({ color: 0xd8d8d2, roughness: 0.6, metalness: 0.3 }));
  pole.position.set(-42, 6 + 4.25, 6140);
  pole.castShadow = true;
  group.add(pole);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(0.62, 3.4, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xff7b2e, roughness: 0.7, metalness: 0.0, side: THREE.DoubleSide }));
  sock.rotation.z = Math.PI / 2 + 0.12;
  sock.position.set(-42 + 1.9, 14.1, 6140);
  group.add(sock);

  return {
    group,
    update(time) {
      const colors = appGeo.attributes.color.array;
      for (let i = 0; i < appRow.length; i++) {
        const row = appRow[i];
        const pulse = 0.22 + 0.78 * Math.pow(Math.max(0, Math.sin(time * 5.0 - row * 0.82)), 2.0);
        colors[i * 3] = appBase[i * 3] * pulse;
        colors[i * 3 + 1] = appBase[i * 3 + 1] * pulse;
        colors[i * 3 + 2] = appBase[i * 3 + 2] * pulse;
      }
      appGeo.attributes.color.needsUpdate = true;
      glowMat.opacity = 0.86 + 0.1 * Math.sin(time * 3.2);
    },
  };
}
