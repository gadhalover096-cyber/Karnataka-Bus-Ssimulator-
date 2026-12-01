import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { djAudioManager } from '../audio/DJAudioManager';
import { soundEngine } from '../audio/soundEngine';
import {
  BAGALKOT_SETTLEMENT_MAP,
  computeBagalkotGPSRoute,
  DEFAULT_TRACTOR_CUSTOMIZATION,
  DJ_CONVOY_SPEC,
  DJ_TRACTOR_SPEC,
} from '../data/bagalkotData';
import { BUS_SPECS, DEFAULT_DJ_LIGHTING, ROUTE_SPECS } from '../data/gameData';
import {
  ActiveVehicleType,
  BusId,
  CameraMode,
  DJEventMission,
  DJLightingSettings,
  GarageCameraView,
  GarageUpgrades,
  GearMode,
  GraphicsQuality,
  RouteId,
  TelemetryState,
  TimeOfDay,
  TractorCustomization,
  TripSummary,
  WeatherMode,
  WorldMapData,
  WorldModeId,
} from '../types/game';
import { BagalkotTrafficManager, MissionManager } from './BagalkotTrafficAndEvents';
import { buildBagalkotWorld, BuiltBagalkotWorld } from './BagalkotWorld';
import {
  buildBusModel,
  buildTrafficVehicle,
  BuiltBus,
  getBusDisplayDestination,
  TrafficVehicleKind,
} from './busModels';
import {
  buildDJTruckModel,
  buildGanapatiTractorModel,
  buildGanapatiTrailerModel,
  BuiltDJTruck,
  BuiltGanapatiTractor,
  BuiltGanapatiTrailer,
  ConvoyArticulatedPhysics,
} from './DJConvoyModels';
import { DJLightManager } from './DJLightManager';
import { BusAssetLoader, OPTIONAL_GLB_MODEL_URLS } from './glbLoader';
import { createRoadEventSystem, RoadEventSystem } from './roadEvents';
import { createSkyDomeTexture, createStudioFloorTexture } from './textures';
import {
  buildDJTrailerModel,
  buildTractorModel,
  BuiltDJTrailer,
  BuiltTractor,
  TrailerPhysics,
} from './TractorAndTrailer';
import { buildKarnatakaWorld, BuiltWorld } from './worldBuilder';

// Pre-allocated math helpers for zero GC in render loop
const _vec3A = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _camCurrentLookAt = new THREE.Vector3();

interface TrafficActor {
  mesh: THREE.Group;
  branchId: 'main' | 'bypass';
  t: number;
  laneOffset: number; // -3.4 (with player) or +3.4 (oncoming)
  baseSpeedMps: number;
  currentSpeedMps: number;
  direction: 1 | -1;
  radius: number;
}

export interface EngineCallbacks {
  onTelemetry: (t: TelemetryState) => void;
  onTripComplete: (summary: TripSummary) => void;
  onMoneyEarned: (amount: number, passengersAdded: number, kmAdded: number) => void;
  onWorldLoaded?: (mapData: WorldMapData) => void;
  onDJMissionComplete?: (mission: DJEventMission) => void;
}

