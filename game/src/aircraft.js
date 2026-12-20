// The mail plane: a hand-built vintage low-wing bush monoplane, assembled from lofted
// airfoils and smooth fuselage sections with PBR paint, chrome, glass and rubber.
import * as THREE from 'three';
import { TAU, clamp, lerp } from './config.js';
import {
  makeGlowTexture, makePropBlurTexture, makeRegistrationTexture, makeFinRoundelTexture,
} from './textures.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function paint(color, { metalness = 0.42, roughness = 0.3, clearcoat = 0.7 } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color, metalness, roughness, clearcoat, clearcoatRoughness: 0.12, envMapIntensity: 1.15,
  });
}

// Closed or partial elliptical loft along +Z (sections: {z, rx, ry, cy}).
function loftFuselage(sections, radial = 28, thetaStart = 0, thetaLength = TAU, inflate = 1) {
  const closed = Math.abs(thetaLength - TAU) < 1e-4;
  const ring = closed ? radial : radial + 1;
  const pos = [], idx = [];
  for (const s of sections) {
    for (let j = 0; j < ring; j++) {
      const a = thetaStart + thetaLength * (j / radial);
      pos.push(Math.cos(a) * s.rx * inflate, s.cy + Math.sin(a) * s.ry * inflate, s.z);
    }
  }
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const j2 = (j + 1) % ring;
      const a = i * ring + j, b = i * ring + j2, c = (i + 1) * ring + j, d = (i + 1) * ring + j2;
      if (!closed && j === radial - 1) continue;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// NACA-style cambered airfoil ring (points in local station frame).
function airfoilRing(st, N = 11) {
  const pts = [];
  const m = st.camber ?? 0.02, p = 0.4;
  const ytAt = (xc) => 5 * st.tr * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc ** 3 - 0.1015 * xc ** 4) * st.chord;
  const ycAt = (xc) => {
    const yc = xc < p ? (m / (p * p)) * (2 * p * xc - xc * xc) : (m / ((1 - p) ** 2)) * ((1 - 2 * p) + 2 * p * xc - xc * xc);
    return yc * st.chord;
  };
  const add = (xc, side) => {
    const yt = ytAt(xc), yc = ycAt(xc);
    const z = st.le - xc * st.chord;
    if (st.fin) {
      pts.push(st.xc + side * yt, st.y, z);
    } else {
      pts.push(st.x, st.y + yc + side * yt, z);
    }
  };
  for (let i = 0; i <= N; i++) add(0.5 * (1 - Math.cos(i / N * Math.PI)), 1);
  for (let i = N - 1; i >= 1; i--) add(0.5 * (1 - Math.cos(i / N * Math.PI)), -1);
  return pts;
}

