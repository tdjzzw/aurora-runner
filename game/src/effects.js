// Camera-facing vapor ribbons: tail contrail and wingtip vortices.
import * as THREE from 'three';

class Ribbon {
  constructor(scene, max, { color = 0xf4f7ff, opacity = 0.28, width = 0.55, grow = 1.6, life = 1.7 } = {}) {
    this.max = max;
    this.width = width;
    this.grow = grow;
    this.life = life;
    this.points = [];
    const pos = new Float32Array(max * 2 * 3);
    const alpha = new Float32Array(max * 2);
    const idx = new Uint16Array((max - 1) * 6);
    for (let i = 0; i < max - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx[i * 6] = a; idx[i * 6 + 1] = b; idx[i * 6 + 2] = c;
      idx[i * 6 + 3] = b; idx[i * 6 + 4] = d; idx[i * 6 + 5] = c;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo.setDrawRange(0, 0);
    this.pos = pos; this.alpha = alpha;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(uColor, vAlpha * uOpacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }
  push(x, y, z, a = 1) {
    this.points.push({ x, y, z, a });
    if (this.points.length > this.max) this.points.shift();
  }
  clear() { this.points.length = 0; this.geo.setDrawRange(0, 0); }
  update(dt, camera) {
    const pts = this.points;
    for (let i = pts.length - 1; i >= 0; i--) {
      pts[i].a -= dt / this.life;
      if (pts[i].a <= 0) pts.splice(i, 1);
    }
    // Drop points that have passed behind the camera so ribbons never stretch across the sky.
    const e = camera.matrixWorldInverse.elements;
    let first = 0;
    while (first < pts.length) {
      const p = pts[first];
      const vz = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14];
      if (vz < -3.0) break;
      first++;
    }
    const n = pts.length - first;
    if (n < 2) { this.geo.setDrawRange(0, 0); return; }
    const cam = camera.position;
    for (let i = 0; i < n; i++) {
      const p = pts[first + i];
      const prev = pts[first + Math.max(0, i - 1)], next = pts[first + Math.min(n - 1, i + 1)];
      let tx = next.x - prev.x, ty = next.y - prev.y, tz = next.z - prev.z;
      let vx = p.x - cam.x, vy = p.y - cam.y, vz = p.z - cam.z;
      // side = tangent x view
      let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx;
      const len = Math.hypot(sx, sy, sz) || 1;
      const w = this.width * (1 + (1 - p.a) * this.grow) * 0.5;
      sx = sx / len * w; sy = sy / len * w; sz = sz / len * w;
      const k = i * 6;
      this.pos[k] = p.x + sx; this.pos[k + 1] = p.y + sy; this.pos[k + 2] = p.z + sz;
      this.pos[k + 3] = p.x - sx; this.pos[k + 4] = p.y - sy; this.pos[k + 5] = p.z - sz;
      const al = Math.min(1, p.a * 1.35) * Math.min(1, i / 4 + 0.15);
      this.alpha[i * 2] = al; this.alpha[i * 2 + 1] = al;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.setDrawRange(0, (n - 1) * 6);
  }
}

export function createEffects(scene) {
  const contrail = new Ribbon(scene, 72, { color: 0xfff6ea, opacity: 0.32, width: 0.62, grow: 2.0, life: 1.8 });
  const vortexL = new Ribbon(scene, 52, { color: 0xd7ecff, opacity: 0.26, width: 0.16, grow: 0.9, life: 1.1 });
  const vortexR = new Ribbon(scene, 52, { color: 0xd7ecff, opacity: 0.26, width: 0.16, grow: 0.9, life: 1.1 });
  const tail = new THREE.Vector3(), tipL = new THREE.Vector3(), tipR = new THREE.Vector3();
  let lastX = 1e9, lastZ = 1e9;

  function localPoint(root, x, y, z, out) {
    out.set(x, y, z);
    root.localToWorld(out);
    return out;
  }

  return {
    update(dt, camera, plane, mode, time) {
      plane.root.updateMatrixWorld(true);
      localPoint(plane.root, 0, 0.32, -5.15, tail);
      localPoint(plane.root, 6.45, 0.42, -0.1, tipL);
      localPoint(plane.root, -6.45, 0.42, -0.1, tipR);
      const moving = mode === 'fly' || mode === 'title';
      if (moving) {
        const moved = Math.hypot(tail.x - lastX, tail.z - lastZ);
        if (moved > 0.35) {
          contrail.push(tail.x, tail.y, tail.z, 1);
          vortexL.push(tipL.x, tipL.y, tipL.z, 1);
          vortexR.push(tipR.x, tipR.y, tipR.z, 1);
          lastX = tail.x; lastZ = tail.z;
        }
      }
      contrail.update(dt, camera);
      vortexL.update(dt, camera);
      vortexR.update(dt, camera);
    },
    seed(plane, n = 64) {
      this.clear();
      const p = plane.root.position;
      const h = plane.root.rotation.y;
      const pitch = -plane.root.rotation.x;
      const roll = -plane.root.rotation.z;
      const sh = Math.sin(h), ch = Math.cos(h);
      for (let i = n; i >= 1; i--) {
        const d = i * 1.75;
        const bend = Math.sin(i * 0.13) * (1 + i * 0.04);
        const back = d;
        const x = p.x - sh * back + ch * bend;
        const z = p.z - ch * back - sh * bend;
        const y = p.y + Math.sin(pitch) * back * -1 + Math.sin(i * 0.28) * 0.35;
        const a = 0.06 + 0.9 * (1 - i / n);
        contrail.push(x, y + 0.3, z, a);
        for (const s of [1, -1]) {
          const vx = x + ch * s * 6.45 + sh * 0.1;
          const vz = z - sh * s * 6.45 + ch * 0.1;
          const vy = y + 0.42 - Math.sin(roll) * s * 6.45;
          (s > 0 ? vortexL : vortexR).push(vx, vy, vz, a * 0.9);
        }
      }
      lastX = p.x - sh * 5; lastZ = p.z - ch * 5;
    },
    clear() {
      contrail.clear(); vortexL.clear(); vortexR.clear();
      lastX = lastZ = 1e9;
    },
  };
}
