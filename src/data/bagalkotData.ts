import {
  BagalkotRoadEdge,
  BagalkotSettlement,
  DJEventMission,
  TractorCustomization,
} from '../types/game';

// Geographic projection centered near Bagalkot (16.165°N, 75.662°E)
// 1 world meter ≈ 22 real-world meters -> Full Bagalkot District spans ~5,200m x 3,200m
const ORIGIN_LAT = 16.165;
const ORIGIN_LON = 75.662;
const WORLD_SCALE = 1 / 22;

export function projectBagalkotLatLon(lat: number, lon: number): { x: number; z: number } {
  const metersEast = (lon - ORIGIN_LON) * Math.cos((ORIGIN_LAT * Math.PI) / 180) * 111320;
  const metersNorth = (lat - ORIGIN_LAT) * 110660;
  return {
    x: Number((metersEast * WORLD_SCALE).toFixed(1)),
    z: Number((-metersNorth * WORLD_SCALE).toFixed(1)),
  };
}

function makeSettlement(
  id: string,
  name: string,
  kannadaName: string,
  taluk: string,
  kind: BagalkotSettlement['kind'],
  lat: number,
  lon: number,
  roadCode: string,
  hasBusStand: boolean,
  hasFuelStation: boolean,
  hasTemple: boolean,
  landmarkLabel: string,
  populationLabel: string
): BagalkotSettlement {
  const { x, z } = projectBagalkotLatLon(lat, lon);
  return {
    id,
    name,
    kannadaName,
    taluk,
    kind,
    lat,
    lon,
    x,
    z,
    roadCode,
    hasBusStand,
    hasFuelStation,
    hasTemple,
    landmarkLabel,
    populationLabel,
  };
}

