import {
  BusCorporation,
  BusId,
  BusSpec,
  DJLightingSettings,
  GarageUpgrades,
  GraphicsQuality,
  PlayerProgress,
  RouteId,
  RouteSpec,
} from '../types/game';
import { DEFAULT_TRACTOR_CUSTOMIZATION } from './bagalkotData';

export interface CorporationInfo {
  id: BusCorporation;
  shortName: string;
  fullName: string;
  kannadaName: string;
  badgeColor: string;
  buses: BusId[];
}

export const CORPORATION_ORDER: BusCorporation[] = ['KSRTC', 'NWKRTC', 'KKRTC', 'BMTC'];

export const CORPORATION_META: Record<BusCorporation, CorporationInfo> = {
  KSRTC: {
    id: 'KSRTC',
    shortName: 'KSRTC',
    fullName: 'Karnataka State Road Transport Corp',
    kannadaName: 'ಕರ್ನಾಟಕ ರಾಜ್ಯ ರಸ್ತೆ ಸಾರಿಗೆ ನಿಗಮ',
    badgeColor: '#dc2626',
    buses: ['ksrtc_rajahamsa', 'ksrtc_airavat_volvo', 'ksrtc_ordinary'],
  },
  NWKRTC: {
    id: 'NWKRTC',
    shortName: 'NWKRTC',
    fullName: 'North Western Karnataka Road Transport',
    kannadaName: 'ವಾಯವ್ಯ ಕರ್ನಾಟಕ ರಸ್ತೆ ಸಾರಿಗೆ',
    badgeColor: '#ea580c',
    buses: ['nwkrtc_express', 'nwkrtc_ordinary'],
  },
  KKRTC: {
    id: 'KKRTC',
    shortName: 'KKRTC',
    fullName: 'Kalyana Karnataka Road Transport Corp',
    kannadaName: 'ಕಲ್ಯಾಣ ಕರ್ನಾಟಕ ರಸ್ತೆ ಸಾರಿಗೆ',
    badgeColor: '#0d9488',
    buses: ['kkrtc_express', 'kkrtc_ordinary'],
  },
  BMTC: {
    id: 'BMTC',
    shortName: 'BMTC',
    fullName: 'Bengaluru Metropolitan Transport Corp',
    kannadaName: 'ಬೆಂಗಳೂರು ಮಹಾನಗರ ಸಾರಿಗೆ ಸಂಸ್ಥೆ',
    badgeColor: '#2563eb',
    buses: ['bmtc_city', 'bmtc_volvo'],
  },
};

export const ALL_BUS_IDS: BusId[] = [
  'ksrtc_rajahamsa',
  'ksrtc_airavat_volvo',
  'ksrtc_ordinary',
  'nwkrtc_express',
  'nwkrtc_ordinary',
  'kkrtc_express',
  'kkrtc_ordinary',
  'bmtc_city',
  'bmtc_volvo',
];

export const ALL_ROUTE_IDS: RouteId[] = [
  'bengaluru_mysuru',
  'mysuru_hassan',
  'bengaluru_bmtc',
  'hubballi_belagavi',
  'kalaburagi_bidar',
  'mangaluru_udupi',
  'free_roam',
];

