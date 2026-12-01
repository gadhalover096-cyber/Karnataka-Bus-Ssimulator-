import * as THREE from 'three';

export type TrackDisposable = <T extends { dispose: () => void }>(item: T) => T;

export interface SculptedWheelOptions {
  outerSign: 1 | -1;
  radius: number;
  width: number;
  rimRadius: number;
  dual?: boolean;
  tireMat: THREE.Material;
  sidewallMat: THREE.Material;
  rimMat: THREE.Material;
  darkMat: THREE.Material;
  chromeMat: THREE.Material;
  caliperMat?: THREE.Material;
  lugCount?: number;
  includeBrakeCaliper?: boolean;
  track: TrackDisposable;
}

/**
 * Builds a sculpted radial tire + deep-dish ventilated wheel rim + lug nuts + brake assembly.
 * Spin around X-axis rotates the wheel forward/backward identically on left and right sides.
 */
export function buildSculptedHighwayWheel(opts: SculptedWheelOptions): {
  spinGroup: THREE.Group;
  caliperMount?: THREE.Group;
} {
  const {
    outerSign,
    radius,
    width,
    rimRadius,
    dual = false,
    tireMat,
    sidewallMat,
    rimMat,
    darkMat,
    chromeMat,
    caliperMat,
    lugCount = 8,
    includeBrakeCaliper = false,
    track,
  } = opts;

  const spinGroup = new THREE.Group();
  const faceGroup = new THREE.Group();
  // Flip visual orientation for left side so deep-dish hub always faces outward
  if (outerSign < 0) {
    faceGroup.rotation.y = Math.PI;
  }
  spinGroup.add(faceGroup);

  const hw = width * 0.5;
  const shoulderR = radius - 0.032;
  const bulgeX = hw + 0.018;

  // 1. Sculpted Lathe Rubber Tire Carcass (rounded crown + bulging sidewalls)
  const tirePts: THREE.Vector2[] = [];
  if (dual) {
    // Twin rear tires separated by subtle central groove gap
    const gap = 0.022;
    const singleHalf = (hw - gap) * 0.5;
    // Inner tire
    tirePts.push(new THREE.Vector2(rimRadius * 0.96, -hw));
    tirePts.push(new THREE.Vector2(rimRadius + (radius - rimRadius) * 0.55, -bulgeX));
    tirePts.push(new THREE.Vector2(shoulderR, -hw + 0.03));
    tirePts.push(new THREE.Vector2(radius, -hw + 0.055));
    tirePts.push(new THREE.Vector2(radius, -gap - 0.035));
    tirePts.push(new THREE.Vector2(shoulderR, -gap - 0.01));
    tirePts.push(new THREE.Vector2(rimRadius * 0.98, -gap));
    // Bridge to outer tire
    tirePts.push(new THREE.Vector2(rimRadius * 0.98, gap));
    tirePts.push(new THREE.Vector2(shoulderR, gap + 0.01));
    tirePts.push(new THREE.Vector2(radius, gap + 0.035));
    tirePts.push(new THREE.Vector2(radius, hw - 0.055));
    tirePts.push(new THREE.Vector2(shoulderR, hw - 0.03));
    tirePts.push(new THREE.Vector2(rimRadius + (radius - rimRadius) * 0.55, bulgeX));
    tirePts.push(new THREE.Vector2(rimRadius * 0.96, hw));
    void singleHalf;
  } else {
    tirePts.push(new THREE.Vector2(rimRadius * 0.95, -hw));
    tirePts.push(new THREE.Vector2(rimRadius + (radius - rimRadius) * 0.52, -bulgeX));
    tirePts.push(new THREE.Vector2(shoulderR, -hw + 0.025));
    tirePts.push(new THREE.Vector2(radius, -hw + 0.055));
    tirePts.push(new THREE.Vector2(radius, hw - 0.055));
    tirePts.push(new THREE.Vector2(shoulderR, hw - 0.025));
    tirePts.push(new THREE.Vector2(rimRadius + (radius - rimRadius) * 0.52, bulgeX));
    tirePts.push(new THREE.Vector2(rimRadius * 0.95, hw));
  }

  const tireGeo = track(new THREE.LatheGeometry(tirePts, 28));
  tireGeo.rotateZ(-Math.PI / 2);
  const tireMesh = new THREE.Mesh(tireGeo, tireMat);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  faceGroup.add(tireMesh);

  // Clean rubber sidewall shoulder ring highlight for tread contrast
  const swRingGeo = track(
    new THREE.TorusGeometry(rimRadius + (radius - rimRadius) * 0.58, 0.022, 8, 26)
  );
  swRingGeo.rotateY(Math.PI / 2);
  const swOuter = new THREE.Mesh(swRingGeo, sidewallMat);
  swOuter.position.x = hw + 0.008;
  faceGroup.add(swOuter);

  // 2. Deep-Dish Sculpted Wheel Rim Shell (Lathe profile along +X outward face)
  const rimPts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, hw * 0.35),
    new THREE.Vector2(rimRadius * 0.34, hw * 0.35),
    new THREE.Vector2(rimRadius * 0.38, hw * 0.18),
    new THREE.Vector2(rimRadius * 0.72, dual ? -hw * 0.08 : hw * 0.32),
    new THREE.Vector2(rimRadius * 0.93, hw * 0.88),
    new THREE.Vector2(rimRadius * 0.98, hw * 0.96),
    new THREE.Vector2(rimRadius * 0.98, -hw * 0.85),
  ];
  const rimGeo = track(new THREE.LatheGeometry(rimPts, 24));
  rimGeo.rotateZ(-Math.PI / 2);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  faceGroup.add(rimMesh);

  // Inner dark brake drum / rotor disc
  const drumGeo = track(new THREE.CylinderGeometry(rimRadius * 0.78, rimRadius * 0.78, width * 0.45, 20));
  drumGeo.rotateZ(Math.PI / 2);
  const drum = new THREE.Mesh(drumGeo, darkMat);
  drum.position.x = -hw * 0.25;
  faceGroup.add(drum);

  // Raised axle flange cap
  const axleCapX = dual ? hw * 0.36 : hw * 0.42;
  const axleGeo = track(new THREE.CylinderGeometry(rimRadius * 0.26, rimRadius * 0.31, 0.09, 16));
  axleGeo.rotateZ(-Math.PI / 2);
  const axleCap = new THREE.Mesh(axleGeo, darkMat);
  axleCap.position.x = axleCapX;
  faceGroup.add(axleCap);

  // Bolt Ring + Ventilated Rim Pockets (Instanced for zero drawcall overhead)
  const lugGeo = track(new THREE.CylinderGeometry(0.017, 0.017, 0.05, 6));
  lugGeo.rotateZ(-Math.PI / 2);
  const lugInst = track(new THREE.InstancedMesh(lugGeo, chromeMat, lugCount));
  const ventGeo = track(new THREE.BoxGeometry(0.03, 0.036, 0.044));
  const ventInst = track(new THREE.InstancedMesh(ventGeo, darkMat, lugCount));
  const dummy = new THREE.Object3D();
  const lugRad = rimRadius * 0.56;
  const ventRad = rimRadius * 0.78;
  const lugX = dual ? hw * 0.16 : hw * 0.44;
  const ventX = dual ? hw * 0.42 : hw * 0.62;

  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    dummy.position.set(lugX, Math.cos(a) * lugRad, Math.sin(a) * lugRad);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    lugInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(ventX, Math.cos(a + 0.2) * ventRad, Math.sin(a + 0.2) * ventRad);
    dummy.rotation.set(a + 0.2, 0, 0);
    dummy.updateMatrix();
    ventInst.setMatrixAt(i, dummy.matrix);
  }
  lugInst.instanceMatrix.needsUpdate = true;
  ventInst.instanceMatrix.needsUpdate = true;
  faceGroup.add(lugInst, ventInst);

  let caliperMount: THREE.Group | undefined;
  if (includeBrakeCaliper && caliperMat) {
    caliperMount = new THREE.Group();
    const cal = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.08, rimRadius * 0.42, rimRadius * 0.34)),
      caliperMat
    );
    cal.position.set(outerSign * (hw * 0.15), rimRadius * 0.52, -rimRadius * 0.35);
    caliperMount.add(cal);
  }

  return { spinGroup, caliperMount };
}