// Verified towns, heritage sites & villages across Bagalkot District, Karnataka
export const BAGALKOT_SETTLEMENTS: BagalkotSettlement[] = [
  makeSettlement(
    'bagalkot',
    'Bagalkot City',
    'ಬಾಗಲಕೋಟೆ',
    'Bagalkot',
    'city',
    16.1745,
    75.6615,
    'NH-52 / SH-20',
    true,
    true,
    true,
    'Bagalkot Central Bus Stand & Ghataprabha Backwaters',
    'District HQ · 112k'
  ),
  makeSettlement(
    'navanagar',
    'Navanagar',
    'ನವನಗರ',
    'Bagalkot',
    'town',
    16.185,
    75.698,
    'SH-20',
    true,
    true,
    false,
    'District Administrative Complex & Sector Markets',
    'Planned Township'
  ),
  makeSettlement(
    'gaddankeri',
    'Gaddankeri Cross',
    'ಗದ್ದನಕೇರಿ',
    'Bagalkot',
    'village',
    16.189,
    75.619,
    'NH-52 / NH-367',
    true,
    true,
    false,
    'NH Junction, Highway Dhabas & Weighbridge',
    'Highway Village'
  ),
  makeSettlement(
    'bilgi',
    'Bilgi (Bilagi)',
    'ಬೀಳಗಿ',
    'Bilgi',
    'town',
    16.3455,
    75.6195,
    'NH-52',
    true,
    true,
    true,
    'Bilgi Taluk Bus Stand & Siddheshwara Hill',
    'Taluk HQ · 18k'
  ),
  makeSettlement(
    'kaladgi',
    'Kaladgi',
    'ಕಲಾದಗಿ',
    'Bagalkot',
    'village',
    16.2085,
    75.4985,
    'NH-367 / SH-20',
    true,
    false,
    true,
    'Pomegranate Orchards & Historic Limestone Belt',
    'Rural Town · 12k'
  ),
  makeSettlement(
    'lokapur',
    'Lokapur',
    'ಲೋಕಾಪುರ',
    'Mudhol',
    'town',
    16.162,
    75.367,
    'NH-367',
    true,
    true,
    true,
    'Lokeshwara Temple, Highway Truck Stop & Limestone Kilns',
    'Highway Town · 19k'
  ),
  makeSettlement(
    'mudhol',
    'Mudhol',
    'ಮುಧೋಳ',
    'Mudhol',
    'town',
    16.331,
    75.284,
    'SH-20',
    true,
    true,
    true,
    'Mudhol Bus Stand, Sugar Factory & Ghataprabha Bridge',
    'Taluk HQ · 52k'
  ),
  makeSettlement(
    'shirol',
    'Shirol',
    'ಶಿರೋಳ',
    'Mudhol',
    'village',
    16.392,
    75.206,
    'SH-20',
    true,
    false,
    true,
    'Sugarcane Fields & Ghataprabha Canal Farms',
    'Agrarian Village'
  ),
  makeSettlement(
    'mahalingpur',
    'Mahalingpur',
    'ಮಹಾಲಿಂಗಪುರ',
    'Rabkavi-Banhatti',
    'town',
    16.387,
    75.1205,
    'SH-55 / SH-20',
    true,
    true,
    true,
    'Mahalingeshwara Matha & Jaggery Market',
    'Commercial Town · 38k'
  ),
  makeSettlement(
    'rabkavi_banhatti',
    'Rabkavi-Banhatti',
    'ರಬಕವಿ-ಬನಹಟ್ಟಿ',
    'Rabkavi-Banhatti',
    'town',
    16.473,
    75.1145,
    'SH-55',
    true,
    true,
    true,
    'Powerloom Textile Hub & Banhatti Market',
    'Taluk HQ · 77k'
  ),
  makeSettlement(
    'terdal',
    'Terdal',
    'ತೇರದಾಳ',
    'Rabkavi-Banhatti',
    'town',
    16.495,
    75.048,
    'SH-53',
    true,
    false,
    true,
    'Prabhudeva Temple, Sugarcane Belt & Krishna Canal',
    'Heritage Town · 26k'
  ),
  makeSettlement(
    'jamkhandi',
    'Jamkhandi',
    'ಜಮಖಂಡಿ',
    'Jamkhandi',
    'town',
    16.506,
    75.291,
    'SH-34 / SH-55',
    true,
    true,
    true,
    'Ramateertha Temple, Royal Palace Grounds & Sugar Farms',
    'Taluk HQ · 69k'
  ),
  makeSettlement(
    'savalagi',
    'Savalagi',
    'ಸಾವಳಗಿ',
    'Jamkhandi',
    'village',
    16.559,
    75.425,
    'MDR-Jamkhandi',
    true,
    false,
    true,
    'Shivalinga Shrine, Maize & Black Soil Farms',
    'Village · 11k'
  ),
  makeSettlement(
    'kerur',
    'Kerur',
    'ಕೆರೂರ',
    'Badami',
    'town',
    16.017,
    75.556,
    'NH-367',
    true,
    true,
    true,
    'Kerur Fort Tank & Sandstone Foothills',
    'Town · 21k'
  ),
  makeSettlement(
    'badami',
    'Badami',
    'ಬಾದಾಮಿ',
    'Badami',
    'heritage',
    15.915,
    75.677,
    'NH-367 / SH-14',
    true,
    true,
    true,
    'Badami Cave Temples, Red Sandstone Cliffs & Agastya Lake',
    'UNESCO / ASI · 31k'
  ),
  makeSettlement(
    'guledagudda',
    'Guledagudda',
    'ಗುಳೇದಗುಡ್ಡ',
    'Guledagudda',
    'town',
    16.0505,
    75.786,
    'SH-14',
    true,
    true,
    true,
    'Traditional Ilkal/Guledagudda Khana Weavers Town',
    'Taluk HQ · 35k'
  ),
  makeSettlement(
    'pattadakal',
    'Pattadakal',
    'ಪಟ್ಟದಕಲ್ಲು',
    'Badami',
    'heritage',
    15.9485,
    75.817,
    'SH-14',
    true,
    false,
    true,
    'UNESCO Chalukya Temple Complex on Malaprabha Bend',
    'UNESCO Village'
  ),
  makeSettlement(
    'aihole',
    'Aihole',
    'ಐಹೊಳೆ',
    'Hungund',
    'heritage',
    16.019,
    75.882,
    'SH-14',
    true,
    false,
    true,
    'Durga Temple, Lad Khan Temple & Malaprabha Valley',
    'Heritage Village'
  ),
  makeSettlement(
    'kamatagi',
    'Kamatagi',
    'ಕಮತಗಿ',
    'Hungund',
    'village',
    16.101,
    75.845,
    'SH-14 / SH-57',
    true,
    true,
    true,
    'Malaprabha River Bridge, Textile Looms & Agricultural Mandi',
    'Town Village · 17k'
  ),
  makeSettlement(
    'amingad',
    'Amingad',
    'ಅಮೀನಗಡ',
    'Hungund',
    'village',
    16.058,
    75.943,
    'SH-14',
    true,
    false,
    true,
    'Famous Karadantu Sweet Shops & Rural Crossroads',
    'Market Village · 15k'
  ),
  makeSettlement(
    'hungund',
    'Hungund',
    'ಹುನಗುಂದ',
    'Hungund',
    'town',
    16.067,
    76.058,
    'NH-50 / SH-14',
    true,
    true,
    true,
    'NH-50 Cloverleaf Junction & Ramalingeshwara Shrine',
    'Taluk HQ · 24k'
  ),
  makeSettlement(
    'ilkal',
    'Ilkal',
    'ಇಳಕಲ್ಲ',
    'Ilkal',
    'town',
    15.961,
    76.1205,
    'NH-50',
    true,
    true,
    true,
    'Ilkal Sarees Market, Pink Granite Hills & Vijay Mahantesh Matha',
    'Taluk HQ · 65k'
  ),
  makeSettlement(
    'kudalasangama',
    'Kudalasangama',
    'ಕೂಡಲಸಂಗಮ',
    'Hungund',
    'pilgrimage',
    16.224,
    76.068,
    'NH-50 Feeder',
    true,
    false,
    true,
    'Krishna-Malaprabha Sangam Temple & Basava Aikya Mandap',
    'Pilgrimage Center'
  ),
  makeSettlement(
    'sitimani',
    'Sitimani',
    'ಸೀತಿಮನಿ',
    'Bagalkot',
    'village',
    16.235,
    75.870,
    'MDR-Almatti',
    false,
    false,
    true,
    'Almatti Reservoir Shore, Cotton & Maize Farms',
    'Lakeside Village'
  ),
  makeSettlement(
    'bevoor',
    'Bevoor',
    'ಬೇವೂರ',
    'Bagalkot',
    'village',
    16.179,
    75.815,
    'MDR-Bevoor',
    true,
    false,
    true,
    'Black Cotton Soil Farmlands & Panchayat Square',
    'Rural Settlement'
  ),
  makeSettlement(
    'karadi',
    'Karadi',
    'ಕರಡಿ',
    'Hungund',
    'village',
    16.086,
    76.142,
    'VR-Karadi',
    false,
    false,
    true,
    'Granite Quarry Foothills & Jowar/Cotton Fields',
    'Border Village'
  ),
];

