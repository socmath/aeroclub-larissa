import { latLng } from 'leaflet';
import type { AirportWeather } from '../airport-weather.service';
import { TERPSITHEA, type WeatherLocation } from '../weather-locations';
import { indexes as rawIndexes } from './airfields-raw.json';
import dataset from './airfields.json';

type Coordinates = Pick<WeatherLocation, 'latitude' | 'longitude'>;

interface AirfieldPosition extends Coordinates {
  source: 'AIP' | 'ΕΛΑΟ' | 'Αερολέσχη Λάρισας' | 'ΕΜΥ';
  reviewRequired: boolean;
}

interface Runway {
  designator: string;
  lengthM: number | null;
  widthM: number | null;
  surface: string | null;
}

interface AirfieldSource {
  kind: string;
  url: string;
  document?: string;
  currentPageDiffChecked?: boolean;
  statusFlag: string | null;
  dataQuality: { coordinateReviewRequired: boolean } | null;
}

export const AIRFIELD_CATEGORY_LABELS = {
  AERODROME: 'Αεροδρόμιο',
  MILITARY_AERODROME: 'Στρατιωτικό αεροδρόμιο',
  PRIVATE_AIRFIELD: 'Ιδιωτικό πεδίο',
  ULM_AIRFIELD: 'Πεδίο υπερελαφρών',
  HELIPORT: 'Ελικοδρόμιο',
} as const;

type AirfieldCategory = keyof typeof AIRFIELD_CATEGORY_LABELS;

export interface Airfield {
  id: string;
  name: string;
  code: string | null;
  category: AirfieldCategory;
  icaoCode: string | null;
  aipReference: string | null;
  municipality: string | null;
  position: AirfieldPosition;
  elevationFt: number | null;
  runways: readonly Runway[];
  frequencies: readonly { service: string; value: string }[];
  operator: string | null;
  tlofDiameterM?: number;
  fatoDiameterM?: number;
  statusNote?: string;
  sources: readonly { label: string; url?: string }[];
}

export const AIRFIELD_FILTERS = [
  { id: 'all', label: 'Όλες οι κατηγορίες' },
  { id: 'aerodrome', label: 'Αεροδρόμια' },
  { id: 'military', label: 'Στρατιωτικά αεροδρόμια' },
  { id: 'zzzz', label: 'Πεδία ZZZZ' },
  { id: 'heliport', label: 'Ελικοδρόμια' },
  { id: 'category-b', label: 'Κατηγορία Β (AIP AD 1.6)' },
] as const;

export type AirfieldFilter = (typeof AIRFIELD_FILTERS)[number]['id'];

const MAX_WEATHER_DISTANCE_KM = 30;

// Correct the two mismatched names and codes in the supplied index using AIP AD 1.3-3.
const CORRECTED_AD2_CODES: Readonly<Record<string, string>> = {
  Kasos: 'LGKS',
  Kalymnos: 'LGKY',
};

export const AIRFIELD_CATALOG: readonly Airfield[] = dataset.records.map((record) => {
  const isTerpsithea = record.id === 'TERPSITHEA';
  const sources: readonly AirfieldSource[] = record.sources;
  const [primarySource] = sources;
  const { latitude, longitude, datum } = record.coordinates;

  return {
    id: isTerpsithea ? TERPSITHEA.id : record.id,
    name: isTerpsithea ? TERPSITHEA.name : (record.nameLocal ?? record.name),
    code: isTerpsithea ? TERPSITHEA.code : record.icaoCode,
    category: airfieldCategory(record.recordType),
    icaoCode: record.icaoCode,
    aipReference: record.aipSection,
    municipality: record.municipality,
    position: isTerpsithea
      ? {
          latitude: TERPSITHEA.latitude,
          longitude: TERPSITHEA.longitude,
          source: 'Αερολέσχη Λάρισας',
          reviewRequired: false,
        }
      : {
          latitude,
          longitude,
          source: primarySource.kind === 'AIP' ? 'AIP' : 'ΕΛΑΟ',
          reviewRequired:
            datum === 'NOT_WGS84' || (primarySource.dataQuality?.coordinateReviewRequired ?? false),
        },
    elevationFt: record.elevationFtAmsl,
    runways: record.runways,
    frequencies: record.frequencies.map(({ service, frequencyMHz, frequencyKHz }) => ({
      service: service === 'FIELD/LOCAL (as published)' ? 'Τοπική (ΕΛΑΟ)' : service,
      value: frequencyMHz != null ? `${frequencyMHz} MHz` : `${frequencyKHz} kHz`,
    })),
    operator: record.contact.operator,
    tlofDiameterM: record.heliportData?.TLOF.diameterM,
    fatoDiameterM: record.heliportData?.FATO.diameterM,
    statusNote: sourceStatusNote(record.aipIndexStatus, primarySource),
    sources: sources.map(({ kind, document, url }) => ({
      label: kind === 'ELAO' ? 'Κατάλογος ΕΛΑΟ' : (document ?? 'AIP'),
      url,
    })),
  };
});

