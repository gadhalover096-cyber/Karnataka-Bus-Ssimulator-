import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RouteSpec, RouteStop, WorldMapData } from '../types/game';
import {
  createGrassFarmNormalMap,
  createGrassFarmTexture,
  createHighwaySignTexture,
  createJerseyBarrierTexture,
  createRoadTextureSet,
  createShoulderTexture,
  createSkyDomeTexture,
  createSpeedBreakerTexture,
  createUrbanFacadeTextures,
  createVillageHouseTextures,
  createWarningSignTexture,
  createZebraCrossingTexture,
} from './textures';

export interface RoadSample {
  branchId: 'main' | 'bypass';
  t: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  regionName: string;
}

export interface StopWorldObject {
  stop: RouteStop;
  worldPos: THREE.Vector3;
  bayPos: THREE.Vector3;
  forward: THREE.Vector3;
  passengerMeshes: THREE.Group[];
  passengerBaseX: number[];
  passengerBaseZ: number[];
  alightingMeshes: THREE.Group[];
  alightingTimer: number;
  beaconMat: THREE.MeshBasicMaterial;
  collected: boolean;
}

export type SignalAspect = 'green' | 'amber' | 'red';

export interface TrafficSignalActor {
  id: number;
  t: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  phaseOffset: number;
  aspect: SignalAspect;
  redMat: THREE.MeshStandardMaterial;
  amberMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  violationCooldown: number;
}

export interface WetRoadUniforms {
  uRainWetness: { value: number };
  uRainTime: { value: number };
  uSkyReflectColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uHeadlightOrigin: { value: THREE.Vector3 };
  uHeadlightDir: { value: THREE.Vector3 };
  uHeadlightOn: { value: number };
  uLightningBoost: { value: number };
}

export interface BuiltWorld {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  bypassCurve: THREE.CatmullRomCurve3;
  totalLength: number;
  bypassLength: number;
  samples: RoadSample[];
  roadMat: THREE.MeshStandardMaterial;
  roadNormalMap: THREE.CanvasTexture;
  roadRoughnessMap: THREE.CanvasTexture;
  bypassRoadMat: THREE.MeshStandardMaterial;
  wetRoadUniforms: WetRoadUniforms;
  lampBulbMat: THREE.MeshStandardMaterial;
  urbanNightMats: THREE.MeshStandardMaterial[];
  vergeGrassMesh: THREE.InstancedMesh;
  detailPropsGroup: THREE.Group;
  cloudGroup: THREE.Group;
  cloudMat: THREE.MeshStandardMaterial;
  skyDomeMesh: THREE.Mesh;
  skyDomeMat: THREE.MeshBasicMaterial;
  celestialDisc: THREE.Mesh;
  celestialMat: THREE.MeshBasicMaterial;
  trafficSignals: TrafficSignalActor[];
  stopObjects: StopWorldObject[];
  mapData: WorldMapData;
  collidableBounds: { x: number; z: number; radius: number }[];
  getHeightAt: (x: number, z: number) => number;
  getClosestSplineInfo: (pos: THREE.Vector3) => {
    branchId: 'main' | 'bypass';
    t: number;
    point: THREE.Vector3;
    tangent: THREE.Vector3;
    right: THREE.Vector3;
    lateralOffset: number;
    regionName: string;
  };
  dispose: () => void;
}

export function getRegionForMainT(t: number): string {
  if (t < 0.18) return 'Bengaluru City';
  if (t < 0.36) return 'Mysuru Highway (NH-275)';
  if (t < 0.56) return 'Hassan Village Roads';
  if (t < 0.77) return 'Western Ghats (Shiradi)';
  return 'Mangaluru Coastal Road';
}

function createMainLoopCurve(): THREE.CatmullRomCurve3 {
  const pts = [
    // 1. Bengaluru City (urban corridor + flyover viaduct zone)
    new THREE.Vector3(0, 0, 210),
    new THREE.Vector3(0, 0, -40),
    new THREE.Vector3(35, 0.6, -290),
    // 2. Mysuru Highway (NH-275 + Toll Plaza)
    new THREE.Vector3(180, 2.2, -520),
    new THREE.Vector3(440, 4.0, -640),
    new THREE.Vector3(710, 3.0, -560),
    // 3. Hassan Village Roads & Farms
    new THREE.Vector3(930, 4.5, -340),
    new THREE.Vector3(1020, 6.2, -50),
    new THREE.Vector3(930, 7.8, 240),
    // 4. Western Ghats Mountain Roads (steep winding climb + valley bridge)
    new THREE.Vector3(750, 15.5, 450),
    new THREE.Vector3(560, 25.0, 590),
    new THREE.Vector3(380, 21.5, 440),
    new THREE.Vector3(230, 12.5, 590),
    // 5. Mangaluru Coastal Roads + Netravati Coastal Bridge
    new THREE.Vector3(20, 2.0, 580),
    new THREE.Vector3(-175, 1.8, 410),
    new THREE.Vector3(-140, 6.8, 295),
    new THREE.Vector3(-55, 1.2, 240),
  ];
  return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
}

function buildRoadRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  halfWidth: number,
  closed: boolean,
  totalLength: number,
  yOffset: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = closed ? (i % segments) / segments : i / segments;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

    positions.push(pt.x - rt.x * halfWidth, pt.y + yOffset, pt.z - rt.z * halfWidth);
    positions.push(pt.x + rt.x * halfWidth, pt.y + yOffset, pt.z + rt.z * halfWidth);
    normals.push(0, 1, 0, 0, 1, 0);

    const vCoord = (i / segments) * (totalLength / 18);
    uvs.push(0, vCoord, 1, vCoord);

    if (i < segments) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv2', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds flanking concrete drainage kerb + red laterite gravel shoulder ribbons
 * seamlessly anchored to the road edges so asphalt blends naturally into terrain.
 */
function buildShoulderRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  innerHalfW: number,
  outerHalfW: number,
  side: -1 | 1,
  closed: boolean,
  totalLength: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = closed ? (i % segments) / segments : i / segments;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

    const innerDist = side * innerHalfW;
    const outerDist = side * outerHalfW;

    positions.push(pt.x + rt.x * innerDist, pt.y + 0.05, pt.z + rt.z * innerDist);
    positions.push(pt.x + rt.x * outerDist, pt.y - 0.16, pt.z + rt.z * outerDist);
    normals.push(0, 1, 0, 0, 1, 0);

    const vCoord = (i / segments) * (totalLength / 14);
    uvs.push(0, vCoord, 1, vCoord);

    if (i < segments) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      if (side === 1) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a realistic curved coconut palm trunk & multi-frond foliage crown (non-cone!)
 */
function buildCoconutPalmGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  // Gently curved segmented trunk
  const segs: THREE.BufferGeometry[] = [];
  const segCount = 6;
  const segH = 1.3;
  let curX = 0;
  for (let i = 0; i < segCount; i++) {
    const rBot = 0.25 - i * 0.018;
    const rTop = 0.23 - i * 0.018;
    const cyl = new THREE.CylinderGeometry(rTop, rBot, segH + 0.06, 7).toNonIndexed();
    const lean = i * 0.032;
    cyl.rotateZ(-lean);
    curX += Math.sin(lean) * segH * 0.65;
    cyl.translate(curX, i * segH + segH * 0.5, 0);
    segs.push(cyl);
  }
  const trunkGeo = mergeGeometries(segs, false)!;
  segs.forEach((s) => s.dispose());

  // 7 Arched Coconut Fronds + 3 Coconuts at crown top (curX, 7.6, 0)
  const crownParts: THREE.BufferGeometry[] = [];
  const topX = curX + 0.14;
  const topY = segCount * segH - 0.1;

  for (let f = 0; f < 7; f++) {
    const ang = (f / 7) * Math.PI * 2;
    const frondLen = 2.85 + (f % 2) * 0.35;
    const blade = new THREE.BoxGeometry(0.68, 0.06, frondLen, 2, 1, 5).toNonIndexed();
    // Arch frond down naturally along +Z
    const pos = blade.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const z = pos.getZ(v) + frondLen / 2; // 0..frondLen
      const frac = z / frondLen;
      const archY = Math.sin(frac * Math.PI * 0.72) * 0.62 - frac * frac * 1.15;
      const taperX = pos.getX(v) * (1 - frac * 0.65);
      pos.setXYZ(v, taperX, pos.getY(v) + archY, z);
    }
    blade.computeVertexNormals();
    blade.rotateY(ang);
    blade.translate(topX, topY, 0);
    crownParts.push(blade);
  }

  for (let c = 0; c < 3; c++) {
    const ang = (c / 3) * Math.PI * 2;
    const nut = new THREE.DodecahedronGeometry(0.18, 0).toNonIndexed();
    nut.translate(topX + Math.cos(ang) * 0.25, topY - 0.18, Math.sin(ang) * 0.25);
    crownParts.push(nut);
  }

  const crownGeo = mergeGeometries(crownParts, false)!;
  crownParts.forEach((p) => p.dispose());

  return { trunkGeo, crownGeo };
}

/**
 * Creates a natural multi-branched tree trunk & multi-lobed organic foliage canopy
 */
function buildOrganicTreeGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  canopyGeo: THREE.BufferGeometry;
} {
  const tParts: THREE.BufferGeometry[] = [];
  const main = new THREE.CylinderGeometry(0.24, 0.42, 3.6, 7).toNonIndexed();
  main.translate(0, 1.8, 0);
  tParts.push(main);

  for (let b = 0; b < 3; b++) {
    const ang = (b / 3) * Math.PI * 2 + 0.4;
    const limb = new THREE.CylinderGeometry(0.1, 0.18, 2.1, 6).toNonIndexed();
    limb.translate(0, 1.0, 0);
    limb.rotateZ(0.58);
    limb.rotateY(ang);
    limb.translate(0, 2.75, 0);
    tParts.push(limb);
  }
  const trunkGeo = mergeGeometries(tParts, false)!;
  tParts.forEach((p) => p.dispose());

  const cParts: THREE.BufferGeometry[] = [];
  const offsets: [number, number, number, number][] = [
    [0, 5.4, 0, 2.3],
    [1.35, 4.7, 0.65, 1.75],
    [-1.25, 4.85, 0.85, 1.7],
    [0.35, 4.65, -1.35, 1.8],
    [-0.5, 6.2, -0.25, 1.55],
  ];
  offsets.forEach(([ox, oy, oz, rad]) => {
    const lobe = new THREE.IcosahedronGeometry(rad, 1).toNonIndexed();
    lobe.scale(1.12, 0.86, 1.08);
    lobe.translate(ox, oy, oz);
    cParts.push(lobe);
  });
  const canopyGeo = mergeGeometries(cParts, false)!;
  cParts.forEach((p) => p.dispose());

  return { trunkGeo, canopyGeo };
}