export const BAGALKOT_SETTLEMENT_MAP: Record<string, BagalkotSettlement> = Object.fromEntries(
  BAGALKOT_SETTLEMENTS.map((s) => [s.id, s])
);

// Connected Road Network across Bagalkot District
export const BAGALKOT_ROAD_EDGES: BagalkotRoadEdge[] = [
  // Central Spine & NH-52 / SH-20
  {
    id: 'bgk_nav',
    fromId: 'bagalkot',
    toId: 'navanagar',
    name: 'Bagalkot – Navanagar Vidyagiri Road',
    code: 'SH-20',
    roadClass: 'SH',
    width: 14,
  },
  {
    id: 'bgk_gad',
    fromId: 'bagalkot',
    toId: 'gaddankeri',
    name: 'Bagalkot – Gaddankeri Cross',
    code: 'NH-52',
    roadClass: 'NH',
    width: 15,
  },
  {
    id: 'gad_bil',
    fromId: 'gaddankeri',
    toId: 'bilgi',
    name: 'Gaddankeri – Bilgi Solapur Highway',
    code: 'NH-52',
    roadClass: 'NH',
    width: 15,
  },
  {
    id: 'bil_sav',
    fromId: 'bilgi',
    toId: 'savalagi',
    name: 'Bilgi – Savalagi Krishna Road',
    code: 'MDR-11',
    roadClass: 'MDR',
    width: 10.5,
  },
  {
    id: 'sav_jam',
    fromId: 'savalagi',
    toId: 'jamkhandi',
    name: 'Savalagi – Jamkhandi State Road',
    code: 'MDR-11',
    roadClass: 'MDR',
    width: 11,
  },
  {
    id: 'jam_mud',
    fromId: 'jamkhandi',
    toId: 'mudhol',
    name: 'Jamkhandi – Mudhol Sugarcane Corridor',
    code: 'SH-34',
    roadClass: 'SH',
    width: 13,
  },
  {
    id: 'jam_rab',
    fromId: 'jamkhandi',
    toId: 'rabkavi_banhatti',
    name: 'Jamkhandi – Rabkavi-Banhatti Road',
    code: 'SH-55',
    roadClass: 'SH',
    width: 12.5,
  },
  {
    id: 'rab_ter',
    fromId: 'rabkavi_banhatti',
    toId: 'terdal',
    name: 'Banhatti – Terdal Rural Road',
    code: 'SH-53',
    roadClass: 'SH',
    width: 11,
  },
  {
    id: 'rab_mah',
    fromId: 'rabkavi_banhatti',
    toId: 'mahalingpur',
    name: 'Banhatti – Mahalingpur Textile Road',
    code: 'SH-55',
    roadClass: 'SH',
    width: 12,
  },
  {
    id: 'mah_shi',
    fromId: 'mahalingpur',
    toId: 'shirol',
    name: 'Mahalingpur – Shirol Canal Bridge',
    code: 'SH-20',
    roadClass: 'SH',
    width: 12,
  },
  {
    id: 'shi_mud',
    fromId: 'shirol',
    toId: 'mudhol',
    name: 'Shirol – Mudhol Highway',
    code: 'SH-20',
    roadClass: 'SH',
    width: 13,
  },
  {
    id: 'mud_lok',
    fromId: 'mudhol',
    toId: 'lokapur',
    name: 'Mudhol – Lokapur Road',
    code: 'SH-34',
    roadClass: 'SH',
    width: 12.5,
  },
  {
    id: 'gad_kal',
    fromId: 'gaddankeri',
    toId: 'kaladgi',
    name: 'Gaddankeri – Kaladgi Highway',
    code: 'NH-367',
    roadClass: 'NH',
    width: 14,
  },
  {
    id: 'kal_lok',
    fromId: 'kaladgi',
    toId: 'lokapur',
    name: 'Kaladgi – Lokapur Limestone Highway',
    code: 'NH-367',
    roadClass: 'NH',
    width: 14,
  },
  {
    id: 'kal_ker',
    fromId: 'kaladgi',
    toId: 'kerur',
    name: 'Kaladgi – Kerur Road',
    code: 'MDR-04',
    roadClass: 'MDR',
    width: 10.5,
  },
  {
    id: 'lok_ker',
    fromId: 'lokapur',
    toId: 'kerur',
    name: 'Lokapur – Kerur Foothill Highway',
    code: 'NH-367',
    roadClass: 'NH',
    width: 13.5,
  },
  {
    id: 'ker_bad',
    fromId: 'kerur',
    toId: 'badami',
    name: 'Kerur – Badami Sandstone Gorge Road',
    code: 'NH-367',
    roadClass: 'NH',
    width: 13.5,
  },
  {
    id: 'bgk_gul',
    fromId: 'bagalkot',
    toId: 'guledagudda',
    name: 'Bagalkot – Guledagudda State Highway',
    code: 'SH-14',
    roadClass: 'SH',
    width: 13,
  },
  {
    id: 'gul_bad',
    fromId: 'guledagudda',
    toId: 'badami',
    name: 'Guledagudda – Badami Heritage Road',
    code: 'SH-14',
    roadClass: 'SH',
    width: 12.5,
  },
  {
    id: 'bad_pat',
    fromId: 'badami',
    toId: 'pattadakal',
    name: 'Badami – Pattadakal Malaprabha Road',
    code: 'SH-14',
    roadClass: 'SH',
    width: 12,
  },
  {
    id: 'pat_aih',
    fromId: 'pattadakal',
    toId: 'aihole',
    name: 'Pattadakal – Aihole Riverfront Road',
    code: 'SH-14',
    roadClass: 'SH',
    width: 11.5,
  },
  {
    id: 'gul_kam',
    fromId: 'guledagudda',
    toId: 'kamatagi',
    name: 'Guledagudda – Kamatagi Weaver Link',
    code: 'MDR-07',
    roadClass: 'MDR',
    width: 10.5,
  },
  {
    id: 'aih_kam',
    fromId: 'aihole',
    toId: 'kamatagi',
    name: 'Aihole – Kamatagi Bridge Road',
    code: 'MDR-08',
    roadClass: 'MDR',
    width: 10.5,
  },
  {
    id: 'aih_ami',
    fromId: 'aihole',
    toId: 'amingad',
    name: 'Aihole – Amingad Rural Road',
    code: 'SH-14',
    roadClass: 'SH',
    width: 11.5,
  },
  {
    id: 'kam_ami',
    fromId: 'kamatagi',
    toId: 'amingad',
    name: 'Kamatagi – Amingad Highway',
    code: 'SH-57',
    roadClass: 'SH',
    width: 12,
  },
  {
    id: 'ami_hun',
    fromId: 'amingad',
    toId: 'hungund',
    name: 'Amingad – Hungund Highway',
    code: 'SH-14',
    roadClass: 'SH',
    width: 13,
  },
  {
    id: 'hun_ilk',
    fromId: 'hungund',
    toId: 'ilkal',
    name: 'Hungund – Ilkal National Highway',
    code: 'NH-50',
    roadClass: 'NH',
    width: 15.5,
  },
  {
    id: 'hun_kud',
    fromId: 'hungund',
    toId: 'kudalasangama',
    name: 'Hungund – Kudalasangama Sangam Highway',
    code: 'NH-50 / SH',
    roadClass: 'NH',
    width: 14,
  },
  {
    id: 'kud_sit',
    fromId: 'kudalasangama',
    toId: 'sitimani',
    name: 'Kudalasangama – Sitimani Reservoir Road',
    code: 'MDR-14',
    roadClass: 'MDR',
    width: 10,
  },
  {
    id: 'sit_bev',
    fromId: 'sitimani',
    toId: 'bevoor',
    name: 'Sitimani – Bevoor Village Track',
    code: 'VR-03',
    roadClass: 'VR',
    width: 8.5,
  },
  {
    id: 'bev_nav',
    fromId: 'bevoor',
    toId: 'navanagar',
    name: 'Bevoor – Navanagar Bypass Road',
    code: 'MDR-14',
    roadClass: 'MDR',
    width: 11,
  },
  {
    id: 'bev_kam',
    fromId: 'bevoor',
    toId: 'kamatagi',
    name: 'Bevoor – Kamatagi Malaprabha Track',
    code: 'VR-05',
    roadClass: 'VR',
    width: 8.5,
  },
  {
    id: 'hun_kar',
    fromId: 'hungund',
    toId: 'karadi',
    name: 'Hungund – Karadi Village Road',
    code: 'VR-09',
    roadClass: 'VR',
    width: 8.5,
  },
  {
    id: 'ilk_kar',
    fromId: 'ilkal',
    toId: 'karadi',
    name: 'Ilkal – Karadi Granite Quarry Track',
    code: 'VR-10',
    roadClass: 'VR',
    width: 8.5,
  },
];

