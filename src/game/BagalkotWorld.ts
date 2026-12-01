import * as THREE from 'three';
import {
  BAGALKOT_DJ_EVENTS,
  BAGALKOT_ROAD_EDGES,
  BAGALKOT_SETTLEMENT_MAP,
  BAGALKOT_SETTLEMENTS,
  findNearestSettlement,
} from '../data/bagalkotData';
import { BagalkotRoadEdge, BagalkotSettlement, GraphicsQuality, WorldMapData } from '../types/game';
import {
  createGrassFarmNormalMap,
  createGrassFarmTexture,
  createRoadTextureSet,
  createSkyDomeTexture,
  createUrbanFacadeTextures,
  createVillageHouseTextures,
} from './textures';
import { StopWorldObject, TrafficSignalActor, WetRoadUniforms } from './worldBuilder';

const TILE_SIZE = 480;

interface RoadSegmentPolyline {
  edge: BagalkotRoadEdge;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  length: number;
  dirX: number;
  dirZ: number;
}

interface StreamedTile {
  key: string;
  tx: number;
  tz: number;
  group: THREE.Group;
  disposables: { dispose: () => void }[];
}

export interface BuiltBagalkotWorld {
  group: THREE.Group;
  wetRoadUniforms: WetRoadUniforms;
  lampBulbMat: THREE.MeshStandardMaterial;
  urbanNightMats: THREE.MeshStandardMaterial[];
  skyDomeMesh: THREE.Mesh;
  skyDomeMat: THREE.MeshBasicMaterial;
  celestialDisc: THREE.Mesh;
  celestialMat: THREE.MeshBasicMaterial;
  cloudGroup: THREE.Group;
  cloudMat: THREE.MeshStandardMaterial;
  stopObjects: StopWorldObject[];
  trafficSignals: TrafficSignalActor[];
  collidableBounds: { x: number; z: number; radius: number }[];
  roadSegments: RoadSegmentPolyline[];
  mapData: WorldMapData;
  getHeightAt: (x: number, z: number) => number;
  getClosestRoadInfo: (pos: THREE.Vector3) => {
    roadName: string;
    roadCode: string;
    roadWidth: number;
    lateralOffset: number;
    nearestSettlement: BagalkotSettlement;
    settlementDist: number;
  };
  updateStreaming: (playerPos: THREE.Vector3, quality: GraphicsQuality, isSoftwareGl: boolean) => number;
  setGPSRoute: (waypoints: { x: number; z: number }[] | null) => void;
  setActiveEventBeacon: (settlementId: string | null) => void;
  dispose: () => void;
}

/**
 * Computes terrain height across Bagalkot District:
 * - Central/North Bagalkot, Bilgi, Mudhol, Jamkhandi: level Deccan black-soil plains (0m)
 * - Badami & Kerur (-Z = +200..+750 south): sculpted red sandstone hills rising near perimeter
 * - Ilkal & Karadi (+X east, +Z south): pink granite hillocks
 * - Malaprabha & Ghataprabha river valleys: depressed river channels (-2.0m) spanned by bridges
 */
export function getBagalkotHeightAt(x: number, z: number): number {
  let h = 0;

  // River Malaprabha gently winding east-west around z ≈ 260..420 (near Badami/Pattadakal/Aihole/Kamatagi)
  const riverZ = 310 + Math.sin(x * 0.0045) * 95;
  const distRiver = Math.abs(z - riverZ);
  if (distRiver < 34 && Math.abs(x) < 1600) {
    const t = Math.cos((distRiver / 34) * (Math.PI * 0.5));
    h -= t * 2.1;
  }

  // Badami & Kerur Red Sandstone Cliffs outside core town corridors
  const badami = BAGALKOT_SETTLEMENT_MAP.badami;
  if (badami) {
    const dBadami = Math.hypot(x - (badami.x - 120), z - (badami.z + 115));
    if (dBadami < 170 && dBadami > 52) {
      h += Math.sin(((170 - dBadami) / 118) * Math.PI * 0.5) * 14;
    }
  }

  // Soft outer district elevation rim so world never terminates in void
  const radial = Math.max(Math.abs(x) / 3150, Math.abs(z) / 2150);
  if (radial > 1.0) {
    h += Math.min(28, (radial - 1.0) * 42);
  }

  return h;
}