export class BusGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private maxAnisotropy: number;

  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyColor = new THREE.Color(0x7dd3fc);
  private fog: THREE.FogExp2;

  private world: BuiltWorld | null = null;
  private bagalkotWorld: BuiltBagalkotWorld | null = null;
  private bus: BuiltBus | null = null;
  private tractor: BuiltTractor | null = null;
  private djTrailer: BuiltDJTrailer | null = null;
  private trailerPhysics = new TrailerPhysics();
  private djTruck: BuiltDJTruck | null = null;
  private ganapatiTractor: BuiltGanapatiTractor | null = null;
  private ganapatiTrailer: BuiltGanapatiTrailer | null = null;
  private convoyPhysics = new ConvoyArticulatedPhysics();
  private generatorOn = true;
  private djLightManager = new DJLightManager();
  private bagalkotTraffic: BagalkotTrafficManager | null = null;
  private missionManager = new MissionManager();
  private activeStreamTiles = 0;
  private streamCheckTimer = 0;

  private exhaustGroup: THREE.Group;
  private exhaustPuffs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number; vx: number; vz: number }[] = [];
  private exhaustSpawnTimer = 0;

  private assetLoader: BusAssetLoader;
  private currentSkyTex: THREE.Texture | null = null;
  private glbRequestSeq = 0;
  private propHitCooldown = 0;
  private traffic: TrafficActor[] = [];
  private roadEvents: RoadEventSystem | null = null;
  private currentSplineT = 0.02;
  private hazardBlinkTimer = 0;
  private hazardBlinkOn = false;

  // Particle-based rain streaks & road splash spray
  private rainPoints: THREE.Points;
  private rainPositions: Float32Array;
  private maxRainCount = 2200;
  private rainStreakUniforms: { uIntensity: { value: number } };
  private rainSplashPoints: THREE.Points;
  private rainSplashPositions: Float32Array;
  private maxSplashCount = 640;
  private rainWetness = 0;
  private elapsedTime = 0;
  private lightningFlash = 0;
  private lightningCooldown = 3.5;

  // Android Adaptive Resolution / Performance Scaler
  private emaFrameMs = 16.6;
  private slowFrameSeconds = 0;
  private adaptiveScale = 1.0;
  private fpsLimit: 30 | 60 = 60;
  private fpsAccumDt = 0;

  // Config state
  private mode: 'showcase' | 'playing' | 'paused' = 'showcase';
  private showcasePreset: 'title' | 'garage' = 'title';
  private worldMode: WorldModeId = 'karnataka_routes';
  private vehicleType: ActiveVehicleType = 'bus';
  private busId: BusId = 'ksrtc_ordinary';
  private routeId: RouteId = 'bengaluru_mysuru';
  private upgrades: GarageUpgrades = { engineLevel: 1, brakeLevel: 1, tankLevel: 1 };
  private tractorCustomization: TractorCustomization = { ...DEFAULT_TRACTOR_CUSTOMIZATION };
  private djLighting: DJLightingSettings = { ...DEFAULT_DJ_LIGHTING };
  private timeOfDay: TimeOfDay = 'morning';
  private weather: WeatherMode = 'sunny';
  private cameraMode: CameraMode = 'chase';
  private gearMode: GearMode = 'auto';
  private graphicsQuality: GraphicsQuality = 'high';

  // GPS state in Bagalkot open world
  private gpsDestinationId: string | null = null;
  private gpsDestinationName: string | null = null;
  private currentRoadName = 'NH-275 Mysuru Expressway';

  // Physics & Vehicle State
  private busPos = new THREE.Vector3();
  private busYaw = 0;
  private busPitch = 0;
  private speedMps = 0;
  private steerAngle = 0; // -1..1
  private handbrakeOn = false;
  private wheelSpin = 0;
  private suspHeave = 0;
  private suspHeaveVel = 0;
  private suspPitch = 0;
  private suspPitchVel = 0;
  private suspRoll = 0;
  private suspRollVel = 0;
  private roadBumpTimer = 0;
  private lastBumpZone = -1;
  private isReversing = false;
  private cameraShake = 0;
  private damageFlash = 0;
  private showcaseAngle = 0.6;
  private garageViewMode: GarageCameraView = 'rotate360';
  private garageOrbitYaw = 0.62;
  private garageOrbitPitch = 0.18;
  private garageOrbitZoom = 1.0;

  // Dedicated 3D Studio Garage Showroom Stage & 3-Point Rig
  private showroomGroup: THREE.Group;
  private showroomFloorTex: THREE.CanvasTexture;
  private showroomKeyLight: THREE.DirectionalLight;
  private showroomFillLight: THREE.DirectionalLight;
  private showroomRimLight: THREE.DirectionalLight;
  private showroomStudioBg = new THREE.Color(0x0b1220);

  // Gear & Controls
  private manualGear = 1; // -1=R, 0=N, 1..6
  private autoGearState: 'D' | 'N' | 'R' = 'D';
  private stoppedReverseTimer = 0;
  private lastGearLabel = 'D1';

  // Held inputs
  public input = {
    throttle: 0, // 0..1
    brake: 0, // 0..1
    reverseHeld: false,
    steerLeft: false,
    steerRight: false,
    analogSteer: 0, // -1..1 from touch steering wheel (0 when inactive)
    usingAnalogSteer: false,
    horn: false,
  };

  // Systems
  private headlightsOn = false;
  private leftIndicator = false;
  private rightIndicator = false;
  private hazardOn = false;
  private wipersOn = false;
  private wiperPhase = 0;
  private doorsOpen = false;
  private prevDoorsOpen = false;
  private doorAnim = 0; // 0=closed, 1=open
  private indicatorTimer = 0;
  private indicatorBlinkOn = false;
  private signalClock = 0;

  // Trip / Gameplay Metrics
  private fuelPercent = 100;
  private passengersOnBoard = 8;
  private tripEarnings = 0;
  private tripPassengersServed = 0;
  private tripDistanceM = 0;
  private startSplineT = 0.02;
  private routeSpanT = 0.32;
  private highestSplineT = 0;
  private stopDwellTimer = 0;
  private safetyScore = 100;
  private penaltiesCount = 0;
  private overspeedCooldown = 0;
  private statusBanner: string | null = null;
  private bannerTimer = 0;
  private tripCompletedFlag = false;
  private currentRegion = 'Bengaluru City';

  // Loop management
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private telemetryTimer = 0;
  private camInitialized = false;
  private camTransition = 1; // 0..1 smooth blend on camera switch
  private camFromPos = new THREE.Vector3();
  private camFromLookAt = new THREE.Vector3();
  private extCamDistance = 13.8;
  private extCamHeight = 4.6;
  private extCamYawOffset = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0x8ecae6, 0.0022);
    this.scene.fog = this.fog;
    this.scene.background = this.skyColor;

    // Studio PBR Reflections
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    this.assetLoader = new BusAssetLoader();

    this.camera = new THREE.PerspectiveCamera(
      56,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.15,
      1400
    );

    // 3-Point Global-Illumination Style Outdoor Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x3f6212, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    this.sunLight.position.set(50, 80, 40);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 210;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Warm/Cool Ground-Bounce Fill Light (opposite azimuth to sunLight)
    this.fillLight = new THREE.DirectionalLight(0xbae6fd, 0.34);
    this.fillLight.position.set(-45, 22, -38);
    this.scene.add(this.fillLight);
    this.scene.add(this.fillLight.target);

    // Particle-based rain streaks (custom slanted streak ShaderMaterial, scaled by GraphicsQuality)
    const rainCount = this.maxRainCount;
    this.rainPositions = new Float32Array(rainCount * 3);
    const rainScales = new Float32Array(rainCount);
    const rainAlphas = new Float32Array(rainCount);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 44;
      this.rainPositions[i * 3 + 1] = Math.random() * 24;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
      rainScales[i] = 0.7 + Math.random() * 0.75;
      rainAlphas[i] = 0.35 + Math.random() * 0.5;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    rainGeo.setAttribute('aScale', new THREE.BufferAttribute(rainScales, 1));
    rainGeo.setAttribute('aAlpha', new THREE.BufferAttribute(rainAlphas, 1));
    rainGeo.setDrawRange(0, 1200);

    this.rainStreakUniforms = {
      uIntensity: { value: 1.0 },
    };

    const rainMat = new THREE.ShaderMaterial({
      uniforms: this.rainStreakUniforms,
      vertexShader: `
        attribute float aScale;
        attribute float aAlpha;
        uniform float uIntensity;
        varying float vAlpha;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(aScale * (210.0 / max(1.0, -mvPosition.z)), 6.0, 44.0);
          vAlpha = aAlpha * smoothstep(42.0, 3.5, -mvPosition.z) * uIntensity;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          vec2 p = gl_PointCoord - vec2(0.5);
          // Rotate slightly for wind-driven diagonal monsoon rain streaks
          float cs = 0.99;
          float sn = 0.14;
          vec2 rot = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
          float streakX = exp(-abs(rot.x) * 20.0);
          float streakY = smoothstep(0.5, 0.08, abs(rot.y)) * (0.4 + 0.6 * (rot.y + 0.5));
          float alpha = streakX * streakY * vAlpha;
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(0.84, 0.91, 0.99, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    this.scene.add(this.rainPoints);

    // Road rain-splash droplets & wheel-wake spray particles
    const splashCount = this.maxSplashCount;
    this.rainSplashPositions = new Float32Array(splashCount * 3);
    for (let i = 0; i < splashCount; i++) {
      this.rainSplashPositions[i * 3] = (Math.random() - 0.5) * 32;
      this.rainSplashPositions[i * 3 + 1] = 0.05 + Math.random() * 0.45;
      this.rainSplashPositions[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const splashGeo = new THREE.BufferGeometry();
    splashGeo.setAttribute('position', new THREE.BufferAttribute(this.rainSplashPositions, 3));
    splashGeo.setDrawRange(0, 360);
    const splashMat = new THREE.ShaderMaterial({
      uniforms: this.rainStreakUniforms,
      vertexShader: `
        uniform float uIntensity;
        varying float vAlpha;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(88.0 / max(1.0, -mvPosition.z), 3.0, 22.0);
          vAlpha = smoothstep(32.0, 4.0, -mvPosition.z) * uIntensity * 0.45;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float ring = smoothstep(0.5, 0.08, d);
          float alpha = ring * ring * vAlpha;
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(0.84, 0.92, 0.99, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.rainSplashPoints = new THREE.Points(splashGeo, splashMat);
    this.rainSplashPoints.visible = false;
    this.rainSplashPoints.frustumCulled = false;
    this.scene.add(this.rainSplashPoints);

    // Tractor diesel exhaust smoke puff pool
    this.exhaustGroup = new THREE.Group();
    const puffGeo = new THREE.SphereGeometry(0.14, 7, 7);
    for (let i = 0; i < 14; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: 0x334155,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const pMesh = new THREE.Mesh(puffGeo, pMat);
      pMesh.visible = false;
      this.exhaustGroup.add(pMesh);
      this.exhaustPuffs.push({ mesh: pMesh, mat: pMat, life: 0, vx: 0, vz: 0 });
    }
    this.scene.add(this.exhaustGroup);

    // Dedicated 3D Studio Garage Showroom Stage (hidden until Garage is opened)
    this.showroomGroup = new THREE.Group();
    this.showroomGroup.visible = false;
    this.showroomFloorTex = createStudioFloorTexture(this.maxAnisotropy);

    const studioFloor = new THREE.Mesh(
      new THREE.CircleGeometry(46, 48),
      new THREE.MeshStandardMaterial({
        map: this.showroomFloorTex,
        roughness: 0.72,
        metalness: 0.14,
      })
    );
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.y = -0.025;
    studioFloor.receiveShadow = true;
    this.showroomGroup.add(studioFloor);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(12.2, 12.8, 0.14, 48),
      new THREE.MeshStandardMaterial({
        color: 0x162032,
        roughness: 0.42,
        metalness: 0.55,
      })
    );
    plinth.position.y = -0.075;
    plinth.receiveShadow = true;
    this.showroomGroup.add(plinth);

    const rimRing = new THREE.Mesh(
      new THREE.RingGeometry(12.06, 12.22, 64),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      })
    );
    rimRing.rotation.x = -Math.PI / 2;
    rimRing.position.y = 0.004;
    this.showroomGroup.add(rimRing);

    this.showroomKeyLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    this.showroomKeyLight.position.set(-14, 18, -16);
    this.showroomKeyLight.target.position.set(0, 1.4, 0);
    this.showroomGroup.add(this.showroomKeyLight);
    this.showroomGroup.add(this.showroomKeyLight.target);

    this.showroomFillLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
    this.showroomFillLight.position.set(16, 10, -10);
    this.showroomFillLight.target.position.set(0, 1.4, 0);
    this.showroomGroup.add(this.showroomFillLight);
    this.showroomGroup.add(this.showroomFillLight.target);

    this.showroomRimLight = new THREE.DirectionalLight(0xfde68a, 1.05);
    this.showroomRimLight.position.set(6, 12, 18);
    this.showroomRimLight.target.position.set(0, 1.4, 0);
    this.showroomGroup.add(this.showroomRimLight);
    this.showroomGroup.add(this.showroomRimLight.target);

    this.scene.add(this.showroomGroup);

    // Initial load
    this.loadScenario('ksrtc_ordinary', 'bengaluru_mysuru', { engineLevel: 1, brakeLevel: 1, tankLevel: 1 });
    this.applyAtmosphere();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.clock.start();
    this.tick();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = () => {
    this.input.throttle = 0;
    this.input.brake = 0;
    this.input.reverseHeld = false;
    this.input.steerLeft = false;
    this.input.steerRight = false;
    this.input.analogSteer = 0;
    this.input.usingAnalogSteer = false;
    if (this.input.horn) {
      this.input.horn = false;
      soundEngine.stopHorn();
    }
  };

  private disposeVehicleMeshes(): void {
    if (this.bus) {
      this.scene.remove(this.bus.group);
      this.bus.dispose();
      this.bus = null;
    }
    if (this.tractor) {
      this.scene.remove(this.tractor.group);
      this.tractor.dispose();
      this.tractor = null;
    }
    if (this.djTrailer) {
      this.scene.remove(this.djTrailer.group);
      this.djTrailer.dispose();
      this.djTrailer = null;
    }
    if (this.djTruck) {
      this.scene.remove(this.djTruck.group);
      this.djTruck.dispose();
      this.djTruck = null;
    }
    if (this.ganapatiTractor) {
      this.scene.remove(this.ganapatiTractor.tractor.group);
      this.ganapatiTractor.dispose();
      this.ganapatiTractor = null;
    }
    if (this.ganapatiTrailer) {
      this.scene.remove(this.ganapatiTrailer.group);
      this.ganapatiTrailer.dispose();
      this.ganapatiTrailer = null;
    }
  }

  private disposeWorldMeshes(): void {
    if (this.roadEvents) {
      this.roadEvents.dispose();
      this.roadEvents = null;
    }
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
      this.world = null;
    }
    if (this.bagalkotWorld) {
      this.scene.remove(this.bagalkotWorld.group);
      this.bagalkotWorld.dispose();
      this.bagalkotWorld = null;
    }
    this.bagalkotTraffic?.clear();
    this.bagalkotTraffic = null;
    this.clearTraffic();
  }

  private buildActiveVehicleMesh(): void {
    this.disposeVehicleMeshes();
    const busSpec = BUS_SPECS[this.busId];
    const routeSpec = ROUTE_SPECS[this.routeId];

    if (this.vehicleType === 'dj_convoy') {
      this.djTruck = buildDJTruckModel(this.maxAnisotropy, this.isSoftwareGl);
      this.ganapatiTractor = buildGanapatiTractorModel(
        this.tractorCustomization,
        this.maxAnisotropy,
        this.isSoftwareGl
      );
      this.ganapatiTrailer = buildGanapatiTrailerModel(this.maxAnisotropy, this.isSoftwareGl);
      this.scene.add(this.djTruck.group);
      this.scene.add(this.ganapatiTractor.tractor.group);
      this.scene.add(this.ganapatiTrailer.group);
      soundEngine.setEngineProfile('truck_diesel');
      soundEngine.setGeneratorRunning(this.mode === 'playing' && this.generatorOn);
      this.extCamDistance = 17.5;
      this.extCamHeight = 5.4;
    } else if (this.vehicleType === 'dj_tractor') {
      this.tractor = buildTractorModel(
        this.tractorCustomization,
        this.maxAnisotropy,
        this.isSoftwareGl
      );
      this.djTrailer = buildDJTrailerModel(this.maxAnisotropy, this.isSoftwareGl);
      this.scene.add(this.tractor.group);
      this.scene.add(this.djTrailer.group);
      soundEngine.setEngineProfile('tractor_diesel');
      soundEngine.setGeneratorRunning(false);
      this.extCamDistance = 12.2;
      this.extCamHeight = 4.2;
    } else {
      const { english, kannada } = getBusDisplayDestination(
        this.busId,
        this.worldMode === 'bagalkot_district' ? 'Bagalkot' : routeSpec.origin,
        this.worldMode === 'bagalkot_district' ? 'Badami · Ilkal' : routeSpec.destination
      );
      const builtBus = buildBusModel(busSpec, english, this.maxAnisotropy, this.isSoftwareGl, kannada);
      this.bus = builtBus;
      this.scene.add(builtBus.group);

      const reqId = ++this.glbRequestSeq;
      const optionalGlbUrl = OPTIONAL_GLB_MODEL_URLS[this.busId];
      if (optionalGlbUrl) {
        void this.assetLoader.loadBusGlb(optionalGlbUrl, busSpec).then((glbGroup) => {
          if (!glbGroup || this.disposed || reqId !== this.glbRequestSeq || this.bus !== builtBus) {
            return;
          }
          builtBus.bodyPivot.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              child.visible = false;
            }
          });
          builtBus.bodyPivot.add(glbGroup);
        });
      }

      soundEngine.setEngineProfile(busSpec.engineProfile);
      soundEngine.setGeneratorRunning(false);
      this.extCamDistance = 13.8;
      this.extCamHeight = 4.6;
    }
  }

  public loadScenario(busId: BusId, routeId: RouteId, upgrades: GarageUpgrades): void {
    this.loadOpenWorld({
      worldMode: 'karnataka_routes',
      vehicleType: 'bus',
      busId,
      routeId,
      upgrades,
    });
  }

  public loadOpenWorld(opts: {
    worldMode: WorldModeId;
    vehicleType: ActiveVehicleType;
    busId: BusId;
    upgrades: GarageUpgrades;
    routeId?: RouteId;
    tractorCustom?: TractorCustomization;
    spawnSettlementId?: string;
  }): void {
    const nextWorldMode = opts.worldMode;
    const nextVehicleType = opts.vehicleType;
    const nextRouteId = opts.routeId ?? this.routeId;
    const worldModeChanged =
      nextWorldMode !== this.worldMode ||
      (nextWorldMode === 'karnataka_routes' && (!this.world || this.routeId !== nextRouteId)) ||
      (nextWorldMode === 'bagalkot_district' && !this.bagalkotWorld);

    this.worldMode = nextWorldMode;
    this.vehicleType = nextVehicleType;
    this.busId = opts.busId;
    this.routeId = nextRouteId;
    this.upgrades = opts.upgrades;
    if (opts.tractorCustom) {
      this.tractorCustomization = { ...opts.tractorCustom };
    }

    const routeSpec = ROUTE_SPECS[nextRouteId];
    const lastStop = routeSpec.stops[routeSpec.stops.length - 1];
    this.routeSpanT = routeSpec.isLoop
      ? 1
      : ((lastStop.t - routeSpec.startT + 1) % 1) || 0.32;

    if (worldModeChanged) {
      this.disposeWorldMeshes();
      if (this.worldMode === 'bagalkot_district') {
        this.bagalkotWorld = buildBagalkotWorld(this.maxAnisotropy, this.isSoftwareGl);
        this.scene.add(this.bagalkotWorld.group);
        this.bagalkotTraffic = new BagalkotTrafficManager(this.scene);
        const spawnS =
          (opts.spawnSettlementId && BAGALKOT_SETTLEMENT_MAP[opts.spawnSettlementId]) ||
          BAGALKOT_SETTLEMENT_MAP.bagalkot;
        this.bagalkotTraffic.spawn(new THREE.Vector3(spawnS.x, 0.04, spawnS.z - 6));
        this.callbacks.onWorldLoaded?.(this.bagalkotWorld.mapData);
      } else {
        this.world = buildKarnatakaWorld(routeSpec, this.maxAnisotropy);
        this.scene.add(this.world.group);
        this.spawnTraffic();
        this.roadEvents = createRoadEventSystem(this.scene, this.world, this.maxAnisotropy);
        this.callbacks.onWorldLoaded?.(this.world.mapData);
      }
    } else if (this.worldMode === 'karnataka_routes' && this.world) {
      this.world.stopObjects.forEach((s) => {
        s.collected = false;
        s.alightingTimer = 0;
        s.passengerMeshes.forEach((p, idx) => {
          p.visible = true;
          p.position.set(s.passengerBaseX[idx] ?? 0.5, 0, s.passengerBaseZ[idx] ?? 0);
        });
        s.alightingMeshes.forEach((ap) => {
          ap.visible = false;
        });
        s.beaconMat.color.setHex(s.stop.type === 'fuel' ? 0xf59e0b : 0x22c55e);
        s.beaconMat.opacity = 0.55;
      });
      this.callbacks.onWorldLoaded?.(this.world.mapData);
    } else if (this.bagalkotWorld) {
      this.callbacks.onWorldLoaded?.(this.bagalkotWorld.mapData);
    }

    this.buildActiveVehicleMesh();
    this.resetBusPosition(opts.spawnSettlementId);
    this.setGraphicsQuality(this.graphicsQuality);
    this.syncShowroomVisibility();
    this.applyAtmosphere();
  }

  public setTractorCustomization(custom: TractorCustomization): void {
    this.tractorCustomization = { ...custom };
    if (this.vehicleType === 'dj_tractor') {
      const savedPos = this.busPos.clone();
      const savedYaw = this.busYaw;
      const savedPitch = this.busPitch;
      this.disposeVehicleMeshes();
      this.tractor = buildTractorModel(this.tractorCustomization, this.maxAnisotropy, this.isSoftwareGl);
      this.djTrailer = buildDJTrailerModel(this.maxAnisotropy, this.isSoftwareGl);
      this.scene.add(this.tractor.group);
      this.scene.add(this.djTrailer.group);
      this.busPos.copy(savedPos);
      this.busYaw = savedYaw;
      this.busPitch = savedPitch;
      this.tractor.group.position.copy(this.busPos);
      this.tractor.group.rotation.set(this.busPitch, this.busYaw, 0, 'YXZ');
      if (this.trailerPhysics.attached) {
        this.trailerPhysics.snapBehindTractor(this.busPos, this.busYaw);
      }
      this.djTrailer.group.position.copy(this.trailerPhysics.pos);
      this.djTrailer.group.rotation.set(0, this.trailerPhysics.yaw, 0);
    } else if (this.vehicleType === 'dj_convoy' && this.ganapatiTractor) {
      this.scene.remove(this.ganapatiTractor.tractor.group);
      this.ganapatiTractor.dispose();
      this.ganapatiTractor = buildGanapatiTractorModel(
        this.tractorCustomization,
        this.maxAnisotropy,
        this.isSoftwareGl
      );
      this.scene.add(this.ganapatiTractor.tractor.group);
      this.ganapatiTractor.tractor.group.position.copy(this.convoyPhysics.tractorPos);
      this.ganapatiTractor.tractor.group.rotation.set(0, this.convoyPhysics.tractorYaw, 0);
    }
  }

  public setDJLighting(settings: DJLightingSettings): void {
    this.djLighting = { ...settings };
  }

  public setFpsLimit(fps: 30 | 60): void {
    this.fpsLimit = fps;
  }

  public setGPSDestination(settlementId: string | null): void {
    this.gpsDestinationId = settlementId;
    if (!this.bagalkotWorld) {
      this.gpsDestinationName = null;
      return;
    }
    if (!settlementId) {
      this.gpsDestinationName = null;
      this.bagalkotWorld.setGPSRoute(null);
      this.bagalkotWorld.mapData = { ...this.bagalkotWorld.mapData, gpsRoutePoints: undefined };
      this.callbacks.onWorldLoaded?.(this.bagalkotWorld.mapData);
      return;
    }
    const route = computeBagalkotGPSRoute(this.busPos.x, this.busPos.z, settlementId);
    if (route) {
      this.gpsDestinationName = route.destination.name;
      this.bagalkotWorld.setGPSRoute(route.waypoints);
      this.bagalkotWorld.mapData = { ...this.bagalkotWorld.mapData, gpsRoutePoints: route.waypoints };
      this.callbacks.onWorldLoaded?.(this.bagalkotWorld.mapData);
      this.showBanner(
        `GPS Set: ${route.destination.name} (${route.roadSummary} · ${Math.round(route.totalDistanceM)}m)`,
        3.2
      );
    }
  }

  public startDJEventMission(missionId: string): void {
    const started = this.missionManager.startMission(missionId);
    if (!started) return;
    if (this.bagalkotWorld) {
      this.bagalkotWorld.setActiveEventBeacon(started.settlementId);
    }
    this.setGPSDestination(started.settlementId);
    this.showBanner(`DJ Mission: ${started.title}`, 3.5);
  }

  public cancelDJEventMission(): void {
    this.missionManager.cancelMission();
    this.bagalkotWorld?.setActiveEventBeacon(null);
  }

  public teleportToSettlement(settlementId: string): void {
    if (this.worldMode !== 'bagalkot_district' || !this.bagalkotWorld) return;
    const s = BAGALKOT_SETTLEMENT_MAP[settlementId];
    if (!s) return;
    this.busPos.set(s.x, this.bagalkotWorld.getHeightAt(s.x, s.z), s.z - 8);
    this.busYaw = 0;
    this.speedMps = 0;
    this.trailerPhysics.attached = true;
    this.trailerPhysics.snapBehindTractor(this.busPos, this.busYaw);
    this.convoyPhysics.detached = false;
    this.convoyPhysics.snapBehindTruck(this.busPos, this.busYaw);
    this.bagalkotTraffic?.spawn(this.busPos);
    this.camInitialized = false;
    this.activeStreamTiles = this.bagalkotWorld.updateStreaming(
      this.busPos,
      this.graphicsQuality,
      this.isSoftwareGl
    );
    if (this.gpsDestinationId) {
      this.setGPSDestination(this.gpsDestinationId);
    }
    this.showBanner(`Arrived at ${s.name} (${s.kannadaName})`, 2.6);
  }

  public setShowcasePreset(preset: 'title' | 'garage'): void {
    this.showcasePreset = preset;
    if (preset === 'garage') {
      this.garageOrbitZoom = 1.0;
    }
    this.syncShowroomVisibility();
    this.applyAtmosphere();
  }

  public setGarageViewMode(view: GarageCameraView): void {
    this.garageViewMode = view;
    if (view === 'front') {
      this.garageOrbitYaw = Math.PI;
      this.garageOrbitPitch = 0.14;
      this.garageOrbitZoom = 0.96;
    } else if (view === 'rear') {
      this.garageOrbitYaw = 0;
      this.garageOrbitPitch = 0.16;
      this.garageOrbitZoom = 0.98;
    } else if (view === 'left') {
      this.garageOrbitYaw = -Math.PI / 2;
      this.garageOrbitPitch = 0.12;
      this.garageOrbitZoom = 1.02;
    } else if (view === 'right') {
      this.garageOrbitYaw = Math.PI / 2;
      this.garageOrbitPitch = 0.12;
      this.garageOrbitZoom = 1.02;
    } else {
      this.garageOrbitPitch = 0.18;
      this.garageOrbitZoom = 1.0;
    }
  }

  public getGarageViewMode(): GarageCameraView {
    return this.garageViewMode;
  }

  public adjustGarageOrbit(dYawRad: number, dPitchRad = 0, dZoom = 0): void {
    if (Math.abs(dYawRad) > 0.001 && this.garageViewMode === 'rotate360') {
      // Allow manual drag inspection cleanly when user drags viewport
      this.garageOrbitYaw += dYawRad;
    } else {
      this.garageOrbitYaw += dYawRad;
    }
    this.garageOrbitPitch = THREE.MathUtils.clamp(this.garageOrbitPitch + dPitchRad, 0.02, 0.65);
    this.garageOrbitZoom = THREE.MathUtils.clamp(this.garageOrbitZoom + dZoom, 0.68, 1.45);
  }

  private syncShowroomVisibility(): void {
    const inGarage = this.mode === 'showcase' && this.showcasePreset === 'garage';
    this.showroomGroup.visible = inGarage;
    if (this.world) this.world.group.visible = !inGarage;
    if (this.bagalkotWorld) this.bagalkotWorld.group.visible = !inGarage;
    this.traffic.forEach((t) => {
      t.mesh.visible = !inGarage;
    });
    this.bagalkotTraffic?.setVisible(!inGarage);

    if (inGarage) {
      const isConvoy = this.vehicleType === 'dj_convoy';
      const isTractor = this.vehicleType === 'dj_tractor';
      const rearDist = isConvoy ? 5.6 : isTractor ? 2.5 : 0;
      this.showroomGroup.position.set(
        this.busPos.x + Math.sin(this.busYaw) * rearDist,
        this.busPos.y,
        this.busPos.z + Math.cos(this.busYaw) * rearDist
      );
      this.showroomGroup.rotation.y = this.busYaw;
    }
  }

  public resetBusPosition(spawnSettlementId?: string): void {
    this.busPitch = 0;
    this.speedMps = 0;
    this.steerAngle = 0;
    this.handbrakeOn = false;
    this.suspHeave = 0;
    this.suspHeaveVel = 0;
    this.suspPitch = 0;
    this.suspPitchVel = 0;
    this.suspRoll = 0;
    this.suspRollVel = 0;
    this.roadBumpTimer = 0;
    this.lastBumpZone = -1;
    this.isReversing = false;
    this.manualGear = 1;
    this.autoGearState = 'D';
    this.lastGearLabel = this.gearMode === 'auto' ? 'D1' : '1';
    this.fuelPercent = 100;
    this.passengersOnBoard = this.vehicleType === 'bus' ? 10 : 0;
    this.tripEarnings = 0;
    this.tripPassengersServed = 0;
    this.tripDistanceM = 0;
    this.highestSplineT = 0;
    this.safetyScore = 100;
    this.penaltiesCount = 0;
    this.overspeedCooldown = 0;
    this.doorsOpen = false;
    this.prevDoorsOpen = false;
    this.doorAnim = 0;
    this.tripCompletedFlag = false;
    this.statusBanner = null;
    this.camInitialized = false;

    if (this.worldMode === 'bagalkot_district' && this.bagalkotWorld) {
      const targetS =
        (spawnSettlementId && BAGALKOT_SETTLEMENT_MAP[spawnSettlementId]) ||
        BAGALKOT_SETTLEMENT_MAP.bagalkot;
      this.busPos.set(targetS.x, 0.04, targetS.z - 6);
      this.busYaw = Math.PI; // facing along +Z south towards Navanagar / Badami corridor
      this.currentRegion = `${targetS.name} · Bagalkot District`;
      this.currentRoadName = targetS.roadCode;
      this.activeStreamTiles = this.bagalkotWorld.updateStreaming(
        this.busPos,
        this.graphicsQuality,
        this.isSoftwareGl
      );
    } else if (this.world) {
      const startT = ROUTE_SPECS[this.routeId].startT;
      const pt = this.world.curve.getPointAt(startT);
      const tan = this.world.curve.getTangentAt(startT).normalize();
      const rt = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

      this.busPos.set(pt.x - rt.x * 3.2, pt.y, pt.z - rt.z * 3.2);
      this.busYaw = Math.atan2(-tan.x, -tan.z);
      this.startSplineT = startT;
      this.currentSplineT = startT;
      this.currentRegion = this.world.getClosestSplineInfo(this.busPos).regionName;
      this.currentRoadName = ROUTE_SPECS[this.routeId].highwayCode;
      this.roadEvents?.respawnAll(startT);
    }

    if (this.bus) {
      this.bus.group.position.copy(this.busPos);
      this.bus.group.rotation.set(0, this.busYaw, 0);
    }
    if (this.tractor) {
      this.tractor.group.position.copy(this.busPos);
      this.tractor.group.rotation.set(0, this.busYaw, 0);
      this.trailerPhysics.attached = true;
      this.trailerPhysics.snapBehindTractor(this.busPos, this.busYaw);
      if (this.djTrailer) {
        this.djTrailer.group.position.copy(this.trailerPhysics.pos);
        this.djTrailer.group.rotation.set(0, this.trailerPhysics.yaw, 0);
      }
    }
    if (this.djTruck) {
      this.djTruck.group.position.copy(this.busPos);
      this.djTruck.group.rotation.set(0, this.busYaw, 0);
      this.convoyPhysics.detached = false;
      this.convoyPhysics.snapBehindTruck(this.busPos, this.busYaw);
      if (this.ganapatiTractor) {
        this.ganapatiTractor.tractor.group.position.copy(this.convoyPhysics.tractorPos);
        this.ganapatiTractor.tractor.group.rotation.set(0, this.convoyPhysics.tractorYaw, 0);
      }
      if (this.ganapatiTrailer) {
        this.ganapatiTrailer.group.position.copy(this.convoyPhysics.trailerPos);
        this.ganapatiTrailer.group.rotation.set(0, this.convoyPhysics.trailerYaw, 0);
      }
    }
  }

  private clearTraffic(): void {
    this.traffic.forEach((t) => {
      this.scene.remove(t.mesh);
    });
    this.traffic = [];
  }

  private spawnTraffic(): void {
    if (!this.world) return;
    const kinds: TrafficVehicleKind[] = [
      'auto',
      'motorcycle',
      'car',
      'truck',
      'bus',
      'motorcycle',
      'car',
      'auto',
    ];
    const mainCount = 16;
    for (let i = 0; i < mainCount; i++) {
      const kind = kinds[i % kinds.length];
      const mesh = buildTrafficVehicle(kind);
      const isSameLane = i % 2 === 0;
      const t = (i / mainCount + 0.08) % 1;
      const baseSpeedMps =
        kind === 'auto'
          ? 8.5
          : kind === 'motorcycle'
            ? 14.5
            : kind === 'truck'
              ? 11.2
              : kind === 'bus'
                ? 13.5
                : 15.8;
      this.scene.add(mesh);
      this.traffic.push({
        mesh,
        branchId: 'main',
        t,
        laneOffset: isSameLane ? -3.4 : 3.4,
        baseSpeedMps,
        currentSpeedMps: baseSpeedMps,
        direction: isSameLane ? 1 : -1,
        radius: kind === 'motorcycle' ? 0.95 : kind === 'auto' ? 1.4 : kind === 'car' ? 2.1 : 3.5,
      });
    }

    // Connected Bypass Highway traffic
    const bypassCount = 5;
    for (let i = 0; i < bypassCount; i++) {
      const kind = kinds[(i + 1) % kinds.length];
      const mesh = buildTrafficVehicle(kind);
      const isSameLane = i % 2 === 0;
      const t = 0.14 + (i / bypassCount) * 0.72;
      const baseSpeedMps =
        kind === 'motorcycle' ? 14.2 : kind === 'auto' ? 8.5 : kind === 'truck' ? 11.2 : 14.2;
      this.scene.add(mesh);
      this.traffic.push({
        mesh,
        branchId: 'bypass',
        t,
        laneOffset: isSameLane ? -3.0 : 3.0,
        baseSpeedMps,
        currentSpeedMps: baseSpeedMps,
        direction: isSameLane ? 1 : -1,
        radius: kind === 'motorcycle' ? 0.95 : kind === 'auto' ? 1.4 : kind === 'car' ? 2.1 : 3.4,
      });
    }
  }

  public setMode(mode: 'showcase' | 'playing' | 'paused'): void {
    this.mode = mode;
    djAudioManager.setPausedByMenu(mode === 'paused');
    soundEngine.setGeneratorRunning(
      mode === 'playing' && this.vehicleType === 'dj_convoy' && this.generatorOn
    );
    if (mode !== 'playing') {
      soundEngine.updateEngine(0, 0, false);
      soundEngine.stopHorn();
    }
    this.syncShowroomVisibility();
    this.applyAtmosphere();
    if (mode === 'showcase') {
      soundEngine.setRainIntensity(0);
    } else if (mode === 'paused') {
      soundEngine.setRainContext(true, this.cameraMode === 'driver');
    } else if (mode === 'playing') {
      this.camInitialized = false;
      soundEngine.setWeather(this.weather);
      soundEngine.setRainContext(false, this.cameraMode === 'driver');
      if (this.worldMode === 'bagalkot_district') {
        this.showBanner(
          this.vehicleType === 'dj_convoy'
            ? 'Bagalkot District · DJ Truck + Ganapati Idol Convoy Ready'
            : this.vehicleType === 'dj_tractor'
              ? 'Bagalkot District · DJ Tractor Rig Ready'
              : `Bagalkot District · ${BUS_SPECS[this.busId].name}`,
          3.5
        );
      } else {
        this.showBanner(`${ROUTE_SPECS[this.routeId].origin} → ${ROUTE_SPECS[this.routeId].destination}`, 3.5);
      }
    }
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    if (tod === 'night' || tod === 'sunset') {
      this.headlightsOn = true;
    }
    this.applyAtmosphere();
  }

  public setWeather(weather: WeatherMode): void {
    this.weather = weather;
    const isRain =
      weather === 'light_rain' || weather === 'heavy_rain' || weather === 'thunderstorm';
    const isFog = weather === 'morning_fog' || weather === 'mountain_fog';
    if (isRain) {
      this.wipersOn = true;
      this.rainWetness = Math.max(this.rainWetness, weather === 'light_rain' ? 0.42 : 0.68);
    } else {
      this.wipersOn = false;
    }
    if (isFog || weather === 'thunderstorm' || weather === 'heavy_rain') {
      this.headlightsOn = true;
    }
    if (weather === 'thunderstorm') {
      this.lightningCooldown = 1.6;
    } else {
      this.lightningFlash = 0;
    }
    soundEngine.setWeather(weather);
    soundEngine.setRainContext(this.mode === 'paused', this.cameraMode === 'driver');
    this.applyAtmosphere();
  }

  public setCameraMode(cam: CameraMode): void {
    if (this.cameraMode !== cam) {
      const prevCam = this.cameraMode;
      this.cameraMode = cam;
      soundEngine.setRainContext(this.mode === 'paused', cam === 'driver');
      if (this.camInitialized) {
        if (cam === 'driver' || prevCam === 'driver') {
          // Instant snap avoids clipping through cab seatback or cargo deck
          this.camTransition = 1;
        } else {
          this.camFromPos.copy(this.camera.position);
          this.camFromLookAt.copy(_camCurrentLookAt);
          this.camTransition = 0;
        }
      }
    }
  }

  public adjustExternalCamera(dYawRad: number, dHeight: number, dDistance: number): void {
    this.extCamYawOffset += dYawRad;
    this.extCamHeight = THREE.MathUtils.clamp(this.extCamHeight + dHeight, 2.2, 14.0);
    this.extCamDistance = THREE.MathUtils.clamp(this.extCamDistance + dDistance, 7.5, 28);
  }

  public setExternalCameraParams(distance?: number, height?: number, yawOffset?: number): void {
    if (distance !== undefined) {
      this.extCamDistance = THREE.MathUtils.clamp(distance, 7.5, 28);
    }
    if (height !== undefined) {
      this.extCamHeight = THREE.MathUtils.clamp(height, 2.2, 14.0);
    }
    if (yawOffset !== undefined) {
      this.extCamYawOffset = yawOffset;
    }
  }

  public resetExternalCamera(): void {
    this.extCamDistance =
      this.vehicleType === 'dj_convoy' ? 17.5 : this.vehicleType === 'dj_tractor' ? 12.2 : 13.8;
    this.extCamHeight =
      this.vehicleType === 'dj_convoy' ? 5.4 : this.vehicleType === 'dj_tractor' ? 4.2 : 4.6;
    this.extCamYawOffset = 0;
  }

  public getExternalCameraParams(): { distance: number; height: number; yawOffset: number } {
    return {
      distance: this.extCamDistance,
      height: this.extCamHeight,
      yawOffset: this.extCamYawOffset,
    };
  }

  private getRainDrawBudgets(quality: GraphicsQuality, weather: WeatherMode): {
    rain: number;
    splash: number;
  } {
    const baseRain: Record<GraphicsQuality, number> = {
      low: 480,
      medium: 860,
      high: 1280,
      ultra: 1750,
      extreme: 2200,
    };
    const baseSplash: Record<GraphicsQuality, number> = {
      low: 140,
      medium: 240,
      high: 380,
      ultra: 500,
      extreme: 640,
    };
    const wMult = weather === 'light_rain' ? 0.55 : weather === 'thunderstorm' ? 1.0 : 0.88;
    const scale = wMult * this.adaptiveScale;
    return {
      rain: Math.min(this.maxRainCount, Math.round(baseRain[quality] * scale)),
      splash: Math.min(this.maxSplashCount, Math.round(baseSplash[quality] * scale)),
    };
  }

  public setGraphicsQuality(quality: GraphicsQuality, resetAdaptive = true): void {
    this.graphicsQuality = quality;
    if (resetAdaptive) {
      this.adaptiveScale = 1.0;
      this.slowFrameSeconds = 0;
    }
    const dpr = window.devicePixelRatio || 1;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else {
      const ratioMap: Record<GraphicsQuality, number> = {
        low: 0.85,
        medium: Math.min(dpr, 1.2),
        high: Math.min(dpr, 1.5),
        ultra: Math.min(dpr, 1.85),
        extreme: Math.min(dpr, 2.0),
      };
      this.renderer.setPixelRatio(Math.max(0.7, ratioMap[quality] * this.adaptiveScale));
      const shadowsOn = quality !== 'low';
      this.renderer.shadowMap.enabled = shadowsOn;
      this.sunLight.castShadow = shadowsOn;
      const maxTex = this.renderer.capabilities.maxTextureSize || 2048;
      const mapSize =
        quality === 'extreme'
          ? maxTex >= 4096
            ? 4096
            : 2048
          : quality === 'ultra'
            ? 2048
            : quality === 'high'
              ? 1024
              : 512;
      if (this.sunLight.shadow.mapSize.width !== mapSize) {
        this.sunLight.shadow.mapSize.width = mapSize;
        this.sunLight.shadow.mapSize.height = mapSize;
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.renderer.shadowMap.needsUpdate = true;
    }

    const budgets = this.getRainDrawBudgets(quality, this.weather);
    this.rainPoints.geometry.setDrawRange(0, budgets.rain);
    this.rainSplashPoints.geometry.setDrawRange(0, budgets.splash);

    const envMult =
      quality === 'low'
        ? 0.45
        : quality === 'medium'
          ? 0.72
          : quality === 'high'
            ? 0.95
            : quality === 'ultra'
              ? 1.15
              : 1.35;

    if (this.bus) {
      this.bus.paintMaterials.forEach((m) => {
        m.envMapIntensity = envMult * (quality === 'extreme' ? 1.25 : 1.0);
      });
      this.bus.glassMaterials.forEach((m) => {
        m.envMapIntensity = envMult * 1.15;
      });
      this.bus.chromeMat.envMapIntensity = envMult * 1.25;
    }

    if (this.world) {
      this.world.cloudGroup.visible = quality !== 'low';
      this.world.vergeGrassMesh.visible = quality !== 'low';
      this.world.detailPropsGroup.visible = quality !== 'low' && quality !== 'medium';
      const nScale = quality === 'low' ? 0 : quality === 'medium' ? 0.65 : quality === 'extreme' ? 1.12 : 0.95;
      this.world.roadMat.normalScale.set(nScale, nScale);
      this.world.roadMat.aoMapIntensity = quality === 'low' ? 0.2 : quality === 'extreme' ? 0.95 : 0.78;
    }
    this.applyAtmosphere();
  }

  public setGearMode(mode: GearMode): void {
    this.gearMode = mode;
  }

  public setAutoGear(g: 'D' | 'N' | 'R'): void {
    if (this.autoGearState !== g) {
      this.autoGearState = g;
      soundEngine.playGearShift();
    }
  }

  public toggleReverse(): void {
    if (this.gearMode === 'auto') {
      this.autoGearState = this.autoGearState === 'R' ? 'D' : 'R';
      soundEngine.playGearShift();
      this.showBanner(
        this.autoGearState === 'R' ? 'Reverse Gear (R)' : 'Drive Gear (D)',
        1.4
      );
    } else {
      this.manualGear = this.manualGear === -1 ? 1 : -1;
      soundEngine.playGearShift();
      this.showBanner(
        this.manualGear === -1 ? 'Reverse Gear (R)' : 'Forward Gear (1)',
        1.4
      );
    }
  }

  public shiftManualGear(delta: 1 | -1): void {
    const next = Math.max(-1, Math.min(6, this.manualGear + delta));
    if (next !== this.manualGear) {
      this.manualGear = next;
      soundEngine.playGearShift();
    }
  }

  public toggleHeadlights(): boolean {
    this.headlightsOn = !this.headlightsOn;
    return this.headlightsOn;
  }

  public toggleWipers(): boolean {
    this.wipersOn = !this.wipersOn;
    return this.wipersOn;
  }

  public toggleDoors(): boolean {
    if (this.vehicleType === 'dj_tractor' || this.vehicleType === 'dj_convoy') {
      return this.toggleTrailerAttached();
    }
    if (Math.abs(this.speedMps) > 2.0) {
      this.showBanner('Stop the bus before opening doors', 2.0);
      return this.doorsOpen;
    }
    this.doorsOpen = !this.doorsOpen;
    return this.doorsOpen;
  }

  public toggleHandbrake(): boolean {
    this.handbrakeOn = !this.handbrakeOn;
    soundEngine.playAirBrake();
    this.showBanner(this.handbrakeOn ? 'Handbrake Engaged (PARK)' : 'Handbrake Released', 1.4);
    return this.handbrakeOn;
  }

  public toggleGenerator(): boolean {
    this.generatorOn = !this.generatorOn;
    soundEngine.setGeneratorRunning(
      this.mode === 'playing' && this.vehicleType === 'dj_convoy' && this.generatorOn
    );
    this.showBanner(
      this.generatorOn ? '125 kVA Silent Diesel Generator Started' : '125 kVA Generator Switched OFF',
      2.2
    );
    this.emitTelemetry();
    return this.generatorOn;
  }

  public isGeneratorOn(): boolean {
    return this.generatorOn;
  }

  public toggleTrailerAttached(): boolean {
    if (this.vehicleType === 'dj_convoy') {
      if (!this.djTruck || !this.ganapatiTractor || !this.ganapatiTrailer) return false;
      if (Math.abs(this.speedMps) > 1.4) {
        this.showBanner('Stop DJ Truck before detaching / coupling Tractor Convoy', 2.0);
        return !this.convoyPhysics.detached;
      }
      if (!this.convoyPhysics.detached) {
        this.convoyPhysics.detached = true;
        soundEngine.playDoorSound(false);
        this.showBanner('Tractor & Ganapati Trailer Detached & Braked', 2.4);
      } else {
        const hitchX = this.busPos.x + Math.sin(this.busYaw) * 3.72;
        const hitchZ = this.busPos.z + Math.cos(this.busYaw) * 3.72;
        const towX =
          this.convoyPhysics.tractorPos.x - Math.sin(this.convoyPhysics.tractorYaw) * 2.92;
        const towZ =
          this.convoyPhysics.tractorPos.z - Math.cos(this.convoyPhysics.tractorYaw) * 2.92;
        const d = Math.hypot(hitchX - towX, hitchZ - towZ);
        if (d <= 9.5) {
          this.convoyPhysics.detached = false;
          this.convoyPhysics.snapBehindTruck(this.busPos, this.busYaw);
          soundEngine.playDoorSound(true);
          this.showBanner('Red Tractor + Ganapati Trailer Coupled to DJ Truck!', 2.4);
        } else {
          this.showBanner(`Back DJ Truck closer to Tractor towbar (${d.toFixed(1)}m away)`, 2.2);
        }
      }
      this.emitTelemetry();
      return !this.convoyPhysics.detached;
    }

    if (this.vehicleType !== 'dj_tractor' || !this.tractor || !this.djTrailer) {
      return false;
    }
    if (Math.abs(this.speedMps) > 1.4) {
      this.showBanner('Stop tractor before hitching / detaching DJ Trailer', 2.0);
      return this.trailerPhysics.attached;
    }
    if (this.trailerPhysics.attached) {
      this.trailerPhysics.attached = false;
      soundEngine.playDoorSound(false);
      this.showBanner('DJ Trailer Parked & Detached (Jack Stand Lowered)', 2.4);
    } else {
      const hitchX = this.busPos.x + Math.sin(this.busYaw) * 1.94;
      const hitchZ = this.busPos.z + Math.cos(this.busYaw) * 1.94;
      const d = Math.hypot(hitchX - this.trailerPhysics.pos.x, hitchZ - this.trailerPhysics.pos.z);
      if (d <= 8.5) {
        this.trailerPhysics.attached = true;
        this.trailerPhysics.snapBehindTractor(this.busPos, this.busYaw);
        soundEngine.playDoorSound(true);
        this.showBanner('DJ Trailer Hitched to Tractor!', 2.2);
      } else {
        this.showBanner(`Back closer to DJ Trailer hitch (${d.toFixed(1)}m away)`, 2.2);
      }
    }
    return this.trailerPhysics.attached;
  }

  public toggleIndicator(side: 'left' | 'right' | 'hazard'): void {
    if (side === 'hazard') {
      this.hazardOn = !this.hazardOn;
      if (this.hazardOn) {
        this.leftIndicator = false;
        this.rightIndicator = false;
      }
    } else if (side === 'left') {
      this.hazardOn = false;
      this.leftIndicator = !this.leftIndicator;
      if (this.leftIndicator) this.rightIndicator = false;
    } else {
      this.hazardOn = false;
      this.rightIndicator = !this.rightIndicator;
      if (this.rightIndicator) this.leftIndicator = false;
    }
  }

  public setHorn(active: boolean): void {
    this.input.horn = active;
    if (active) soundEngine.startHorn();
    else soundEngine.stopHorn();
  }

  private applyPenalty(points: number, msg: string): void {
    this.safetyScore = Math.max(0, this.safetyScore - points);
    this.penaltiesCount += 1;
    this.showBanner(`${msg} (-${points} Safety)`, 2.5);
  }

  private showBanner(text: string, duration = 2.6): void {
    this.statusBanner = text;
    this.bannerTimer = duration;
  }

  private applyAtmosphere(): void {
    const inGarageShowroom = this.mode === 'showcase' && this.showcasePreset === 'garage';
    if (inGarageShowroom) {
      this.scene.fog = null;
      this.scene.background = this.showroomStudioBg;
      this.sunLight.intensity = 0.28;
      this.fillLight.intensity = 0.12;
      this.hemiLight.intensity = 0.58;
      this.hemiLight.color.setHex(0xcbd5e1);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.scene.environmentIntensity = 1.25;
      this.renderer.toneMappingExposure = 1.15;
      this.rainPoints.visible = false;
      this.rainSplashPoints.visible = false;
      return;
    }

    this.scene.fog = this.fog;
    const t = this.timeOfDay;
    const w = this.weather;
    const isNight = t === 'night';
    const isSunrise = t === 'sunrise';
    const isMorning = t === 'morning';
    const isEvening = t === 'evening';
    const isSunset = t === 'sunset';

    const isStorm = w === 'thunderstorm';
    const isHeavyRain = w === 'heavy_rain';
    const isLightRain = w === 'light_rain';
    const isRain = isStorm || isHeavyRain || isLightRain;
    const isCloudy = w === 'cloudy';
    const isMorningFog = w === 'morning_fog';
    const isMountainFog = w === 'mountain_fog';
    const isFog = isMorningFog || isMountainFog;

    const qualityEnvScale =
      this.graphicsQuality === 'extreme'
        ? 1.28
        : this.graphicsQuality === 'ultra'
          ? 1.12
          : this.graphicsQuality === 'high'
            ? 0.95
            : this.graphicsQuality === 'medium'
              ? 0.72
              : 0.45;

    if (isNight) {
      this.skyColor.setHex(isStorm ? 0x050914 : 0x091020);
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = isStorm ? 0.28 : 0.44;
      this.hemiLight.color.setHex(0x1e3a8a);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.48;
      this.fillLight.color.setHex(0x3b82f6);
      this.fillLight.intensity = 0.2;
      this.scene.environmentIntensity = 0.48 * qualityEnvScale;
    } else if (isSunrise) {
      this.skyColor.setHex(isRain ? 0x6b5c6e : 0xfda4af);
      this.sunLight.color.setHex(0xfed7aa);
      this.sunLight.intensity = isRain ? 0.78 : 1.32;
      this.hemiLight.color.setHex(0xfde68a);
      this.hemiLight.groundColor.setHex(0x3b2f26);
      this.hemiLight.intensity = 0.66;
      this.fillLight.color.setHex(0xfbcfe8);
      this.fillLight.intensity = 0.36;
      this.scene.environmentIntensity = 0.85 * qualityEnvScale;
    } else if (isSunset) {
      this.skyColor.setHex(isRain ? 0x5c4f63 : 0xfb923c);
      this.sunLight.color.setHex(0xfb923c);
      this.sunLight.intensity = isRain ? 0.75 : 1.38;
      this.hemiLight.color.setHex(0xfed7aa);
      this.hemiLight.groundColor.setHex(0x3f2e21);
      this.hemiLight.intensity = 0.65;
      this.fillLight.color.setHex(0xc084fc);
      this.fillLight.intensity = 0.32;
      this.scene.environmentIntensity = 0.86 * qualityEnvScale;
    } else if (isEvening) {
      this.skyColor.setHex(isRain ? 0x526074 : 0xf59e0b);
      this.sunLight.color.setHex(0xfde047);
      this.sunLight.intensity = isRain ? 0.82 : 1.45;
      this.hemiLight.color.setHex(0xfef08a);
      this.hemiLight.groundColor.setHex(0x3f4f22);
      this.hemiLight.intensity = 0.68;
      this.fillLight.color.setHex(0x93c5fd);
      this.fillLight.intensity = 0.34;
      this.scene.environmentIntensity = 0.92 * qualityEnvScale;
    } else {
      // Morning or Afternoon
      const skyHex = isStorm
        ? 0x3f4c5e
        : isHeavyRain
          ? 0x556478
          : isLightRain || isCloudy
            ? 0x798ca1
            : isMorningFog
              ? 0xdce4ed
              : isMountainFog
                ? 0xc1cbd6
                : isMorning
                  ? 0x87cefa
                  : 0x67c6f7;
      this.skyColor.setHex(skyHex);
      this.sunLight.color.setHex(isMorning ? 0xfff7e0 : 0xffffff);
      this.sunLight.intensity = isStorm
        ? 0.56
        : isHeavyRain
          ? 0.76
          : isLightRain
            ? 0.98
            : isCloudy
              ? 1.08
              : isFog
                ? 1.0
                : isMorning
                  ? 1.48
                  : 1.65;
      this.hemiLight.color.setHex(isRain || isCloudy ? 0x94a3b8 : 0xbae6fd);
      this.hemiLight.groundColor.setHex(0x3f6212);
      this.hemiLight.intensity = isStorm ? 0.52 : isRain ? 0.64 : 0.78;
      this.fillLight.color.setHex(0xbae6fd);
      this.fillLight.intensity = isRain ? 0.24 : 0.38;
      this.scene.environmentIntensity = (isRain ? 0.78 : 1.02) * qualityEnvScale;
    }

    this.fillLight.visible = this.graphicsQuality !== 'low';
    this.renderer.toneMappingExposure = isNight
      ? 1.06
      : isStorm
        ? 1.02
        : isSunset || isSunrise
          ? 1.14
          : 1.16;

    this.scene.background = this.skyColor;
    this.fog.color.copy(this.skyColor);
    const qualityFogScale = this.graphicsQuality === 'low' ? 1.15 : 1.0;
    this.fog.density =
      (isMountainFog
        ? 0.0175
        : isMorningFog
          ? 0.0125
          : isStorm
            ? 0.0085
            : isHeavyRain
              ? 0.0068
              : isLightRain
                ? 0.0046
                : isCloudy
                  ? 0.0032
                  : isNight
                    ? 0.0045
                    : 0.0021) * qualityFogScale;

    this.rainPoints.visible = isRain;
    this.rainSplashPoints.visible = isRain;
    const budgets = this.getRainDrawBudgets(this.graphicsQuality, w);
    this.rainPoints.geometry.setDrawRange(0, budgets.rain);
    this.rainSplashPoints.geometry.setDrawRange(0, budgets.splash);

    const activeSkyWorld = this.bagalkotWorld || this.world;
    if (activeSkyWorld) {
      // Update Sky Dome gradient & Sun/Moon celestial disc
      const nextSkyTex = createSkyDomeTexture(this.timeOfDay, this.weather);
      nextSkyTex.anisotropy = Math.min(4, this.maxAnisotropy);
      if (this.currentSkyTex && this.currentSkyTex !== activeSkyWorld.skyDomeMat.map) {
        this.currentSkyTex.dispose();
      }
      this.currentSkyTex = nextSkyTex;
      activeSkyWorld.skyDomeMat.map = nextSkyTex;
      activeSkyWorld.skyDomeMat.needsUpdate = true;

      activeSkyWorld.celestialDisc.visible = !isRain && !isFog && !isCloudy;
      activeSkyWorld.celestialMat.color.setHex(
        isNight ? 0xe2e8f0 : isSunset || isSunrise ? 0xfb923c : isEvening ? 0xfde047 : 0xfef9c3
      );

      // Sync wet-road reflection & windshield shader sky color to time of day
      const reflectHex = isNight
        ? 0x162647
        : isSunset || isSunrise
          ? 0xa1737c
          : isEvening
            ? 0xaa9070
            : isStorm
              ? 0x4b5b70
              : 0x9cb3c9;
      activeSkyWorld.wetRoadUniforms.uSkyReflectColor.value.setHex(reflectHex);

      if (this.world) {
        const targetRoughMap = isRain ? this.world.roadRoughnessMap : null;
        if (this.world.roadMat.roughnessMap !== targetRoughMap) {
          this.world.roadMat.roughnessMap = targetRoughMap;
          this.world.roadMat.needsUpdate = true;
        }
        const wetBaseRough = isLightRain ? 0.38 : 0.22;
        const wetBaseMetal = isLightRain ? 0.24 : 0.36;
        const envWet = this.graphicsQuality === 'extreme' ? 1.65 : 1.45;
        this.world.roadMat.roughness = isRain ? wetBaseRough : 0.94;
        this.world.roadMat.metalness = isRain ? wetBaseMetal : 0.05;
        this.world.roadMat.envMapIntensity = isRain ? envWet : 0.58 * qualityEnvScale;

        if (this.world.bypassRoadMat.roughnessMap !== targetRoughMap) {
          this.world.bypassRoadMat.roughnessMap = targetRoughMap;
          this.world.bypassRoadMat.needsUpdate = true;
        }
        this.world.bypassRoadMat.roughness = isRain ? wetBaseRough : 0.92;
        this.world.bypassRoadMat.metalness = isRain ? wetBaseMetal : 0.05;
        this.world.bypassRoadMat.envMapIntensity = isRain ? envWet * 0.95 : 0.56 * qualityEnvScale;
      }

      activeSkyWorld.lampBulbMat.emissiveIntensity = isNight ? 2.1 : isSunset || isEvening ? 1.15 : isStorm ? 0.75 : 0.06;
      const buildingGlow = isNight ? 1.15 : isSunset || isEvening ? 0.45 : isStorm ? 0.3 : 0.0;
      activeSkyWorld.urbanNightMats.forEach((m) => {
        m.emissiveIntensity = buildingGlow;
      });

      if (isNight) {
        activeSkyWorld.cloudMat.color.setHex(isStorm ? 0x0f172a : 0x1e293b);
        activeSkyWorld.cloudMat.opacity = isStorm ? 0.82 : 0.58;
      } else if (isSunset || isSunrise) {
        activeSkyWorld.cloudMat.color.setHex(isRain ? 0x64748b : 0xfed7aa);
        activeSkyWorld.cloudMat.opacity = 0.88;
      } else {
        activeSkyWorld.cloudMat.color.setHex(isStorm ? 0x475569 : isRain || isCloudy ? 0x94a3b8 : 0xffffff);
        activeSkyWorld.cloudMat.opacity = isStorm || isHeavyRain ? 0.96 : isCloudy ? 0.92 : 0.86;
      }
      activeSkyWorld.cloudGroup.visible = this.graphicsQuality !== 'low';
    }

    if (this.bus) {
      const darkCockpit = isNight || isStorm || isSunset;
      this.bus.interiorLight.intensity = isNight ? 1.65 : isSunset || isEvening || isSunrise ? 0.85 : 0.25;
      this.bus.clusterMat.emissiveIntensity = darkCockpit ? 1.65 : isEvening ? 1.25 : 0.85;
      this.bus.cabinDomeMat.emissiveIntensity = isNight ? 1.15 : isSunset || isStorm ? 0.55 : 0.12;
      this.bus.windshieldUniforms.uSkyReflectColor.value.copy(this.skyColor);
    }
    if (this.tractor) {
      const darkCockpit = isNight || isStorm || isSunset;
      this.tractor.clusterMat.emissiveIntensity = darkCockpit ? 1.55 : 0.85;
    }
    if (this.djTruck) {
      const darkCockpit = isNight || isStorm || isSunset;
      this.djTruck.clusterMat.emissiveIntensity = darkCockpit ? 1.65 : 0.9;
    }
    if (this.ganapatiTractor) {
      const darkCockpit = isNight || isStorm || isSunset;
      this.ganapatiTractor.tractor.clusterMat.emissiveIntensity = darkCockpit ? 1.55 : 0.85;
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();

    // Optional 30 FPS Battery-Saver Throttler on mobile hardware
    if (!this.isSoftwareGl && this.fpsLimit === 30) {
      this.fpsAccumDt += rawDt;
      if (this.fpsAccumDt < 0.031) {
        this.frameId = requestAnimationFrame(this.tick);
        return;
      }
    }
    const effectiveRaw = !this.isSoftwareGl && this.fpsLimit === 30 ? this.fpsAccumDt : rawDt;
    this.fpsAccumDt = 0;
    const dt = Math.min(effectiveRaw || rawDt, 0.08);

    // Android / Mobile Adaptive FPS Quality Scaler (never alters software WebGL or paused mode)
    if (!this.isSoftwareGl && this.mode === 'playing') {
      const frameMs = rawDt * 1000;
      this.emaFrameMs = this.emaFrameMs * 0.92 + Math.min(120, frameMs) * 0.08;
      if (this.emaFrameMs > 38 && this.adaptiveScale > 0.72) {
        this.slowFrameSeconds += dt;
        if (this.slowFrameSeconds > 2.2) {
          this.slowFrameSeconds = 0;
          this.adaptiveScale = Math.max(0.72, Number((this.adaptiveScale - 0.14).toFixed(2)));
          this.setGraphicsQuality(this.graphicsQuality, false);
        }
      } else {
        this.slowFrameSeconds = Math.max(0, this.slowFrameSeconds - dt * 0.5);
      }
    }

    this.hazardBlinkTimer += dt;
    if (this.hazardBlinkTimer >= 0.38) {
      this.hazardBlinkTimer = 0;
      this.hazardBlinkOn = !this.hazardBlinkOn;
    }

    if (this.world) {
      this.world.cloudGroup.rotation.y += dt * 0.0038;
      this.updateTrafficSignals(dt);
    }
    if (this.bagalkotWorld) {
      this.bagalkotWorld.cloudGroup.rotation.y += dt * 0.003;
      this.streamCheckTimer += dt;
      if (this.streamCheckTimer >= 0.25) {
        this.streamCheckTimer = 0;
        this.activeStreamTiles = this.bagalkotWorld.updateStreaming(
          this.busPos,
          this.graphicsQuality,
          this.isSoftwareGl
        );
      }
    }

    // Update DJ Audio + Spatial Listener + DJ Light Show
    djAudioManager.update(dt);
    const djState = djAudioManager.getState();
    const activeStage = this.vehicleType === 'dj_convoy' ? this.djTruck : this.djTrailer;
    if (activeStage) {
      const m = this.camera.matrixWorld.elements;
      activeStage.stageDeckAnchor.getWorldPosition(_vec3A);
      djAudioManager.updateSpatialListener(
        _vec3A.x - this.camera.position.x,
        _vec3A.y - this.camera.position.y,
        _vec3A.z - this.camera.position.z,
        m[0],
        m[2]
      );
      this.djLightManager.update(
        dt,
        activeStage,
        this.djLighting,
        djState,
        this.timeOfDay,
        this.graphicsQuality,
        this.isSoftwareGl,
        this.vehicleType === 'dj_convoy' ? this.generatorOn : true
      );
    }

    if (this.ganapatiTrailer) {
      const flicker = 2.0 + Math.sin(this.elapsedTime * 15) * 0.35 + Math.cos(this.elapsedTime * 23) * 0.2;
      this.ganapatiTrailer.diyaFlameMats.forEach((fm, idx) => {
        fm.emissiveIntensity = flicker + (idx % 2) * 0.25;
      });
    }

    if (this.mode === 'playing') {
      this.updatePhysics(dt);
      if (this.worldMode === 'bagalkot_district') {
        const activeLen =
          this.vehicleType === 'dj_convoy'
            ? DJ_CONVOY_SPEC.truckLength
            : this.vehicleType === 'dj_tractor'
              ? DJ_TRACTOR_SPEC.length
              : BUS_SPECS[this.busId].length;
        const convoyAttached =
          this.vehicleType === 'dj_convoy'
            ? !this.convoyPhysics.detached
            : this.trailerPhysics.attached;
        this.bagalkotTraffic?.update(dt, this.busPos, activeLen * 0.5, () => {
          this.speedMps *= -0.22;
          this.cameraShake = 0.85;
          this.damageFlash = 0.9;
          soundEngine.playImpact();
          this.applyPenalty(8, 'Traffic Collision! Watch Bagalkot road traffic');
        });
        this.missionManager.update(
          dt,
          this.busPos,
          Math.abs(this.speedMps) * 3.6,
          convoyAttached,
          djState,
          this.djLighting,
          (msg) => this.showBanner(msg, 1.8),
          (doneMission) => {
            this.bagalkotWorld?.setActiveEventBeacon(null);
            soundEngine.playBoardingChime();
            this.callbacks.onMoneyEarned(doneMission.reward, 0, 0);
            this.callbacks.onDJMissionComplete?.(doneMission);
            this.showBanner(`DJ Event Complete! +₹${doneMission.reward}`, 4.0);
          }
        );
      } else {
        this.updateTraffic(dt);
        const eventLen =
          this.vehicleType === 'dj_convoy'
            ? DJ_CONVOY_SPEC.truckLength
            : this.vehicleType === 'dj_tractor'
              ? DJ_TRACTOR_SPEC.length
              : BUS_SPECS[this.busId].length;
        this.roadEvents?.update(
          dt,
          this.busPos,
          this.currentSplineT,
          this.speedMps,
          eventLen,
          this.input.horn,
          this.hazardBlinkOn,
          (msg) => this.showBanner(msg, 2.4),
          (msg, speedFactor) => {
            this.speedMps *= speedFactor;
            this.cameraShake = 0.82;
            this.damageFlash = 0.95;
            soundEngine.playImpact();
            this.applyPenalty(8, msg);
          }
        );
      }
      this.updateBusSystems(dt);
      this.updateStopsAndFuel(dt);
      this.updateCamera(dt);
    } else if (this.mode === 'showcase') {
      this.updateShowcaseCamera(dt);
      this.updateBusSystems(dt);
    }

    this.updateExhaustSmoke(dt);
    this.updateRain(dt);
    this.updateLightsPosition();

    // Emit throttled telemetry (~16 Hz)
    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 0.06) {
      this.telemetryTimer = 0;
      this.emitTelemetry();
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updatePhysics(dt: number): void {
    const activeWorld = this.worldMode === 'bagalkot_district' ? this.bagalkotWorld : this.world;
    if (!activeWorld) return;
    if (this.vehicleType === 'bus' && !this.bus) return;
    if (this.vehicleType === 'dj_tractor' && !this.tractor) return;
    if (this.vehicleType === 'dj_convoy' && !this.djTruck) return;

    const isTractor = this.vehicleType === 'dj_tractor';
    const isConvoy = this.vehicleType === 'dj_convoy';
    const isNonBus = isTractor || isConvoy;
    const busSpec = BUS_SPECS[this.busId];

    // Upgrade & Vehicle Performance Parameters
    const engineMult = isNonBus ? 1.0 : 1 + (this.upgrades.engineLevel - 1) * 0.14;
    const brakeMult = isNonBus ? 1.0 : 1 + (this.upgrades.brakeLevel - 1) * 0.16;
    const tankMult = isNonBus ? 1.0 : 1 + (this.upgrades.tankLevel - 1) * 0.22;

    const baseMaxKmh = isConvoy
      ? DJ_CONVOY_SPEC.maxSpeedKmh
      : isTractor
        ? DJ_TRACTOR_SPEC.maxSpeedKmh
        : busSpec.maxSpeedKmh;
    const baseAccel = isConvoy
      ? DJ_CONVOY_SPEC.acceleration
      : isTractor
        ? DJ_TRACTOR_SPEC.acceleration
        : busSpec.acceleration;
    const baseBrake = isConvoy
      ? DJ_CONVOY_SPEC.brakePower
      : isTractor
        ? DJ_TRACTOR_SPEC.brakePower
        : busSpec.brakePower;
    const baseHandling = isConvoy
      ? DJ_CONVOY_SPEC.handling
      : isTractor
        ? DJ_TRACTOR_SPEC.handling
        : busSpec.handling;

    const maxSpeedMps =
      (baseMaxKmh / 3.6) * (isNonBus ? 1.0 : 1 + (this.upgrades.engineLevel - 1) * 0.08);
    const maxReverseMps = isConvoy ? 6.8 : isTractor ? 6.2 : 7.5;

    // Steering input (combines smooth rotary wheel drag, left/right buttons, and keyboard)
    let targetSteer = 0;
    if (this.input.steerLeft || this.input.steerRight) {
      if (this.input.steerLeft) targetSteer -= 1;
      if (this.input.steerRight) targetSteer += 1;
    } else if (this.input.usingAnalogSteer) {
      targetSteer = THREE.MathUtils.clamp(this.input.analogSteer, -1, 1);
    }

    const steerRate = targetSteer !== 0 ? 5.2 : 6.0;
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, targetSteer, steerRate, dt);

    // Throttle / Brake / Handbrake / Gear Logic
    let throttle = this.input.throttle;
    let brake = this.input.brake;

    if (this.handbrakeOn) {
      brake = 1;
      throttle = 0;
    }

    if (!isNonBus && this.doorsOpen && (throttle > 0.15 || this.input.reverseHeld) && Math.abs(this.speedMps) < 1) {
      this.doorsOpen = false;
    }
    if (!isNonBus && this.doorsOpen) {
      throttle = 0;
    }

    if (this.fuelPercent <= 0.1) {
      throttle = 0;
      this.showBanner('Out of Diesel! Coasting — stop at a Fuel Bunk', 1.5);
    }

    let isReverse = false;
    if (this.input.reverseHeld) {
      isReverse = true;
      if (this.speedMps > 0.35) {
        brake = 1;
        throttle = 0;
      } else {
        throttle = Math.max(throttle, 0.85);
      }
    } else if (this.gearMode === 'auto') {
      if (this.autoGearState === 'N') {
        throttle = 0;
      } else if (this.autoGearState === 'R') {
        isReverse = true;
      } else {
        if (brake > 0.1 && this.speedMps <= 0.35 && !this.handbrakeOn) {
          this.stoppedReverseTimer += dt;
          if (this.stoppedReverseTimer > 0.28) {
            isReverse = true;
            throttle = brake;
            brake = 0;
          }
        } else {
          this.stoppedReverseTimer = 0;
        }
      }
    } else {
      if (this.manualGear === 0) throttle = 0;
      if (this.manualGear === -1) isReverse = true;
    }

    const isHeavyWet = this.weather === 'heavy_rain' || this.weather === 'thunderstorm';
    const isLightWet = this.weather === 'light_rain';
    const accelPower = baseAccel * engineMult * (isHeavyWet ? 0.88 : isLightWet ? 0.94 : 1.0);
    const brakeForce = baseBrake * brakeMult * (isHeavyWet ? 0.78 : isLightWet ? 0.89 : 1.0);
    let netAccel = 0;

    if (!isReverse) {
      if (throttle > 0 && this.speedMps >= -0.2) {
        const speedRatio = Math.max(0, this.speedMps / maxSpeedMps);
        netAccel += throttle * accelPower * (1 - 0.55 * speedRatio);
      } else if (throttle > 0 && this.speedMps < -0.2) {
        netAccel += throttle * brakeForce;
      }

      if (brake > 0) {
        if (this.speedMps > 0.15) netAccel -= brake * brakeForce;
        else if (this.speedMps < -0.15) netAccel += brake * brakeForce;
        else this.speedMps = 0;
      }
    } else {
      if (throttle > 0) {
        const revRatio = Math.max(0, -this.speedMps / maxReverseMps);
        netAccel -= throttle * accelPower * 0.62 * (1 - revRatio);
      }
      if (brake > 0) {
        if (this.speedMps < -0.15) netAccel += brake * brakeForce;
        else this.speedMps = 0;
      }
    }

    const drag = -this.speedMps * Math.abs(this.speedMps) * 0.0045 - this.speedMps * 0.14;
    netAccel += drag;

    this.speedMps += netAccel * dt;
    this.speedMps = THREE.MathUtils.clamp(this.speedMps, -maxReverseMps, maxSpeedMps);
    if (Math.abs(this.speedMps) < 0.04 && throttle === 0) {
      this.speedMps = 0;
    }

    if (throttle > 0 && this.fuelPercent > 0) {
      this.fuelPercent = Math.max(0, this.fuelPercent - (0.28 * throttle * dt) / tankMult);
    }

    // Ackermann turning (Tractor turns tighter at low speed!)
    const speedAbs = Math.abs(this.speedMps);
    if (speedAbs > 0.08) {
      const steerFactor = Math.min(1, speedAbs / (isTractor ? 2.6 : 4.0)) * (1 / (1 + speedAbs * 0.032));
      const sign = this.speedMps >= 0 ? 1 : -1;
      const yawRate = -this.steerAngle * 0.92 * baseHandling * steerFactor * sign;
      this.busYaw += yawRate * dt;
    }

    const fwdX = -Math.sin(this.busYaw);
    const fwdZ = -Math.cos(this.busYaw);
    const distDelta = this.speedMps * dt;
    this.busPos.x += fwdX * distDelta;
    this.busPos.z += fwdZ * distDelta;
    this.tripDistanceM += Math.abs(distDelta);

    let bumpImpulse = 0;

    if (this.worldMode === 'bagalkot_district' && this.bagalkotWorld) {
      // Bagalkot Open-World bounds covering all 26 settlements (Ilkal +2350, Mudhol -2050, Hungund -1520, Badami +1220)
      this.busPos.x = THREE.MathUtils.clamp(this.busPos.x, -3250, 2600);
      this.busPos.z = THREE.MathUtils.clamp(this.busPos.z, -2200, 1550);

      const roadInfo = this.bagalkotWorld.getClosestRoadInfo(this.busPos);
      this.currentRoadName = `${roadInfo.roadCode} · ${roadInfo.roadName}`;
      const newRegion = `${roadInfo.nearestSettlement.name} · Bagalkot`;
      if (newRegion !== this.currentRegion) {
        this.currentRegion = newRegion;
        if (roadInfo.settlementDist < 48) {
          this.showBanner(`Entering ${roadInfo.nearestSettlement.name} (${roadInfo.nearestSettlement.kannadaName})`, 2.5);
        }
      }

      const rawH = this.bagalkotWorld.getHeightAt(this.busPos.x, this.busPos.z);
      const onRoadBridge = roadInfo.lateralOffset <= roadInfo.roadWidth * 0.65 && rawH < 0;
      const targetY = onRoadBridge ? 0.06 : Math.max(-0.2, rawH);
      this.busPos.y = THREE.MathUtils.damp(this.busPos.y, targetY, 12, dt);

      const hAhead = this.bagalkotWorld.getHeightAt(this.busPos.x + fwdX * 1.8, this.busPos.z + fwdZ * 1.8);
      const safeAhead = onRoadBridge && hAhead < 0 ? 0.06 : Math.max(-0.2, hAhead);
      const slopePitch = Math.atan2(safeAhead - targetY, 1.8);
      this.busPitch = THREE.MathUtils.damp(this.busPitch, THREE.MathUtils.clamp(slopePitch, -0.35, 0.35), 8, dt);
    } else if (this.world) {
      // Connected Karnataka Routes spline containment
      const splineInfo = this.world.getClosestSplineInfo(this.busPos);
      if (splineInfo.branchId === 'main') {
        this.currentSplineT = splineInfo.t;
      }
      if (splineInfo.regionName !== this.currentRegion) {
        this.currentRegion = splineInfo.regionName;
        this.showBanner(`Entering ${this.currentRegion}`, 2.6);
      }

      const maxLat = splineInfo.branchId === 'bypass' ? 6.6 : 7.4;
      if (Math.abs(splineInfo.lateralOffset) > maxLat) {
        const clampedLat = THREE.MathUtils.clamp(splineInfo.lateralOffset, -maxLat, maxLat);
        this.busPos.x = splineInfo.point.x + splineInfo.right.x * clampedLat;
        this.busPos.z = splineInfo.point.z + splineInfo.right.z * clampedLat;
        if (Math.abs(this.speedMps) > 4) {
          this.speedMps *= 0.88;
          this.cameraShake = Math.min(1, this.cameraShake + 0.22);
        }
      }

      if (this.propHitCooldown > 0) this.propHitCooldown -= dt;
      const colliders = this.world.collidableBounds;
      for (let c = 0; c < colliders.length; c++) {
        const col = colliders[c];
        const dx = this.busPos.x - col.x;
        const dz = this.busPos.z - col.z;
        const minD = col.radius + 1.15;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          const push = minD - d + 0.08;
          this.busPos.x += (dx / d) * push;
          this.busPos.z += (dz / d) * push;
          if (Math.abs(this.speedMps) > 2.5) {
            this.speedMps *= 0.55;
            this.cameraShake = Math.min(1, this.cameraShake + 0.42);
            if (this.propHitCooldown <= 0) {
              this.propHitCooldown = 2.0;
              this.damageFlash = 0.55;
              soundEngine.playImpact();
              this.applyPenalty(5, 'Roadside Obstruction Hit');
            }
          }
        }
      }

      const targetY = splineInfo.point.y;
      this.busPos.y = THREE.MathUtils.damp(this.busPos.y, targetY, 12, dt);

      const dotSlope = fwdX * splineInfo.tangent.x + fwdZ * splineInfo.tangent.z;
      const slopePitch = Math.asin(THREE.MathUtils.clamp(splineInfo.tangent.y, -0.35, 0.35)) * dotSlope;
      this.busPitch = THREE.MathUtils.damp(this.busPitch, slopePitch, 8, dt);

      if (splineInfo.branchId === 'main' && speedAbs > 1.2) {
        const bumpZones = [0.19, 0.39, 0.54, 0.82];
        let hitZone = -1;
        for (let i = 0; i < bumpZones.length; i++) {
          if (Math.abs(splineInfo.t - bumpZones[i]) < 0.0022) {
            hitZone = i;
            break;
          }
        }
        if (hitZone !== -1 && hitZone !== this.lastBumpZone) {
          bumpImpulse = Math.min(0.45, speedAbs * 0.025);
          this.suspPitchVel -= Math.min(0.55, speedAbs * 0.028);
          if (speedAbs > 10) {
            this.cameraShake = Math.min(1, this.cameraShake + 0.16);
          }
        }
        this.lastBumpZone = hitZone;
      } else {
        this.lastBumpZone = -1;
      }

      if (!ROUTE_SPECS[this.routeId].isLoop) {
        let rel = splineInfo.t - this.startSplineT;
        if (rel < 0) rel += 1;
        if (rel > this.highestSplineT && rel <= this.routeSpanT + 0.08) {
          this.highestSplineT = rel;
        }
      }
    }

    // Second-order spring-damper air suspension physics (heave, pitch dive/squat, body roll)
    this.roadBumpTimer += dt * (2.5 + speedAbs * 0.9);
    const roadRipple =
      speedAbs > 0.5
        ? (Math.sin(this.roadBumpTimer) * 0.008 + Math.sin(this.roadBumpTimer * 2.3) * 0.004) *
          Math.min(1, speedAbs / 14)
        : 0;

    const targetHeave = roadRipple + bumpImpulse * 0.14;
    this.suspHeaveVel += ((targetHeave - this.suspHeave) * 52 - this.suspHeaveVel * 9.5 + bumpImpulse * 3.8) * dt;
    this.suspHeave = THREE.MathUtils.clamp(this.suspHeave + this.suspHeaveVel * dt, -0.14, 0.16);

    const targetPitch = THREE.MathUtils.clamp(-netAccel * 0.0052, -0.055, 0.055);
    this.suspPitchVel += ((targetPitch - this.suspPitch) * 42 - this.suspPitchVel * 8.4) * dt;
    this.suspPitch = THREE.MathUtils.clamp(this.suspPitch + this.suspPitchVel * dt, -0.075, 0.075);

    const targetRoll = THREE.MathUtils.clamp(this.steerAngle * Math.min(1, speedAbs / 11) * 0.052, -0.068, 0.068);
    this.suspRollVel += ((targetRoll - this.suspRoll) * 38 - this.suspRollVel * 8.0) * dt;
    this.suspRoll = THREE.MathUtils.clamp(this.suspRoll + this.suspRollVel * dt, -0.085, 0.085);

    this.isReversing = isReverse || this.speedMps < -0.2;
    const isNeutral =
      !this.isReversing &&
      ((this.gearMode === 'auto' && this.autoGearState === 'N') ||
        (this.gearMode === 'manual' && this.manualGear === 0));
    const targetStickX = this.isReversing ? -0.28 : isNeutral ? 0 : 0.24;

    const brakingNow = brake > 0.1 || (isReverse && this.speedMps > 0.5);
    const speedKmh = Math.abs(this.speedMps) * 3.6;
    const rpmRatio = THREE.MathUtils.clamp(
      ((speedKmh % 22) / 22) * 0.65 + (speedKmh / baseMaxKmh) * 0.35 + throttle * 0.18,
      0.08,
      1
    );

    if (isConvoy && this.djTruck) {
      this.djTruck.group.position.copy(this.busPos);
      this.djTruck.group.rotation.set(this.busPitch, this.busYaw, 0, 'YXZ');
      this.djTruck.bodyPivot.position.y = this.suspHeave * 0.72;
      this.djTruck.bodyPivot.rotation.set(this.suspPitch * 0.85, 0, this.suspRoll * 0.85);

      this.wheelSpin -= distDelta / 0.52;
      this.djTruck.wheelSpinMeshes.forEach((w) => {
        w.rotation.x = this.wheelSpin;
      });
      const visualWheelSteer = -this.steerAngle * 0.44;
      this.djTruck.frontLeftSteer.rotation.y = visualWheelSteer;
      this.djTruck.frontRightSteer.rotation.y = visualWheelSteer;
      this.djTruck.steeringWheelPivot.rotation.z = -this.steerAngle * 2.1;
      this.djTruck.gearStickPivot.rotation.x = THREE.MathUtils.damp(
        this.djTruck.gearStickPivot.rotation.x,
        targetStickX,
        10,
        dt
      );
      this.djTruck.brakeLightMat.emissiveIntensity = brakingNow ? 2.4 : this.headlightsOn ? 0.7 : 0.25;
      if (this.ganapatiTractor) {
        this.ganapatiTractor.tractor.brakeLightMat.emissiveIntensity = brakingNow
          ? 2.2
          : this.headlightsOn
            ? 0.65
            : 0.2;
      }

      const hFn = this.bagalkotWorld
        ? (x: number, z: number) => Math.max(-0.2, this.bagalkotWorld!.getHeightAt(x, z))
        : () => this.busPos.y;
      this.convoyPhysics.update(
        dt,
        this.busPos,
        this.busYaw,
        this.speedMps,
        hFn,
        this.ganapatiTractor,
        this.ganapatiTrailer,
        this.graphicsQuality
      );
    } else if (isTractor && this.tractor) {
      this.tractor.group.position.copy(this.busPos);
      this.tractor.group.rotation.set(this.busPitch, this.busYaw, 0, 'YXZ');
      this.tractor.bodyPivot.position.y = this.suspHeave * 0.55;
      this.tractor.bodyPivot.rotation.set(this.suspPitch * 0.8, 0, this.suspRoll * 0.8);

      // Rear wheel R=0.72, Front wheel R=0.42
      this.wheelSpin -= distDelta / 0.62;
      this.tractor.wheelSpinMeshes.forEach((w, idx) => {
        w.rotation.x = this.wheelSpin * (idx < 2 ? 0.86 : 1.48);
      });
      const visualWheelSteer = -this.steerAngle * 0.48;
      this.tractor.frontLeftSteer.rotation.y = visualWheelSteer;
      this.tractor.frontRightSteer.rotation.y = visualWheelSteer;
      this.tractor.steeringWheelPivot.rotation.z = -this.steerAngle * 2.1;
      this.tractor.gearStickPivot.rotation.x = THREE.MathUtils.damp(
        this.tractor.gearStickPivot.rotation.x,
        targetStickX,
        10,
        dt
      );
      this.tractor.exhaustFlapPivot.rotation.x = THREE.MathUtils.damp(
        this.tractor.exhaustFlapPivot.rotation.x,
        -0.12 - rpmRatio * 0.72,
        12,
        dt
      );
      this.tractor.brakeLightMat.emissiveIntensity = brakingNow ? 2.4 : this.headlightsOn ? 0.7 : 0.25;

      // Update physically hitched DJ Trailer
      const hFn = this.bagalkotWorld
        ? (x: number, z: number) => Math.max(-0.2, this.bagalkotWorld!.getHeightAt(x, z))
        : () => this.busPos.y;
      this.trailerPhysics.update(
        dt,
        this.busPos,
        this.busYaw,
        this.speedMps,
        hFn,
        this.djTrailer,
        this.graphicsQuality
      );
    } else if (this.bus) {
      this.bus.group.position.copy(this.busPos);
      this.bus.group.rotation.set(this.busPitch, this.busYaw, 0, 'YXZ');
      this.bus.bodyPivot.position.y = this.suspHeave;
      this.bus.bodyPivot.rotation.set(this.suspPitch, 0, this.suspRoll);

      const wheelMounts = this.bus.wheelMountGroups;
      for (let i = 0; i < wheelMounts.length; i++) {
        const isLeft = i % 2 === 0;
        const isFront = i < 2;
        const rollComp = (isLeft ? -1 : 1) * this.suspRoll * 0.25;
        const pitchComp = (isFront ? -1 : 1) * this.suspPitch * 0.35;
        const bumpLift = bumpImpulse * (isFront ? 0.12 : 0.08);
        wheelMounts[i].position.y = THREE.MathUtils.clamp(
          0.52 + roadRipple * 0.45 + bumpLift - rollComp - pitchComp,
          0.44,
          0.62
        );
      }

      this.wheelSpin -= distDelta / 0.52;
      this.bus.wheelSpinMeshes.forEach((w) => {
        w.rotation.x = this.wheelSpin;
      });
      const visualWheelSteer = -this.steerAngle * 0.42;
      this.bus.frontLeftSteer.rotation.y = visualWheelSteer;
      this.bus.frontRightSteer.rotation.y = visualWheelSteer;
      this.bus.steeringWheelPivot.rotation.z = -this.steerAngle * 2.1;
      this.bus.gearStickPivot.rotation.x = THREE.MathUtils.damp(
        this.bus.gearStickPivot.rotation.x,
        targetStickX,
        10,
        dt
      );
      this.bus.brakeLightMat.emissiveIntensity = brakingNow ? 2.4 : this.headlightsOn ? 0.7 : 0.25;
    }

    soundEngine.updateEngine(rpmRatio, throttle, true);

    if (this.gearMode === 'auto' && !isReverse && !isNeutral) {
      const gNum = Math.min(6, Math.max(1, Math.ceil((speedKmh + 1) / (isNonBus ? 11 : 18))));
      const autoLbl = `D${gNum}`;
      if (autoLbl !== this.lastGearLabel) {
        this.lastGearLabel = autoLbl;
        soundEngine.playGearShift();
      }
    }

    if (brakingNow && speedAbs > 6 && Math.random() < dt * 0.8) {
      soundEngine.playAirBrake();
    }

    if (this.worldMode === 'karnataka_routes') {
      if (this.overspeedCooldown > 0) this.overspeedCooldown -= dt;
      const speedLimitKmh =
        this.currentRegion.includes('Bengaluru') ||
        this.currentRegion.includes('Ghats') ||
        this.currentRegion.includes('Village')
          ? 85
          : 105;
      if (speedKmh > speedLimitKmh + 10 && this.overspeedCooldown <= 0) {
        this.overspeedCooldown = 7.5;
        this.applyPenalty(5, `Overspeeding (${Math.round(speedKmh)} km/h > ${speedLimitKmh})`);
      }
    }
  }

  private updateTrafficSignals(dt: number): void {
    if (!this.world) return;
    this.signalClock += dt;
    const cycle = 24;
    const signals = this.world.trafficSignals;

    for (let i = 0; i < signals.length; i++) {
      const sig = signals[i];
      if (sig.violationCooldown > 0) sig.violationCooldown -= dt;
      const phase = (this.signalClock + sig.phaseOffset) % cycle;
      const aspect = phase < 12 ? 'green' : phase < 14.5 ? 'amber' : 'red';
      if (sig.aspect !== aspect) {
        sig.aspect = aspect;
        sig.redMat.emissiveIntensity = aspect === 'red' ? 2.6 : 0.08;
        sig.amberMat.emissiveIntensity = aspect === 'amber' ? 2.4 : 0.08;
        sig.greenMat.emissiveIntensity = aspect === 'green' ? 2.2 : 0.08;
      }

      // Check player red-signal violation during gameplay
      if (this.mode === 'playing' && sig.aspect === 'red' && sig.violationCooldown <= 0) {
        const dx = this.busPos.x - sig.position.x;
        const dz = this.busPos.z - sig.position.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < 6.5 * 6.5 && this.speedMps > 6.2) {
          sig.violationCooldown = 8.0;
          this.damageFlash = 0.45;
          this.applyPenalty(12, 'Red Traffic Signal Violation!');
        }
      }
    }
  }

  private updateTraffic(dt: number): void {
    if (!this.world || !this.bus) return;
    const busLenHalf = BUS_SPECS[this.busId].length * 0.48;
    const playerSpline = this.world.getClosestSplineInfo(this.busPos);
    const signals = this.world.trafficSignals;

    for (let i = 0; i < this.traffic.length; i++) {
      const tActor = this.traffic[i];
      const activeCurve = tActor.branchId === 'bypass' ? this.world.bypassCurve : this.world.curve;
      const activeLen = tActor.branchId === 'bypass' ? this.world.bypassLength : this.world.totalLength;

      // Traffic AI: Ahead-vehicle collision avoidance & Traffic Signal braking
      let targetSpeed = tActor.baseSpeedMps;
      const myLaneSign = Math.sign(tActor.laneOffset);

      // 1. Check red/amber traffic signals on main loop
      if (tActor.branchId === 'main') {
        for (let s = 0; s < signals.length; s++) {
          const sig = signals[s];
          if (sig.aspect === 'green') continue;
          let deltaT = tActor.direction === 1 ? sig.t - tActor.t : tActor.t - sig.t;
          if (deltaT < -0.5) deltaT += 1;
          if (deltaT > 0 && deltaT * activeLen < 22 && deltaT * activeLen > 3.5) {
            targetSpeed = 0;
            break;
          }
        }
      }

      // 2. Check other traffic vehicles ahead in same lane
      for (let j = 0; j < this.traffic.length; j++) {
        if (i === j) continue;
        const other = this.traffic[j];
        if (other.branchId !== tActor.branchId) continue;
        if (Math.sign(other.laneOffset) !== myLaneSign) continue;

        let dtAhead = tActor.direction === 1 ? other.t - tActor.t : tActor.t - other.t;
        if (tActor.branchId === 'main' && dtAhead < -0.5) dtAhead += 1;
        const distMeters = dtAhead * activeLen;
        const safeGap = tActor.radius + other.radius + 7.5;
        if (distMeters > 0.5 && distMeters < safeGap + 10) {
          targetSpeed = Math.min(targetSpeed, distMeters < safeGap ? 0 : other.currentSpeedMps * 0.9);
        }
      }

      // 3. Check player bus ahead in same lane
      if (
        this.mode === 'playing' &&
        playerSpline.branchId === tActor.branchId &&
        Math.abs(playerSpline.lateralOffset - tActor.laneOffset) < 2.8
      ) {
        let dtPlayer = tActor.direction === 1 ? playerSpline.t - tActor.t : tActor.t - playerSpline.t;
        if (tActor.branchId === 'main' && dtPlayer < -0.5) dtPlayer += 1;
        const distPlayer = dtPlayer * activeLen;
        const playerSafeGap = busLenHalf + tActor.radius + 8.5;
        if (distPlayer > 0.5 && distPlayer < playerSafeGap + 12) {
          targetSpeed = Math.min(
            targetSpeed,
            distPlayer < playerSafeGap ? 0 : Math.max(0, Math.abs(this.speedMps) * 0.85)
          );
        }
      }

      const accelRate = targetSpeed < tActor.currentSpeedMps ? 12 : 4.5;
      tActor.currentSpeedMps = THREE.MathUtils.damp(
        tActor.currentSpeedMps,
        targetSpeed,
        accelRate,
        dt
      );

      const dtSpline = (tActor.currentSpeedMps * dt * tActor.direction) / activeLen;

      if (tActor.branchId === 'bypass') {
        tActor.t += dtSpline;
        if (tActor.t >= 0.98) {
          tActor.t = 0.98;
          tActor.direction = -1;
          tActor.laneOffset = 3.0;
        } else if (tActor.t <= 0.02) {
          tActor.t = 0.02;
          tActor.direction = 1;
          tActor.laneOffset = -3.0;
        }
      } else {
        tActor.t = (tActor.t + dtSpline + 1) % 1;
      }

      const pt = activeCurve.getPointAt(tActor.t);
      const tan = activeCurve.getTangentAt(tActor.t).normalize();
      const rt = _vec3A.set(-tan.z, 0, tan.x).normalize();

      const tx = pt.x + rt.x * tActor.laneOffset;
      const tz = pt.z + rt.z * tActor.laneOffset;
      const ty = pt.y;

      tActor.mesh.position.set(tx, ty, tz);
      const faceDir = tActor.direction === 1 ? 1 : -1;
      tActor.mesh.rotation.y = Math.atan2(-tan.x * faceDir, -tan.z * faceDir);

      // Collision check with player bus
      const dx = this.busPos.x - tx;
      const dz = this.busPos.z - tz;
      const minDist = busLenHalf * 0.55 + tActor.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.001) {
        const dist = Math.sqrt(distSq);
        const push = minDist - dist + 0.2;
        this.busPos.x += (dx / dist) * push;
        this.busPos.z += (dz / dist) * push;
        this.speedMps *= -0.22;
        this.cameraShake = 0.85;
        this.damageFlash = 1.0;
        soundEngine.playImpact();
        this.applyPenalty(10, 'Traffic Collision! Maintain safe distance');
      }
    }
  }

  private updateBusSystems(dt: number): void {
    const hlOn = this.headlightsOn;
    const lowVis =
      this.timeOfDay === 'night' ||
      this.timeOfDay === 'sunset' ||
      this.weather === 'morning_fog' ||
      this.weather === 'mountain_fog' ||
      this.weather === 'heavy_rain' ||
      this.weather === 'thunderstorm';

    // Indicators blink at ~1.8 Hz
    const anyInd = this.leftIndicator || this.rightIndicator || this.hazardOn;
    if (anyInd) {
      this.indicatorTimer += dt;
      if (this.indicatorTimer >= 0.36) {
        this.indicatorTimer = 0;
        this.indicatorBlinkOn = !this.indicatorBlinkOn;
        if (this.mode === 'playing') {
          soundEngine.playIndicatorTick(this.indicatorBlinkOn);
        }
      }
    } else {
      this.indicatorBlinkOn = false;
      this.indicatorTimer = 0;
    }

    const leftActive = this.indicatorBlinkOn && (this.leftIndicator || this.hazardOn);
    const rightActive = this.indicatorBlinkOn && (this.rightIndicator || this.hazardOn);

    if (this.djTruck) {
      this.djTruck.headlightLensMat.emissiveIntensity = hlOn ? 2.4 : 0.25;
      this.djTruck.headlightSpots.forEach((s) => {
        s.intensity = hlOn ? (this.timeOfDay === 'night' ? 9.5 : 3.5) : 0;
      });
      this.djTruck.headlightBeamMeshes.forEach((m) => {
        m.visible = hlOn && lowVis;
      });
      this.djTruck.leftIndMat.emissiveIntensity = leftActive ? 2.8 : 0;
      this.djTruck.rightIndMat.emissiveIntensity = rightActive ? 2.8 : 0;
      this.djTruck.reverseLightMat.emissiveIntensity = this.isReversing ? 2.6 : 0;

      if (this.wipersOn) {
        this.wiperPhase += dt * (this.weather === 'heavy_rain' || this.weather === 'thunderstorm' ? 5.6 : 4.2);
        const sweep = -0.35 + (Math.sin(this.wiperPhase) * 0.5 + 0.5) * 1.15;
        this.djTruck.wiperLeft.rotation.z = sweep;
        this.djTruck.wiperRight.rotation.z = sweep;
      } else {
        this.djTruck.wiperLeft.rotation.z = THREE.MathUtils.damp(this.djTruck.wiperLeft.rotation.z, -0.35, 8, dt);
        this.djTruck.wiperRight.rotation.z = THREE.MathUtils.damp(this.djTruck.wiperRight.rotation.z, -0.35, 8, dt);
      }
    }
    if (this.ganapatiTractor) {
      const tr = this.ganapatiTractor.tractor;
      tr.headlightLensMat.emissiveIntensity = hlOn ? 1.8 : 0.2;
      tr.leftIndMat.emissiveIntensity = leftActive ? 2.4 : 0;
      tr.rightIndMat.emissiveIntensity = rightActive ? 2.4 : 0;
      tr.reverseLightMat.emissiveIntensity = this.isReversing ? 2.2 : 0;
    }

    if (this.tractor) {
      this.tractor.headlightLensMat.emissiveIntensity = hlOn ? 2.4 : 0.25;
      this.tractor.headlightSpots.forEach((s) => {
        s.intensity = hlOn ? (this.timeOfDay === 'night' ? 9.5 : 3.5) : 0;
      });
      this.tractor.headlightBeamMeshes.forEach((m) => {
        m.visible = hlOn && lowVis;
      });
      this.tractor.leftIndMat.emissiveIntensity = leftActive ? 2.8 : 0;
      this.tractor.rightIndMat.emissiveIntensity = rightActive ? 2.8 : 0;
      this.tractor.reverseLightMat.emissiveIntensity = this.isReversing ? 2.6 : 0;
    }

    if (this.bus) {
      this.bus.headlightLensMat.emissiveIntensity = hlOn ? 2.4 : 0.2;
      this.bus.headlightSpots.forEach((s) => {
        s.intensity = hlOn ? (this.timeOfDay === 'night' ? 9.5 : 3.5) : 0;
      });
      this.bus.headlightBeamMeshes.forEach((m) => {
        m.visible = hlOn && lowVis;
      });
      this.bus.leftIndMat.emissiveIntensity = leftActive ? 2.8 : 0;
      this.bus.rightIndMat.emissiveIntensity = rightActive ? 2.8 : 0;

      if (this.wipersOn) {
        this.wiperPhase += dt * (this.weather === 'heavy_rain' || this.weather === 'thunderstorm' ? 5.6 : 4.2);
        const sweep = -0.35 + (Math.sin(this.wiperPhase) * 0.5 + 0.5) * 1.15;
        this.bus.wiperLeft.rotation.z = sweep;
        this.bus.wiperRight.rotation.z = sweep;
      } else {
        this.bus.wiperLeft.rotation.z = THREE.MathUtils.damp(this.bus.wiperLeft.rotation.z, -0.35, 8, dt);
        this.bus.wiperRight.rotation.z = THREE.MathUtils.damp(this.bus.wiperRight.rotation.z, -0.35, 8, dt);
      }
      this.bus.windshieldUniforms.uWipersOn.value = this.wipersOn ? 1.0 : 0.0;
      this.bus.windshieldUniforms.uWiperSweep.value = this.bus.wiperLeft.rotation.z;
      this.bus.reverseLightMat.emissiveIntensity = this.isReversing ? 2.6 : 0.0;

      if (this.doorsOpen !== this.prevDoorsOpen) {
        this.prevDoorsOpen = this.doorsOpen;
        if (this.mode === 'playing') {
          soundEngine.playDoorSound(this.doorsOpen);
        }
      }
      this.doorAnim = THREE.MathUtils.damp(this.doorAnim, this.doorsOpen ? 1 : 0, 8, dt);
      const halfW = BUS_SPECS[this.busId].width / 2;
      const halfL = BUS_SPECS[this.busId].length / 2;
      const doorCenterZ = -halfL + 1.08;
      const doorOutX = -halfW + 0.04 - this.doorAnim * 0.22;

      this.bus.doorLeafFront.position.x = doorOutX;
      this.bus.doorLeafFront.position.z = doorCenterZ - 0.24 - this.doorAnim * 0.26;
      this.bus.doorLeafFront.rotation.y = this.doorAnim * 1.15;

      this.bus.doorLeafRear.position.x = doorOutX;
      this.bus.doorLeafRear.position.z = doorCenterZ + 0.24 + this.doorAnim * 0.26;
      this.bus.doorLeafRear.rotation.y = -this.doorAnim * 1.15;
    }

    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 3.0);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.statusBanner = null;
    }
  }

  private updateExhaustSmoke(dt: number): void {
    const activeTractor =
      this.vehicleType === 'dj_tractor' &&
      this.tractor !== null &&
      this.mode === 'playing' &&
      this.graphicsQuality !== 'low';
    const activeConvoyGen =
      this.vehicleType === 'dj_convoy' &&
      this.djTruck !== null &&
      this.generatorOn &&
      this.mode === 'playing' &&
      this.graphicsQuality !== 'low';
    const active = activeTractor || activeConvoyGen;

    if (active) {
      const anchor = activeConvoyGen
        ? this.djTruck!.genExhaustAnchor
        : this.tractor!.exhaustTipAnchor;
      const throttleRatio = activeConvoyGen ? 0.35 : Math.max(0.15, this.input.throttle);
      this.exhaustSpawnTimer += dt * (2.5 + throttleRatio * 6);
      if (this.exhaustSpawnTimer >= 1) {
        this.exhaustSpawnTimer = 0;
        const slot = this.exhaustPuffs.find((p) => p.life <= 0);
        if (slot) {
          anchor.getWorldPosition(_vec3A);
          slot.mesh.position.copy(_vec3A);
          slot.mesh.scale.setScalar(activeConvoyGen ? 0.45 : 0.65);
          slot.mesh.visible = true;
          slot.life = 1.0;
          slot.vx = (Math.random() - 0.5) * 0.5;
          slot.vz = (Math.random() - 0.5) * 0.5;
          slot.mat.opacity = 0.22 + throttleRatio * 0.2;
        }
      }
    }

    for (const p of this.exhaustPuffs) {
      if (p.life <= 0) continue;
      p.life -= dt * 1.15;
      if (p.life <= 0 || !active) {
        p.life = 0;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.y += dt * 1.55;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.addScalar(dt * 1.35);
      p.mat.opacity = Math.max(0, p.life * 0.34);
    }
  }

  private updateStopsAndFuel(dt: number): void {
    const activeWorld = this.worldMode === 'bagalkot_district' ? this.bagalkotWorld : this.world;
    if (!activeWorld) return;
    const isNonBus = this.vehicleType === 'dj_tractor' || this.vehicleType === 'dj_convoy';
    const spec = BUS_SPECS[this.busId];
    const route = ROUTE_SPECS[this.routeId];
    const speedKmh = Math.abs(this.speedMps) * 3.6;

    for (let i = 0; i < activeWorld.stopObjects.length; i++) {
      const sObj = activeWorld.stopObjects[i];
      if (sObj.alightingTimer > 0) {
        sObj.alightingTimer = Math.max(0, sObj.alightingTimer - dt);
        const prog = 1 - sObj.alightingTimer / 1.4;
        for (let a = 0; a < sObj.alightingMeshes.length; a++) {
          const ap = sObj.alightingMeshes[a];
          ap.visible = true;
          ap.position.x = THREE.MathUtils.lerp(2.9, 0.4 + a * 0.45, prog);
          ap.position.y = Math.abs(Math.sin(prog * Math.PI * 5 + a)) * 0.08;
        }
        if (sObj.alightingTimer === 0) {
          sObj.alightingMeshes.forEach((ap) => {
            ap.position.y = 0;
          });
        }
      }
    }

    for (let i = 0; i < activeWorld.stopObjects.length; i++) {
      const stopObj = activeWorld.stopObjects[i];
      const dist = this.busPos.distanceTo(stopObj.bayPos);
      if (dist < 10.5) {
        if (stopObj.stop.type === 'fuel' || stopObj.stop.name.includes('Bunk')) {
          if (speedKmh < 4.5 && this.fuelPercent < 99.5) {
            this.fuelPercent = Math.min(100, this.fuelPercent + 24 * dt);
            this.showBanner(`Refueling Diesel... ${Math.round(this.fuelPercent)}%`, 0.4);
          } else if (this.fuelPercent < 98) {
            this.showBanner('Slow down inside bay to refuel Diesel', 0.5);
          }
          return;
        }

        if (isNonBus) {
          if (speedKmh < 4.5 && this.fuelPercent < 99.5) {
            this.fuelPercent = Math.min(100, this.fuelPercent + 20 * dt);
            this.showBanner(`Diesel Refill at ${stopObj.stop.name}... ${Math.round(this.fuelPercent)}%`, 0.4);
          }
          return;
        }

        if (!stopObj.collected) {
          if (speedKmh < 3.5) {
            this.doorsOpen = true;
            this.stopDwellTimer += dt;
            const dwellTotal = 1.35;
            const walkProg = Math.min(1, this.stopDwellTimer / dwellTotal);

            for (let p = 0; p < stopObj.passengerMeshes.length; p++) {
              const pax = stopObj.passengerMeshes[p];
              const baseX = stopObj.passengerBaseX[p] ?? 0.5;
              const baseZ = stopObj.passengerBaseZ[p] ?? 0;
              const paxProg = THREE.MathUtils.clamp(walkProg * 1.25 - p * 0.08, 0, 1);
              pax.position.x = THREE.MathUtils.lerp(baseX, 3.0, paxProg);
              pax.position.z = THREE.MathUtils.lerp(baseZ, 0, paxProg * 0.65);
              pax.position.y = Math.abs(Math.sin(paxProg * Math.PI * 6)) * 0.08;
            }

            this.showBanner(`Boarding & Alighting at ${stopObj.stop.name}...`, 0.4);

            if (this.stopDwellTimer >= dwellTotal) {
              this.stopDwellTimer = 0;
              stopObj.collected = true;
              stopObj.passengerMeshes.forEach((p) => {
                p.visible = false;
              });
              stopObj.alightingTimer = 1.4;
              stopObj.beaconMat.color.setHex(0x64748b);
              stopObj.beaconMat.opacity = 0.25;

              const alighting = Math.min(this.passengersOnBoard, Math.floor(2 + Math.random() * 6));
              const boarding = Math.min(
                spec.capacity - (this.passengersOnBoard - alighting),
                stopObj.stop.waitingPassengers
              );
              const served = alighting + boarding;
              this.passengersOnBoard = Math.max(0, this.passengersOnBoard - alighting + boarding);
              const earned = Math.round(served * 28 * spec.fareMultiplier);

              this.safetyScore = Math.min(100, this.safetyScore + 2);
              this.tripEarnings += earned;
              this.tripPassengersServed += served;
              this.callbacks.onMoneyEarned(earned, served, 0);
              soundEngine.playBoardingChime();
              soundEngine.playPassengerCrowd();
              this.showBanner(`-${alighting} Exit · +${boarding} Boarded · ₹${earned}`, 2.8);

              if (this.worldMode === 'karnataka_routes') {
                const destStop = route.stops[route.stops.length - 1];
                if (!route.isLoop && stopObj.stop.id === destStop.id && !this.tripCompletedFlag) {
                  this.tripCompletedFlag = true;
                  const kmDriven = Math.max(1.2, Number((this.tripDistanceM / 1000).toFixed(1)));
                  const bonus = Math.round(route.baseReward * spec.fareMultiplier);
                  const safetyBonus = this.safetyScore >= 70 ? Math.round(this.safetyScore * 3) : 0;
                  const totalAward = bonus + safetyBonus;
                  this.callbacks.onMoneyEarned(totalAward, 0, kmDriven);
                  this.callbacks.onTripComplete({
                    routeId: route.id,
                    routeName: route.name,
                    busName: spec.name,
                    distanceKm: kmDriven,
                    passengersServed: this.tripPassengersServed,
                    fareEarned: this.tripEarnings,
                    completionBonus: bonus,
                    safetyBonus,
                    safetyScore: this.safetyScore,
                    penaltiesCount: this.penaltiesCount,
                    totalEarned: this.tripEarnings + totalAward,
                  });
                }
              }
            }
          } else {
            this.stopDwellTimer = 0;
            this.showBanner(`Stop at ${stopObj.stop.name} to board passengers`, 0.5);
          }
          return;
        }
      }
    }
    this.stopDwellTimer = 0;
  }

  private updateCamera(dt: number): void {
    const isConvoy = this.vehicleType === 'dj_convoy';
    const isTractor = this.vehicleType === 'dj_tractor';
    const activeDriverAnchor = isConvoy
      ? this.djTruck?.driverCamAnchor
      : isTractor
        ? this.tractor?.driverCamAnchor
        : this.bus?.driverCamAnchor;
    const activeHoodAnchor = isConvoy
      ? this.djTruck?.hoodCamAnchor
      : isTractor
        ? this.tractor?.hoodCamAnchor
        : this.bus?.hoodCamAnchor;
    if (!activeDriverAnchor && !this.bus && !this.tractor && !this.djTruck) return;

    const speedKmh = Math.abs(this.speedMps) * 3.6;
    let targetFov = 55;

    if (this.cameraMode === 'driver' && activeDriverAnchor) {
      activeDriverAnchor.getWorldPosition(_camTargetPos);
      const fwdX = -Math.sin(this.busYaw - this.steerAngle * 0.14);
      const fwdZ = -Math.cos(this.busYaw - this.steerAngle * 0.14);
      const dropY = isConvoy ? 0.88 : isTractor ? 2.1 : 2.45;
      _camLookAt.set(
        _camTargetPos.x + fwdX * 22,
        _camTargetPos.y - dropY + Math.sin(this.busPitch) * 14,
        _camTargetPos.z + fwdZ * 22
      );
      targetFov = 74;
    } else if (this.cameraMode === 'ganapati_tractor' && isConvoy && this.ganapatiTrailer) {
      this.ganapatiTrailer.ganapatiCamAnchor.getWorldPosition(_camTargetPos);
      this.ganapatiTrailer.idolLookAnchor.getWorldPosition(_camLookAt);
      targetFov = 52;
    } else if (this.cameraMode === 'rear_convoy' && isConvoy && this.ganapatiTrailer && this.djTruck) {
      this.ganapatiTrailer.rearConvoyCamAnchor.getWorldPosition(_camTargetPos);
      this.djTruck.stageDeckAnchor.getWorldPosition(_camLookAt);
      _camLookAt.y += 0.45;
      targetFov = 56;
    } else if (this.cameraMode === 'dj_operator' && isConvoy && this.djTruck) {
      this.djTruck.djOperatorCamAnchor.getWorldPosition(_camTargetPos);
      this.djTruck.stageDeckAnchor.getWorldPosition(_camLookAt);
      _camLookAt.y += 0.15;
      targetFov = 56;
    } else if (this.cameraMode === 'trailer') {
      if (isTractor && this.djTrailer) {
        // Cinematic DJ Trailer & Light Show Rear-3/4 Framing
        const tYaw = this.trailerPhysics.yaw;
        const camYaw = tYaw + 0.38 + this.extCamYawOffset * 0.4;
        const tCenterX = this.trailerPhysics.pos.x + Math.sin(tYaw) * 4.2;
        const tCenterZ = this.trailerPhysics.pos.z + Math.cos(tYaw) * 4.2;
        _camTargetPos.set(
          tCenterX + Math.sin(camYaw) * 8.8,
          this.trailerPhysics.pos.y + 3.1,
          tCenterZ + Math.cos(camYaw) * 8.8
        );
        this.djTrailer.stageDeckAnchor.getWorldPosition(_camLookAt);
        targetFov = 56;
      } else {
        const orbitAngle = this.busYaw + 0.52 + this.extCamYawOffset;
        _camTargetPos.set(
          this.busPos.x + Math.sin(orbitAngle) * 12.2,
          this.busPos.y + 3.2,
          this.busPos.z + Math.cos(orbitAngle) * 12.2
        );
        _camLookAt.set(this.busPos.x, this.busPos.y + 1.6, this.busPos.z);
        targetFov = 56;
      }
    } else if (this.cameraMode === 'hood' && activeHoodAnchor) {
      activeHoodAnchor.getWorldPosition(_camTargetPos);
      const fwdX = -Math.sin(this.busYaw);
      const fwdZ = -Math.cos(this.busYaw);
      _camLookAt.set(
        _camTargetPos.x + fwdX * 30,
        _camTargetPos.y - 0.8 + Math.sin(this.busPitch) * 15,
        _camTargetPos.z + fwdZ * 30
      );
      targetFov = 58 + Math.min(10, speedKmh * 0.08);
    } else {
      const isOrbitOrFree = this.cameraMode === 'orbit' || this.cameraMode === 'freelook';
      const distBack = isOrbitOrFree ? Math.max(this.extCamDistance, 14.5) : this.extCamDistance;
      const heightUp = isOrbitOrFree ? Math.max(this.extCamHeight, 6.2) : this.extCamHeight;
      const yawOffset = this.cameraMode === 'orbit' ? this.extCamYawOffset + 0.35 : this.extCamYawOffset;

      const orbitAngle = this.busYaw + yawOffset;
      const fwdX = -Math.sin(this.busYaw);
      const fwdZ = -Math.cos(this.busYaw);

      _camTargetPos.set(
        this.busPos.x + Math.sin(orbitAngle) * distBack,
        this.busPos.y + heightUp,
        this.busPos.z + Math.cos(orbitAngle) * distBack
      );

      if (this.cameraShake > 0) {
        _camTargetPos.x += (Math.random() - 0.5) * this.cameraShake * 0.45;
        _camTargetPos.y += (Math.random() - 0.5) * this.cameraShake * 0.35;
      }

      const lookOffset = isConvoy ? -4.8 : isTractor ? -1.4 : 2.4;
      _camLookAt.set(
        this.busPos.x + fwdX * lookOffset,
        this.busPos.y + 1.85,
        this.busPos.z + fwdZ * lookOffset
      );
      targetFov = 55 + Math.min(10, speedKmh * 0.08);
    }

    if (!this.camInitialized) {
      this.camera.position.copy(_camTargetPos);
      _camCurrentLookAt.copy(_camLookAt);
      this.camera.lookAt(_camCurrentLookAt);
      this.camInitialized = true;
      this.camTransition = 1;
    } else if (this.camTransition < 1) {
      this.camTransition = Math.min(1, this.camTransition + dt * 8.0);
      const ease = 1 - Math.pow(1 - this.camTransition, 3);
      this.camera.position.lerpVectors(this.camFromPos, _camTargetPos, ease);
      _camCurrentLookAt.lerpVectors(this.camFromLookAt, _camLookAt, ease);
      this.camera.lookAt(_camCurrentLookAt);
    } else {
      if (this.cameraMode === 'driver') {
        this.camera.position.copy(_camTargetPos);
        _camCurrentLookAt.copy(_camLookAt);
      } else {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 8.5, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 7.5, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 8.5, dt);
        _camCurrentLookAt.x = THREE.MathUtils.damp(_camCurrentLookAt.x, _camLookAt.x, 12, dt);
        _camCurrentLookAt.y = THREE.MathUtils.damp(_camCurrentLookAt.y, _camLookAt.y, 12, dt);
        _camCurrentLookAt.z = THREE.MathUtils.damp(_camCurrentLookAt.z, _camLookAt.z, 12, dt);
      }
      this.camera.lookAt(_camCurrentLookAt);
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateShowcaseCamera(dt: number): void {
    const isGarage = this.showcasePreset === 'garage';
    const isConvoy = this.vehicleType === 'dj_convoy';
    const isTractor = this.vehicleType === 'dj_tractor';
    const rearDist = isConvoy ? 5.6 : isTractor ? 2.5 : 0;
    const focusX = this.busPos.x + Math.sin(this.busYaw) * rearDist;
    const focusZ = this.busPos.z + Math.cos(this.busYaw) * rearDist;

    if (isGarage) {
      if (this.garageViewMode === 'rotate360') {
        this.garageOrbitYaw += dt * 0.34;
      }
      const baseRadius = isConvoy ? 19.5 : isTractor ? 11.4 : 13.4;
      const radius = baseRadius * this.garageOrbitZoom;
      const worldAzimuth = this.busYaw + this.garageOrbitYaw;
      const horizR = Math.cos(this.garageOrbitPitch) * radius;
      const targetX = focusX + Math.sin(worldAzimuth) * horizR;
      const targetZ = focusZ + Math.cos(worldAzimuth) * horizR;
      const targetY = this.busPos.y + 1.45 + Math.sin(this.garageOrbitPitch) * radius;

      if (this.garageViewMode === 'rotate360') {
        this.camera.position.set(
          THREE.MathUtils.damp(this.camera.position.x, targetX, 9, dt),
          THREE.MathUtils.damp(this.camera.position.y, targetY, 9, dt),
          THREE.MathUtils.damp(this.camera.position.z, targetZ, 9, dt)
        );
      } else {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 11, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetY, 11, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 11, dt);
      }
      _camLookAt.set(focusX, this.busPos.y + 0.55, focusZ);
      this.camera.lookAt(_camLookAt);
      if (Math.abs(this.camera.fov - 46) > 0.1) {
        this.camera.fov = 46;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    this.showcaseAngle += dt * 0.22;
    const radius = isConvoy ? 18.2 : 12.2;
    const cx = focusX + Math.sin(this.showcaseAngle) * radius;
    const cz = focusZ + Math.cos(this.showcaseAngle) * radius;
    const cy = this.busPos.y + 3.4 + Math.sin(this.showcaseAngle * 0.7) * 0.3;

    this.camera.position.set(cx, cy, cz);
    _camLookAt.set(focusX, this.busPos.y + 1.65, focusZ);
    this.camera.lookAt(_camLookAt);
    if (Math.abs(this.camera.fov - 48) > 0.1) {
      this.camera.fov = 48;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateRain(dt: number): void {
    this.elapsedTime += dt;
    const isStorm = this.weather === 'thunderstorm';
    const isHeavy = this.weather === 'heavy_rain';
    const isLight = this.weather === 'light_rain';
    const isRain = isStorm || isHeavy || isLight;

    const targetWet = isStorm || isHeavy ? 1.0 : isLight ? 0.58 : 0.0;
    if (isRain) {
      const rate = isLight ? 0.35 : 0.55;
      this.rainWetness =
        this.rainWetness < targetWet
          ? Math.min(targetWet, this.rainWetness + dt * rate)
          : Math.max(targetWet, this.rainWetness - dt * 0.25);
    } else {
      this.rainWetness = Math.max(0, this.rainWetness - dt * 0.25);
    }

    if (isStorm && this.mode === 'playing') {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningCooldown = 5.5 + Math.random() * 6.5;
        this.lightningFlash = 1.0;
        soundEngine.playThunder(0.75 + Math.random() * 0.25);
      }
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.2);
    }
    const pulseFlash =
      this.lightningFlash > 0.55
        ? 1.0
        : this.lightningFlash > 0.35
          ? 0.25
          : this.lightningFlash * 1.4;

    const activeWorld = this.bagalkotWorld || this.world;
    if (activeWorld) {
      const u = activeWorld.wetRoadUniforms;
      u.uRainTime.value = this.elapsedTime;
      u.uRainWetness.value = this.rainWetness;
      u.uHeadlightOn.value = this.headlightsOn ? 1.0 : 0.0;
      u.uLightningBoost.value = pulseFlash * 1.35;

      const fwdX = -Math.sin(this.busYaw);
      const fwdZ = -Math.cos(this.busYaw);
      const halfL =
        (this.vehicleType === 'dj_convoy'
          ? DJ_CONVOY_SPEC.truckLength
          : this.vehicleType === 'dj_tractor'
            ? DJ_TRACTOR_SPEC.length
            : BUS_SPECS[this.busId].length) * 0.48;
      u.uHeadlightOrigin.value.set(
        this.busPos.x + fwdX * halfL,
        this.busPos.y + 0.1,
        this.busPos.z + fwdZ * halfL
      );
      u.uHeadlightDir.value.set(fwdX, 0, fwdZ);
    }

    if (this.bus) {
      this.bus.windshieldUniforms.uRainTime.value = this.elapsedTime;
      this.bus.windshieldUniforms.uRainWetness.value = this.rainWetness;
    }

    if (!this.rainPoints.visible) return;

    const fwdX = -Math.sin(this.busYaw);
    const fwdZ = -Math.cos(this.busYaw);
    const aheadShift = this.cameraMode === 'driver' ? 9.0 : 4.0;
    this.rainPoints.position.set(
      this.busPos.x + fwdX * aheadShift,
      this.busPos.y,
      this.busPos.z + fwdZ * aheadShift
    );
    this.rainSplashPoints.position.set(this.busPos.x, this.busPos.y, this.busPos.z);

    const weatherInt = isStorm ? 1.0 : isHeavy ? 0.94 : isLight ? 0.58 : 0;
    this.rainStreakUniforms.uIntensity.value =
      weatherInt * (this.graphicsQuality === 'low' ? 0.72 : 0.96);

    const pos = this.rainPositions;
    const fallSpeed = isStorm ? 36 : isHeavy ? 32 : 24;
    const windDriftX = isStorm ? -6.2 : isHeavy ? -4.2 : -2.1;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i + 1] -= fallSpeed * dt;
      pos[i] += windDriftX * dt;
      if (pos[i + 1] < 0) {
        pos[i + 1] = 22 + Math.random() * 2;
        pos[i] = (Math.random() - 0.5) * 44;
        pos[i + 2] = (Math.random() - 0.5) * 44;
      }
    }
    this.rainPoints.geometry.attributes.position.needsUpdate = true;

    const sPos = this.rainSplashPositions;
    const speedAbs = Math.abs(this.speedMps);
    const wakeBias = Math.min(1, speedAbs / 16);
    for (let i = 0; i < sPos.length; i += 3) {
      sPos[i + 1] += (1.1 + wakeBias * 1.4) * dt;
      if (sPos[i + 1] > 0.45 + wakeBias * 0.55) {
        sPos[i + 1] = 0.04;
        if (i % 4 === 0 && wakeBias > 0.15) {
          const rearDist =
            (this.vehicleType === 'dj_convoy'
              ? DJ_CONVOY_SPEC.truckLength
              : this.vehicleType === 'dj_tractor'
                ? DJ_TRACTOR_SPEC.length
                : BUS_SPECS[this.busId].length) *
              0.44 +
            Math.random() * 3.5;
          const side = (i % 8 === 0 ? -1 : 1) * (1.05 + (Math.random() - 0.5) * 0.7);
          const rtX = -fwdZ;
          const rtZ = fwdX;
          sPos[i] = -fwdX * rearDist + rtX * side;
          sPos[i + 2] = -fwdZ * rearDist + rtZ * side;
        } else {
          sPos[i] = (Math.random() - 0.5) * 32;
          sPos[i + 2] = (Math.random() - 0.5) * 32;
        }
      }
    }
    this.rainSplashPoints.geometry.attributes.position.needsUpdate = true;
  }

  private updateLightsPosition(): void {
    const t = this.timeOfDay;
    let sunOffX = 48;
    let sunOffY = 72;
    let sunOffZ = 36;
    if (t === 'sunrise') {
      sunOffX = -68;
      sunOffY = 24;
      sunOffZ = -32;
    } else if (t === 'morning') {
      sunOffX = -46;
      sunOffY = 58;
      sunOffZ = 24;
    } else if (t === 'afternoon') {
      sunOffX = 24;
      sunOffY = 86;
      sunOffZ = 30;
    } else if (t === 'evening') {
      sunOffX = 56;
      sunOffY = 42;
      sunOffZ = 36;
    } else if (t === 'sunset') {
      sunOffX = 66;
      sunOffY = 24;
      sunOffZ = 42;
    } else {
      sunOffX = 40;
      sunOffY = 64;
      sunOffZ = -48;
    }

    this.sunLight.position.set(this.busPos.x + sunOffX, this.busPos.y + sunOffY, this.busPos.z + sunOffZ);
    this.sunLight.target.position.copy(this.busPos);
    this.fillLight.position.set(
      this.busPos.x - sunOffX * 0.65,
      this.busPos.y + 24,
      this.busPos.z - sunOffZ * 0.65
    );
    this.fillLight.target.position.copy(this.busPos);

    if (this.lightningFlash > 0.01) {
      const lVal = this.lightningFlash > 0.55 ? 2.4 : this.lightningFlash * 1.8;
      this.sunLight.intensity = (t === 'night' ? 0.44 : 0.72) + lVal;
    }

    const activeWorld = this.bagalkotWorld || this.world;
    if (activeWorld) {
      activeWorld.wetRoadUniforms.uSunDir.value.set(sunOffX, sunOffY, sunOffZ).normalize();
      activeWorld.skyDomeMesh.position.copy(this.camera.position);
      if (activeWorld.celestialDisc.visible) {
        const dir = _vec3A.set(sunOffX, sunOffY, sunOffZ).normalize();
        activeWorld.celestialDisc.position.set(
          this.camera.position.x + dir.x * 580,
          this.camera.position.y + dir.y * 580,
          this.camera.position.z + dir.z * 580
        );
        activeWorld.celestialDisc.lookAt(this.camera.position);
      }
    }
  }

  private emitTelemetry(): void {
    const isTractor = this.vehicleType === 'dj_tractor';
    const isConvoy = this.vehicleType === 'dj_convoy';
    const isNonBus = isTractor || isConvoy;
    const spec = BUS_SPECS[this.busId];
    const route = ROUTE_SPECS[this.routeId];
    const maxKmh = isConvoy
      ? DJ_CONVOY_SPEC.maxSpeedKmh
      : isTractor
        ? DJ_TRACTOR_SPEC.maxSpeedKmh
        : spec.maxSpeedKmh;
    const speedKmh = Math.round(Math.abs(this.speedMps) * 3.6);

    let gearLabel = 'N';
    if (this.handbrakeOn) {
      gearLabel = 'P';
    } else if (this.input.reverseHeld) {
      gearLabel = 'R';
    } else if (this.gearMode === 'auto') {
      if (this.autoGearState === 'N') gearLabel = 'N';
      else if (this.autoGearState === 'R' || this.speedMps < -0.2) gearLabel = 'R';
      else {
        const gNum = Math.min(6, Math.max(1, Math.ceil((speedKmh + 1) / (isNonBus ? 11 : 18))));
        gearLabel = `D${gNum}`;
      }
    } else {
      gearLabel = this.manualGear === -1 ? 'R' : this.manualGear === 0 ? 'N' : String(this.manualGear);
    }

    let nearestStop: TelemetryState['nextStop'] = null;
    let minStopDist = Infinity;
    let atStop: TelemetryState['atStop'] = null;
    let atFuelStation = false;

    const collectedStopIds: string[] = [];
    const activeWorld = this.worldMode === 'bagalkot_district' ? this.bagalkotWorld : this.world;
    if (activeWorld) {
      for (const s of activeWorld.stopObjects) {
        if (s.collected) collectedStopIds.push(s.stop.id);
        const d = this.busPos.distanceTo(s.bayPos);
        if (d < 10.5) {
          if (s.stop.type === 'fuel' || s.stop.name.includes('Bunk')) atFuelStation = true;
          else atStop = s.stop;
        }
        if (!s.collected && s.stop.type !== 'fuel' && d < minStopDist) {
          minStopDist = d;
          nearestStop = s.stop;
        }
      }
    }

    const rpmRatio = THREE.MathUtils.clamp(((speedKmh % 22) / 22) * 0.65 + (speedKmh / maxKmh) * 0.35, 0.08, 1);

    if (this.cameraMode === 'driver') {
      const cluster = isConvoy
        ? this.djTruck?.cockpitCluster
        : isTractor
          ? this.tractor?.cockpitCluster
          : this.bus?.cockpitCluster;
      cluster?.draw(
        speedKmh,
        maxKmh,
        rpmRatio,
        gearLabel,
        this.fuelPercent,
        this.headlightsOn,
        this.indicatorBlinkOn && (this.leftIndicator || this.hazardOn),
        this.indicatorBlinkOn && (this.rightIndicator || this.hazardOn)
      );
    }

    let gpsDistanceM = 0;
    if (this.gpsDestinationId && BAGALKOT_SETTLEMENT_MAP[this.gpsDestinationId]) {
      const dest = BAGALKOT_SETTLEMENT_MAP[this.gpsDestinationId];
      gpsDistanceM = Math.round(Math.hypot(this.busPos.x - dest.x, this.busPos.z - dest.z));
    }

    const isKarnatakaRoute = this.worldMode === 'karnataka_routes' && !route.isLoop;
    const routeProgress = isKarnatakaRoute ? Math.min(1, this.highestSplineT / Math.max(0.05, this.routeSpanT)) : 0;
    const distanceRemainingKm = isKarnatakaRoute
      ? Number(Math.max(0, (1 - routeProgress) * route.distanceKm).toFixed(1))
      : 0;

    this.callbacks.onTelemetry({
      vehicleType: this.vehicleType,
      worldMode: this.worldMode,
      speedKmh,
      rpmRatio,
      gearLabel,
      steeringAngle: this.steerAngle,
      fuelPercent: this.fuelPercent,
      handbrakeOn: this.handbrakeOn,
      trailerAttached: isConvoy ? !this.convoyPhysics.detached : this.trailerPhysics.attached,
      trailerAngleDeg: Math.round(
        ((isConvoy ? this.convoyPhysics.trailerHitchAngleRad : this.trailerPhysics.hitchAngleRad) *
          180) /
          Math.PI
      ),
      generatorOn: this.generatorOn,
      convoyDetached: this.convoyPhysics.detached,
      convoyHitchAngleDeg: Math.round((this.convoyPhysics.tractorHitchAngleRad * 180) / Math.PI),
      passengersOnBoard: this.passengersOnBoard,
      maxCapacity: isNonBus ? 0 : spec.capacity,
      currentRegion: this.currentRegion,
      currentRoadName: this.currentRoadName,
      headlightsOn: this.headlightsOn,
      leftIndicator: this.leftIndicator,
      rightIndicator: this.rightIndicator,
      hazardOn: this.hazardOn,
      wipersOn: this.wipersOn,
      doorsOpen: this.doorsOpen,
      atStop,
      atFuelStation,
      nextStop: nearestStop,
      distanceToNextStopM: Number.isFinite(minStopDist) ? Math.round(minStopDist) : 0,
      gpsDestinationName: this.gpsDestinationName,
      gpsDistanceM,
      distanceRemainingKm,
      routeProgress,
      tripEarnings: this.tripEarnings,
      tripPassengersServed: this.tripPassengersServed,
      tripDistanceKm: Number((this.tripDistanceM / 1000).toFixed(1)),
      safetyScore: this.safetyScore,
      penaltiesCount: this.penaltiesCount,
      busPosX: this.busPos.x,
      busPosZ: this.busPos.z,
      busYaw: this.busYaw,
      collectedStopIds,
      activeDJMission: this.missionManager.getState()
        ? { ...this.missionManager.getState()! }
        : null,
      statusBanner: this.statusBanner,
      damageFlash: this.damageFlash,
      activeStreamTiles: this.activeStreamTiles,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.disposeWorldMeshes();
    this.disposeVehicleMeshes();
    this.assetLoader.dispose();
    if (this.currentSkyTex) {
      this.currentSkyTex.dispose();
      this.currentSkyTex = null;
    }
    this.showroomFloorTex.dispose();
    this.showroomGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
        else m.material.dispose();
      }
    });
    this.exhaustPuffs.forEach((p) => p.mat.dispose());
    this.rainPoints.geometry.dispose();
    (this.rainPoints.material as THREE.Material).dispose();
    this.rainSplashPoints.geometry.dispose();
    (this.rainSplashPoints.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