// Lofted airfoil surface between two spans along X (wing / tailplane).
function wingSegment(sign, s0, s1, stationFn, material, { steps = 5, N = 11 } = {}) {
  const pos = [], idx = [];
  let M = 0;
  for (let k = 0; k <= steps; k++) {
    const span = lerp(s0, s1, k / steps);
    const st = stationFn(span);
    const ring = airfoilRing({ ...st, x: sign * span }, N);
    M = ring.length / 3;
    for (const v of ring) pos.push(v);
  }
  const rev = sign < 0;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < M; j++) {
      const j2 = (j + 1) % M;
      const a = i * M + j, b = i * M + j2, c = (i + 1) * M + j, d = (i + 1) * M + j2;
      if (rev) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Lofted vertical fin along Y (sections {y, le, te, thick, xc}).
function finSegment(y0, y1, fn, material, steps = 4, N = 10) {
  const pos = [], idx = [];
  let M = 0;
  for (let k = 0; k <= steps; k++) {
    const y = lerp(y0, y1, k / steps);
    const s = fn(y);
    const chord = s.le - s.te;
    const ring = airfoilRing({ fin: true, y, xc: 0, le: s.le, chord, tr: s.thick / chord, camber: 0, yBase: 0 }, N);
    M = ring.length / 3;
    for (const v of ring) pos.push(v);
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < M; j++) {
      const j2 = (j + 1) % M;
      const a = i * M + j, b = i * M + j2, c = (i + 1) * M + j, d = (i + 1) * M + j2;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinderBetween(a, b, r, material, radial = 10) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, radial), material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function interpSection(sections, z) {
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[i], b = sections[i + 1];
    if (z >= a.z && z <= b.z) {
      const t = (z - a.z) / (b.z - a.z);
      return { z, rx: lerp(a.rx, b.rx, t), ry: lerp(a.ry, b.ry, t), cy: lerp(a.cy, b.cy, t) };
    }
  }
  return sections[z < sections[0].z ? 0 : sections.length - 1];
}

// Thin strip following the upper surface of a wing at a chord fraction (hinge/panel seam).
function wingPanelLine(sign, span0, span1, chordFrac, stationFn, material) {
  const steps = 7, pos = [], idx = [];
  const p = 0.4;
  for (let k = 0; k <= steps; k++) {
    const span = lerp(span0, span1, k / steps);
    const st = stationFn(span);
    const m = st.camber ?? 0.02;
    for (const side of [-1, 1]) {
      const xc = chordFrac + side * 0.007;
      const yt = 5 * st.tr * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc ** 3 - 0.1015 * xc ** 4) * st.chord;
      const yc = (xc < p ? (m / (p * p)) * (2 * p * xc - xc * xc) : (m / ((1 - p) ** 2)) * ((1 - 2 * p) + 2 * p * xc - xc * xc)) * st.chord;
      pos.push(sign * span, st.y + yc + yt + 0.012, st.le - xc * st.chord);
    }
  }
  for (let k = 0; k < steps; k++) {
    const a = k * 2, b = a + 1, c = a + 2, d = a + 3;
    if (sign > 0) idx.push(a, b, c, b, d, c);
    else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}

export function createAircraft() {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const model = new THREE.Group();
  root.add(model);

  const cream = paint(0xf1e7d2, { metalness: 0.28, roughness: 0.32, clearcoat: 0.8 });
  const teal = paint(0x147b85, { metalness: 0.32, roughness: 0.34, clearcoat: 0.85 });
  const red = paint(0xc43a30, { metalness: 0.32, roughness: 0.32, clearcoat: 0.8 });
  const gunmetal = paint(0x23282f, { metalness: 0.85, roughness: 0.32, clearcoat: 0.3 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc4ccd5, metalness: 1.0, roughness: 0.17, envMapIntensity: 1.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x5f666e, metalness: 0.95, roughness: 0.34 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x121316, metalness: 0.0, roughness: 0.93 });
  const darkInterior = new THREE.MeshStandardMaterial({ color: 0x101318, metalness: 0.1, roughness: 0.85 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x4a2f22, metalness: 0.0, roughness: 0.8 });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a3d52, metalness: 0.0, roughness: 0.035, transparent: true, opacity: 0.52,
    clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false,
  });

  // ---------------- fuselage ----------------
  const fuseSections = [
    { z: -5.02, rx: 0.05, ry: 0.07, cy: 0.32 },
    { z: -4.66, rx: 0.19, ry: 0.24, cy: 0.29 },
    { z: -4.20, rx: 0.34, ry: 0.40, cy: 0.24 },
    { z: -3.40, rx: 0.52, ry: 0.58, cy: 0.17 },
    { z: -2.40, rx: 0.66, ry: 0.74, cy: 0.11 },
    { z: -1.30, rx: 0.76, ry: 0.86, cy: 0.07 },
    { z: -0.20, rx: 0.82, ry: 0.93, cy: 0.05 },
    { z: 0.90, rx: 0.82, ry: 0.93, cy: 0.04 },
    { z: 1.80, rx: 0.78, ry: 0.88, cy: 0.03 },
    { z: 2.50, rx: 0.71, ry: 0.79, cy: 0.02 },
    { z: 3.10, rx: 0.63, ry: 0.67, cy: 0.0 },
    { z: 3.55, rx: 0.54, ry: 0.56, cy: -0.02 },
    { z: 3.90, rx: 0.36, ry: 0.36, cy: -0.03 },
    { z: 4.08, rx: 0.10, ry: 0.10, cy: -0.03 },
  ];
  const fuselage = new THREE.Mesh(loftFuselage(fuseSections, 32), cream);
  fuselage.castShadow = true; fuselage.receiveShadow = true;
  model.add(fuselage);

  // Teal belly and red side cheatlines follow the fuselage curve.
  const belly = new THREE.Mesh(loftFuselage(fuseSections, 20, -2.45, 1.76, 1.012), new THREE.MeshPhysicalMaterial({
    color: 0x147b85, metalness: 0.3, roughness: 0.34, clearcoat: 0.8, envMapIntensity: 1.1, side: THREE.DoubleSide,
  }));
  belly.castShadow = true; belly.receiveShadow = true;
  model.add(belly);
  for (const [a0, a1] of [[-0.35, -0.25], [Math.PI + 0.25, Math.PI + 0.35]]) {
    const stripe = new THREE.Mesh(loftFuselage(fuseSections, 3, a0, a1 - a0, 1.02), new THREE.MeshStandardMaterial({
      color: 0xb33028, metalness: 0.35, roughness: 0.35, side: THREE.DoubleSide,
    }));
    stripe.castShadow = true;
    model.add(stripe);
  }
  // Panel seams around the fuselage.
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x62635f, metalness: 0.35, roughness: 0.62, side: THREE.DoubleSide });
  for (const z of [2.62, -0.58, -2.72, -3.92]) {
    const band = new THREE.Mesh(loftFuselage([interpSection(fuseSections, z), interpSection(fuseSections, z + 0.032)], 32, 0, TAU, 1.006), seamMat);
    model.add(band);
  }

  // Cowling, radial engine and chrome lip.
  const cowlSections = [
    { z: 3.48, rx: 0.54, ry: 0.56, cy: -0.02 },
    { z: 3.72, rx: 0.61, ry: 0.61, cy: -0.03 },
    { z: 4.05, rx: 0.61, ry: 0.61, cy: -0.03 },
    { z: 4.22, rx: 0.57, ry: 0.57, cy: -0.03 },
    { z: 4.31, rx: 0.49, ry: 0.49, cy: -0.03 },
    { z: 4.34, rx: 0.44, ry: 0.44, cy: -0.03 },
  ];
  const cowl = new THREE.Mesh(loftFuselage(cowlSections, 32), gunmetal);
  cowl.castShadow = true; cowl.receiveShadow = true;
  model.add(cowl);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.045, 10, 40), chrome);
  lip.position.set(0, -0.03, 4.335);
  lip.castShadow = true;
  model.add(lip);
  const engineBack = new THREE.Mesh(new THREE.CircleGeometry(0.44, 28), darkInterior);
  engineBack.position.set(0, -0.03, 4.33);
  model.add(engineBack);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.27, 8), steel);
    cyl.position.set(Math.cos(a) * 0.27, -0.03 + Math.sin(a) * 0.27, 4.365);
    cyl.rotation.z = a - Math.PI / 2;
    model.add(cyl);
  }
  const crank = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), steel);
  crank.position.set(0, -0.03, 4.39);
  model.add(crank);
  for (const s of [-1, 1]) {
    model.add(cylinderBetween(V3(s * 0.52, -0.25, 3.82), V3(s * 0.66, -0.35, 3.48), 0.045, gunmetal, 8));
  }

  // ---------------- wings ----------------
  const WING_ROOT = 0.5, WING_TIP = 6.45;
  const wingStation = (span) => {
    const t = clamp((span - WING_ROOT) / (WING_TIP - WING_ROOT), 0, 1);
    return {
      y: -0.14 + 0.52 * Math.pow(t, 1.05),
      le: lerp(1.35, 0.72, t),
      chord: lerp(2.55, 1.35, t),
      tr: lerp(0.135, 0.10, t),
      camber: 0.022,
    };
  };
  for (const sign of [-1, 1]) {
    model.add(wingSegment(sign, 0.5, 5.5, wingStation, teal, { steps: 6 }));
    model.add(wingSegment(sign, 5.5, 5.82, wingStation, red, { steps: 2 }));
    model.add(wingSegment(sign, 5.82, 6.45, wingStation, cream, { steps: 3 }));
    // Aileron and flap hinge lines on the upper wing surface.
    const lineMat = new THREE.MeshStandardMaterial({ color: 0x0a3c43, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide });
    model.add(wingPanelLine(sign, 2.55, 5.42, 0.72, wingStation, lineMat));
    model.add(wingPanelLine(sign, 0.66, 2.32, 0.72, wingStation, lineMat));
    const tip = wingStation(WING_TIP);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), cream);
    cap.scale.set(0.075, 0.11, 0.67);
    cap.position.set(sign * 6.46, tip.y + 0.01, tip.le - tip.chord * 0.5);
    cap.castShadow = true;
    model.add(cap);
    // Wing root fairing.
    const fillet = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), teal);
    fillet.scale.set(0.55, 0.20, 1.25);
    fillet.position.set(sign * 0.78, -0.03, 0.12);
    fillet.castShadow = true;
    model.add(fillet);
  }

  // ---------------- tailplane ----------------
  const TAIL_ROOT = 0.22, TAIL_TIP = 2.45;
  const tailStation = (span) => {
    const t = clamp((span - TAIL_ROOT) / (TAIL_TIP - TAIL_ROOT), 0, 1);
    return {
      y: 0.25 + 0.11 * t,
      le: lerp(-3.42, -4.08, t),
      chord: lerp(1.3, 0.7, t),
      tr: lerp(0.11, 0.08, t),
      camber: 0.01,
    };
  };
  for (const sign of [-1, 1]) {
    model.add(wingSegment(sign, 0.22, 2.08, tailStation, teal, { steps: 4, N: 9 }));
    model.add(wingSegment(sign, 2.08, 2.45, tailStation, cream, { steps: 2, N: 9 }));
  }

  // ---------------- vertical fin ----------------
  const finFn = (y) => {
    const t = clamp((y - 0.55) / (2.45 - 0.55), 0, 1);
    return {
      le: lerp(-3.35, -4.52, t) - 0.10 * Math.sin(t * Math.PI),
      te: lerp(-4.85, -5.15, t),
      thick: lerp(0.19, 0.08, t),
    };
  };
  model.add(finSegment(0.55, 1.15, finFn, red, 3));
  model.add(finSegment(1.15, 1.42, finFn, cream, 2));
  model.add(finSegment(1.42, 2.45, finFn, red, 4));

  // Roundel "A" badge on both sides of the fin.
  const roundelTex = makeFinRoundelTexture();
  const roundelMat = new THREE.MeshStandardMaterial({ map: roundelTex, transparent: true, roughness: 0.4, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [-1, 1]) {
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.215, 32), roundelMat);
    badge.position.set(s * 0.085, 1.84, -4.62);
    badge.rotation.y = s * Math.PI / 2;
    model.add(badge);
  }

  // ---------------- canopy & cockpit ----------------
  const interior = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.42, 1.5), darkInterior);
  interior.position.set(0, 0.76, 0.9);
  model.add(interior);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.16), leather);
  seat.position.set(0, 0.98, 0.52);
  seat.rotation.x = -0.12;
  model.add(seat);
  const pilotHead = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 10), leather);
  pilotHead.position.set(0, 1.05, 0.96);
  model.add(pilotHead);
  const pilotBody = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.3), new THREE.MeshStandardMaterial({ color: 0x2d3c48, roughness: 0.85 }));
  pilotBody.position.set(0, 0.9, 0.94);
  model.add(pilotBody);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20, 0, TAU, 0, Math.PI * 0.57), glassMat);
  canopy.scale.set(0.58, 0.65, 1.18);
  canopy.position.set(0, 0.72, 0.85);
  canopy.renderOrder = 5;
  model.add(canopy);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.032, 8, 48), gunmetal);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.578, 1.165, 1.0);
  rim.position.set(0, 0.80, 0.85);
  rim.castShadow = true;
  model.add(rim);
  // Canopy bow + windscreen frame.
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.585, 0.026, 8, 28, Math.PI), gunmetal);
  bow.position.set(0, 0.80, 0.98);
  bow.castShadow = true;
  model.add(bow);
  const frontFrame = new THREE.Mesh(new THREE.TorusGeometry(0.585, 0.026, 8, 28, Math.PI), gunmetal);
  frontFrame.position.set(0, 0.80, 1.56);
  frontFrame.rotation.y = 0.0;
  frontFrame.scale.set(1, 1, 0.82);
  frontFrame.castShadow = true;
  model.add(frontFrame);

  // Registration on both flanks.
  const regTex = makeRegistrationTexture('LN-AR8');
  const regMat = new THREE.MeshStandardMaterial({ map: regTex, transparent: true, roughness: 0.55, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.225), regMat);
    decal.position.set(s * 0.735, 0.20, -1.85);
    decal.rotation.y = s * Math.PI / 2;
    model.add(decal);
  }

  // ---------------- propeller ----------------
  const propSpin = new THREE.Group();
  propSpin.position.set(0, -0.03, 4.47);
  model.add(propSpin);

  const spinnerMat = paint(0xc43a30, { metalness: 0.42, roughness: 0.22, clearcoat: 0.9 });
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.215, 0.6, 24), spinnerMat);
  spinner.rotation.x = Math.PI / 2;
  spinner.position.set(0, -0.03, 4.63);
  spinner.castShadow = true;
  model.add(spinner);

  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x24262a, metalness: 0.55, roughness: 0.38 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xe6b93c, metalness: 0.25, roughness: 0.4 });
  for (let k = 0; k < 3; k++) {
    const pivot = new THREE.Group();
    pivot.rotation.z = (k / 3) * TAU;
    const bladeGeo = new THREE.BoxGeometry(0.17, 1.36, 0.04);
    bladeGeo.translate(0, 0.82, 0);
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.rotation.y = 0.58;
    blade.castShadow = true;
    pivot.add(blade);
    const tipGeo = new THREE.BoxGeometry(0.175, 0.17, 0.044);
    tipGeo.translate(0, 1.43, 0);
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.rotation.y = 0.58;
    pivot.add(tip);
    propSpin.add(pivot);
  }
  const blurTex = makePropBlurTexture();
  const blurMat = new THREE.MeshBasicMaterial({ map: blurTex, transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const blur = new THREE.Mesh(new THREE.CircleGeometry(1.55, 48), blurMat);
  blur.position.set(0, -0.03, 4.44);
  blur.renderOrder = 4;
  model.add(blur);

  // ---------------- landing gear ----------------
  for (const s of [-1, 1]) {
    model.add(cylinderBetween(V3(s * 0.95, -0.3, 0.5), V3(s * 1.63, -1.12, 0.86), 0.058, chrome, 10));
    model.add(cylinderBetween(V3(s * 0.5, -0.48, 1.25), V3(s * 1.6, -1.05, 0.9), 0.045, steel, 8));
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.14, 12, 28), rubber);
    tire.rotation.y = Math.PI / 2;
    tire.position.set(s * 1.69, -1.36, 0.9);
    tire.castShadow = true;
    model.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.25, 16), chrome);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(s * 1.69, -1.36, 0.9);
    hub.castShadow = true;
    model.add(hub);
    const pant = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), teal);
    pant.scale.set(0.205, 0.43, 0.72);
    pant.position.set(s * 1.69, -1.17, 0.88);
    pant.castShadow = true;
    model.add(pant);
  }
  // Tail wheel.
  model.add(cylinderBetween(V3(0, -0.02, -4.2), V3(0, -1.2, -4.45), 0.05, steel, 8));
  const tailTire = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.075, 10, 22), rubber);
  tailTire.rotation.y = Math.PI / 2;
  tailTire.position.set(0, -1.28, -4.45);
  tailTire.castShadow = true;
  model.add(tailTire);
  const tailHub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.15, 12), chrome);
  tailHub.rotation.z = Math.PI / 2;
  tailHub.position.set(0, -1.28, -4.45);
  model.add(tailHub);

  // Small extras: pitot tube, antenna mast, wing walk strips, landing lamp.
  model.add(cylinderBetween(V3(-4.2, 0.16, 0.55), V3(-4.2, 0.16, 1.15), 0.018, chrome, 6));
  const mast = cylinderBetween(V3(0, 0.95, -0.2), V3(0, 1.36, -0.34), 0.02, gunmetal, 6);
  model.add(mast);
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1b1e24, transparent: true, opacity: 0.75 });
  const wirePts = [V3(0, 1.36, -0.34), V3(0, 2.28, -4.75)];
  model.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wirePts), wireMat));
  for (const s of [-1, 1]) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.012, 1.2), gunmetal);
    walk.position.set(s * 0.95, 0.015, 0.15);
    model.add(walk);
  }
  const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.12, 20), new THREE.MeshBasicMaterial({ color: 0xfff2cc, toneMapped: false }));
  lamp.position.set(-3.2, 0.10, 1.055);
  model.add(lamp);

  // ---------------- lights ----------------
  const glowTex = makeGlowTexture();
  const makeGlow = (color, size, x, y, z) => {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false,
    }));
    spr.scale.setScalar(size);
    spr.position.set(x, y, z);
    model.add(spr);
    return spr;
  };
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30, toneMapped: false }));
  navL.position.set(6.47, 0.44, 0.02);
  model.add(navL);
  const glowL = makeGlow(0xff3b30, 0.95, 6.47, 0.44, 0.02);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color: 0x35ff86, toneMapped: false }));
  navR.position.set(-6.47, 0.44, 0.02);
  model.add(navR);
  const glowR = makeGlow(0x35ff86, 0.95, -6.47, 0.44, 0.02);
  const tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  tailLight.position.set(0, 0.34, -5.08);
  model.add(tailLight);
  const tailGlow = makeGlow(0xffffff, 1.1, 0, 0.34, -5.08);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3a2e, toneMapped: false }));
  beacon.position.set(0, 2.47, -4.86);
  model.add(beacon);
  const beaconGlow = makeGlow(0xff3a2e, 0.85, 0, 2.47, -4.86);
  const landingGlow = makeGlow(0xffe2a8, 1.15, -3.2, 0.10, 1.08);

  // ---------------- runtime ----------------
  const api = {
    root,
    setPose(pos, heading, pitch, roll) {
      root.position.set(pos.x, pos.y, pos.z);
      root.rotation.set(-pitch, heading, -roll);
    },
    update(dt, time, throttle, speed) {
      const spin = 46 + throttle * 78 + clamp((speed - 50) * 0.3, 0, 18);
      propSpin.rotation.z += dt * spin;
      blur.rotation.z -= dt * 2.2;
      blurMat.opacity = 0.42 + 0.3 * clamp(throttle, 0, 1);
      const strobe = (time % 1.25) < 0.09;
      tailLight.visible = strobe;
      tailGlow.visible = strobe;
      const beaconPulse = 0.55 + 0.45 * Math.sin(time * 4.2);
      beaconGlow.material.opacity = 0.45 + 0.45 * beaconPulse;
      glowL.material.opacity = 0.72 + 0.16 * Math.sin(time * 2.3);
      glowR.material.opacity = 0.72 + 0.16 * Math.sin(time * 2.3 + 0.7);
      landingGlow.material.opacity = 0.65 + 0.1 * Math.sin(time * 7.0);
    },
  };
  return api;
}
