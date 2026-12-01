import * as THREE from 'three';
import { BusId, BusSpec } from '../types/game';
import {
  CockpitClusterRenderer,
  createAutomotivePaintPBRMaps,
  createBusLiveryTexture,
  createCockpitClusterRenderer,
  createContactShadowTexture,
  createDestinationBoardTexture,
  createEngineLouverTexture,
  createNumberPlateTexture,
  createTireTextureSet,
} from './textures';
import {
  buildSculptedHighwayWheel,
  createRoundedBoxGeometry,
} from './vehicleGeometry';

export interface WindshieldUniforms {
  uRainWetness: { value: number };
  uRainTime: { value: number };
  uWiperSweep: { value: number };
  uWipersOn: { value: number };
  uSkyReflectColor: { value: THREE.Color };
}

export interface BuiltBus {
  group: THREE.Group;
  bodyPivot: THREE.Group; // heaves, pitches & rolls on air suspension
  steeringWheelPivot: THREE.Group;
  gearStickPivot: THREE.Group;
  frontLeftSteer: THREE.Group;
  frontRightSteer: THREE.Group;
  wheelMountGroups: THREE.Group[]; // vertical suspension travel mounts
  wheelSpinMeshes: THREE.Object3D[];
  wiperLeft: THREE.Object3D;
  wiperRight: THREE.Object3D;
  doorLeafFront: THREE.Group;
  doorLeafRear: THREE.Group;
  headlightSpots: THREE.SpotLight[];
  headlightLensMat: THREE.MeshStandardMaterial;
  headlightBeamMeshes: THREE.Mesh[];
  brakeLightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  leftIndMat: THREE.MeshStandardMaterial;
  rightIndMat: THREE.MeshStandardMaterial;
  interiorLight: THREE.PointLight;
  clusterMat: THREE.MeshStandardMaterial;
  cabinDomeMat: THREE.MeshStandardMaterial;
  paintMaterials: THREE.MeshPhysicalMaterial[];
  glassMaterials: THREE.MeshPhysicalMaterial[];
  chromeMat: THREE.MeshStandardMaterial;
  windshieldUniforms: WindshieldUniforms;
  cockpitCluster: CockpitClusterRenderer;
  driverCamAnchor: THREE.Object3D;
  hoodCamAnchor: THREE.Object3D;
  chaseCamAnchor: THREE.Object3D;
  dispose: () => void;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getShadowTexture(): THREE.CanvasTexture {
  if (!sharedShadowTex) {
    sharedShadowTex = createContactShadowTexture();
  }
  return sharedShadowTex;
}

/**
 * Helper to create a sculpted side skirt 2D shape in (z, y) with smooth semicircular
 * wheel-arch cutouts and subtle entrance door cutout.
 */
function createSideSkirtGeometry(
  zFront: number,
  zRear: number,
  yBot: number,
  yTop: number,
  axleZs: number[],
  archRadius: number,
  thickness: number,
  doorCutout?: { zMin: number; zMax: number }
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Walk bottom edge from front (zFront) to rear (zRear)
  shape.moveTo(zFront, yBot);

  const sortedAxles = [...axleZs].sort((a, b) => a - b);

  // Optional curb-side entrance stepwell notch ahead of front axle or behind it
  let curZ = zFront;
  const stepNotchBot = yBot - 0.22;

  if (doorCutout && doorCutout.zMax < sortedAxles[0] - archRadius) {
    shape.lineTo(doorCutout.zMin, yBot);
    shape.lineTo(doorCutout.zMin, stepNotchBot);
    shape.lineTo(doorCutout.zMax, stepNotchBot);
    shape.lineTo(doorCutout.zMax, yBot);
    curZ = doorCutout.zMax;
  }

  for (const az of sortedAxles) {
    if (doorCutout && doorCutout.zMin > curZ && doorCutout.zMax < az - archRadius) {
      shape.lineTo(doorCutout.zMin, yBot);
      shape.lineTo(doorCutout.zMin, stepNotchBot);
      shape.lineTo(doorCutout.zMax, stepNotchBot);
      shape.lineTo(doorCutout.zMax, yBot);
    }

    const aStart = az - archRadius;
    const aEnd = az + archRadius;
    shape.lineTo(aStart, yBot);
    // Arch semicircle over wheel center (az, 0.52)
    const archCenterY = 0.52;
    shape.absarc(az, archCenterY, archRadius, Math.PI, 0, true);
    shape.lineTo(aEnd, yBot);
    curZ = aEnd;
  }

  if (doorCutout && doorCutout.zMin >= curZ) {
    shape.lineTo(doorCutout.zMin, yBot);
    shape.lineTo(doorCutout.zMin, stepNotchBot);
    shape.lineTo(doorCutout.zMax, stepNotchBot);
    shape.lineTo(doorCutout.zMax, yBot);
  }

  shape.lineTo(zRear, yBot);
  shape.lineTo(zRear, yTop);
  shape.lineTo(zFront, yTop);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 16,
  });

  // Rotate so shape X (zCoord) aligns with +Z and extrude depth aligns with +X
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/**
 * Helper to create a curved roof crown cross-section in (x, y) extruded along Z.
 */
function createRoundedRoofGeometry(W: number, L: number, crownHeight: number): THREE.ExtrudeGeometry {
  const hw = W / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.quadraticCurveTo(hw, crownHeight, hw - 0.34, crownHeight);
  shape.quadraticCurveTo(0, crownHeight + 0.14, -hw + 0.34, crownHeight);
  shape.quadraticCurveTo(-hw, crownHeight, -hw, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: L - 0.54,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -(L - 0.54) / 2);
  return geo;
}

/**
 * Helper to create a curved wheel-arch rubber flare lip around an axle.
 */
function createWheelArchFlareGeometry(archRadius: number, flareWidth: number): THREE.ExtrudeGeometry {
  const outerR = archRadius + 0.095;
  const innerR = archRadius - 0.015;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, Math.PI * 0.04, Math.PI * 0.96, false);
  shape.absarc(0, 0, innerR, Math.PI * 0.96, Math.PI * 0.04, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: flareWidth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.rotateY(-Math.PI / 2);
  return geo;
}

