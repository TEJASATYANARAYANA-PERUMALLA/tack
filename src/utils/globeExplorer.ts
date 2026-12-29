import type { LayerSpecification, SkySpecification } from 'maplibre-gl';

export type FreeMapStyleId = 'liberty' | 'dark' | 'positron' | 'bright';
export type GlobeViewMode = 'globe' | 'city';
export type GlobeDimensionMode = '2d' | '3d';
export type MapPerformanceMode = 'auto' | 'high' | 'low';

export type GlobePlaceCategory =
  | 'city'
  | 'destination'
  | 'temple'
  | 'sacred'
  | 'heritage'
  | 'nature'
  | 'attraction'
  | 'restaurant'
  | 'airport'
  | 'railway'
  | 'bus'
  | 'ferry'
  | 'hotel'
  | 'itinerary_stop'
  | 'user_location'
  | 'search_result';

export interface MapThemePalette {
  id: FreeMapStyleId;
  displayName: string;
  isDark: boolean;
  swatch: {
    land: string;
    water: string;
    park: string;
    accent: string;
  };
  terrain: {
    land: string;
    mountains: string;
    water: string;
    river: string;
    parks: string;
    parkOutline: string;
    forests: string;
    grass: string;
    wetland: string;
    sand: string;
    ice: string;
    pitch: string;
    cemetery: string;
    residentialZone: string;
    hospitalZone: string;
    schoolZone: string;
    hillHighlight: string;
    hillShadow: string;
    hillAccent: string;
    naturalEarthOpacity0: number;
    naturalEarthOpacity6: number;
    naturalEarthSaturation: number;
  };
  buildings: {
    residential: string;
    commercial: string;
    hotel: string;
    landmark: string;
    cultural: string;
    modern: string;
    neutralLow: string;
    neutralMid: string;
    neutralHigh: string;
    outline: string;
    opacity: number;
  };
  roads: {
    motorway: string;
    primary: string;
    secondary: string;
    minor: string;
    casing: string;
    motorwayCasing: string;
    rail: string;
  };
  labels: {
    placeText: string;
    placeHalo: string;
    waterText: string;
    waterHalo: string;
    roadText: string;
    roadHalo: string;
    poiText: string;
    poiHalo: string;
  };
  globe: {
    skyColor: string;
    horizonColor: string;
    fogColor: string;
    skyHorizonBlend: number;
    horizonFogBlend: number;
    fogGroundBlend: number;
    atmosphereZoom0: number;
    atmosphereZoom8: number;
    backdropInner: string;
    backdropOuter: string;
    limbGlow: string;
    lightColor: string;
    lightIntensity: number;
    lightPosition: [number, number, number];
  };
}

/**
 * Harmonious, Apple Maps-inspired cartographic theme presets mapped onto the
 * existing DB-compatible style IDs ('liberty', 'positron', 'bright', 'dark')
 * so saved user_map_preferences rows continue working with zero migration.
 */