const catalogIds = new Set(AIRFIELD_CATALOG.map(({ id }) => id));
const INDEXED_AIRPORTS: readonly Omit<Airfield, 'position'>[] = rawIndexes.ad2.flatMap(
  ({ icaoCode, name }) => {
    const code = CORRECTED_AD2_CODES[name] ?? icaoCode;
    if (catalogIds.has(code)) return [];

    return [
      {
        id: code,
        name,
        code,
        category: 'AERODROME',
        icaoCode: code,
        aipReference: `AD 2 ${code}`,
        municipality: null,
        elevationFt: null,
        runways: [],
        frequencies: [],
        operator: null,
        sources: [{ label: 'Ευρετήριο AIP AD 2' }],
      },
    ];
  },
);

export function indexedAirportsWithPositions(stations: readonly AirportWeather[]): Airfield[] {
  const stationLocations = new Map(stations.map((station) => [station.code, station]));
  return INDEXED_AIRPORTS.flatMap((airport) => {
    const station = stationLocations.get(airport.icaoCode);
    if (!station) return [];

    return [
      {
        ...airport,
        position: {
          latitude: station.latitude,
          longitude: station.longitude,
          source: 'ΕΜΥ',
          reviewRequired: false,
        },
      },
    ];
  });
}

export function matchesAirfieldFilter(airfield: Airfield, filter: AirfieldFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'aerodrome':
      return airfield.category === 'AERODROME';
    case 'military':
      return airfield.category === 'MILITARY_AERODROME';
    case 'zzzz':
      return (
        airfield.icaoCode === 'ZZZZ' ||
        (airfield.category === 'PRIVATE_AIRFIELD' && !airfield.icaoCode)
      );
    case 'heliport':
      return airfield.category === 'HELIPORT';
    case 'category-b':
      return airfield.aipReference?.startsWith('AD 1.6.') ?? false;
  }
}

export function nearbyWeatherStation(
  airfield: Airfield,
  stations: readonly AirportWeather[],
): { station: AirportWeather; distanceKm: number | null; onSite: boolean } | null {
  const available = stations.filter(({ metar, taf }) => metar || taf);
  const exact = available.find(({ code }) => code !== 'ZZZZ' && code && code === airfield.icaoCode);
  if (exact) return { station: exact, distanceKm: null, onSite: true };

  const { latitude, longitude } = airfield.position;
  const origin = latLng(latitude, longitude);
  const nearest = available.reduce<{ station: AirportWeather; distanceKm: number } | null>(
    (best, station) => {
      const distanceKm = origin.distanceTo(latLng(station.latitude, station.longitude)) / 1000;
      return distanceKm <= MAX_WEATHER_DISTANCE_KM && (!best || distanceKm < best.distanceKm)
        ? { station, distanceKm }
        : best;
    },
    null,
  );
  return nearest && { ...nearest, onSite: false };
}

export function runwayBearings(designator: string): number[] {
  return designator.split('/').flatMap((end) => {
    const match = /^(0?[1-9]|[12]\d|3[0-6])[LCR]?$/.exec(end.trim());
    return match ? [Number(match[1]) * 10] : [];
  });
}

function airfieldCategory(recordType: string): AirfieldCategory {
  switch (recordType) {
    case 'MILITARY_AERODROME':
    case 'PRIVATE_AIRFIELD':
    case 'ULM_AIRFIELD':
    case 'HELIPORT':
      return recordType;
    default:
      return 'AERODROME';
  }
}

function sourceStatusNote(
  aipIndexStatus: string | null,
  source: AirfieldSource,
): string | undefined {
  if (aipIndexStatus === 'CLOSED') return 'Κλειστό σύμφωνα με το ευρετήριο AIP AD 1.6.';
  if (source.statusFlag === 'OUT_OF_OPERATION') {
    return 'Εκτός λειτουργίας σύμφωνα με τον κατάλογο της ΕΛΑΟ.';
  }
  if (source.kind === 'ELAO') return 'Καταχώριση ΕΛΑΟ χωρίς επαλήθευση.';
  if (source.currentPageDiffChecked === false) return 'Στοιχεία από AIP 08/26.';
  return undefined;
}
