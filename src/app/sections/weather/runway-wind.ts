import type { AviationWind } from './aviation-report';

interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface RunwayOrientation {
  designator: string;
  trueBearings?: Readonly<Partial<Record<string, number>>>;
  thresholds?: readonly {
    end: string;
    coordinate: (Coordinates & { datum: string }) | null;
  }[];
}

export interface RunwayWindContext {
  runways: readonly RunwayOrientation[];
  onSite: boolean;
  stationDistanceKm?: number | null;
}

interface RunwayEnd {
  designator: string;
  bearing: number;
}

const RADIANS = Math.PI / 180;

export function runwayBearings(designator: string): number[] {
  return designator.split('/').flatMap((end) => {
    const match = /^(0?[1-9]|[12]\d|3[0-6])[LCR]?$/.exec(end.trim());
    return match ? [Number(match[1]) * 10] : [];
  });
}

export function trueRunwayEnds(runway: RunwayOrientation): readonly RunwayEnd[] {
  const [first, second, extra] = runway.designator.split('/');
  if (!first || !second || extra !== undefined) return [];

  const published = [first, second].map((designator) => ({
    designator,
    bearing: runway.trueBearings?.[designator],
  }));
  const [a, b] = [first, second].map(
    (end) => runway.thresholds?.find((threshold) => threshold.end === end)?.coordinate,
  );
  // Use only coordinate pairs on the same geographic datum.
  const hasThresholds =
    a?.datum === 'WGS84' &&
    b?.datum === 'WGS84' &&
    (a.latitude !== b.latitude || a.longitude !== b.longitude);
  const bearings = published.flatMap(({ designator, bearing }, index) => {
    const trueBearing = bearing ?? (hasThresholds ? (index ? azimuth(b, a) : azimuth(a, b)) : null);
    return trueBearing !== null && trueBearing >= 0 && trueBearing <= 360
      ? [{ designator, bearing: trueBearing }]
      : [];
  });
  return bearings.length === 2 ? bearings : [];
}

function azimuth(from: Coordinates, to: Coordinates): number {
  const fromLatitude = from.latitude * RADIANS;
  const toLatitude = to.latitude * RADIANS;
  const longitudeChange = (to.longitude - from.longitude) * RADIANS;
  const east = Math.sin(longitudeChange) * Math.cos(toLatitude);
  const north =
    Math.cos(fromLatitude) * Math.sin(toLatitude) -
    Math.sin(fromLatitude) * Math.cos(toLatitude) * Math.cos(longitudeChange);
  return (Math.atan2(east, north) / RADIANS + 360) % 360;
}

export function runwayWindComponents(wind: AviationWind, ends: readonly RunwayEnd[]) {
  const { direction, speed, variable } = wind;
  if (variable || direction === null || speed <= 0) return [];

  return ends.map(({ designator, bearing }) => {
    // METAR encodes where the wind comes from. Clockwise from the runway is from the right.
    const angle = (direction - bearing) * RADIANS;
    return {
      designator,
      longitudinal: Math.round(speed * Math.cos(angle)),
      crosswind: Math.round(speed * Math.sin(angle)),
    };
  });
}