export const BUS_SPECS: Record<BusId, BusSpec> = {
  ksrtc_rajahamsa: {
    id: 'ksrtc_rajahamsa',
    corporation: 'KSRTC',
    category: 'KSRTC Semi-Luxury',
    name: 'KSRTC Rajahamsa',
    subtitle: 'Executive Deluxe Intercity Coach',
    kannadaLabel: 'ರಾಜಹಂಸ ಎಕ್ಸಿಕ್ಯೂಟಿವ್ · ಬೆಂಗಳೂರು',
    bodyStyle: 'express',
    engineProfile: 'express_diesel',
    engineLabel: 'BS6 Turbo Highway Diesel',
    plateNumber: 'KA-01 F-6420',
    hasAcPod: false,
    multiAxle: false,
    tintedGlass: true,
    price: 0,
    maxSpeedKmh: 102,
    acceleration: 15.2,
    brakePower: 28,
    handling: 1.06,
    capacity: 40,
    fuelTankLiters: 260,
    primaryColor: '#b91c1c',
    secondaryColor: '#f8fafc',
    accentColor: '#eab308',
    length: 11.8,
    width: 2.55,
    height: 3.42,
    fareMultiplier: 1.35,
  },
  ksrtc_airavat_volvo: {
    id: 'ksrtc_airavat_volvo',
    corporation: 'KSRTC',
    category: 'KSRTC Volvo AC',
    name: 'KSRTC Airavat Volvo',
    subtitle: 'Volvo B11R Multi-Axle Club Class',
    kannadaLabel: 'ಐರಾವತ ಕ್ಲಬ್ ಕ್ಲಾಸ್ · ವೋಲ್ವೋ ಎಸಿ',
    bodyStyle: 'volvo_coach',
    engineProfile: 'volvo_coach',
    engineLabel: 'Volvo D11 6-Cyl Turbo',
    plateNumber: 'KA-01 F-9911',
    hasAcPod: true,
    multiAxle: true,
    tintedGlass: true,
    price: 0,
    maxSpeedKmh: 118,
    acceleration: 17.5,
    brakePower: 32,
    handling: 1.08,
    capacity: 52,
    fuelTankLiters: 340,
    primaryColor: '#f1f5f9',
    secondaryColor: '#1e3a8a',
    accentColor: '#38bdf8',
    length: 13.2,
    width: 2.6,
    height: 3.65,
    fareMultiplier: 1.65,
  },
  ksrtc_ordinary: {
    id: 'ksrtc_ordinary',
    corporation: 'KSRTC',
    category: 'KSRTC Ordinary',
    name: 'KSRTC Ordinary bus',
    subtitle: 'Red & Cream Karnataka Sarige',
    kannadaLabel: 'ಕರ್ನಾಟಕ ಸಾರಿಗೆ · ಕೆಂಪು ಬಸ್',
    bodyStyle: 'ordinary',
    engineProfile: 'ordinary_diesel',
    engineLabel: 'Heavy Front Diesel 5.7L',
    plateNumber: 'KA-01 F-4286',
    hasAcPod: false,
    multiAxle: false,
    tintedGlass: false,
    price: 0,
    maxSpeedKmh: 86,
    acceleration: 13.0,
    brakePower: 24,
    handling: 1.02,
    capacity: 50,
    fuelTankLiters: 220,
    primaryColor: '#c81e1e',
    secondaryColor: '#f8f5ec',
    accentColor: '#eab308',
    length: 11.2,
    width: 2.55,
    height: 3.35,
    fareMultiplier: 1.0,
  },
  nwkrtc_express: {
    id: 'nwkrtc_express',
    corporation: 'NWKRTC',
    category: 'NWKRTC Express',
    name: 'NWKRTC Express bus',
    subtitle: 'Hubballi — Belagavi Non-Stop Express',
    kannadaLabel: 'ವಾಯವ್ಯ ಕರ್ನಾಟಕ ಎಕ್ಸ್‌ಪ್ರೆಸ್',
    bodyStyle: 'express',
    engineProfile: 'express_diesel',
    engineLabel: 'Intercooled Turbo Diesel',
    plateNumber: 'KA-25 F-3108',
    hasAcPod: false,
    multiAxle: false,
    tintedGlass: false,
    price: 0,
    maxSpeedKmh: 96,
    acceleration: 14.4,
    brakePower: 26.5,
    handling: 1.05,
    capacity: 46,
    fuelTankLiters: 240,
    primaryColor: '#991b1b',
    secondaryColor: '#fef3c7',
    accentColor: '#f97316',
    length: 11.5,
    width: 2.55,
    height: 3.38,
    fareMultiplier: 1.2,
  },
  nwkrtc_ordinary: {
    id: 'nwkrtc_ordinary',
    corporation: 'NWKRTC',
    category: 'NWKRTC Ordinary',
    name: 'NWKRTC Ordinary bus',
    subtitle: 'Dharwad — Gokak District Ordinary',
    kannadaLabel: 'ವಾಯವ್ಯ ಗ್ರಾಮೀಣ ಸಾರಿಗೆ',
    bodyStyle: 'ordinary',
    engineProfile: 'ordinary_diesel',
    engineLabel: 'Ashok Leyland Hino Diesel',
    plateNumber: 'KA-22 F-1845',
    hasAcPod: false,
    multiAxle: false,
    tintedGlass: false,
    price: 0,
    maxSpeedKmh: 82,
    acceleration: 12.2,
    brakePower: 23,
    handling: 1.1,
    capacity: 54,
    fuelTankLiters: 205,
    primaryColor: '#c2410c',
    secondaryColor: '#fffbeb',
    accentColor: '#facc15',
    length: 10.8,
    width: 2.5,
    height: 3.28,
    fareMultiplier: 1.05,
  },
  kkrtc_express: {
    id: 'kkrtc_express',
    corporation: 'KKRTC',
    category: 'KKRTC Express',
    name: 'KKRTC Express bus',
    subtitle: 'Kalaburagi — Ballari Kalyana Ratha',
    kannadaLabel: 'ಕಲ್ಯಾಣ ಕರ್ನಾಟಕ ಎಕ್ಸ್‌ಪ್ರೆಸ್',
    bodyStyle: 'express',
    engineProfile: 'express_diesel',
    engineLabel: 'CRDi Highway Diesel',
    plateNumber: 'KA-32 F-5529',
    hasAcPod: false,
    multiAxle: false,
    tintedGlass: false,
    price: 0,
    maxSpeedKmh: 95,
    acceleration: 14.2,
    brakePower: 26,
    handling: 1.05,
    capacity: 45,
    fuelTankLiters: 245,
    primaryColor: '#0f766e',
    secondaryColor: '#f8fafc',
    accentColor: '#f59e0b',
    length: 11.4,
    width: 2.55,
    height: 3.38,
    fareMultiplier: 1.22,
  },
  kkrtc_ordinary: {
    id: 'kkrtc_ordinary',
    corporation: 'KKRTC',
    category: 'KKRTC Ordinary',
    name: 'KKRTC Ordinary bus',
    subtitle: 'Raichur — Bidar Regional Sarige',
    kannadaLabel: 'ಕಲ್ಯಾಣ ಕರ್ನಾಟಕ ಸಾಮಾನ್ಯ ಸಾರಿಗೆ',
    bodyStyle: 'ordinary',
    engineProfile: 'ordinary_diesel',
    engineLabel: 'Tata Cummins 5.9L Diesel',
    plateNumber: 'KA-36 F-2091',
    hasAcPod: false,
    multiAxle: false,
    tintedGlass: false,
    price: 0,
    maxSpeedKmh: 84,
    acceleration: 12.5,
    brakePower: 23.5,
    handling: 1.08,
    capacity: 52,
    fuelTankLiters: 210,
    primaryColor: '#881337',
    secondaryColor: '#fef3c7',
    accentColor: '#fb923c',
    length: 10.9,
    width: 2.52,
    height: 3.3,
    fareMultiplier: 1.05,
  },
  bmtc_city: {
    id: 'bmtc_city',
    corporation: 'BMTC',
    category: 'BMTC Metro City',
    name: 'BMTC City bus',
    subtitle: 'Bengaluru Metro Low-Entry Non-AC',
    kannadaLabel: 'ಬೆಂಗಳೂರು ಮಹಾನಗರ ಸಾರಿಗೆ · ಸಿಟಿ ಬಸ್',
    bodyStyle: 'city_bus',
    engineProfile: 'city_diesel',
    engineLabel: 'City Torque Rear Diesel',
    plateNumber: 'KA-57 F-1142',
    hasAcPod: false,
    multiAxle: false,
    tintedGlass: false,
    price: 0,
    maxSpeedKmh: 78,
    acceleration: 15.8,
    brakePower: 29,
    handling: 1.18,
    capacity: 56,
    fuelTankLiters: 190,
    primaryColor: '#0284c7',
    secondaryColor: '#f8fafc',
    accentColor: '#facc15',
    length: 10.5,
    width: 2.52,
    height: 3.18,
    fareMultiplier: 1.1,
  },
  bmtc_volvo: {
    id: 'bmtc_volvo',
    corporation: 'BMTC',
    category: 'BMTC Vajra AC',
    name: 'BMTC Volvo-style city bus',
    subtitle: 'Vajra / Vayu Vajra Low-Floor AC Coach',
    kannadaLabel: 'ಬಿಎಂಟಿಸಿ ವಜ್ರ ವೋಲ್ವೋ ಎಸಿ · ಬೆಂಗಳೂರು',
    bodyStyle: 'volvo_city',
    engineProfile: 'volvo_city',
    engineLabel: 'Volvo 8400 Automatic AC',
    plateNumber: 'KA-57 F-8804',
    hasAcPod: true,
    multiAxle: false,
    tintedGlass: true,
    price: 0,
    maxSpeedKmh: 98,
    acceleration: 16.4,
    brakePower: 31,
    handling: 1.14,
    capacity: 48,
    fuelTankLiters: 250,
    primaryColor: '#1d4ed8',
    secondaryColor: '#e0f2fe',
    accentColor: '#38bdf8',
    length: 12.0,
    width: 2.58,
    height: 3.36,
    fareMultiplier: 1.5,
  },
};