export const DJ_TRACTOR_SPEC = {
  id: 'dj_tractor_swaraj',
  name: 'Bagalkot King 855 DJ Tractor',
  subtitle: 'Heavy 60HP Turbo Farm Tractor + Dual-Axle DJ Sound Trailer',
  kannadaLabel: 'ಬಾಗಲಕೋಟೆ ಡಿಜೆ ಟ್ರ್ಯಾಕ್ಟರ್ ಸೌಂಡ್ ಸಿಸ್ಟಮ್',
  plateNumber: 'KA-29 T-8555',
  maxSpeedKmh: 58,
  acceleration: 14.5,
  brakePower: 26,
  handling: 1.24,
  fuelTankLiters: 90,
  length: 3.9,
  width: 2.05,
  height: 2.48,
  trailerLength: 5.4,
  trailerWidth: 2.45,
};

export const DJ_CONVOY_SPEC = {
  id: 'dj_convoy_utsaav',
  name: 'Bagalkot Utsav DJ Truck + Ganapati Convoy',
  subtitle: 'Heavy DJ Sound Truck + 125kVA Gen + Coupled Red Tractor & Ganapati Idol Trailer',
  kannadaLabel: 'ಬಾಗಲಕೋಟೆ ಡಿಜೆ ಟ್ರಕ್ ಮತ್ತು ಗಣಪತಿ ಮೆರವಣಿಗೆ',
  plateNumber: 'KA-29 DJ-2026',
  maxSpeedKmh: 64,
  acceleration: 13.8,
  brakePower: 25,
  handling: 1.04,
  fuelTankLiters: 210,
  truckLength: 7.4,
  truckWidth: 2.48,
  tractorLength: 3.6,
  trailerLength: 4.8,
};

