// Eight luminous golden gates threaded down the fjord, with halo sprites, number labels,
// orbiting beads, a passing flash and a burst of golden sparks.
import * as THREE from 'three';
import { TAU, RINGS, clamp, hash2 } from './config.js';
import { makeGlowTexture, makeRingNumberTexture } from './textures.js';

export function createRings(scene) {
  const glowTex = makeGlowTexture();
  const group = new THREE.Group();
  scene.add(group);

  const torusGeo = new THREE.TorusGeometry(16, 0.95, 18, 76);
  const innerGeo = new THREE.TorusGeometry(15.2, 0.16, 8, 76);
  const beadGeo = new THREE.SphereGeometry(0.52, 8, 6);
  const beadMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, toneMapped: false });
  const rings = [];

  for (let i = 0; i < RINGS.length; i++) {
    const r = RINGS[i];
    const g = new THREE.Group();
    g.position.set(r.x, r.y, r.z);

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffc24a, emissive: 0xff9b22, emissiveIntensity: 2.6,
      metalness: 0.82, roughness: 0.22, envMapIntensity: 1.5,
    });
    const torus = new THREE.Mesh(torusGeo, mat);
    torus.castShadow = true;
    g.add(torus);

    const inner = new THREE.Mesh(innerGeo, new THREE.MeshBasicMaterial({
      color: 0xffd98a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    }));
    g.add(inner);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTex, color: 0xffae3c, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(86, 86, 1);
    g.add(halo);

    const beads = new THREE.InstancedMesh(beadGeo, beadMat, 12);
    const dummy = new THREE.Object3D();
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      dummy.position.set(Math.cos(a) * 16.1, Math.sin(a) * 16.1, 0);
      dummy.updateMatrix();
      beads.setMatrixAt(k, dummy.matrix);
    }
    beads.instanceMatrix.needsUpdate = true;
    g.add(beads);

    const labelMat = new THREE.SpriteMaterial({
      map: makeRingNumberTexture(i + 1), transparent: true, depthWrite: false,
      depthTest: false, toneMapped: false, opacity: 0.95,
    });
    const label = new THREE.Sprite(labelMat);
    label.scale.set(10, 10, 1);
    label.position.set(0, 24.5, 0);
    label.renderOrder = 10;
    g.add(label);

    group.add(g);
    rings.push({ data: r, group: g, mat, inner, halo, haloMat, beads, label, labelMat, active: false });
  }

  // Passing flash + sparks.
  const flashMat = new THREE.SpriteMaterial({
    map: glowTex, color: 0xffd27a, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const flash = new THREE.Sprite(flashMat);
  flash.visible = false;
  flash.scale.set(60, 60, 1);
  group.add(flash);
  let flashT = 0;

  const MAX_P = 140;
  const pPos = new Float32Array(MAX_P * 3);
  const pCol = new Float32Array(MAX_P * 3);
  const parts = [];
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pMat = new THREE.PointsMaterial({
    map: glowTex, size: 7.5, sizeAttenuation: true, vertexColors: true, transparent: true,
    opacity: 1.0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  group.add(points);

  function setState(activeIndex, time = 0) {
    rings.forEach((rg, i) => {
      const done = rg.data.done;
      rg.group.visible = !done;
      rg.active = !done && i === activeIndex;
      rg.label.visible = rg.active;
      if (rg.active) {
        rg.mat.color.setHex(0xffc84f);
        rg.mat.emissive.setHex(0xffa52a);
        rg.mat.emissiveIntensity = 2.9;
        rg.haloMat.color.setHex(0xffb040);
        rg.haloMat.opacity = 0.46;
        rg.inner.material.color.setHex(0xffe09a);
        rg.inner.material.opacity = 0.9;
      } else {
        rg.mat.color.setHex(0xe0a43c);
        rg.mat.emissive.setHex(0xd07a18);
        rg.mat.emissiveIntensity = 0.7;
        rg.haloMat.color.setHex(0x63e0c4);
        rg.haloMat.opacity = 0.10;
        rg.inner.material.color.setHex(0x8ff5df);
        rg.inner.material.opacity = 0.35;
      }
    });
  }

  function burst(r) {
    flash.position.set(r.x, r.y, r.z);
    flash.visible = true;
    flashT = 0.0001;
    for (let k = 0; k < 64; k++) {
      const a = hash2(k, r.i * 7 + 3) * TAU;
      const rad = r.r * (0.8 + hash2(k, r.i + 11) * 0.35);
      const sp = 18 + hash2(k, r.i + 19) * 44;
      const life = 0.8 + hash2(k, r.i + 23) * 0.6;
      parts.push({
        x: r.x + Math.cos(a) * rad, y: r.y + Math.sin(a) * rad, z: r.z + (hash2(k, 5) - 0.5) * 8,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 10, vz: (hash2(k, 9) - 0.4) * 30,
        life, max: life, warm: hash2(k, 13),
      });
    }
    if (parts.length > MAX_P) parts.splice(0, parts.length - MAX_P);
  }

  function update(dt, time) {
    rings.forEach((rg, i) => {
      if (!rg.group.visible) return;
      const pulse = rg.active ? 1 + 0.025 * Math.sin(time * 4.2) : 1;
      rg.group.scale.setScalar(pulse);
      rg.beads.rotation.z = time * (rg.active ? 0.32 : 0.10) + i;
      if (rg.active) {
        rg.haloMat.opacity = 0.42 + 0.12 * Math.sin(time * 3.8);
        rg.labelMat.opacity = 0.82 + 0.18 * Math.sin(time * 5.2);
        rg.label.position.y = 24.5 + Math.sin(time * 2.4) * 0.7;
      }
    });

    if (flashT > 0) {
      flashT += dt;
      const k = clamp(1 - flashT / 0.75, 0, 1);
      flashMat.opacity = k * 0.9;
      const sc = 55 + (1 - k) * 90;
      flash.scale.set(sc, sc, 1);
      if (k <= 0) { flash.visible = false; flashT = 0; }
    }

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const drag = Math.max(0, 1 - dt * 1.25);
      p.vx *= drag; p.vy *= drag; p.vz *= drag;
      p.vy -= dt * 8;
    }
    const n = Math.min(parts.length, MAX_P);
    for (let i = 0; i < MAX_P; i++) {
      if (i < n) {
        const p = parts[i];
        const a = clamp(p.life / p.max, 0, 1);
        pPos[i * 3] = p.x; pPos[i * 3 + 1] = p.y; pPos[i * 3 + 2] = p.z;
        pCol[i * 3] = a; pCol[i * 3 + 1] = a * (0.62 + 0.28 * p.warm); pCol[i * 3 + 2] = a * (0.18 + 0.35 * p.warm);
      } else {
        pPos[i * 3] = 0; pPos[i * 3 + 1] = -1000; pPos[i * 3 + 2] = 0;
        pCol[i * 3] = pCol[i * 3 + 1] = pCol[i * 3 + 2] = 0;
      }
    }
    pGeo.setDrawRange(0, MAX_P);
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }

  setState(0, 0);
  return { group, rings, update, setState, burst };
}