/**
 * Builds an authentic oversized Indian agricultural tractor wheel with 3D physical V-chevron
 * tread cleats, deep dished weighted steel rim, and planetary center hub.
 */
export function buildSculptedAgTractorWheel(opts: {
  outerSign: 1 | -1;
  radius: number;
  width: number;
  isRear: boolean;
  tireMat: THREE.Material;
  lugMat: THREE.Material;
  rimMat: THREE.Material;
  hubMat: THREE.Material;
  boltMat: THREE.Material;
  track: TrackDisposable;
}): THREE.Group {
  const { outerSign, radius, width, isRear, tireMat, lugMat, rimMat, hubMat, boltMat, track } = opts;
  const spinGroup = new THREE.Group();
  const faceGroup = new THREE.Group();
  if (outerSign < 0) {
    faceGroup.rotation.y = Math.PI;
  }
  spinGroup.add(faceGroup);

  const hw = width * 0.5;
  const rimR = radius * (isRear ? 0.54 : 0.56);
  const baseCarcassR = isRear ? radius - 0.036 : radius;

  // Rounded tractor tire carcass via LatheGeometry
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimR * 0.96, -hw * 0.88),
    new THREE.Vector2(rimR + (baseCarcassR - rimR) * 0.54, -hw - 0.025),
    new THREE.Vector2(baseCarcassR - 0.03, -hw * 0.88),
    new THREE.Vector2(baseCarcassR, -hw * 0.72),
    new THREE.Vector2(baseCarcassR, hw * 0.72),
    new THREE.Vector2(baseCarcassR - 0.03, hw * 0.88),
    new THREE.Vector2(rimR + (baseCarcassR - rimR) * 0.54, hw + 0.025),
    new THREE.Vector2(rimR * 0.96, hw * 0.88),
  ];
  const tireGeo = track(new THREE.LatheGeometry(pts, 28));
  tireGeo.rotateZ(-Math.PI / 2);
  const carcass = new THREE.Mesh(tireGeo, tireMat);
  carcass.castShadow = true;
  carcass.receiveShadow = true;
  faceGroup.add(carcass);

  if (isRear) {
    // 20 Pairs (40 cleats) of physical 3D V-chevron agricultural tread lugs around circumference
    const pairs = 20;
    const lugGeo = track(new THREE.BoxGeometry(width * 0.44, 0.044, 0.062));
    const lugInst = track(new THREE.InstancedMesh(lugGeo, lugMat, pairs * 2));
    const dummy = new THREE.Object3D();
    const lugR = baseCarcassR + 0.018;

    let idx = 0;
    for (let i = 0; i < pairs; i++) {
      const theta = (i / pairs) * Math.PI * 2;
      // Left angled chevron bar
      dummy.position.set(-hw * 0.46, Math.cos(theta) * lugR, Math.sin(theta) * lugR);
      dummy.rotation.set(theta, 0.42, 0);
      dummy.updateMatrix();
      lugInst.setMatrixAt(idx++, dummy.matrix);

      // Staggered right angled chevron bar
      const thetaR = theta + Math.PI / pairs;
      dummy.position.set(hw * 0.46, Math.cos(thetaR) * lugR, Math.sin(thetaR) * lugR);
      dummy.rotation.set(thetaR, -0.42, 0);
      dummy.updateMatrix();
      lugInst.setMatrixAt(idx++, dummy.matrix);
    }
    lugInst.instanceMatrix.needsUpdate = true;
    lugInst.castShadow = true;
    faceGroup.add(lugInst);
  } else {
    // Front 3-ribbed steering tire circumferential rubber ribs
    const ribGeo = track(new THREE.TorusGeometry(radius - 0.012, 0.016, 6, 26));
    ribGeo.rotateY(Math.PI / 2);
    [-hw * 0.48, 0, hw * 0.48].forEach((rx) => {
      const rib = new THREE.Mesh(ribGeo, lugMat);
      rib.position.x = rx;
      faceGroup.add(rib);
    });
  }

  // Weighted concave agricultural steel wheel dish
  const rimPts: THREE.Vector2[] = [
    new THREE.Vector2(0.02, -hw * 0.1),
    new THREE.Vector2(rimR * 0.35, hw * 0.25),
    new THREE.Vector2(rimR * 0.45, -hw * 0.05),
    new THREE.Vector2(rimR * 0.85, hw * 0.34),
    new THREE.Vector2(rimR * 0.98, hw * 0.86),
    new THREE.Vector2(rimR * 0.98, -hw * 0.84),
  ];
  const rimGeo = track(new THREE.LatheGeometry(rimPts, 24));
  rimGeo.rotateZ(-Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  faceGroup.add(rim);

  // Heavy cast wheel weight ring on rear tractor rims
  if (isRear) {
    const weightRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(rimR * 0.68, 0.045, 8, 22)).rotateY(Math.PI / 2),
      hubMat
    );
    weightRing.position.x = hw * 0.34;
    faceGroup.add(weightRing);
  }

  // Center planetary axle hub + 6/8 mounting bolts
  const hubCap = new THREE.Mesh(
    track(new THREE.CylinderGeometry(rimR * 0.28, rimR * 0.34, width * 0.42, 14)).rotateZ(-Math.PI / 2),
    hubMat
  );
  hubCap.position.x = hw * 0.28;
  faceGroup.add(hubCap);

  const boltCount = isRear ? 8 : 6;
  const boltGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.045, 6)).rotateZ(-Math.PI / 2);
  const boltInst = track(new THREE.InstancedMesh(boltGeo, boltMat, boltCount));
  const dummy = new THREE.Object3D();
  const bRad = rimR * 0.48;
  for (let i = 0; i < boltCount; i++) {
    const a = (i / boltCount) * Math.PI * 2;
    dummy.position.set(hw * 0.28, Math.cos(a) * bRad, Math.sin(a) * bRad);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    boltInst.setMatrixAt(i, dummy.matrix);
  }
  boltInst.instanceMatrix.needsUpdate = true;
  faceGroup.add(boltInst);

  return spinGroup;
}

