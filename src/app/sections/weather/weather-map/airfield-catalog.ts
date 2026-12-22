import { SITE_IN_ENGLISH } from '../../../core/site-locale';
import type { AirportWeather } from '../airport-weather.service';
import type { RunwayOrientation } from '../runway-wind';
import { TERPSITHEA, type WeatherLocation } from '../weather-locations';
import dataset from './airfields.json';

type Coordinates = Pick<WeatherLocation, 'latitude' | 'longitude'>;

interface AirfieldPosition extends Coordinates {
  source: string;
  reviewRequired: boolean;
}

interface Runway extends RunwayOrientation {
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
  AERODROME: $localize`Πολιτική χρήση`,
  MILITARY_AERODROME: $localize`Στρατιωτικό αεροδρόμιο`,
  PRIVATE_AIRFIELD: $localize`Ιδιωτικό πεδίο`,
  ULM_AIRFIELD: $localize`Πεδίο υπερελαφρών`,
} as const;

type AirfieldCategory = keyof typeof AIRFIELD_CATEGORY_LABELS;

export interface Airfield {
  id: string;
  name: string;
  alternateName?: string;
  code: string | null;
  categories: readonly AirfieldCategory[];
  icaoCode: string | null;
  aipReference: string | null;
  municipality: string | null;
  position: AirfieldPosition;
  elevationFt: number | null;
  runways: readonly Runway[];
  frequencies: readonly { service: string; value: string }[];
  operator: string | null;
  statusNote?: string;
  sources: readonly { label: string; url?: string }[];
}

export const AIRFIELD_FILTERS = [
  { id: 'all', label: $localize`Όλες οι κατηγορίες` },
  { id: 'aerodrome', label: $localize`Αεροδρόμια` },
  { id: 'zzzz', label: $localize`Πεδία ZZZZ` },
] as const;

export type AirfieldFilter = (typeof AIRFIELD_FILTERS)[number]['id'];

const MAX_WEATHER_DISTANCE_KM = 30;

const CIVIL_MILITARY_CATEGORIES: readonly AirfieldCategory[] = ['AERODROME', 'MILITARY_AERODROME'];
const { source: classificationSource, airports } = dataset.civilMilitaryAerodromes;
const civilMilitaryAirportCodes = new Set(airports.map(({ icaoCode }) => icaoCode));
const aerodromeRecords = dataset.records.filter(({ recordType }) => recordType !== 'HELIPORT');

export const AIRFIELD_CATALOG: readonly Airfield[] = aerodromeRecords.map((record) => {
  const isTerpsithea = record.id === 'TERPSITHEA';
  const isCivilMilitary =
    record.icaoCode !== null && civilMilitaryAirportCodes.has(record.icaoCode);
  const sources: readonly AirfieldSource[] = record.sources;
  const [primarySource] = sources;
  const greekName = record.nameLocal ?? record.name;
  const englishName = record.nameEn ?? record.name;
  const { latitude, longitude, datum } = record.coordinates;

  return {
    id: isTerpsithea ? TERPSITHEA.id : record.id,
    name: isTerpsithea ? TERPSITHEA.name : SITE_IN_ENGLISH ? englishName : greekName,
    alternateName: SITE_IN_ENGLISH ? greekName : englishName,
    code: isTerpsithea ? TERPSITHEA.code : record.icaoCode,
    categories: isCivilMilitary
      ? CIVIL_MILITARY_CATEGORIES
      : (record.categories?.map(airfieldCategory) ?? [airfieldCategory(record.recordType)]),
    icaoCode: record.icaoCode,
    aipReference: record.aipSection,
    municipality: SITE_IN_ENGLISH ? (record.municipalityEn ?? record.municipality) : record.municipality,
    position: isTerpsithea
      ? {
          latitude: TERPSITHEA.latitude,
          longitude: TERPSITHEA.longitude,
          source: $localize`Αερολέσχη Λάρισας`,
          reviewRequired: false,
        }
      : {
          latitude,
          longitude,
          source: primarySource.kind === 'AIP' ? 'AIP' : $localize`ΕΛΑΟ`,
          reviewRequired:
            datum === 'NOT_WGS84' || (primarySource.dataQuality?.coordinateReviewRequired ?? false),
        },
    elevationFt: record.elevationFtAmsl,
    runways: record.runways,
    frequencies: record.frequencies.map(({ service, frequencyMHz, frequencyKHz }) => ({
      service: service === 'FIELD/LOCAL (as published)' ? $localize`Τοπική (ΕΛΑΟ)` : service,
      value: frequencyMHz != null ? `${frequencyMHz} MHz` : `${frequencyKHz} kHz`,
    })),
    operator: SITE_IN_ENGLISH ? (record.contact.operatorEn ?? record.contact.operator) : record.contact.operator,
    statusNote: sourceStatusNote(record.aipIndexStatus, primarySource),
    sources: [
      ...sources.map(({ kind, document, url }) => ({
        label: kind === 'ELAO' ? $localize`Κατάλογος ΕΛΑΟ` : (document ?? 'AIP'),
        url,
      })),
      ...(isCivilMilitary
        ? [{ ...classificationSource, label: $localize`AIP Ελλάδας 10/26 · Ομαδοποίηση I/MIL` }]
        : []),
    ],
  };
});