export const ROUTE_SPECS: Record<RouteId, RouteSpec> = {
  bengaluru_mysuru: {
    id: 'bengaluru_mysuru',
    name: 'Bengaluru to Mysuru',
    highwayCode: 'NH-275',
    origin: 'Bengaluru Majestic',
    destination: 'Mysuru Palace CBS',
    distanceKm: 142,
    baseReward: 850,
    startT: 0.02,
    biome: 'expressway',
    description:
      'Drive from Bengaluru City skyscrapers onto the Mysuru Highway past Bidadi, Ramanagara hills, and Kamat Upachar.',
    isLoop: false,
    stops: [
      { id: 'bm_1', name: 'Bengaluru Majestic', kannadaName: 'ಬೆಂಗಳೂರು ಮೆಜೆಸ್ಟಿಕ್', t: 0.04, type: 'terminal', waitingPassengers: 14 },
      { id: 'bm_2', name: 'Bidadi Stand', kannadaName: 'ಬಿಡದಿ', t: 0.16, type: 'stop', waitingPassengers: 9 },
      { id: 'bm_fuel', name: 'Ramanagara IndianOil', kannadaName: 'ರಾಮನಗರ ಬಂಕ್', t: 0.24, type: 'fuel', waitingPassengers: 0 },
      { id: 'bm_3', name: 'Mysuru Palace CBS', kannadaName: 'ಮೈಸೂರು ಅರಮನೆ', t: 0.34, type: 'terminal', waitingPassengers: 8 },
    ],
  },
  mysuru_hassan: {
    id: 'mysuru_hassan',
    name: 'Mysuru to Hassan',
    highwayCode: 'NH-75',
    origin: 'Mysuru Ring Stand',
    destination: 'Hassan Bus Stand',
    distanceKm: 118,
    baseReward: 950,
    startT: 0.34,
    biome: 'village_farms',
    description:
      'Explore Karnataka village roads lined with terracotta homes, lush paddy & coconut farms, and highway restaurants.',
    isLoop: false,
    stops: [
      { id: 'mh_1', name: 'Mysuru Ring Stand', kannadaName: 'ಮೈಸೂರು ಹೊರವಲಯ', t: 0.36, type: 'terminal', waitingPassengers: 11 },
      { id: 'mh_2', name: 'Channarayapatna Stand', kannadaName: 'ಚನ್ನರಾಯಪಟ್ಟಣ', t: 0.44, type: 'stop', waitingPassengers: 10 },
      { id: 'mh_fuel', name: 'Yediyur Highway Bunk', kannadaName: 'ಯಡಿಯೂರು ಬಂಕ್', t: 0.50, type: 'fuel', waitingPassengers: 0 },
      { id: 'mh_3', name: 'Hassan Bus Stand', kannadaName: 'ಹಾಸನ ಬಸ್ ನಿಲ್ದಾಣ', t: 0.56, type: 'terminal', waitingPassengers: 9 },
    ],
  },
  bengaluru_bmtc: {
    id: 'bengaluru_bmtc',
    name: 'Bengaluru City BMTC Route',
    highwayCode: 'BMTC-500D',
    origin: 'Yeshwanthpur TTMC',
    destination: 'Silk Board / Electronic City',
    distanceKm: 44,
    baseReward: 780,
    startT: 0.94,
    biome: 'expressway',
    description:
      'High-frequency Bengaluru metro city route through Yeshwanthpur, Majestic, MG Road traffic signals, and Silk Board.',
    isLoop: false,
    stops: [
      { id: 'bb_1', name: 'Yeshwanthpur TTMC', kannadaName: 'ಯಶವಂತಪುರ', t: 0.96, type: 'terminal', waitingPassengers: 16 },
      { id: 'bb_2', name: 'Majestic BMTC Bay', kannadaName: 'ಮೆಜೆಸ್ಟಿಕ್ ಬಿಎಂಟಿಸಿ', t: 0.04, type: 'stop', waitingPassengers: 15 },
      { id: 'bb_3', name: 'MG Road / Trinity', kannadaName: 'ಎಂಜಿ ರೋಡ್', t: 0.11, type: 'stop', waitingPassengers: 12 },
      { id: 'bb_fuel', name: 'Koramangala Depot Bunk', kannadaName: 'ಕೋರಮಂಗಲ ಬಂಕ್', t: 0.16, type: 'fuel', waitingPassengers: 0 },
      { id: 'bb_4', name: 'Silk Board E-City', kannadaName: 'ಸಿಲ್ಕ್ ಬೋರ್ಡ್', t: 0.22, type: 'terminal', waitingPassengers: 10 },
    ],
  },
  hubballi_belagavi: {
    id: 'hubballi_belagavi',
    name: 'Hubballi to Belagavi',
    highwayCode: 'NH-48',
    origin: 'Hubballi CBT',
    destination: 'Belagavi Central CBS',
    distanceKm: 104,
    baseReward: 980,
    startT: 0.28,
    biome: 'village_farms',
    description:
      'North-Western Karnataka NWKRTC express corridor linking Hubballi CBT, Dharwad hills, Kittur, and Belagavi CBS.',
    isLoop: false,
    stops: [
      { id: 'hb_1', name: 'Hubballi CBT', kannadaName: 'ಹುಬ್ಬಳ್ಳಿ ಸಿಬಿಟಿ', t: 0.30, type: 'terminal', waitingPassengers: 13 },
      { id: 'hb_2', name: 'Dharwad Jubilee', kannadaName: 'ಧಾರವಾಡ', t: 0.38, type: 'stop', waitingPassengers: 11 },
      { id: 'hb_fuel', name: 'Kittur Highway Bunk', kannadaName: 'ಕಿತ್ತೂರು ಬಂಕ್', t: 0.46, type: 'fuel', waitingPassengers: 0 },
      { id: 'hb_3', name: 'Belagavi Central CBS', kannadaName: 'ಬೆಳಗಾವಿ ಸಿಬಿಎಸ್', t: 0.54, type: 'terminal', waitingPassengers: 10 },
    ],
  },
  kalaburagi_bidar: {
    id: 'kalaburagi_bidar',
    name: 'Kalaburagi to Bidar',
    highwayCode: 'NH-50',
    origin: 'Kalaburagi Central',
    destination: 'Bidar Fort CBS',
    distanceKm: 122,
    baseReward: 1040,
    startT: 0.14,
    biome: 'village_farms',
    description:
      'Kalyana Karnataka KKRTC run through open farm plains, Humnabad highway towns, and historic Bidar Fort terminal.',
    isLoop: false,
    stops: [
      { id: 'kb_1', name: 'Kalaburagi Central', kannadaName: 'ಕಲಬುರಗಿ ಕೇಂದ್ರ', t: 0.16, type: 'terminal', waitingPassengers: 13 },
      { id: 'kb_2', name: 'Humnabad Stand', kannadaName: 'ಹುಮ್ನಾಬಾದ್', t: 0.26, type: 'stop', waitingPassengers: 10 },
      { id: 'kb_fuel', name: 'Basavakalyan Bunk', kannadaName: 'ಬಸವಕಲ್ಯಾಣ ಬಂಕ್', t: 0.33, type: 'fuel', waitingPassengers: 0 },
      { id: 'kb_3', name: 'Bidar Fort CBS', kannadaName: 'ಬೀದರ್ ಕೋಟೆ ಸಿಬಿಎಸ್', t: 0.42, type: 'terminal', waitingPassengers: 9 },
    ],
  },
  mangaluru_udupi: {
    id: 'mangaluru_udupi',
    name: 'Mangaluru to Udupi',
    highwayCode: 'NH-66',
    origin: 'Sakleshpur / Mangaluru Gate',
    destination: 'Udupi Sri Krishna CBS',
    distanceKm: 136,
    baseReward: 1220,
    startT: 0.56,
    biome: 'coastal_ghat',
    description:
      'Descend misty Western Ghats mountain roads, cross coastal river bridges, and cruise palm-lined Mangaluru to Udupi highway.',
    isLoop: false,
    stops: [
      { id: 'mu_1', name: 'Sakleshpur Ghat Gate', kannadaName: 'ಸಕಲೇಶಪುರ ಘಾಟ್', t: 0.58, type: 'terminal', waitingPassengers: 12 },
      { id: 'mu_2', name: 'Surathkal Coast Stop', kannadaName: 'ಸುರತ್ಕಲ್ ಕರಾವಳಿ', t: 0.72, type: 'stop', waitingPassengers: 10 },
      { id: 'mu_fuel', name: 'Mulki Highway Bunk', kannadaName: 'ಮುಲ್ಕಿ ಬಂಕ್', t: 0.81, type: 'fuel', waitingPassengers: 0 },
      { id: 'mu_3', name: 'Udupi Sri Krishna CBS', kannadaName: 'ಉಡುಪಿ ಶ್ರೀ ಕೃಷ್ಣ', t: 0.91, type: 'terminal', waitingPassengers: 11 },
    ],
  },
  free_roam: {
    id: 'free_roam',
    name: 'Open-World Karnataka (Free Roam)',
    highwayCode: 'KA-OPEN',
    origin: 'Bengaluru City',
    destination: 'All 5 Karnataka Regions',
    distanceKm: 999,
    baseReward: 0,
    startT: 0.02,
    biome: 'grand_loop',
    description:
      'Connected open-world map linking Bengaluru City, Mysuru Highway, Hassan Villages, Western Ghats Mountains, Mangaluru Coast, and Bypass.',
    isLoop: true,
    stops: [
      { id: 'fr_1', name: 'Bengaluru Majestic', kannadaName: 'ಬೆಂಗಳೂರು', t: 0.04, type: 'stop', waitingPassengers: 12 },
      { id: 'fr_fuel1', name: 'Ramanagara Bunk', kannadaName: 'ರಾಮನಗರ ಬಂಕ್', t: 0.24, type: 'fuel', waitingPassengers: 0 },
      { id: 'fr_2', name: 'Mysuru Palace CBS', kannadaName: 'ಮೈಸೂರು', t: 0.34, type: 'stop', waitingPassengers: 11 },
      { id: 'fr_3', name: 'Hassan Village Stand', kannadaName: 'ಹಾಸನ ಹಳ್ಳಿ', t: 0.46, type: 'stop', waitingPassengers: 10 },
      { id: 'fr_fuel2', name: 'Yediyur Highway Bunk', kannadaName: 'ಯಡಿಯೂರು ಬಂಕ್', t: 0.52, type: 'fuel', waitingPassengers: 0 },
      { id: 'fr_4', name: 'Shiradi Ghat Stand', kannadaName: 'ಶಿರಾಡಿ ಘಾಟ್', t: 0.65, type: 'stop', waitingPassengers: 9 },
      { id: 'fr_fuel3', name: 'Mangaluru Coastal Bunk', kannadaName: 'ಮಂಗಳೂರು ಬಂಕ್', t: 0.81, type: 'fuel', waitingPassengers: 0 },
      { id: 'fr_5', name: 'Mangaluru — Udupi CBS', kannadaName: 'ಮಂಗಳೂರು - ಉಡುಪಿ', t: 0.91, type: 'stop', waitingPassengers: 12 },
    ],
  },
};