export const TRACTOR_PAINT_SWATCHES: { name: string; bodyColor: string; stripeColor: string }[] = [
  { name: 'Bagalkot Crimson Red', bodyColor: '#dc2626', stripeColor: '#facc15' },
  { name: 'Krishna Royal Blue', bodyColor: '#1d4ed8', stripeColor: '#f8fafc' },
  { name: 'Malaprabha Emerald', bodyColor: '#15803d', stripeColor: '#facc15' },
  { name: 'Badami Sunset Orange', bodyColor: '#ea580c', stripeColor: '#fde047' },
  { name: 'Ilkal Granite Black', bodyColor: '#1e293b', stripeColor: '#f59e0b' },
  { name: 'Festival Golden Yellow', bodyColor: '#eab308', stripeColor: '#b91c1c' },
];

export const DEFAULT_TRACTOR_CUSTOMIZATION: TractorCustomization = {
  bodyColor: '#dc2626',
  hoodStripeColor: '#facc15',
  rimColor: '#f1f5f9',
  canopyEnabled: true,
  garlandEnabled: true,
  chromeExhaust: true,
};

export const BAGALKOT_DJ_EVENTS: DJEventMission[] = [
  {
    id: 'dj_kudalasangama_fair',
    title: 'Kudalasangama Sangam Night Jatra',
    kannadaTitle: 'ಕೂಡಲಸಂಗಮ ಜಾತ್ರಾ ಮಹೋತ್ಸವ',
    settlementId: 'kudalasangama',
    eventType: 'temple_procession',
    recommendedTime: 'night',
    reward: 1650,
    showDurationSec: 25,
    description:
      'Haul your DJ trailer to Kudalasangama Sangam plaza, ignite Bass Sync lighting, and energize the pilgrim procession.',
  },
  {
    id: 'dj_badami_utsav',
    title: 'Badami Banashankari Festival Stage',
    kannadaTitle: 'ಬಾದಾಮಿ ಬನಶಂಕರಿ ರಥೋತ್ಸವ',
    settlementId: 'badami',
    eventType: 'festival',
    recommendedTime: 'evening',
    reward: 1450,
    showDurationSec: 22,
    description:
      'Drive through red sandstone gorges to Badami Festival Ground and run the Laser & Moving-Head show.',
  },
  {
    id: 'dj_ilkal_granite_night',
    title: 'Ilkal Night DJ Roadshow',
    kannadaTitle: 'ಇಳಕಲ್ಲ ನೈಟ್ ಡಿಜೆ ರೋಡ್‌ಶೋ',
    settlementId: 'ilkal',
    eventType: 'night_show',
    recommendedTime: 'night',
    reward: 1800,
    showDurationSec: 28,
    description:
      'Head along NH-50 to Ilkal Market Square for a high-wattage subwoofer & rainbow strobe show.',
  },
  {
    id: 'dj_jamkhandi_harvest',
    title: 'Jamkhandi Sugarcane Harvest Beats',
    kannadaTitle: 'ಜಮಖಂಡಿ ಸುಗ್ಗಿ ಹಬ್ಬದ ಡಿಜೆ',
    settlementId: 'jamkhandi',
    eventType: 'celebration',
    recommendedTime: 'sunset',
    reward: 1550,
    showDurationSec: 24,
    description:
      'Navigate the Mudhol–Jamkhandi cane corridor to celebrate harvest night near Jamkhandi Palace Circle.',
  },
  {
    id: 'dj_guledagudda_village',
    title: 'Guledagudda Weavers Village Jatra',
    kannadaTitle: 'ಗುಳೇದಗುಡ್ಡ ಗ್ರಾಮೀಣ ಉತ್ಸವ',
    settlementId: 'guledagudda',
    eventType: 'festival',
    recommendedTime: 'evening',
    reward: 1200,
    showDurationSec: 20,
    description:
      'Drive SH-14 south from Bagalkot to Guledagudda town square for an evening DJ community celebration.',
  },
  {
    id: 'dj_mudhol_procession',
    title: 'Mudhol Town Victory Celebration',
    kannadaTitle: 'ಮುಧೋಳ ಸಂಭ್ರಮ ಮೆರವಣಿಗೆ',
    settlementId: 'mudhol',
    eventType: 'temple_procession',
    recommendedTime: 'night',
    reward: 1480,
    showDurationSec: 22,
    description:
      'Roll into Mudhol Market Chowk with full subwoofer thump, LED screen animations, and moving beams.',
  },
];