export function matchesAirfieldFilter(airfield: Airfield, filter: AirfieldFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'aerodrome':
      return (
        airfield.categories.includes('AERODROME') ||
        airfield.categories.includes('MILITARY_AERODROME')
      );
    case 'zzzz':
      return (
        airfield.icaoCode === 'ZZZZ' ||
        (airfield.categories.includes('PRIVATE_AIRFIELD') && !airfield.icaoCode)
      );
  }
}

export function greatCircleDistanceKm(from: Coordinates, to: Coordinates): number {
  const radians = Math.PI / 180;
  const latitudeDelta = ((to.latitude - from.latitude) * radians) / 2;
  const longitudeDelta = ((to.longitude - from.longitude) * radians) / 2;
  const haversine =
    Math.sin(latitudeDelta) ** 2 +
    Math.cos(from.latitude * radians) *
      Math.cos(to.latitude * radians) *
      Math.sin(longitudeDelta) ** 2;
  const arc = 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(Math.max(0, 1 - haversine)));
  return 6371 * arc;
}

export function nearbyWeatherStation(
  airfield: Airfield,
  stations: readonly AirportWeather[],
): { station: AirportWeather; distanceKm: number | null; onSite: boolean } | null {
  const available = stations.filter(({ metar, taf }) => metar || taf);
  const exact = available.find(({ code }) => code !== 'ZZZZ' && code && code === airfield.icaoCode);
  if (exact) return { station: exact, distanceKm: null, onSite: true };

  const nearest = available.reduce<{ station: AirportWeather; distanceKm: number } | null>(
    (best, station) => {
      const distanceKm = greatCircleDistanceKm(airfield.position, station);
      return distanceKm <= MAX_WEATHER_DISTANCE_KM && (!best || distanceKm < best.distanceKm)
        ? { station, distanceKm }
        : best;
    },
    null,
  );
  return nearest && { ...nearest, onSite: false };
}

function airfieldCategory(recordType: string): AirfieldCategory {
  switch (recordType) {
    case 'MILITARY_AERODROME':
    case 'PRIVATE_AIRFIELD':
    case 'ULM_AIRFIELD':
      return recordType;
    default:
      return 'AERODROME';
  }
}

function sourceStatusNote(
  aipIndexStatus: string | null,
  source: AirfieldSource,
): string | undefined {
  if (aipIndexStatus === 'CLOSED') return $localize`Κλειστό σύμφωνα με το ευρετήριο AIP AD 1.6.`;
  if (source.statusFlag === 'OUT_OF_OPERATION') {
    return $localize`Εκτός λειτουργίας σύμφωνα με τον κατάλογο της ΕΛΑΟ.`;
  }
  if (source.kind === 'ELAO') return $localize`Καταχώριση ΕΛΑΟ χωρίς επαλήθευση.`;
  if (source.currentPageDiffChecked === false) return $localize`Στοιχεία από AIP 08/26.`;
  return undefined;
}
