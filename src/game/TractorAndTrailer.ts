import * as THREE from 'three';
import { DJ_TRACTOR_SPEC } from '../data/bagalkotData';
import { GraphicsQuality, TractorCustomization } from '../types/game';
import {
  CockpitClusterRenderer,
  createAutomotivePaintPBRMaps,
  createCockpitClusterRenderer,
  createContactShadowTexture,
  createNumberPlateTexture,
  createSpeakerCabinetTextures,
  createTireTextureSet,
} from './textures';
import {
  buildAluminumBoxTruss,
  buildSculptedAgTractorWheel,
  buildSculptedHighwayWheel,
  buildSculptedSpeakerCabinet,
  createRoundedBoxGeometry,
} from './vehicleGeometry';

export interface BuiltTractor {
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
  clusterMat: THREE.MeshStandardMaterial;
  cockpitCluster: CockpitClusterRenderer;
  exhaustFlapPivot: THREE.Group;
  exhaustTipAnchor: THREE.Object3D;
  hitchAnchor: THREE.Object3D;
  driverCamAnchor: THREE.Object3D;
  hoodCamAnchor: THREE.Object3D;
  chaseCamAnchor: THREE.Object3D;
  dispose: () => void;
}

export interface MovingHeadRig {
  yokePivot: THREE.Group;
  headPivot: THREE.Group;
  beamMesh: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  lensMat: THREE.MeshStandardMaterial;
}

export interface BuiltDJTrailer {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  jackStandMesh: THREE.Mesh;
  wheelSpinMeshes: THREE.Object3D[];
  speakerCones: THREE.Mesh[];
  speakerRingMats: THREE.MeshStandardMaterial[];
  rgbStripMats: THREE.MeshStandardMaterial[];
  movingHeads: MovingHeadRig[];
  laserBeams: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseYaw: number }[];
  strobeMats: THREE.MeshStandardMaterial[];
  ampVuMats: THREE.MeshStandardMaterial[];
  ledScreenTex: THREE.CanvasTexture;
  ledScreenCtx: CanvasRenderingContext2D;
  ledScreenMat: THREE.MeshStandardMaterial;
  stagePointLight: THREE.PointLight;
  smokeParticles: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[];
  trailerCamAnchor: THREE.Object3D;
  stageDeckAnchor: THREE.Object3D;
  dispose: () => void;
}

let cachedTractorShadow: THREE.CanvasTexture | null = null;
function getShadowTex(): THREE.CanvasTexture {
  if (!cachedTractorShadow) cachedTractorShadow = createContactShadowTexture();
  return cachedTractorShadow;
}

function createTractorTireTex(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#15181c';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 22) {
    ctx.fillStyle = '#252930';
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(122, y + 14);
    ctx.lineTo(122, y + 23);
    ctx.lineTo(14, y + 9);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(242, y + 11);
    ctx.lineTo(134, y + 25);
    ctx.lineTo(134, y + 34);
    ctx.lineTo(242, y + 20);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createTractorHoodTexture(
  bodyColor: string,
  stripeColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, bodyColor);
  grad.addColorStop(0.85, bodyColor);
  grad.addColorStop(1, '#111827');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Clean twin heritage racing & badge decal stripe
  ctx.fillStyle = stripeColor;
  ctx.fillRect(0, 102, 512, 28);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 130, 512, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 96, 512, 6);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.fillText('BAGALKOT KING 855', 26, 76);
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('60 HP TURBO · ಬಾಗಲಕೋಟೆ', 28, 170);

  // Side engine cooling louvers
  ctx.fillStyle = 'rgba(10, 15, 28, 0.78)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(326 + i * 17, 42, 9, 44);
    ctx.fillRect(326 + i * 17, 154, 9, 44);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createTractorFenderGeometry(
  innerR: number,
  outerR: number,
  width: number,
  startAng: number,
  endAng: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, startAng, endAng, false);
  shape.absarc(0, 0, innerR, endAng, startAng, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 20,
  });
  geo.translate(0, 0, -width * 0.5);
  // Extruded in XY plane; rotate +90deg around Y so arc lives in YZ wheel arch plane
  geo.rotateY(Math.PI / 2);
  return geo;
}