export const MAP_THEME_PALETTES: Record<FreeMapStyleId, MapThemePalette> = {
  liberty: {
    id: 'liberty',
    displayName: 'Natural',
    isDark: false,
    swatch: {
      land: '#E5E8DE',
      water: '#68AAD6',
      park: '#B8D4AF',
      accent: '#A9BFD3',
    },
    terrain: {
      land: '#E5E8DE',
      mountains: '#CFCBC3',
      water: '#68AAD6',
      river: '#5C9EC9',
      parks: '#C5DEC0',
      parkOutline: '#A2C49B',
      forests: '#B3D1A8',
      grass: '#CEE2C7',
      wetland: '#BDD4CB',
      sand: '#ECE1C7',
      ice: '#EEF4F7',
      pitch: '#B9DCBA',
      cemetery: '#CEDBCC',
      residentialZone: '#DFDDD5',
      hospitalZone: '#EBDCDF',
      schoolZone: '#E4DFD3',
      hillHighlight: '#FFFBF0',
      hillShadow: '#6F8091',
      hillAccent: '#9AA8B4',
      naturalEarthOpacity0: 0.78,
      naturalEarthOpacity6: 0.14,
      naturalEarthSaturation: 0.12,
    },
    buildings: {
      residential: '#E3DDD2',
      commercial: '#B3C3D3',
      hotel: '#DBD1C4',
      landmark: '#E8DBC3',
      cultural: '#D8D2CA',
      modern: '#A4BACF',
      neutralLow: '#E4DFD6',
      neutralMid: '#CBD3DC',
      neutralHigh: '#9FB5C9',
      outline: '#C2BCB1',
      opacity: 0.92,
    },
    roads: {
      motorway: '#F2C572',
      primary: '#FAF7F0',
      secondary: '#FFFFFF',
      minor: '#F6F7F5',
      casing: '#CFD3CE',
      motorwayCasing: '#D2A152',
      rail: '#B7BEC4',
    },
    labels: {
      placeText: '#1F2933',
      placeHalo: 'rgba(255, 255, 255, 0.92)',
      waterText: '#1D567D',
      waterHalo: 'rgba(220, 239, 251, 0.9)',
      roadText: '#334155',
      roadHalo: 'rgba(255, 255, 255, 0.92)',
      poiText: '#3D4E42',
      poiHalo: 'rgba(255, 255, 255, 0.9)',
    },
    globe: {
      skyColor: '#0A1E36',
      horizonColor: '#88C5F5',
      fogColor: '#CFE4F6',
      skyHorizonBlend: 0.62,
      horizonFogBlend: 0.5,
      fogGroundBlend: 0.44,
      atmosphereZoom0: 0.92,
      atmosphereZoom8: 0.36,
      backdropInner: '#153A63',
      backdropOuter: '#040D18',
      limbGlow: 'rgba(104, 178, 250, 0.48)',
      lightColor: '#FFF7E8',
      lightIntensity: 0.5,
      lightPosition: [1.4, 210, 46],
    },
  },
  positron: {
    id: 'positron',
    displayName: 'Modern',
    isDark: false,
    swatch: {
      land: '#EFF1F3',
      water: '#9BC1DC',
      park: '#D2E2D0',
      accent: '#9FB3C8',
    },
    terrain: {
      land: '#EFF1F3',
      mountains: '#D8DCE0',
      water: '#9BC1DC',
      river: '#8EB7D4',
      parks: '#D6E5D4',
      parkOutline: '#B9CEB7',
      forests: '#C6DAC4',
      grass: '#DCE9DA',
      wetland: '#CFDCE0',
      sand: '#EAE4D5',
      ice: '#F4F7FA',
      pitch: '#CCE0CB',
      cemetery: '#DBE3DC',
      residentialZone: '#E7EAEE',
      hospitalZone: '#EDE2E4',
      schoolZone: '#E9E6DD',
      hillHighlight: '#FFFFFF',
      hillShadow: '#7D8B99',
      hillAccent: '#AEB8C2',
      naturalEarthOpacity0: 0.54,
      naturalEarthOpacity6: 0.08,
      naturalEarthSaturation: -0.22,
    },
    buildings: {
      residential: '#E2E5E9',
      commercial: '#B8C8D8',
      hotel: '#DADDE2',
      landmark: '#E3DDD2',
      cultural: '#D4D9DF',
      modern: '#A3B8CC',
      neutralLow: '#E4E7EB',
      neutralMid: '#CFD6DE',
      neutralHigh: '#A9BCCD',
      outline: '#C8CFD7',
      opacity: 0.92,
    },
    roads: {
      motorway: '#C7D3E0',
      primary: '#FFFFFF',
      secondary: '#FFFFFF',
      minor: '#F8FAFC',
      casing: '#D3D9E0',
      motorwayCasing: '#A1B2C4',
      rail: '#BCC5CE',
    },
    labels: {
      placeText: '#1E293B',
      placeHalo: 'rgba(255, 255, 255, 0.94)',
      waterText: '#2F5D7D',
      waterHalo: 'rgba(235, 244, 251, 0.9)',
      roadText: '#475569',
      roadHalo: 'rgba(255, 255, 255, 0.95)',
      poiText: '#475569',
      poiHalo: 'rgba(255, 255, 255, 0.92)',
    },
    globe: {
      skyColor: '#12263C',
      horizonColor: '#B8D8F5',
      fogColor: '#E4ECF3',
      skyHorizonBlend: 0.6,
      horizonFogBlend: 0.5,
      fogGroundBlend: 0.46,
      atmosphereZoom0: 0.72,
      atmosphereZoom8: 0.28,
      backdropInner: '#1B3552',
      backdropOuter: '#091422',
      limbGlow: 'rgba(155, 200, 245, 0.30)',
      lightColor: '#F7FAFF',
      lightIntensity: 0.42,
      lightPosition: [1.35, 205, 50],
    },
  },
  bright: {
    id: 'bright',
    displayName: 'Vibrant',
    isDark: false,
    swatch: {
      land: '#EFECE3',
      water: '#62B0DC',
      park: '#9AD096',
      accent: '#F2B257',
    },
    terrain: {
      land: '#EFECE3',
      mountains: '#C9C0B5',
      water: '#62B0DC',
      river: '#52A3D1',
      parks: '#A5D59F',
      parkOutline: '#7FBC79',
      forests: '#86C081',
      grass: '#BBE0B5',
      wetland: '#9CC6BE',
      sand: '#EDD7A6',
      ice: '#EFF6FA',
      pitch: '#9CD299',
      cemetery: '#BDD4BC',
      residentialZone: '#E7E2D8',
      hospitalZone: '#ECD6DA',
      schoolZone: '#EBE2C9',
      hillHighlight: '#FFFDF5',
      hillShadow: '#64798C',
      hillAccent: '#8FA2B2',
      naturalEarthOpacity0: 0.82,
      naturalEarthOpacity6: 0.16,
      naturalEarthSaturation: 0.26,
    },
    buildings: {
      residential: '#E2D6C0',
      commercial: '#9BBCCF',
      hotel: '#E3D0B1',
      landmark: '#E9D6AA',
      cultural: '#D4BDB5',
      modern: '#87AFC4',
      neutralLow: '#E1D9CC',
      neutralMid: '#C7CFD7',
      neutralHigh: '#93B2C7',
      outline: '#BDB4A5',
      opacity: 0.91,
    },
    roads: {
      motorway: '#F2B257',
      primary: '#FCE9BE',
      secondary: '#FFFFFF',
      minor: '#F8F7F2',
      casing: '#CFC9BE',
      motorwayCasing: '#CE8C36',
      rail: '#ABB4BE',
    },
    labels: {
      placeText: '#1A242E',
      placeHalo: 'rgba(255, 255, 255, 0.94)',
      waterText: '#154F78',
      waterHalo: 'rgba(218, 239, 252, 0.9)',
      roadText: '#334155',
      roadHalo: 'rgba(255, 255, 255, 0.94)',
      poiText: '#2E4C34',
      poiHalo: 'rgba(255, 255, 255, 0.92)',
    },
    globe: {
      skyColor: '#0D294D',
      horizonColor: '#8BC9FA',
      fogColor: '#CBE4F8',
      skyHorizonBlend: 0.56,
      horizonFogBlend: 0.45,
      fogGroundBlend: 0.4,
      atmosphereZoom0: 0.88,
      atmosphereZoom8: 0.36,
      backdropInner: '#143C6E',
      backdropOuter: '#061529',
      limbGlow: 'rgba(98, 185, 255, 0.44)',
      lightColor: '#FFF5DD',
      lightIntensity: 0.52,
      lightPosition: [1.45, 210, 44],
    },
  },
  dark: {
    id: 'dark',
    displayName: 'Dark',
    isDark: true,
    swatch: {
      land: '#161F2D',
      water: '#0B2442',
      park: '#1B3A31',
      accent: '#4F7BA8',
    },
    terrain: {
      land: '#161F2D',
      mountains: '#273142',
      water: '#0B2442',
      river: '#10325A',
      parks: '#1B3B31',
      parkOutline: '#254F42',
      forests: '#142D26',
      grass: '#18332C',
      wetland: '#16353B',
      sand: '#2E2B25',
      ice: '#364457',
      pitch: '#1D4236',
      cemetery: '#1B2D2B',
      residentialZone: '#1C2637',
      hospitalZone: '#2A222E',
      schoolZone: '#232B38',
      hillHighlight: '#506782',
      hillShadow: '#090F18',
      hillAccent: '#2C3D54',
      naturalEarthOpacity0: 0.42,
      naturalEarthOpacity6: 0.08,
      naturalEarthSaturation: -0.25,
    },
    buildings: {
      residential: '#2A394E',
      commercial: '#3A5270',
      hotel: '#3C475C',
      landmark: '#4B4B57',
      cultural: '#3E485C',
      modern: '#466285',
      neutralLow: '#28364A',
      neutralMid: '#384D69',
      neutralHigh: '#4E6B90',
      outline: '#1B2534',
      opacity: 0.95,
    },
    roads: {
      motorway: '#5C799F',
      primary: '#415775',
      secondary: '#31425B',
      minor: '#263449',
      casing: '#0E1621',
      motorwayCasing: '#0B1421',
      rail: '#374962',
    },
    labels: {
      placeText: '#EDF2F7',
      placeHalo: 'rgba(11, 18, 30, 0.94)',
      waterText: '#8EC7F2',
      waterHalo: 'rgba(6, 22, 42, 0.92)',
      roadText: '#D6DFEB',
      roadHalo: 'rgba(11, 18, 30, 0.95)',
      poiText: '#B2D1C4',
      poiHalo: 'rgba(11, 18, 30, 0.92)',
    },
    globe: {
      skyColor: '#040914',
      horizonColor: '#2A6CB8',
      fogColor: '#0E243D',
      skyHorizonBlend: 0.58,
      horizonFogBlend: 0.52,
      fogGroundBlend: 0.42,
      atmosphereZoom0: 0.9,
      atmosphereZoom8: 0.36,
      backdropInner: '#0C2140',
      backdropOuter: '#030711',
      limbGlow: 'rgba(56, 139, 253, 0.38)',
      lightColor: '#DCEAFF',
      lightIntensity: 0.46,
      lightPosition: [1.35, 220, 48],
    },
  },
};