/**
 * Builds an authentic 4-chord triangulated aluminum box truss section along +Y axis.
 */
export function buildAluminumBoxTruss(
  length: number,
  sectionWidth: number,
  mat: THREE.Material,
  track: TrackDisposable
): THREE.Group {
  const g = new THREE.Group();
  const hw = sectionWidth * 0.5;
  const chordGeo = track(new THREE.CylinderGeometry(0.021, 0.021, length, 8));

  // 4 Corner Chords
  const corners: [number, number][] = [
    [-hw, -hw],
    [hw, -hw],
    [hw, hw],
    [-hw, hw],
  ];
  corners.forEach(([cx, cz]) => {
    const c = new THREE.Mesh(chordGeo, mat);
    c.position.set(cx, 0, cz);
    c.castShadow = true;
    g.add(c);
  });

  // Instanced Zig-Zag Diagonal Lacing Struts across all 4 faces
  const bays = Math.max(3, Math.round(length / (sectionWidth * 1.15)));
  const bayH = length / bays;
  const diagLen = Math.hypot(sectionWidth, bayH);
  const diagAngle = Math.atan2(sectionWidth, bayH);
  const strutGeo = track(new THREE.CylinderGeometry(0.011, 0.011, diagLen, 6));
  const inst = track(new THREE.InstancedMesh(strutGeo, mat, bays * 4));
  const dummy = new THREE.Object3D();

  let idx = 0;
  for (let b = 0; b < bays; b++) {
    const yMid = -length * 0.5 + (b + 0.5) * bayH;
    const flip = b % 2 === 0 ? 1 : -1;

    // Front (+Z) & Back (-Z) face diagonals
    for (const zSide of [-hw, hw]) {
      dummy.position.set(0, yMid, zSide);
      dummy.rotation.set(0, 0, flip * diagAngle);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }

    // Left (-X) & Right (+X) face diagonals
    for (const xSide of [-hw, hw]) {
      dummy.position.set(xSide, yMid, 0);
      dummy.rotation.set(flip * diagAngle, 0, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  g.add(inst);

  // End mounting flange plates
  const plateGeo = track(new THREE.BoxGeometry(sectionWidth + 0.05, 0.024, sectionWidth + 0.05));
  [-length * 0.5 + 0.012, length * 0.5 - 0.012].forEach((py) => {
    const plate = new THREE.Mesh(plateGeo, mat);
    plate.position.y = py;
    g.add(plate);
  });

  return g;
}

/**
 * Creates a rounded chamfered rectangle ExtrudeGeometry centered at origin.
 */
export function createRoundedBoxGeometry(
  w: number,
  h: number,
  d: number,
  radius: number,
  bevel = 0.025
): THREE.ExtrudeGeometry {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const r = Math.min(radius, hw * 0.45, hh * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  shape.closePath();

  const innerDepth = Math.max(0.02, d - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  return geo;
}

/**
 * Builds a realistic sculpted DJ Subwoofer / Line-Array cabinet with curved LatheGeometry woofer cones,
 * central dust cap, ribbed surround, corner hardware, and glowing LED ring.
 */
export function buildSculptedSpeakerCabinet(opts: {
  width: number;
  height: number;
  depth: number;
  coneOffsetsY: number[];
  coneRadius: number;
  cabinetMat: THREE.Material;
  grilleMat: THREE.Material;
  coneMat: THREE.Material;
  chromeMat: THREE.Material;
  ringMat: THREE.Material;
  track: TrackDisposable;
}): {
  group: THREE.Group;
  cones: THREE.Mesh[];
} {
  const {
    width,
    height,
    depth,
    coneOffsetsY,
    coneRadius,
    cabinetMat,
    grilleMat,
    coneMat,
    chromeMat,
    ringMat,
    track,
  } = opts;

  const group = new THREE.Group();
  const cones: THREE.Mesh[] = [];

  // Chamfered enclosure shell
  const shellGeo = track(createRoundedBoxGeometry(width, height, depth, 0.04, 0.02));
  const shell = new THREE.Mesh(shellGeo, cabinetMat);
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);

  // Recessed acoustic perforated baffle plate on +Z face
  const baffle = new THREE.Mesh(
    track(new THREE.PlaneGeometry(width - 0.07, height - 0.07)),
    grilleMat
  );
  baffle.position.z = depth * 0.5 + 0.004;
  group.add(baffle);

  // Steel corner protectors (top/bottom corners)
  const cornerGeo = track(new THREE.BoxGeometry(0.055, 0.055, 0.055));
  [-width * 0.47, width * 0.47].forEach((cx) => {
    [-height * 0.46, height * 0.46].forEach((cy) => {
      const cb = new THREE.Mesh(cornerGeo, chromeMat);
      cb.position.set(cx, cy, depth * 0.48);
      group.add(cb);
    });
  });

  // Parabolic LatheGeometry speaker cone profile
  const conePts: THREE.Vector2[] = [
    new THREE.Vector2(0.005, 0.018),
    new THREE.Vector2(coneRadius * 0.25, 0.014), // Dust dome
    new THREE.Vector2(coneRadius * 0.28, -0.025),
    new THREE.Vector2(coneRadius * 0.68, 0.005), // Parabolic cone flare
    new THREE.Vector2(coneRadius * 0.9, 0.028), // Ribbed foam surround roll
    new THREE.Vector2(coneRadius, 0.01),
  ];
  const coneGeo = track(new THREE.LatheGeometry(conePts, 22));
  coneGeo.rotateX(Math.PI / 2);

  const ringGeo = track(new THREE.TorusGeometry(coneRadius + 0.016, 0.017, 8, 24));
  const frameGeo = track(new THREE.TorusGeometry(coneRadius + 0.032, 0.012, 6, 24));

  coneOffsetsY.forEach((cy) => {
    const outerFrame = new THREE.Mesh(frameGeo, chromeMat);
    outerFrame.position.set(0, cy, depth * 0.5 + 0.014);
    group.add(outerFrame);

    const glowRing = new THREE.Mesh(ringGeo, ringMat);
    glowRing.position.set(0, cy, depth * 0.5 + 0.018);
    group.add(glowRing);

    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(0, cy, depth * 0.5 + 0.005);
    cone.userData.baseZ = depth * 0.5 + 0.005;
    group.add(cone);
    cones.push(cone);
  });

  return { group, cones };
}