const STORAGE_KEY = 'karnataka_bus_sim_progress_v3';

function createDefaultUpgrades(): Record<BusId, GarageUpgrades> {
  const rec = {} as Record<BusId, GarageUpgrades>;
  ALL_BUS_IDS.forEach((id) => {
    rec[id] = { engineLevel: 1, brakeLevel: 1, tankLevel: 1 };
  });
  return rec;
}

export const DEFAULT_DJ_LIGHTING: DJLightingSettings = {
  enabled: true,
  mode: 'party',
  primaryColor: '#ff2e93',
  secondaryColor: '#00e5ff',
  brightness: 1.0,
  speed: 1.0,
  smokeEnabled: true,
  reduceFlashing: false,
};

export const DEFAULT_PROGRESS: PlayerProgress = {
  money: 1200,
  totalKm: 0,
  totalPassengers: 0,
  tripsCompleted: 0,
  completedRoutes: [],
  completedDJEvents: [],
  unlockedBuses: [...ALL_BUS_IDS],
  selectedCorporation: 'KSRTC',
  selectedBus: 'ksrtc_ordinary',
  selectedVehicleType: 'bus',
  selectedWorldMode: 'bagalkot_district',
  selectedRoute: 'bengaluru_mysuru',
  upgrades: createDefaultUpgrades(),
  tractorCustomization: { ...DEFAULT_TRACTOR_CUSTOMIZATION },
  djLighting: { ...DEFAULT_DJ_LIGHTING },
  steerStyle: 'wheel',
  gearMode: 'auto',
  graphicsQuality: 'high',
  fpsLimit: 60,
  volume: 0.75,
  muted: false,
};