/**
 * Backward-compatible palette facade preserving existing imports and semantic
 * route/destination marker tokens while adopting the refined Apple Maps-inspired
 * Natural theme palette.
 */
export const MULTICOLOR_MAP_PALETTE = {
  terrain: {
    land: MAP_THEME_PALETTE_NATURAL_REF('land'),
    mountains: MAP_THEME_PALETTE_NATURAL_REF('mountains'),
    water: MAP_THEME_PALETTE_NATURAL_REF('water'),
    parks: MAP_THEME_PALETTE_NATURAL_REF('parks'),
    forests: MAP_THEME_PALETTE_NATURAL_REF('forests'),
    darkLand: MAP_THEME_PALETTES.dark.terrain.land,
    darkWater: MAP_THEME_PALETTES.dark.terrain.water,
    darkParks: MAP_THEME_PALETTES.dark.terrain.parks,
    darkForests: MAP_THEME_PALETTES.dark.terrain.forests,
    darkMountains: MAP_THEME_PALETTES.dark.terrain.mountains,
  },
  buildings: {
    residential: MAP_THEME_PALETTES.liberty.buildings.residential,
    commercial: MAP_THEME_PALETTES.liberty.buildings.commercial,
    hotel: MAP_THEME_PALETTES.liberty.buildings.hotel,
    landmark: MAP_THEME_PALETTES.liberty.buildings.landmark,
    cultural: MAP_THEME_PALETTES.liberty.buildings.cultural,
    modern: MAP_THEME_PALETTES.liberty.buildings.modern,
    neutralLow: MAP_THEME_PALETTES.liberty.buildings.neutralLow,
    neutralMid: MAP_THEME_PALETTES.liberty.buildings.neutralMid,
    neutralHigh: MAP_THEME_PALETTES.liberty.buildings.neutralHigh,
    darkNeutralLow: MAP_THEME_PALETTES.dark.buildings.neutralLow,
    darkNeutralMid: MAP_THEME_PALETTES.dark.buildings.neutralMid,
    darkNeutralHigh: MAP_THEME_PALETTES.dark.buildings.neutralHigh,
  },
  roads: {
    primary: MAP_THEME_PALETTES.liberty.roads.primary,
    secondary: MAP_THEME_PALETTES.liberty.roads.secondary,
    highway: MAP_THEME_PALETTES.liberty.roads.motorway,
    selectedRoute: '#0A84FF',
    alternativeRoute: '#FF9F0A',
    itineraryLine: '#00A89C',
  },
  destinations: {
    selected: '#FF375F',
    attraction: '#E05285',
    hotel: '#E09B1F',
    restaurant: '#DF6547',
    nature: '#2E9E5B',
    heritage: '#7B61C7',
    airport: '#2F88B8',
    railway: '#CC7A22',
    bus: '#1F7A8C',
    itinerary: '#0A84FF',
  },
  globe: {
    skyLight: MAP_THEME_PALETTES.liberty.globe.skyColor,
    horizonLight: MAP_THEME_PALETTES.liberty.globe.horizonColor,
    fogLight: MAP_THEME_PALETTES.liberty.globe.fogColor,
    skyDark: MAP_THEME_PALETTES.dark.globe.skyColor,
    horizonDark: MAP_THEME_PALETTES.dark.globe.horizonColor,
    fogDark: MAP_THEME_PALETTES.dark.globe.fogColor,
    backdropLight: MAP_THEME_PALETTES.liberty.globe.backdropOuter,
    backdropDark: MAP_THEME_PALETTES.dark.globe.backdropOuter,
  },
} as const;

function MAP_THEME_PALETTE_NATURAL_REF(key: keyof MapThemePalette['terrain']): string {
  return String(MAP_THEME_PALETTES.liberty.terrain[key]);
}

export function getThemePalette(styleId: FreeMapStyleId): MapThemePalette {
  return MAP_THEME_PALETTES[styleId] ?? MAP_THEME_PALETTES.liberty;
}

export interface GlobePlace {
  id: string;
  name: string;
  subtitle?: string;
  city?: string;
  region?: string;
  country?: string;
  category: GlobePlaceCategory;
  lat: number;
  lng: number;
  description?: string;
  sourceName: string;
  sourceUrl?: string;
  detailRoute?: string;
  bestSeason?: string;
  stopNumber?: number;
  defaultZoom?: number;
  defaultPitch?: number;
  defaultBearing?: number;
}

export interface FreeMapStyleOption {
  id: FreeMapStyleId;
  label: string;
  shortLabel: string;
  url: string;
  theme: 'light' | 'dark';
  hasNative3DBuildings: boolean;
  description: string;
  swatch: {
    land: string;
    water: string;
    park: string;
    accent: string;
  };
}

export const FREE_MAP_ATTRIBUTION_TEXT =
  '© OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors';

export const FREE_MAP_ATTRIBUTION_HTML =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> · ' +
  '<a href="https://openmaptiles.org" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> · ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>';

export const FREE_MAP_STYLES: FreeMapStyleOption[] = [
  {
    id: 'liberty',
    label: 'Natural',
    shortLabel: 'Natural',
    url: 'https://tiles.openfreemap.org/styles/liberty',
    theme: 'light',
    hasNative3DBuildings: true,
    description: 'Realistic land, oceans, parks, and neutral architectural buildings.',
    swatch: MAP_THEME_PALETTES.liberty.swatch,
  },
  {
    id: 'positron',
    label: 'Modern',
    shortLabel: 'Modern',
    url: 'https://tiles.openfreemap.org/styles/positron',
    theme: 'light',
    hasNative3DBuildings: false,
    description: 'Minimal slate-ivory navigation style highlighting routes and towers.',
    swatch: MAP_THEME_PALETTES.positron.swatch,
  },
  {
    id: 'bright',
    label: 'Vibrant',
    shortLabel: 'Vibrant',
    url: 'https://tiles.openfreemap.org/styles/bright',
    theme: 'light',
    hasNative3DBuildings: false,
    description: 'Clear geographic separation with rich forests, seas, and expressways.',
    swatch: MAP_THEME_PALETTES.bright.swatch,
  },
  {
    id: 'dark',
    label: 'Dark',
    shortLabel: 'Dark',
    url: 'https://tiles.openfreemap.org/styles/dark',
    theme: 'dark',
    hasNative3DBuildings: false,
    description: 'Deep midnight-navy navigation map with subtle glowing skylines.',
    swatch: MAP_THEME_PALETTES.dark.swatch,
  },
];