export function buildTractorModel(
  custom: TractorCustomization,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): BuiltTractor {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Contact shadow grounding
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: getShadowTex(),
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    })
  );
  const shadowPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(3.2, 5.2)), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  group.add(shadowPlane);

  // PBR Materials with Automotive Micro-Flake Normal/Roughness Maps
  const paintMaps = createAutomotivePaintPBRMaps(maxAnisotropy);
  track(paintMaps.normalMap);
  track(paintMaps.roughnessMap);

  const hoodTex = track(createTractorHoodTexture(custom.bodyColor, custom.hoodStripeColor, maxAnisotropy));
  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      map: hoodTex,
      normalMap: paintMaps.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: paintMaps.roughnessMap,
      roughness: 0.28,
      metalness: 0.28,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    })
  );
  const solidPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: custom.bodyColor,
      normalMap: paintMaps.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: paintMaps.roughnessMap,
      roughness: 0.28,
      metalness: 0.26,
      clearcoat: 0.82,
      clearcoatRoughness: 0.15,
    })
  );
  const castIronMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: 0.62, metalness: 0.65 })
  );
  const engineMetalMat = track(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.44, metalness: 0.72 })
  );
  const matteBlackMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78, metalness: 0.28 })
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: custom.chromeExhaust ? 0xf1f5f9 : 0x475569,
      roughness: custom.chromeExhaust ? 0.14 : 0.56,
      metalness: custom.chromeExhaust ? 0.96 : 0.55,
    })
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.34, metalness: 0.82 })
  );
  const glassBowlMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xfef3c7,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.55,
    })
  );
  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: custom.rimColor,
      roughness: 0.28,
      metalness: 0.58,
    })
  );

  const tractorTireTex = track(createTractorTireTex(maxAnisotropy));
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      map: tractorTireTex,
      color: 0x1a1d22,
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  const treadLugMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x20242b,
      roughness: 0.92,
      metalness: 0.04,
    })
  );

  // 1. Cast-Iron Tractor Backbone: Sump, Torque Tube, Transmission & Differential Housing
  const engineSump = new THREE.Mesh(track(createRoundedBoxGeometry(0.56, 0.34, 1.25, 0.04, 0.015)), castIronMat);
  engineSump.position.set(0, 0.66, -1.02);
  engineSump.castShadow = !isSoftwareGl;
  bodyPivot.add(engineSump);

  const bellHousing = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.31, 0.36, 0.72, 14)).rotateX(Math.PI / 2),
    castIronMat
  );
  bellHousing.position.set(0, 0.74, -0.08);
  bodyPivot.add(bellHousing);

  const gearbox = new THREE.Mesh(track(createRoundedBoxGeometry(0.62, 0.44, 0.88, 0.05, 0.02)), castIronMat);
  gearbox.position.set(0, 0.74, 0.62);
  gearbox.castShadow = !isSoftwareGl;
  bodyPivot.add(gearbox);

  // Twin Lower Side Chassis Rails
  const railGeo = track(new THREE.BoxGeometry(0.08, 0.14, 1.95));
  [-0.31, 0.31].forEach((rx) => {
    const rail = new THREE.Mesh(railGeo, castIronMat);
    rail.position.set(rx, 0.72, -1.02);
    bodyPivot.add(rail);
  });

  // Heavy Cast Rear Axle Trumpet Housings
  const rearAxleTube = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.16, 0.21, 1.68, 14)).rotateZ(Math.PI / 2),
    castIronMat
  );
  rearAxleTube.position.set(0, 0.72, 0.95);
  bodyPivot.add(rearAxleTube);

  // Swinging Cast-Iron Front Axle Beam + Center Pivot + Tie Rod
  const frontAxleBeam = new THREE.Mesh(
    track(createRoundedBoxGeometry(1.42, 0.12, 0.14, 0.03, 0.01)),
    castIronMat
  );
  frontAxleBeam.position.set(0, 0.44, -1.45);
  bodyPivot.add(frontAxleBeam);

  const tieRod = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.022, 0.022, 1.28, 8)).rotateZ(Math.PI / 2),
    chromeMat
  );
  tieRod.position.set(0, 0.41, -1.33);
  bodyPivot.add(tieRod);

  // 2. Exposed 4-Cylinder Diesel Engine Block (clearly visible beneath open-skirt Indian tractor bonnet)
  const blockCore = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.46, 1.05)), engineMetalMat);
  blockCore.position.set(0, 0.98, -1.04);
  bodyPivot.add(blockCore);

  // 4 Individual Cylinder Head Valve Covers
  for (let c = 0; c < 4; c++) {
    const vc = new THREE.Mesh(track(createRoundedBoxGeometry(0.32, 0.09, 0.19, 0.02, 0.01)), matteBlackMat);
    vc.position.set(0, 1.24, -1.42 + c * 0.24);
    bodyPivot.add(vc);
  }

  // Tubular Exhaust Manifold on Right Side + Intake Manifold + Alternator + Oil Filter
  const maniCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 1.12, -1.4),
    new THREE.Vector3(0.34, 1.12, -1.2),
    new THREE.Vector3(0.34, 1.12, -0.96),
    new THREE.Vector3(0.4, 1.24, -0.96),
  ]);
  bodyPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(maniCurve, 12, 0.038, 8, false)), castIronMat));

  const oilFilter = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10)), solidPaintMat);
  oilFilter.position.set(-0.28, 0.96, -1.14);
  oilFilter.rotation.z = 0.25;
  bodyPivot.add(oilFilter);

  const fanPulley = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 14)).rotateX(Math.PI / 2),
    matteBlackMat
  );
  fanPulley.position.set(0, 1.08, -1.62);
  bodyPivot.add(fanPulley);

  // 3. Sculpted Rounded Indian Tractor Bonnet / Hood + Tapered Nose Crown + Front Grille
  const hoodProfile = new THREE.Shape();
  hoodProfile.moveTo(-0.42, 0);
  hoodProfile.lineTo(0.42, 0);
  hoodProfile.lineTo(0.39, 0.36);
  hoodProfile.quadraticCurveTo(0.35, 0.56, 0, 0.58);
  hoodProfile.quadraticCurveTo(-0.35, 0.56, -0.39, 0.36);
  hoodProfile.closePath();

  const hoodGeo = track(
    new THREE.ExtrudeGeometry(hoodProfile, {
      depth: 1.66,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.035,
      bevelSegments: 3,
      curveSegments: 12,
    })
  );
  hoodGeo.translate(0, 0, -1.66);
  const hoodMesh = new THREE.Mesh(hoodGeo, paintMat);
  hoodMesh.position.set(0, 1.2, -0.16);
  hoodMesh.castShadow = !isSoftwareGl;
  hoodMesh.receiveShadow = true;
  bodyPivot.add(hoodMesh);

  // Sculpted Nose Cap & Lower Radiator Skirt
  const noseCap = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.84, 0.62, 0.18, 0.08, 0.03)),
    solidPaintMat
  );
  noseCap.position.set(0, 1.38, -1.86);
  bodyPivot.add(noseCap);

  // Recessed Radiator Mesh + 3 Chrome Trim Bars + Crest Badge
  const grilleRecess = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.46, 0.05)), matteBlackMat);
  grilleRecess.position.set(0, 1.36, -1.94);
  bodyPivot.add(grilleRecess);

  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(track(new THREE.BoxGeometry(0.64, 0.032, 0.06)), chromeMat);
    slat.position.set(0, 1.36 + i * 0.12, -1.955);
    bodyPivot.add(slat);
  }
  const crestBadge = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12)).rotateX(Math.PI / 2),
    brassMat
  );
  crestBadge.position.set(0, 1.66, -1.94);
  bodyPivot.add(crestBadge);

  // Iconic Glass Cyclone Air Pre-Cleaner Bowl on Left Bonnet Pipe
  const airPipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 10)), matteBlackMat);
  airPipe.position.set(-0.28, 1.88, -1.26);
  bodyPivot.add(airPipe);
  const cycloneBowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.088, 0.072, 0.13, 14)), glassBowlMat);
  cycloneBowl.position.set(-0.28, 2.02, -1.26);
  bodyPivot.add(cycloneBowl);
  const cycloneCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.098, 0.06, 14)), matteBlackMat);
  cycloneCap.position.set(-0.28, 2.11, -1.26);
  bodyPivot.add(cycloneCap);

  // Heavy Tubular Steel Front Bullbar Weight Bumper + KA-29 Plate
  const bumperCore = new THREE.Mesh(track(createRoundedBoxGeometry(1.48, 0.2, 0.22, 0.03, 0.015)), matteBlackMat);
  bumperCore.position.set(0, 0.62, -1.96);
  bodyPivot.add(bumperCore);

  const bullCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.7, 0.62, -1.98),
    new THREE.Vector3(-0.7, 0.96, -2.04),
    new THREE.Vector3(0.7, 0.96, -2.04),
    new THREE.Vector3(0.7, 0.62, -1.98),
  ]);
  bodyPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(bullCurve, 18, 0.032, 8, false)), chromeMat));

  const plateTex = track(createNumberPlateTexture(DJ_TRACTOR_SPEC.plateNumber, maxAnisotropy));
  const plateMat = track(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 }));
  const frontPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(0.56, 0.14)), plateMat);
  frontPlate.position.set(0, 0.62, -2.08);
  frontPlate.rotation.y = Math.PI;
  bodyPivot.add(frontPlate);

  // 4. Curved Exhaust Muffler Drum + Chrome Stack + Flapper
  const muffler = new THREE.Mesh(track(new THREE.CylinderGeometry(0.095, 0.095, 0.62, 14)), chromeMat);
  muffler.position.set(0.4, 1.62, -0.96);
  bodyPivot.add(muffler);

  const stackCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.4, 1.92, -0.96),
    new THREE.Vector3(0.4, 2.42, -0.96),
    new THREE.Vector3(0.43, 2.58, -0.9),
  ]);
  bodyPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(stackCurve, 12, 0.044, 10, false)), chromeMat));

  const exhaustFlapPivot = new THREE.Group();
  exhaustFlapPivot.position.set(0.43, 2.58, -0.9);
  const flapPlate = new THREE.Mesh(track(new THREE.CylinderGeometry(0.064, 0.064, 0.016, 12)), chromeMat);
  flapPlate.position.set(0, 0.01, -0.02);
  exhaustFlapPivot.add(flapPlate);
  bodyPivot.add(exhaustFlapPivot);

  const exhaustTipAnchor = new THREE.Object3D();
  exhaustTipAnchor.position.set(0.43, 2.63, -0.88);
  bodyPivot.add(exhaustTipAnchor);

  // 5. Sculpted Headlights + Volumetric Cones + Fender Lamps
  const headlightLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.3,
      roughness: 0.08,
    })
  );
  const leftIndMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0 })
  );
  const rightIndMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0 })
  );
  const brakeLightMat = track(
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.25 })
  );
  const reverseLightMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 0 })
  );

  const headlightSpots: THREE.SpotLight[] = [];
  const headlightBeamMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.04, 0.04)), chromeMat);
    stalk.position.set(side * 0.46, 1.28, -1.72);
    bodyPivot.add(stalk);

    const pod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.105, 0.115, 0.16, 14)), matteBlackMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 0.56, 1.28, -1.76);
    bodyPivot.add(pod);

    const bezel = new THREE.Mesh(track(new THREE.TorusGeometry(0.105, 0.015, 8, 18)), chromeMat);
    bezel.position.set(side * 0.56, 1.28, -1.84);
    bodyPivot.add(bezel);

    const lens = new THREE.Mesh(track(new THREE.CircleGeometry(0.095, 16)), headlightLensMat);
    lens.position.set(side * 0.56, 1.28, -1.845);
    lens.rotation.y = Math.PI;
    bodyPivot.add(lens);

    const spot = new THREE.SpotLight(0xfffbeb, 0, 58, Math.PI / 5.2, 0.52, 1.35);
    spot.position.set(side * 0.56, 1.28, -1.86);
    const target = new THREE.Object3D();
    target.position.set(side * 0.9, 0.1, -24);
    bodyPivot.add(target);
    spot.target = target;
    bodyPivot.add(spot);
    headlightSpots.push(spot);

    const beamGeo = track(new THREE.ConeGeometry(2.1, 14, 14, 1, true));
    beamGeo.translate(0, -7, 0);
    beamGeo.rotateX(-Math.PI / 2);
    const beamMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(side * 0.56, 1.26, -1.88);
    beamMesh.visible = false;
    bodyPivot.add(beamMesh);
    headlightBeamMeshes.push(beamMesh);

    const indMesh = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.14, 0.08, 0.08, 0.02, 0.01)),
      side < 0 ? leftIndMat : rightIndMat
    );
    indMesh.position.set(side * 0.86, 1.5, 0.5);
    bodyPivot.add(indMesh);

    const tailMesh = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.18, 0.09, 0.06, 0.02, 0.01)),
      brakeLightMat
    );
    tailMesh.position.set(side * 0.84, 1.38, 1.48);
    bodyPivot.add(tailMesh);
  }

  const revLamp = new THREE.Mesh(track(createRoundedBoxGeometry(0.22, 0.09, 0.06, 0.02, 0.01)), reverseLightMat);
  revLamp.position.set(0, 1.18, 1.48);
  bodyPivot.add(revLamp);

  // 6. Curved Wrap-Around Clamshell Rear Fenders (hugging R=0.72 rear tire arc)
  const fenderGeo = track(createTractorFenderGeometry(0.79, 0.85, 0.48, -0.35, Math.PI * 0.78));
  for (const side of [-1, 1]) {
    const fender = new THREE.Mesh(fenderGeo, solidPaintMat);
    fender.position.set(side * 0.84, 0.72, 0.95);
    fender.castShadow = !isSoftwareGl;
    fender.receiveShadow = true;
    bodyPivot.add(fender);

    // Chrome passenger grab handle mounted on top crest of fender
    const grabCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.84, 1.57, 0.76),
      new THREE.Vector3(side * 0.84, 1.66, 0.84),
      new THREE.Vector3(side * 0.84, 1.66, 1.06),
      new THREE.Vector3(side * 0.84, 1.57, 1.14),
    ]);
    bodyPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(grabCurve, 10, 0.018, 8, false)), chromeMat));
  }

  // 7. Driver Footplate, Pedals, Hydraulic Levers, Suspension Seat, Live Dash & Steering
  const footplate = new THREE.Mesh(track(createRoundedBoxGeometry(1.16, 0.06, 1.06, 0.04, 0.01)), matteBlackMat);
  footplate.position.set(0, 0.94, 0.45);
  bodyPivot.add(footplate);

  // Brake & Clutch Pedals
  [-0.24, 0.22].forEach((px) => {
    const pedal = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.03, 0.14)), chromeMat);
    pedal.position.set(px, 1.04, 0.16);
    pedal.rotation.x = 0.45;
    bodyPivot.add(pedal);
  });

  // Hydraulic Draft & PTO Control Levers on right side
  for (let l = 0; l < 2; l++) {
    const lShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8)), chromeMat);
    lShaft.position.set(0.46 + l * 0.07, 1.24, 0.72);
    lShaft.rotation.x = 0.22;
    bodyPivot.add(lShaft);
    const lKnob = new THREE.Mesh(track(new THREE.SphereGeometry(0.03, 8, 8)), solidPaintMat);
    lKnob.position.set(0.46 + l * 0.07, 1.4, 0.76);
    bodyPivot.add(lKnob);
  }

  const seatMat = track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.76 }));
  const seatSpring = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.18, 0.28)), matteBlackMat);
  seatSpring.position.set(0, 1.08, 0.85);
  bodyPivot.add(seatSpring);
  const seatCushion = new THREE.Mesh(track(createRoundedBoxGeometry(0.5, 0.12, 0.46, 0.06, 0.02)), seatMat);
  seatCushion.position.set(0, 1.2, 0.85);
  bodyPivot.add(seatCushion);
  const seatBack = new THREE.Mesh(track(createRoundedBoxGeometry(0.48, 0.44, 0.1, 0.06, 0.02)), seatMat);
  seatBack.position.set(0, 1.45, 1.06);
  seatBack.rotation.x = 0.14;
  bodyPivot.add(seatBack);

  const dashBox = new THREE.Mesh(track(createRoundedBoxGeometry(0.84, 0.36, 0.36, 0.05, 0.02)), matteBlackMat);
  dashBox.position.set(0, 1.38, -0.02);
  dashBox.rotation.x = 0.35;
  bodyPivot.add(dashBox);

  const cockpitCluster = createCockpitClusterRenderer(maxAnisotropy);
  track(cockpitCluster.texture);
  const clusterMat = track(
    new THREE.MeshStandardMaterial({
      map: cockpitCluster.texture,
      emissiveMap: cockpitCluster.texture,
      emissive: 0xffffff,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    })
  );
  const clusterPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(0.66, 0.21)), clusterMat);
  clusterPlane.position.set(0, 1.49, 0.17);
  clusterPlane.rotation.x = -0.62;
  bodyPivot.add(clusterPlane);

  const steerCol = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.05, 0.55, 10)), matteBlackMat);
  steerCol.position.set(0, 1.44, 0.26);
  steerCol.rotation.x = -0.62;
  bodyPivot.add(steerCol);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(0, 1.66, 0.44);
  steeringWheelPivot.rotation.x = -0.95;
  steeringWheelPivot.add(new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.024, 10, 24)), seatMat));
  for (let s = 0; s < 3; s++) {
    const spoke = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.21, 0.018)), chromeMat);
    const a = (s * Math.PI * 2) / 3;
    spoke.position.set(Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0);
    spoke.rotation.z = -a;
    steeringWheelPivot.add(spoke);
  }
  const spinnerKnob = new THREE.Mesh(track(new THREE.SphereGeometry(0.028, 10, 8)), solidPaintMat);
  spinnerKnob.position.set(0.19, 0.09, 0.02);
  steeringWheelPivot.add(spinnerKnob);
  bodyPivot.add(steeringWheelPivot);

  const gearStickPivot = new THREE.Group();
  gearStickPivot.position.set(0.22, 1.0, 0.35);
  const gearShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.016, 0.018, 0.42, 8)), chromeMat);
  gearShaft.position.y = 0.21;
  gearStickPivot.add(gearShaft);
  const gearKnob = new THREE.Mesh(track(new THREE.SphereGeometry(0.038, 10, 10)), seatMat);
  gearKnob.position.y = 0.43;
  gearStickPivot.add(gearKnob);
  bodyPivot.add(gearStickPivot);

  // 8. Tubular ROPS Rollbar & Contoured Canopy + Instanced Hood Marigold Garland
  const ropsCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.74, 1.46, 1.24),
    new THREE.Vector3(-0.74, 2.66, 1.24),
    new THREE.Vector3(-0.66, 2.72, 1.24),
    new THREE.Vector3(0.66, 2.72, 1.24),
    new THREE.Vector3(0.74, 2.66, 1.24),
    new THREE.Vector3(0.74, 1.46, 1.24),
  ]);
  bodyPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(ropsCurve, 22, 0.038, 8, false)), matteBlackMat));

  if (custom.canopyEnabled) {
    const canopyMat = track(
      new THREE.MeshPhysicalMaterial({
        color: custom.hoodStripeColor,
        roughness: 0.42,
        metalness: 0.12,
        clearcoat: 0.35,
      })
    );
    const canopyRoof = new THREE.Mesh(track(createRoundedBoxGeometry(1.68, 0.08, 1.52, 0.1, 0.025)), canopyMat);
    canopyRoof.position.set(0, 2.76, 0.65);
    canopyRoof.castShadow = !isSoftwareGl;
    bodyPivot.add(canopyRoof);

    for (const side of [-1, 1]) {
      const fStrut = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, 1.38, 8)), matteBlackMat);
      fStrut.position.set(side * 0.74, 2.08, 0.08);
      fStrut.rotation.x = 0.12;
      bodyPivot.add(fStrut);
    }
  }

  if (custom.garlandEnabled) {
    const gCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.42, 1.72, -1.86),
      new THREE.Vector3(-0.22, 1.52, -1.94),
      new THREE.Vector3(0, 1.45, -1.96),
      new THREE.Vector3(0.22, 1.52, -1.94),
      new THREE.Vector3(0.42, 1.72, -1.86),
    ]);
    const flowerGeo = track(new THREE.IcosahedronGeometry(0.056, 1));
    const flowerMat = track(new THREE.MeshStandardMaterial({ roughness: 0.65 }));
    const flowerInst = track(new THREE.InstancedMesh(flowerGeo, flowerMat, 11));
    const dummy = new THREE.Object3D();
    const cOrange = new THREE.Color(0xf97316);
    const cYellow = new THREE.Color(0xfacc15);
    for (let i = 0; i < 11; i++) {
      const p = gCurve.getPointAt(i / 10);
      dummy.position.copy(p);
      dummy.rotation.set(i * 0.5, i * 0.3, 0);
      dummy.scale.setScalar(i === 5 ? 1.25 : 0.92 + (i % 2) * 0.14);
      dummy.updateMatrix();
      flowerInst.setMatrixAt(i, dummy.matrix);
      flowerInst.setColorAt(i, i % 2 === 0 ? cOrange : cYellow);
    }
    flowerInst.instanceMatrix.needsUpdate = true;
    if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
    bodyPivot.add(flowerInst);
  }

  // 9. Rear 3-Point Hydraulic Linkage + Drawbar + Pintle Hook
  [-0.36, 0.36].forEach((lx) => {
    const liftArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.06, 0.68)), castIronMat);
    liftArm.position.set(lx, 0.64, 1.38);
    liftArm.rotation.x = -0.14;
    bodyPivot.add(liftArm);
  });
  const hitchDrawbar = new THREE.Mesh(track(createRoundedBoxGeometry(0.16, 0.08, 0.6, 0.02, 0.01)), castIronMat);
  hitchDrawbar.position.set(0, 0.54, 1.66);
  bodyPivot.add(hitchDrawbar);

  const hitchJaw = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 12)), chromeMat);
  hitchJaw.position.set(0, 0.54, 1.94);
  bodyPivot.add(hitchJaw);

  const hitchAnchor = new THREE.Object3D();
  hitchAnchor.position.set(0, 0.54, 1.94);
  group.add(hitchAnchor);

  // 10. Sculpted Rear Agricultural Chevron Wheels (R=0.72) & Front Ribbed Wheels (R=0.42)
  const wheelSpinMeshes: THREE.Object3D[] = [];
  const rearRadius = 0.72;
  const frontRadius = 0.42;

  for (const side of [-1, 1] as const) {
    const rearWheel = buildSculptedAgTractorWheel({
      outerSign: side,
      radius: rearRadius,
      width: 0.46,
      isRear: true,
      tireMat,
      lugMat: treadLugMat,
      rimMat,
      hubMat: solidPaintMat,
      boltMat: chromeMat,
      track,
    });
    rearWheel.position.set(side * 0.86, rearRadius, 0.95);
    group.add(rearWheel);
    wheelSpinMeshes.push(rearWheel);
  }

  const frontLeftSteer = new THREE.Group();
  const frontRightSteer = new THREE.Group();
  frontLeftSteer.position.set(-0.74, frontRadius, -1.45);
  frontRightSteer.position.set(0.74, frontRadius, -1.45);

  const frontTireSet = createTireTextureSet(maxAnisotropy);
  track(frontTireSet.map);
  track(frontTireSet.normalMap);
  const frontTireMat = track(
    new THREE.MeshStandardMaterial({
      map: frontTireSet.map,
      normalMap: frontTireSet.normalMap,
      color: 0x1c2026,
      roughness: 0.86,
    })
  );

  (
    [
      { grp: frontLeftSteer, sign: -1 },
      { grp: frontRightSteer, sign: 1 },
    ] as const
  ).forEach(({ grp, sign }) => {
    const spinGrp = buildSculptedAgTractorWheel({
      outerSign: sign,
      radius: frontRadius,
      width: 0.24,
      isRear: false,
      tireMat: frontTireMat,
      lugMat: treadLugMat,
      rimMat,
      hubMat: solidPaintMat,
      boltMat: chromeMat,
      track,
    });
    grp.add(spinGrp);
    group.add(grp);
    wheelSpinMeshes.push(spinGrp);
  });

  // Camera anchors
  const driverCamAnchor = new THREE.Object3D();
  driverCamAnchor.position.set(0, 2.04, 0.86);
  bodyPivot.add(driverCamAnchor);

  const hoodCamAnchor = new THREE.Object3D();
  hoodCamAnchor.position.set(0, 1.88, -0.55);
  bodyPivot.add(hoodCamAnchor);

  const chaseCamAnchor = new THREE.Object3D();
  chaseCamAnchor.position.set(0, 3.8, 10.5);
  group.add(chaseCamAnchor);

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
    clusterMat,
    cockpitCluster,
    exhaustFlapPivot,
    exhaustTipAnchor,
    hitchAnchor,
    driverCamAnchor,
    hoodCamAnchor,
    chaseCamAnchor,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildDJTrailerModel(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): BuiltDJTrailer {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: getShadowTex(),
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    })
  );
  const shadowPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(3.4, 5.4)), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.024, 3.45);
  group.add(shadowPlane);

  const steelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.72 })
  );
  const deckMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48, metalness: 0.48 })
  );
  const redAccentMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      roughness: 0.28,
      metalness: 0.28,
      clearcoat: 0.78,
    })
  );

  const spkMaps = createSpeakerCabinetTextures(maxAnisotropy);
  track(spkMaps.cabinetMap);
  track(spkMaps.grilleMap);
  track(spkMaps.grilleNormal);
  const cabinetMat = track(
    new THREE.MeshStandardMaterial({ map: spkMaps.cabinetMap, roughness: 0.78, metalness: 0.16 })
  );
  const grilleMat = track(
    new THREE.MeshStandardMaterial({
      map: spkMaps.grilleMap,
      normalMap: spkMaps.grilleNormal,
      roughness: 0.45,
      metalness: 0.65,
    })
  );
  const coneMat = track(
    new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.58, metalness: 0.22 })
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.94 })
  );
  const trussMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.24, metalness: 0.88 })
  );

  // 1. A-Frame Drawbar & Hitch Ring at Z=0 + Retractable Parking Jack Stand
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(0.085, 0.09, 1.56)), steelMat);
    beam.position.set(side * 0.34, 0.55, 0.78);
    beam.rotation.y = side * -0.39;
    bodyPivot.add(beam);
  }
  const hitchEye = new THREE.Mesh(track(new THREE.TorusGeometry(0.085, 0.026, 8, 16)), chromeMat);
  hitchEye.rotation.x = Math.PI / 2;
  hitchEye.position.set(0, 0.54, 0.02);
  bodyPivot.add(hitchEye);

  const jackStandMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.05, 0.54, 10)), chromeMat);
  jackStandMesh.position.set(0, 0.46, 0.68);
  bodyPivot.add(jackStandMesh);

  // 2. Sculpted Chamfered Trailer Bed Chassis & Curved Side Railings
  const deck = new THREE.Mesh(track(createRoundedBoxGeometry(2.38, 0.18, 4.35, 0.05, 0.02)), deckMat);
  deck.position.set(0, 0.62, 3.5);
  deck.castShadow = !isSoftwareGl;
  deck.receiveShadow = true;
  bodyPivot.add(deck);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(track(createRoundedBoxGeometry(0.09, 0.25, 4.36, 0.03, 0.015)), redAccentMat);
    rail.position.set(side * 1.22, 0.68, 3.5);
    bodyPivot.add(rail);

    // Sculpted Tandem Fender Arch covering trailer bogie wheels
    const bogieArch = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.32, 0.14, 1.72, 0.06, 0.02)),
      steelMat
    );
    bogieArch.position.set(side * 1.15, 0.8, 3.55);
    bodyPivot.add(bogieArch);
  }

  // 3. Sculpted Dual-Axle Trailer Wheels (R = 0.38)
  const tireTexSet = createTireTextureSet(maxAnisotropy);
  track(tireTexSet.map);
  track(tireTexSet.normalMap);
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      map: tireTexSet.map,
      normalMap: tireTexSet.normalMap,
      color: 0x191d22,
      roughness: 0.88,
    })
  );
  const sidewallMat = track(new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.78 }));
  const wheelSpinMeshes: THREE.Object3D[] = [];
  const wheelRadius = 0.38;
  for (const zPos of [3.05, 4.05]) {
    for (const side of [-1, 1] as const) {
      const { spinGroup } = buildSculptedHighwayWheel({
        outerSign: side,
        radius: wheelRadius,
        width: 0.26,
        rimRadius: 0.21,
        dual: false,
        tireMat,
        sidewallMat,
        rimMat: chromeMat,
        darkMat: steelMat,
        chromeMat,
        lugCount: 6,
        track,
      });
      spinGroup.position.set(side * 1.15, wheelRadius, zPos);
      group.add(spinGroup);
      wheelSpinMeshes.push(spinGroup);
    }
  }

  // 4. Sculpted Dual-18" Subwoofer & Mid-Top Cabinets with Real Lathe Cones
  const speakerCones: THREE.Mesh[] = [];
  const speakerRingMats: THREE.MeshStandardMaterial[] = [];

  for (const side of [-1, 1]) {
    const ringMatSub = track(
      new THREE.MeshStandardMaterial({
        color: 0xff2e93,
        emissive: 0xff2e93,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      })
    );
    const ringMatTop = track(
      new THREE.MeshStandardMaterial({
        color: 0x00e5ff,
        emissive: 0x00e5ff,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      })
    );
    speakerRingMats.push(ringMatSub, ringMatTop);

    const subCab = buildSculptedSpeakerCabinet({
      width: 0.76,
      height: 1.12,
      depth: 0.84,
      coneOffsetsY: [-0.27, 0.27],
      coneRadius: 0.23,
      cabinetMat,
      grilleMat,
      coneMat,
      chromeMat,
      ringMat: ringMatSub,
      track,
    });
    subCab.group.position.set(side * 0.78, 1.27, 4.95);
    bodyPivot.add(subCab.group);
    speakerCones.push(...subCab.cones);

    const topCab = buildSculptedSpeakerCabinet({
      width: 0.7,
      height: 0.96,
      depth: 0.68,
      coneOffsetsY: [-0.21, 0.21],
      coneRadius: 0.175,
      cabinetMat,
      grilleMat,
      coneMat,
      chromeMat,
      ringMat: ringMatTop,
      track,
    });
    topCab.group.position.set(side * 0.78, 2.34, 4.88);
    bodyPivot.add(topCab.group);
    speakerCones.push(...topCab.cones);
  }

  // Center Amplifier Racks + VU Bars + DJ Console
  const ampRack = new THREE.Mesh(track(createRoundedBoxGeometry(0.76, 0.95, 0.68, 0.04, 0.015)), cabinetMat);
  ampRack.position.set(0, 1.18, 4.4);
  bodyPivot.add(ampRack);

  const ampVuMats: THREE.MeshStandardMaterial[] = [];
  for (let r = 0; r < 4; r++) {
    const vuMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 0.9,
      })
    );
    ampVuMats.push(vuMat);
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.64, 0.05, 0.04)), vuMat);
    bar.position.set(0, 0.9 + r * 0.18, 4.75);
    bodyPivot.add(bar);
  }

  const consoleDesk = new THREE.Mesh(track(createRoundedBoxGeometry(1.42, 0.78, 0.75, 0.04, 0.02)), cabinetMat);
  consoleDesk.position.set(0, 1.1, 2.25);
  bodyPivot.add(consoleDesk);
  for (const jSide of [-0.34, 0.34]) {
    const jog = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 18)), chromeMat);
    jog.position.set(jSide, 1.51, 2.25);
    bodyPivot.add(jog);
  }

  // 5. Dynamic LED Matrix Screen
  const ledCanvas = document.createElement('canvas');
  ledCanvas.width = 512;
  ledCanvas.height = 256;
  const ledScreenCtx = ledCanvas.getContext('2d')!;
  ledScreenCtx.fillStyle = '#090d16';
  ledScreenCtx.fillRect(0, 0, 512, 256);
  const ledScreenTex = track(new THREE.CanvasTexture(ledCanvas));
  ledScreenTex.colorSpace = THREE.SRGBColorSpace;
  ledScreenTex.anisotropy = maxAnisotropy;

  const ledScreenMat = track(
    new THREE.MeshStandardMaterial({
      map: ledScreenTex,
      emissiveMap: ledScreenTex,
      emissive: 0xffffff,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    })
  );
  const screenBackHousing = new THREE.Mesh(track(createRoundedBoxGeometry(1.66, 0.92, 0.14, 0.03, 0.015)), steelMat);
  screenBackHousing.position.set(0, 2.38, 4.78);
  bodyPivot.add(screenBackHousing);

  const screenFront = new THREE.Mesh(track(new THREE.PlaneGeometry(1.54, 0.8)), ledScreenMat);
  screenFront.position.set(0, 2.38, 4.86);
  bodyPivot.add(screenFront);

  // 6. Real Triangulated 4-Chord Aluminum Box Truss Arch
  for (const side of [-1, 1]) {
    const pillar = buildAluminumBoxTruss(2.52, 0.18, trussMat, track);
    pillar.position.set(side * 1.14, 1.96, 4.65);
    bodyPivot.add(pillar);
  }
  const topTruss = buildAluminumBoxTruss(2.44, 0.18, trussMat, track);
  topTruss.rotation.z = Math.PI / 2;
  topTruss.position.set(0, 3.22, 4.65);
  bodyPivot.add(topTruss);

  const rgbStripMats: THREE.MeshStandardMaterial[] = [];
  const stripPlacements: [number, number, number, number, number, number][] = [
    [-1.24, 0.78, 3.5, 0.04, 0.05, 4.25],
    [1.24, 0.78, 3.5, 0.04, 0.05, 4.25],
    [0, 3.31, 4.66, 2.38, 0.05, 0.05],
    [0, 0.78, 5.66, 2.38, 0.06, 0.05],
  ];
  for (const [x, y, z, w, h, d] of stripPlacements) {
    const sMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x00e5ff,
        emissive: 0x00e5ff,
        emissiveIntensity: 1.4,
      })
    );
    rgbStripMats.push(sMat);
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), sMat);
    bar.position.set(x, y, z);
    bodyPivot.add(bar);
  }

  const movingHeads: MovingHeadRig[] = [];
  for (const side of [-0.72, 0.72]) {
    const yokePivot = new THREE.Group();
    yokePivot.position.set(side, 3.38, 4.65);
    const yokeU = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 0.14, 0.1)), steelMat);
    yokePivot.add(yokeU);
    const headPivot = new THREE.Group();
    const housing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.105, 0.125, 0.24, 14)), cabinetMat);
    housing.rotation.x = Math.PI / 2;
    headPivot.add(housing);

    const lensMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xff2e93,
        emissiveIntensity: 2.0,
      })
    );
    const lens = new THREE.Mesh(track(new THREE.CircleGeometry(0.095, 14)), lensMat);
    lens.position.z = 0.125;
    headPivot.add(lens);

    const beamGeo = track(new THREE.ConeGeometry(1.6, 15, 14, 1, true));
    beamGeo.translate(0, -7.5, 0);
    beamGeo.rotateX(-Math.PI / 2);
    const beamMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xff2e93,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.z = 0.14;
    headPivot.add(beamMesh);

    yokePivot.add(headPivot);
    bodyPivot.add(yokePivot);
    movingHeads.push({ yokePivot, headPivot, beamMesh, beamMat, lensMat });
  }

  const laserBeams: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseYaw: number }[] = [];
  const laserSpecs = [
    { x: -0.35, color: 0x22d3ee, yaw: -0.32 },
    { x: -0.12, color: 0x4ade80, yaw: -0.1 },
    { x: 0.12, color: 0xf43f5e, yaw: 0.1 },
    { x: 0.35, color: 0x38bdf8, yaw: 0.32 },
  ];
  for (const ls of laserSpecs) {
    const lGeo = track(new THREE.CylinderGeometry(0.015, 0.06, 16, 6, 1, true));
    lGeo.translate(0, 8, 0);
    lGeo.rotateX(Math.PI / 2);
    const lMat = track(
      new THREE.MeshBasicMaterial({
        color: ls.color,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const lMesh = new THREE.Mesh(lGeo, lMat);
    lMesh.position.set(ls.x, 3.12, 4.72);
    lMesh.rotation.y = ls.yaw;
    lMesh.rotation.x = -0.22;
    bodyPivot.add(lMesh);
    laserBeams.push({ mesh: lMesh, mat: lMat, baseYaw: ls.yaw });
  }

  const strobeMats: THREE.MeshStandardMaterial[] = [];
  for (const sx of [-0.95, 0.95]) {
    const stMat = track(
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0 })
    );
    strobeMats.push(stMat);
    const stMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.1, 0.08)), stMat);
    stMesh.position.set(sx, 2.95, 4.72);
    bodyPivot.add(stMesh);
  }

  const stagePointLight = new THREE.PointLight(0xff2e93, 2.5, 24, 1.5);
  stagePointLight.position.set(0, 3.0, 5.2);
  bodyPivot.add(stagePointLight);

  const smokeParticles: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const sMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      })
    );
    const sMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 8, 8)), sMat);
    sMesh.position.set(i % 2 === 0 ? -0.9 : 0.9, 0.9, 5.15);
    bodyPivot.add(sMesh);
    smokeParticles.push({ mesh: sMesh, mat: sMat, phase: i / 6 });
  }

  const trailerCamAnchor = new THREE.Object3D();
  trailerCamAnchor.position.set(2.8, 3.1, 12.2);
  group.add(trailerCamAnchor);

  const stageDeckAnchor = new THREE.Object3D();
  stageDeckAnchor.position.set(0, 2.1, 4.6);
  group.add(stageDeckAnchor);

  return {
    group,
    bodyPivot,
    jackStandMesh,
    wheelSpinMeshes,
    speakerCones,
    speakerRingMats,
    rgbStripMats,
    movingHeads,
    laserBeams,
    strobeMats,
    ampVuMats,
    ledScreenTex,
    ledScreenCtx,
    ledScreenMat,
    stagePointLight,
    smokeParticles,
    trailerCamAnchor,
    stageDeckAnchor,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Articulated hitch & suspension physics for DJ Trailer towed by Tractor
 */
export class TrailerPhysics {
  public pos = new THREE.Vector3();
  public yaw = 0;
  public pitch = 0;
  public roll = 0;
  public attached = true;
  public wheelSpin = 0;
  public hitchAngleRad = 0;

  private readonly axleOffsetFromHitch = 3.55;
  private prevPos = new THREE.Vector3();

  public snapBehindTractor(tractorPos: THREE.Vector3, tractorYaw: number): void {
    this.yaw = tractorYaw;
    const hitchWorldX = tractorPos.x + Math.sin(tractorYaw) * 1.94;
    const hitchWorldZ = tractorPos.z + Math.cos(tractorYaw) * 1.94;
    this.pos.set(hitchWorldX, tractorPos.y, hitchWorldZ);
    this.prevPos.copy(this.pos);
    this.hitchAngleRad = 0;
  }

  public update(
    dt: number,
    tractorPos: THREE.Vector3,
    tractorYaw: number,
    tractorSpeedMps: number,
    groundHeightAt: (x: number, z: number) => number,
    trailerModel: BuiltDJTrailer | null,
    quality: GraphicsQuality
  ): void {
    const hitchX = tractorPos.x + Math.sin(tractorYaw) * 1.94;
    const hitchZ = tractorPos.z + Math.cos(tractorYaw) * 1.94;

    if (this.attached) {
      const prevAxleX = this.pos.x + Math.sin(this.yaw) * this.axleOffsetFromHitch;
      const prevAxleZ = this.pos.z + Math.cos(this.yaw) * this.axleOffsetFromHitch;

      this.pos.x = hitchX;
      this.pos.z = hitchZ;

      const dx = prevAxleX - hitchX;
      const dz = prevAxleZ - hitchZ;
      const len = Math.hypot(dx, dz);
      if (len > 0.001) {
        let newYaw = Math.atan2(dx, dz);
        let diff = newYaw - tractorYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxArticulation = 1.18;
        if (Math.abs(diff) > maxArticulation) {
          diff = Math.sign(diff) * maxArticulation;
          newYaw = tractorYaw + diff;
        }
        this.hitchAngleRad = diff;
        this.yaw = newYaw;
      }

      const rearAxleX = this.pos.x + Math.sin(this.yaw) * this.axleOffsetFromHitch;
      const rearAxleZ = this.pos.z + Math.cos(this.yaw) * this.axleOffsetFromHitch;
      const hFront = tractorPos.y;
      const hRear = groundHeightAt(rearAxleX, rearAxleZ);
      this.pos.y = hFront;
      const targetPitch = Math.atan2(hRear - hFront, this.axleOffsetFromHitch);
      this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 10);

      const targetRoll = -this.hitchAngleRad * Math.min(1, Math.abs(tractorSpeedMps) / 14) * 0.05;
      this.roll += (targetRoll - this.roll) * Math.min(1, dt * 8);

      const moved = Math.hypot(this.pos.x - this.prevPos.x, this.pos.z - this.prevPos.z);
      const sign = tractorSpeedMps >= 0 ? -1 : 1;
      this.wheelSpin += sign * (moved / 0.38);
      this.prevPos.copy(this.pos);
    } else {
      const hFront = groundHeightAt(this.pos.x, this.pos.z);
      this.pos.y = hFront;
      this.pitch *= Math.exp(-dt * 6);
      this.roll *= Math.exp(-dt * 6);
    }

    if (trailerModel) {
      trailerModel.group.position.copy(this.pos);
      trailerModel.group.rotation.set(0, this.yaw, 0);
      trailerModel.bodyPivot.rotation.set(this.pitch, 0, this.roll);
      trailerModel.jackStandMesh.position.y = this.attached ? 0.64 : 0.27;
      trailerModel.wheelSpinMeshes.forEach((w) => {
        w.rotation.x = this.wheelSpin;
      });

      if (quality === 'low') {
        trailerModel.stagePointLight.intensity = 0;
      }
    }
  }
}