function migrateBusId(rawId: unknown): BusId {
  if (typeof rawId !== 'string') return 'ksrtc_ordinary';
  if ((ALL_BUS_IDS as string[]).includes(rawId)) return rawId as BusId;
  if (rawId === 'ksrtc_sarige') return 'ksrtc_ordinary';
  if (rawId === 'airavat_volvo') return 'ksrtc_airavat_volvo';
  if (rawId === 'karnataka_ordinary') return 'nwkrtc_ordinary';
  return 'ksrtc_ordinary';
}

function migrateRouteId(rawId: unknown): RouteId {
  if (typeof rawId !== 'string') return 'bengaluru_mysuru';
  if ((ALL_ROUTE_IDS as string[]).includes(rawId)) return rawId as RouteId;
  if (rawId === 'hassan_highway') return 'mysuru_hassan';
  if (rawId === 'mangaluru_coastal') return 'mangaluru_udupi';
  return 'bengaluru_mysuru';
}

function validateQuality(raw: unknown): GraphicsQuality {
  if (
    raw === 'low' ||
    raw === 'medium' ||
    raw === 'high' ||
    raw === 'ultra' ||
    raw === 'extreme'
  ) {
    return raw;
  }
  return 'high';
}

export function loadProgress(): PlayerProgress {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem('karnataka_bus_sim_progress_v2') ||
      localStorage.getItem('karnataka_bus_sim_progress_v1');
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const defaultUpgrades = createDefaultUpgrades();
    const mergedUpgrades: Record<BusId, GarageUpgrades> = { ...defaultUpgrades };
    if (parsed.upgrades) {
      ALL_BUS_IDS.forEach((id) => {
        if (parsed.upgrades && parsed.upgrades[id]) {
          mergedUpgrades[id] = parsed.upgrades[id];
        }
      });
    }
    const selectedBus = migrateBusId(parsed.selectedBus);
    const completedRoutes = Array.isArray(parsed.completedRoutes)
      ? Array.from(new Set(parsed.completedRoutes.map((r) => migrateRouteId(r))))
      : [];

    const completedDJEvents = Array.isArray(parsed.completedDJEvents)
      ? Array.from(new Set(parsed.completedDJEvents.filter((x): x is string => typeof x === 'string')))
      : [];

    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      selectedBus,
      selectedCorporation: BUS_SPECS[selectedBus].corporation,
      selectedVehicleType:
        parsed.selectedVehicleType === 'dj_convoy'
          ? 'dj_convoy'
          : parsed.selectedVehicleType === 'dj_tractor'
            ? 'dj_tractor'
            : 'bus',
      selectedWorldMode:
        parsed.selectedWorldMode === 'karnataka_routes' ? 'karnataka_routes' : 'bagalkot_district',
      selectedRoute: migrateRouteId(parsed.selectedRoute),
      completedRoutes,
      completedDJEvents,
      unlockedBuses: [...ALL_BUS_IDS],
      upgrades: mergedUpgrades,
      tractorCustomization: {
        ...DEFAULT_TRACTOR_CUSTOMIZATION,
        ...(parsed.tractorCustomization || {}),
      },
      djLighting: {
        ...DEFAULT_DJ_LIGHTING,
        ...(parsed.djLighting || {}),
      },
      graphicsQuality: validateQuality(parsed.graphicsQuality),
      fpsLimit: parsed.fpsLimit === 30 ? 30 : 60,
      volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.75,
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota failures
  }
}