export const CUSTOM_3D_BUILDINGS_LAYER_ID = 'tripmate-buildings-3d';
export const TERRAIN_HILLSHADE_LAYER_ID = 'tripmate-terrain-hillshade';
export const FALLBACK_EXTRUSION_HEIGHT_M = 10;

export const FEATURED_3D_CITIES: GlobePlace[] = [
  {
    id: 'city-hyderabad',
    name: 'Hyderabad',
    subtitle: 'Telangana · India',
    city: 'Hyderabad',
    region: 'Telangana',
    country: 'India',
    category: 'city',
    lat: 17.385,
    lng: 78.4867,
    description: 'Historic Deccan metropolis spanning Charminar, Hussain Sagar Lake, and HITEC City.',
    sourceName: 'OpenStreetMap / TripMate Catalog',
    detailRoute: '/weather?city=Hyderabad',
    bestSeason: 'October to February',
    defaultZoom: 15.2,
    defaultPitch: 56,
    defaultBearing: -24,
  },
  {
    id: 'city-mumbai',
    name: 'Mumbai',
    subtitle: 'Maharashtra · India',
    city: 'Mumbai',
    region: 'Maharashtra',
    country: 'India',
    category: 'city',
    lat: 18.922,
    lng: 72.8347,
    description: 'Arabian Sea financial capital framed by Marine Drive, Colaba, and South Mumbai heritage.',
    sourceName: 'OpenStreetMap / TripMate Catalog',
    detailRoute: '/weather?city=Mumbai',
    bestSeason: 'November to February',
    defaultZoom: 15.4,
    defaultPitch: 58,
    defaultBearing: 28,
  },
  {
    id: 'city-delhi',
    name: 'New Delhi',
    subtitle: 'Delhi · India',
    city: 'New Delhi',
    region: 'Delhi',
    country: 'India',
    category: 'city',
    lat: 28.6139,
    lng: 77.209,
    description: 'India’s capital centered on Kartavya Path, Connaught Place, and centuries of heritage.',
    sourceName: 'OpenStreetMap / TripMate Catalog',
    detailRoute: '/weather?city=Delhi',
    bestSeason: 'October to March',
    defaultZoom: 15.0,
    defaultPitch: 55,
    defaultBearing: -18,
  },
  {
    id: 'city-singapore',
    name: 'Singapore',
    subtitle: 'Central Region · Singapore',
    city: 'Singapore',
    region: 'Central',
    country: 'Singapore',
    category: 'city',
    lat: 1.2834,
    lng: 103.8607,
    description: 'Compact waterfront skyline centered on Marina Bay, Gardens by the Bay, and Downtown Core.',
    sourceName: 'OpenStreetMap / TripMate Catalog',
    detailRoute: '/weather?city=Singapore',
    bestSeason: 'February to April',
    defaultZoom: 15.5,
    defaultPitch: 60,
    defaultBearing: -32,
  },
  {
    id: 'city-london',
    name: 'London',
    subtitle: 'Greater London · United Kingdom',
    city: 'London',
    region: 'Greater London',
    country: 'United Kingdom',
    category: 'city',
    lat: 51.5074,
    lng: -0.1278,
    description: 'Thames-side capital featuring the City of London towers, Westminster, and historic districts.',
    sourceName: 'OpenStreetMap / TripMate Catalog',
    detailRoute: '/weather?city=London',
    bestSeason: 'May to September',
    defaultZoom: 15.4,
    defaultPitch: 58,
    defaultBearing: 22,
  },
  {
    id: 'city-new-york',
    name: 'New York',
    subtitle: 'Manhattan · United States',
    city: 'New York',
    region: 'New York',
    country: 'United States',
    category: 'city',
    lat: 40.758,
    lng: -73.9855,
    description: 'Midtown Manhattan skyline with dense skyscraper extrusions mapped in OpenStreetMap.',
    sourceName: 'OpenStreetMap / TripMate Catalog',
    detailRoute: '/weather?city=New+York',
    bestSeason: 'April to June & September to November',
    defaultZoom: 15.6,
    defaultPitch: 60,
    defaultBearing: 29,
  },
];

export const SAFE_MERCATOR_MAX_LAT = 85.051129;

export interface CameraTarget {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
}

export const GLOBE_INITIAL_CAMERA: CameraTarget = {
  center: [78.4867, 20.5937],
  zoom: 1.9,
  pitch: 0,
  bearing: 0,
};

export function getFreeMapStyle(id: FreeMapStyleId): FreeMapStyleOption {
  return FREE_MAP_STYLES.find((s) => s.id === id) ?? FREE_MAP_STYLES[0];
}

export function isFreeTileUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  const forbidden = [
    'googleapis.com',
    'maps.google',
    'mapbox.com',
    'api.mapbox',
    'cesium.com',
    'ion.cesium',
    'access_token=',
    'api_key=',
    'key=',
  ];
  if (forbidden.some((token) => lower.includes(token))) return false;
  return lower.startsWith('https://tiles.openfreemap.org/');
}

