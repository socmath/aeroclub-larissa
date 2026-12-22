import { AviationConditions, cloudCeiling, METERS_PER_STATUTE_MILE } from './aviation-report';
import type { Condition } from './weather-conditions';
import type { WeatherLocation } from './weather-locations';

const DAY_MS = 86_400_000;
const RAD = Math.PI / 180;
const FLIGHT_CATEGORIES = ['VFR', 'MVFR', 'IFR', 'LIFR'] as const;

export type AviationLocation = Pick<WeatherLocation, 'latitude' | 'longitude'>;

export function flightCategory(
  conditions: AviationConditions,
  ceiling: ReturnType<typeof cloudCeiling>,
) {
  const visibility = conditions.visibilityRange;
  if (
    !conditions.sky ||
    ceiling === 'unknown' ||
    !visibility ||
    !Number.isFinite(visibility.meters)
  )
    return null;
  const { meters, bound } = visibility;
  const miles = meters / METERS_PER_STATUTE_MILE;

  // AWC categories use statute miles and height above the aerodrome.
  const byCeiling =
    ceiling === null || ceiling > 3000 ? 0 : ceiling >= 1000 ? 1 : ceiling >= 500 ? 2 : 3;
  const exact = miles > 5 ? 0 : miles >= 3 ? 1 : miles >= 1 ? 2 : 3;
  const best =
    bound === 'exact'
      ? exact
      : bound === 'below'
        ? miles <= 1
          ? 3
          : miles <= 3
            ? 2
            : miles <= 5
              ? 1
              : 0
        : 0;
  const worst = bound === 'below' ? 3 : bound === 'above' && miles === 5 ? 0 : exact;
  return Math.max(byCeiling, best) === Math.max(byCeiling, worst)
    ? FLIGHT_CATEGORIES[Math.max(byCeiling, worst)]
    : null;
}

export function weatherAt(
  conditions: AviationConditions,
  isDay: boolean | undefined,
): (Condition & { partlyCloudy?: boolean }) | undefined {
  const phenomenon = conditions.weather?.icon === 'visibility' ? undefined : conditions.weather;
  const sky = conditions.sky;
  const condition = phenomenon ?? sky?.condition ?? conditions.weather;
  if (isDay === undefined || phenomenon || !sky) return condition;

  if (sky.condition?.icon === 'cloud_queue' || !sky.layers.length) {
    return {
      label: sky.condition?.label ?? sky.summary ?? $localize`Χωρίς σημαντική νέφωση`,
      icon: isDay ? 'wb_sunny' : 'brightness_3',
      color: isDay ? '#a85212' : '#50458b',
      partlyCloudy: sky.layers.length > 0,
    };
  }
  return condition;
}

export function solarDays(start: Date, end: Date, { latitude, longitude }: AviationLocation) {
  const days = [];
  const firstDay = Math.floor(+start / DAY_MS) * DAY_MS;
  const lastDay = Math.floor(+end / DAY_MS) * DAY_MS;

  // Use UTC dates on either side as solar noon can cross a UTC day boundary.
  for (let midnight = firstDay - DAY_MS; midnight <= lastDay + DAY_MS; midnight += DAY_MS) {
    const year = new Date(midnight).getUTCFullYear();
    const yearStart = Date.UTC(year, 0, 1);
    const gamma = (2 * Math.PI * (midnight - yearStart)) / (Date.UTC(year + 1, 0, 1) - yearStart);
    const eqTime =
      229.18 *
      (0.000075 +
        0.001868 * Math.cos(gamma) -
        0.032077 * Math.sin(gamma) -
        0.014615 * Math.cos(2 * gamma) -
        0.040849 * Math.sin(2 * gamma));
    const declination =
      0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma) -
      0.002697 * Math.cos(3 * gamma) +
      0.00148 * Math.sin(3 * gamma);
    const lat = latitude * RAD;
    // NOAA's sunrise/sunset approximation uses a zenith of 90.833°.
    const cosHourAngle =
      (Math.cos(90.833 * RAD) - Math.sin(lat) * Math.sin(declination)) /
      (Math.cos(lat) * Math.cos(declination));
    const polar = Math.abs(cosHourAngle) > 1;
    const daylightMinutes = (4 * Math.acos(Math.max(-1, Math.min(1, cosHourAngle)))) / RAD;
    const noon = 720 - 4 * longitude - eqTime;
    const sunrise = midnight + Math.round(noon - daylightMinutes) * 60_000;
    const sunset = midnight + Math.round(noon + daylightMinutes) * 60_000;
    days.push({ sunrise, sunset, polar });
  }
  return days;
}
