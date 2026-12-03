import { cloudCeiling } from './aviation-report';
import { AviationLocation, flightCategory, solarDays, weatherAt } from './aviation-weather';
import type { TafTimeline } from './taf-timeline';

const HOUR_MS = 3_600_000;

type SolarEvent = { time: Date; kind: 'sunrise' | 'sunset' };

export function tafHours(forecast: TafTimeline, location: AviationLocation | null) {
  const { start, end, periods, temperatures } = forecast;
  const daylight = location ? solarDays(start, end, location) : null;
  const sunEvents =
    daylight?.flatMap<SolarEvent>(({ sunrise, sunset, polar }) =>
      polar
        ? []
        : [
            { time: new Date(sunrise), kind: 'sunrise' },
            { time: new Date(sunset), kind: 'sunset' },
          ],
    ) ?? [];
  const base = periods.filter(({ kind }) => kind !== 'temporary' && kind !== 'probability');
  const alternatives = periods.filter(({ kind }) => kind === 'temporary' || kind === 'probability');
  const hours = [];

  for (let time = +start; time < +end; time += HOUR_MS) {
    const until = Math.min(time + HOUR_MS, +end);
    const overlapsHour = (period: { start: Date; end: Date }) =>
      +period.start < until && +period.end > time;
    const parts = base.filter(overlapsHour).map((period) => {
      const timestamp = Math.max(time, +period.start);
      const ceiling = cloudCeiling(period.conditions.sky);
      const isDay = daylight?.some(
        ({ sunrise, sunset }) => sunrise <= timestamp && timestamp < sunset,
      );
      return {
        period,
        time: new Date(timestamp),
        ceiling,
        category: period.kind === 'change' ? null : flightCategory(period.conditions, ceiling),
        weather: weatherAt(period.conditions, isDay),
      };
    });
    hours.push({
      time: new Date(time),
      until: new Date(until),
      parts,
      changes: [
        ...parts
          .filter(
            ({ period }) =>
              period.kind === 'change' || (period.kind === 'from' && +period.start >= time),
          )
          .map(({ period }) => period),
        ...alternatives.filter(overlapsHour),
      ],
      sunEvents: sunEvents.filter(({ time: at }) => time <= +at && +at < until),
      temperatures: temperatures.filter(
        ({ time: at }) => time <= +at && (+at < until || (+at === +end && until === +end)),
      ),
    });
  }
  return hours;
}
