import {
  describePresentWeather,
  describeSky,
  PresentWeatherCodes,
  readPresentWeatherCodes,
} from './metar-conditions';
import type { Condition } from './weather-conditions';

export interface AviationWind {
  direction: number | null;
  variable: boolean;
  speed: number;
  gust: number | null;
  unit: string;
  range: string | null;
}

const CLOUD_AMOUNTS = {
  FEW: '1–2/8',
  SCT: '3–4/8',
  BKN: '5–7/8',
  OVC: '8/8',
  VV: null,
};
const HPA_PER_INHG = 33.8638866667;

interface CloudLayer {
  code: string;
  amount: string | null;
  height: number | null;
  type: string | null;
}

interface AviationSky {
  layers: readonly CloudLayer[];
  summary?: string;
  condition?: Condition;
}

export interface AviationConditions {
  wind?: AviationWind;
  visibility?: string;
  visibilityRange?: {
    meters: number;
    bound: 'exact' | 'at-least' | 'above' | 'below';
  };
  sky?: AviationSky;
  weather?: Condition;
  weatherCodes?: PresentWeatherCodes;
}

export interface MetarObservation {
  time: Date | null;
  conditions: AviationConditions;
  temperature: number | null;
  dewPoint: number | null;
  pressure: string | null;
  pressureHpa: number | null;
  cavok: boolean;
  snowClosure: boolean;
  windShear: readonly string[];
  trend: 'NOSIG' | readonly MetarTrendChange[] | null;
}

interface MetarTrendChange {
  indicator: 'BECMG' | 'TEMPO';
  timing: readonly string[];
  conditions: AviationConditions;
}

export function cloudCeiling(sky: AviationConditions['sky']): number | 'unknown' | null {
  const layers = sky?.layers.filter(({ code }) => /^(?:BKN|OVC|VV)$/.test(code));
  if (!layers?.length) return null;
  if (layers.some(({ height }) => height === null)) return 'unknown';
  return Math.min(...layers.map(({ height }) => height ?? 0));
}

export function readMetar(report: string, reference: Date): MetarObservation {
  const [observation, ...trends] = report
    .split(/\sRMK\b|=/, 1)[0]
    .trim()
    .split(/\s+(?=(?:BECMG|TEMPO|NOSIG)(?:\s|$))/);
  const time = /\b(\d{2})(\d{2})(\d{2})Z\b/.exec(observation);
  const temperature = observation.match(/(?:^|\s)(M?\d{2}|\/\/)\/(M?\d{2}|\/\/)?(?=\s|$)/);
  const pressure = observation.match(/(?:^|\s)([QA])(\d{4})(?=\s|$)/);
  const pressureValue = pressure ? Number(pressure[2]) : null;
  const pressureInHg = pressure?.[1] === 'A';

  return {
    time: time ? resolveReportTime(reference, time[1], time[2], time[3]) : null,
    conditions: readConditions(time ? observation.slice(time.index + time[0].length) : observation),
    cavok: /(?:^|\s)CAVOK(?=\s|$)/.test(observation),
    snowClosure: /(?:^|\s)(?:R\/)?SNOCLO(?=\s|$)/.test(observation),
    windShear: [
      ...observation.matchAll(/(?:^|\s)WS\s+(ALL\s+RWY|(?:RWY\s*|R)\d{2}[LCR]?)(?=\s|$)/g),
    ].map(([, location]) =>
      /^ALL\b/.test(location) ? $localize`Όλοι οι διάδρομοι` : location.replace(/^R(?:WY)?\s*/, 'RWY '),
    ),
    trend: readMetarTrend(trends),
    temperature: readDegrees(temperature?.[1]),
    dewPoint: readDegrees(temperature?.[2]),
    pressure:
      pressureValue === null
        ? null
        : pressureInHg
          ? (pressureValue / 100).toFixed(2) + ' inHg'
          : pressureValue + ' hPa',
    pressureHpa:
      pressureValue !== null && pressureInHg ? (pressureValue / 100) * HPA_PER_INHG : pressureValue,
  };
}

function readMetarTrend(groups: readonly string[]): MetarObservation['trend'] {
  if (!groups.length) return null;
  if (/^NOSIG(?:\s|$)/.test(groups[0])) return 'NOSIG';

  const labels = { FM: $localize`Από`, TL: $localize`Έως`, AT: $localize`Στις` };
  return groups.flatMap((group): MetarTrendChange[] => {
    const [indicator, ...tokens] = group.split(/\s+/);
    if (indicator !== 'BECMG' && indicator !== 'TEMPO') return [];

    const timing = tokens.flatMap((token) => {
      const time = /^(FM|TL|AT)((?:[01]\d|2[0-3])[0-5]\d|2400)$/.exec(token);
      if (!time) return [];
      const clock = time[2] === '2400' ? '0000' : time[2];
      return [
        `${labels[time[1] as keyof typeof labels]} ${clock.slice(0, 2)}:${clock.slice(2)} UTC`,
      ];
    });
    return [{ indicator, timing, conditions: readConditions(tokens.join(' ')) }];
  });
}
function readDegrees(value: string | undefined): number | null {
  return value && value !== '//' ? Number(value.replace('M', '-')) : null;
}

