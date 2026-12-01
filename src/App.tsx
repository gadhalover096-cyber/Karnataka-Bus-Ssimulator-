import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Disc3,
  MapPinned,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Truck,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { djAudioManager } from './audio/DJAudioManager';
import { soundEngine } from './audio/soundEngine';
import { BagalkotMapModal } from './components/BagalkotMapModal';
import { DJControlPanel } from './components/DJControlPanel';
import { GameHUD } from './components/GameHUD';
import { GarageModal } from './components/GarageModal';
import { RouteSelectModal } from './components/RouteSelectModal';
import { DJ_CONVOY_SPEC, DJ_TRACTOR_SPEC } from './data/bagalkotData';
import { BUS_SPECS, loadProgress, ROUTE_SPECS, saveProgress } from './data/gameData';
import { BusGameEngine } from './game/BusGameEngine';
import {
  ActiveVehicleType,
  BusId,
  CameraMode,
  DJEventMission,
  DJLightingSettings,
  GarageCameraView,
  GearMode,
  GraphicsQuality,
  PlayerProgress,
  RouteId,
  SteerControlStyle,
  TelemetryState,
  TimeOfDay,
  TractorCustomization,
  TripSummary,
  WeatherMode,
  WorldMapData,
  WorldModeId,
} from './types/game';

type ScreenState = 'title' | 'garage' | 'routes' | 'playing' | 'paused' | 'complete';

const INITIAL_TELEMETRY: TelemetryState = {
  vehicleType: 'bus',
  worldMode: 'karnataka_routes',
  speedKmh: 0,
  rpmRatio: 0.08,
  gearLabel: 'D1',
  steeringAngle: 0,
  fuelPercent: 100,
  handbrakeOn: false,
  trailerAttached: true,
  trailerAngleDeg: 0,
  generatorOn: true,
  convoyDetached: false,
  convoyHitchAngleDeg: 0,
  passengersOnBoard: 10,
  maxCapacity: 44,
  currentRegion: 'Bengaluru City',
  currentRoadName: 'NH-275 Mysuru Expressway',
  headlightsOn: false,
  leftIndicator: false,
  rightIndicator: false,
  hazardOn: false,
  wipersOn: false,
  doorsOpen: false,
  atStop: null,
  atFuelStation: false,
  nextStop: null,
  distanceToNextStopM: 0,
  gpsDestinationName: null,
  gpsDistanceM: 0,
  distanceRemainingKm: 0,
  routeProgress: 0,
  tripEarnings: 0,
  tripPassengersServed: 0,
  tripDistanceKm: 0,
  safetyScore: 100,
  penaltiesCount: 0,
  busPosX: 0,
  busPosZ: 0,
  busYaw: 0,
  collectedStopIds: [],
  activeDJMission: null,
  statusBanner: null,
  damageFlash: 0,
  activeStreamTiles: 0,
};

const BUS_CAMERA_ORDER: CameraMode[] = ['chase', 'driver', 'freelook'];
const TRACTOR_CAMERA_ORDER: CameraMode[] = ['chase', 'driver', 'trailer', 'freelook'];
const CONVOY_CAMERA_ORDER: CameraMode[] = [
  'chase',
  'driver',
  'ganapati_tractor',
  'rear_convoy',
  'dj_operator',
  'freelook',
];