export function buildKarnatakaWorld(
  route: RouteSpec,
  maxAnisotropy: number
): BuiltWorld {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  const curve = createMainLoopCurve();
  const totalLength = curve.getLength();

  const jA = curve.getPointAt(0.25);
  const tA = curve.getTangentAt(0.25).normalize();
  const rA = new THREE.Vector3(-tA.z, 0, tA.x).normalize();

  const jB = curve.getPointAt(0.94);
  const tB = curve.getTangentAt(0.94).normalize();
  const rB = new THREE.Vector3(-tB.z, 0, tB.x).normalize();

  const bypassCurve = new THREE.CatmullRomCurve3(
    [
      jA.clone(),
      jA.clone().addScaledVector(rA, 18).addScaledVector(tA, 22),
      new THREE.Vector3(380, 3.2, -260),
      new THREE.Vector3(230, 5.8, -60),
      new THREE.Vector3(90, 2.5, 95),
      jB.clone().addScaledVector(rB, 18).addScaledVector(tB, -22),
      jB.clone(),
    ],
    false,
    'catmullrom',
    0.45
  );
  const bypassLength = bypassCurve.getLength();

  const MAIN_SAMPLES = 360;
  const BYPASS_SAMPLES = 110;
  const samples: RoadSample[] = [];
  const mainSamples: RoadSample[] = [];
  const bypassSamples: RoadSample[] = [];

  for (let i = 0; i < MAIN_SAMPLES; i++) {
    const t = i / MAIN_SAMPLES;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const sample: RoadSample = {
      branchId: 'main',
      t,
      point,
      tangent,
      right,
      regionName: getRegionForMainT(t),
    };
    samples.push(sample);
    mainSamples.push(sample);
  }

  for (let i = 0; i <= BYPASS_SAMPLES; i++) {
    const t = i / BYPASS_SAMPLES;
    const point = bypassCurve.getPointAt(t);
    const tangent = bypassCurve.getTangentAt(t).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const sample: RoadSample = {
      branchId: 'bypass',
      t,
      point,
      tangent,
      right,
      regionName: 'Central Karnataka Bypass',
    };
    samples.push(sample);
    bypassSamples.push(sample);
  }

  const getClosestSplineInfo = (pos: THREE.Vector3) => {
    let bestSample = mainSamples[0];
    let bestDistSq = Infinity;
    let bestIdx = 0;
    let bestBranch: 'main' | 'bypass' = 'main';

    for (let i = 0; i < mainSamples.length; i++) {
      const s = mainSamples[i].point;
      const dx = pos.x - s.x;
      const dz = pos.z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSample = mainSamples[i];
        bestIdx = i;
        bestBranch = 'main';
      }
    }

    for (let i = 2; i < bypassSamples.length - 2; i++) {
      const s = bypassSamples[i].point;
      const dx = pos.x - s.x;
      const dz = pos.z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSample = bypassSamples[i];
        bestIdx = i;
        bestBranch = 'bypass';
      }
    }

    const arr = bestBranch === 'main' ? mainSamples : bypassSamples;
    const count = arr.length;
    const curr = bestSample;
    const prev = bestBranch === 'main' ? arr[(bestIdx - 1 + count) % count] : arr[Math.max(0, bestIdx - 1)];
    const next = bestBranch === 'main' ? arr[(bestIdx + 1) % count] : arr[Math.min(count - 1, bestIdx + 1)];

    const dx = pos.x - curr.point.x;
    const dz = pos.z - curr.point.z;
    const along = dx * curr.tangent.x + dz * curr.tangent.z;

    let chosen = curr;
    if (along > 0 && next !== curr) {
      const span = curr.point.distanceTo(next.point);
      const frac = Math.min(1, Math.max(0, along / Math.max(0.01, span)));
      const pt = curr.point.clone().lerp(next.point, frac);
      const tan = curr.tangent.clone().lerp(next.tangent, frac).normalize();
      const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const tVal = bestBranch === 'main' ? (curr.t + frac / MAIN_SAMPLES) % 1 : Math.min(1, curr.t + frac / BYPASS_SAMPLES);
      chosen = { branchId: bestBranch, t: tVal, point: pt, tangent: tan, right: rt, regionName: curr.regionName };
    } else if (along < 0 && prev !== curr) {
      const span = curr.point.distanceTo(prev.point);
      const frac = Math.min(1, Math.max(0, -along / Math.max(0.01, span)));
      const pt = curr.point.clone().lerp(prev.point, frac);
      const tan = curr.tangent.clone().lerp(prev.tangent, frac).normalize();
      const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const tVal = bestBranch === 'main' ? (curr.t - frac / MAIN_SAMPLES + 1) % 1 : Math.max(0, curr.t - frac / BYPASS_SAMPLES);
      chosen = { branchId: bestBranch, t: tVal, point: pt, tangent: tan, right: rt, regionName: curr.regionName };
    }

    const ox = pos.x - chosen.point.x;
    const oz = pos.z - chosen.point.z;
    const lateralOffset = ox * chosen.right.x + oz * chosen.right.z;

    return {
      branchId: chosen.branchId,
      t: chosen.t,
      point: chosen.point,
      tangent: chosen.tangent,
      right: chosen.right,
      lateralOffset,
      regionName: chosen.regionName,
    };
  };

  // =========================================================================
  // 1. REALISTIC ASPHALT ROADS (PBR Albedo + Normal + Roughness) + SHOULDERS
  // =========================================================================
  const roadTexSet = createRoadTextureSet(maxAnisotropy);
  track(roadTexSet.map);
  track(roadTexSet.normalMap);
  track(roadTexSet.roughnessMap);

  const wetRoadUniforms: WetRoadUniforms = {
    uRainWetness: { value: 0 },
    uRainTime: { value: 0 },
    uSkyReflectColor: { value: new THREE.Color(0x8ca3ba) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.8, 0.35).normalize() },
    uHeadlightOrigin: { value: new THREE.Vector3() },
    uHeadlightDir: { value: new THREE.Vector3(0, 0, -1) },
    uHeadlightOn: { value: 0 },
    uLightningBoost: { value: 0 },
  };

  const attachWetRoadShader = (mat: THREE.MeshStandardMaterial) => {
    mat.customProgramCacheKey = () => 'karnataka_wet_road_v2';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRainWetness = wetRoadUniforms.uRainWetness;
      shader.uniforms.uRainTime = wetRoadUniforms.uRainTime;
      shader.uniforms.uSkyReflectColor = wetRoadUniforms.uSkyReflectColor;
      shader.uniforms.uSunDir = wetRoadUniforms.uSunDir;
      shader.uniforms.uHeadlightOrigin = wetRoadUniforms.uHeadlightOrigin;
      shader.uniforms.uHeadlightDir = wetRoadUniforms.uHeadlightDir;
      shader.uniforms.uHeadlightOn = wetRoadUniforms.uHeadlightOn;
      shader.uniforms.uLightningBoost = wetRoadUniforms.uLightningBoost;

      shader.vertexShader =
        'varying vec3 vWetWorldPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vWetWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader =
        `uniform float uRainWetness;
        uniform float uRainTime;
        uniform vec3 uSkyReflectColor;
        uniform vec3 uSunDir;
        uniform vec3 uHeadlightOrigin;
        uniform vec3 uHeadlightDir;
        uniform float uHeadlightOn;
        uniform float uLightningBoost;
        varying vec3 vWetWorldPos;

        float wetHash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float wetValueNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = wetHash21(i);
          float b = wetHash21(i + vec2(1.0, 0.0));
          float c = wetHash21(i + vec2(0.0, 1.0));
          float d = wetHash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float wetRippleHeight(vec2 xz, float t) {
          vec2 cell = floor(xz * 1.15);
          vec2 local = fract(xz * 1.15) - 0.5;
          float rnd = wetHash21(cell);
          float phase = fract(t * 0.85 + rnd * 6.2831);
          vec2 dropCenter = vec2(rnd - 0.5, fract(rnd * 17.3) - 0.5) * 0.38;
          float dist = length(local - dropCenter);
          float ring = sin((dist - phase * 0.42) * 20.0) * exp(-dist * 7.5) * (1.0 - phase);
          return ring * smoothstep(0.42, 0.04, dist) * smoothstep(0.0, 0.08, phase);
        }
        \n` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float wetN1 = wetValueNoise(vWetWorldPos.xz * 0.09);
            float wetN2 = wetValueNoise(vWetWorldPos.xz * 0.28 + vec2(3.1, 7.4));
            float wetPuddle = smoothstep(0.38, 0.72, wetN1 * 0.72 + wetN2 * 0.28) * uRainWetness;
            diffuseColor.rgb *= mix(1.0, mix(0.62, 0.30, wetPuddle), uRainWetness);`
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            float wetRip = (wetRippleHeight(vWetWorldPos.xz, uRainTime) + wetRippleHeight(vWetWorldPos.xz + vec2(0.43, 0.59), uRainTime + 0.5)) * wetPuddle;
            float wetTargetRough = mix(0.32, 0.035, wetPuddle);
            roughnessFactor = mix(roughnessFactor, wetTargetRough, uRainWetness);`
          )
          .replace(
            '#include <opaque_fragment>',
            `if (uRainWetness > 0.01) {
              vec3 wetViewVec = normalize(cameraPosition - vWetWorldPos);
              vec3 wetRippleN = normalize(vec3(wetRip * 0.14, 1.0, wetRip * 0.12));
              float wetFresnel = pow(1.0 - clamp(dot(wetViewVec, wetRippleN), 0.0, 1.0), 2.4);
              float wetMirror = mix(0.28, 0.96, wetPuddle) * uRainWetness;
              vec3 wetSkyRefl = (uSkyReflectColor + vec3(0.75, 0.85, 1.0) * uLightningBoost) * (0.48 + 0.62 * wetPuddle);

              vec3 wetHalfSun = normalize(normalize(uSunDir) + wetViewVec);
              float wetSunSpec = pow(max(dot(wetRippleN, wetHalfSun), 0.0), mix(24.0, 110.0, wetPuddle)) * (0.28 + 0.72 * wetPuddle);

              vec3 toFrag = vWetWorldPos - uHeadlightOrigin;
              float fwdProj = dot(toFrag, uHeadlightDir);
              float latDist = length(toFrag - uHeadlightDir * fwdProj);
              float coneMask = smoothstep(0.5, 4.5, fwdProj) * smoothstep(64.0, 8.0, fwdProj) * smoothstep(5.4 + fwdProj * 0.12, 0.25, latDist);
              vec3 hlVec = normalize(uHeadlightOrigin + vec3(0.0, 0.95, 0.0) - vWetWorldPos);
              vec3 wetHalfHl = normalize(hlVec + wetViewVec);
              float hlSpec = pow(max(dot(wetRippleN, wetHalfHl), 0.0), mix(18.0, 76.0, wetPuddle)) * coneMask * uHeadlightOn;

              vec3 wetReflection = wetSkyRefl * wetFresnel * wetMirror + vec3(1.0, 0.95, 0.84) * (wetSunSpec * 0.22 + hlSpec * 1.15) * uRainWetness;
              outgoingLight += wetReflection;
            }
            #include <opaque_fragment>`
          );
    };
  };

  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: roadTexSet.map,
      normalMap: roadTexSet.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: roadTexSet.roughnessMap,
      aoMap: roadTexSet.aoMap,
      aoMapIntensity: 0.78,
      roughness: 0.92,
      metalness: 0.08,
    })
  );
  attachWetRoadShader(roadMat);

  const mainRoadGeo = track(buildRoadRibbonGeometry(curve, 520, 7.35, true, totalLength, 0.08));
  const mainRoadMesh = new THREE.Mesh(mainRoadGeo, roadMat);
  mainRoadMesh.receiveShadow = true;
  group.add(mainRoadMesh);

  const bypassRoadMat = track(roadMat.clone());
  attachWetRoadShader(bypassRoadMat);
  bypassRoadMat.polygonOffset = true;
  bypassRoadMat.polygonOffsetFactor = -1;
  bypassRoadMat.polygonOffsetUnits = -1;
  const bypassRoadGeo = track(buildRoadRibbonGeometry(bypassCurve, 140, 6.5, false, bypassLength, 0.07));
  const bypassRoadMesh = new THREE.Mesh(bypassRoadGeo, bypassRoadMat);
  bypassRoadMesh.receiveShadow = true;
  group.add(bypassRoadMesh);

  // Concrete Drainage Kerbs & Karnataka Red Laterite Gravel Shoulders
  const shoulderTex = track(createShoulderTexture(maxAnisotropy));
  const shoulderMat = track(
    new THREE.MeshStandardMaterial({
      map: shoulderTex,
      roughness: 0.92,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    })
  );

  const shLGeo = track(buildShoulderRibbonGeometry(curve, 260, 7.3, 10.6, -1, true, totalLength));
  const shRGeo = track(buildShoulderRibbonGeometry(curve, 260, 7.3, 10.6, 1, true, totalLength));
  const shL = new THREE.Mesh(shLGeo, shoulderMat);
  const shR = new THREE.Mesh(shRGeo, shoulderMat);
  shL.receiveShadow = true;
  shR.receiveShadow = true;
  group.add(shL, shR);

  // =========================================================================
  // 2. HIGHWAY DIVIDERS (JERSEY BARRIERS) & WESTERN GHATS GUARDRAILS
  // =========================================================================
  const barrierTex = track(createJerseyBarrierTexture(maxAnisotropy));
  const barrierMat = track(
    new THREE.MeshStandardMaterial({ map: barrierTex, roughness: 0.78, metalness: 0.08 })
  );
  const dividerGeo = track(new THREE.BoxGeometry(0.48, 0.72, 4.4));
  const dividerPositions: { x: number; y: number; z: number; yaw: number }[] = [];

  for (let i = 0; i < MAIN_SAMPLES; i += 2) {
    const s = mainSamples[i];
    // Place concrete center highway dividers in Bengaluru & NH-275 Mysuru Expressway (skip signal & junction openings)
    const inUrbanOrExp = s.t < 0.33;
    const nearSignal =
      Math.abs(s.t - 0.06) < 0.015 ||
      Math.abs(s.t - 0.145) < 0.015 ||
      Math.abs(s.t - 0.245) < 0.025 ||
      Math.abs(s.t - 0.21) < 0.018; // Leave space at Toll Plaza!
    if (inUrbanOrExp && !nearSignal) {
      dividerPositions.push({
        x: s.point.x,
        y: s.point.y + 0.36,
        z: s.point.z,
        yaw: Math.atan2(-s.tangent.x, -s.tangent.z),
      });
    }
  }

  const dummy = new THREE.Object3D();
  if (dividerPositions.length > 0) {
    const dividerInst = new THREE.InstancedMesh(dividerGeo, barrierMat, dividerPositions.length);
    dividerPositions.forEach((d, idx) => {
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dividerInst.setMatrixAt(idx, dummy.matrix);
    });
    dividerInst.castShadow = true;
    dividerInst.receiveShadow = true;
    dividerInst.computeBoundingSphere();
    group.add(dividerInst);
  }

  // Western Ghats W-Beam Steel Crash Guardrails along mountain drop-off outer flanks
  const guardrailMat = track(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.78, roughness: 0.34 })
  );
  const railSegGeo = track(new THREE.BoxGeometry(0.16, 0.32, 6.2));
  const railPostGeo = track(new THREE.BoxGeometry(0.12, 0.9, 0.12));
  railPostGeo.translate(0, -0.35, 0);
  const mergedGuardGeo = track(mergeGeometries([railSegGeo.toNonIndexed(), railPostGeo.toNonIndexed()], false)!);
  const ghatGuardPositions: { x: number; y: number; z: number; yaw: number }[] = [];

  for (let i = 0; i < MAIN_SAMPLES; i++) {
    const s = mainSamples[i];
    if (s.t >= 0.56 && s.t <= 0.77) {
      ghatGuardPositions.push({
        x: s.point.x - s.right.x * 7.8,
        y: s.point.y + 0.65,
        z: s.point.z - s.right.z * 7.8,
        yaw: Math.atan2(-s.tangent.x, -s.tangent.z),
      });
    }
  }
  if (ghatGuardPositions.length > 0) {
    const guardInst = new THREE.InstancedMesh(mergedGuardGeo, guardrailMat, ghatGuardPositions.length);
    ghatGuardPositions.forEach((g, idx) => {
      dummy.position.set(g.x, g.y, g.z);
      dummy.rotation.set(0, g.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      guardInst.setMatrixAt(idx, dummy.matrix);
    });
    guardInst.castShadow = true;
    guardInst.computeBoundingSphere();
    group.add(guardInst);
  }

  // =========================================================================
  // 3. UNIFIED SCULPTED KARNATAKA TERRAIN + ARABIAN SEA & NETRAVATI RIVER
  // =========================================================================
  const terrainGeo = track(new THREE.PlaneGeometry(2800, 2800, 96, 96));
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;

  const isBridgeSection = (s: RoadSample) =>
    (s.branchId === 'main' && ((s.t > 0.67 && s.t < 0.75) || (s.t > 0.87 && s.t < 0.94))) ||
    (s.branchId === 'bypass' && s.t > 0.42 && s.t < 0.56);

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i) + 420;
    const vz = tPos.getZ(i) - 40;
    tPos.setX(i, vx);
    tPos.setZ(i, vz);

    let minD2 = Infinity;
    let roadY = 0;
    let nearBridge = false;
    for (let s = 0; s < samples.length; s += 2) {
      const smp = samples[s];
      const dx = vx - smp.point.x;
      const dz = vz - smp.point.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        roadY = smp.point.y;
        nearBridge = isBridgeSection(smp);
      }
    }

    const dist = Math.sqrt(minD2);
    const ghatBoost = vx > 250 && vz > 280 ? Math.max(0, 1 - Math.hypot(vx - 540, vz - 540) / 420) * 24 : 0;
    const coastalDrop = vx < -180 ? -3.2 : 0;
    const hillNoise =
      Math.sin(vx * 0.0045) * Math.cos(vz * 0.0045) * 10 +
      Math.sin(vx * 0.012 + 1.2) * Math.sin(vz * 0.011) * 4 +
      ghatBoost +
      coastalDrop;

    if (nearBridge) {
      tPos.setY(i, -1.8);
    } else if (dist < 24) {
      tPos.setY(i, roadY - 0.36);
    } else if (dist < 54) {
      const blend = (dist - 24) / 30;
      const smooth = blend * blend * (3 - 2 * blend);
      tPos.setY(i, THREE.MathUtils.lerp(roadY - 0.36, Math.max(-2, roadY + hillNoise * 0.55), smooth));
    } else {
      tPos.setY(i, hillNoise + 1.5);
    }
  }
  terrainGeo.computeVertexNormals();

  const terrainTex = track(createGrassFarmTexture(maxAnisotropy, route.biome));
  const terrainNormal = track(createGrassFarmNormalMap(maxAnisotropy));
  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      map: terrainTex,
      normalMap: terrainNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  const waterGeo = track(new THREE.PlaneGeometry(1600, 2600));
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e7490,
      roughness: 0.14,
      metalness: 0.52,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(-850, -0.8, 220);
  group.add(waterMesh);

  const riverGeo = track(new THREE.PlaneGeometry(680, 74));
  riverGeo.rotateX(-Math.PI / 2);
  const riverMesh = new THREE.Mesh(riverGeo, waterMat);
  riverMesh.position.set(110, -0.75, 115);
  riverMesh.rotation.y = 0.42;
  group.add(riverMesh);

  const getHeightAt = (x: number, z: number): number => {
    const info = getClosestSplineInfo(new THREE.Vector3(x, 0, z));
    return info.point.y;
  };

  // =========================================================================
  // 4. BRIDGES, BENGALURU ELEVATED METRO FLYOVER & NHAI TOLL PLAZA
  // =========================================================================
  const bridgeConcreteMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78 }));
  const bridgeRailMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.25 }));

  const addBridgeStructure = (
    targetCurve: THREE.CatmullRomCurve3,
    tStart: number,
    tEnd: number,
    halfW: number
  ) => {
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = THREE.MathUtils.lerp(tStart, tEnd, i / steps);
      const pt = targetCurve.getPointAt(t);
      const tan = targetCurve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const yaw = Math.atan2(-tan.x, -tan.z);

      const railL = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.96, 9.2)), bridgeRailMat);
      railL.position.set(pt.x - rt.x * (halfW + 0.15), pt.y + 0.48, pt.z - rt.z * (halfW + 0.15));
      railL.rotation.y = yaw;
      railL.castShadow = true;

      const railR = railL.clone();
      railR.position.set(pt.x + rt.x * (halfW + 0.15), pt.y + 0.48, pt.z + rt.z * (halfW + 0.15));
      group.add(railL, railR);

      if (i % 2 === 0) {
        const pierH = Math.max(4, pt.y + 4);
        const pierGeo = track(new THREE.BoxGeometry(1.45, pierH, 1.45));
        const pL = new THREE.Mesh(pierGeo, bridgeConcreteMat);
        pL.position.set(pt.x - rt.x * (halfW - 1.8), pt.y - pierH / 2 - 0.1, pt.z - rt.z * (halfW - 1.8));
        pL.rotation.y = yaw;
        const pR = new THREE.Mesh(pierGeo, bridgeConcreteMat);
        pR.position.set(pt.x + rt.x * (halfW - 1.8), pt.y - pierH / 2 - 0.1, pt.z + rt.z * (halfW - 1.8));
        pR.rotation.y = yaw;
        group.add(pL, pR);
      }
    }
  };

  addBridgeStructure(curve, 0.675, 0.745, 7.2);
  addBridgeStructure(curve, 0.875, 0.935, 7.2);
  addBridgeStructure(bypassCurve, 0.43, 0.55, 6.4);

  // Bengaluru Urban Elevated Flyover / Namma Metro Viaduct (curving parallel & overhead at t=0.04..0.13)
  const flyoverGroup = new THREE.Group();
  const viaductPts = [
    new THREE.Vector3(-22, 7.4, 95),
    new THREE.Vector3(-22, 7.8, -45),
    new THREE.Vector3(2, 8.2, -165),
    new THREE.Vector3(38, 7.8, -250),
  ];
  const viaductCurve = new THREE.CatmullRomCurve3(viaductPts);
  const viaductDeckGeo = track(buildRoadRibbonGeometry(viaductCurve, 44, 4.6, false, viaductCurve.getLength(), 0));
  const viaductDeck = new THREE.Mesh(viaductDeckGeo, bridgeConcreteMat);
  viaductDeck.castShadow = true;
  viaductDeck.receiveShadow = true;
  flyoverGroup.add(viaductDeck);

  // Flyover Concrete Piers & Hammerhead Caps + Side Parapets
  for (let i = 0; i <= 10; i++) {
    const vt = i / 10;
    const pt = viaductCurve.getPointAt(vt);
    const tan = viaductCurve.getTangentAt(vt).normalize();
    const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const yaw = Math.atan2(-tan.x, -tan.z);

    if (i % 2 === 0 && i !== 6) {
      const pier = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 1.1, pt.y + 0.5, 12)), bridgeConcreteMat);
      pier.position.set(pt.x, (pt.y - 0.5) / 2, pt.z);
      pier.castShadow = true;
      const cap = new THREE.Mesh(track(new THREE.BoxGeometry(8.6, 0.8, 2.2)), bridgeConcreteMat);
      cap.position.set(pt.x, pt.y - 0.45, pt.z);
      cap.rotation.y = yaw;
      flyoverGroup.add(pier, cap);
    }

    const vRailL = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.9, 10)), bridgeRailMat);
    vRailL.position.set(pt.x - rt.x * 4.5, pt.y + 0.45, pt.z - rt.z * 4.5);
    vRailL.rotation.y = yaw;
    const vRailR = vRailL.clone();
    vRailR.position.set(pt.x + rt.x * 4.5, pt.y + 0.45, pt.z + rt.z * 4.5);
    flyoverGroup.add(vRailL, vRailR);
  }
  group.add(flyoverGroup);

  // NHAI FASTag Toll Plaza on Mysuru Expressway (t = 0.21)
  {
    const tpPt = curve.getPointAt(0.21);
    const tpTan = curve.getTangentAt(0.21).normalize();
    const tpYaw = Math.atan2(tpTan.x, tpTan.z);
    const tollGroup = new THREE.Group();

    const tollRoofMat = track(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4, metalness: 0.3 }));
    const tollTrimMat = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }));
    const tollBoothMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
    const boomRedMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }));

    const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(16.8, 0.7, 7.2)), tollRoofMat);
    canopy.position.set(0, 5.8, 0);
    canopy.castShadow = true;
    const fascia = new THREE.Mesh(track(new THREE.BoxGeometry(17.1, 0.35, 7.4)), tollTrimMat);
    fascia.position.set(0, 5.35, 0);
    tollGroup.add(canopy, fascia);

    const tollSignTex = track(
      createHighwaySignTexture('NHAI FASTag TOLL', 'ನಿಧಾನವಾಗಿ ಚಲಿಸಿ · KEEP LANE', '#1e3a8a', '#facc15', maxAnisotropy)
    );
    const tollSignMat = track(new THREE.MeshStandardMaterial({ map: tollSignTex, roughness: 0.4 }));
    const signF = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 1.5, 0.16)), tollSignMat);
    signF.position.set(0, 6.25, 3.66);
    const signB = signF.clone();
    signB.position.z = -3.66;
    tollGroup.add(signF, signB);

    // 3 Toll Booth Islands (Center + Outer Edges so 2 wide bus lanes remain unobstructed!)
    [-7.3, 0, 7.3].forEach((ix) => {
      const island = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.45, 7.8)), bridgeConcreteMat);
      island.position.set(ix, 0.22, 0);
      const booth = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 2.6, 2.8)), tollBoothMat);
      booth.position.set(ix, 1.7, 0);
      booth.castShadow = true;
      const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 5.4, 0.45)), bridgeRailMat);
      col.position.set(ix, 2.8, 2.1);
      const colB = col.clone();
      colB.position.z = -2.1;
      tollGroup.add(island, booth, col, colB);
    });

    // Raised FASTag Boom Barriers (open at 70 deg so bus passes smoothly!)
    [-3.6, 3.6].forEach((bx) => {
      const arm = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 0.1, 0.1)), boomRedMat);
      arm.position.set(bx - 0.6, 2.5, 2.8);
      arm.rotation.z = 1.15;
      tollGroup.add(arm);
    });

    tollGroup.position.copy(tpPt);
    tollGroup.rotation.y = tpYaw;
    group.add(tollGroup);
  }

  // =========================================================================
  // 5. INSTANCED REALISTIC FOLIAGE (MULTI-FROND PALMS & ORGANIC TREES)
  // =========================================================================
  const collidableBounds: { x: number; z: number; radius: number }[] = [];
  const colorTmp = new THREE.Color();

  const { trunkGeo: palmTrunkGeo, crownGeo: palmCrownGeo } = buildCoconutPalmGeometries();
  track(palmTrunkGeo);
  track(palmCrownGeo);
  const palmCount = 220;
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.92 }));
  const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, palmCount);
  const palmFrondMat = track(new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.78, side: THREE.DoubleSide }));
  const palmCrowns = new THREE.InstancedMesh(palmCrownGeo, palmFrondMat, palmCount);

  const { trunkGeo: treeTrunkGeo, canopyGeo: treeCanopyGeo } = buildOrganicTreeGeometries();
  track(treeTrunkGeo);
  track(treeCanopyGeo);
  const treeCount = 220;
  const treeTrunks = new THREE.InstancedMesh(treeTrunkGeo, trunkMat, treeCount);
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0x225825, roughness: 0.86 }));
  const treeCanopies = new THREE.InstancedMesh(treeCanopyGeo, canopyMat, treeCount);

  // Roadside Grass & Tropical Verge Shrubs (InstancedMesh)
  const grassBladeGeo = track(new THREE.ConeGeometry(0.45, 0.95, 5));
  grassBladeGeo.translate(0, 0.45, 0);
  const grassMat = track(new THREE.MeshStandardMaterial({ color: 0x3b6e22, roughness: 0.9 }));
  const vergeGrassCount = 320;
  const vergeGrassMesh = new THREE.InstancedMesh(grassBladeGeo, grassMat, vergeGrassCount);

  let pIdx = 0;
  let tIdx = 0;
  let gIdx = 0;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (isBridgeSection(s)) continue;

    const isCity = s.branchId === 'main' && s.t < 0.16;
    const isCoast = s.branchId === 'main' && s.t > 0.78;
    const isGhat = s.branchId === 'main' && s.t >= 0.56 && s.t <= 0.77;

    if (!isCity && gIdx < vergeGrassCount && i % 2 === 0) {
      const side = i % 4 === 0 ? -1 : 1;
      const offset = side * (9.2 + Math.random() * 5.2);
      const gx = s.point.x + s.right.x * offset;
      const gz = s.point.z + s.right.z * offset;
      dummy.position.set(gx, s.point.y - 0.15, gz);
      dummy.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.2);
      const gs = 0.7 + Math.random() * 0.8;
      dummy.scale.set(gs * 1.25, gs, gs * 1.25);
      dummy.updateMatrix();
      vergeGrassMesh.setMatrixAt(gIdx, dummy.matrix);
      colorTmp.setHex(isGhat ? 0x2d6a2e : 0x4d7c0f).offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.08);
      vergeGrassMesh.setColorAt(gIdx, colorTmp);
      gIdx++;
    }

    if (!isCity && pIdx < palmCount && (isCoast || i % 3 === 0)) {
      const side = i % 4 === 0 ? -1 : 1;
      const offset = side * (13.8 + Math.random() * 24);
      const px = s.point.x + s.right.x * offset;
      const pz = s.point.z + s.right.z * offset;
      const scale = 0.85 + Math.random() * 0.42;
      dummy.position.set(px, s.point.y - 0.12, pz);
      dummy.rotation.set((Math.random() - 0.5) * 0.1, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.1);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      palmTrunks.setMatrixAt(pIdx, dummy.matrix);
      palmCrowns.setMatrixAt(pIdx, dummy.matrix);
      colorTmp.setHex(0x2e7d32).offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.08);
      palmCrowns.setColorAt(pIdx, colorTmp);
      if (Math.abs(offset) < 16) collidableBounds.push({ x: px, z: pz, radius: 0.6 });
      pIdx++;
    }

    if (tIdx < treeCount && (isGhat || i % 4 === 2)) {
      const side = i % 2 === 0 ? -1 : 1;
      const offset = side * (15 + Math.random() * 28);
      const tx = s.point.x + s.right.x * offset;
      const tz = s.point.z + s.right.z * offset;
      const scale = isGhat ? 1.0 + Math.random() * 0.55 : 0.82 + Math.random() * 0.42;
      dummy.position.set(tx, s.point.y - 0.15, tz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      treeTrunks.setMatrixAt(tIdx, dummy.matrix);
      treeCanopies.setMatrixAt(tIdx, dummy.matrix);
      colorTmp.setHex(isGhat ? 0x1e5622 : 0x2a6b2b).offsetHSL((Math.random() - 0.5) * 0.05, 0, (Math.random() - 0.5) * 0.08);
      treeCanopies.setColorAt(tIdx, colorTmp);
      tIdx++;
    }
  }

  palmTrunks.count = pIdx;
  palmCrowns.count = pIdx;
  palmTrunks.castShadow = true;
  palmCrowns.castShadow = true;
  palmTrunks.computeBoundingSphere();
  palmCrowns.computeBoundingSphere();
  group.add(palmTrunks, palmCrowns);

  treeTrunks.count = tIdx;
  treeCanopies.count = tIdx;
  treeCanopies.castShadow = true;
  treeTrunks.computeBoundingSphere();
  treeCanopies.computeBoundingSphere();
  group.add(treeTrunks, treeCanopies);

  vergeGrassMesh.count = gIdx;
  vergeGrassMesh.computeBoundingSphere();
  group.add(vergeGrassMesh);

  // Streetlights (96 Instanced Poles + Bulbs across Bengaluru, Highways & Bridges)
  const lampCount = 96;
  const poleGeo = track(new THREE.CylinderGeometry(0.08, 0.11, 6.2, 6));
  poleGeo.translate(0, 3.1, 0);
  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.4 }));
  const lampPoles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);

  const bulbGeo = track(new THREE.BoxGeometry(0.85, 0.16, 0.34));
  bulbGeo.translate(-0.42, 6.15, 0);
  const lampBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.1,
      roughness: 0.2,
    })
  );
  const lampBulbs = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lampCount);

  let lIdx = 0;
  for (let i = 0; i < samples.length && lIdx < lampCount; i += 4) {
    const s = samples[i];
    const side = lIdx % 2 === 0 ? 1 : -1;
    const edgeDist = s.branchId === 'main' ? 8.3 : 7.4;
    const lx = s.point.x + s.right.x * (side * edgeDist);
    const lz = s.point.z + s.right.z * (side * edgeDist);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z) + (side === 1 ? 0 : Math.PI);
    dummy.position.set(lx, s.point.y, lz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoles.setMatrixAt(lIdx, dummy.matrix);
    lampBulbs.setMatrixAt(lIdx, dummy.matrix);
    lIdx++;
  }
  lampPoles.count = lIdx;
  lampBulbs.count = lIdx;
  lampPoles.computeBoundingSphere();
  lampBulbs.computeBoundingSphere();
  group.add(lampPoles, lampBulbs);

  // =========================================================================
  // 6. REGIONAL LANDMARKS (TEXTURED BENGALURU TOWERS, VILLAGES, GHATS RIDGES)
  // =========================================================================
  const glassTexSet = createUrbanFacadeTextures(maxAnisotropy, 'glass');
  track(glassTexSet.map);
  track(glassTexSet.emissiveMap);
  track(glassTexSet.roughnessMap);

  const concreteTexSet = createUrbanFacadeTextures(maxAnisotropy, 'concrete');
  track(concreteTexSet.map);
  track(concreteTexSet.emissiveMap);
  track(concreteTexSet.roughnessMap);

  const villageTexSet = createVillageHouseTextures(maxAnisotropy);
  track(villageTexSet.wallMap);
  track(villageTexSet.roofMap);

  const towerMat = track(
    new THREE.MeshStandardMaterial({
      map: concreteTexSet.map,
      emissiveMap: concreteTexSet.emissiveMap,
      emissive: new THREE.Color(0xfef3c7),
      emissiveIntensity: 0.0,
      roughnessMap: concreteTexSet.roughnessMap,
      roughness: 0.65,
      metalness: 0.25,
    })
  );
  const towerPodiumMat = track(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.25 })
  );
  const glassTowerMat = track(
    new THREE.MeshPhysicalMaterial({
      map: glassTexSet.map,
      emissiveMap: glassTexSet.emissiveMap,
      emissive: new THREE.Color(0xfef08a),
      emissiveIntensity: 0.0,
      roughnessMap: glassTexSet.roughnessMap,
      roughness: 0.22,
      metalness: 0.65,
      clearcoat: 0.9,
    })
  );
  const urbanNightMats: THREE.MeshStandardMaterial[] = [towerMat, glassTowerMat];

  const houseBodyMat = track(
    new THREE.MeshStandardMaterial({ map: villageTexSet.wallMap, roughness: 0.85 })
  );
  const terracottaMat = track(
    new THREE.MeshStandardMaterial({ map: villageTexSet.roofMap, roughness: 0.82 })
  );
  const farmCropMat = track(new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.9 }));
  const rockMat = track(new THREE.MeshStandardMaterial({ color: 0x4b4743, roughness: 0.94 }));
  const ridgeMat = track(new THREE.MeshStandardMaterial({ color: 0x264429, roughness: 0.92 }));

  const detailPropsGroup = new THREE.Group();
  group.add(detailPropsGroup);

  // Multi-part Bengaluru City Skyline Towers with HVAC crowns & illuminated night facades
  for (let i = 0; i < 18; i++) {
    const tVal = (i * 0.009 + 0.008) % 0.17;
    const pt = curve.getPointAt(tVal);
    const tan = curve.getTangentAt(tVal).normalize();
    const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const side = i % 2 === 0 ? 1 : -1;
    const h = 18 + (i % 4) * 9;
    const w = 10 + (i % 3) * 4;

    const bGroup = new THREE.Group();
    const podium = new THREE.Mesh(track(new THREE.BoxGeometry(w + 1.8, 3.8, w + 1.8)), towerPodiumMat);
    podium.position.y = 1.9;
    const shaft = new THREE.Mesh(
      track(new THREE.BoxGeometry(w, h - 3.5, w)),
      i % 2 === 0 ? glassTowerMat : towerMat
    );
    shaft.position.y = 3.5 + (h - 3.5) / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    const crown = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.65, 2.0, w * 0.65)), towerPodiumMat);
    crown.position.y = h + 1.0;
    const antenna = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.14, 4.2, 6)), bridgeRailMat);
    antenna.position.y = h + 4.0;
    bGroup.add(podium, shaft, crown, antenna);

    bGroup.position.set(pt.x + rt.x * (side * 24), pt.y - 0.2, pt.z + rt.z * (side * 24));
    bGroup.rotation.y = Math.atan2(tan.x, tan.z);
    group.add(bGroup);
  }

  // Western Ghats Distant Layered Mountain Ridges framing Shiradi Ghat & Horizon
  const ridgeSpots = [
    [620, 12, 760, 145, 72, 95],
    [410, 10, 740, 130, 64, 88],
    [820, 8, 560, 155, 68, 92],
    [220, 6, 750, 125, 52, 85],
    [990, 5, 210, 140, 44, 110],
  ];
  ridgeSpots.forEach(([rx, ry, rz, sx, sy, sz], idx) => {
    const ridge = new THREE.Mesh(
      track(new THREE.ConeGeometry(sx, sy, 7)),
      idx % 2 === 0 ? ridgeMat : rockMat
    );
    ridge.scale.set(1.0, 1.0, sz / sx);
    ridge.position.set(rx, ry + sy * 0.42, rz);
    ridge.rotation.y = idx * 0.9;
    group.add(ridge);
  });

  // Hassan Villages (Mangalore Terracotta Verandah Homes + Compound Walls), Mysuru Rocks & Ghat Cliffs
  for (let i = 45; i < MAIN_SAMPLES; i += 8) {
    const s = mainSamples[i];
    if (isBridgeSection(s)) continue;
    const side = i % 2 === 0 ? -1 : 1;
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);

    if (s.t >= 0.36 && s.t < 0.56) {
      const house = new THREE.Group();
      const walls = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 3.2, 5.4)), houseBodyMat);
      walls.position.y = 1.6;
      walls.castShadow = true;
      const roof = new THREE.Mesh(track(new THREE.ConeGeometry(5.1, 2.1, 4)), terracottaMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 4.25;
      roof.castShadow = true;
      const porch = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 0.2, 5.4)), terracottaMat);
      porch.position.set(-4.2, 2.4, 0);
      const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.14, 2.4, 8)), towerPodiumMat);
      col.position.set(-5.0, 1.2, -2.1);
      const col2 = col.clone();
      col2.position.z = 2.1;
      const compoundWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.95, 7.6)), houseBodyMat);
      compoundWall.position.set(-5.7, 0.48, 0);
      house.add(walls, roof, porch, col, col2);
      detailPropsGroup.add(compoundWall);
      house.position.set(s.point.x + s.right.x * (side * 19), s.point.y - 0.1, s.point.z + s.right.z * (side * 19));
      house.rotation.y = yaw;
      compoundWall.position.set(
        house.position.x + s.right.x * (-side * 5.2),
        s.point.y + 0.38,
        house.position.z + s.right.z * (-side * 5.2)
      );
      compoundWall.rotation.y = yaw;
      group.add(house);

      const farm = new THREE.Mesh(track(new THREE.BoxGeometry(20, 0.45, 24)), farmCropMat);
      farm.position.set(s.point.x - s.right.x * (side * 26), s.point.y + 0.08, s.point.z - s.right.z * (side * 26));
      farm.rotation.y = yaw;
      farm.receiveShadow = true;
      group.add(farm);
    } else if (s.t >= 0.56 && s.t < 0.77) {
      const cliff = new THREE.Mesh(track(new THREE.DodecahedronGeometry(6.5 + (i % 5), 1)), rockMat);
      cliff.scale.set(1.5, 1.8, 1.2);
      cliff.position.set(s.point.x + s.right.x * 19, s.point.y + 3.5, s.point.z + s.right.z * 19);
      cliff.castShadow = true;
      group.add(cliff);
    } else if (s.t >= 0.18 && s.t < 0.36) {
      if (i % 3 === 0) {
        const rock = new THREE.Mesh(track(new THREE.DodecahedronGeometry(5.5, 1)), rockMat);
        rock.scale.set(1.3, 1.2, 1.1);
        rock.position.set(s.point.x + s.right.x * (side * 26), s.point.y + 2.0, s.point.z + s.right.z * (side * 26));
        group.add(rock);
      } else {
        const farm = new THREE.Mesh(track(new THREE.BoxGeometry(18, 0.5, 24)), farmCropMat);
        farm.position.set(s.point.x + s.right.x * (side * 24), s.point.y + 0.08, s.point.z + s.right.z * (side * 24));
        farm.rotation.y = yaw;
        group.add(farm);
      }
    }
  }

  // Mangaluru Coastal Lighthouse & Arabian Sea Fishing Boats
  {
    const lhGroup = new THREE.Group();
    const lhWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }));
    const lhRedMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
    const lhBeaconMat = track(
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 2.0 })
    );
    const b1 = new THREE.Mesh(track(new THREE.CylinderGeometry(1.7, 2.2, 5.5, 12)), lhWhiteMat);
    b1.position.y = 2.75;
    const b2 = new THREE.Mesh(track(new THREE.CylinderGeometry(1.4, 1.7, 5.5, 12)), lhRedMat);
    b2.position.y = 8.25;
    const b3 = new THREE.Mesh(track(new THREE.CylinderGeometry(1.2, 1.4, 4.5, 12)), lhWhiteMat);
    b3.position.y = 13.25;
    const lamp = new THREE.Mesh(track(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 12)), lhBeaconMat);
    lamp.position.y = 16.4;
    const cap = new THREE.Mesh(track(new THREE.ConeGeometry(1.45, 1.5, 12)), lhRedMat);
    cap.position.y = 18.0;
    lhGroup.add(b1, b2, b3, lamp, cap);
    lhGroup.position.set(-215, 0, 445);
    group.add(lhGroup);
  }

  // =========================================================================
  // 7. ROADSIDE RESTAURANTS, 3D SPEED BREAKERS, GANTRIES & KILOMETER STONES
  // =========================================================================
  const restaurantSpots: [THREE.CatmullRomCurve3, number, string, string][] = [
    [curve, 0.11, 'UDUPI DARSHINI', 'ಉಡುಪಿ ದರ್ಶಿನಿ · VEG'],
    [curve, 0.29, 'KAMAT UPACHAR', 'ಕಾಮತ್ ಉಪಚಾರ · NH-275'],
    [curve, 0.42, 'HASSAN DHABA', 'ಹಾಸನ ಹೈವೇ ಹೋಟೆಲ್'],
    [curve, 0.85, 'COASTAL CAFE', 'ಕರಾವಳಿ ಭೋಜನ · SEAFOOD'],
    [bypassCurve, 0.68, 'HIGHWAY HOTEL', 'ಹೈವೇ ಹೋಟೆಲ್ · 24H'],
  ];

  const restWallMat = track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 }));
  const restAwningMat = track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 }));

  restaurantSpots.forEach(([targetCurve, tVal, title, sub]) => {
    const pt = targetCurve.getPointAt(tVal);
    const tan = targetCurve.getTangentAt(tVal).normalize();
    const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const yaw = Math.atan2(-tan.x, -tan.z);

    const rest = new THREE.Group();
    const mainBox = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 3.6, 10.5)), restWallMat);
    mainBox.position.set(-1.2, 1.8, 0);
    mainBox.castShadow = true;

    const awning = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.24, 10.8)), restAwningMat);
    awning.position.set(2.4, 3.1, 0);
    awning.castShadow = true;

    const signTex = track(createHighwaySignTexture(title, sub, '#15803d', '#fef08a', maxAnisotropy));
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.18, 1.2, 5.6)),
      track(new THREE.MeshStandardMaterial({ map: signTex }))
    );
    sign.position.set(3.9, 3.85, 0);

    rest.add(mainBox, awning, sign);
    rest.position.set(pt.x - rt.x * 14.4, pt.y - 0.05, pt.z - rt.z * 14.4);
    rest.rotation.y = yaw;
    group.add(rest);
  });

  // Zebra Crossings & 3D Raised Indian Rumble Speed Breakers
  const zebraTex = track(createZebraCrossingTexture(maxAnisotropy));
  const zebraMat = track(
    new THREE.MeshBasicMaterial({
      map: zebraTex,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const speedBreakerTex = track(createSpeedBreakerTexture(maxAnisotropy));
  const speedBreakerMat = track(
    new THREE.MeshStandardMaterial({
      map: speedBreakerTex,
      roughness: 0.72,
    })
  );

  [0.03, 0.14, 0.33, 0.45, 0.90].forEach((tVal) => {
    const pt = curve.getPointAt(tVal);
    const tan = curve.getTangentAt(tVal).normalize();
    const yaw = Math.atan2(-tan.x, -tan.z);
    const decal = new THREE.Mesh(track(new THREE.PlaneGeometry(13.8, 3.2)), zebraMat);
    decal.position.set(pt.x, pt.y + 0.095, pt.z);
    decal.rotation.order = 'YXZ';
    decal.rotation.y = yaw;
    decal.rotation.x = -Math.PI / 2;
    group.add(decal);
  });

  // 3D Raised Speed Breaker Humps
  const bumpHumpGeo = track(new THREE.CylinderGeometry(0.42, 0.42, 13.8, 12, 1, false, 0, Math.PI));
  bumpHumpGeo.rotateZ(Math.PI / 2);
  bumpHumpGeo.scale(1, 0.28, 1.35);

  [0.19, 0.39, 0.54, 0.82].forEach((tVal) => {
    const pt = curve.getPointAt(tVal);
    const tan = curve.getTangentAt(tVal).normalize();
    const yaw = Math.atan2(-tan.x, -tan.z);
    const sb = new THREE.Mesh(bumpHumpGeo, speedBreakerMat);
    sb.position.set(pt.x, pt.y + 0.07, pt.z);
    sb.rotation.y = yaw;
    sb.receiveShadow = true;
    group.add(sb);
  });

  // Overhead Indian Highway Direction Gantries
  const gantryPillarMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.35 }));
  const gantries: [THREE.CatmullRomCurve3, number, string, string][] = [
    [curve, 0.07, 'BENGALURU CITY', 'MYSURU 138 KM · HASSAN 180 KM'],
    [curve, 0.25, 'BYPASS JUNCTION ->', 'MYSURU STRAIGHT · BENGALURU LINK'],
    [curve, 0.48, 'HASSAN VILLAGE RD', 'SAKLESHPUR · WESTERN GHATS'],
    [curve, 0.62, 'SHIRADI GHAT NH-73', 'SHARP CURVES · DRIVE SLOW'],
    [curve, 0.83, 'MANGALURU COAST', 'NETRAVATI BRIDGE · ARABIAN SEA'],
  ];

  gantries.forEach(([targetCurve, tVal, title, sub]) => {
    const pt = targetCurve.getPointAt(tVal);
    const tan = targetCurve.getTangentAt(tVal).normalize();
    const yaw = Math.atan2(tan.x, tan.z);

    const gantry = new THREE.Group();
    const pGeo = track(new THREE.CylinderGeometry(0.18, 0.22, 7.2, 8));
    const pL = new THREE.Mesh(pGeo, gantryPillarMat);
    pL.position.set(-8.1, 3.6, 0);
    const pR = new THREE.Mesh(pGeo, gantryPillarMat);
    pR.position.set(8.1, 3.6, 0);
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(16.8, 0.35, 0.35)), gantryPillarMat);
    beam.position.set(0, 6.9, 0);

    const boardTex = track(createHighwaySignTexture(title, sub, '#14532d', '#ffffff', maxAnisotropy));
    const board = new THREE.Mesh(
      track(new THREE.BoxGeometry(8.2, 2.2, 0.16)),
      track(new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.4 }))
    );
    board.position.set(0, 6.2, 0);
    gantry.add(pL, pR, beam, board);
    gantry.position.copy(pt);
    gantry.rotation.y = yaw;
    group.add(gantry);
  });

  // Roadside Warning Signs & Indian NH Yellow-Top Kilometer Stones
  const kmStoneWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }));
  const kmStoneYellowMat = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 }));
  const warnLabels = ['SHARP\nCURVE', 'BUS\nSTOP', 'VILLAGE\nZONE', 'GHAT\nROAD'];

  for (let i = 0; i < 22; i++) {
    const tVal = (i * 0.044 + 0.02) % 1;
    const pt = curve.getPointAt(tVal);
    const tan = curve.getTangentAt(tVal).normalize();
    const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const yaw = Math.atan2(tan.x, tan.z);

    if (i % 2 === 0) {
      const sGroup = new THREE.Group();
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6)), gantryPillarMat);
      post.position.y = 1.4;
      const wTex = track(createWarningSignTexture(warnLabels[i % warnLabels.length], maxAnisotropy));
      const plate = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.1, 1.1, 0.06)),
        track(new THREE.MeshStandardMaterial({ map: wTex, roughness: 0.4 }))
      );
      plate.position.y = 2.7;
      sGroup.add(post, plate);
      sGroup.position.set(pt.x - rt.x * 8.4, pt.y, pt.z - rt.z * 8.4);
      sGroup.rotation.y = yaw;
      group.add(sGroup);
    } else {
      const stone = new THREE.Group();
      const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.55, 0.22)), kmStoneWhiteMat);
      base.position.y = 0.27;
      const top = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.28, 0.22)), kmStoneYellowMat);
      top.position.y = 0.68;
      stone.add(base, top);
      stone.position.set(pt.x - rt.x * 8.1, pt.y, pt.z - rt.z * 8.1);
      stone.rotation.y = yaw;
      group.add(stone);
    }
  }

  // =========================================================================
  // 8. BUS STATIONS & PETROL PUMPS ALONG CONNECTED ROADS
  // =========================================================================
  const stopObjects: StopWorldObject[] = [];
  const shelterRedMat = track(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 }));
  const shelterCreamMat = track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 }));
  const fuelCanopyMat = track(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4 }));
  const fuelBlueMat = track(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45 }));
  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.8 }));

  route.stops.forEach((stop) => {
    const activeCurve = stop.branchId === 'bypass' ? bypassCurve : curve;
    const pt = activeCurve.getPointAt(stop.t);
    const tan = activeCurve.getTangentAt(stop.t).normalize();
    const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const yaw = Math.atan2(-tan.x, -tan.z);

    const bayPos = new THREE.Vector3(pt.x - rt.x * 5.2, pt.y, pt.z - rt.z * 5.2);
    const shelterPos = new THREE.Vector3(pt.x - rt.x * 10.2, pt.y, pt.z - rt.z * 10.2);

    const stationGroup = new THREE.Group();
    stationGroup.position.copy(shelterPos);
    stationGroup.rotation.y = yaw;

    const beaconMat = track(
      new THREE.MeshBasicMaterial({
        color: stop.type === 'fuel' ? 0xf59e0b : 0x22c55e,
        transparent: true,
        opacity: 0.55,
      })
    );

    const bayGroup = new THREE.Group();
    bayGroup.position.set(bayPos.x, pt.y + 0.06, bayPos.z);
    bayGroup.rotation.y = yaw;
    const bayRect = new THREE.Mesh(track(new THREE.PlaneGeometry(3.8, 13.0)), beaconMat);
    bayRect.rotation.x = -Math.PI / 2;
    bayGroup.add(bayRect);
    group.add(bayGroup);

    const passengerMeshes: THREE.Group[] = [];
    const passengerBaseX: number[] = [];
    const passengerBaseZ: number[] = [];
    const alightingMeshes: THREE.Group[] = [];

    if (stop.type === 'fuel') {
      const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 0.5, 9.5)), fuelCanopyMat);
      canopy.position.set(0, 4.4, 0);
      canopy.castShadow = true;
      const trim = new THREE.Mesh(track(new THREE.BoxGeometry(6.9, 0.22, 9.6)), fuelBlueMat);
      trim.position.set(0, 4.75, 0);
      const col1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 4.4, 0.45)), shelterCreamMat);
      col1.position.set(-2.4, 2.2, -3.5);
      const col2 = col1.clone();
      col2.position.set(-2.4, 2.2, 3.5);
      const pump1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 1.6, 0.6)), fuelBlueMat);
      pump1.position.set(-0.6, 0.8, -1.2);
      const pump2 = pump1.clone();
      pump2.position.set(-0.6, 0.8, 1.2);

      const signTex = track(
        createHighwaySignTexture('PETROL PUMP', 'KARNATAKA DIESEL · 24H', '#1e3a8a', '#facc15', maxAnisotropy)
      );
      const signBoard = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.18, 1.1, 4.8)),
        track(new THREE.MeshStandardMaterial({ map: signTex }))
      );
      signBoard.position.set(3.45, 4.45, 0);
      stationGroup.add(canopy, trim, col1, col2, pump1, pump2, signBoard);
    } else {
      const isTerminal = stop.type === 'terminal';
      const shelterLen = isTerminal ? 12.5 : 7.5;
      const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.25, 2.8, shelterLen)), shelterCreamMat);
      backWall.position.set(-1.6, 1.4, 0);
      backWall.castShadow = true;

      const roof = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.24, shelterLen + 0.6)), shelterRedMat);
      roof.position.set(-0.2, 2.95, 0);
      roof.castShadow = true;

      const bench = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 0.45, shelterLen * 0.65)), shelterRedMat);
      bench.position.set(-1.1, 0.25, 0);

      const boardTex = track(
        createHighwaySignTexture(stop.name.toUpperCase(), stop.kannadaName, '#b91c1c', '#fef08a', maxAnisotropy)
      );
      const stopBoard = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.14, 0.95, 3.6)),
        track(new THREE.MeshStandardMaterial({ map: boardTex }))
      );
      stopBoard.position.set(1.42, 3.25, 0);
      stationGroup.add(backWall, roof, bench, stopBoard);

      const attireColors = [0xf59e0b, 0x2563eb, 0xdc2626, 0x16a34a, 0x9333ea];
      const paxLegsGeo = track(new THREE.CylinderGeometry(0.13, 0.12, 0.82, 8));
      const paxTorsoGeo = track(new THREE.BoxGeometry(0.38, 0.58, 0.22));
      const paxHeadGeo = track(new THREE.SphereGeometry(0.14, 10, 10));
      const paxPantsMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));

      const makePaxMesh = (colorHex: number): THREE.Group => {
        const pax = new THREE.Group();
        const shirtMat = track(new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.75 }));
        const legs = new THREE.Mesh(paxLegsGeo, paxPantsMat);
        legs.position.y = 0.41;
        const torso = new THREE.Mesh(paxTorsoGeo, shirtMat);
        torso.position.y = 1.1;
        const head = new THREE.Mesh(paxHeadGeo, skinMat);
        head.position.y = 1.54;
        pax.add(legs, torso, head);
        return pax;
      };

      const paxCount = Math.min(5, Math.max(2, Math.floor(stop.waitingPassengers / 3)));
      for (let p = 0; p < paxCount; p++) {
        const pax = makePaxMesh(attireColors[(p + Math.floor(stop.t * 10)) % attireColors.length]);
        const bx = 0.5 + (p % 2) * 0.45;
        const bz = -2.4 + p * 1.15;
        pax.position.set(bx, 0, bz);
        pax.rotation.y = Math.PI / 2;
        stationGroup.add(pax);
        passengerMeshes.push(pax);
        passengerBaseX.push(bx);
        passengerBaseZ.push(bz);
      }

      for (let a = 0; a < 2; a++) {
        const apax = makePaxMesh(attireColors[(a + 3) % attireColors.length]);
        apax.position.set(3.1, 0, -0.8 + a * 1.4);
        apax.rotation.y = -Math.PI / 2;
        apax.visible = false;
        stationGroup.add(apax);
        alightingMeshes.push(apax);
      }
    }

    group.add(stationGroup);
    stopObjects.push({
      stop,
      worldPos: shelterPos,
      bayPos,
      forward: tan.clone(),
      passengerMeshes,
      passengerBaseX,
      passengerBaseZ,
      alightingMeshes,
      alightingTimer: 0,
      beaconMat,
      collected: false,
    });
  });

  // =========================================================================
  // 9. 3D TRAFFIC SIGNALS AT URBAN & HIGHWAY INTERSECTIONS
  // =========================================================================
  const trafficSignals: TrafficSignalActor[] = [];
  const signalTs = [0.06, 0.145, 0.245, 0.935];
  const signalPoleMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 }));
  const signalBoxMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 }));
  const signalLampGeo = track(new THREE.SphereGeometry(0.18, 10, 10));

  signalTs.forEach((sigT, idx) => {
    const pt = curve.getPointAt(sigT);
    const tan = curve.getTangentAt(sigT).normalize();
    const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const yaw = Math.atan2(-tan.x, -tan.z);

    const redMat = track(
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0.08 })
    );
    const amberMat = track(
      new THREE.MeshStandardMaterial({ color: 0x78350f, emissive: 0xf59e0b, emissiveIntensity: 0.08 })
    );
    const greenMat = track(
      new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 2.2 })
    );

    const sigGroup = new THREE.Group();
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 8)), signalPoleMat);
    pole.position.set(-7.9, 3.1, 0);
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(5.8, 0.18, 0.18)), signalPoleMat);
    arm.position.set(-5.0, 5.9, 0);

    const headBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 1.45, 0.42)), signalBoxMat);
    headBox.position.set(-3.2, 5.3, 0);

    const rBulb = new THREE.Mesh(signalLampGeo, redMat);
    rBulb.position.set(-3.2, 5.72, 0.2);
    const aBulb = new THREE.Mesh(signalLampGeo, amberMat);
    aBulb.position.set(-3.2, 5.3, 0.2);
    const gBulb = new THREE.Mesh(signalLampGeo, greenMat);
    gBulb.position.set(-3.2, 4.88, 0.2);

    const rBulbB = rBulb.clone();
    rBulbB.position.z = -0.2;
    const aBulbB = aBulb.clone();
    aBulbB.position.z = -0.2;
    const gBulbB = gBulb.clone();
    gBulbB.position.z = -0.2;

    sigGroup.add(pole, arm, headBox, rBulb, aBulb, gBulb, rBulbB, aBulbB, gBulbB);
    sigGroup.position.copy(pt);
    sigGroup.rotation.y = yaw;
    group.add(sigGroup);

    const stopLine = new THREE.Mesh(
      track(new THREE.PlaneGeometry(6.6, 0.45)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0xf8fafc,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      )
    );
    stopLine.position.set(pt.x - rt.x * 3.4, pt.y + 0.095, pt.z - rt.z * 3.4);
    stopLine.rotation.order = 'YXZ';
    stopLine.rotation.y = yaw;
    stopLine.rotation.x = -Math.PI / 2;
    group.add(stopLine);

    trafficSignals.push({
      id: idx,
      t: sigT,
      position: pt.clone(),
      tangent: tan.clone(),
      phaseOffset: idx * 6.5,
      aspect: 'green',
      redMat,
      amberMat,
      greenMat,
      violationCooldown: 0,
    });
  });

  // =========================================================================
  // 10. ATMOSPHERIC SKY DOME, SUN/MOON DISC & DRIFTING VOLUMETRIC CLOUDS
  // =========================================================================
  const skyTex = track(createSkyDomeTexture('morning', 'sunny'));
  const skyDomeMat = track(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  const skyDomeMesh = new THREE.Mesh(track(new THREE.SphereGeometry(780, 24, 16)), skyDomeMat);
  group.add(skyDomeMesh);

  const celestialMat = track(
    new THREE.MeshBasicMaterial({ color: 0xfef9c3, fog: false })
  );
  const celestialDisc = new THREE.Mesh(track(new THREE.CircleGeometry(28, 24)), celestialMat);
  celestialDisc.position.set(380, 260, -280);
  group.add(celestialDisc);

  const cloudGroup = new THREE.Group();
  const cloudMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.9,
    })
  );
  const puffGeo = track(new THREE.DodecahedronGeometry(12, 1));
  for (let c = 0; c < 28; c++) {
    const cluster = new THREE.Group();
    const puffs = 3 + (c % 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set((p - 1) * 14 + (c % 2) * 3, (p % 2) * 4, ((p * 7) % 10) - 5);
      const sx = 1.15 + (p % 2) * 0.45;
      const sy = 0.52 + (p === 1 ? 0.25 : 0);
      puff.scale.set(sx, sy, 0.95);
      cluster.add(puff);
    }
    const ang = (c / 28) * Math.PI * 2;
    const rad = 260 + (c % 5) * 175;
    cluster.position.set(
      420 + Math.cos(ang) * rad,
      98 + (c % 4) * 16,
      -40 + Math.sin(ang) * rad
    );
    cluster.rotation.y = ang;
    cloudGroup.add(cluster);
  }
  group.add(cloudGroup);

  const mapData: WorldMapData = {
    mode: 'karnataka_routes',
    mainPath: mainSamples
      .filter((_, idx) => idx % 4 === 0)
      .map((s) => ({ x: Math.round(s.point.x), z: Math.round(s.point.z) })),
    bypassPath: bypassSamples
      .filter((_, idx) => idx % 4 === 0)
      .map((s) => ({ x: Math.round(s.point.x), z: Math.round(s.point.z) })),
    stops: stopObjects.map((s) => ({
      id: s.stop.id,
      name: s.stop.name,
      type: s.stop.type,
      x: Math.round(s.bayPos.x),
      z: Math.round(s.bayPos.z),
    })),
  };

  return {
    group,
    curve,
    bypassCurve,
    totalLength,
    bypassLength,
    samples,
    roadMat,
    roadNormalMap: roadTexSet.normalMap,
    roadRoughnessMap: roadTexSet.roughnessMap,
    bypassRoadMat,
    wetRoadUniforms,
    lampBulbMat,
    urbanNightMats,
    vergeGrassMesh,
    detailPropsGroup,
    cloudGroup,
    cloudMat,
    skyDomeMesh,
    skyDomeMat,
    celestialDisc,
    celestialMat,
    trafficSignals,
    stopObjects,
    mapData,
    collidableBounds,
    getHeightAt,
    getClosestSplineInfo,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