export function isValidCoord(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  if (!isValidCoord(a.lat, a.lng) || !isValidCoord(b.lat, b.lng)) return NaN;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) return 'Distance unavailable';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString('en-US')} km`;
}

export interface NearbyGlobePlace {
  place: GlobePlace;
  distanceKm: number;
}

export function findNearbyPlaces(
  center: { lat: number; lng: number },
  places: GlobePlace[],
  radiusKm: number,
  limit = 24
): NearbyGlobePlace[] {
  if (!isValidCoord(center.lat, center.lng) || !Number.isFinite(radiusKm) || radiusKm <= 0) {
    return [];
  }
  const results: NearbyGlobePlace[] = [];
  for (const place of places) {
    if (!isValidCoord(place.lat, place.lng)) continue;
    const distanceKm = haversineKm(center, place);
    if (Number.isFinite(distanceKm) && distanceKm <= radiusKm) {
      results.push({ place, distanceKm });
    }
  }
  results.sort((a, b) => a.distanceKm - b.distanceKm);
  return results.slice(0, limit);
}

export interface SimpleLineFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: {
      connectionType: string;
      disclaimer: string;
      totalDistanceKm: number;
    };
    geometry: {
      type: 'LineString';
      coordinates: Array<[number, number]>;
    };
  }>;
}

export interface SimplePointFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: {
      id: string;
      name: string;
      stopNumber: number;
      category: GlobePlaceCategory;
    };
    geometry: {
      type: 'Point';
      coordinates: [number, number];
    };
  }>;
}

export interface ItineraryRouteGeoJsonResult {
  lineGeoJson: SimpleLineFeatureCollection;
  stopsGeoJson: SimplePointFeatureCollection;
  validStopCount: number;
  totalDistanceKm: number;
  disclaimer: string;
}

export const STRAIGHT_LINE_DISCLAIMER =
  'Straight-line visual connection showing stop order — not road navigation or driving directions.';

export function buildItineraryRouteGeoJson(stops: GlobePlace[]): ItineraryRouteGeoJsonResult {
  const validStops = stops.filter((s) => isValidCoord(s.lat, s.lng));
  const coordinates = validStops.map((s) => [s.lng, s.lat] as [number, number]);

  let totalDistanceKm = 0;
  for (let i = 1; i < validStops.length; i += 1) {
    const seg = haversineKm(validStops[i - 1], validStops[i]);
    if (Number.isFinite(seg)) totalDistanceKm += seg;
  }

  const lineFeatures: SimpleLineFeatureCollection['features'] =
    coordinates.length >= 2
      ? [
          {
            type: 'Feature',
            properties: {
              connectionType: 'straight-line-order',
              disclaimer: STRAIGHT_LINE_DISCLAIMER,
              totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
            },
            geometry: {
              type: 'LineString',
              coordinates,
            },
          },
        ]
      : [];

  const stopFeatures: SimplePointFeatureCollection['features'] = validStops.map((s, idx) => ({
    type: 'Feature',
    properties: {
      id: s.id,
      name: s.name,
      stopNumber: s.stopNumber ?? idx + 1,
      category: s.category,
    },
    geometry: {
      type: 'Point',
      coordinates: [s.lng, s.lat],
    },
  }));

  return {
    lineGeoJson: {
      type: 'FeatureCollection',
      features: lineFeatures,
    },
    stopsGeoJson: {
      type: 'FeatureCollection',
      features: stopFeatures,
    },
    validStopCount: validStops.length,
    totalDistanceKm,
    disclaimer: STRAIGHT_LINE_DISCLAIMER,
  };
}

export interface BuildingHeightInfo {
  hasMeasuredHeight: boolean;
  heightMeters: number | null;
  minHeightMeters: number | null;
  levels: number | null;
  name: string | null;
  buildingType: string | null;
  sourceLabel: string;
}

function toFinitePositiveNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/\s*(m|meters|metres)$/i, '');
    const parsed = Number.parseFloat(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function toFiniteNonNegativeNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value.trim());
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return null;
}

/**
 * Inspects rendered vector tile properties for a building footprint without
 * fabricating measurements. Distinguishes real OpenMapTiles/OSM heights from
 * footprints missing height tags.
 */
export function extractBuildingHeightInfo(
  props: Record<string, unknown> | null | undefined
): BuildingHeightInfo {
  const safe = props ?? {};
  const renderHeight = toFinitePositiveNumber(safe.render_height);
  const explicitHeight = toFinitePositiveNumber(safe.height);
  const minHeight =
    toFiniteNonNegativeNumber(safe.render_min_height) ??
    toFiniteNonNegativeNumber(safe.min_height);
  const levels = toFinitePositiveNumber(safe['building:levels'] ?? safe.levels);
  const rawName = typeof safe.name === 'string' && safe.name.trim() ? safe.name.trim() : null;
  const rawType =
    typeof safe.building === 'string' && safe.building.trim() && safe.building !== 'yes'
      ? safe.building.trim()
      : typeof safe.class === 'string' && safe.class.trim()
      ? safe.class.trim()
      : null;

  const heightMeters = explicitHeight ?? renderHeight ?? null;
  const hasMeasuredHeight =
    explicitHeight !== null ||
    levels !== null ||
    (renderHeight !== null && renderHeight > 6);

  let sourceLabel = 'Estimated footprint extrusion (no height tag in OpenStreetMap)';
  if (explicitHeight !== null || (renderHeight !== null && renderHeight > 6)) {
    sourceLabel = 'Height attribute present in OpenStreetMap / OpenMapTiles vector tile';
  } else if (levels !== null) {
    sourceLabel = 'Level count present in OpenStreetMap (building:levels)';
  }

  return {
    hasMeasuredHeight,
    heightMeters,
    minHeightMeters: minHeight,
    levels,
    name: rawName,
    buildingType: rawType,
    sourceLabel,
  };
}

/**
 * Deterministic height- and class-based architectural fill colour expression.
 * Avoids loud "rainbow" buildings in favour of neutral limestone, slate,
 * sandstone, and muted glass-blue towers tailored per theme.
 */
export function buildBuildingColorExpression(styleId: FreeMapStyleId): unknown[] {
  const b = getThemePalette(styleId).buildings;
  const fallback = [
    'interpolate',
    ['linear'],
    ['coalesce', ['get', 'render_height'], FALLBACK_EXTRUSION_HEIGHT_M],
    0,
    b.neutralLow,
    45,
    b.neutralMid,
    140,
    b.neutralHigh,
  ];

  return [
    'match',
    ['downcase', ['to-string', ['coalesce', ['get', 'building'], ['get', 'class'], '']]],
    ['residential', 'apartments', 'house', 'detached', 'terrace', 'dormitory', 'semidetached_house', 'bungalow'],
    b.residential,
    ['commercial', 'retail', 'office', 'mall', 'supermarket', 'shop', 'kiosk', 'industrial', 'warehouse'],
    b.commercial,
    ['hotel', 'motel', 'hostel', 'resort', 'guest_house'],
    b.hotel,
    ['landmark', 'monument', 'cathedral', 'temple', 'mosque', 'church', 'shrine', 'chapel', 'synagogue', 'historic', 'castle', 'palace', 'civic', 'government', 'public', 'townhall', 'tower', 'stadium', 'train_station'],
    b.landmark,
    ['museum', 'theatre', 'theater', 'arts_centre', 'library', 'university', 'college', 'school', 'gallery', 'cinema', 'opera'],
    b.cultural,
    ['hospital', 'terminal', 'airport', 'transportation', 'aerodrome', 'glass', 'skyscraper'],
    b.modern,
    fallback,
  ];
}

export function build3DBuildingExtrusionLayer(
  styleId: FreeMapStyleId,
  sourceId = 'openmaptiles'
): LayerSpecification {
  const palette = getThemePalette(styleId);
  const fillColor = buildBuildingColorExpression(styleId);

  return {
    id: CUSTOM_3D_BUILDINGS_LAYER_ID,
    type: 'fill-extrusion',
    source: sourceId,
    'source-layer': 'building',
    minzoom: 12.8,
    filter: ['!', ['has', 'hide_3d']],
    paint: {
      'fill-extrusion-color': fillColor as unknown as string,
      'fill-extrusion-height': [
        'interpolate',
        ['linear'],
        ['zoom'],
        12.8,
        0,
        14.4,
        ['coalesce', ['get', 'render_height'], FALLBACK_EXTRUSION_HEIGHT_M],
      ],
      'fill-extrusion-base': [
        'interpolate',
        ['linear'],
        ['zoom'],
        12.8,
        0,
        14.4,
        ['coalesce', ['get', 'render_min_height'], 0],
      ],
      'fill-extrusion-opacity': [
        'interpolate',
        ['linear'],
        ['zoom'],
        12.8,
        0,
        13.7,
        palette.buildings.opacity,
      ],
      'fill-extrusion-vertical-gradient': true,
    },
  };
}

export function clampTerrainExaggeration(value: number, fallback = 1.35): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0.5, Math.min(2.5, Math.round(value * 20) / 20));
}

export function buildTerrainHillshadeLayer(
  styleId: FreeMapStyleId,
  sourceId: string,
  exaggeration = 1.35
): LayerSpecification {
  const t = getThemePalette(styleId).terrain;
  const clamped = clampTerrainExaggeration(exaggeration);
  const hillshadeIntensity = Math.min(0.65, Math.max(0.18, 0.22 + clamped * 0.16));

  return {
    id: TERRAIN_HILLSHADE_LAYER_ID,
    type: 'hillshade',
    source: sourceId,
    paint: {
      'hillshade-highlight-color': t.hillHighlight,
      'hillshade-shadow-color': t.hillShadow,
      'hillshade-accent-color': t.hillAccent,
      'hillshade-illumination-direction': 315,
      'hillshade-exaggeration': Number(hillshadeIntensity.toFixed(2)),
    },
  };
}

export interface DirectionalLightConfig {
  anchor: 'map' | 'viewport';
  color: string;
  intensity: number;
  position: [number, number, number];
}

export function getMulticolorLightConfig(styleId: FreeMapStyleId): DirectionalLightConfig {
  const g = getThemePalette(styleId).globe;
  return {
    anchor: 'map',
    color: g.lightColor,
    intensity: g.lightIntensity,
    position: [...g.lightPosition] as [number, number, number],
  };
}

/**
 * Computes a gentle solar-position directional light for MapLibre based on the
 * local hour of day (0–24). Always keeps legibility high on both daylight and
 * dark navigation styles instead of turning the globe pitch-black.
 */
export function getSolarLightConfig(
  styleId: FreeMapStyleId,
  hourOfDay?: number
): DirectionalLightConfig {
  const palette = getThemePalette(styleId);
  if (hourOfDay === undefined || !Number.isFinite(hourOfDay)) {
    return getMulticolorLightConfig(styleId);
  }
  const h = ((hourOfDay % 24) + 24) % 24;
  // Sweep sun azimuth smoothly eastward->westward through the day
  const azimuth = 105 + (h / 24) * 210;
  // Sun elevation peaks at noon (polar angle closer to zenith)
  const dayFactor = Math.max(0, Math.sin(((h - 6) / 12) * Math.PI));
  const polar = palette.isDark ? 48 : Math.round(62 - dayFactor * 26);

  if (palette.isDark) {
    return {
      anchor: 'map',
      color: dayFactor > 0.2 ? '#DCEAFF' : '#A8C4EA',
      intensity: Number((0.4 + dayFactor * 0.1).toFixed(2)),
      position: [1.35, Math.round(azimuth), polar],
    };
  }

  const warmGolden = h < 8.5 || h > 16.5;
  return {
    anchor: 'map',
    color: warmGolden ? '#FFEAD0' : palette.globe.lightColor,
    intensity: Number((0.42 + dayFactor * 0.12).toFixed(2)),
    position: [1.4, Math.round(azimuth), polar],
  };
}

export function getSkyConfigForStyle(
  styleId: FreeMapStyleId,
  atmosphereEnabled = true
): SkySpecification {
  const g = getThemePalette(styleId).globe;
  if (!atmosphereEnabled) {
    return {
      'sky-color': g.backdropOuter,
      'sky-horizon-blend': 0.2,
      'horizon-color': g.backdropInner,
      'horizon-fog-blend': 0.2,
      'fog-color': g.backdropInner,
      'fog-ground-blend': 0.1,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.18, 8, 0.08, 14, 0],
    };
  }
  return {
    'sky-color': g.skyColor,
    'sky-horizon-blend': g.skyHorizonBlend,
    'horizon-color': g.horizonColor,
    'horizon-fog-blend': g.horizonFogBlend,
    'fog-color': g.fogColor,
    'fog-ground-blend': g.fogGroundBlend,
    'atmosphere-blend': [
      'interpolate',
      ['linear'],
      ['zoom'],
      0,
      g.atmosphereZoom0,
      8,
      g.atmosphereZoom8,
      14,
      0,
    ],
  };
}

export interface GlobeBackdropStyle {
  background: string;
  limbGlow: string;
  showStars: boolean;
}

export function getGlobeBackdropConfig(styleId: FreeMapStyleId): GlobeBackdropStyle {
  const p = getThemePalette(styleId);
  return {
    background: `radial-gradient(circle at 50% 48%, ${p.globe.backdropInner} 0%, ${p.globe.backdropOuter} 72%)`,
    limbGlow: p.globe.limbGlow,
    showStars: p.isDark,
  };
}

interface StylePaintTarget {
  getStyle?: () => { layers?: LayerSpecification[] } | undefined;
  getLayer: (id: string) => unknown;
  setPaintProperty: (layerId: string, name: never, value: never) => unknown;
  setLight?: (light: DirectionalLightConfig) => unknown;
}

/**
 * Restyles OpenFreeMap vector layers in-place to apply the selected harmonious
 * cartographic preset (Natural, Modern, Vibrant, or Dark).
 */
export function applyMulticolorThemeToMap(
  map: StylePaintTarget,
  styleId: FreeMapStyleId,
  options?: { solarLightingEnabled?: boolean; hourOfDay?: number }
): void {
  const palette = getThemePalette(styleId);
  const t = palette.terrain;
  const r = palette.roads;
  const l = palette.labels;
  const b = palette.buildings;

  try {
    const light = options?.solarLightingEnabled
      ? getSolarLightConfig(styleId, options.hourOfDay)
      : getMulticolorLightConfig(styleId);
    map.setLight?.(light);
  } catch {
    // Graceful no-op on older WebGL contexts
  }

  const tryPaint = (layerId: string, prop: string, value: unknown) => {
    if (!map.getLayer(layerId)) return;
    try {
      map.setPaintProperty(layerId, prop as never, value as never);
    } catch {
      // Ignore immutable or mismatched layer properties
    }
  };

  // Terrain, Plains & Natural Landcover
  tryPaint('background', 'background-color', t.land);
  tryPaint('land', 'background-color', t.land);
  tryPaint('natural_earth', 'raster-opacity', [
    'interpolate',
    ['exponential', 1.35],
    ['zoom'],
    0,
    t.naturalEarthOpacity0,
    6,
    t.naturalEarthOpacity6,
  ]);
  tryPaint('natural_earth', 'raster-saturation', t.naturalEarthSaturation);
  tryPaint('park', 'fill-color', t.parks);
  tryPaint('park', 'fill-opacity', palette.isDark ? 0.8 : 0.88);
  tryPaint('park_outline', 'line-color', t.parkOutline);
  tryPaint('landcover_wood', 'fill-color', t.forests);
  tryPaint('landcover_wood', 'fill-opacity', palette.isDark ? 0.82 : 0.78);
  tryPaint('landcover_grass', 'fill-color', t.grass);
  tryPaint('landcover_grass', 'fill-opacity', palette.isDark ? 0.56 : 0.65);
  tryPaint('landcover_wetland', 'fill-color', t.wetland);
  tryPaint('landcover_sand', 'fill-color', t.sand);
  tryPaint('landcover_ice', 'fill-color', t.ice);
  tryPaint('landuse_pitch', 'fill-color', t.pitch);
  tryPaint('landuse_cemetery', 'fill-color', t.cemetery);
  tryPaint('landuse_residential', 'fill-color', t.residentialZone);
  tryPaint('landuse_residential', 'fill-opacity', palette.isDark ? 0.62 : 0.45);
  tryPaint('landuse_hospital', 'fill-color', t.hospitalZone);
  tryPaint('landuse_school', 'fill-color', t.schoolZone);

  // Mountains / Hillshade accents
  tryPaint('landcover_rock', 'fill-color', t.mountains);
  tryPaint('hillshade', 'hillshade-highlight-color', t.hillHighlight);
  tryPaint('hillshade', 'hillshade-shadow-color', t.hillShadow);
  tryPaint('hillshade', 'hillshade-accent-color', t.hillAccent);
  tryPaint(TERRAIN_HILLSHADE_LAYER_ID, 'hillshade-highlight-color', t.hillHighlight);
  tryPaint(TERRAIN_HILLSHADE_LAYER_ID, 'hillshade-shadow-color', t.hillShadow);
  tryPaint(TERRAIN_HILLSHADE_LAYER_ID, 'hillshade-accent-color', t.hillAccent);

  // Oceans & Waterways
  tryPaint('water', 'fill-color', t.water);
  tryPaint('waterway_river', 'line-color', t.river);
  tryPaint('waterway_other', 'line-color', t.river);
  tryPaint('waterway_tunnel', 'line-color', t.river);

  // 2D Footprints & 3D Extrusions (harmonious neutral/glass architectural palette)
  const buildingColorExpr = buildBuildingColorExpression(styleId);
  tryPaint('building', 'fill-color', buildingColorExpr);
  tryPaint('building', 'fill-outline-color', b.outline);
  tryPaint('building-top', 'fill-color', buildingColorExpr);
  tryPaint('building-top', 'fill-outline-color', b.outline);
  tryPaint('building-3d', 'fill-extrusion-color', buildingColorExpr);
  tryPaint('building-3d', 'fill-extrusion-opacity', [
    'interpolate',
    ['linear'],
    ['zoom'],
    13,
    0,
    14,
    b.opacity,
  ]);
  tryPaint('building-3d', 'fill-extrusion-vertical-gradient', true);
  tryPaint(CUSTOM_3D_BUILDINGS_LAYER_ID, 'fill-extrusion-color', buildingColorExpr);
  tryPaint(CUSTOM_3D_BUILDINGS_LAYER_ID, 'fill-extrusion-vertical-gradient', true);
  if (map.getLayer('building-extrusion')) {
    tryPaint('building-extrusion', 'fill-extrusion-color', buildingColorExpr);
    tryPaint('building-extrusion', 'fill-extrusion-opacity', b.opacity);
    tryPaint('building-extrusion', 'fill-extrusion-vertical-gradient', true);
  }

  // Refined Road Hierarchy (clear major roads without garish overpowering saturation)
  const motorwayLayers = [
    'road_motorway',
    'bridge_motorway',
    'tunnel_motorway',
    'road_motorway_link',
    'bridge_motorway_link',
    'tunnel_motorway_link',
  ];
  const primaryLayers = [
    'road_trunk_primary',
    'bridge_trunk_primary',
    'tunnel_trunk_primary',
    'road_link',
  ];
  const secondaryLayers = [
    'road_secondary_tertiary',
    'bridge_secondary_tertiary',
    'tunnel_secondary_tertiary',
  ];
  const minorLayers = ['road_minor', 'bridge_street', 'road_service_track'];
  const motorwayCasings = [
    'road_motorway_casing',
    'road_motorway_link_casing',
    'bridge_motorway_casing',
    'bridge_motorway_link_casing',
  ];
  const casingLayers = [
    'road_trunk_primary_casing',
    'road_secondary_tertiary_casing',
    'road_minor_casing',
    'road_link_casing',
    'bridge_trunk_primary_casing',
    'bridge_secondary_tertiary_casing',
    'bridge_street_casing',
  ];
  const railLayers = ['rail', 'rail_dash', 'bridge_rail', 'tunnel_rail'];

  for (const id of motorwayLayers) tryPaint(id, 'line-color', r.motorway);
  for (const id of primaryLayers) tryPaint(id, 'line-color', r.primary);
  for (const id of secondaryLayers) tryPaint(id, 'line-color', r.secondary);
  for (const id of minorLayers) tryPaint(id, 'line-color', r.minor);
  for (const id of motorwayCasings) tryPaint(id, 'line-color', r.motorwayCasing);
  for (const id of casingLayers) tryPaint(id, 'line-color', r.casing);
  for (const id of railLayers) tryPaint(id, 'line-color', r.rail);

  // Subtle readable labels tuned per theme (supports hyphen & underscore OpenFreeMap layer IDs)
  const layers = map.getStyle?.()?.layers ?? [];
  for (const layer of layers) {
    if (layer.type !== 'symbol' || layer.id.startsWith('tripmate-')) continue;
    if (/water_name|waterway_line_label/i.test(layer.id)) {
      tryPaint(layer.id, 'text-color', l.waterText);
      tryPaint(layer.id, 'text-halo-color', l.waterHalo);
      tryPaint(layer.id, 'text-halo-width', 1.25);
    } else if (/label_country|label_state|label_city|label_town|label_village|label_other|place_/i.test(layer.id)) {
      tryPaint(layer.id, 'text-color', l.placeText);
      tryPaint(layer.id, 'text-halo-color', l.placeHalo);
      tryPaint(layer.id, 'text-halo-width', 1.5);
    } else if (/highway[-_]name|road_name/i.test(layer.id)) {
      tryPaint(layer.id, 'text-color', l.roadText);
      tryPaint(layer.id, 'text-halo-color', l.roadHalo);
      tryPaint(layer.id, 'text-halo-width', 1.35);
    } else if (/park|poi|airport|aerodrome/i.test(layer.id)) {
      tryPaint(layer.id, 'text-color', l.poiText);
      tryPaint(layer.id, 'text-halo-color', l.poiHalo);
      tryPaint(layer.id, 'text-halo-width', 1.25);
    }
  }
}

export function detectLowPowerDevice(hints?: {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  reducedMotion?: boolean;
  screenWidth?: number;
}): boolean {
  const cores =
    hints?.hardwareConcurrency ??
    (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined);
  const memory =
    hints?.deviceMemory ??
    (typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined);
  const reduced = hints?.reducedMotion ?? prefersReducedMotion();
  const width =
    hints?.screenWidth ?? (typeof window !== 'undefined' ? window.innerWidth : undefined);

  if (reduced) return true;
  if (typeof cores === 'number' && cores > 0 && cores <= 4) return true;
  if (typeof memory === 'number' && memory > 0 && memory <= 4) return true;
  if (typeof width === 'number' && width > 0 && width < 520) return true;
  return false;
}

export function resolveEffectivePerformance(
  mode: MapPerformanceMode,
  isLowPowerDetected: boolean
): 'high' | 'low' {
  if (mode === 'high') return 'high';
  if (mode === 'low') return 'low';
  return isLowPowerDetected ? 'low' : 'high';
}

export function clampLatForMap(lat: number, fallback = GLOBE_INITIAL_CAMERA.center[1]): number {
  if (!Number.isFinite(lat)) return fallback;
  return Math.max(-SAFE_MERCATOR_MAX_LAT, Math.min(SAFE_MERCATOR_MAX_LAT, lat));
}

export function normalizeBearing(bearing: number, fallback = 0): number {
  if (!Number.isFinite(bearing)) return fallback;
  const wrapped = ((((bearing + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 ? 180 : wrapped;
}

export function sanitizeDurationMs(duration: unknown, fallback = 650): number {
  if (typeof duration !== 'number' || !Number.isFinite(duration)) return fallback;
  return Math.max(0, Math.min(5000, Math.round(duration)));
}

export function sanitizeCameraTarget(
  target: Partial<{
    center: [number, number] | { lng: number; lat: number } | null;
    zoom: number;
    pitch: number;
    bearing: number;
  }>,
  fallback: CameraTarget = GLOBE_INITIAL_CAMERA
): CameraTarget {
  let rawLng = fallback.center[0];
  let rawLat = fallback.center[1];
  if (Array.isArray(target.center) && target.center.length >= 2) {
    rawLng = target.center[0];
    rawLat = target.center[1];
  } else if (target.center && typeof target.center === 'object' && 'lng' in target.center && 'lat' in target.center) {
    rawLng = target.center.lng;
    rawLat = target.center.lat;
  }

  const validCenter = isValidCoord(rawLat, rawLng);
  const lng = validCenter ? Math.max(-180, Math.min(180, rawLng)) : fallback.center[0];
  const lat = validCenter ? clampLatForMap(rawLat, fallback.center[1]) : fallback.center[1];

  const zoom =
    typeof target.zoom === 'number' && Number.isFinite(target.zoom)
      ? Math.max(0.9, Math.min(19, target.zoom))
      : fallback.zoom;

  const pitch =
    typeof target.pitch === 'number' && Number.isFinite(target.pitch)
      ? Math.max(0, Math.min(75, target.pitch))
      : fallback.pitch;

  const bearing =
    typeof target.bearing === 'number' && Number.isFinite(target.bearing)
      ? normalizeBearing(target.bearing, fallback.bearing)
      : fallback.bearing;

  return {
    center: [lng, lat],
    zoom,
    pitch,
    bearing,
  };
}

export function sanitizeCoordinateList(
  coords: ReadonlyArray<[number, number]>
): Array<[number, number]> {
  const safe: Array<[number, number]> = [];
  for (const pair of coords) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const lng = pair[0];
    const lat = pair[1];
    if (!isValidCoord(lat, lng)) continue;
    safe.push([Math.max(-180, Math.min(180, lng)), clampLatForMap(lat)]);
  }
  return safe;
}

export function isDegenerateBounds(coords: ReadonlyArray<[number, number]>, epsilonDeg = 1e-5): boolean {
  if (coords.length < 2) return true;
  let minLng = coords[0][0];
  let maxLng = coords[0][0];
  let minLat = coords[0][1];
  let maxLat = coords[0][1];
  for (let i = 1; i < coords.length; i += 1) {
    const [lng, lat] = coords[i];
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return Math.abs(maxLng - minLng) < epsilonDeg && Math.abs(maxLat - minLat) < epsilonDeg;
}

export function computeFlightDurationMs(
  from: { lat: number; lng: number } | null,
  to: { lat: number; lng: number },
  reducedMotion: boolean,
  maxDurationMs = 2400
): number {
  if (reducedMotion) return 0;
  if (!from || !isValidCoord(from.lat, from.lng) || !isValidCoord(to.lat, to.lng)) {
    return sanitizeDurationMs(Math.min(1500, maxDurationMs), 1500);
  }
  const distKm = haversineKm(from, to);
  if (!Number.isFinite(distKm) || distKm < 0.25) return 650;
  const scaled = 820 + Math.sqrt(distKm) * 15;
  return Math.max(650, Math.min(sanitizeDurationMs(maxDurationMs, 2400), Math.round(scaled)));
}

export function getCityCameraOptions(place: GlobePlace, dimensionMode: GlobeDimensionMode): CameraTarget {
  return sanitizeCameraTarget({
    center: [place.lng, place.lat],
    zoom: place.defaultZoom ?? 15.2,
    pitch: dimensionMode === '3d' ? place.defaultPitch ?? 56 : 0,
    bearing: dimensionMode === '3d' ? place.defaultBearing ?? -20 : 0,
  });
}

export function detectWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getCategoryColor(category: GlobePlaceCategory, isSelected = false): string {
  const d = MULTICOLOR_MAP_PALETTE.destinations;
  if (isSelected) return d.selected;
  switch (category) {
    case 'temple':
    case 'sacred':
    case 'heritage':
      return d.heritage;
    case 'airport':
      return d.airport;
    case 'railway':
      return d.railway;
    case 'bus':
    case 'ferry':
      return d.bus;
    case 'hotel':
      return d.hotel;
    case 'restaurant':
      return d.restaurant;
    case 'nature':
    case 'user_location':
      return d.nature;
    case 'itinerary_stop':
      return d.itinerary;
    case 'attraction':
    case 'destination':
    case 'search_result':
    case 'city':
    default:
      return d.attraction;
  }
}

export function getCategoryForegroundColor(category: GlobePlaceCategory, isSelected = false): string {
  if (isSelected) return '#FFFFFF';
  switch (category) {
    case 'hotel':
      return '#111827';
    default:
      return '#FFFFFF';
  }
}