const TIME_ORDER: TimeOfDay[] = [
  'sunrise',
  'morning',
  'afternoon',
  'evening',
  'sunset',
  'night',
];
const WEATHER_ORDER: WeatherMode[] = [
  'sunny',
  'cloudy',
  'light_rain',
  'heavy_rain',
  'thunderstorm',
  'morning_fog',
  'mountain_fog',
];
const QUALITY_OPTIONS: { id: GraphicsQuality; label: string }[] = [
  { id: 'low', label: 'LOW' },
  { id: 'medium', label: 'MED' },
  { id: 'high', label: 'HIGH' },
  { id: 'ultra', label: 'ULTRA' },
  { id: 'extreme', label: 'EXTREME' },
];

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BusGameEngine | null>(null);

  const [progress, setProgress] = useState<PlayerProgress>(() => {
    const p = loadProgress();
    soundEngine.setVolume(p.volume);
    soundEngine.setMuted(p.muted);
    return p;
  });

  const [screen, setScreen] = useState<ScreenState>('title');
  const [previewBusId, setPreviewBusId] = useState<BusId>(() => progress.selectedBus);
  const [previewVehicleType, setPreviewVehicleType] = useState<ActiveVehicleType>(
    () => progress.selectedVehicleType
  );
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [extCamDistance, setExtCamDistance] = useState(13.8);
  const [extCamHeight, setExtCamHeight] = useState(4.6);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('morning');
  const [weather, setWeather] = useState<WeatherMode>('sunny');
  const [telemetry, setTelemetry] = useState<TelemetryState>(INITIAL_TELEMETRY);
  const [worldMapData, setWorldMapData] = useState<WorldMapData | null>(null);
  const [tripSummary, setTripSummary] = useState<TripSummary | null>(null);
  const [completedEventToast, setCompletedEventToast] = useState<DJEventMission | null>(null);
  const [djPanelOpen, setDjPanelOpen] = useState(false);
  const [districtMapOpen, setDistrictMapOpen] = useState(false);
  const [garageCameraView, setGarageCameraView] = useState<GarageCameraView>('rotate360');

  const screenRef = useRef<ScreenState>(screen);
  screenRef.current = screen;
  const djPanelOpenRef = useRef(djPanelOpen);
  djPanelOpenRef.current = djPanelOpen;
  const districtMapOpenRef = useRef(districtMapOpen);
  districtMapOpenRef.current = districtMapOpen;
  const vehicleTypeRef = useRef<ActiveVehicleType>(progress.selectedVehicleType);
  vehicleTypeRef.current = progress.selectedVehicleType;

  const updateProgress = useCallback((updater: (prev: PlayerProgress) => PlayerProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      saveProgress(next);
      return next;
    });
  }, []);

  // Mount Three.js Engine once
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new BusGameEngine(container, {
      onTelemetry: (t) => setTelemetry(t),
      onWorldLoaded: (mapData) => setWorldMapData(mapData),
      onMoneyEarned: (amount, passengersAdded, kmAdded) => {
        updateProgress((prev) => ({
          ...prev,
          money: prev.money + amount,
          totalPassengers: prev.totalPassengers + passengersAdded,
          totalKm: Number((prev.totalKm + kmAdded).toFixed(1)),
        }));
      },
      onTripComplete: (summary) => {
        updateProgress((prev) => ({
          ...prev,
          tripsCompleted: prev.tripsCompleted + 1,
          completedRoutes: prev.completedRoutes.includes(summary.routeId)
            ? prev.completedRoutes
            : [...prev.completedRoutes, summary.routeId],
        }));
        setTripSummary(summary);
        setScreen('complete');
        engine.setMode('paused');
      },
      onDJMissionComplete: (mission: DJEventMission) => {
        updateProgress((prev) => ({
          ...prev,
          tripsCompleted: prev.tripsCompleted + 1,
          completedDJEvents: prev.completedDJEvents.includes(mission.id)
            ? prev.completedDJEvents
            : [...prev.completedDJEvents, mission.id],
        }));
        setCompletedEventToast(mission);
        window.setTimeout(() => {
          setCompletedEventToast((curr) => (curr?.id === mission.id ? null : curr));
        }, 5000);
      },
    });

    const initialProg = loadProgress();
    engine.setGraphicsQuality(initialProg.graphicsQuality);
    engine.setFpsLimit(initialProg.fpsLimit);
    engine.setDJLighting(initialProg.djLighting);
    engine.loadOpenWorld({
      worldMode: initialProg.selectedWorldMode,
      vehicleType: initialProg.selectedVehicleType,
      busId: initialProg.selectedBus,
      routeId: initialProg.selectedRoute,
      upgrades: initialProg.upgrades[initialProg.selectedBus],
      tractorCustom: initialProg.tractorCustomization,
    });
    engine.setGearMode(initialProg.gearMode);
    engine.setMode('showcase');
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
      djAudioManager.dispose();
      soundEngine.dispose();
    };
  }, [updateProgress]);

  const startPlaying = useCallback(
    (opts?: {
      worldMode?: WorldModeId;
      vehicleType?: ActiveVehicleType;
      busId?: BusId;
      routeId?: RouteId;
      spawnSettlementId?: string;
      timeOverride?: TimeOfDay;
    }) => {
      soundEngine.ensureStarted();
      const wMode = opts?.worldMode ?? progress.selectedWorldMode;
      const vType = opts?.vehicleType ?? progress.selectedVehicleType;
      const bId = opts?.busId ?? progress.selectedBus;
      const rId = opts?.routeId ?? progress.selectedRoute;
      const nextTime = opts?.timeOverride ?? timeOfDay;

      if (opts?.worldMode || opts?.vehicleType || opts?.busId || opts?.routeId) {
        updateProgress((prev) => ({
          ...prev,
          selectedWorldMode: wMode,
          selectedVehicleType: vType,
          selectedBus: bId,
          selectedCorporation: BUS_SPECS[bId].corporation,
          selectedRoute: rId,
        }));
      }
      if (opts?.timeOverride) {
        setTimeOfDay(opts.timeOverride);
      }

      const allowedCams =
        vType === 'dj_convoy'
          ? CONVOY_CAMERA_ORDER
          : vType === 'dj_tractor'
            ? TRACTOR_CAMERA_ORDER
            : BUS_CAMERA_ORDER;
      const nextCam: CameraMode = allowedCams.includes(cameraMode) ? cameraMode : 'chase';
      if (nextCam !== cameraMode) setCameraMode(nextCam);

      const engine = engineRef.current;
      if (engine) {
        engine.setShowcasePreset('title');
        engine.setGraphicsQuality(progress.graphicsQuality);
        engine.setFpsLimit(progress.fpsLimit);
        engine.setDJLighting(progress.djLighting);
        engine.loadOpenWorld({
          worldMode: wMode,
          vehicleType: vType,
          busId: bId,
          routeId: rId,
          upgrades: progress.upgrades[bId],
          tractorCustom: progress.tractorCustomization,
          spawnSettlementId: opts?.spawnSettlementId,
        });
        engine.setGearMode(progress.gearMode);
        engine.setTimeOfDay(nextTime);
        engine.setWeather(weather);
        engine.setCameraMode(nextCam);
        engine.setMode('playing');
      }
      setDistrictMapOpen(false);
      setScreen('playing');
    },
    [
      cameraMode,
      progress.djLighting,
      progress.fpsLimit,
      progress.gearMode,
      progress.graphicsQuality,
      progress.selectedBus,
      progress.selectedRoute,
      progress.selectedVehicleType,
      progress.selectedWorldMode,
      progress.tractorCustomization,
      progress.upgrades,
      timeOfDay,
      updateProgress,
      weather,
    ]
  );

  // Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng) return;

      // Skip hotkeys when typing in an input (e.g., Village Search inside District Map)
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') {
          setDistrictMapOpen(false);
          setDjPanelOpen(false);
        }
        return;
      }

      if (screenRef.current === 'title' && !districtMapOpenRef.current && !djPanelOpenRef.current) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startPlaying();
          return;
        }
      }

      if (e.key === 'Escape') {
        if (djPanelOpenRef.current) {
          setDjPanelOpen(false);
          return;
        }
        if (districtMapOpenRef.current) {
          setDistrictMapOpen(false);
          return;
        }
        if (screenRef.current === 'playing') {
          eng.setMode('paused');
          setScreen('paused');
        } else if (screenRef.current === 'paused') {
          eng.setMode('playing');
          setScreen('playing');
        }
        return;
      }

      if (screenRef.current !== 'playing') return;

      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') {
        soundEngine.ensureStarted();
        eng.input.throttle = 1;
      } else if (k === 's' || e.key === 'ArrowDown' || e.key === ' ') {
        if (e.key === ' ') e.preventDefault();
        soundEngine.ensureStarted();
        eng.input.brake = 1;
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        eng.input.steerLeft = true;
      } else if (k === 'd' || e.key === 'ArrowRight') {
        eng.input.steerRight = true;
      } else if (k === 'h' && !e.repeat) {
        eng.setHorn(true);
      } else if (k === 'c' && !e.repeat) {
        const order =
          vehicleTypeRef.current === 'dj_convoy'
            ? CONVOY_CAMERA_ORDER
            : vehicleTypeRef.current === 'dj_tractor'
              ? TRACTOR_CAMERA_ORDER
              : BUS_CAMERA_ORDER;
        setCameraMode((prev) => {
          const idx = order.indexOf(prev);
          const next = order[(idx === -1 ? 0 : idx + 1) % order.length];
          eng.setCameraMode(next);
          return next;
        });
      } else if (k === 'l' && !e.repeat) {
        eng.toggleHeadlights();
      } else if (k === 'e' && !e.repeat) {
        eng.toggleDoors();
      } else if (k === 'b' && !e.repeat) {
        eng.toggleHandbrake();
      } else if (k === 'p' && !e.repeat) {
        eng.toggleWipers();
      } else if (k === 'q' && !e.repeat) {
        eng.toggleIndicator('left');
      } else if (k === 'r' && !e.repeat) {
        eng.toggleIndicator('right');
      } else if ((k === '=' || k === '+') && !e.repeat) {
        eng.shiftManualGear(1);
      } else if (k === '-' && !e.repeat) {
        eng.shiftManualGear(-1);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') {
        eng.input.throttle = 0;
      } else if (k === 's' || e.key === 'ArrowDown' || e.key === ' ') {
        eng.input.brake = 0;
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        eng.input.steerLeft = false;
      } else if (k === 'd' || e.key === 'ArrowRight') {
        eng.input.steerRight = false;
      } else if (k === 'h') {
        eng.setHorn(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [startPlaying]);

  const handleCycleCamera = () => {
    const order =
      progress.selectedVehicleType === 'dj_convoy'
        ? CONVOY_CAMERA_ORDER
        : progress.selectedVehicleType === 'dj_tractor'
          ? TRACTOR_CAMERA_ORDER
          : BUS_CAMERA_ORDER;
    setCameraMode((prev) => {
      const idx = order.indexOf(prev);
      const next = order[(idx === -1 ? 0 : idx + 1) % order.length];
      engineRef.current?.setCameraMode(next);
      return next;
    });
  };

  const handleAdjustExternalCam = (dYawRad: number, dHeight: number, dDist: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.adjustExternalCamera(dYawRad, dHeight, dDist);
    const params = eng.getExternalCameraParams();
    setExtCamDistance(params.distance);
    setExtCamHeight(params.height);
  };

  const handleSetExternalCam = (distance?: number, height?: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setExternalCameraParams(distance, height);
    const params = eng.getExternalCameraParams();
    setExtCamDistance(params.distance);
    setExtCamHeight(params.height);
  };

  const handleResetExternalCam = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.resetExternalCamera();
    const params = eng.getExternalCameraParams();
    setExtCamDistance(params.distance);
    setExtCamHeight(params.height);
  };

  const handleCycleTime = () => {
    setTimeOfDay((prev) => {
      const next = TIME_ORDER[(TIME_ORDER.indexOf(prev) + 1) % TIME_ORDER.length];
      engineRef.current?.setTimeOfDay(next);
      return next;
    });
  };

  const handleCycleWeather = () => {
    soundEngine.ensureStarted();
    setWeather((prev) => {
      const next = WEATHER_ORDER[(WEATHER_ORDER.indexOf(prev) + 1) % WEATHER_ORDER.length];
      engineRef.current?.setWeather(next);
      return next;
    });
  };

  const handleToggleMute = () => {
    soundEngine.ensureStarted();
    updateProgress((prev) => {
      const nextMuted = !prev.muted;
      soundEngine.setMuted(nextMuted);
      return { ...prev, muted: nextMuted };
    });
  };

  const handleChangeVolume = (vol: number) => {
    soundEngine.ensureStarted();
    soundEngine.applySoundSettings({ volume: vol, muted: vol <= 0.001 });
    updateProgress((prev) => ({
      ...prev,
      volume: vol,
      muted: vol <= 0.001,
    }));
  };

  const handleChangeGraphicsQuality = (q: GraphicsQuality) => {
    engineRef.current?.setGraphicsQuality(q);
    updateProgress((prev) => ({ ...prev, graphicsQuality: q }));
  };

  const handleChangeFpsLimit = (fps: 30 | 60) => {
    engineRef.current?.setFpsLimit(fps);
    updateProgress((prev) => ({ ...prev, fpsLimit: fps }));
  };

  const handleChangeDJLighting = (next: DJLightingSettings) => {
    engineRef.current?.setDJLighting(next);
    updateProgress((prev) => ({ ...prev, djLighting: next }));
  };

  const handleToggleDJLights = () => {
    const next: DJLightingSettings = {
      ...progress.djLighting,
      enabled: !progress.djLighting.enabled,
    };
    handleChangeDJLighting(next);
  };

  const handlePreviewBus = (busId: BusId) => {
    setPreviewVehicleType('bus');
    setPreviewBusId(busId);
    engineRef.current?.setShowcasePreset('garage');
    engineRef.current?.loadOpenWorld({
      worldMode: progress.selectedWorldMode,
      vehicleType: 'bus',
      busId,
      routeId: progress.selectedRoute,
      upgrades: progress.upgrades[busId],
      tractorCustom: progress.tractorCustomization,
    });
    engineRef.current?.setMode('showcase');
  };

  const handlePreviewTractor = () => {
    setPreviewVehicleType('dj_tractor');
    engineRef.current?.setShowcasePreset('garage');
    engineRef.current?.loadOpenWorld({
      worldMode: progress.selectedWorldMode,
      vehicleType: 'dj_tractor',
      busId: previewBusId,
      routeId: progress.selectedRoute,
      upgrades: progress.upgrades[previewBusId],
      tractorCustom: progress.tractorCustomization,
    });
    engineRef.current?.setMode('showcase');
  };

  const handlePreviewConvoy = () => {
    setPreviewVehicleType('dj_convoy');
    engineRef.current?.setShowcasePreset('garage');
    engineRef.current?.loadOpenWorld({
      worldMode: progress.selectedWorldMode,
      vehicleType: 'dj_convoy',
      busId: previewBusId,
      routeId: progress.selectedRoute,
      upgrades: progress.upgrades[previewBusId],
      tractorCustom: progress.tractorCustomization,
    });
    engineRef.current?.setMode('showcase');
  };

  const handleSelectBus = (busId: BusId) => {
    updateProgress((prev) => ({
      ...prev,
      unlockedBuses: prev.unlockedBuses.includes(busId)
        ? prev.unlockedBuses
        : [...prev.unlockedBuses, busId],
      selectedCorporation: BUS_SPECS[busId].corporation,
      selectedBus: busId,
      selectedVehicleType: 'bus',
    }));
    engineRef.current?.loadOpenWorld({
      worldMode: progress.selectedWorldMode,
      vehicleType: 'bus',
      busId,
      routeId: progress.selectedRoute,
      upgrades: progress.upgrades[busId],
      tractorCustom: progress.tractorCustomization,
    });
    soundEngine.playBoardingChime();
  };

  const handleSelectTractor = () => {
    updateProgress((prev) => ({
      ...prev,
      selectedVehicleType: 'dj_tractor',
      selectedWorldMode: 'bagalkot_district',
    }));
    engineRef.current?.loadOpenWorld({
      worldMode: 'bagalkot_district',
      vehicleType: 'dj_tractor',
      busId: previewBusId,
      routeId: progress.selectedRoute,
      upgrades: progress.upgrades[previewBusId],
      tractorCustom: progress.tractorCustomization,
    });
    soundEngine.playBoardingChime();
  };

  const handleSelectConvoy = () => {
    updateProgress((prev) => ({
      ...prev,
      selectedVehicleType: 'dj_convoy',
      selectedWorldMode: 'bagalkot_district',
    }));
    engineRef.current?.loadOpenWorld({
      worldMode: 'bagalkot_district',
      vehicleType: 'dj_convoy',
      busId: previewBusId,
      routeId: progress.selectedRoute,
      upgrades: progress.upgrades[previewBusId],
      tractorCustom: progress.tractorCustomization,
    });
    soundEngine.playBoardingChime();
  };

  const handleChangeTractorCustomization = (next: TractorCustomization) => {
    updateProgress((prev) => ({ ...prev, tractorCustomization: next }));
    engineRef.current?.setTractorCustomization(next);
  };

  const handleUpgradeBus = (busId: BusId, part: 'engineLevel' | 'brakeLevel' | 'tankLevel') => {
    const lvl = progress.upgrades[busId][part];
    const cost = lvl * 350;
    if (lvl >= 3 || progress.money < cost) return;
    updateProgress((prev) => ({
      ...prev,
      money: prev.money - cost,
      upgrades: {
        ...prev.upgrades,
        [busId]: {
          ...prev.upgrades[busId],
          [part]: lvl + 1,
        },
      },
    }));
    soundEngine.playBoardingChime();
  };

  const handleSelectRoute = (routeId: RouteId) => {
    updateProgress((prev) => ({
      ...prev,
      selectedWorldMode: 'karnataka_routes',
      selectedVehicleType: 'bus',
      selectedRoute: routeId,
    }));
    engineRef.current?.loadOpenWorld({
      worldMode: 'karnataka_routes',
      vehicleType: 'bus',
      busId: progress.selectedBus,
      routeId,
      upgrades: progress.upgrades[progress.selectedBus],
      tractorCustom: progress.tractorCustomization,
    });
    engineRef.current?.setMode('showcase');
  };

  const handleBagalkotGPS = (settlementId: string) => {
    if (screen !== 'playing') {
      startPlaying({
        worldMode: 'bagalkot_district',
        vehicleType: progress.selectedVehicleType,
      });
      window.setTimeout(() => {
        engineRef.current?.setGPSDestination(settlementId);
      }, 60);
    } else {
      engineRef.current?.setGPSDestination(settlementId);
      setDistrictMapOpen(false);
    }
  };

  const handleBagalkotTeleport = (settlementId: string) => {
    if (screen !== 'playing' || progress.selectedWorldMode !== 'bagalkot_district') {
      startPlaying({
        worldMode: 'bagalkot_district',
        vehicleType: progress.selectedVehicleType,
        spawnSettlementId: settlementId,
      });
    } else {
      engineRef.current?.teleportToSettlement(settlementId);
      setDistrictMapOpen(false);
    }
  };

  const handleStartDJEvent = (missionId: string) => {
    startPlaying({
      worldMode: 'bagalkot_district',
      vehicleType: 'dj_tractor',
      timeOverride: 'night',
    });
    window.setTimeout(() => {
      engineRef.current?.startDJEventMission(missionId);
    }, 80);
  };

  const currentBus = BUS_SPECS[progress.selectedBus];
  const currentRoute = ROUTE_SPECS[progress.selectedRoute];
  const isTractorSelected = progress.selectedVehicleType === 'dj_tractor';
  const isConvoySelected = progress.selectedVehicleType === 'dj_convoy';
  const activeSubtitle = isConvoySelected
    ? `${DJ_CONVOY_SPEC.name} · Bagalkot District Open World`
    : isTractorSelected
      ? `${DJ_TRACTOR_SPEC.name} · Bagalkot District Open World`
      : progress.selectedWorldMode === 'bagalkot_district'
        ? `${currentBus.corporation} · ${currentBus.name} · Bagalkot District`
        : `${currentBus.corporation} · ${currentBus.name} · ${currentRoute.name}`;

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      {/* Isolated WebGL Mount Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* DJ Event Completion Toast */}
      {completedEventToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-950/95 border border-fuchsia-400/70 rounded-2xl px-4 py-2.5 flex items-center gap-3 shadow-2xl">
          <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="text-xs">
            <div className="font-bold text-white">{completedEventToast.title} Complete!</div>
            <div className="text-emerald-400 font-semibold">
              +₹{completedEventToast.reward.toLocaleString('en-IN')} Crowd Show Reward
            </div>
          </div>
        </div>
      )}

      {/* TITLE SCREEN */}
      {screen === 'title' && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-8 bg-gradient-to-r from-slate-950/84 via-slate-950/38 to-transparent">
          {/* Top Utility Row */}
          <div className="flex items-center justify-between gap-4">
            <div className="text-xs sm:text-sm font-medium text-amber-300 tabular-nums pointer-events-auto">
              Balance ₹{progress.money.toLocaleString('en-IN')} · {progress.totalKm} km ·{' '}
              {progress.completedRoutes.length}/6 routes · {progress.completedDJEvents.length}/6 DJ shows
            </div>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label="Toggle Sound"
              className="w-10 h-10 rounded-xl bg-slate-950/85 border border-white/15 text-slate-200 hover:bg-slate-800 flex items-center justify-center pointer-events-auto"
            >
              {progress.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          {/* Left-Anchored Title Lockup & Game Mode Actions */}
          <div className="max-w-xl space-y-5 my-auto pointer-events-auto">
            {/* Bespoke Inline SVG Karnataka Bus Crest */}
            <svg viewBox="0 0 220 44" className="w-48 h-10" aria-hidden="true">
              <rect x="0" y="6" width="52" height="30" rx="5" fill="#c81e1e" stroke="#facc15" strokeWidth="2" />
              <rect x="4" y="10" width="44" height="12" rx="2" fill="#f8f5ec" />
              <circle cx="13" cy="36" r="5" fill="#1e293b" stroke="#cbd5e1" strokeWidth="1.5" />
              <circle cx="39" cy="36" r="5" fill="#1e293b" stroke="#cbd5e1" strokeWidth="1.5" />
              <line x1="64" y1="16" x2="210" y2="16" stroke="#facc15" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="64" y1="26" x2="172" y2="26" stroke="#c81e1e" strokeWidth="2.5" strokeLinecap="round" />
            </svg>

            <div>
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.06]">
                Karnataka Bus Simulator
              </h1>
              <p className="text-xs sm:text-sm font-semibold text-fuchsia-300 tracking-wide uppercase mt-1">
                Bagalkot District Open World · DJ Tractor Edition
              </p>
              <p className="text-sm sm:text-base text-slate-300 mt-1.5">{activeSubtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => startPlaying()}
                className="h-12 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-bold text-base flex items-center gap-2 transition-transform whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Drive Now</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  startPlaying({
                    worldMode: 'bagalkot_district',
                    vehicleType: 'dj_convoy',
                  })
                }
                className="h-12 px-5 rounded-xl bg-red-600 hover:bg-red-500 active:scale-[0.98] border border-amber-300/60 text-white font-bold text-sm flex items-center gap-2 whitespace-nowrap"
              >
                <Truck className="w-4 h-4 text-amber-300" />
                <span>DJ Truck + Ganapati</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  startPlaying({
                    worldMode: 'bagalkot_district',
                    vehicleType: 'dj_tractor',
                  })
                }
                className="h-12 px-5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 active:scale-[0.98] border border-fuchsia-300/40 text-white font-bold text-sm flex items-center gap-2 whitespace-nowrap"
              >
                <Disc3 className="w-4 h-4" />
                <span>DJ Tractor Bagalkot</span>
              </button>

              <button
                type="button"
                onClick={() => setDistrictMapOpen(true)}
                className="h-12 px-4 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-semibold text-sm flex items-center gap-2 whitespace-nowrap"
              >
                <MapPinned className="w-4 h-4 text-sky-400" />
                <span>Bagalkot Map & Events</span>
              </button>

              <button
                type="button"
                onClick={() => setScreen('routes')}
                className="h-12 px-4 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-white font-semibold text-sm flex items-center gap-2 whitespace-nowrap"
              >
                <Compass className="w-4 h-4 text-amber-400" />
                <span>Bus Routes</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewBusId(progress.selectedBus);
                  setPreviewVehicleType(progress.selectedVehicleType);
                  setGarageCameraView('rotate360');
                  engineRef.current?.setGarageViewMode('rotate360');
                  engineRef.current?.setShowcasePreset('garage');
                  engineRef.current?.setMode('showcase');
                  setScreen('garage');
                }}
                className="h-12 px-4 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-white font-semibold text-sm flex items-center gap-2 whitespace-nowrap"
              >
                <Wrench className="w-4 h-4 text-sky-400" />
                <span>Garage</span>
              </button>
            </div>
          </div>

          <div className="text-xs text-slate-300/90 tracking-wide">
            WASD / Touch Steer · Space Brake · B Handbrake · H Horn · E Doors/Hitch · L Lights · C Camera · Esc Pause
          </div>
        </div>
      )}

      {/* GARAGE MODAL */}
      {screen === 'garage' && (
        <GarageModal
          progress={progress}
          previewBusId={previewBusId}
          previewVehicleType={previewVehicleType}
          onPreviewBus={handlePreviewBus}
          onPreviewTractor={handlePreviewTractor}
          onPreviewConvoy={handlePreviewConvoy}
          onSelectBus={handleSelectBus}
          onSelectTractor={handleSelectTractor}
          onSelectConvoy={handleSelectConvoy}
          onChangeTractorCustomization={handleChangeTractorCustomization}
          onUpgradeBus={handleUpgradeBus}
          onChangeSteerStyle={(style: SteerControlStyle) =>
            updateProgress((p) => ({ ...p, steerStyle: style }))
          }
          onChangeGearMode={(mode: GearMode) => {
            updateProgress((p) => ({ ...p, gearMode: mode }));
            engineRef.current?.setGearMode(mode);
          }}
          onChangeGraphicsQuality={handleChangeGraphicsQuality}
          onChangeFpsLimit={handleChangeFpsLimit}
          onChangeVolume={handleChangeVolume}
          showroomCameraView={garageCameraView}
          onChangeShowroomCamera={(view) => {
            setGarageCameraView(view);
            engineRef.current?.setGarageViewMode(view);
          }}
          onOrbitShowroom={(dYaw, dPitch, dZoom) => {
            engineRef.current?.adjustGarageOrbit(dYaw, dPitch ?? 0, dZoom ?? 0);
          }}
          onClose={() => {
            engineRef.current?.setShowcasePreset('title');
            engineRef.current?.loadOpenWorld({
              worldMode: progress.selectedWorldMode,
              vehicleType: progress.selectedVehicleType,
              busId: progress.selectedBus,
              routeId: progress.selectedRoute,
              upgrades: progress.upgrades[progress.selectedBus],
              tractorCustom: progress.tractorCustomization,
            });
            engineRef.current?.setMode('showcase');
            setScreen('title');
          }}
          onDriveBus={(chosenBusId) =>
            startPlaying({
              vehicleType: 'bus',
              busId: chosenBusId,
            })
          }
          onDriveTractor={() =>
            startPlaying({
              worldMode: 'bagalkot_district',
              vehicleType: 'dj_tractor',
            })
          }
          onDriveConvoy={() =>
            startPlaying({
              worldMode: 'bagalkot_district',
              vehicleType: 'dj_convoy',
            })
          }
        />
      )}

      {/* ROUTE SELECTION MODAL */}
      {screen === 'routes' && (
        <RouteSelectModal
          selectedRoute={progress.selectedRoute}
          completedRoutes={progress.completedRoutes}
          timeOfDay={timeOfDay}
          weather={weather}
          onSelectRoute={handleSelectRoute}
          onChangeTime={(t) => {
            setTimeOfDay(t);
            engineRef.current?.setTimeOfDay(t);
          }}
          onChangeWeather={(w) => {
            setWeather(w);
            engineRef.current?.setWeather(w);
          }}
          onClose={() => setScreen('title')}
          onStartDrive={() =>
            startPlaying({
              worldMode: 'karnataka_routes',
              vehicleType: 'bus',
              routeId: progress.selectedRoute,
            })
          }
        />
      )}

      {/* BAGALKOT DISTRICT MAP, VILLAGE SEARCH & DJ EVENTS MODAL */}
      {districtMapOpen && (
        <BagalkotMapModal
          playerX={telemetry.busPosX}
          playerZ={telemetry.busPosZ}
          gpsDestinationName={telemetry.gpsDestinationName}
          gpsRoutePoints={worldMapData?.gpsRoutePoints}
          completedDJEvents={progress.completedDJEvents}
          activeVehicleType={progress.selectedVehicleType}
          isPlaying={screen === 'playing' && progress.selectedWorldMode === 'bagalkot_district'}
          onSetGPS={handleBagalkotGPS}
          onClearGPS={() => engineRef.current?.setGPSDestination(null)}
          onTeleportToSettlement={handleBagalkotTeleport}
          onStartDJEvent={handleStartDJEvent}
          onClose={() => setDistrictMapOpen(false)}
        />
      )}

      {/* DJ MUSIC PLAYER & LIGHT SHOW CONTROLLER MODAL */}
      {djPanelOpen && (
        <DJControlPanel
          lighting={progress.djLighting}
          generatorOn={telemetry.generatorOn}
          onToggleGenerator={() => engineRef.current?.toggleGenerator()}
          onChangeLighting={handleChangeDJLighting}
          onClose={() => setDjPanelOpen(false)}
        />
      )}

      {/* ACTIVE DRIVING HUD */}
      {screen === 'playing' && (
        <GameHUD
          telemetry={telemetry}
          mapData={worldMapData}
          money={progress.money}
          cameraMode={cameraMode}
          extCamDistance={extCamDistance}
          extCamHeight={extCamHeight}
          timeOfDay={timeOfDay}
          weather={weather}
          gearMode={progress.gearMode}
          steerStyle={progress.steerStyle}
          muted={progress.muted}
          djLightsOn={progress.djLighting.enabled}
          generatorOn={telemetry.generatorOn}
          onCycleCamera={handleCycleCamera}
          onAdjustExternalCam={handleAdjustExternalCam}
          onSetExternalCam={handleSetExternalCam}
          onResetExternalCam={handleResetExternalCam}
          onCycleTime={handleCycleTime}
          onCycleWeather={handleCycleWeather}
          onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
          onToggleWipers={() => engineRef.current?.toggleWipers()}
          onToggleDoors={() => engineRef.current?.toggleDoors()}
          onToggleTrailer={() => engineRef.current?.toggleTrailerAttached()}
          onToggleHandbrake={() => engineRef.current?.toggleHandbrake()}
          onToggleDJLights={handleToggleDJLights}
          onToggleGenerator={() => engineRef.current?.toggleGenerator()}
          onOpenDJPanel={() => {
            soundEngine.ensureStarted();
            setDjPanelOpen(true);
          }}
          onOpenDistrictMap={() => setDistrictMapOpen(true)}
          onCancelDJMission={() => engineRef.current?.cancelDJEventMission()}
          onToggleIndicator={(side) => engineRef.current?.toggleIndicator(side)}
          onToggleMute={handleToggleMute}
          onPause={() => {
            engineRef.current?.setMode('paused');
            setScreen('paused');
          }}
          onThrottle={(v) => {
            soundEngine.ensureStarted();
            if (engineRef.current) engineRef.current.input.throttle = v;
          }}
          onBrake={(v) => {
            soundEngine.ensureStarted();
            if (engineRef.current) engineRef.current.input.brake = v;
          }}
          onReverseHold={(held) => {
            soundEngine.ensureStarted();
            if (engineRef.current) engineRef.current.input.reverseHeld = held;
          }}
          onToggleReverse={() => {
            soundEngine.ensureStarted();
            engineRef.current?.toggleReverse();
          }}
          onAnalogSteer={(val, active) => {
            if (engineRef.current) {
              engineRef.current.input.analogSteer = val;
              engineRef.current.input.usingAnalogSteer = active;
            }
          }}
          onButtonSteer={(l, r) => {
            if (engineRef.current) {
              engineRef.current.input.steerLeft = l;
              engineRef.current.input.steerRight = r;
            }
          }}
          onHorn={(active) => engineRef.current?.setHorn(active)}
          onSetAutoGear={(g) => engineRef.current?.setAutoGear(g)}
          onShiftManualGear={(d) => engineRef.current?.shiftManualGear(d)}
        />
      )}

      {/* PAUSE MODAL */}
      {screen === 'paused' && (
        <div className="fixed inset-0 z-30 bg-slate-950/78 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-950 border border-white/15 rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Drive Paused</h2>
              <p className="text-xs text-slate-400 mt-1">
                {progress.selectedWorldMode === 'bagalkot_district'
                  ? `Bagalkot District · ${telemetry.currentRegion}`
                  : currentRoute.name}{' '}
                · {telemetry.tripDistanceKm} km driven · Safety {telemetry.safetyScore}%
              </p>
            </div>

            {/* In-Game Sound, FPS & Graphics Settings */}
            <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3 space-y-2.5 text-xs">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Sound Volume</span>
                  <span className="font-mono-num text-white">{Math.round(progress.volume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={progress.volume}
                  onChange={(e) => handleChangeVolume(Number(e.target.value))}
                  className="w-full accent-amber-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-300">FPS Limit</span>
                <div className="flex bg-slate-950 rounded-lg p-0.5 border border-white/10">
                  {([30, 60] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => handleChangeFpsLimit(fps)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold font-mono-num ${
                        progress.fpsLimit === fps ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      {fps} FPS
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-slate-300 block">Graphics Quality</span>
                <div className="grid grid-cols-5 gap-0.5 bg-slate-950 rounded-lg p-0.5 border border-white/10">
                  {QUALITY_OPTIONS.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => handleChangeGraphicsQuality(q.id)}
                      className={`py-1 rounded-md text-[10px] font-bold text-center ${
                        progress.graphicsQuality === q.id
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setMode('playing');
                  setScreen('playing');
                }}
                className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                Resume Driving
              </button>

              {(progress.selectedVehicleType === 'dj_tractor' ||
                progress.selectedVehicleType === 'dj_convoy') && (
                <button
                  type="button"
                  onClick={() => setDjPanelOpen(true)}
                  className="w-full h-10 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-semibold text-sm flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Open DJ Music & Lights</span>
                </button>
              )}

              {progress.selectedWorldMode === 'bagalkot_district' && (
                <button
                  type="button"
                  onClick={() => setDistrictMapOpen(true)}
                  className="w-full h-10 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-semibold text-sm flex items-center justify-center gap-2"
                >
                  <MapPinned className="w-4 h-4" />
                  <span>Bagalkot Map & DJ Events</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => startPlaying()}
                className="w-full h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/12 text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Drive</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setMode('showcase');
                  setScreen('routes');
                }}
                className="w-full h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/12 text-white font-semibold text-sm"
              >
                Karnataka Bus Routes & Weather
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewBusId(progress.selectedBus);
                  setPreviewVehicleType(progress.selectedVehicleType);
                  engineRef.current?.setShowcasePreset('garage');
                  engineRef.current?.setMode('showcase');
                  setScreen('garage');
                }}
                className="w-full h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/12 text-white font-semibold text-sm"
              >
                Garage & DJ Tractor Rig
              </button>

              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setMode('showcase');
                  setScreen('title');
                }}
                className="w-full h-9 rounded-xl text-slate-400 hover:text-white text-xs font-medium"
              >
                Exit to Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TRIP COMPLETE MODAL */}
      {screen === 'complete' && tripSummary && (
        <div className="fixed inset-0 z-30 bg-slate-950/82 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-950 border border-amber-400/35 rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-400">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Route Completed</h2>
                <p className="text-xs text-slate-400">{tripSummary.routeName}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-sm">
              <div className="bg-slate-900 rounded-xl p-3 border border-white/10">
                <div className="text-xs text-slate-400">Passengers Served</div>
                <div className="font-mono-num font-bold text-white text-lg mt-0.5">
                  {tripSummary.passengersServed}
                </div>
              </div>
              <div className="bg-slate-900 rounded-xl p-3 border border-white/10">
                <div className="text-xs text-slate-400">Distance Driven</div>
                <div className="font-mono-num font-bold text-white text-lg mt-0.5">
                  {tripSummary.distanceKm} km
                </div>
              </div>
              <div className="bg-slate-900 rounded-xl p-3 border border-white/10">
                <div className="text-xs text-slate-400">Fares + Route Bonus</div>
                <div className="font-mono-num font-bold text-emerald-400 text-lg mt-0.5">
                  ₹{tripSummary.fareEarned + tripSummary.completionBonus}
                </div>
              </div>
              <div className="bg-slate-900 rounded-xl p-3 border border-white/10">
                <div className="text-xs text-slate-400">
                  Safety ({tripSummary.safetyScore}%)
                </div>
                <div className="font-mono-num font-bold text-amber-400 text-lg mt-0.5">
                  +₹{tripSummary.safetyBonus}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between bg-emerald-500/15 border border-emerald-400/30 rounded-xl px-4 py-3">
              <span className="text-sm font-medium text-emerald-200">Total Earned</span>
              <span className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                +₹{tripSummary.totalEarned.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => startPlaying()}
                className="flex-1 h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                Drive Again
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewBusId(progress.selectedBus);
                  setPreviewVehicleType(progress.selectedVehicleType);
                  engineRef.current?.setShowcasePreset('garage');
                  engineRef.current?.setMode('showcase');
                  setScreen('garage');
                }}
                className="flex-1 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-semibold text-sm"
              >
                Garage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

