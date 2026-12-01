import * as THREE from 'three';
import { DJ_CONVOY_SPEC } from '../data/bagalkotData';
import { GraphicsQuality, TractorCustomization } from '../types/game';
import {
  CockpitClusterRenderer,
  createAutomotivePaintPBRMaps,
  createCockpitClusterRenderer,
  createContactShadowTexture,
  createGeneratorCanopyTexture,
  createNumberPlateTexture,
  createSpeakerCabinetTextures,
  createTireTextureSet,
} from './textures';
import { buildTractorModel, BuiltTractor, MovingHeadRig } from './TractorAndTrailer';
import {
  buildAluminumBoxTruss,
  buildSculptedHighwayWheel,
  buildSculptedSpeakerCabinet,
  createRoundedBoxGeometry,
} from './vehicleGeometry';

export interface BuiltDJTruck {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  steeringWheelPivot: THREE.Group;
  gearStickPivot: THREE.Group;
  frontLeftSteer: THREE.Group;
  frontRightSteer: THREE.Group;
  wheelSpinMeshes: THREE.Object3D[];
  headlightSpots: THREE.SpotLight[];
  headlightLensMat: THREE.MeshStandardMaterial;
  headlightBeamMeshes: THREE.Mesh[];
  brakeLightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  leftIndMat: THREE.MeshStandardMaterial;
  rightIndMat: THREE.MeshStandardMaterial;
  wiperLeft: THREE.Group;
  wiperRight: THREE.Group;
  clusterMat: THREE.MeshStandardMaterial;
  cockpitCluster: CockpitClusterRenderer;
  speakerCones: THREE.Mesh[];
  speakerRingMats: THREE.MeshStandardMaterial[];
  rgbStripMats: THREE.MeshStandardMaterial[];
  geometricPanelMats: THREE.MeshStandardMaterial[];
  movingHeads: MovingHeadRig[];
  laserBeams: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseYaw: number }[];
  strobeMats: THREE.MeshStandardMaterial[];
  ampVuMats: THREE.MeshStandardMaterial[];
  ledScreenTex: THREE.CanvasTexture;
  ledScreenCtx: CanvasRenderingContext2D;
  ledScreenMat: THREE.MeshStandardMaterial;
  stagePointLight: THREE.PointLight;
  smokeParticles: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[];
  generatorGroup: THREE.Group;
  genStatusLedMat: THREE.MeshStandardMaterial;
  genExhaustAnchor: THREE.Object3D;
  operatorHeadPivot: THREE.Group;
  operatorLeftArmPivot: THREE.Group;
  operatorRightArmPivot: THREE.Group;
  operatorHeadphoneMat: THREE.MeshStandardMaterial;
  driverCamAnchor: THREE.Object3D;
  hoodCamAnchor: THREE.Object3D;
  djOperatorCamAnchor: THREE.Object3D;
  stageDeckAnchor: THREE.Object3D;
  rearHitchAnchor: THREE.Object3D;
  dispose: () => void;
}

export interface BuiltGanapatiTractor {
  tractor: BuiltTractor;
  frontTowbarMesh: THREE.Group;
  rearHitchAnchor: THREE.Object3D;
  dispose: () => void;
}

export interface BuiltGanapatiTrailer {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  jackStandMesh: THREE.Mesh;
  wheelSpinMeshes: THREE.Object3D[];
  diyaFlameMats: THREE.MeshStandardMaterial[];
  idolHaloMat: THREE.MeshStandardMaterial;
  idolLight: THREE.PointLight;
  ganapatiCamAnchor: THREE.Object3D;
  idolLookAnchor: THREE.Object3D;
  rearConvoyCamAnchor: THREE.Object3D;
  dispose: () => void;
}

let cachedConvoyShadow: THREE.CanvasTexture | null = null;
function getShadowTex(): THREE.CanvasTexture {
  if (!cachedConvoyShadow) cachedConvoyShadow = createContactShadowTexture();
  return cachedConvoyShadow;
}

function createTruckLiveryTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#991b1b');
  grad.addColorStop(0.55, '#dc2626');
  grad.addColorStop(1, '#ea580c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 152, 512, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 178, 512, 9);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 194, 512, 62);

  // Clean stamped panel seam lines
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 476, 220);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 26px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BAGALKOT UTSAV DJ TRUCK', 256, 74);
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('KA-29 DJ-2026 · 125 kVA LIVE RIG', 256, 114);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function buildDJTruckModel(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): BuiltDJTruck {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const shadowPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.4, 8.8)),
    track(
      new THREE.MeshBasicMaterial({
        map: getShadowTex(),
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.025, 0.05);
  group.add(shadowPlane);

  // Shared PBR Materials
  const paintMaps = createAutomotivePaintPBRMaps(maxAnisotropy);
  track(paintMaps.normalMap);
  track(paintMaps.roughnessMap);

  const chassisMat = track(
    new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.62, metalness: 0.62 })
  );
  const liveryTex = track(createTruckLiveryTexture(maxAnisotropy));
  const cabPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      map: liveryTex,
      normalMap: paintMaps.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: paintMaps.roughnessMap,
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.9,
      clearcoatRoughness: 0.13,
    })
  );
  const cabRedMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc81e1e,
      normalMap: paintMaps.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: paintMaps.roughnessMap,
      roughness: 0.28,
      metalness: 0.3,
      clearcoat: 0.88,
      clearcoatRoughness: 0.14,
    })
  );
  const cabRoofMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.26,
      metalness: 0.18,
      clearcoat: 0.8,
    })
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.14, metalness: 0.95 })
  );
  const trussMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.9 })
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72, metalness: 0.42 })
  );
  const woodDeckMat = track(
    new THREE.MeshStandardMaterial({ color: 0x261a14, roughness: 0.88, metalness: 0.05 })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbfe2ff,
      roughness: 0.06,
      metalness: 0.08,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    })
  );

  // 1. Ladder Truck Chassis, Crossmembers, Fuel Tank, Air Tanks & Suspension Springs
  const railGeo = track(new THREE.BoxGeometry(0.14, 0.22, 7.3));
  [-0.56, 0.56].forEach((rx) => {
    const rail = new THREE.Mesh(railGeo, chassisMat);
    rail.position.set(rx, 0.64, -0.02);
    bodyPivot.add(rail);
  });
  for (let cz = -3.0; cz <= 3.1; cz += 1.22) {
    const xm = new THREE.Mesh(track(new THREE.BoxGeometry(1.12, 0.14, 0.12)), chassisMat);
    xm.position.set(0, 0.64, cz);
    bodyPivot.add(xm);
  }

  // Right-side Aluminum Diesel Fuel Tank + Left-side Air Brake Reservoirs
  const fuelTank = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.46, 0.44, 1.18, 0.08, 0.02)),
    chromeMat
  );
  fuelTank.position.set(0.92, 0.66, -0.78);
  bodyPivot.add(fuelTank);
  [-0.45, 0.45].forEach((tz) => {
    const strap = new THREE.Mesh(track(new THREE.BoxGeometry(0.49, 0.47, 0.05)), darkMetalMat);
    strap.position.set(0.92, 0.66, -0.78 + tz);
    bodyPivot.add(strap);
  });

  [-0.95, -0.68].forEach((az) => {
    const airCyl = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.13, 0.13, 0.64, 12)).rotateX(Math.PI / 2),
      darkMetalMat
    );
    airCyl.position.set(-0.88, 0.66, az);
    bodyPivot.add(airCyl);
  });

  // Tandem Leaf Spring Packs + Axle Housings
  [1.45, 2.55].forEach((az) => {
    const axle = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.12, 0.12, 1.75, 12)).rotateZ(Math.PI / 2),
      chassisMat
    );
    axle.position.set(0, 0.48, az);
    bodyPivot.add(axle);
    [-0.6, 0.6].forEach((sx) => {
      const spring = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.12, 0.88)), darkMetalMat);
      spring.position.set(sx, 0.56, az);
      bodyPivot.add(spring);
    });
  });

  // Flatbed Cargo Stage Deck + Chamfered Steel Coaming + Tandem Mudguards
  const bedFrame = new THREE.Mesh(
    track(createRoundedBoxGeometry(2.46, 0.16, 5.05, 0.04, 0.02)),
    chassisMat
  );
  bedFrame.position.set(0, 0.88, 1.02);
  bedFrame.castShadow = !isSoftwareGl;
  bedFrame.receiveShadow = true;
  bodyPivot.add(bedFrame);

  const bedFloor = new THREE.Mesh(track(new THREE.BoxGeometry(2.38, 0.08, 4.95)), woodDeckMat);
  bedFloor.position.set(0, 0.98, 1.02);
  bedFloor.receiveShadow = true;
  bodyPivot.add(bedFloor);

  const sideGuardGeo = track(createRoundedBoxGeometry(0.08, 0.24, 4.95, 0.03, 0.01));
  [-1.22, 1.22].forEach((sx) => {
    const rail = new THREE.Mesh(sideGuardGeo, cabPaintMat);
    rail.position.set(sx, 1.12, 1.02);
    bodyPivot.add(rail);

    const mudguard = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.56, 0.12, 2.24, 0.08, 0.02)),
      darkMetalMat
    );
    mudguard.position.set(sx * 0.84, 0.92, 2.0);
    bodyPivot.add(mudguard);
  });

  // Heavy Rear Bumper + Hitch
  const rearBumper = new THREE.Mesh(
    track(createRoundedBoxGeometry(2.38, 0.24, 0.18, 0.04, 0.015)),
    chromeMat
  );
  rearBumper.position.set(0, 0.66, 3.62);
  bodyPivot.add(rearBumper);

  const rearHitchJaw = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.11, 0.13, 0.14, 12)),
    darkMetalMat
  );
  rearHitchJaw.position.set(0, 0.54, 3.72);
  bodyPivot.add(rearHitchJaw);

  const rearHitchAnchor = new THREE.Object3D();
  rearHitchAnchor.position.set(0, 0.54, 3.72);
  bodyPivot.add(rearHitchAnchor);

  // 2. Sculpted Radial Truck Wheels (Front steer at z=-2.35, Tandem Dual-Rears at z=1.45 & 2.55)
  const tireTex = createTireTextureSet(maxAnisotropy);
  track(tireTex.map);
  track(tireTex.normalMap);
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      map: tireTex.map,
      normalMap: tireTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: 0x1b1e23,
      roughness: 0.88,
      metalness: 0.06,
    })
  );
  const sidewallMat = track(new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.78 }));

  const wheelSpinMeshes: THREE.Object3D[] = [];
  const makeTruckWheel = (outerSign: 1 | -1, dual: boolean) => {
    const { spinGroup } = buildSculptedHighwayWheel({
      outerSign,
      radius: 0.48,
      width: dual ? 0.52 : 0.29,
      rimRadius: 0.28,
      dual,
      tireMat: rubberMat,
      sidewallMat,
      rimMat: chromeMat,
      darkMat: darkMetalMat,
      chromeMat,
      lugCount: 8,
      track,
    });
    wheelSpinMeshes.push(spinGroup);
    return spinGroup;
  };

  const frontLeftSteer = new THREE.Group();
  frontLeftSteer.position.set(-1.04, 0.48, -2.35);
  frontLeftSteer.add(makeTruckWheel(-1, false));
  group.add(frontLeftSteer);

  const frontRightSteer = new THREE.Group();
  frontRightSteer.position.set(1.04, 0.48, -2.35);
  frontRightSteer.add(makeTruckWheel(1, false));
  group.add(frontRightSteer);

  [1.45, 2.55].forEach((rz) => {
    ([-0.96, 0.96] as const).forEach((rx) => {
      const rw = makeTruckWheel(rx < 0 ? -1 : 1, true);
      rw.position.set(rx, 0.48, rz);
      group.add(rw);
    });
  });

  // 3. Sculpted Indian Forward-Control Commercial Cab (Z = -3.65 to -1.62)
  const cabGroup = new THREE.Group();
  bodyPivot.add(cabGroup);

  // Wrap-around Contoured Front Steel Bumper + Bullbar Loop + Fog Pods
  const frontBumper = new THREE.Mesh(
    track(createRoundedBoxGeometry(2.38, 0.34, 0.26, 0.06, 0.02)),
    chromeMat
  );
  frontBumper.position.set(0, 0.62, -3.66);
  cabGroup.add(frontBumper);

  const bullLoop = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.76, 0.72, -3.76),
    new THREE.Vector3(-0.68, 1.18, -3.78),
    new THREE.Vector3(0.68, 1.18, -3.78),
    new THREE.Vector3(0.76, 0.72, -3.76),
  ]);
  cabGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(bullLoop, 18, 0.028, 8, false)), chromeMat));

  // Sculpted Lower Cab Shell (ExtrudeGeometry side elevation curve with chamfered corner cheeks)
  const lowerCabGeo = track(createRoundedBoxGeometry(2.32, 0.96, 1.98, 0.14, 0.04));
  const lowerCabBody = new THREE.Mesh(lowerCabGeo, cabPaintMat);
  lowerCabBody.position.set(0, 1.38, -2.62);
  lowerCabBody.castShadow = !isSoftwareGl;
  lowerCabBody.receiveShadow = true;
  cabGroup.add(lowerCabBody);

  // Raised Front Corner Cheek Flares & Door Trim Step Plates
  [-1.14, 1.14].forEach((sx) => {
    const wheelArchFlare = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.1, 0.34, 1.12, 0.06, 0.015)),
      darkMetalMat
    );
    wheelArchFlare.position.set(sx, 0.96, -2.35);
    cabGroup.add(wheelArchFlare);

    const stepPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.05, 0.44)), chromeMat);
    stepPlate.position.set(sx + (sx < 0 ? -0.04 : 0.04), 0.72, -1.88);
    cabGroup.add(stepPlate);

    const grabRail = new THREE.Mesh(track(new THREE.CylinderGeometry(0.016, 0.016, 0.54, 8)), chromeMat);
    grabRail.position.set(sx + (sx < 0 ? -0.03 : 0.03), 1.68, -1.85);
    cabGroup.add(grabRail);
  });

  // Recessed Aerodynamic Grille Frame + Horizontal Chrome Slats + Crest Emblem
  const grilleHousing = new THREE.Mesh(
    track(createRoundedBoxGeometry(1.78, 0.52, 0.1, 0.06, 0.015)),
    darkMetalMat
  );
  grilleHousing.position.set(0, 1.24, -3.59);
  cabGroup.add(grilleHousing);

  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(track(new THREE.BoxGeometry(1.64, 0.04, 0.09)), chromeMat);
    slat.position.set(0, 1.24 + i * 0.13, -3.61);
    cabGroup.add(slat);
  }
  const badge = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 14)).rotateX(Math.PI / 2),
    chromeMat
  );
  badge.position.set(0, 1.24, -3.64);
  cabGroup.add(badge);

  // KA-29 DJ-2026 Plates
  const plateTex = track(createNumberPlateTexture(DJ_CONVOY_SPEC.plateNumber, maxAnisotropy));
  const plateMat = track(new THREE.MeshBasicMaterial({ map: plateTex }));
  const frontPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(0.62, 0.15)), plateMat);
  frontPlate.position.set(0, 0.64, -3.8);
  frontPlate.rotation.y = Math.PI;
  cabGroup.add(frontPlate);

  const rearPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(0.62, 0.15)), plateMat);
  rearPlate.position.set(-0.72, 0.66, 3.72);
  cabGroup.add(rearPlate);

  // Sculpted Upper Cab Roof Cap + Aerodynamic Sun Visor + Unobstructed Windshield Bay
  const cabRoof = new THREE.Mesh(
    track(createRoundedBoxGeometry(2.26, 0.2, 1.72, 0.12, 0.035)),
    cabRoofMat
  );
  cabRoof.position.set(0, 2.94, -2.48);
  cabRoof.castShadow = !isSoftwareGl;
  cabGroup.add(cabRoof);

  // Dual Roof Marker Horns + Amber Cab Marker Lights
  [-0.58, 0.58].forEach((hx) => {
    const hornTube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.042, 0.018, 0.42, 10)).rotateX(Math.PI / 2),
      chromeMat
    );
    hornTube.position.set(hx, 3.07, -2.85);
    cabGroup.add(hornTube);
  });

  const sunVisor = new THREE.Mesh(
    track(createRoundedBoxGeometry(2.26, 0.14, 0.34, 0.05, 0.015)),
    cabRedMat
  );
  sunVisor.position.set(0, 2.86, -3.44);
  sunVisor.rotation.x = 0.25;
  cabGroup.add(sunVisor);

  const cabBackWall = new THREE.Mesh(
    track(createRoundedBoxGeometry(2.28, 1.15, 0.14, 0.06, 0.02)),
    cabRedMat
  );
  cabBackWall.position.set(0, 2.38, -1.68);
  cabGroup.add(cabBackWall);

  [-1.14, 1.14].forEach((sx) => {
    const pillarFront = new THREE.Mesh(track(createRoundedBoxGeometry(0.12, 1.08, 0.12, 0.02, 0.01)), cabRedMat);
    pillarFront.position.set(sx, 2.38, -3.32);
    pillarFront.rotation.x = 0.18;
    cabGroup.add(pillarFront);

    const pillarRear = new THREE.Mesh(track(createRoundedBoxGeometry(0.12, 1.08, 0.22, 0.02, 0.01)), cabRedMat);
    pillarRear.position.set(sx, 2.38, -1.85);
    cabGroup.add(pillarRear);

    const sideWin = new THREE.Mesh(track(new THREE.PlaneGeometry(1.25, 0.72)), glassMat);
    sideWin.position.set(sx + (sx < 0 ? -0.01 : 0.01), 2.42, -2.55);
    sideWin.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
    cabGroup.add(sideWin);

    // Tubular Curved Wing Mirror Bracket + Housing
    const mCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 2.74, -3.26),
      new THREE.Vector3(sx + (sx < 0 ? -0.26 : 0.26), 2.72, -3.38),
      new THREE.Vector3(sx + (sx < 0 ? -0.28 : 0.28), 2.18, -3.38),
      new THREE.Vector3(sx, 2.1, -3.32),
    ]);
    cabGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(mCurve, 14, 0.018, 8, false)), chromeMat));

    const mirrorHousing = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.08, 0.36, 0.17, 0.03, 0.01)),
      darkMetalMat
    );
    mirrorHousing.position.set(sx + (sx < 0 ? -0.28 : 0.28), 2.44, -3.38);
    cabGroup.add(mirrorHousing);
  });

  const windshield = new THREE.Mesh(track(new THREE.PlaneGeometry(2.12, 1.02)), glassMat);
  windshield.position.set(0, 2.36, -3.38);
  windshield.rotation.x = 0.18;
  windshield.rotation.y = Math.PI;
  windshield.renderOrder = 3;
  cabGroup.add(windshield);

  const createWiper = (wx: number) => {
    const p = new THREE.Group();
    p.position.set(wx, 1.88, -3.49);
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.62, 0.025)), darkMetalMat);
    arm.position.y = 0.31;
    p.add(arm);
    p.rotation.z = -0.35;
    cabGroup.add(p);
    return p;
  };
  const wiperLeft = createWiper(-0.56);
  const wiperRight = createWiper(0.32);

  // Cab Interior
  const dashBody = new THREE.Mesh(track(createRoundedBoxGeometry(2.08, 0.32, 0.56, 0.04, 0.015)), darkMetalMat);
  dashBody.position.set(0, 1.86, -3.02);
  cabGroup.add(dashBody);

  const dashHood = new THREE.Mesh(track(createRoundedBoxGeometry(0.64, 0.16, 0.32, 0.04, 0.01)), darkMetalMat);
  dashHood.position.set(0.54, 2.02, -3.08);
  cabGroup.add(dashHood);

  const cockpitCluster = createCockpitClusterRenderer(maxAnisotropy);
  track(cockpitCluster.texture);
  const clusterMat = track(
    new THREE.MeshStandardMaterial({
      map: cockpitCluster.texture,
      emissiveMap: cockpitCluster.texture,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    })
  );
  const clusterScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(0.46, 0.15)), clusterMat);
  clusterScreen.position.set(0.54, 2.01, -2.91);
  clusterScreen.rotation.x = -0.35;
  cabGroup.add(clusterScreen);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(0.54, 2.08, -2.74);
  steeringWheelPivot.rotation.x = -0.68;
  steeringWheelPivot.add(new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.025, 10, 24)), darkMetalMat));
  steeringWheelPivot.add(new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.03, 0.02)), chromeMat));
  cabGroup.add(steeringWheelPivot);

  const gearStickPivot = new THREE.Group();
  gearStickPivot.position.set(0.14, 1.65, -2.55);
  const stickRod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8)), chromeMat);
  stickRod.position.y = 0.21;
  gearStickPivot.add(stickRod);
  const stickKnob = new THREE.Mesh(track(new THREE.SphereGeometry(0.04, 10, 8)), darkMetalMat);
  stickKnob.position.y = 0.43;
  gearStickPivot.add(stickKnob);
  cabGroup.add(gearStickPivot);

  const seatMat = track(new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.85, metalness: 0.05 }));
  const driverSeatCushion = new THREE.Mesh(track(createRoundedBoxGeometry(0.54, 0.14, 0.5, 0.04, 0.015)), seatMat);
  driverSeatCushion.position.set(0.54, 1.72, -2.14);
  cabGroup.add(driverSeatCushion);
  const driverSeatBack = new THREE.Mesh(track(createRoundedBoxGeometry(0.52, 0.68, 0.12, 0.04, 0.015)), seatMat);
  driverSeatBack.position.set(0.54, 2.1, -1.92);
  cabGroup.add(driverSeatBack);

  const driverCamAnchor = new THREE.Object3D();
  driverCamAnchor.position.set(0.54, 2.28, -2.74);
  bodyPivot.add(driverCamAnchor);

  const hoodCamAnchor = new THREE.Object3D();
  hoodCamAnchor.position.set(0, 2.15, -3.82);
  bodyPivot.add(hoodCamAnchor);

  // Twin Projector Headlights + Fog Pods + Indicators + Rear Lamps
  const headlightLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfffbeb,
      emissiveIntensity: 0.3,
      roughness: 0.12,
    })
  );
  const leftIndMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0 })
  );
  const rightIndMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0 })
  );
  const brakeLightMat = track(
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.35 })
  );
  const reverseLightMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 0 })
  );

  const headlightSpots: THREE.SpotLight[] = [];
  const headlightBeamMeshes: THREE.Mesh[] = [];
  const hlHousingGeo = track(createRoundedBoxGeometry(0.32, 0.19, 0.08, 0.03, 0.01));
  const hlLensGeo = track(new THREE.CircleGeometry(0.072, 14));
  const beamGeo = track(new THREE.ConeGeometry(2.2, 16, 12, 1, true));
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  [-0.86, 0.86].forEach((hx) => {
    const hlBox = new THREE.Mesh(hlHousingGeo, darkMetalMat);
    hlBox.position.set(hx, 0.96, -3.61);
    cabGroup.add(hlBox);

    [-0.07, 0.07].forEach((ox) => {
      const proj = new THREE.Mesh(hlLensGeo, headlightLensMat);
      proj.position.set(hx + ox, 0.96, -3.655);
      proj.rotation.y = Math.PI;
      cabGroup.add(proj);
    });

    const fog = new THREE.Mesh(track(new THREE.CircleGeometry(0.06, 12)), headlightLensMat);
    fog.position.set(hx, 0.62, -3.795);
    fog.rotation.y = Math.PI;
    cabGroup.add(fog);

    const ind = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.14, 0.11, 0.06, 0.02, 0.01)),
      hx < 0 ? leftIndMat : rightIndMat
    );
    ind.position.set(hx + (hx < 0 ? -0.22 : 0.22), 0.96, -3.62);
    cabGroup.add(ind);

    const spot = new THREE.SpotLight(0xfffbeb, 0, 58, Math.PI / 5, 0.45, 1.4);
    spot.position.set(hx, 0.98, -3.65);
    spot.target.position.set(hx, 0.25, -24);
    cabGroup.add(spot);
    cabGroup.add(spot.target);
    headlightSpots.push(spot);

    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(hx, 0.92, -11.5);
    beam.visible = false;
    cabGroup.add(beam);
    headlightBeamMeshes.push(beam);

    const bl = new THREE.Mesh(track(createRoundedBoxGeometry(0.24, 0.14, 0.06, 0.02, 0.01)), brakeLightMat);
    bl.position.set(hx * 1.15, 0.66, 3.71);
    bodyPivot.add(bl);

    const rl = new THREE.Mesh(track(createRoundedBoxGeometry(0.14, 0.1, 0.06, 0.02, 0.01)), reverseLightMat);
    rl.position.set(hx * 0.72, 0.66, 3.71);
    bodyPivot.add(rl);
  });

  // 4. Sculpted Green 125 kVA Silent Diesel Generator (Front Left Cargo Bay, Z = -0.82)
  // Keep generatorGroup.position.y = 1.02 so DJLightManager vibration stays calibrated!
  const generatorGroup = new THREE.Group();
  generatorGroup.position.set(-0.56, 1.02, -0.82);
  bodyPivot.add(generatorGroup);

  const genTex = track(createGeneratorCanopyTexture(maxAnisotropy));
  const genCanopyMat = track(
    new THREE.MeshPhysicalMaterial({
      map: genTex,
      roughness: 0.34,
      metalness: 0.26,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    })
  );
  const genSolidMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x15803d,
      roughness: 0.34,
      metalness: 0.26,
      clearcoat: 0.72,
    })
  );

  // Heavy Black Skid Base + Vibration Pads
  const skidBase = new THREE.Mesh(track(createRoundedBoxGeometry(1.04, 0.1, 1.38, 0.02, 0.01)), darkMetalMat);
  skidBase.position.y = 0.05;
  generatorGroup.add(skidBase);

  const genBody = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.98, 0.96, 1.3, 0.06, 0.025)),
    genCanopyMat
  );
  genBody.position.y = 0.56;
  genBody.castShadow = !isSoftwareGl;
  genBody.receiveShadow = true;
  generatorGroup.add(genBody);

  // Crowned Canopy Roof Cap + Rain Lip
  const genRoof = new THREE.Mesh(
    track(createRoundedBoxGeometry(1.04, 0.09, 1.36, 0.04, 0.02)),
    genSolidMat
  );
  genRoof.position.y = 1.07;
  generatorGroup.add(genRoof);

  // Physical Door Hinges + Recessed Control Cabinet + Silencer Drum & Stack
  for (let i = 0; i < 4; i++) {
    const hinge = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.36, 0.16)), darkMetalMat);
    hinge.position.set(-0.5, 0.56, -0.4 + i * 0.26);
    generatorGroup.add(hinge);
  }

  const genStatusLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.8,
    })
  );
  const genControlBox = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.36, 0.38, 0.08, 0.02, 0.01)),
    darkMetalMat
  );
  genControlBox.position.set(0.18, 0.62, 0.65);
  generatorGroup.add(genControlBox);

  const genAvrScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.24, 0.14)),
    track(new THREE.MeshStandardMaterial({ color: 0x064e3b, emissive: 0x10b981, emissiveIntensity: 0.8 }))
  );
  genAvrScreen.position.set(0.18, 0.6, 0.695);
  generatorGroup.add(genAvrScreen);

  const genStatusLed = new THREE.Mesh(track(new THREE.SphereGeometry(0.036, 10, 8)), genStatusLedMat);
  genStatusLed.position.set(0.18, 0.74, 0.7);
  generatorGroup.add(genStatusLed);

  const mufflerDrum = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.11, 0.11, 0.52, 12)).rotateX(Math.PI / 2),
    darkMetalMat
  );
  mufflerDrum.position.set(-0.28, 1.18, -0.22);
  generatorGroup.add(mufflerDrum);

  const genExhaustPipe = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.042, 0.045, 0.42, 10)),
    chromeMat
  );
  genExhaustPipe.position.set(-0.28, 1.38, -0.35);
  generatorGroup.add(genExhaustPipe);

  const genExhaustAnchor = new THREE.Object3D();
  genExhaustAnchor.position.set(-0.28, 1.6, -0.35);
  generatorGroup.add(genExhaustAnchor);

  const cableMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75, metalness: 0.2 }));
  const powerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.26, 1.12, -0.18),
    new THREE.Vector3(0.0, 1.04, 0.1),
    new THREE.Vector3(0.35, 1.14, 0.35),
    new THREE.Vector3(0.2, 1.04, 1.1),
  ]);
  bodyPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(powerCurve, 18, 0.032, 6, false)), cableMat));

  // 5. Sculpted DJ Mixer Flight-Case Desk, 2-Deck Platters, Laptop & Articulated DJ Operator
  const mixerDeskGroup = new THREE.Group();
  mixerDeskGroup.position.set(0.46, 1.02, 0.18);
  bodyPivot.add(mixerDeskGroup);

  const deskStand = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.96, 0.92, 0.68, 0.03, 0.015)),
    darkMetalMat
  );
  deskStand.position.y = 0.46;
  mixerDeskGroup.add(deskStand);

  const deskTop = new THREE.Mesh(
    track(createRoundedBoxGeometry(1.08, 0.07, 0.78, 0.03, 0.015)),
    chassisMat
  );
  deskTop.position.y = 0.94;
  mixerDeskGroup.add(deskTop);

  const platterMat = track(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.28, metalness: 0.85 }));
  const jogRingMat = track(
    new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 1.4 })
  );
  [-0.31, 0.31].forEach((jx) => {
    const jog = new THREE.Mesh(track(new THREE.CylinderGeometry(0.145, 0.155, 0.04, 20)), platterMat);
    jog.position.set(jx, 0.99, 0.04);
    mixerDeskGroup.add(jog);
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.138, 0.012, 8, 22)), jogRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(jx, 1.01, 0.04);
    mixerDeskGroup.add(ring);
  });

  // Mixer Channel Fader Knobs in Center
  for (let f = -1; f <= 1; f++) {
    const fader = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.03, 0.09)), chromeMat);
    fader.position.set(f * 0.06, 0.99, 0.08);
    mixerDeskGroup.add(fader);
  }

  const laptopBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.025, 0.3)), chromeMat);
  laptopBase.position.set(0, 1.01, -0.18);
  mixerDeskGroup.add(laptopBase);

  const laptopScreen = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.44, 0.28, 0.02)),
    track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.95 }))
  );
  laptopScreen.position.set(0, 1.15, -0.29);
  laptopScreen.rotation.x = -0.25;
  mixerDeskGroup.add(laptopScreen);

  // Articulated DJ Operator
  const operatorGroup = new THREE.Group();
  operatorGroup.position.set(0.46, 1.02, -0.46);
  bodyPivot.add(operatorGroup);

  const jacketMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.14 }));
  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0x9c6b49, roughness: 0.72, metalness: 0.02 }));
  const operatorHeadphoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    })
  );

  // Two Proportioned Legs + Boots
  [-0.1, 0.1].forEach((lx) => {
    const shoe = new THREE.Mesh(track(createRoundedBoxGeometry(0.11, 0.08, 0.2, 0.03, 0.01)), darkMetalMat);
    shoe.position.set(lx, 0.04, 0.04);
    operatorGroup.add(shoe);

    const leg = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.068, 0.62, 6, 10)), darkMetalMat);
    leg.position.set(lx, 0.44, 0);
    operatorGroup.add(leg);
  });

  // Sculpted Torso Jacket + Collar
  const torso = new THREE.Mesh(track(createRoundedBoxGeometry(0.42, 0.56, 0.22, 0.07, 0.02)), jacketMat);
  torso.position.y = 1.06;
  operatorGroup.add(torso);

  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.062, 0.1, 10)), skinMat);
  neck.position.y = 1.36;
  operatorGroup.add(neck);

  const operatorHeadPivot = new THREE.Group();
  operatorHeadPivot.position.set(0, 1.48, 0);
  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.135, 16, 14)), skinMat);
  head.scale.set(0.92, 1.08, 0.96);
  operatorHeadPivot.add(head);

  const hpBand = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.148, 0.02, 8, 18, Math.PI)),
    operatorHeadphoneMat
  );
  hpBand.position.y = 0.02;
  operatorHeadPivot.add(hpBand);
  [-0.145, 0.145].forEach((hx) => {
    const cup = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12)).rotateZ(Math.PI / 2),
      operatorHeadphoneMat
    );
    cup.position.set(hx, 0, 0);
    operatorHeadPivot.add(cup);
  });
  operatorGroup.add(operatorHeadPivot);

  const makeArmPivot = (side: -1 | 1) => {
    const p = new THREE.Group();
    p.position.set(side * 0.25, 1.26, 0.03);
    const upper = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.048, 0.2, 6, 8)), jacketMat);
    upper.position.set(0, -0.1, 0.09);
    upper.rotation.x = -0.68;
    p.add(upper);
    const fore = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.04, 0.2, 6, 8)), skinMat);
    fore.position.set(side * -0.02, -0.16, 0.28);
    fore.rotation.x = -1.18;
    p.add(fore);
    const hand = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 8, 8)), skinMat);
    hand.position.set(side * -0.03, -0.18, 0.42);
    p.add(hand);
    operatorGroup.add(p);
    return p;
  };
  const operatorLeftArmPivot = makeArmPivot(-1);
  const operatorRightArmPivot = makeArmPivot(1);

  const djOperatorCamAnchor = new THREE.Object3D();
  djOperatorCamAnchor.position.set(1.25, 3.05, -0.45);
  bodyPivot.add(djOperatorCamAnchor);

  // Amp Rack VU Bars
  const ampVuMats: THREE.MeshStandardMaterial[] = [];
  const ampRack = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.66, 0.72, 0.48, 0.03, 0.015)),
    darkMetalMat
  );
  ampRack.position.set(-0.56, 1.38, 0.65);
  bodyPivot.add(ampRack);
  for (let i = 0; i < 4; i++) {
    const vuMat = track(
      new THREE.MeshStandardMaterial({
        color: i === 3 ? 0xef4444 : i === 2 ? 0xf59e0b : 0x22c55e,
        emissive: i === 3 ? 0xef4444 : i === 2 ? 0xf59e0b : 0x22c55e,
        emissiveIntensity: 0.4,
      })
    );
    ampVuMats.push(vuMat);
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.06, 0.03)), vuMat);
    bar.position.set(-0.56, 1.18 + i * 0.13, 0.9);
    bodyPivot.add(bar);
  }

  // 6. Real Triangulated 4-Chord Aluminum DJ Truss Portal (Z = 1.48 .. 3.38)
  const speakerCones: THREE.Mesh[] = [];
  const speakerRingMats: THREE.MeshStandardMaterial[] = [];
  const rgbStripMats: THREE.MeshStandardMaterial[] = [];
  const geometricPanelMats: THREE.MeshStandardMaterial[] = [];
  const strobeMats: THREE.MeshStandardMaterial[] = [];

  [-1.12, 1.12].forEach((tx) => {
    [1.48, 3.38].forEach((tz) => {
      const post = buildAluminumBoxTruss(2.72, 0.16, trussMat, track);
      post.position.set(tx, 2.38, tz);
      bodyPivot.add(post);
    });
    const topSide = buildAluminumBoxTruss(2.02, 0.16, trussMat, track);
    topSide.rotation.x = Math.PI / 2;
    topSide.position.set(tx, 3.74, 2.43);
    bodyPivot.add(topSide);
  });

  [1.48, 3.38].forEach((tz) => {
    const cross = buildAluminumBoxTruss(2.42, 0.16, trussMat, track);
    cross.rotation.z = Math.PI / 2;
    cross.position.set(0, 3.74, tz);
    bodyPivot.add(cross);
  });

  // 8 Sculpted DJ Speakers & Subwoofers (Real Chamfered Cabinets + Perforated Grille + Lathe Cones)
  const spkMaps = createSpeakerCabinetTextures(maxAnisotropy);
  track(spkMaps.cabinetMap);
  track(spkMaps.grilleMap);
  track(spkMaps.grilleNormal);
  const spkCabinetMat = track(
    new THREE.MeshStandardMaterial({ map: spkMaps.cabinetMap, roughness: 0.78, metalness: 0.18 })
  );
  const spkGrilleMat = track(
    new THREE.MeshStandardMaterial({
      map: spkMaps.grilleMap,
      normalMap: spkMaps.grilleNormal,
      roughness: 0.45,
      metalness: 0.65,
    })
  );
  const spkConeMat = track(
    new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.56, metalness: 0.22 })
  );

  let idxCount = 0;
  [-0.84, 0.84].forEach((sx) => {
    [1.32, 1.94, 2.56, 3.18].forEach((sy, sIdx) => {
      const ringMat = track(
        new THREE.MeshStandardMaterial({
          color: idxCount % 2 === 0 ? 0xff2e93 : 0x00e5ff,
          emissive: idxCount % 2 === 0 ? 0xff2e93 : 0x00e5ff,
          emissiveIntensity: 1.2,
        })
      );
      speakerRingMats.push(ringMat);

      const cab = buildSculptedSpeakerCabinet({
        width: 0.58,
        height: 0.58,
        depth: 0.54,
        coneOffsetsY: [0],
        coneRadius: sIdx < 2 ? 0.21 : 0.185,
        cabinetMat: spkCabinetMat,
        grilleMat: spkGrilleMat,
        coneMat: spkConeMat,
        chromeMat,
        ringMat,
        track,
      });
      cab.group.position.set(sx, sy, 3.16);
      bodyPivot.add(cab.group);
      speakerCones.push(...cab.cones);
      idxCount++;
    });
  });

  // Dynamic Center LED Stage Wall (512x256 CanvasTexture)
  const ledCanvas = document.createElement('canvas');
  ledCanvas.width = 512;
  ledCanvas.height = 256;
  const ledScreenCtx = ledCanvas.getContext('2d')!;
  const ledScreenTex = track(new THREE.CanvasTexture(ledCanvas));
  ledScreenTex.colorSpace = THREE.SRGBColorSpace;
  const ledScreenMat = track(
    new THREE.MeshStandardMaterial({
      map: ledScreenTex,
      emissiveMap: ledScreenTex,
      emissive: 0xffffff,
      emissiveIntensity: 1.25,
      roughness: 0.25,
    })
  );
  const ledFrame = new THREE.Mesh(
    track(createRoundedBoxGeometry(1.24, 1.02, 0.08, 0.02, 0.01)),
    darkMetalMat
  );
  ledFrame.position.set(0, 2.86, 3.38);
  bodyPivot.add(ledFrame);

  const ledPanel = new THREE.Mesh(track(new THREE.PlaneGeometry(1.16, 0.94)), ledScreenMat);
  ledPanel.position.set(0, 2.86, 3.43);
  bodyPivot.add(ledPanel);

  // Geometric Glowing Hexagonal Light Wall Panels beneath LED wall
  const hexGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 6));
  hexGeo.rotateX(Math.PI / 2);
  [-0.36, 0, 0.36].forEach((hx, hi) => {
    [1.46, 1.88].forEach((hy, hj) => {
      const pMat = track(
        new THREE.MeshStandardMaterial({
          color: (hi + hj) % 2 === 0 ? 0xf59e0b : 0xff2e93,
          emissive: (hi + hj) % 2 === 0 ? 0xf59e0b : 0xff2e93,
          emissiveIntensity: 1.4,
          roughness: 0.25,
        })
      );
      geometricPanelMats.push(pMat);
      const hex = new THREE.Mesh(hexGeo, pMat);
      hex.position.set(hx, hy, 3.38);
      bodyPivot.add(hex);
    });
  });

  // RGB Perimeter Strips along Truss & Side Rails
  [
    { x: -1.19, y: 2.38, z: 3.42, w: 0.035, h: 2.65, d: 0.035 },
    { x: 1.19, y: 2.38, z: 3.42, w: 0.035, h: 2.65, d: 0.035 },
    { x: 0, y: 3.82, z: 3.44, w: 2.26, h: 0.045, d: 0.04 },
    { x: -1.24, y: 1.25, z: 1.02, w: 0.04, h: 0.05, d: 4.85 },
    { x: 1.24, y: 1.25, z: 1.02, w: 0.04, h: 0.05, d: 4.85 },
    { x: 0, y: 1.05, z: 3.55, w: 2.26, h: 0.05, d: 0.04 },
  ].forEach((st, i) => {
    const sMat = track(
      new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xff2e93 : 0x00e5ff,
        emissive: i % 2 === 0 ? 0xff2e93 : 0x00e5ff,
        emissiveIntensity: 1.4,
      })
    );
    rgbStripMats.push(sMat);
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(st.w, st.h, st.d)), sMat);
    mesh.position.set(st.x, st.y, st.z);
    bodyPivot.add(mesh);
  });

  // Strobe Bars
  [-0.58, 0.58].forEach((sx) => {
    const stMat = track(
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.2 })
    );
    strobeMats.push(stMat);
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.08, 0.06)), stMat);
    bar.position.set(sx, 3.62, 3.44);
    bodyPivot.add(bar);
  });

  // 4 Moving-Head Spotlights on Top Truss
  const movingHeads: MovingHeadRig[] = [];
  const beamConeGeo = track(new THREE.ConeGeometry(0.65, 5.4, 14, 1, true));
  beamConeGeo.translate(0, -2.7, 0);
  beamConeGeo.rotateX(-Math.PI / 2);

  [-0.85, -0.32, 0.32, 0.85].forEach((mx) => {
    const yokePivot = new THREE.Group();
    yokePivot.position.set(mx, 3.88, 3.36);
    bodyPivot.add(yokePivot);

    const yoke = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.18, 0.14)), darkMetalMat);
    yokePivot.add(yoke);

    const headPivot = new THREE.Group();
    headPivot.position.y = 0.06;
    yokePivot.add(headPivot);

    const barrel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 12)).rotateX(Math.PI / 2),
      darkMetalMat
    );
    headPivot.add(barrel);

    const lensMat = track(
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x00e5ff, emissiveIntensity: 1.5 })
    );
    const lens = new THREE.Mesh(track(new THREE.CircleGeometry(0.072, 12)), lensMat);
    lens.position.z = 0.115;
    headPivot.add(lens);

    const bmMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const beamMesh = new THREE.Mesh(beamConeGeo, bmMat);
    beamMesh.position.z = 0.12;
    headPivot.add(beamMesh);

    movingHeads.push({ yokePivot, headPivot, beamMesh, beamMat, lensMat });
  });

  // 6 Laser Fan Beams
  const laserBeams: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseYaw: number }[] = [];
  const laserGeo = track(new THREE.PlaneGeometry(0.06, 7.2));
  laserGeo.translate(0, 3.6, 0);
  laserGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const lMat = track(
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x22d3ee : 0xec4899,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const mesh = new THREE.Mesh(laserGeo, lMat);
    const baseYaw = (i - 2.5) * 0.22;
    mesh.position.set(0, 3.55, 3.44);
    mesh.rotation.y = baseYaw;
    bodyPivot.add(mesh);
    laserBeams.push({ mesh, mat: lMat, baseYaw });
  }

  // Stage Smoke Plumes
  const smokeParticles: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  const smGeo = track(new THREE.SphereGeometry(0.24, 8, 8));
  for (let i = 0; i < 6; i++) {
    const smMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xf472b6,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    const sm = new THREE.Mesh(smGeo, smMat);
    sm.position.set(i % 2 === 0 ? -0.65 : 0.65, 1.1, 3.5);
    bodyPivot.add(sm);
    smokeParticles.push({ mesh: sm, mat: smMat, phase: i / 6 });
  }

  const stagePointLight = new THREE.PointLight(0xff2e93, 2.2, 24, 1.5);
  stagePointLight.position.set(0, 3.1, 4.2);
  bodyPivot.add(stagePointLight);

  const stageDeckAnchor = new THREE.Object3D();
  stageDeckAnchor.position.set(0, 2.4, 2.5);
  bodyPivot.add(stageDeckAnchor);

  return {
    group,
    bodyPivot,
    steeringWheelPivot,
    gearStickPivot,
    frontLeftSteer,
    frontRightSteer,
    wheelSpinMeshes,
    headlightSpots,
    headlightLensMat,
    headlightBeamMeshes,
    brakeLightMat,
    reverseLightMat,
    leftIndMat,
    rightIndMat,
    wiperLeft,
    wiperRight,
    clusterMat,
    cockpitCluster,
    speakerCones,
    speakerRingMats,
    rgbStripMats,
    geometricPanelMats,
    movingHeads,
    laserBeams,
    strobeMats,
    ampVuMats,
    ledScreenTex,
    ledScreenCtx,
    ledScreenMat,
    stagePointLight,
    smokeParticles,
    generatorGroup,
    genStatusLedMat,
    genExhaustAnchor,
    operatorHeadPivot,
    operatorLeftArmPivot,
    operatorRightArmPivot,
    operatorHeadphoneMat,
    driverCamAnchor,
    hoodCamAnchor,
    djOperatorCamAnchor,
    stageDeckAnchor,
    rearHitchAnchor,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildGanapatiTractorModel(
  custom: TractorCustomization,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): BuiltGanapatiTractor {
  const redCustom: TractorCustomization = {
    ...custom,
    bodyColor: '#dc2626',
    hoodStripeColor: '#facc15',
  };
  const tractor = buildTractorModel(redCustom, maxAnisotropy, isSoftwareGl);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Heavy Front A-Frame Towbar Hitch connecting tractor nose to DJ Truck rear hitch
  const frontTowbarMesh = new THREE.Group();
  const steelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.72 })
  );
  const goldAccentMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.78 })
  );

  [-0.22, 0.22].forEach((bx) => {
    const bar = new THREE.Mesh(track(createRoundedBoxGeometry(0.08, 0.08, 1.35, 0.015, 0.01)), steelMat);
    bar.position.set(bx * 0.65, 0.52, -2.28);
    bar.rotation.y = bx < 0 ? 0.16 : -0.16;
    frontTowbarMesh.add(bar);
  });

  const hitchEye = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.09, 0.025, 8, 16)),
    goldAccentMat
  );
  hitchEye.rotation.x = Math.PI / 2;
  hitchEye.position.set(0, 0.52, -2.92);
  frontTowbarMesh.add(hitchEye);

  tractor.group.add(frontTowbarMesh);

  return {
    tractor,
    frontTowbarMesh,
    rearHitchAnchor: tractor.hitchAnchor,
    dispose: () => {
      tractor.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildGanapatiTrailerModel(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): BuiltGanapatiTrailer {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const shadowPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.2, 5.8)),
    track(
      new THREE.MeshBasicMaterial({
        map: getShadowTex(),
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.025, 2.3);
  group.add(shadowPlane);

  const paintMaps = createAutomotivePaintPBRMaps(maxAnisotropy);
  track(paintMaps.normalMap);
  track(paintMaps.roughnessMap);

  const redPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      normalMap: paintMaps.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: paintMaps.roughnessMap,
      roughness: 0.28,
      metalness: 0.3,
      clearcoat: 0.88,
      clearcoatRoughness: 0.14,
    })
  );
  const crimsonDarkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.42, metalness: 0.28 })
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.84 })
  );
  const burnishedBrassMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.82 })
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.58 })
  );
  const dhotiMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      roughness: 0.34,
      metalness: 0.22,
      clearcoat: 0.4,
    })
  );
  const idolBodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xfb923c,
      roughness: 0.34,
      metalness: 0.12,
      clearcoat: 0.55,
    })
  );
  const ivoryMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.22, metalness: 0.1 })
  );
  const petalPinkMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.42, metalness: 0.1 })
  );

  // 1. Trailer Tongue / Drawbar & Lowerable Jack Stand
  const barGeo = track(createRoundedBoxGeometry(0.09, 0.09, 1.35, 0.015, 0.01));
  [-0.22, 0.22].forEach((tx) => {
    const bar = new THREE.Mesh(barGeo, darkMetalMat);
    bar.position.set(tx * 0.65, 0.52, -0.52);
    bar.rotation.y = tx < 0 ? 0.18 : -0.18;
    bodyPivot.add(bar);
  });
  const hitchRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.085, 0.024, 8, 16)), goldMat);
  hitchRing.rotation.x = Math.PI / 2;
  hitchRing.position.set(0, 0.52, -1.16);
  bodyPivot.add(hitchRing);

  const jackStandMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.05, 0.52, 8)), darkMetalMat);
  jackStandMesh.position.set(0, 0.28, -0.52);
  jackStandMesh.visible = false;
  bodyPivot.add(jackStandMesh);

  // 2. Sculpted Chamfered Red Festival Trailer Platform + Gold Trim + Twin Mudguards
  const bedBase = new THREE.Mesh(
    track(createRoundedBoxGeometry(2.44, 0.2, 4.75, 0.06, 0.025)),
    redPaintMat
  );
  bedBase.position.set(0, 0.84, 2.35);
  bedBase.castShadow = !isSoftwareGl;
  bedBase.receiveShadow = true;
  bodyPivot.add(bedBase);

  const goldTrim = new THREE.Mesh(
    track(createRoundedBoxGeometry(2.48, 0.07, 4.8, 0.04, 0.015)),
    goldMat
  );
  goldTrim.position.set(0, 0.94, 2.35);
  bodyPivot.add(goldTrim);

  [-1.12, 1.12].forEach((mx) => {
    const mudguard = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.32, 0.1, 1.92, 0.06, 0.02)),
      crimsonDarkMat
    );
    mudguard.position.set(mx, 0.86, 2.35);
    bodyPivot.add(mudguard);
  });

  // Sculpted Twin-Axle Trailer Wheels (R=0.42, Gold Deep-Dish Rims)
  const tireTex = createTireTextureSet(maxAnisotropy);
  track(tireTex.map);
  track(tireTex.normalMap);
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      map: tireTex.map,
      normalMap: tireTex.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      color: 0x1a1c20,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  const sidewallMat = track(new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.78 }));
  const wheelSpinMeshes: THREE.Object3D[] = [];
  [1.82, 2.88].forEach((wz) => {
    ([-1.12, 1.12] as const).forEach((wx) => {
      const { spinGroup } = buildSculptedHighwayWheel({
        outerSign: wx < 0 ? -1 : 1,
        radius: 0.42,
        width: 0.26,
        rimRadius: 0.24,
        dual: false,
        tireMat: rubberMat,
        sidewallMat,
        rimMat: goldMat,
        darkMat: darkMetalMat,
        chromeMat: burnishedBrassMat,
        lugCount: 6,
        track,
      });
      spinGroup.position.set(wx, 0.42, wz);
      group.add(spinGroup);
      wheelSpinMeshes.push(spinGroup);
    });
  });

  // Turned LatheGeometry Ornate Brass Corner Pillars
  const pillarPts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.11, 0),
    new THREE.Vector2(0.1, 0.1),
    new THREE.Vector2(0.06, 0.18),
    new THREE.Vector2(0.078, 0.46),
    new THREE.Vector2(0.055, 0.74),
    new THREE.Vector2(0.09, 0.84),
    new THREE.Vector2(0.055, 0.94),
    new THREE.Vector2(0.01, 1.02),
  ];
  const pillarGeo = track(new THREE.LatheGeometry(pillarPts, 16));
  [
    [-1.12, 0.14],
    [1.12, 0.14],
    [-1.12, 4.56],
    [1.12, 4.56],
  ].forEach(([px, pz]) => {
    const p = new THREE.Mesh(pillarGeo, burnishedBrassMat);
    p.position.set(px, 0.97, pz);
    p.castShadow = !isSoftwareGl;
    bodyPivot.add(p);
  });

  // Draped Marigold Garland Swags along Both Rails (Instanced Blooms)
  const swagCountPerSide = 26;
  const flowerGeo = track(new THREE.IcosahedronGeometry(0.072, 1));
  const flowerMat = track(new THREE.MeshStandardMaterial({ roughness: 0.65 }));
  const flowerInst = track(new THREE.InstancedMesh(flowerGeo, flowerMat, swagCountPerSide * 2));
  const dummy = new THREE.Object3D();
  const cMarigold = new THREE.Color(0xf97316);
  const cSaffron = new THREE.Color(0xfacc15);
  let fIdx = 0;
  [-1.15, 1.15].forEach((fx) => {
    for (let s = 0; s < 3; s++) {
      const zA = 0.2 + s * 1.42;
      const zB = zA + 1.42;
      const perBay = Math.floor(swagCountPerSide / 3);
      for (let k = 0; k < perBay; k++) {
        const u = (k + 0.5) / perBay;
        const z = THREE.MathUtils.lerp(zA, zB, u);
        const y = 1.66 - Math.sin(u * Math.PI) * 0.34;
        dummy.position.set(fx, y, z);
        dummy.rotation.set(k * 0.4, s, 0);
        dummy.scale.setScalar(1.0 + (k % 2) * 0.14);
        dummy.updateMatrix();
        flowerInst.setMatrixAt(fIdx, dummy.matrix);
        flowerInst.setColorAt(fIdx++, k % 2 === 0 ? cMarigold : cSaffron);
      }
    }
  });
  flowerInst.count = fIdx;
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  bodyPivot.add(flowerInst);

  // 3. Carved Tiered Lotus Sinhasana Pedestal + Sculpted Ganapati Murti
  const idolGroup = new THREE.Group();
  idolGroup.position.set(0, 0.96, 2.45);
  bodyPivot.add(idolGroup);

  const sinhasanaPts: THREE.Vector2[] = [
    new THREE.Vector2(1.06, 0),
    new THREE.Vector2(1.06, 0.12),
    new THREE.Vector2(0.94, 0.2),
    new THREE.Vector2(0.88, 0.28),
    new THREE.Vector2(0.76, 0.38),
    new THREE.Vector2(0.84, 0.44),
    new THREE.Vector2(0.01, 0.44),
  ];
  const sinhasanaGeo = track(new THREE.LatheGeometry(sinhasanaPts, 24));
  const sinhasana = new THREE.Mesh(sinhasanaGeo, crimsonDarkMat);
  sinhasana.castShadow = !isSoftwareGl;
  idolGroup.add(sinhasana);

  // Instanced 3D Carved Lotus Petals around Sinhasana Seat Ring
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0);
  petalShape.quadraticCurveTo(0.11, 0.08, 0.08, 0.22);
  petalShape.lineTo(0, 0.28);
  petalShape.lineTo(-0.08, 0.22);
  petalShape.quadraticCurveTo(-0.11, 0.08, 0, 0);
  const petalGeo = track(
    new THREE.ExtrudeGeometry(petalShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008 })
  );
  const petalCount = 16;
  const petalInst = track(new THREE.InstancedMesh(petalGeo, petalPinkMat, petalCount));
  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2;
    dummy.position.set(Math.sin(a) * 0.72, 0.34, Math.cos(a) * 0.72);
    dummy.rotation.set(0.62, a, 0);
    dummy.scale.setScalar(1.0);
    dummy.updateMatrix();
    petalInst.setMatrixAt(i, dummy.matrix);
  }
  petalInst.instanceMatrix.needsUpdate = true;
  idolGroup.add(petalInst);

  // Pleated Dhoti & Crossed Legs Base
  const dhotiPts: THREE.Vector2[] = [
    new THREE.Vector2(0.56, 0.42),
    new THREE.Vector2(0.6, 0.56),
    new THREE.Vector2(0.46, 0.72),
    new THREE.Vector2(0.32, 0.78),
    new THREE.Vector2(0.01, 0.78),
  ];
  const seatedLegs = new THREE.Mesh(track(new THREE.LatheGeometry(dhotiPts, 20)), dhotiMat);
  seatedLegs.scale.set(1.08, 1, 0.88);
  idolGroup.add(seatedLegs);

  // Knees & Ornamental Anklets
  [-0.36, 0.36].forEach((kx) => {
    const knee = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 12, 10)), dhotiMat);
    knee.scale.set(1.1, 0.8, 1.35);
    knee.position.set(kx, 0.54, 0.24);
    idolGroup.add(knee);
  });

  // Sculpted Torso, Belly, Golden Necklace (Hara) & Sacred Thread (Janau)
  const torsoPts: THREE.Vector2[] = [
    new THREE.Vector2(0.38, 0.72),
    new THREE.Vector2(0.45, 0.9),
    new THREE.Vector2(0.41, 1.12),
    new THREE.Vector2(0.32, 1.32),
    new THREE.Vector2(0.14, 1.4),
  ];
  const torso = new THREE.Mesh(track(new THREE.LatheGeometry(torsoPts, 20)), idolBodyMat);
  torso.scale.set(1.08, 1, 0.92);
  torso.castShadow = !isSoftwareGl;
  idolGroup.add(torso);

  const belt = new THREE.Mesh(track(new THREE.TorusGeometry(0.43, 0.032, 8, 22)).rotateX(Math.PI / 2), goldMat);
  belt.position.y = 0.78;
  idolGroup.add(belt);

  const sash = new THREE.Mesh(track(new THREE.TorusGeometry(0.4, 0.03, 8, 22)), goldMat);
  sash.position.y = 1.04;
  sash.rotation.set(0.55, 0.2, 0.65);
  idolGroup.add(sash);

  const necklace = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.036, 8, 20)).rotateX(Math.PI / 2 + 0.32), burnishedBrassMat);
  necklace.position.set(0, 1.32, 0.06);
  idolGroup.add(necklace);

  // 4 Articulated Arms (Shoulders + Forearms + Bracelets + Modak / Lotus)
  const upperGeo = track(new THREE.CapsuleGeometry(0.075, 0.22, 6, 10));
  const foreGeo = track(new THREE.CapsuleGeometry(0.065, 0.22, 6, 10));
  const bangleGeo = track(new THREE.TorusGeometry(0.076, 0.016, 6, 14));
  [
    // Lower left/right
    { sx: -0.36, sy: 1.18, rz: 0.48, fx: -0.46, fy: 0.94, fz: 0.24, frx: -0.95 },
    { sx: 0.36, sy: 1.18, rz: -0.48, fx: 0.46, fy: 0.94, fz: 0.24, frx: -0.95 },
    // Upper left/right
    { sx: -0.38, sy: 1.28, rz: 1.1, fx: -0.58, fy: 1.46, fz: 0.14, frx: 0.35 },
    { sx: 0.38, sy: 1.28, rz: -1.1, fx: 0.58, fy: 1.46, fz: 0.14, frx: 0.35 },
  ].forEach((a) => {
    const up = new THREE.Mesh(upperGeo, idolBodyMat);
    up.position.set(a.sx, a.sy, 0.02);
    up.rotation.z = a.rz;
    idolGroup.add(up);

    const armlet = new THREE.Mesh(bangleGeo, goldMat);
    armlet.position.set(a.sx * 1.12, a.sy - 0.04, 0.04);
    armlet.rotation.x = Math.PI / 2;
    idolGroup.add(armlet);

    const fw = new THREE.Mesh(foreGeo, idolBodyMat);
    fw.position.set(a.fx, a.fy, a.fz);
    fw.rotation.x = a.frx;
    idolGroup.add(fw);

    const palm = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 10, 8)), idolBodyMat);
    palm.position.set(a.fx, a.fy - (a.frx < 0 ? 0.06 : -0.14), a.fz + 0.1);
    idolGroup.add(palm);
  });

  // Golden Modak Sweet in lower left palm
  const modak = new THREE.Mesh(track(new THREE.ConeGeometry(0.088, 0.14, 12)), burnishedBrassMat);
  modak.position.set(0.46, 0.92, 0.36);
  idolGroup.add(modak);

  // Sacred Pink Lotus Bud in upper hand
  const lotusHand = new THREE.Mesh(track(new THREE.ConeGeometry(0.08, 0.14, 8)).rotateX(Math.PI), petalPinkMat);
  lotusHand.position.set(-0.58, 1.66, 0.24);
  idolGroup.add(lotusHand);

  // Detailed Elephant Head + Sculpted Fanning Ears + Tusks + Ringed Trunk + Ornate Mukuta Crown
  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 18, 16)), idolBodyMat);
  head.scale.set(1.02, 1.05, 0.98);
  head.position.set(0, 1.56, 0.04);
  head.castShadow = !isSoftwareGl;
  idolGroup.add(head);

  // Forehead Tilak Crest
  const tilak = new THREE.Mesh(track(new THREE.BoxGeometry(0.045, 0.11, 0.03)), crimsonDarkMat);
  tilak.position.set(0, 1.66, 0.31);
  idolGroup.add(tilak);

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.52, 0.24),
    new THREE.Vector3(0.01, 1.32, 0.38),
    new THREE.Vector3(0.11, 1.15, 0.33),
    new THREE.Vector3(0.2, 1.24, 0.26),
  ]);
  idolGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(trunkCurve, 18, 0.065, 12, false)), idolBodyMat));

  // Sculpted Broad Ears via ExtrudeGeometry
  const earShape = new THREE.Shape();
  earShape.moveTo(0, 0.16);
  earShape.quadraticCurveTo(0.28, 0.22, 0.32, -0.02);
  earShape.quadraticCurveTo(0.26, -0.24, 0, -0.18);
  earShape.closePath();
  const earGeo = track(
    new THREE.ExtrudeGeometry(earShape, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015 })
  );
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(earGeo, idolBodyMat);
    ear.position.set(side * 0.2, 1.56, -0.02);
    ear.rotation.y = side < 0 ? Math.PI - 0.32 : 0.32;
    idolGroup.add(ear);
  });

  // Ivory Tusks (full left, broken right)
  const tuskFull = new THREE.Mesh(track(new THREE.ConeGeometry(0.034, 0.22, 10)), ivoryMat);
  tuskFull.position.set(-0.12, 1.42, 0.27);
  tuskFull.rotation.x = 1.22;
  idolGroup.add(tuskFull);

  const tuskShort = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.032, 0.11, 10)), ivoryMat);
  tuskShort.position.set(0.12, 1.44, 0.26);
  tuskShort.rotation.x = 1.22;
  idolGroup.add(tuskShort);

  // Ornate Carved LatheGeometry Multi-Tiered Mukuta Crown
  const crownPts: THREE.Vector2[] = [
    new THREE.Vector2(0.26, 0),
    new THREE.Vector2(0.28, 0.06),
    new THREE.Vector2(0.22, 0.12),
    new THREE.Vector2(0.24, 0.18),
    new THREE.Vector2(0.17, 0.26),
    new THREE.Vector2(0.19, 0.32),
    new THREE.Vector2(0.11, 0.44),
    new THREE.Vector2(0.04, 0.56),
    new THREE.Vector2(0.01, 0.64),
  ];
  const crownMesh = new THREE.Mesh(track(new THREE.LatheGeometry(crownPts, 18)), burnishedBrassMat);
  crownMesh.position.set(0, 1.78, 0.02);
  idolGroup.add(crownMesh);

  // Glowing Prabhavali Makara Torana Halo Arch behind Ganapati
  const idolHaloMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0.84,
    })
  );
  const haloArch = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.9, 0.06, 10, 28, Math.PI * 1.18)),
    idolHaloMat
  );
  haloArch.position.set(0, 1.26, -0.22);
  haloArch.rotation.z = -Math.PI * 0.09;
  idolGroup.add(haloArch);

  const toranaBeadGeo = track(new THREE.SphereGeometry(0.055, 8, 8));
  for (let b = 0; b <= 10; b++) {
    const ba = -Math.PI * 0.08 + (b / 10) * Math.PI * 1.16;
    const bead = new THREE.Mesh(toranaBeadGeo, goldMat);
    bead.position.set(Math.cos(ba) * 0.98, 1.26 + Math.sin(ba) * 0.98, -0.22);
    idolGroup.add(bead);
  }

  const idolBackdrop = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.66, 0.66, 0.06, 20)).rotateX(Math.PI / 2),
    crimsonDarkMat
  );
  idolBackdrop.position.set(0, 1.54, -0.26);
  idolGroup.add(idolBackdrop);

  // 2 Sculpted Guardian Lions (Simha) Flanking the Front Steps
  [-0.78, 0.78].forEach((lx) => {
    const lion = new THREE.Group();
    lion.position.set(lx, 0.96, 1.02);
    const lTorso = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.11, 0.28, 6, 10)).rotateX(Math.PI / 2), goldMat);
    lTorso.position.set(0, 0.15, 0);
    lion.add(lTorso);
    const lMane = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.17, 1)), redPaintMat);
    lMane.position.set(0, 0.3, 0.16);
    lion.add(lMane);
    const lHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 12, 10)), goldMat);
    lHead.position.set(0, 0.32, 0.24);
    lion.add(lHead);
    bodyPivot.add(lion);
  });

  // 4 Turned Brass Corner Diyas with Animated Flame Emissive Tips
  const diyaFlameMats: THREE.MeshStandardMaterial[] = [];
  const diyaPts: THREE.Vector2[] = [
    new THREE.Vector2(0.08, 0),
    new THREE.Vector2(0.03, 0.04),
    new THREE.Vector2(0.04, 0.1),
    new THREE.Vector2(0.1, 0.15),
    new THREE.Vector2(0.01, 0.15),
  ];
  const diyaCupGeo = track(new THREE.LatheGeometry(diyaPts, 14));
  const flameGeo = track(new THREE.ConeGeometry(0.042, 0.12, 8));
  [
    [-0.95, 0.42],
    [0.95, 0.42],
    [-0.95, 4.25],
    [0.95, 4.25],
  ].forEach(([dx, dz]) => {
    const cup = new THREE.Mesh(diyaCupGeo, goldMat);
    cup.position.set(dx, 0.97, dz);
    bodyPivot.add(cup);

    const fMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf97316,
        emissiveIntensity: 2.2,
      })
    );
    diyaFlameMats.push(fMat);
    const flame = new THREE.Mesh(flameGeo, fMat);
    flame.position.set(dx, 1.16, dz);
    bodyPivot.add(flame);
  });

  const idolLight = new THREE.PointLight(0xffb703, isSoftwareGl ? 0 : 2.6, 16, 1.6);
  idolLight.position.set(0, 2.4, 3.2);
  bodyPivot.add(idolLight);

  const idolLookAnchor = new THREE.Object3D();
  idolLookAnchor.position.set(0, 1.15, 0);
  idolGroup.add(idolLookAnchor);

  const ganapatiCamAnchor = new THREE.Object3D();
  ganapatiCamAnchor.position.set(2.95, 2.65, 5.45);
  bodyPivot.add(ganapatiCamAnchor);

  const rearConvoyCamAnchor = new THREE.Object3D();
  rearConvoyCamAnchor.position.set(0, 4.4, 9.2);
  bodyPivot.add(rearConvoyCamAnchor);

  return {
    group,
    bodyPivot,
    jackStandMesh,
    wheelSpinMeshes,
    diyaFlameMats,
    idolHaloMat,
    idolLight,
    ganapatiCamAnchor,
    idolLookAnchor,
    rearConvoyCamAnchor,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * 3-Unit Articulated Towbar Kinematics:
 * DJ Truck (Unit 1) -> Red Indian Tractor (Unit 2) -> Red Ganapati Idol Trailer (Unit 3)
 */
export class ConvoyArticulatedPhysics {
  public tractorPos = new THREE.Vector3();
  public tractorYaw = 0;
  public tractorHitchAngleRad = 0;

  public trailerPos = new THREE.Vector3();
  public trailerYaw = 0;
  public trailerHitchAngleRad = 0;

  public detached = false;
  private tractorWheelSpin = 0;
  private trailerWheelSpin = 0;

  public snapBehindTruck(truckPos: THREE.Vector3, truckYaw: number): void {
    const backX = Math.sin(truckYaw);
    const backZ = Math.cos(truckYaw);

    this.tractorPos.set(
      truckPos.x + backX * 6.64,
      truckPos.y,
      truckPos.z + backZ * 6.64
    );
    this.tractorYaw = truckYaw;
    this.tractorHitchAngleRad = 0;

    this.trailerPos.set(
      this.tractorPos.x + backX * 3.18,
      this.tractorPos.y,
      this.tractorPos.z + backZ * 3.18
    );
    this.trailerYaw = truckYaw;
    this.trailerHitchAngleRad = 0;
  }

  public update(
    dt: number,
    truckPos: THREE.Vector3,
    truckYaw: number,
    speedMps: number,
    getHeightAt: (x: number, z: number) => number,
    ganapatiTractor: BuiltGanapatiTractor | null,
    ganapatiTrailer: BuiltGanapatiTrailer | null,
    quality: GraphicsQuality
  ): void {
    if (!ganapatiTractor || !ganapatiTrailer) return;

    if (!this.detached) {
      const truckHitchX = truckPos.x + Math.sin(truckYaw) * 3.72;
      const truckHitchZ = truckPos.z + Math.cos(truckYaw) * 3.72;

      const dx1 = truckHitchX - this.tractorPos.x;
      const dz1 = truckHitchZ - this.tractorPos.z;
      let targetTractorYaw = Math.atan2(-dx1, -dz1);

      let diff1 = targetTractorYaw - truckYaw;
      while (diff1 > Math.PI) diff1 -= Math.PI * 2;
      while (diff1 < -Math.PI) diff1 += Math.PI * 2;
      const maxAngle1 = 0.88;
      if (Math.abs(diff1) > maxAngle1) {
        diff1 = Math.sign(diff1) * maxAngle1;
        targetTractorYaw = truckYaw + diff1;
      }

      this.tractorYaw = targetTractorYaw;
      this.tractorHitchAngleRad = diff1;
      this.tractorPos.set(
        truckHitchX + Math.sin(this.tractorYaw) * 2.92,
        getHeightAt(this.tractorPos.x, this.tractorPos.z),
        truckHitchZ + Math.cos(this.tractorYaw) * 2.92
      );

      const trHitchX = this.tractorPos.x + Math.sin(this.tractorYaw) * 2.02;
      const trHitchZ = this.tractorPos.z + Math.cos(this.tractorYaw) * 2.02;

      const dx2 = trHitchX - this.trailerPos.x;
      const dz2 = trHitchZ - this.trailerPos.z;
      let targetTrailerYaw = Math.atan2(-dx2, -dz2);

      let diff2 = targetTrailerYaw - this.tractorYaw;
      while (diff2 > Math.PI) diff2 -= Math.PI * 2;
      while (diff2 < -Math.PI) diff2 += Math.PI * 2;
      const maxAngle2 = 0.95;
      if (Math.abs(diff2) > maxAngle2) {
        diff2 = Math.sign(diff2) * maxAngle2;
        targetTrailerYaw = this.tractorYaw + diff2;
      }

      this.trailerYaw = targetTrailerYaw;
      this.trailerHitchAngleRad = diff2;
      this.trailerPos.set(
        trHitchX + Math.sin(this.trailerYaw) * 1.16,
        getHeightAt(this.trailerPos.x, this.trailerPos.z),
        trHitchZ + Math.cos(this.trailerYaw) * 1.16
      );

      this.tractorWheelSpin -= (speedMps * dt) / 0.62;
      ganapatiTractor.tractor.wheelSpinMeshes.forEach((w, idx) => {
        w.rotation.x = this.tractorWheelSpin * (idx < 2 ? 0.86 : 1.48);
      });
      ganapatiTractor.tractor.frontLeftSteer.rotation.y = THREE.MathUtils.clamp(-diff1 * 0.45, -0.45, 0.45);
      ganapatiTractor.tractor.frontRightSteer.rotation.y = THREE.MathUtils.clamp(-diff1 * 0.45, -0.45, 0.45);

      this.trailerWheelSpin -= (speedMps * dt) / 0.42;
      ganapatiTrailer.wheelSpinMeshes.forEach((w) => {
        w.rotation.x = this.trailerWheelSpin;
      });
    }

    ganapatiTractor.tractor.group.position.copy(this.tractorPos);
    ganapatiTractor.tractor.group.rotation.set(0, this.tractorYaw, 0);

    ganapatiTrailer.group.position.copy(this.trailerPos);
    ganapatiTrailer.group.rotation.set(0, this.trailerYaw, 0);
    ganapatiTrailer.jackStandMesh.visible = this.detached;
    ganapatiTrailer.idolLight.intensity = quality === 'low' ? 0 : 2.6;
  }
}