export function readConditions(text: string): AviationConditions {
  const tokens = text.trim().split(/\s+/);
  const result: AviationConditions = {};
  const wind = text.match(/(?:^|\s)(\d{3}|VRB|\/\/\/)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)(?=\s|$)/);

  if (wind) {
    const range = text.match(/(?:^|\s)(\d{3})V(\d{3})(?=\s|$)/);
    const units: Record<string, string> = { KT: 'kt', MPS: 'm/s', KMH: 'km/h' };
    result.wind = {
      direction: /^\d+$/.test(wind[1]) && Number(wind[1]) <= 360 ? Number(wind[1]) : null,
      variable: wind[1] === 'VRB',
      speed: Number(wind[2]),
      gust: wind[3] ? Number(wind[3]) : null,
      unit: units[wind[4]],
      range: range ? `${range[1]}°–${range[2]}°` : null,
    };
  }

  const visibility = readVisibility(text, tokens);
  if (visibility) Object.assign(result, visibility);

  const codes = readPresentWeatherCodes(tokens);
  const weather = describePresentWeather(codes);
  const noSignificantWeather = tokens.includes('CAVOK') || tokens.includes('NSW');
  if (codes.observed.size || codes.vicinity.size || noSignificantWeather)
    result.weatherCodes = codes;
  if (weather) {
    result.weather = weather;
  } else if (noSignificantWeather) {
    result.weather = { icon: 'visibility', color: '#315f7d', label: $localize`Χωρίς σημαντικά φαινόμενα` };
  }

  const sky = readSky(tokens);
  if (sky) result.sky = { ...sky, condition: describeSky(tokens) };
  return result;
}

export const METERS_PER_STATUTE_MILE = 1609.344;

function readVisibility(
  text: string,
  tokens: readonly string[],
): Pick<AviationConditions, 'visibility' | 'visibilityRange'> | undefined {
  if (tokens.includes('CAVOK')) {
    return { visibility: '≥ 10 km', visibilityRange: { meters: 10_000, bound: 'at-least' } };
  }

  const statuteMiles = text.match(
    /(?:^|\s)([MP]?)(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)SM(?=\s|$)/,
  );
  if (statuteMiles) {
    const [, qualifier, distance] = statuteMiles;
    const miles = distance.split(/\s+/).reduce((total, part) => {
      const [numerator, denominator = '1'] = part.split('/');
      return total + Number(numerator) / Number(denominator);
    }, 0);
    const sign = qualifier === 'P' ? '> ' : qualifier === 'M' ? '< ' : '';
    return {
      visibility: sign + distance + ' SM',
      visibilityRange: {
        meters: miles * METERS_PER_STATUTE_MILE,
        bound: qualifier === 'P' ? 'above' : qualifier === 'M' ? 'below' : 'exact',
      },
    };
  }

  const metric = text.match(/(?:^|\s)(\d{4})(?:NDV)?(?=\s|$)/);
  if (!metric) return;
  const meters = Number(metric[1]);
  if (meters === 9999) {
    return { visibility: '≥ 10 km', visibilityRange: { meters: 10_000, bound: 'at-least' } };
  }
  if (meters === 0)
    return { visibility: '< 50 m', visibilityRange: { meters: 50, bound: 'below' } };
  return {
    visibility: meters >= 1000 ? meters / 1000 + ' km' : meters + ' m',
    visibilityRange: { meters, bound: 'exact' },
  };
}

function readSky(tokens: readonly string[]): AviationSky | undefined {
  const layers: CloudLayer[] = [];
  for (const token of tokens) {
    const layer = token.match(/^(FEW|SCT|BKN|OVC|VV)(\d{3}|\/\/\/)(CB|TCU|\/\/\/)?$/);
    if (!layer) continue;
    const [, code, height, type] = layer;
    layers.push({
      code,
      amount: CLOUD_AMOUNTS[code as keyof typeof CLOUD_AMOUNTS],
      height: height === '///' ? null : Number(height) * 100,
      type: type === '///' ? null : (type ?? null),
    });
  }
  if (layers.length) return { layers };
  if (tokens.includes('CAVOK') || tokens.includes('NSC')) {
    return { layers, summary: $localize`Χωρίς σημαντική νέφωση` };
  }
  if (tokens.some((token) => /^(?:SKC|CLR|NCD)$/.test(token))) {
    return { layers, summary: $localize`Δεν αναφέρονται νέφη` };
  }
  return undefined;
}

export function resolveReportTime(
  reference: Date,
  day: string,
  hour: string,
  minute = '00',
): Date | null {
  const date = Number(day);
  const hours = Number(hour);
  const minutes = Number(minute);
  if (date < 1 || date > 31 || hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0))
    return null;

  const year = reference.getUTCFullYear();
  const month = reference.getUTCMonth();
  const candidates = [-1, 0, 1]
    .map((offset) => new Date(Date.UTC(year, month + offset, date)))
    .filter((candidate) => candidate.getUTCDate() === date);
  for (const candidate of candidates) candidate.setUTCHours(hours, minutes);
  candidates.sort((a, b) => Math.abs(+a - +reference) - Math.abs(+b - +reference));
  return candidates[0] ?? null;
}
