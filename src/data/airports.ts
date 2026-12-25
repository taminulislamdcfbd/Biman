import { AirportData, CityMarker, LandmarkData } from '../types/sim';

/**
 * 8 Real Bangladesh Airports with authentic WGS-84 coordinates,
 * runway headings, dimensions, elevations, and ATC tower frequencies.
 */
export const AIRPORTS: AirportData[] = [
  {
    icao: 'VGHS',
    iata: 'DAC',
    name: 'Hazrat Shahjalal International Airport',
    city: 'Dhaka',
    lat: 23.8433,
    lon: 90.3978,
    elevationFt: 30,
    runwayHeadingDeg: 141,
    runwayDesignator: '14/32',
    runwayLengthM: 3200,
    runwayWidthM: 45,
    towerFreq: '118.30',
    hasTerminal3: true,
    description: "Bangladesh's primary international aviation hub in Kurmitola, Dhaka, featuring the curved lotus Terminal 3.",
  },
  {
    icao: 'VGEG',
    iata: 'CGP',
    name: 'Shah Amanat International Airport',
    city: 'Chattogram',
    lat: 22.2496,
    lon: 91.8133,
    elevationFt: 12,
    runwayHeadingDeg: 52,
    runwayDesignator: '05/23',
    runwayLengthM: 2940,
    runwayWidthM: 45,
    towerFreq: '118.50',
    isCoastal: true,
    description: 'Coastal international gateway beside the Karnaphuli River and Chittagong Port.',
  },
  {
    icao: 'VGSY',
    iata: 'ZYL',
    name: 'Osmani International Airport',
    city: 'Sylhet',
    lat: 24.9632,
    lon: 91.8668,
    elevationFt: 50,
    runwayHeadingDeg: 109,
    runwayDesignator: '11/29',
    runwayLengthM: 2950,
    runwayWidthM: 45,
    towerFreq: '118.10',
    description: 'Set amidst emerald tea gardens and rolling misty hills of northeastern Bangladesh.',
  },
  {
    icao: 'VGCB',
    iata: 'CXB',
    name: "Cox's Bazar Airport",
    city: "Cox's Bazar",
    lat: 21.4522,
    lon: 91.9639,
    elevationFt: 12,
    runwayHeadingDeg: 169,
    runwayDesignator: '17/35',
    runwayLengthM: 2743,
    runwayWidthM: 45,
    towerFreq: '118.40',
    isCoastal: true,
    description: "Scenic coastal runway extending along the Bay of Bengal and the world's longest natural sea beach.",
  },
  {
    icao: 'VGJR',
    iata: 'JSR',
    name: 'Jashore Airport',
    city: 'Jashore',
    lat: 23.1838,
    lon: 89.1608,
    elevationFt: 20,
    runwayHeadingDeg: 162,
    runwayDesignator: '16/34',
    runwayLengthM: 2438,
    runwayWidthM: 45,
    towerFreq: '118.70',
    description: 'Major southwestern regional airport and Bangladesh Air Force training hub.',
  },
  {
    icao: 'VGSD',
    iata: 'SPD',
    name: 'Saidpur Airport',
    city: 'Saidpur',
    lat: 25.7592,
    lon: 88.9089,
    elevationFt: 125,
    runwayHeadingDeg: 158,
    runwayDesignator: '16/34',
    runwayLengthM: 1829,
    runwayWidthM: 30,
    towerFreq: '122.10',
    description: 'Northern Bangladesh regional gateway serving Rangpur Division.',
  },
  {
    icao: 'VGRJ',
    iata: 'RJH',
    name: 'Shah Makhdum Airport',
    city: 'Rajshahi',
    lat: 24.4372,
    lon: 88.6165,
    elevationFt: 64,
    runwayHeadingDeg: 171,
    runwayDesignator: '17/35',
    runwayLengthM: 1829,
    runwayWidthM: 30,
    towerFreq: '118.20',
    description: 'Western hub near the Padma River banks serving Rajshahi Division.',
  },
  {
    icao: 'VGBR',
    iata: 'BZL',
    name: 'Barishal Airport',
    city: 'Barishal',
    lat: 22.8010,
    lon: 90.3012,
    elevationFt: 23,
    runwayHeadingDeg: 173,
    runwayDesignator: '17/35',
    runwayLengthM: 1829,
    runwayWidthM: 30,
    towerFreq: '122.40',
    description: 'Southern riverine delta airfield surrounded by fertile waterways.',
  },
];