// Build adjacency graph for GPS shortest path routing across Bagalkot District
const adjacency: Record<string, { to: string; dist: number; edge: BagalkotRoadEdge }[]> = {};
for (const s of BAGALKOT_SETTLEMENTS) {
  adjacency[s.id] = [];
}
for (const edge of BAGALKOT_ROAD_EDGES) {
  const a = BAGALKOT_SETTLEMENT_MAP[edge.fromId];
  const b = BAGALKOT_SETTLEMENT_MAP[edge.toId];
  if (!a || !b) continue;
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  adjacency[a.id].push({ to: b.id, dist, edge });
  adjacency[b.id].push({ to: a.id, dist, edge });
}

export function findNearestSettlement(x: number, z: number): {
  settlement: BagalkotSettlement;
  distance: number;
} {
  let best = BAGALKOT_SETTLEMENTS[0];
  let bestDist = Infinity;
  for (const s of BAGALKOT_SETTLEMENTS) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return { settlement: best, distance: bestDist };
}

export interface GPSRouteResult {
  destination: BagalkotSettlement;
  settlementIds: string[];
  waypoints: { x: number; z: number }[];
  totalDistanceM: number;
  roadSummary: string;
}

export function computeBagalkotGPSRoute(
  fromX: number,
  fromZ: number,
  toSettlementId: string
): GPSRouteResult | null {
  const target = BAGALKOT_SETTLEMENT_MAP[toSettlementId];
  if (!target) return null;

  const nearest = findNearestSettlement(fromX, fromZ).settlement;
  if (nearest.id === target.id) {
    return {
      destination: target,
      settlementIds: [target.id],
      waypoints: [
        { x: fromX, z: fromZ },
        { x: target.x, z: target.z },
      ],
      totalDistanceM: Math.round(Math.hypot(target.x - fromX, target.z - fromZ)),
      roadSummary: target.roadCode,
    };
  }

  // Dijkstra across the Bagalkot District road network
  const distMap: Record<string, number> = {};
  const prevMap: Record<string, string | null> = {};
  const prevEdge: Record<string, BagalkotRoadEdge | null> = {};
  const visited = new Set<string>();

  for (const s of BAGALKOT_SETTLEMENTS) {
    distMap[s.id] = Infinity;
    prevMap[s.id] = null;
    prevEdge[s.id] = null;
  }
  distMap[nearest.id] = 0;

  while (visited.size < BAGALKOT_SETTLEMENTS.length) {
    let u: string | null = null;
    let bestD = Infinity;
    for (const s of BAGALKOT_SETTLEMENTS) {
      if (!visited.has(s.id) && distMap[s.id] < bestD) {
        bestD = distMap[s.id];
        u = s.id;
      }
    }
    if (!u || u === target.id) break;
    visited.add(u);

    for (const nb of adjacency[u] || []) {
      const alt = distMap[u] + nb.dist;
      if (alt < distMap[nb.to]) {
        distMap[nb.to] = alt;
        prevMap[nb.to] = u;
        prevEdge[nb.to] = nb.edge;
      }
    }
  }

  const ids: string[] = [];
  const codes: string[] = [];
  let cur: string | null = target.id;
  while (cur) {
    ids.unshift(cur);
    const e = prevEdge[cur];
    if (e && !codes.includes(e.code)) {
      codes.unshift(e.code);
    }
    cur = prevMap[cur];
  }

  const waypoints: { x: number; z: number }[] = [{ x: fromX, z: fromZ }];
  for (const id of ids) {
    const s = BAGALKOT_SETTLEMENT_MAP[id];
    if (s) waypoints.push({ x: s.x, z: s.z });
  }

  let totalM = 0;
  for (let i = 1; i < waypoints.length; i++) {
    totalM += Math.hypot(waypoints[i].x - waypoints[i - 1].x, waypoints[i].z - waypoints[i - 1].z);
  }

  return {
    destination: target,
    settlementIds: ids,
    waypoints,
    totalDistanceM: Math.round(totalM),
    roadSummary: codes.slice(0, 3).join(' → ') || target.roadCode,
  };
}
