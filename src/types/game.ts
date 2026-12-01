export type BusCorporation = 'KSRTC' | 'NWKRTC' | 'KKRTC' | 'BMTC';

export type VehicleCategory = BusCorporation | 'DJ_TRACTOR' | 'DJ_CONVOY';

export type ActiveVehicleType = 'bus' | 'dj_tractor' | 'dj_convoy';

export type WorldModeId = 'karnataka_routes' | 'bagalkot_district';

export type BusId =
  | 'ksrtc_rajahamsa'
  | 'ksrtc_airavat_volvo'
  | 'ksrtc_ordinary'
  | 'nwkrtc_express'
  | 'nwkrtc_ordinary'
  | 'kkrtc_express'
  | 'kkrtc_ordinary'
  | 'bmtc_city'
  | 'bmtc_volvo';

export type EngineSoundProfile =
  | 'ordinary_diesel'
  | 'express_diesel'
  | 'volvo_coach'
  | 'city_diesel'
  | 'volvo_city'
  | 'tractor_diesel'
  | 'truck_diesel';

export type BusBodyStyle =
  | 'ordinary'
  | 'express'
  | 'volvo_coach'
  | 'city_bus'
  | 'volvo_city';

export type RouteId =
  | 'bengaluru_mysuru'
  | 'mysuru_hassan'
  | 'bengaluru_bmtc'
  | 'hubballi_belagavi'
  | 'kalaburagi_bidar'
  | 'mangaluru_udupi'
  | 'free_roam';

export type TimeOfDay =
  | 'sunrise'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'sunset'
  | 'night';

export type WeatherMode =
  | 'sunny'
  | 'cloudy'
  | 'light_rain'
  | 'heavy_rain'
  | 'thunderstorm'
  | 'morning_fog'
  | 'mountain_fog';

export type CameraMode =
  | 'chase'
  | 'driver'
  | 'trailer'
  | 'freelook'
  | 'hood'
  | 'orbit'
  | 'ganapati_tractor'
  | 'rear_convoy'
  | 'dj_operator';
export type GarageCameraView = 'rotate360' | 'front' | 'rear' | 'left' | 'right';
export type GearMode = 'auto' | 'manual';
export type SteerControlStyle = 'wheel' | 'buttons';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra' | 'extreme';

export type DJLightMode =
  | 'party'
  | 'bass_sync'
  | 'laser_show'
  | 'rainbow'
  | 'night_dj'
  | 'custom';

export type DJEqualizerPreset = 'flat' | 'bass_boost' | 'festival' | 'vocal' | 'club';

export interface TractorCustomization {
  bodyColor: string;
  hoodStripeColor: string;
  rimColor: string;
  canopyEnabled: boolean;
  garlandEnabled: boolean;
  chromeExhaust: boolean;
}

export interface DJLightingSettings {
  enabled: boolean;
  mode: DJLightMode;
  primaryColor: string;
  secondaryColor: string;
  brightness: number; // 0.2..1.5
  speed: number; // 0.3..2.0
  smokeEnabled: boolean;
  reduceFlashing: boolean;
}

export interface DJTrackInfo {
  id: string;
  title: string;
  artist: string;
  source: 'builtin_synth' | 'local_file';
  durationSec: number;
  url?: string;
  synthPatternId?: number;
}

export interface DJAudioState {
  isPlaying: boolean;
  currentTrackIndex: number;
  currentTimeSec: number;
  durationSec: number;
  volume: number; // 0..1
  muted: boolean;
  bassDb: number; // -12..12
  trebleDb: number; // -12..12
  eqPreset: DJEqualizerPreset;
  lowBassEnergy: number; // 0..1
  midEnergy: number; // 0..1
  highEnergy: number; // 0..1
  beatPulse: number; // 0..1
  ch1Gain: number; // 0..1.2
  ch2Gain: number; // 0..1.2
  crossfader: number; // -1..1
  micGain: number; // 0..1
  tracks: DJTrackInfo[];
  errorMessage: string | null;
}

export type SettlementKind = 'city' | 'town' | 'village' | 'heritage' | 'pilgrimage';

export interface BagalkotSettlement {
  id: string;
  name: string;
  kannadaName: string;
  taluk: string;
  kind: SettlementKind;
  lat: number;
  lon: number;
  x: number;
  z: number;
  roadCode: string;
  hasBusStand: boolean;
  hasFuelStation: boolean;
  hasTemple: boolean;
  landmarkLabel: string;
  populationLabel: string;
}

export interface BagalkotRoadEdge {
  id: string;
  fromId: string;
  toId: string;
  name: string;
  code: string;
  roadClass: 'NH' | 'SH' | 'MDR' | 'VR';
  width: number;
  waypoints?: { x: number; z: number }[];
}

export interface DJEventMission {
  id: string;
  title: string;
  kannadaTitle: string;
  settlementId: string;
  eventType: 'festival' | 'temple_procession' | 'celebration' | 'night_show';
  recommendedTime: TimeOfDay;
  reward: number;
  showDurationSec: number;
  description: string;
}