export function buildBagalkotWorld(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): BuiltBagalkotWorld {
  const globalDisposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    globalDisposables.push(x);
    return x;
  };

  const group = new THREE.Group();

  // Shared Wet Road Uniforms (same shader pipeline as Highway Mode)
  const wetRoadUniforms: WetRoadUniforms = {
    uRainWetness: { value: 0 },
    uRainTime: { value: 0 },
    uSkyReflectColor: { value: new THREE.Color(0x9ecae1) },
    uSunDir: { value: new THREE.Vector3(-0.4, 0.72, 0.3).normalize() },
    uHeadlightOrigin: { value: new THREE.Vector3() },
    uHeadlightDir: { value: new THREE.Vector3(0, 0, -1) },
    uHeadlightOn: { value: 0 },
    uLightningBoost: { value: 0 },
  };

  // Sky Dome & Sun/Moon Disc
  const skyDomeTex = track(createSkyDomeTexture('morning', 'sunny'));
  const skyDomeMat = track(
    new THREE.MeshBasicMaterial({ map: skyDomeTex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  const skyDomeMesh = new THREE.Mesh(track(new THREE.SphereGeometry(950, 24, 16)), skyDomeMat);
  skyDomeMesh.renderOrder = -2;
  group.add(skyDomeMesh);

  const celestialMat = track(
    new THREE.MeshBasicMaterial({ color: 0xfef3c7, fog: false, depthWrite: false })
  );
  const celestialDisc = new THREE.Mesh(track(new THREE.CircleGeometry(28, 20)), celestialMat);
  celestialDisc.renderOrder = -1;
  group.add(celestialDisc);

  const cloudGroup = new THREE.Group();
  const cloudMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 })
  );
  const puffGeo = track(new THREE.SphereGeometry(14, 10, 8));
  for (let i = 0; i < 16; i++) {
    const cg = new THREE.Group();
    const ang = (i / 16) * Math.PI * 2;
    const rad = 420 + (i % 3) * 140;
    cg.position.set(Math.cos(ang) * rad, 140 + (i % 4) * 20, Math.sin(ang) * rad);
    for (let p = 0; p < 3; p++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      m.position.set((p - 1) * 16, p === 1 ? 5 : 0, 0);
      m.scale.set(1.4, 0.55, 1.1);
      cg.add(m);
    }
    cloudGroup.add(cg);
  }
  group.add(cloudGroup);

  // Vast Seamless Bagalkot District Deccan Ground Plane (Black Cotton Soil + Dry Grasslands)
  const grassTex = track(createGrassFarmTexture(maxAnisotropy, 'village_farms'));
  grassTex.repeat.set(95, 95);
  const grassNorm = track(createGrassFarmNormalMap(maxAnisotropy));
  grassNorm.repeat.set(95, 95);

  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: grassTex,
      normalMap: grassNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      color: 0xa69b7c, // North Karnataka warm red/black agricultural hue tint
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const groundMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(8400, 6400, 1, 1)), groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.04;
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // Malaprabha & Almatti Water Ribbon (shimmering blue-teal river across valley)
  const waterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e7490,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.88,
    })
  );
  const riverPts: THREE.Vector3[] = [];
  for (let rx = -1700; rx <= 1700; rx += 140) {
    const rz = 310 + Math.sin(rx * 0.0045) * 95;
    riverPts.push(new THREE.Vector3(rx, -0.35, rz));
  }
  const riverCurve = new THREE.CatmullRomCurve3(riverPts);
  const riverGeo = track(new THREE.PlaneGeometry(3400, 42, 48, 1));
  riverGeo.rotateX(-Math.PI / 2);
  const posAttr = riverGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const centerZ = 310 + Math.sin(vx * 0.0045) * 95;
    posAttr.setZ(i, centerZ + vz);
  }
  riverGeo.computeVertexNormals();
  const riverMesh = new THREE.Mesh(riverGeo, waterMat);
  riverMesh.position.y = -0.25;
  group.add(riverMesh);
  void riverCurve;

  // Shared Texture & Material Pool for Streamed Tiles
  const roadTexSet = createRoadTextureSet(maxAnisotropy);
  track(roadTexSet.map);
  track(roadTexSet.normalMap);
  track(roadTexSet.roughnessMap);
  track(roadTexSet.aoMap);

  const highwayRoadMat = track(
    new THREE.MeshStandardMaterial({
      map: roadTexSet.map,
      normalMap: roadTexSet.normalMap,
      roughnessMap: roadTexSet.roughnessMap,
      aoMap: roadTexSet.aoMap,
      aoMapIntensity: 0.72,
      roughness: 0.9,
      metalness: 0.08,
    })
  );
  highwayRoadMat.onBeforeCompile = (shader) => {
    shader.uniforms.uRainWetness = wetRoadUniforms.uRainWetness;
    shader.uniforms.uRainTime = wetRoadUniforms.uRainTime;
    shader.uniforms.uSkyReflectColor = wetRoadUniforms.uSkyReflectColor;
    shader.uniforms.uSunDir = wetRoadUniforms.uSunDir;
    shader.uniforms.uHeadlightOrigin = wetRoadUniforms.uHeadlightOrigin;
    shader.uniforms.uHeadlightDir = wetRoadUniforms.uHeadlightDir;
    shader.uniforms.uHeadlightOn = wetRoadUniforms.uHeadlightOn;
    shader.uniforms.uLightningBoost = wetRoadUniforms.uLightningBoost;
    shader.vertexShader =
      `varying vec3 vWetWorldPos;\n` +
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
       varying vec3 vWetWorldPos;\n` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float puddle = smoothstep(0.35, 0.75, fract(sin(dot(floor(vWetWorldPos.xz * 0.12), vec2(12.9898, 78.233))) * 43758.5453)) * uRainWetness;
          diffuseColor.rgb *= mix(1.0, mix(0.65, 0.34, puddle), uRainWetness);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, mix(0.35, 0.06, puddle), uRainWetness);`
        )
        .replace(
          '#include <opaque_fragment>',
          `if (uRainWetness > 0.01) {
            vec3 vVec = normalize(cameraPosition - vWetWorldPos);
            float fres = pow(1.0 - max(vVec.y, 0.0), 2.5);
            vec3 refl = (uSkyReflectColor + vec3(0.7, 0.8, 1.0) * uLightningBoost) * fres * uRainWetness * (0.35 + 0.55 * puddle);
            vec3 toF = vWetWorldPos - uHeadlightOrigin;
            float fwd = dot(toF, uHeadlightDir);
            float lat = length(toF - uHeadlightDir * fwd);
            float cone = smoothstep(0.5, 4.0, fwd) * smoothstep(58.0, 8.0, fwd) * smoothstep(5.5 + fwd * 0.12, 0.25, lat);
            outgoingLight += refl + vec3(1.0, 0.95, 0.82) * cone * uHeadlightOn * uRainWetness * 0.75;
          }
          #include <opaque_fragment>`
        );
  };
  highwayRoadMat.customProgramCacheKey = () => 'bagalkot_wet_road_v1';

  const ruralRoadMat = track(
    new THREE.MeshStandardMaterial({
      map: roadTexSet.map,
      normalMap: roadTexSet.normalMap,
      color: 0xa89f91,
      roughness: 0.94,
      metalness: 0.03,
    })
  );

  const lampBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfef08a,
      emissiveIntensity: 0,
    })
  );

  const urbanTexGlass = createUrbanFacadeTextures(maxAnisotropy, 'glass');
  track(urbanTexGlass.map);
  track(urbanTexGlass.emissiveMap);
  track(urbanTexGlass.roughnessMap);

  const urbanTexConcrete = createUrbanFacadeTextures(maxAnisotropy, 'concrete');
  track(urbanTexConcrete.map);
  track(urbanTexConcrete.emissiveMap);
  track(urbanTexConcrete.roughnessMap);

  const villageTex = createVillageHouseTextures(maxAnisotropy);
  track(villageTex.wallMap);
  track(villageTex.roofMap);

  const urbanNightMats: THREE.MeshStandardMaterial[] = [];
  const urbanGlassMat = track(
    new THREE.MeshStandardMaterial({
      map: urbanTexGlass.map,
      emissiveMap: urbanTexGlass.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughnessMap: urbanTexGlass.roughnessMap,
      metalness: 0.35,
    })
  );
  const urbanConcMat = track(
    new THREE.MeshStandardMaterial({
      map: urbanTexConcrete.map,
      emissiveMap: urbanTexConcrete.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughnessMap: urbanTexConcrete.roughnessMap,
    })
  );
  urbanNightMats.push(urbanGlassMat, urbanConcMat);

  const villageWallMat = track(
    new THREE.MeshStandardMaterial({ map: villageTex.wallMap, roughness: 0.88 })
  );
  const villageRoofMat = track(
    new THREE.MeshStandardMaterial({ map: villageTex.roofMap, roughness: 0.82 })
  );
  const sandstoneMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.88, metalness: 0.05 })
  );
  const blackSoilMat = track(
    new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.96, metalness: 0.02 })
  );
  const cropCaneMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.86 })
  );
  const cropCottonMat = track(
    new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.85 })
  );
  const treeTrunkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 })
  );
  const treeCanopyMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2f5e24, roughness: 0.85 })
  );

  // Build Connected District Road Network Ribbon Geometries (Always crisp & drivable across district!)
  const roadSegments: RoadSegmentPolyline[] = [];
  const roadGroup = new THREE.Group();
  group.add(roadGroup);

  const bridgeMat = track(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78, metalness: 0.12 })
  );

  for (const edge of BAGALKOT_ROAD_EDGES) {
    const a = BAGALKOT_SETTLEMENT_MAP[edge.fromId];
    const b = BAGALKOT_SETTLEMENT_MAP[edge.toId];
    if (!a || !b) continue;

    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1) continue;
    const dirX = dx / len;
    const dirZ = dz / len;

    roadSegments.push({
      edge,
      ax: a.x,
      az: a.z,
      bx: b.x,
      bz: b.z,
      length: len,
      dirX,
      dirZ,
    });

    const segGeo = track(new THREE.PlaneGeometry(edge.width, len, 1, Math.max(2, Math.round(len / 45))));
    segGeo.rotateX(-Math.PI / 2);
    // Repeat road UVs realistically along length
    const uvAttr = segGeo.attributes.uv as THREE.BufferAttribute;
    const repeatLen = len / 24;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setY(i, uvAttr.getY(i) * repeatLen);
    }
    segGeo.setAttribute('uv2', uvAttr.clone());

    const yaw = Math.atan2(dx, dz);
    const mat = edge.roadClass === 'VR' ? ruralRoadMat : highwayRoadMat;
    const roadMesh = new THREE.Mesh(segGeo, mat);
    roadMesh.position.set((a.x + b.x) * 0.5, 0.04 + (edge.roadClass === 'NH' ? 0.02 : 0), (a.z + b.z) * 0.5);
    roadMesh.rotation.y = yaw;
    roadMesh.receiveShadow = true;
    roadGroup.add(roadMesh);

    // If this road crosses the Malaprabha River valley, mount a solid concrete bridge span!
    const midZ = (a.z + b.z) * 0.5;
    const midX = (a.x + b.x) * 0.5;
    const rCenter = 310 + Math.sin(midX * 0.0045) * 95;
    if (Math.abs(midZ - rCenter) < 120 && ((a.z - rCenter) * (b.z - rCenter) <= 0)) {
      const bridgeDeck = new THREE.Mesh(
        track(new THREE.BoxGeometry(edge.width + 1.4, 0.45, 72)),
        bridgeMat
      );
      bridgeDeck.position.set(midX, 0.05, rCenter);
      bridgeDeck.rotation.y = yaw;
      roadGroup.add(bridgeDeck);
      for (const s of [-1, 1]) {
        const parapet = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.35, 0.85, 72)),
          bridgeMat
        );
        parapet.position.set(
          midX + Math.cos(yaw) * s * (edge.width * 0.5 + 0.4),
          0.6,
          rCenter - Math.sin(yaw) * s * (edge.width * 0.5 + 0.4)
        );
        parapet.rotation.y = yaw;
        roadGroup.add(parapet);
      }
    }
  }

  // Settlement Junction Roundabouts + Bus Stands + Fuel Bunks (so buses & DJ missions work everywhere!)
  const stopObjects: StopWorldObject[] = [];
  const collidableBounds: { x: number; z: number; radius: number }[] = [];
  const beaconGeo = track(new THREE.CylinderGeometry(5.5, 5.5, 0.14, 24, 1, true));
  const asphaltHubMat = track(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 })
  );

  for (const s of BAGALKOT_SETTLEMENTS) {
    const hubRadius = s.kind === 'city' ? 22 : s.kind === 'town' ? 16 : 12;
    const hubDisc = new THREE.Mesh(track(new THREE.CircleGeometry(hubRadius, 24)), asphaltHubMat);
    hubDisc.rotation.x = -Math.PI / 2;
    hubDisc.position.set(s.x, 0.07, s.z);
    hubDisc.receiveShadow = true;
    roadGroup.add(hubDisc);

    if (s.hasBusStand || s.hasFuelStation) {
      const bayOffset = hubRadius + 1.5;
      const bayPos = new THREE.Vector3(s.x + bayOffset, 0, s.z);
      const bMat = track(
        new THREE.MeshBasicMaterial({
          color: s.hasFuelStation && !s.hasBusStand ? 0xf59e0b : 0x22c55e,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        })
      );
      const ring = new THREE.Mesh(beaconGeo, bMat);
      ring.position.set(bayPos.x, 0.12, bayPos.z);
      roadGroup.add(ring);

      stopObjects.push({
        stop: {
          id: `bgk_${s.id}`,
          name: `${s.name} ${s.hasFuelStation && !s.hasBusStand ? 'Bunk' : 'Stand'}`,
          kannadaName: s.kannadaName,
          t: 0,
          type: s.kind === 'city' ? 'terminal' : 'stop',
          waitingPassengers: s.kind === 'city' ? 14 : s.kind === 'town' ? 10 : 6,
        },
        worldPos: new THREE.Vector3(s.x + bayOffset + 4, 0, s.z),
        bayPos,
        forward: new THREE.Vector3(0, 0, -1),
        passengerMeshes: [],
        passengerBaseX: [],
        passengerBaseZ: [],
        alightingMeshes: [],
        alightingTimer: 0,
        beaconMat: bMat,
        collected: false,
      });
    }
  }

  // In-World 3D GPS Route Line Ribbon + Active DJ Event Mission Glowing Stage Ring
  const gpsLineMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  let gpsLineMesh: THREE.Mesh | null = null;

  const eventBeaconGroup = new THREE.Group();
  const evRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
  );
  const evRing = new THREE.Mesh(track(new THREE.RingGeometry(6.8, 8.2, 32)), evRingMat);
  evRing.rotation.x = -Math.PI / 2;
  evRing.position.y = 0.14;
  eventBeaconGroup.add(evRing);
  const evPillar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.4, 1.8, 22, 16, 1, true)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
  );
  evPillar.position.y = 11;
  eventBeaconGroup.add(evPillar);
  eventBeaconGroup.visible = false;
  group.add(eventBeaconGroup);

  // Dynamic Streaming Tile Manager (480m x 480m chunks around active vehicle)
  const streamingRoot = new THREE.Group();
  group.add(streamingRoot);
  const activeTiles = new Map<string, StreamedTile>();

  const buildTile = (tx: number, tz: number, isSwGl: boolean): StreamedTile => {
    const tGroup = new THREE.Group();
    const disposables: { dispose: () => void }[] = [];
    const tTrack = <T extends { dispose: () => void }>(d: T): T => {
      disposables.push(d);
      return d;
    };

    const minX = tx * TILE_SIZE;
    const minZ = tz * TILE_SIZE;
    const maxX = minX + TILE_SIZE;
    const maxZ = minZ + TILE_SIZE;
    const midX = minX + TILE_SIZE * 0.5;
    const midZ = minZ + TILE_SIZE * 0.5;

    // 1. Tile Sub-Terrain Patch around hills/river (seamless zero-gap overlap + skirt!)
    if (midZ > 150 || Math.abs(midX) > 1300) {
      const tGeo = tTrack(new THREE.PlaneGeometry(TILE_SIZE + 8, TILE_SIZE + 8, 8, 8));
      tGeo.rotateX(-Math.PI / 2);
      const pAttr = tGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pAttr.count; i++) {
        const wx = midX + pAttr.getX(i);
        const wz = midZ + pAttr.getZ(i);
        pAttr.setY(i, getBagalkotHeightAt(wx, wz) - 0.03);
      }
      tGeo.computeVertexNormals();
      const tMesh = new THREE.Mesh(tGeo, groundMat);
      tMesh.position.set(midX, 0, midZ);
      tMesh.receiveShadow = true;
      tGroup.add(tMesh);
    }

    // Seeded pseudo-random deterministic per tile coordinate
    let seed = ((tx * 73856093) ^ (tz * 19349663)) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Helper to keep props off roads
    const nearRoad = (wx: number, wz: number, minClearance: number): boolean => {
      for (const seg of roadSegments) {
        const vx = wx - seg.ax;
        const vz = wz - seg.az;
        const proj = Math.max(0, Math.min(seg.length, vx * seg.dirX + vz * seg.dirZ));
        const cx = seg.ax + seg.dirX * proj;
        const cz = seg.az + seg.dirZ * proj;
        if (Math.hypot(wx - cx, wz - cz) < seg.edge.width * 0.65 + minClearance) {
          return true;
        }
      }
      return false;
    };

    // 2. Settlements inside this tile: Towns, Village Houses, Temples, Schools, Petrol Pumps, Bus Stands
    for (const s of BAGALKOT_SETTLEMENTS) {
      if (s.x >= minX && s.x < maxX && s.z >= minZ && s.z < maxZ) {
        const bCount = s.kind === 'city' ? 14 : s.kind === 'town' ? 9 : 6;
        for (let b = 0; b < bCount; b++) {
          const angle = (b / bCount) * Math.PI * 2 + 0.35;
          const dist = (s.kind === 'city' ? 28 : 20) + (b % 3) * 14;
          const bx = s.x + Math.cos(angle) * dist;
          const bz = s.z + Math.sin(angle) * dist;
          if (nearRoad(bx, bz, 5.5)) continue;

          if (s.kind === 'city' && b < 6) {
            const h = 14 + (b % 4) * 7;
            const w = 9 + (b % 3) * 3;
            const bldg = new THREE.Mesh(
              tTrack(new THREE.BoxGeometry(w, h, w)),
              b % 2 === 0 ? urbanGlassMat : urbanConcMat
            );
            bldg.position.set(bx, h * 0.5, bz);
            bldg.castShadow = !isSwGl;
            tGroup.add(bldg);
          } else {
            // Traditional North Karnataka flat-roofed stone / terracotta village house
            const bw = 7.5 + (b % 3) * 1.8;
            const bh = 3.8 + (b % 2) * 2.2;
            const house = new THREE.Mesh(
              tTrack(new THREE.BoxGeometry(bw, bh, bw * 0.85)),
              villageWallMat
            );
            house.position.set(bx, bh * 0.5, bz);
            house.rotation.y = angle;
            tGroup.add(house);

            const roof = new THREE.Mesh(
              tTrack(new THREE.ConeGeometry(bw * 0.72, 2.0, 4)),
              villageRoofMat
            );
            roof.position.set(bx, bh + 1.0, bz);
            roof.rotation.y = angle + Math.PI * 0.25;
            tGroup.add(roof);
          }
        }

        // Chalukya / North Karnataka Sandstone Temple Shikhara (Badami, Pattadakal, Aihole, Kudalasangama, villages)
        if (s.hasTemple) {
          const txPos = s.x - 26;
          const tzPos = s.z - 22;
          if (!nearRoad(txPos, tzPos, 6)) {
            const plinth = new THREE.Mesh(tTrack(new THREE.BoxGeometry(10, 1.4, 12)), sandstoneMat);
            plinth.position.set(txPos, 0.7, tzPos);
            tGroup.add(plinth);
            const hall = new THREE.Mesh(tTrack(new THREE.BoxGeometry(8, 4.2, 9)), sandstoneMat);
            hall.position.set(txPos, 3.5, tzPos);
            tGroup.add(hall);
            for (let tier = 0; tier < 3; tier++) {
              const sW = 5.4 - tier * 1.3;
              const shikhara = new THREE.Mesh(tTrack(new THREE.BoxGeometry(sW, 1.6, sW)), sandstoneMat);
              shikhara.position.set(txPos, 6.2 + tier * 1.5, tzPos - 2);
              tGroup.add(shikhara);
            }
          }
        }

        // Roadside Fuel Station Canopy
        if (s.hasFuelStation) {
          const fx = s.x + 22;
          const fz = s.z + 18;
          const canopyMat = tTrack(
            new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 })
          );
          const roof = new THREE.Mesh(tTrack(new THREE.BoxGeometry(10, 0.7, 7)), canopyMat);
          roof.position.set(fx, 4.5, fz);
          tGroup.add(roof);
          for (const px of [-4, 4]) {
            const p = new THREE.Mesh(tTrack(new THREE.CylinderGeometry(0.25, 0.25, 4.5, 8)), bridgeMat);
            p.position.set(fx + px, 2.25, fz);
            tGroup.add(p);
          }
        }
      }
    }

    // 3. Agricultural Black-Soil Fields (Sugarcane, Cotton & Maize Plots)
    for (let f = 0; f < 5; f++) {
      const fx = minX + 60 + rnd() * (TILE_SIZE - 120);
      const fz = minZ + 60 + rnd() * (TILE_SIZE - 120);
      if (nearRoad(fx, fz, 26)) continue;

      const fw = 42 + rnd() * 34;
      const fd = 36 + rnd() * 28;
      const soilPatch = new THREE.Mesh(tTrack(new THREE.PlaneGeometry(fw, fd)), blackSoilMat);
      soilPatch.rotation.x = -Math.PI / 2;
      soilPatch.position.set(fx, 0.03, fz);
      tGroup.add(soilPatch);

      const isCane = f % 2 === 0;
      const rowMat = isCane ? cropCaneMat : cropCottonMat;
      const rowCount = 4;
      for (let r = 0; r < rowCount; r++) {
        const cropStrip = new THREE.Mesh(
          tTrack(new THREE.BoxGeometry(fw * 0.86, isCane ? 2.1 : 0.95, 2.4)),
          rowMat
        );
        cropStrip.position.set(fx, (isCane ? 1.05 : 0.48), fz - fd * 0.35 + r * (fd * 0.22));
        tGroup.add(cropStrip);
      }
    }

    // 4. Instanced Roadside Neem/Tamarind Trees & Electric Streetlight Poles (Android Batching)
    const treeCount = 26;
    const trunkGeo = tTrack(new THREE.CylinderGeometry(0.24, 0.38, 3.6, 7));
    const canopyGeo = tTrack(new THREE.DodecahedronGeometry(2.3, 1));
    const trunks = new THREE.InstancedMesh(trunkGeo, treeTrunkMat, treeCount);
    const canopies = new THREE.InstancedMesh(canopyGeo, treeCanopyMat, treeCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    let placedTrees = 0;

    for (let i = 0; i < 65 && placedTrees < treeCount; i++) {
      const txW = minX + 20 + rnd() * (TILE_SIZE - 40);
      const tzW = minZ + 20 + rnd() * (TILE_SIZE - 40);
      if (nearRoad(txW, tzW, 4.5)) continue;
      const hY = getBagalkotHeightAt(txW, tzW);
      if (hY < -0.5) continue;
      const sc = 0.8 + rnd() * 0.55;
      dummy.position.set(txW, hY + 1.8 * sc, tzW);
      dummy.scale.setScalar(sc);
      dummy.rotation.y = rnd() * Math.PI * 2;
      dummy.updateMatrix();
      trunks.setMatrixAt(placedTrees, dummy.matrix);

      dummy.position.set(txW, hY + 4.3 * sc, tzW);
      dummy.scale.set(sc * 1.15, sc * 0.88, sc * 1.15);
      dummy.updateMatrix();
      canopies.setMatrixAt(placedTrees, dummy.matrix);
      tint.setHSL(0.26 + rnd() * 0.06, 0.46, 0.25 + rnd() * 0.12);
      canopies.setColorAt(placedTrees, tint);
      placedTrees++;
    }
    trunks.count = placedTrees;
    canopies.count = placedTrees;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    tGroup.add(trunks, canopies);

    // Streetlight poles along major roads passing through this tile
    for (const seg of roadSegments) {
      const midSegX = (seg.ax + seg.bx) * 0.5;
      const midSegZ = (seg.az + seg.bz) * 0.5;
      if (
        midSegX < minX - 240 ||
        midSegX > maxX + 240 ||
        midSegZ < minZ - 240 ||
        midSegZ > maxZ + 240
      ) {
        continue;
      }
      const steps = Math.max(1, Math.floor(seg.length / 85));
      for (let st = 1; st <= steps; st++) {
        const frac = st / (steps + 1);
        const px = seg.ax + seg.dirX * seg.length * frac;
        const pz = seg.az + seg.dirZ * seg.length * frac;
        if (px < minX || px >= maxX || pz < minZ || pz >= maxZ) continue;
        const sideX = -seg.dirZ * (seg.edge.width * 0.58 + 1.1);
        const sideZ = seg.dirX * (seg.edge.width * 0.58 + 1.1);
        const pole = new THREE.Mesh(tTrack(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 6)), bridgeMat);
        pole.position.set(px + sideX, 3.1, pz + sideZ);
        tGroup.add(pole);

        const bulb = new THREE.Mesh(tTrack(new THREE.BoxGeometry(0.65, 0.16, 0.25)), lampBulbMat);
        bulb.position.set(px + sideX * 0.86, 6.2, pz + sideZ * 0.86);
        tGroup.add(bulb);
      }
    }

    return { key: `${tx}_${tz}`, tx, tz, group: tGroup, disposables };
  };

  const updateStreaming = (
    playerPos: THREE.Vector3,
    quality: GraphicsQuality,
    isSwGl: boolean
  ): number => {
    const ptx = Math.floor(playerPos.x / TILE_SIZE);
    const ptz = Math.floor(playerPos.z / TILE_SIZE);
    const radius = quality === 'low' || quality === 'medium' ? 1 : 2;

    const needed = new Set<string>();
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const tx = ptx + dx;
        const tz = ptz + dz;
        const key = `${tx}_${tz}`;
        needed.add(key);
        if (!activeTiles.has(key)) {
          const tile = buildTile(tx, tz, isSwGl);
          activeTiles.set(key, tile);
          streamingRoot.add(tile.group);
        }
      }
    }

    // Unload tiles beyond radius + 1 so memory stays bounded on Android
    for (const [key, tile] of activeTiles.entries()) {
      if (Math.abs(tile.tx - ptx) > radius + 1 || Math.abs(tile.tz - ptz) > radius + 1) {
        streamingRoot.remove(tile.group);
        tile.disposables.forEach((d) => d.dispose());
        activeTiles.delete(key);
      }
    }

    return activeTiles.size;
  };

  const getClosestRoadInfo = (pos: THREE.Vector3) => {
    let bestSeg = roadSegments[0];
    let bestDist = Infinity;
    for (const seg of roadSegments) {
      const vx = pos.x - seg.ax;
      const vz = pos.z - seg.az;
      const proj = Math.max(0, Math.min(seg.length, vx * seg.dirX + vz * seg.dirZ));
      const cx = seg.ax + seg.dirX * proj;
      const cz = seg.az + seg.dirZ * proj;
      const d = Math.hypot(pos.x - cx, pos.z - cz);
      if (d < bestDist) {
        bestDist = d;
        bestSeg = seg;
      }
    }
    const nearest = findNearestSettlement(pos.x, pos.z);
    return {
      roadName: bestSeg ? bestSeg.edge.name : 'Bagalkot Open Road',
      roadCode: bestSeg ? bestSeg.edge.code : 'KA-29',
      roadWidth: bestSeg ? bestSeg.edge.width : 12,
      lateralOffset: bestDist,
      nearestSettlement: nearest.settlement,
      settlementDist: nearest.distance,
    };
  };

  const setGPSRoute = (waypoints: { x: number; z: number }[] | null) => {
    if (gpsLineMesh) {
      group.remove(gpsLineMesh);
      gpsLineMesh.geometry.dispose();
      gpsLineMesh = null;
    }
    if (!waypoints || waypoints.length < 2) return;

    const pts3d = waypoints.map((p) => new THREE.Vector3(p.x, 0.25, p.z));
    const curve = new THREE.CatmullRomCurve3(pts3d, false, 'catmullrom', 0.15);
    const tubeGeo = new THREE.TubeGeometry(curve, Math.max(16, waypoints.length * 10), 0.75, 4, false);
    gpsLineMesh = new THREE.Mesh(tubeGeo, gpsLineMat);
    gpsLineMesh.renderOrder = 2;
    group.add(gpsLineMesh);
  };

  const setActiveEventBeacon = (settlementId: string | null) => {
    if (!settlementId) {
      eventBeaconGroup.visible = false;
      return;
    }
    const s = BAGALKOT_SETTLEMENT_MAP[settlementId];
    if (!s) {
      eventBeaconGroup.visible = false;
      return;
    }
    eventBeaconGroup.position.set(s.x, 0.08, s.z);
    eventBeaconGroup.visible = true;
  };

  const mapData: WorldMapData = {
    mode: 'bagalkot_district',
    mainPath: [],
    bypassPath: [],
    roadEdges: BAGALKOT_ROAD_EDGES.map((e) => {
      const a = BAGALKOT_SETTLEMENT_MAP[e.fromId];
      const b = BAGALKOT_SETTLEMENT_MAP[e.toId];
      return {
        id: e.id,
        roadClass: e.roadClass,
        points: a && b ? [{ x: a.x, z: a.z }, { x: b.x, z: b.z }] : [],
      };
    }),
    stops: BAGALKOT_SETTLEMENTS.map((s) => {
      const hasEvent = BAGALKOT_DJ_EVENTS.some((ev) => ev.settlementId === s.id);
      return {
        id: s.id,
        name: s.name,
        type: hasEvent ? 'event' : s.hasFuelStation && !s.hasBusStand ? 'fuel' : 'settlement',
        kind: s.kind,
        x: s.x,
        z: s.z,
      };
    }),
  };

  // Seed initial tile around Bagalkot City
  updateStreaming(new THREE.Vector3(0, 0, 0), 'high', isSoftwareGl);

  return {
    group,
    wetRoadUniforms,
    lampBulbMat,
    urbanNightMats,
    skyDomeMesh,
    skyDomeMat,
    celestialDisc,
    celestialMat,
    cloudGroup,
    cloudMat,
    stopObjects,
    trafficSignals: [],
    collidableBounds,
    roadSegments,
    mapData,
    getHeightAt: getBagalkotHeightAt,
    getClosestRoadInfo,
    updateStreaming,
    setGPSRoute,
    setActiveEventBeacon,
    dispose: () => {
      if (gpsLineMesh) {
        group.remove(gpsLineMesh);
        gpsLineMesh.geometry.dispose();
        gpsLineMesh = null;
      }
      for (const tile of activeTiles.values()) {
        streamingRoot.remove(tile.group);
        tile.disposables.forEach((d) => d.dispose());
      }
      activeTiles.clear();
      globalDisposables.forEach((d) => d.dispose());
    },
  };
}