export function buildBusModel(
  spec: BusSpec,
  destinationEnglishText: string,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  destinationKannadaText = 'ಕರ್ನಾಟಕ ರಾಜ್ಯ ರಸ್ತೆ ಸಾರಿಗೆ'
): BuiltBus {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const halfL = L / 2;
  const halfW = W / 2;
  const wheelRadius = 0.52;
  const frontWheelWidth = 0.31;
  const rearWheelWidth = 0.46; // Dual rear tire assembly

  const isVolvoOrPremium = spec.bodyStyle === 'volvo_coach' || spec.bodyStyle === 'volvo_city';
  const isExpress = spec.bodyStyle === 'express';
  const isCity = spec.bodyStyle === 'city_bus' || spec.bodyStyle === 'volvo_city';
  const rakeSlopeOffset = isVolvoOrPremium ? 0.24 : isExpress ? 0.16 : 0.09;

  // Ground contact shadow plane
  const shadowGeo = track(new THREE.PlaneGeometry(W * 1.52, L * 1.18));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: getShadowTexture(),
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  group.add(shadowPlane);

  // PBR Textures & Materials
  const liveryTex = track(createBusLiveryTexture(spec.id, maxAnisotropy));
  const boardTex = track(
    createDestinationBoardTexture(destinationEnglishText, maxAnisotropy, destinationKannadaText)
  );
  const plateTex = track(createNumberPlateTexture(spec.plateNumber, maxAnisotropy));
  const tireTexSet = createTireTextureSet(maxAnisotropy);
  track(tireTexSet.map);
  track(tireTexSet.normalMap);
  const paintPbr = createAutomotivePaintPBRMaps(maxAnisotropy);
  track(paintPbr.normalMap);
  track(paintPbr.roughnessMap);
  const louverTex = track(createEngineLouverTexture(maxAnisotropy, spec.primaryColor));

  const sideMat = track(
    new THREE.MeshPhysicalMaterial({
      map: liveryTex,
      normalMap: paintPbr.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: paintPbr.roughnessMap,
      roughness: isVolvoOrPremium ? 0.22 : 0.34,
      metalness: isVolvoOrPremium ? 0.32 : 0.16,
      clearcoat: isVolvoOrPremium ? 0.92 : 0.58,
      clearcoatRoughness: 0.12,
    })
  );

  const primaryPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.primaryColor),
      normalMap: paintPbr.normalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughnessMap: paintPbr.roughnessMap,
      roughness: isVolvoOrPremium ? 0.22 : 0.34,
      metalness: isVolvoOrPremium ? 0.3 : 0.16,
      clearcoat: isVolvoOrPremium ? 0.92 : 0.58,
      clearcoatRoughness: 0.12,
    })
  );

  const secondaryPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.secondaryColor),
      normalMap: paintPbr.normalMap,
      normalScale: new THREE.Vector2(0.12, 0.12),
      roughnessMap: paintPbr.roughnessMap,
      roughness: 0.32,
      metalness: 0.14,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    })
  );

  const accentPaintMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.accentColor),
      roughness: 0.34,
      metalness: 0.26,
    })
  );

  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b2330,
      roughness: 0.68,
      metalness: 0.16,
    })
  );

  const darkUnderMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f141c,
      roughness: 0.88,
      metalness: 0.12,
    })
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.15,
      metalness: 0.9,
    })
  );

  const alloyRimMat = track(
    new THREE.MeshStandardMaterial({
      color: isVolvoOrPremium ? 0xdbeafe : 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.84,
    })
  );

  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x141619,
      roughness: 0.9,
      metalness: 0.04,
    })
  );

  const tireTreadMat = track(
    new THREE.MeshStandardMaterial({
      map: tireTexSet.map,
      normalMap: tireTexSet.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.88,
      metalness: 0.04,
    })
  );

  const windshieldUniforms: WindshieldUniforms = {
    uRainWetness: { value: 0 },
    uRainTime: { value: 0 },
    uWiperSweep: { value: -0.35 },
    uWipersOn: { value: 0 },
    uSkyReflectColor: { value: new THREE.Color(0x93c5fd) },
  };

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: spec.tintedGlass ? 0x0b1622 : 0x64748b,
      roughness: 0.05,
      metalness: 0.14,
      transparent: true,
      opacity: isSoftwareGl ? 0.48 : spec.tintedGlass ? 0.58 : 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.52,
    })
  );

  const windshieldGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.04,
      metalness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.2 : 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 1.52,
    })
  );

  windshieldGlassMat.customProgramCacheKey = () => 'bus_windshield_rain_v1';
  windshieldGlassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uRainWetness = windshieldUniforms.uRainWetness;
    shader.uniforms.uRainTime = windshieldUniforms.uRainTime;
    shader.uniforms.uWiperSweep = windshieldUniforms.uWiperSweep;
    shader.uniforms.uWipersOn = windshieldUniforms.uWipersOn;
    shader.uniforms.uSkyReflectColor = windshieldUniforms.uSkyReflectColor;

    shader.vertexShader =
      'varying vec2 vWsUv;\nvarying vec3 vWsWorldPos;\nvarying vec3 vWsWorldNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWsUv = uv;
        vWsWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWsWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader =
      `uniform float uRainWetness;
      uniform float uRainTime;
      uniform float uWiperSweep;
      uniform float uWipersOn;
      uniform vec3 uSkyReflectColor;
      varying vec2 vWsUv;
      varying vec3 vWsWorldPos;
      varying vec3 vWsWorldNormal;

      float wsHash(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float wsDropLayer(vec2 uv, float scale, float t) {
        vec2 st = uv * vec2(scale * 1.85, scale);
        st.y += t * 0.42;
        vec2 id = floor(st);
        vec2 gv = fract(st) - 0.5;
        float n = wsHash(id);
        vec2 dropPos = vec2((n - 0.5) * 0.55, sin(t * 2.2 + n * 6.28) * 0.22);
        float d = length((gv - dropPos) * vec2(1.0, 1.65));
        float drop = smoothstep(0.16, 0.04, d) * step(0.32, n);
        float trail = smoothstep(0.08, 0.015, abs(gv.x - dropPos.x)) *
                      smoothstep(dropPos.y, dropPos.y + 0.36, gv.y) *
                      smoothstep(0.5, 0.0, gv.y) * step(0.52, n);
        return clamp(drop + trail * 0.55, 0.0, 1.0);
      }

      float wsWiperArcMask(vec2 uv, vec2 pivot, float sweepAngle) {
        vec2 d = uv - pivot;
        float r = length(d);
        float ang = atan(d.x, d.y);
        float radial = smoothstep(0.08, 0.12, r) * smoothstep(0.76, 0.68, r);
        float angMask = smoothstep(-0.55, -0.45, ang) * smoothstep(0.95, 0.85, ang);
        float bladeDist = abs(ang - sweepAngle);
        float wipeTrail = smoothstep(0.02, 0.42, bladeDist);
        return radial * angMask * (1.0 - wipeTrail * 0.88);
      }
      \n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `vec3 wsView = normalize(cameraPosition - vWsWorldPos);
        float wsFresnel = pow(1.0 - clamp(abs(dot(wsView, normalize(vWsWorldNormal))), 0.0, 1.0), 2.3);
        vec3 wsRefl = uSkyReflectColor * (0.28 * wsFresnel);
        outgoingLight += wsRefl;
        diffuseColor.a = max(diffuseColor.a, wsFresnel * 0.34);

        if (uRainWetness > 0.02) {
          float drops = wsDropLayer(vWsUv, 14.0, uRainTime * 0.55) +
                        wsDropLayer(vWsUv + vec2(0.37, 0.71), 24.0, uRainTime * 0.85) * 0.65;
          drops = clamp(drops, 0.0, 1.0) * uRainWetness;
          if (uWipersOn > 0.5) {
            float m1 = wsWiperArcMask(vWsUv, vec2(0.32, 0.05), -uWiperSweep);
            float m2 = wsWiperArcMask(vWsUv, vec2(0.68, 0.05), -uWiperSweep);
            float cleared = clamp(m1 + m2, 0.0, 1.0);
            drops *= mix(1.0, 0.14, cleared);
          }
          outgoingLight += uSkyReflectColor * (drops * 0.75) + vec3(0.92, 0.96, 1.0) * (drops * 0.42);
          diffuseColor.a = clamp(diffuseColor.a + drops * 0.42, 0.18, 0.78);
        }
        #include <opaque_fragment>`
      );
  };

  const interiorFloorMat = track(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.86, metalness: 0.05 })
  );
  const interiorWallMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78, metalness: 0.04 })
  );

  const seatHex =
    spec.corporation === 'BMTC'
      ? 0x0369a1
      : isVolvoOrPremium
        ? 0x1d4ed8
        : spec.corporation === 'KKRTC'
          ? 0x0f766e
          : 0x991b1b;
  const seatCushionHex =
    spec.corporation === 'BMTC' || isVolvoOrPremium
      ? 0x1e3a8a
      : spec.corporation === 'KKRTC'
        ? 0x134e4a
        : 0x450a0a;

  const seatMat = track(
    new THREE.MeshPhysicalMaterial({
      color: seatHex,
      roughness: 0.82,
      metalness: 0.02,
      sheen: 0.55,
      sheenRoughness: 0.65,
    })
  );
  const seatCushionMat = track(
    new THREE.MeshStandardMaterial({
      color: seatCushionHex,
      roughness: 0.86,
      metalness: 0.02,
    })
  );

  // =========================================================================
  // 1. CHASSIS FRAME, SUSPENSION CROSSMEMBERS & CABIN FLOOR DECK
  // =========================================================================
  const floorY = isCity ? 0.66 : 0.78;
  const skirtBotY = isCity ? 0.44 : 0.56;
  const beltlineY = floorY + 0.94;
  const roofBaseY = H - 0.34;

  const frameRailGeo = track(new THREE.BoxGeometry(0.16, 0.22, L - 0.9));
  const railFrameL = new THREE.Mesh(frameRailGeo, darkUnderMat);
  railFrameL.position.set(-0.52, 0.46, 0);
  const railFrameR = new THREE.Mesh(frameRailGeo, darkUnderMat);
  railFrameR.position.set(0.52, 0.46, 0);
  bodyPivot.add(railFrameL, railFrameR);

  const underPanGeo = track(new THREE.BoxGeometry(W - 0.32, 0.16, L - 0.6));
  const underMesh = new THREE.Mesh(underPanGeo, darkUnderMat);
  underMesh.position.set(0, floorY - 0.12, 0);
  underMesh.castShadow = true;
  bodyPivot.add(underMesh);

  const floorGeo = track(new THREE.BoxGeometry(W - 0.18, 0.07, L - 0.34));
  const floorMesh = new THREE.Mesh(floorGeo, interiorFloorMat);
  floorMesh.position.set(0, floorY, 0);
  floorMesh.receiveShadow = true;
  bodyPivot.add(floorMesh);

  // =========================================================================
  // 2. SCULPTED SIDE SKIRTS WITH TRUE WHEEL-ARCH CUTOUTS + FLARED ARCHES
  // =========================================================================
  const frontAxleZ = -halfL + (isCity ? 2.1 : 1.95);
  const rearAxleZ = halfL - (spec.multiAxle ? 2.65 : 2.25);
  const archPositionsZ = spec.multiAxle
    ? [frontAxleZ, rearAxleZ, rearAxleZ + 1.24]
    : [frontAxleZ, rearAxleZ];
  const archRadius = 0.64;

  const doorCenterZ = -halfL + 1.08;
  const doorCutout = { zMin: doorCenterZ - 0.52, zMax: doorCenterZ + 0.52 };

  // Right Side (+X) Skirt
  const skirtRGeo = track(
    createSideSkirtGeometry(
      -halfL + 0.2,
      halfL - 0.2,
      skirtBotY,
      beltlineY,
      archPositionsZ,
      archRadius,
      0.09
    )
  );
  // Normalize Planar Side UVs across Z & Y so livery reads forward on BOTH sides
  const applySkirtSideUVs = (geo: THREE.BufferGeometry, flipU: boolean) => {
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const y = pos.getY(i);
      const rawU = (z + halfL) / L;
      const u = flipU ? 1 - rawU : rawU;
      const v = ((y - skirtBotY) / (beltlineY - skirtBotY)) * 0.55;
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
  };
  applySkirtSideUVs(skirtRGeo, true);

  const skirtRight = new THREE.Mesh(skirtRGeo, sideMat);
  skirtRight.position.x = halfW - 0.01;
  skirtRight.castShadow = true;
  skirtRight.receiveShadow = true;
  bodyPivot.add(skirtRight);

  // Left Curb Side (-X) Skirt (with entrance stepwell notch!)
  const skirtLGeo = track(
    createSideSkirtGeometry(
      -halfL + 0.2,
      halfL - 0.2,
      skirtBotY,
      beltlineY,
      archPositionsZ,
      archRadius,
      0.09,
      doorCutout
    )
  );
  applySkirtSideUVs(skirtLGeo, false);
  const skirtLeft = new THREE.Mesh(skirtLGeo, sideMat);
  skirtLeft.position.x = -halfW + 0.1;
  skirtLeft.castShadow = true;
  skirtLeft.receiveShadow = true;
  bodyPivot.add(skirtLeft);

  // Interior Lower Wall Liners (hides exterior livery lettering inside passenger cabin)
  const innerWallH = beltlineY - floorY;
  const innerWallR = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.03, innerWallH, L - 0.7)),
    interiorWallMat
  );
  innerWallR.position.set(halfW - 0.11, floorY + innerWallH / 2, 0);
  const innerWallL = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.03, innerWallH, L - 1.9)),
    interiorWallMat
  );
  innerWallL.position.set(-halfW + 0.11, floorY + innerWallH / 2, 0.58);
  bodyPivot.add(innerWallR, innerWallL);

  // Recessed Wheel Well Liner Drums + Flared Fender Arch Lips + Mudflaps
  const wellLinerGeo = track(
    new THREE.CylinderGeometry(archRadius - 0.01, archRadius - 0.01, 0.55, 16, 1, true, 0, Math.PI)
  );
  wellLinerGeo.rotateZ(Math.PI / 2);
  wellLinerGeo.rotateX(-Math.PI / 2);
  const archFlareGeo = track(createWheelArchFlareGeometry(archRadius, 0.08));
  const mudflapGeo = track(new THREE.BoxGeometry(0.36, 0.34, 0.04));

  archPositionsZ.forEach((az) => {
    ([-1, 1] as const).forEach((side) => {
      const liner = new THREE.Mesh(wellLinerGeo, darkUnderMat);
      liner.position.set(side * (halfW - 0.32), wheelRadius, az);
      bodyPivot.add(liner);

      const flare = new THREE.Mesh(archFlareGeo, trimMat);
      flare.position.set(side > 0 ? halfW + 0.025 : -halfW + 0.055, wheelRadius, az);
      bodyPivot.add(flare);

      const flap = new THREE.Mesh(mudflapGeo, rubberMat);
      flap.position.set(side * (halfW - 0.24), 0.29, az + 0.64);
      bodyPivot.add(flap);
    });
  });

  // Chrome & Yellow Side Beltline Rubbing Strips
  const stripGeo = track(new THREE.BoxGeometry(0.045, 0.055, L - 0.44));
  const stripL = new THREE.Mesh(stripGeo, chromeMat);
  stripL.position.set(-halfW - 0.004, beltlineY - 0.06, 0);
  const stripR = stripL.clone();
  stripR.position.x = halfW + 0.004;
  bodyPivot.add(stripL, stripR);

  // =========================================================================
  // 3. ROUNDED CORNER PILLARS, SCULPTED ROOF CROWN & FRONT/REAR CAPS
  // =========================================================================
  // 4 Vertical Rounded Corner Quarters (Front-Left, Front-Right, Rear-Left, Rear-Right)
  const cornerR = 0.24;
  const cornerH = roofBaseY - skirtBotY;
  const cornerGeo = track(new THREE.CylinderGeometry(cornerR, cornerR, cornerH, 10, 1, false, 0, Math.PI / 2));

  const placeCorner = (xSign: -1 | 1, zSign: -1 | 1, rotOffset: number, mat: THREE.Material) => {
    const c = new THREE.Mesh(cornerGeo, mat);
    c.position.set(
      xSign * (halfW - cornerR),
      skirtBotY + cornerH / 2,
      zSign * (halfL - cornerR)
    );
    c.rotation.y = rotOffset;
    c.castShadow = true;
    bodyPivot.add(c);
  };
  placeCorner(-1, -1, Math.PI, primaryPaintMat);
  placeCorner(1, -1, Math.PI / 2, primaryPaintMat);
  placeCorner(1, 1, 0, primaryPaintMat);
  placeCorner(-1, 1, -Math.PI / 2, primaryPaintMat);

  // Sculpted Curved Roof Crown (ExtrudeGeometry with curved shoulder edges)
  const crownH = 0.28;
  const roofCrownGeo = track(createRoundedRoofGeometry(W - 0.06, L, crownH));
  const roofCrown = new THREE.Mesh(roofCrownGeo, isVolvoOrPremium ? primaryPaintMat : secondaryPaintMat);
  roofCrown.position.set(0, roofBaseY, 0);
  roofCrown.castShadow = true;
  roofCrown.receiveShadow = true;
  bodyPivot.add(roofCrown);

  // Upper Window Valance Headers along both flanks (creates recessed framed window bays)
  const cantrailH = 0.22;
  const cantrailGeo = track(new THREE.BoxGeometry(0.1, cantrailH, L - 0.56));
  const cantrailL = new THREE.Mesh(cantrailGeo, secondaryPaintMat);
  cantrailL.position.set(-halfW + 0.05, roofBaseY - cantrailH / 2 + 0.04, 0);
  const cantrailR = cantrailL.clone();
  cantrailR.position.x = halfW - 0.05;
  bodyPivot.add(cantrailL, cantrailR);

  // Interior Ceiling Trim
  const ceilingMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(W - 0.26, L - 0.55)), interiorWallMat);
  ceilingMesh.rotation.x = Math.PI / 2;
  ceilingMesh.position.set(0, roofBaseY - 0.04, 0);
  bodyPivot.add(ceilingMesh);

  // Front Sun-Visor Aerodynamic Brow + Amber Roof Clearance Marker Lights
  const visorMesh = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.28, 0.1, 0.26)), accentPaintMat);
  visorMesh.position.set(0, roofBaseY + 0.02, -halfL - 0.06);
  visorMesh.rotation.x = 0.22;
  bodyPivot.add(visorMesh);

  const markerMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.1 })
  );
  const markerGeo = track(new THREE.BoxGeometry(0.12, 0.06, 0.06));
  [-0.78, 0, 0.78].forEach((mx) => {
    const mF = new THREE.Mesh(markerGeo, markerMat);
    mF.position.set(mx, roofBaseY + 0.19, -halfL + 0.08);
    bodyPivot.add(mF);
  });

  // Rooftop Equipment by Corporation & Bus Type
  if (spec.hasAcPod) {
    // Sleek Aerodynamic Volvo / Vajra AC Condenser Pod with Dual Intake Grilles
    const podShape = new THREE.Shape();
    podShape.moveTo(-2.3, 0);
    podShape.lineTo(2.3, 0);
    podShape.quadraticCurveTo(2.4, 0.28, 1.9, 0.3);
    podShape.lineTo(-1.85, 0.3);
    podShape.quadraticCurveTo(-2.45, 0.26, -2.3, 0);

    const acGeo = track(
      new THREE.ExtrudeGeometry(podShape, {
        depth: 1.62,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 2,
      })
    );
    acGeo.rotateY(-Math.PI / 2);
    acGeo.translate(0.81, 0, 0);

    const acPod = new THREE.Mesh(acGeo, secondaryPaintMat);
    acPod.position.set(0, roofBaseY + crownH - 0.02, -0.2);
    acPod.castShadow = true;

    const acGrille = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 0.05, 3.1)), trimMat);
    acGrille.position.set(0, roofBaseY + crownH + 0.28, -0.2);
    bodyPivot.add(acPod, acGrille);
  } else if (spec.bodyStyle === 'city_bus') {
    const ventGeo = track(new THREE.BoxGeometry(0.95, 0.09, 0.85));
    const vent1 = new THREE.Mesh(ventGeo, secondaryPaintMat);
    vent1.position.set(0, roofBaseY + crownH + 0.06, -1.6);
    const vent2 = new THREE.Mesh(ventGeo, secondaryPaintMat);
    vent2.position.set(0, roofBaseY + crownH + 0.06, 1.8);
    bodyPivot.add(vent1, vent2);
  } else {
    // Authentic KSRTC / NWKRTC / KKRTC Tubular Steel Roof Luggage Carrier + Rear Access Ladder
    const railL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.028, L * 0.56, 8)), trimMat);
    railL.rotation.x = Math.PI / 2;
    railL.position.set(-halfW + 0.3, roofBaseY + crownH + 0.14, 0.85);
    const railR = railL.clone();
    railR.position.x = halfW - 0.3;

    const railBack = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.028, W - 0.6, 8)), trimMat);
    railBack.rotation.z = Math.PI / 2;
    railBack.position.set(0, roofBaseY + crownH + 0.14, 0.85 + L * 0.28);

    const railFront = railBack.clone();
    railFront.position.z = 0.85 - L * 0.28;
    bodyPivot.add(railL, railR, railBack, railFront);

    // Crossbar slats on luggage rack
    const slatGeo = track(new THREE.BoxGeometry(W - 0.64, 0.035, 0.06));
    for (let k = 0; k < 5; k++) {
      const slat = new THREE.Mesh(slatGeo, chromeMat);
      slat.position.set(0, roofBaseY + crownH + 0.08, 0.85 - L * 0.22 + k * ((L * 0.44) / 4));
      bodyPivot.add(slat);
    }

    // Rear Steel Roof Ladder on right-rear (+X)
    const ladderRailGeo = track(new THREE.CylinderGeometry(0.018, 0.018, H - 1.2, 6));
    const ladL = new THREE.Mesh(ladderRailGeo, chromeMat);
    ladL.position.set(halfW - 0.68, floorY + (H - 1.2) / 2 - 0.05, halfL + 0.03);
    const ladR = ladL.clone();
    ladR.position.x = halfW - 0.42;
    bodyPivot.add(ladL, ladR);
    const rungGeo = track(new THREE.BoxGeometry(0.28, 0.025, 0.025));
    for (let r = 0; r < 6; r++) {
      const rung = new THREE.Mesh(rungGeo, chromeMat);
      rung.position.set(halfW - 0.55, floorY + 0.25 + r * 0.38, halfL + 0.03);
      bodyPivot.add(rung);
    }
  }

  // =========================================================================
  // 4. SCULPTED AERODYNAMIC FRONT COWL, BUMPER, CHROME GRILLE & WINDSHIELD
  // =========================================================================
  const frontMaskH = beltlineY - skirtBotY;
  // Sculpted lower front cowl (ExtrudeGeometry with curved vertical nose belly & rounded bevels)
  const frontCowlShape = new THREE.Shape();
  frontCowlShape.moveTo(-halfL + 0.38, skirtBotY);
  frontCowlShape.lineTo(-halfL - 0.04, skirtBotY + 0.06);
  frontCowlShape.quadraticCurveTo(-halfL - 0.12, skirtBotY + frontMaskH * 0.48, -halfL + 0.02, beltlineY);
  frontCowlShape.lineTo(-halfL + 0.38, beltlineY);
  frontCowlShape.closePath();

  const frontCowlW = W - 0.24;
  const frontCowlGeo = track(
    new THREE.ExtrudeGeometry(frontCowlShape, {
      depth: frontCowlW,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.06,
      bevelSegments: 3,
      curveSegments: 10,
    })
  );
  frontCowlGeo.rotateY(-Math.PI / 2);
  frontCowlGeo.translate(frontCowlW * 0.5, 0, 0);
  const frontMask = new THREE.Mesh(frontCowlGeo, primaryPaintMat);
  frontMask.castShadow = true;
  frontMask.receiveShadow = true;
  bodyPivot.add(frontMask);

  // Contrasting KSRTC/Corporation Nose Belt Band
  const frontBand = new THREE.Mesh(
    track(createRoundedBoxGeometry(W - 0.24, 0.22, 0.08, 0.05, 0.015)),
    secondaryPaintMat
  );
  frontBand.position.set(0, beltlineY - 0.13, -halfL - 0.02);
  bodyPivot.add(frontBand);

  // Contoured Wrap-Around Molded Front Bumper + Recessed Air Dam + Chrome Tow Hooks
  const bumperMat = isExpress || isVolvoOrPremium ? primaryPaintMat : trimMat;
  const bumperShape = new THREE.Shape();
  const bHW = halfW - 0.04;
  bumperShape.moveTo(-bHW, 0.16);
  bumperShape.lineTo(bHW, 0.16);
  bumperShape.quadraticCurveTo(bHW + 0.04, -0.08, bHW - 0.16, -0.14);
  bumperShape.lineTo(-bHW + 0.16, -0.14);
  bumperShape.quadraticCurveTo(-bHW - 0.04, -0.08, -bHW, 0.16);
  bumperShape.closePath();

  const bumperMainGeo = track(
    new THREE.ExtrudeGeometry(bumperShape, {
      depth: 0.3,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 10,
    })
  );
  bumperMainGeo.rotateX(Math.PI / 2);
  const bumperMain = new THREE.Mesh(bumperMainGeo, bumperMat);
  bumperMain.position.set(0, 0.63, -halfL + 0.02);
  bumperMain.castShadow = true;
  bodyPivot.add(bumperMain);

  const lowerIntakeGrille = new THREE.Mesh(
    track(createRoundedBoxGeometry(W * 0.44, 0.16, 0.08, 0.03, 0.01)),
    darkUnderMat
  );
  lowerIntakeGrille.position.set(0, 0.44, -halfL - 0.11);
  bodyPivot.add(lowerIntakeGrille);

  // Twin Chrome Tow Eyes
  const towGeo = track(new THREE.TorusGeometry(0.035, 0.012, 8, 12));
  [-0.55, 0.55].forEach((tx) => {
    const tow = new THREE.Mesh(towGeo, chromeMat);
    tow.position.set(tx, 0.34, -halfL - 0.09);
    bodyPivot.add(tow);
  });

  // Recessed Radiator Grille Housing + Horizontal Chrome Slats + Central Emblem Badge
  const grilleY = isVolvoOrPremium ? 0.9 : 1.02;
  const grilleH = isVolvoOrPremium ? 0.24 : 0.42;
  const grilleHousing = new THREE.Mesh(
    track(createRoundedBoxGeometry(W * 0.52, grilleH, 0.07, 0.04, 0.015)),
    darkUnderMat
  );
  grilleHousing.position.set(0, grilleY, -halfL - 0.065);
  bodyPivot.add(grilleHousing);

  const slatCount = isVolvoOrPremium ? 2 : 4;
  const slatBarGeo = track(createRoundedBoxGeometry(W * 0.48, 0.028, 0.045, 0.01, 0.006));
  for (let s = 0; s < slatCount; s++) {
    const bar = new THREE.Mesh(slatBarGeo, chromeMat);
    bar.position.set(0, (isVolvoOrPremium ? 0.85 : 0.88) + s * 0.088, -halfL - 0.085);
    bodyPivot.add(bar);
  }
  const badgeDisc = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 18)).rotateX(Math.PI / 2),
    chromeMat
  );
  badgeDisc.position.set(0, grilleY + (isVolvoOrPremium ? 0.02 : 0.04), -halfL - 0.1);
  const badgeCore = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.05, 0.05, 0.036, 16)).rotateX(Math.PI / 2),
    accentPaintMat
  );
  badgeCore.position.copy(badgeDisc.position);
  bodyPivot.add(badgeDisc, badgeCore);

  // Yellow HSRP KA Number Plate (Front & Rear)
  const plateMat = track(new THREE.MeshBasicMaterial({ map: plateTex }));
  const plateFrameGeo = track(createRoundedBoxGeometry(0.6, 0.17, 0.03, 0.02, 0.008));
  const frontPlateFrame = new THREE.Mesh(plateFrameGeo, trimMat);
  frontPlateFrame.position.set(0, 0.54, -halfL - 0.16);
  const frontPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(0.55, 0.13)), plateMat);
  frontPlate.rotation.y = Math.PI;
  frontPlate.position.set(0, 0.54, -halfL - 0.178);
  bodyPivot.add(frontPlateFrame, frontPlate);

  // Raked Sloped Windshield Frame, Gasket, A-Pillars & Dual-Line Kannada/English Destination Board
  const pillarH = roofBaseY - beltlineY - 0.12;
  const pillarCenterY = beltlineY + pillarH / 2;
  const windshieldTilt = Math.atan2(rakeSlopeOffset, pillarH);

  // Sloped A-pillars (chamfered)
  const aPillarLen = Math.hypot(pillarH, rakeSlopeOffset) + 0.14;
  const aPillarGeo = track(createRoundedBoxGeometry(0.11, aPillarLen, 0.14, 0.03, 0.015));
  const aPillarL = new THREE.Mesh(aPillarGeo, trimMat);
  aPillarL.position.set(-halfW + 0.11, pillarCenterY, -halfL + 0.07 + rakeSlopeOffset * 0.5);
  aPillarL.rotation.x = -windshieldTilt;
  const aPillarR = new THREE.Mesh(aPillarGeo, trimMat);
  aPillarR.position.set(halfW - 0.11, pillarCenterY, -halfL + 0.07 + rakeSlopeOffset * 0.5);
  aPillarR.rotation.x = -windshieldTilt;
  bodyPivot.add(aPillarL, aPillarR);

  // Windshield Top & Bottom Perimeter Rubber Seals
  const wsTopGasket = new THREE.Mesh(
    track(createRoundedBoxGeometry(W - 0.22, 0.07, 0.08, 0.02, 0.01)),
    rubberMat
  );
  wsTopGasket.position.set(0, roofBaseY - 0.25, -halfL + 0.04 + rakeSlopeOffset * 0.9);
  const wsBotGasket = new THREE.Mesh(
    track(createRoundedBoxGeometry(W - 0.22, 0.07, 0.08, 0.02, 0.01)),
    rubberMat
  );
  wsBotGasket.position.set(0, beltlineY + 0.02, -halfL + 0.01);
  bodyPivot.add(wsTopGasket, wsBotGasket);

  // Split 2-piece windshield rubber mullion on non-Volvo state buses
  if (!isVolvoOrPremium) {
    const centerMullion = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.06, aPillarLen - 0.12, 0.075, 0.015, 0.008)),
      rubberMat
    );
    centerMullion.position.set(0, pillarCenterY - 0.03, -halfL + 0.04 + rakeSlopeOffset * 0.5);
    centerMullion.rotation.x = -windshieldTilt;
    bodyPivot.add(centerMullion);
  }

  // Sculpted Upper Destination Board Header + Glowing Kannada/English LED Matrix
  const headerMesh = new THREE.Mesh(
    track(createRoundedBoxGeometry(W - 0.28, 0.34, 0.34, 0.08, 0.03)),
    primaryPaintMat
  );
  headerMesh.position.set(0, roofBaseY - 0.11, -halfL + 0.12 + rakeSlopeOffset);
  bodyPivot.add(headerMesh);

  const boardMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.78, 0.25)),
    track(new THREE.MeshBasicMaterial({ map: boardTex }))
  );
  boardMesh.rotation.y = Math.PI;
  boardMesh.position.set(0, roofBaseY - 0.11, -halfL - 0.065 + rakeSlopeOffset);
  bodyPivot.add(boardMesh);

  // Front Sloped Windshield Glass
  const windshield = new THREE.Mesh(
    track(new THREE.PlaneGeometry(W - 0.3, aPillarLen - 0.14)),
    windshieldGlassMat
  );
  windshield.rotation.y = Math.PI;
  windshield.rotation.x = windshieldTilt;
  windshield.position.set(0, pillarCenterY, -halfL + 0.05 + rakeSlopeOffset * 0.5);
  windshield.renderOrder = 2;
  bodyPivot.add(windshield);

  // =========================================================================
  // 5. SCULPTED REAR BULKHEAD, ENGINE COMPARTMENT LOUVERS, EXHAUST & REAR GLASS
  // =========================================================================
  const rearLowerH = beltlineY - skirtBotY + 0.16;
  const rearLower = new THREE.Mesh(
    track(createRoundedBoxGeometry(W - 0.24, rearLowerH, 0.34, 0.09, 0.04)),
    primaryPaintMat
  );
  rearLower.position.set(0, skirtBotY + rearLowerH / 2, halfL - 0.14);
  rearLower.castShadow = true;
  rearLower.receiveShadow = true;
  bodyPivot.add(rearLower);

  // Wrap-Around Rear Bumper + Red/White Safety Chevron Reflectors + Dual Chrome Tailpipes
  const rearBumper = new THREE.Mesh(
    track(createRoundedBoxGeometry(W - 0.18, 0.3, 0.28, 0.08, 0.03)),
    bumperMat
  );
  rearBumper.position.set(0, 0.52, halfL - 0.01);
  rearBumper.castShadow = true;
  bodyPivot.add(rearBumper);

  const refRedMat = track(
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.35 })
  );
  const refWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }));
  for (let r = 0; r < 6; r++) {
    const tape = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.14, 0.05, 0.02)),
      r % 2 === 0 ? refRedMat : refWhiteMat
    );
    tape.position.set(-0.35 + r * 0.14, 0.4, halfL + 0.13);
    bodyPivot.add(tape);
  }

  // Twin curved chrome exhaust tailpipes
  [-halfW + 0.44, -halfW + 0.58].forEach((ex) => {
    const exhaustPipe = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.042, 0.046, 0.42, 12)),
      chromeMat
    );
    exhaustPipe.rotation.x = Math.PI / 2;
    exhaustPipe.position.set(ex, 0.35, halfL + 0.04);
    bodyPivot.add(exhaustPipe);
  });

  // Rear Engine Compartment Door with Beveled Frame, Louvers & T-Latches
  const engineDoorFrame = new THREE.Mesh(
    track(createRoundedBoxGeometry(W * 0.66, 0.78, 0.05, 0.04, 0.015)),
    trimMat
  );
  engineDoorFrame.position.set(0, skirtBotY + 0.54, halfL + 0.018);
  bodyPivot.add(engineDoorFrame);

  const engineDoorMat = track(
    new THREE.MeshStandardMaterial({
      map: louverTex,
      roughness: 0.45,
      metalness: 0.28,
    })
  );
  const engineDoor = new THREE.Mesh(track(new THREE.PlaneGeometry(W * 0.62, 0.72)), engineDoorMat);
  engineDoor.position.set(0, skirtBotY + 0.54, halfL + 0.046);
  bodyPivot.add(engineDoor);

  const rearPlateFrame = new THREE.Mesh(plateFrameGeo, trimMat);
  rearPlateFrame.position.set(0, 0.56, halfL + 0.135);
  const rearPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(0.55, 0.13)), plateMat);
  rearPlate.position.set(0, 0.56, halfL + 0.153);
  bodyPivot.add(rearPlateFrame, rearPlate);

  // Rear Upper Pillars, Sculpted Rear Header & Framed Rear Windshield
  const rearUpperH = roofBaseY - (skirtBotY + rearLowerH);
  const rearUpperCenterY = skirtBotY + rearLowerH + rearUpperH / 2;
  const rearPillarGeo = track(createRoundedBoxGeometry(0.38, rearUpperH + 0.04, 0.24, 0.05, 0.02));
  const rearPillarL = new THREE.Mesh(rearPillarGeo, secondaryPaintMat);
  rearPillarL.position.set(-halfW + 0.32, rearUpperCenterY, halfL - 0.11);
  const rearPillarR = rearPillarL.clone();
  rearPillarR.position.x = halfW - 0.32;
  const rearHeader = new THREE.Mesh(
    track(createRoundedBoxGeometry(W - 0.28, 0.32, 0.28, 0.06, 0.025)),
    primaryPaintMat
  );
  rearHeader.position.set(0, roofBaseY - 0.14, halfL - 0.12);
  const rearGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(W - 1.06, rearUpperH - 0.28)),
    glassMat
  );
  rearGlass.position.set(0, rearUpperCenterY - 0.1, halfL - 0.01);
  rearGlass.renderOrder = 2;
  bodyPivot.add(rearPillarL, rearPillarR, rearHeader, rearGlass);

  // =========================================================================
  // 6. INDIVIDUAL FRAMED PASSENGER WINDOWS & VERTICAL MULLIONS
  // =========================================================================
  const numBays = 6;
  const sideWinH = roofBaseY - beltlineY - cantrailH + 0.04;
  const sideWinCenterY = beltlineY + sideWinH / 2;
  const winStartZ = -halfL + 0.5 + rakeSlopeOffset;
  const winEndZ = halfL - 0.45;
  const baySpanZ = (winEndZ - winStartZ) / numBays;

  const mullionGeo = track(createRoundedBoxGeometry(0.085, sideWinH + 0.06, 0.11, 0.02, 0.01));
  const sashGeo = track(new THREE.BoxGeometry(0.045, 0.036, baySpanZ - 0.12));
  const bayGlassGeo = track(new THREE.PlaneGeometry(baySpanZ - 0.1, sideWinH - 0.04));

  for (let b = 0; b <= numBays; b++) {
    const zPos = winStartZ + b * baySpanZ;
    const mR = new THREE.Mesh(mullionGeo, secondaryPaintMat);
    mR.position.set(halfW - 0.048, sideWinCenterY, zPos);
    bodyPivot.add(mR);

    if (b !== 1) {
      const mL = new THREE.Mesh(mullionGeo, secondaryPaintMat);
      mL.position.set(-halfW + 0.048, sideWinCenterY, zPos);
      bodyPivot.add(mL);
    }

    if (b < numBays) {
      const bayMidZ = zPos + baySpanZ / 2;
      const gR = new THREE.Mesh(bayGlassGeo, glassMat);
      gR.rotation.y = Math.PI / 2;
      gR.position.set(halfW - 0.035, sideWinCenterY, bayMidZ);
      gR.renderOrder = 2;
      bodyPivot.add(gR);

      if (!isVolvoOrPremium) {
        const sR = new THREE.Mesh(sashGeo, chromeMat);
        sR.position.set(halfW - 0.03, sideWinCenterY + 0.18, bayMidZ);
        bodyPivot.add(sR);
      }

      if (b > 0) {
        const gL = new THREE.Mesh(bayGlassGeo, glassMat);
        gL.rotation.y = -Math.PI / 2;
        gL.position.set(-halfW + 0.035, sideWinCenterY, bayMidZ);
        gL.renderOrder = 2;
        bodyPivot.add(gL);

        if (!isVolvoOrPremium) {
          const sL = new THREE.Mesh(sashGeo, chromeMat);
          sL.position.set(-halfW + 0.03, sideWinCenterY + 0.18, bayMidZ);
          bodyPivot.add(sL);
        }
      }
    }
  }

  // =========================================================================
  // 7. WORKING 2-LEAF FOLDING PASSENGER DOOR + STEPWELL + GRAB RAILS
  // =========================================================================
  const doorH = sideWinH + 0.96;
  const doorY = skirtBotY - 0.18 + doorH / 2;

  const buildDoorLeaf = (zOff: number): THREE.Group => {
    const leaf = new THREE.Group();
    const frame = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.065, doorH, 0.45, 0.02, 0.008)),
      secondaryPaintMat
    );
    const windowCut = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.92, 0.32)), glassMat);
    windowCut.position.y = 0.28;
    windowCut.renderOrder = 3;
    const seal = new THREE.Mesh(track(new THREE.BoxGeometry(0.085, doorH, 0.04)), rubberMat);
    seal.position.z = zOff < 0 ? 0.22 : -0.22;
    leaf.add(frame, windowCut, seal);
    leaf.position.set(-halfW + 0.04, doorY, doorCenterZ + zOff);
    bodyPivot.add(leaf);
    return leaf;
  };

  const doorLeafFront = buildDoorLeaf(-0.23);
  const doorLeafRear = buildDoorLeaf(0.23);

  const step1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.06, 0.98)), trimMat);
  step1.position.set(-halfW + 0.22, skirtBotY - 0.18, doorCenterZ);
  const step2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.06, 0.98)), accentPaintMat);
  step2.position.set(-halfW + 0.44, skirtBotY, doorCenterZ);
  const entryRail = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 1.15, 8)), chromeMat);
  entryRail.position.set(-halfW + 0.36, floorY + 0.5, doorCenterZ + 0.42);
  bodyPivot.add(step1, step2, entryRail);

  // =========================================================================
  // 8. ARTICULATED TUBULAR WING MIRRORS + WIPERS + RHD COCKPIT & SEATS
  // =========================================================================
  const mirrorGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.05,
      metalness: 0.96,
    })
  );
  const buildMirror = (side: 1 | -1) => {
    const mGroup = new THREE.Group();
    const topCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.16, 0.04),
      new THREE.Vector3(side * 0.2, 0.24, -0.06),
      new THREE.Vector3(side * 0.36, 0.16, -0.14),
    ]);
    const topArm = new THREE.Mesh(track(new THREE.TubeGeometry(topCurve, 10, 0.018, 8, false)), chromeMat);
    const botCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.2, 0.02),
      new THREE.Vector3(side * 0.2, -0.24, -0.08),
      new THREE.Vector3(side * 0.36, -0.18, -0.14),
    ]);
    const botArm = new THREE.Mesh(track(new THREE.TubeGeometry(botCurve, 10, 0.018, 8, false)), chromeMat);

    const headPivot = new THREE.Group();
    headPivot.position.set(side * 0.36, -0.01, -0.14);
    headPivot.rotation.y = side * -0.26;

    const mainHousing = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.21, 0.42, 0.08, 0.04, 0.015)),
      trimMat
    );
    const mainGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(0.16, 0.35)), mirrorGlassMat);
    mainGlass.position.z = 0.044;

    const spotHousing = new THREE.Mesh(
      track(createRoundedBoxGeometry(0.17, 0.14, 0.07, 0.03, 0.012)),
      trimMat
    );
    spotHousing.position.set(0, -0.3, 0.01);
    const spotGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(0.13, 0.11)), mirrorGlassMat);
    spotGlass.position.set(0, -0.3, 0.048);

    headPivot.add(mainHousing, mainGlass, spotHousing, spotGlass);
    mGroup.add(topArm, botArm, headPivot);
    mGroup.position.set(side * halfW, beltlineY + 0.44, -halfL + 0.14);
    bodyPivot.add(mGroup);
  };
  buildMirror(1);
  buildMirror(-1);

  const intMirror = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.32, 0.1, 0.04, 0.02, 0.008)),
    chromeMat
  );
  intMirror.position.set(0.35, roofBaseY - 0.34, -halfL + 0.32);
  intMirror.rotation.y = -0.25;
  bodyPivot.add(intMirror);

  // Dual Windshield Wipers with pantograph blade detail
  const wiperGeo = track(new THREE.BoxGeometry(0.038, 0.92, 0.028));
  wiperGeo.translate(0, 0.44, 0);
  const wiperLeft = new THREE.Mesh(wiperGeo, trimMat);
  wiperLeft.position.set(-0.55, beltlineY + 0.03, -halfL + 0.01);
  wiperLeft.rotation.z = -0.35;
  const wiperRight = new THREE.Mesh(wiperGeo, trimMat);
  wiperRight.position.set(0.58, beltlineY + 0.03, -halfL + 0.01);
  wiperRight.rotation.z = -0.35;
  bodyPivot.add(wiperLeft, wiperRight);

  // Driver Cabin (Indian Right-Hand Drive at +X)
  const driverX = 0.68;
  const dashZ = -halfL + 0.62;

  const dashMesh = new THREE.Mesh(
    track(createRoundedBoxGeometry(W - 0.36, 0.52, 0.58, 0.06, 0.02)),
    trimMat
  );
  dashMesh.position.set(0, floorY + 0.56, dashZ);
  bodyPivot.add(dashMesh);

  const binnacleHood = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.68, 0.24, 0.34, 0.06, 0.02)),
    trimMat
  );
  binnacleHood.position.set(driverX, floorY + 0.94, dashZ + 0.02);
  bodyPivot.add(binnacleHood);

  const cockpitCluster = createCockpitClusterRenderer(maxAnisotropy);
  track(cockpitCluster.texture);
  const clusterMat = track(
    new THREE.MeshStandardMaterial({
      map: cockpitCluster.texture,
      emissiveMap: cockpitCluster.texture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.85,
      roughness: 0.35,
      metalness: 0.08,
    })
  );
  const clusterMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(0.58, 0.22)), clusterMat);
  clusterMesh.position.set(driverX, floorY + 0.93, dashZ + 0.19);
  clusterMesh.rotation.x = -0.32;
  bodyPivot.add(clusterMesh);

  const colShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.042, 0.052, 0.42, 10)), trimMat);
  colShaft.position.set(driverX, floorY + 0.82, dashZ + 0.25);
  colShaft.rotation.x = -0.88;
  const indStalk = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.018, 0.02)), trimMat);
  indStalk.position.set(driverX - 0.14, floorY + 0.92, dashZ + 0.3);
  bodyPivot.add(colShaft, indStalk);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(driverX, floorY + 0.96, dashZ + 0.35);
  steeringWheelPivot.rotation.x = 0.56;
  bodyPivot.add(steeringWheelPivot);

  const rimMesh = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.024, 10, 28)), rubberMat);
  const hubGeo = track(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 14));
  hubGeo.rotateX(Math.PI / 2);
  const hubMesh = new THREE.Mesh(hubGeo, trimMat);
  const hornPad = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 0.055, 14)), accentPaintMat);
  hornPad.rotation.x = Math.PI / 2;
  const spokeMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.032, 0.022)), trimMat);
  const spokeVMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.038, 0.23, 0.022)), trimMat);
  spokeVMesh.position.y = -0.11;
  steeringWheelPivot.add(rimMesh, hubMesh, hornPad, spokeMesh, spokeVMesh);

  const gearStickPivot = new THREE.Group();
  gearStickPivot.position.set(driverX - 0.38, floorY + 0.43, dashZ + 0.58);
  const stickBoot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.065, 0.12, 10)), rubberMat);
  stickBoot.position.y = 0.06;
  const stickRod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.018, 0.44, 8)), chromeMat);
  stickRod.position.y = 0.22;
  const stickKnob = new THREE.Mesh(track(new THREE.SphereGeometry(0.038, 10, 10)), trimMat);
  stickKnob.position.y = 0.44;
  gearStickPivot.add(stickBoot, stickRod, stickKnob);
  bodyPivot.add(gearStickPivot);

  // Driver Ergonomic Bolstered Seat + Partition + Overhead Handrails
  const dSeatBase = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.54, 0.14, 0.52, 0.04, 0.018)),
    seatCushionMat
  );
  dSeatBase.position.set(driverX, floorY + 0.43, dashZ + 0.85);
  const dSeatBack = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.5, 0.76, 0.13, 0.05, 0.018)),
    seatMat
  );
  dSeatBack.position.set(driverX, floorY + 0.82, dashZ + 1.07);
  const dHeadrest = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.28, 0.22, 0.11, 0.04, 0.015)),
    seatCushionMat
  );
  dHeadrest.position.set(driverX, floorY + 1.3, dashZ + 1.07);
  const partition = new THREE.Mesh(
    track(createRoundedBoxGeometry(0.95, 1.02, 0.06, 0.04, 0.01)),
    trimMat
  );
  partition.position.set(driverX - 0.05, floorY + 0.62, dashZ + 1.32);
  bodyPivot.add(dSeatBase, dSeatBack, dHeadrest, partition);

  const railGeo = track(new THREE.CylinderGeometry(0.018, 0.018, L - 2.6, 8));
  railGeo.rotateX(Math.PI / 2);
  const overheadL = new THREE.Mesh(railGeo, chromeMat);
  overheadL.position.set(-0.42, roofBaseY - 0.28, 0.4);
  const overheadR = overheadL.clone();
  overheadR.position.x = 0.42;
  bodyPivot.add(overheadL, overheadR);

  // Contoured Individual Passenger Seating Pairs (Chamfered Cushions + Bolstered Backrests)
  const numRows = Math.floor((L - 3.4) / 0.92);
  const seatBaseGeo = track(createRoundedBoxGeometry(0.41, 0.13, 0.44, 0.04, 0.016));
  const seatBackGeo = track(createRoundedBoxGeometry(0.4, 0.58, 0.1, 0.04, 0.016));
  const seatHandleGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 0.78, 8)).rotateZ(Math.PI / 2);

  for (let r = 0; r < numRows; r++) {
    const zRow = -halfL + 2.4 + r * 0.92;
    ([-0.68, 0.68] as const).forEach((sx) => {
      ([-0.22, 0.22] as const).forEach((dx) => {
        const base = new THREE.Mesh(seatBaseGeo, seatCushionMat);
        base.position.set(sx + dx, floorY + 0.34, zRow);
        const back = new THREE.Mesh(seatBackGeo, seatMat);
        back.position.set(sx + dx, floorY + 0.64, zRow + 0.18);
        back.rotation.x = 0.08;
        bodyPivot.add(base, back);
      });
      const handle = new THREE.Mesh(seatHandleGeo, chromeMat);
      handle.position.set(sx, floorY + 0.95, zRow + 0.2);
      bodyPivot.add(handle);
    });
  }

  // Passenger Cabin Ceiling Dome LED Light Strips
  const cabinDomeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.22,
      roughness: 0.25,
    })
  );
  const domeGeo = track(new THREE.BoxGeometry(0.08, 0.03, L - 3.2));
  const domeL = new THREE.Mesh(domeGeo, cabinDomeMat);
  domeL.position.set(-0.46, roofBaseY - 0.06, 0.35);
  const domeR = domeL.clone();
  domeR.position.x = 0.46;
  bodyPivot.add(domeL, domeR);

  const interiorLight = new THREE.PointLight(0xfef3c7, 0.4, 8, 2);
  interiorLight.position.set(0, roofBaseY - 0.22, 0);
  bodyPivot.add(interiorLight);

  // =========================================================================
  // 9. PROJECTOR HEADLIGHTS, FOG LAMPS, MULTI-CHAMBER TAIL LIGHTS & INDICATORS
  // =========================================================================
  const headlightLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 0.45,
      roughness: 0.06,
      metalness: 0.2,
    })
  );
  const brakeLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.4,
      roughness: 0.2,
    })
  );
  const reverseLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0xffffff,
      emissiveIntensity: 0.0,
      roughness: 0.18,
    })
  );
  const leftIndMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.22,
    })
  );
  const rightIndMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.22,
    })
  );

  const hlBezelGeo = track(createRoundedBoxGeometry(0.48, 0.23, 0.07, 0.05, 0.015));
  const hlReflectorGeo = track(new THREE.CylinderGeometry(0.068, 0.048, 0.05, 16)).rotateX(Math.PI / 2);
  const drlBarGeo = track(new THREE.BoxGeometry(0.36, 0.025, 0.04));
  const fogHousingGeo = track(new THREE.CylinderGeometry(0.088, 0.088, 0.05, 14)).rotateX(Math.PI / 2);
  const fogLensGeo = track(new THREE.CylinderGeometry(0.066, 0.066, 0.06, 14)).rotateX(Math.PI / 2);

  ([-1, 1] as const).forEach((side) => {
    const xPos = side * (halfW - 0.39);
    const housing = new THREE.Mesh(hlBezelGeo, darkUnderMat);
    housing.position.set(xPos, 0.88, -halfL - 0.055);
    bodyPivot.add(housing);

    // Twin Projector Bowls inside dark housing
    [-0.1, 0.1].forEach((px) => {
      const refl = new THREE.Mesh(hlReflectorGeo, chromeMat);
      refl.position.set(xPos + px, 0.89, -halfL - 0.078);
      const bulb = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.048, 12, 10)),
        headlightLensMat
      );
      bulb.scale.set(1, 1, 0.55);
      bulb.position.set(xPos + px, 0.89, -halfL - 0.09);
      bodyPivot.add(refl, bulb);
    });

    // Sweeping lower DRL / Glass Cover
    const drl = new THREE.Mesh(drlBarGeo, headlightLensMat);
    drl.position.set(xPos, 0.79, -halfL - 0.085);
    bodyPivot.add(drl);

    // Lower Bumper Fog Pod
    const fogFrame = new THREE.Mesh(fogHousingGeo, chromeMat);
    fogFrame.position.set(xPos * 0.88, 0.52, -halfL - 0.15);
    const fogLens = new THREE.Mesh(fogLensGeo, headlightLensMat);
    fogLens.position.set(xPos * 0.88, 0.52, -halfL - 0.155);
    bodyPivot.add(fogFrame, fogLens);
  });

  const headlightSpots: THREE.SpotLight[] = [];
  const headlightBeamMeshes: THREE.Mesh[] = [];
  const beamGeo = track(new THREE.ConeGeometry(2.8, 16, 16, 1, true));
  beamGeo.translate(0, -8, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  ([-1, 1] as const).forEach((side) => {
    const xPos = side * (halfW - 0.39);
    const spot = new THREE.SpotLight(0xfffbeb, 0, 62, Math.PI / 5.2, 0.45, 1.35);
    spot.position.set(xPos, 0.88, -halfL - 0.14);
    spot.target.position.set(xPos * 0.55, 0.1, -halfL - 30);
    bodyPivot.add(spot);
    bodyPivot.add(spot.target);
    headlightSpots.push(spot);

    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(xPos, 0.88, -halfL - 0.2);
    beam.visible = false;
    bodyPivot.add(beam);
    headlightBeamMeshes.push(beam);
  });

  // Rear Multi-Chamber Tail Lamp Housings + High-Mount 3rd Brake LED Strip
  const tlHousingGeo = track(createRoundedBoxGeometry(0.56, 0.22, 0.07, 0.04, 0.012));
  const tlGeo = track(createRoundedBoxGeometry(0.28, 0.15, 0.05, 0.025, 0.008));
  const revGeo = track(createRoundedBoxGeometry(0.13, 0.14, 0.05, 0.02, 0.008));
  const indGeo = track(createRoundedBoxGeometry(0.13, 0.14, 0.05, 0.02, 0.008));

  ([-1, 1] as const).forEach((s) => {
    const hBox = new THREE.Mesh(tlHousingGeo, trimMat);
    hBox.position.set(s * (halfW - 0.42), 0.92, halfL + 0.02);
    bodyPivot.add(hBox);
  });

  const tlLeft = new THREE.Mesh(tlGeo, brakeLightMat);
  tlLeft.position.set(-halfW + 0.42, 0.92, halfL + 0.038);
  const tlRight = new THREE.Mesh(tlGeo, brakeLightMat);
  tlRight.position.set(halfW - 0.42, 0.92, halfL + 0.038);
  const highBrake = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 0.06, 0.05)), brakeLightMat);
  highBrake.position.set(0, roofBaseY - 0.05, halfL + 0.02);

  const revL = new THREE.Mesh(revGeo, reverseLightMat);
  revL.position.set(-halfW + 0.63, 0.92, halfL + 0.038);
  const revR = new THREE.Mesh(revGeo, reverseLightMat);
  revR.position.set(halfW - 0.63, 0.92, halfL + 0.038);

  const indFL = new THREE.Mesh(indGeo, leftIndMat);
  indFL.position.set(-halfW + 0.15, 0.88, -halfL - 0.07);
  const indRL = new THREE.Mesh(indGeo, leftIndMat);
  indRL.position.set(-halfW + 0.21, 0.92, halfL + 0.038);
  const indFR = new THREE.Mesh(indGeo, rightIndMat);
  indFR.position.set(halfW - 0.15, 0.88, -halfL - 0.07);
  const indRR = new THREE.Mesh(indGeo, rightIndMat);
  indRR.position.set(halfW - 0.21, 0.92, halfL + 0.038);
  bodyPivot.add(tlLeft, tlRight, highBrake, revL, revR, indFL, indRL, indFR, indRR);

  // =========================================================================
  // 10. LATHE-SCULPTED RADIAL TIRES, DEEP-DISH RIMS & SUSPENSION STRUTS
  // =========================================================================
  const wheelSpinMeshes: THREE.Object3D[] = [];
  const wheelMountGroups: THREE.Group[] = [];

  const strutGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 0.48, 8));
  const airBellowGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10));

  const makeWheel = (x: number, z: number, steerable: boolean, isRearDual: boolean): THREE.Group => {
    const wWidth = isRearDual ? rearWheelWidth : frontWheelWidth;
    const outerSign: 1 | -1 = x > 0 ? 1 : -1;
    const mountGroup = new THREE.Group();
    mountGroup.position.set(x, wheelRadius, z);

    const steerGroup = new THREE.Group();
    const { spinGroup, caliperMount } = buildSculptedHighwayWheel({
      outerSign,
      radius: wheelRadius,
      width: wWidth,
      rimRadius: 0.31,
      dual: isRearDual,
      tireMat: tireTreadMat,
      sidewallMat: rubberMat,
      rimMat: alloyRimMat,
      darkMat: darkUnderMat,
      chromeMat,
      caliperMat: accentPaintMat,
      lugCount: 8,
      includeBrakeCaliper: steerable,
      track,
    });
    if (caliperMount) {
      steerGroup.add(caliperMount);
    }

    // Visible Air-Suspension Bellow & Shock Absorber Strut
    const strut = new THREE.Mesh(strutGeo, accentPaintMat);
    strut.position.set(-outerSign * 0.2, 0.38, 0);
    const bellow = new THREE.Mesh(airBellowGeo, rubberMat);
    bellow.position.set(-outerSign * 0.28, 0.32, 0.14);
    mountGroup.add(strut, bellow);

    steerGroup.add(spinGroup);
    mountGroup.add(steerGroup);
    group.add(mountGroup);

    wheelMountGroups.push(mountGroup);
    wheelSpinMeshes.push(spinGroup);
    return steerable ? steerGroup : mountGroup;
  };

  const wheelX = halfW - 0.19;
  const frontLeftSteer = makeWheel(-wheelX, frontAxleZ, true, false);
  const frontRightSteer = makeWheel(wheelX, frontAxleZ, true, false);
  makeWheel(-wheelX + 0.06, rearAxleZ, false, true);
  makeWheel(wheelX - 0.06, rearAxleZ, false, true);

  if (spec.multiAxle) {
    makeWheel(-wheelX + 0.06, rearAxleZ + 1.24, false, true);
    makeWheel(wheelX - 0.06, rearAxleZ + 1.24, false, true);
  }

  // =========================================================================
  // 11. CAMERA ANCHORS
  // =========================================================================
  const driverCamAnchor = new THREE.Object3D();
  driverCamAnchor.position.set(driverX, floorY + 1.32, dashZ + 0.84);
  bodyPivot.add(driverCamAnchor);

  const hoodCamAnchor = new THREE.Object3D();
  hoodCamAnchor.position.set(0, floorY + 1.12, -halfL - 0.15);
  bodyPivot.add(hoodCamAnchor);

  const chaseCamAnchor = new THREE.Object3D();
  chaseCamAnchor.position.set(0, H + 1.4, halfL + 8.5);
  group.add(chaseCamAnchor);

  return {
    group,
    bodyPivot,
    steeringWheelPivot,
    gearStickPivot,
    frontLeftSteer,
    frontRightSteer,
    wheelMountGroups,
    wheelSpinMeshes,
    wiperLeft,
    wiperRight,
    doorLeafFront,
    doorLeafRear,
    headlightSpots,
    headlightLensMat,
    headlightBeamMeshes,
    brakeLightMat,
    reverseLightMat,
    leftIndMat,
    rightIndMat,
    interiorLight,
    clusterMat,
    cabinDomeMat,
    paintMaterials: [sideMat, primaryPaintMat, secondaryPaintMat],
    glassMaterials: [glassMat, windshieldGlassMat],
    chromeMat,
    windshieldUniforms,
    cockpitCluster,
    driverCamAnchor,
    hoodCamAnchor,
    chaseCamAnchor,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export type TrafficVehicleKind = 'auto' | 'car' | 'truck' | 'bus' | 'motorcycle' | 'tractor';

export function buildTrafficVehicle(kind: TrafficVehicleKind): THREE.Group {
  const g = new THREE.Group();
  const shadowW = kind === 'motorcycle' ? 1.1 : kind === 'auto' ? 1.8 : 2.6;
  const shadowL =
    kind === 'motorcycle' ? 2.4 : kind === 'truck' || kind === 'bus' ? 8.8 : 4.5;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowW, shadowL),
    new THREE.MeshBasicMaterial({
      map: getShadowTexture(),
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  g.add(shadow);

  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.8 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 0.9,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.75,
  });

  if (kind === 'motorcycle') {
    const bikeColors = [0xdc2626, 0x1d4ed8, 0x111827, 0x0f766e];
    const bikeMat = new THREE.MeshStandardMaterial({
      color: bikeColors[Math.floor(Math.random() * bikeColors.length)],
      roughness: 0.28,
      metalness: 0.45,
    });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });

    const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12);
    wGeo.rotateZ(Math.PI / 2);
    const wFront = new THREE.Mesh(wGeo, rubberMat);
    wFront.position.set(0, 0.28, -0.72);
    const wRear = new THREE.Mesh(wGeo, rubberMat);
    wRear.position.set(0, 0.28, 0.72);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.36, 1.35), bikeMat);
    frame.position.set(0, 0.56, 0.02);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.52), bikeMat);
    tank.position.set(0, 0.82, -0.25);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.62), rubberMat);
    seat.position.set(0, 0.78, 0.28);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.12), rimMat);
    fork.position.set(0, 0.62, -0.58);
    fork.rotation.x = 0.28;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.08), rimMat);
    handle.position.set(0, 0.96, -0.45);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), headlightMat);
    hl.position.set(0, 0.85, -0.68);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.05), taillightMat);
    tl.position.set(0, 0.72, 0.75);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.26), jacketMat);
    torso.position.set(0, 1.15, 0.12);
    torso.rotation.x = 0.22;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), helmetMat);
    helmet.position.set(0, 1.54, 0.02);
    g.add(wFront, wRear, frame, tank, seat, fork, handle, hl, tl, torso, helmet);
  } else if (kind === 'auto') {
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.42 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.74, 2.3), greenMat);
    body.position.y = 0.56;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.76, 1.82), yellowMat);
    canopy.position.set(0, 1.28, 0.18);
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.62, 0.62), greenMat);
    cowl.position.set(0, 0.7, -1.04);
    cowl.rotation.x = 0.12;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.46, 0.06), glassMat);
    windshield.position.set(0, 1.26, -0.82);
    windshield.rotation.x = 0.22;
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.68, -1.36);

    const wGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12);
    wGeo.rotateZ(Math.PI / 2);
    const wF = new THREE.Mesh(wGeo, rubberMat);
    wF.position.set(0, 0.22, -1.0);
    const wL = new THREE.Mesh(wGeo, rubberMat);
    wL.position.set(-0.62, 0.22, 0.75);
    const wR = new THREE.Mesh(wGeo, rubberMat);
    wR.position.set(0.62, 0.22, 0.75);
    g.add(body, canopy, cowl, windshield, hl, wF, wL, wR);
  } else if (kind === 'car') {
    const colors = [0xf8fafc, 0x94a3b8, 0x1e40af, 0xb91c1c, 0x0f766e];
    const paint = new THREE.MeshPhysicalMaterial({
      color: colors[Math.floor(Math.random() * colors.length)],
      roughness: 0.24,
      metalness: 0.45,
      clearcoat: 0.8,
    });
    // Sculpted sedan silhouette with sloped hood, raked cabin & bumpers
    const shape = new THREE.Shape();
    shape.moveTo(-2.05, 0.28);
    shape.lineTo(2.05, 0.28);
    shape.lineTo(2.05, 0.85);
    shape.lineTo(1.5, 0.92);
    shape.lineTo(0.95, 1.44);
    shape.lineTo(-0.55, 1.44);
    shape.lineTo(-1.18, 0.94);
    shape.lineTo(-2.02, 0.74);
    shape.closePath();

    const carGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.72,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    carGeo.rotateY(-Math.PI / 2);
    carGeo.translate(0.86, 0, 0);
    const hull = new THREE.Mesh(carGeo, paint);
    hull.castShadow = true;

    const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.42, 1.85), glassMat);
    cabinGlass.position.set(0, 1.18, 0.16);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), headlightMat);
    hlL.position.set(-0.62, 0.64, -2.08);
    const hlR = hlL.clone();
    hlR.position.x = 0.62;
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), taillightMat);
    tlL.position.set(-0.62, 0.68, 2.08);
    const tlR = tlL.clone();
    tlR.position.x = 0.62;

    const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14);
    wGeo.rotateZ(Math.PI / 2);
    const rGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.24, 12);
    rGeo.rotateZ(Math.PI / 2);
    [
      [-0.86, -1.25],
      [0.86, -1.25],
      [-0.86, 1.25],
      [0.86, 1.25],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wGeo, rubberMat);
      w.position.set(wx, 0.32, wz);
      const r = new THREE.Mesh(rGeo, rimMat);
      r.position.set(wx, 0.32, wz);
      g.add(w, r);
    });
    g.add(hull, cabinGlass, hlL, hlR, tlL, tlR);
  } else if (kind === 'truck') {
    const cabMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42 });
    const cargoMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.78 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });

    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.85, 2.1), cabMat);
    cab.position.set(0, 1.38, -2.55);
    cab.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.65, 0.08), glassMat);
    windshield.position.set(0, 1.75, -3.6);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.38, 2.15, 5.2), cargoMat);
    cargo.position.set(0, 1.65, 1.2);
    cargo.castShadow = true;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.32, 0.55), stripeMat);
    crown.position.set(0, 2.45, -2.55);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.05), headlightMat);
    hlL.position.set(-0.8, 0.75, -3.62);
    const hlR = hlL.clone();
    hlR.position.x = 0.8;
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.05), taillightMat);
    tlL.position.set(-0.85, 0.75, 3.82);
    const tlR = tlL.clone();
    tlR.position.x = 0.85;

    const wGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.28, 14);
    wGeo.rotateZ(Math.PI / 2);
    [
      [-1.08, -2.4],
      [1.08, -2.4],
      [-1.08, 1.8],
      [1.08, 1.8],
      [-1.08, 2.9],
      [1.08, 2.9],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wGeo, rubberMat);
      w.position.set(wx, 0.46, wz);
      g.add(w);
    });
    g.add(cab, windshield, cargo, crown, hlL, hlR, tlL, tlR);
  } else if (kind === 'bus') {
    // Detailed AI KSRTC / State Intercity Coach
    const redMat = new THREE.MeshPhysicalMaterial({ color: 0xb91c1c, roughness: 0.34, clearcoat: 0.5 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf8f3e6, roughness: 0.4 });
    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.28, 10.2), redMat);
    lower.position.y = 1.12;
    lower.castShadow = true;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 10.0), creamMat);
    upper.position.y = 2.36;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.18, 9.7), redMat);
    roof.position.y = 3.04;
    const band = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.96, 8.8), glassMat);
    band.position.set(0, 2.34, -0.1);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(2.18, 1.0, 0.08), glassMat);
    ws.position.set(0, 2.32, -5.02);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.06), headlightMat);
    hlL.position.set(-0.85, 0.85, -5.12);
    const hlR = hlL.clone();
    hlR.position.x = 0.85;
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), taillightMat);
    tlL.position.set(-0.85, 0.9, 5.12);
    const tlR = tlL.clone();
    tlR.position.x = 0.85;

    const wGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.28, 14);
    wGeo.rotateZ(Math.PI / 2);
    const rGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.3, 12);
    rGeo.rotateZ(Math.PI / 2);
    [
      [-1.1, -3.2],
      [1.1, -3.2],
      [-1.1, 3.0],
      [1.1, 3.0],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wGeo, rubberMat);
      w.position.set(wx, 0.48, wz);
      const r = new THREE.Mesh(rGeo, rimMat);
      r.position.set(wx, 0.48, wz);
      g.add(w, r);
    });
    g.add(lower, upper, roof, band, ws, hlL, hlR, tlL, tlR);
  } else if (kind === 'tractor') {
    const tColors = [0xdc2626, 0x15803d, 0x1d4ed8, 0xea580c];
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: tColors[Math.floor(Math.random() * tColors.length)],
      roughness: 0.34,
      clearcoat: 0.55,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 2.7), darkMat);
    spine.position.set(0, 0.64, 0);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 1.55), bodyMat);
    hood.position.set(0, 1.15, -0.82);
    hood.castShadow = true;
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.95, 8), rimMat);
    exhaust.position.set(0.32, 1.82, -0.9);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.2), bodyMat);
    roof.position.set(0, 2.45, 0.65);

    const rearWGeo = new THREE.CylinderGeometry(0.66, 0.66, 0.38, 16);
    rearWGeo.rotateZ(Math.PI / 2);
    const frontWGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.22, 14);
    frontWGeo.rotateZ(Math.PI / 2);
    for (const side of [-1, 1]) {
      const rw = new THREE.Mesh(rearWGeo, rubberMat);
      rw.position.set(side * 0.78, 0.66, 0.86);
      const fw = new THREE.Mesh(frontWGeo, rubberMat);
      fw.position.set(side * 0.66, 0.38, -1.25);
      g.add(rw, fw);
    }
    const hlL = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), headlightMat);
    hlL.position.set(-0.46, 1.08, -1.62);
    const hlR = hlL.clone();
    hlR.position.x = 0.46;
    g.add(spine, hood, exhaust, roof, hlL, hlR);
  }

  return g;
}