export interface ActiveDJMissionState {
  mission: DJEventMission;
  phase: 'en_route' | 'parked_ready' | 'performing' | 'completed';
  progressSec: number;
  crowdEnergy: number; // 0..100
  distanceToEventM: number;
}

export interface BusSpec {
  id: BusId;
  corporation: BusCorporation;
  category: string;
  name: string;
  subtitle: string;
  kannadaLabel: string;
  bodyStyle: BusBodyStyle;
  engineProfile: EngineSoundProfile;
  engineLabel: string;
  plateNumber: string;
  hasAcPod: boolean;
  multiAxle: boolean;
  tintedGlass: boolean;
  price: number;
  maxSpeedKmh: number;
  acceleration: number;
  brakePower: number;
  handling: number;
  capacity: number;
  fuelTankLiters: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  length: number;
  width: number;
  height: number;
  fareMultiplier: number;
}

export interface RouteStop {
  id: string;
  name: string;
  kannadaName: string;
  t: number; // normalized spline position [0..1)
  branchId?: 'main' | 'bypass';
  type: 'terminal' | 'stop' | 'fuel';
  waitingPassengers: number;
}

export interface RouteSpec {
  id: RouteId;
  name: string;
  highwayCode: string;
  origin: string;
  destination: string;
  distanceKm: number;
  baseReward: number;
  startT: number;
  biome: 'expressway' | 'village_farms' | 'coastal_ghat' | 'grand_loop';
  description: string;
  isLoop: boolean;
  stops: RouteStop[];
}

export interface GarageUpgrades {
  engineLevel: number; // 1..3
  brakeLevel: number; // 1..3
  tankLevel: number; // 1..3
}

export interface PlayerProgress {
  money: number;
  totalKm: number;
  totalPassengers: number;
  tripsCompleted: number;
  completedRoutes: RouteId[];
  completedDJEvents: string[];
  unlockedBuses: BusId[];
  selectedCorporation: BusCorporation;
  selectedBus: BusId;
  selectedVehicleType: ActiveVehicleType;
  selectedWorldMode: WorldModeId;
  selectedRoute: RouteId;
  upgrades: Record<BusId, GarageUpgrades>;
  tractorCustomization: TractorCustomization;
  djLighting: DJLightingSettings;
  steerStyle: SteerControlStyle;
  gearMode: GearMode;
  graphicsQuality: GraphicsQuality;
  fpsLimit: 30 | 60;
  volume: number; // 0..1
  muted: boolean;
}

export interface WorldMapData {
  mode: WorldModeId;
  mainPath: { x: number; z: number }[];
  bypassPath: { x: number; z: number }[];
  roadEdges?: {
    id: string;
    roadClass: 'NH' | 'SH' | 'MDR' | 'VR';
    points: { x: number; z: number }[];
  }[];
  stops: {
    id: string;
    name: string;
    type: 'terminal' | 'stop' | 'fuel' | 'settlement' | 'event';
    kind?: SettlementKind;
    x: number;
    z: number;
  }[];
  gpsRoutePoints?: { x: number; z: number }[];
}

export interface TelemetryState {
  vehicleType: ActiveVehicleType;
  worldMode: WorldModeId;
  speedKmh: number;
  rpmRatio: number; // 0..1
  gearLabel: string; // 'R', 'N', 'D1'..'D6', '1'..'6'
  steeringAngle: number; // -1..1
  fuelPercent: number; // 0..100
  handbrakeOn: boolean;
  trailerAttached: boolean;
  trailerAngleDeg: number;
  generatorOn: boolean;
  convoyDetached: boolean;
  convoyHitchAngleDeg: number;
  passengersOnBoard: number;
  maxCapacity: number;
  currentRegion: string;
  currentRoadName: string;
  headlightsOn: boolean;
  leftIndicator: boolean;
  rightIndicator: boolean;
  hazardOn: boolean;
  wipersOn: boolean;
  doorsOpen: boolean;
  atStop: RouteStop | null;
  atFuelStation: boolean;
  nextStop: RouteStop | null;
  distanceToNextStopM: number;
  gpsDestinationName: string | null;
  gpsDistanceM: number;
  distanceRemainingKm: number;
  routeProgress: number; // 0..1
  tripEarnings: number;
  tripPassengersServed: number;
  tripDistanceKm: number;
  safetyScore: number; // 0..100
  penaltiesCount: number;
  busPosX: number;
  busPosZ: number;
  busYaw: number;
  collectedStopIds: string[];
  activeDJMission: ActiveDJMissionState | null;
  statusBanner: string | null;
  damageFlash: number; // 0..1
  activeStreamTiles: number;
}

export interface TripSummary {
  routeId: RouteId;
  routeName: string;
  busName: string;
  distanceKm: number;
  passengersServed: number;
  fareEarned: number;
  completionBonus: number;
  safetyBonus: number;
  safetyScore: number;
  penaltiesCount: number;
  totalEarned: number;
}