export const AIRPORT_BY_ICAO: Record<string, AirportData> = Object.fromEntries(
  AIRPORTS.map((a) => [a.icao, a])
);

export const DEFAULT_AIRPORT_ICAO = 'VGHS';

/** Real Bangladesh geographic cities and towns for map rendering & urban placement */
export const CITIES: CityMarker[] = [
  { name: 'Dhaka', lat: 23.7806, lon: 90.4076, size: 'major', hasSkyline: true },
  { name: 'Chattogram', lat: 22.3569, lon: 91.7832, size: 'major', hasSkyline: true },
  { name: 'Sylhet', lat: 24.8949, lon: 91.8687, size: 'major' },
  { name: 'Rajshahi', lat: 24.3636, lon: 88.6241, size: 'medium' },
  { name: 'Khulna', lat: 22.8456, lon: 89.5403, size: 'major' },
  { name: 'Barishal', lat: 22.7010, lon: 90.3535, size: 'medium' },
  { name: 'Rangpur', lat: 25.7439, lon: 89.2752, size: 'medium' },
  { name: 'Mymensingh', lat: 24.7471, lon: 90.4203, size: 'medium' },
  { name: "Cox's Bazar", lat: 21.4272, lon: 92.0058, size: 'medium' },
  { name: 'Cumilla', lat: 23.4607, lon: 91.1809, size: 'medium' },
  { name: 'Jashore', lat: 23.1664, lon: 89.2081, size: 'town' },
  { name: 'Saidpur', lat: 25.7785, lon: 88.8917, size: 'town' },
  { name: 'Narayanganj', lat: 23.6238, lon: 90.5000, size: 'town' },
  { name: 'Bogura', lat: 24.8465, lon: 89.3773, size: 'town' },
];

/** Iconic real Bangladesh landmarks at geographic coordinates */
export const LANDMARKS: LandmarkData[] = [
  {
    id: 'jatiya_sangsad',
    name: 'Jatiya Sangsad Bhaban',
    city: 'Dhaka',
    lat: 23.7625,
    lon: 90.3786,
    type: 'parliament',
    description: 'National Parliament House designed by Louis Kahn in Sher-e-Bangla Nagar.',
  },
  {
    id: 'agargaon_district',
    name: 'Agargaon Administrative District',
    city: 'Dhaka',
    lat: 23.7765,
    lon: 90.3732,
    type: 'agargaon',
    description: 'Government towers, Bangabandhu International Conference Center & metro corridor.',
  },
  {
    id: 'dhaka_motijheel',
    name: 'Motijheel & Hatirjheel Skyline',
    city: 'Dhaka',
    lat: 23.7330,
    lon: 90.4172,
    type: 'skyline',
    description: 'Commercial center of Dhaka with Bangladesh Bank Tower and dense high-rises.',
  },
  {
    id: 'dac_terminal3',
    name: 'HSIA Terminal 3',
    city: 'Dhaka',
    lat: 23.8410,
    lon: 90.4025,
    type: 'airport_t3',
    description: 'Lotus-inspired modern international passenger terminal at Hazrat Shahjalal Airport.',
  },
  {
    id: 'padma_bridge',
    name: 'Padma Multipurpose Bridge',
    city: 'Mawa–Jajira',
    lat: 23.4460,
    lon: 90.2625,
    type: 'bridge_padma',
    headingDeg: 162,
    description: '6.15 km double-deck steel truss bridge spanning the mighty Padma River.',
  },
  {
    id: 'jamuna_bridge',
    name: 'Jamuna Multipurpose Bridge',
    city: 'Tangail–Sirajganj',
    lat: 24.3996,
    lon: 89.7766,
    type: 'bridge_jamuna',
    headingDeg: 95,
    description: '4.8 km strategic road-rail bridge crossing the wide Jamuna River.',
  },
  {
    id: 'national_memorial',
    name: 'Jatiyo Sriti Soudho',
    city: 'Savar',
    lat: 23.9111,
    lon: 90.2547,
    type: 'memorial',
    description: 'Seven-plane concrete National Martyrs Memorial in Savar honoring 1971.',
  },
  {
    id: 'chittagong_port',
    name: 'Chattogram Sea Port',
    city: 'Chattogram',
    lat: 22.3090,
    lon: 91.8050,
    type: 'port',
    headingDeg: 35,
    description: "Bangladesh's busiest maritime gateway with gantry cranes, container yards, and vessels.",
  },
  {
    id: 'coxs_bazar_beach',
    name: "Cox's Bazar Sea Beach",
    city: "Cox's Bazar",
    lat: 21.4180,
    lon: 91.9780,
    type: 'beach',
    headingDeg: 165,
    description: "Iconic 120 km natural golden shoreline along the turquoise Bay of Bengal.",
  },
];