export function buildPedestrianActor(): THREE.Group {
  const g = new THREE.Group();
  const shirtPalette = [0xf8fafc, 0xf59e0b, 0x0ea5e9, 0x10b981, 0xe11d48, 0xfacc15];
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtPalette[Math.floor(Math.random() * shirtPalette.length)],
    roughness: 0.85,
  });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x9a6b4a, roughness: 0.78 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.2), pantMat);
  legs.position.y = 0.36;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.22), shirtMat);
  torso.position.y = 1.0;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), skinMat);
  head.position.y = 1.44;
  g.add(legs, torso, head);
  return g;
}

export function getBusDisplayDestination(
  busId: BusId,
  origin: string,
  dest: string
): { english: string; kannada: string } {
  const shortDest = dest.toUpperCase();
  const shortOrigin = origin.split(' ')[0].toUpperCase();
  const kDest =
    dest.includes('Mysuru')
      ? 'ಮೈಸೂರು'
      : dest.includes('Hassan')
        ? 'ಹಾಸನ'
        : dest.includes('Belagavi')
          ? 'ಬೆಳಗಾವಿ'
          : dest.includes('Bidar')
            ? 'ಬೀದರ್'
            : dest.includes('Udupi')
              ? 'ಉಡುಪಿ'
              : dest.includes('Silk')
                ? 'ಸಿಲ್ಕ್ ಬೋರ್ಡ್'
                : 'ಕರ್ನಾಟಕ ಪ್ರವಾಸ';

  switch (busId) {
    case 'ksrtc_airavat_volvo':
      return { english: `AIRAVAT · ${shortDest}`, kannada: `ಐರಾವತ ಕ್ಲಬ್ ಕ್ಲಾಸ್ · ${kDest}` };
    case 'ksrtc_rajahamsa':
      return { english: `RAJAHAMSA · ${shortDest}`, kannada: `ರಾಜಹಂಸ ಡಿಲಕ್ಸ್ · ${kDest}` };
    case 'ksrtc_ordinary':
      return { english: `KSRTC · ${shortOrigin} - ${shortDest}`, kannada: `ಕರ್ನಾಟಕ ಸಾರಿಗೆ · ${kDest}` };
    case 'nwkrtc_express':
      return { english: `NWKRTC EXP · ${shortDest}`, kannada: `ವಾಯವ್ಯ ಎಕ್ಸ್‌ಪ್ರೆಸ್ · ${kDest}` };
    case 'nwkrtc_ordinary':
      return { english: `NWKRTC · ${shortOrigin} - ${shortDest}`, kannada: `ವಾಯವ್ಯ ಸಾರಿಗೆ · ${kDest}` };
    case 'kkrtc_express':
      return { english: `KKRTC EXP · ${shortDest}`, kannada: `ಕಲ್ಯಾಣ ಕರ್ನಾಟಕ · ${kDest}` };
    case 'kkrtc_ordinary':
      return { english: `KKRTC · ${shortOrigin} - ${shortDest}`, kannada: `ಕಲ್ಯಾಣ ಸಾರಿಗೆ · ${kDest}` };
    case 'bmtc_volvo':
      return { english: `BMTC VAJRA · ${shortDest}`, kannada: `ಬಿಎಂಟಿಸಿ ವಜ್ರ ಎಸಿ · ${kDest}` };
    case 'bmtc_city':
      return { english: `BMTC 500 · ${shortDest}`, kannada: `ಬಿಎಂಟಿಸಿ ಮೆಟ್ರೋ · ${kDest}` };
  }
}