/**
 * Simplified authentic outer coastline & border polygon of Bangladesh (lat, lon)
 * Ordered clockwise from northwest (Panchagarh).
 */
export const BANGLADESH_BORDER: Array<[number, number]> = [
  [26.63, 88.45],
  [26.35, 89.05],
  [26.02, 89.82],
  [25.38, 89.85],
  [25.18, 90.65],
  [25.18, 91.55],
  [25.12, 92.42],
  [24.48, 92.20],
  [24.10, 91.42],
  [23.72, 91.22],
  [23.15, 91.52],
  [23.02, 92.25],
  [22.42, 92.62],
  [21.62, 92.55],
  [20.78, 92.34], // Teknaf tip
  [21.15, 92.12], // St. Martin / Cox's coast
  [21.45, 91.94], // Cox's Bazar
  [21.88, 91.88],
  [22.24, 91.77], // Chattogram
  [22.58, 91.42],
  [22.42, 90.96], // Meghna estuary east
  [22.02, 90.62], // Barishal/Patuakhali
  [21.82, 90.12], // Kuakata
  [21.72, 89.52], // Sundarbans
  [21.68, 89.02], // Southwest border
  [22.65, 88.88],
  [23.58, 88.55],
  [24.42, 88.08], // Rajshahi west
  [25.18, 88.95],
  [25.88, 88.08], // Dinajpur west
];

/** Major Bangladesh rivers as polylines of [lat, lon, widthM] */
export const RIVERS: Array<{ name: string; points: Array<[number, number]>; widthM: number }> = [
  {
    name: 'Padma River',
    widthM: 680,
    points: [
      [24.62, 88.05],
      [24.34, 88.62],
      [24.08, 89.02],
      [23.85, 89.78],
      [23.62, 90.02],
      [23.45, 90.26], // Padma Bridge crossing
      [23.26, 90.60], // Chandpur confluence
    ],
  },
  {
    name: 'Jamuna River',
    widthM: 760,
    points: [
      [26.05, 89.80],
      [25.55, 89.74],
      [24.95, 89.78],
      [24.40, 89.78], // Jamuna Bridge crossing
      [23.90, 89.78], // Aricha-Goalundo
    ],
  },
  {
    name: 'Meghna River',
    widthM: 880,
    points: [
      [24.15, 91.02],
      [23.68, 90.68],
      [23.26, 90.60], // Meets Padma
      [22.85, 90.68],
      [22.38, 90.85],
      [21.95, 90.92], // Bay of Bengal
    ],
  },
  {
    name: 'Buriganga River',
    widthM: 180,
    points: [
      [23.80, 90.30],
      [23.71, 90.38],
      [23.65, 90.47],
      [23.56, 90.58],
    ],
  },
  {
    name: 'Karnaphuli River',
    widthM: 280,
    points: [
      [22.58, 92.22],
      [22.40, 91.95],
      [22.31, 91.81], // Chattogram port
      [22.22, 91.78], // Bay of Bengal
    ],
  },
  {
    name: 'Surma River',
    widthM: 180,
    points: [
      [24.92, 92.18],
      [24.89, 91.87], // Sylhet
      [24.86, 91.42],
      [24.62, 91.15],
    ],
  },
  {
    name: 'Kirtankhola / Tetulia',
    widthM: 260,
    points: [
      [22.92, 90.38],
      [22.70, 90.36], // Barishal
      [22.28, 90.42],
      [21.85, 90.45],
    ],
  },
];
