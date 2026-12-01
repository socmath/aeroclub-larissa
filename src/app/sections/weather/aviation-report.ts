import { describePresentWeather, describeSky, metarObservation } from './metar-conditions';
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
  sky?: AviationSky;
  weather?: Condition;
}

export interface MetarObservation {
  time: Date | null;
  conditions: AviationConditions;
  temperature: number | null;
  dewPoint: number | null;
  pressure: string | null;
}

export function readMetar(report: string, reference: Date): MetarObservation {
  const observation = metarObservation(report);
  const time = /\b(\d{2})(\d{2})(\d{2})Z\b/.exec(observation);
  const temperature = observation.match(/(?:^|\s)(M?\d{2}|\/\/)\/(M?\d{2}|\/\/)?(?=\s|$)/);
  const pressure = observation.match(/(?:^|\s)([QA])(\d{4})(?=\s|$)/);

  return {
    time: time ? resolveReportTime(reference, time[1], time[2], time[3]) : null,
    conditions: readConditions(time ? observation.slice(time.index + time[0].length) : observation),
    temperature: readDegrees(temperature?.[1]),
    dewPoint: readDegrees(temperature?.[2]),
    pressure: pressure
      ? pressure[1] === 'Q'
        ? Number(pressure[2]) + ' hPa'
        : (Number(pressure[2]) / 100).toFixed(2) + ' inHg'
      : null,
  };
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
  if (visibility) result.visibility = visibility;

  const weather = describePresentWeather(tokens);
  if (weather) {
    result.weather = weather;
  } else if (tokens.includes('CAVOK') || tokens.includes('NSW')) {
    result.weather = { icon: 'visibility', color: '#315f7d', label: 'Χωρίς σημαντικά φαινόμενα' };
  }

  const sky = readSky(tokens);
  if (sky) result.sky = { ...sky, condition: describeSky(tokens) };
  return result;
}

function readVisibility(text: string, tokens: readonly string[]): string | undefined {
  if (tokens.includes('CAVOK')) return '≥ 10 km';

  const statuteMiles = text.match(
    /(?:^|\s)([MP]?)(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)SM(?=\s|$)/,
  );
  if (statuteMiles) {
    const sign = statuteMiles[1] === 'P' ? '> ' : statuteMiles[1] === 'M' ? '< ' : '';
    return sign + statuteMiles[2] + ' SM';
  }

  const metric = text.match(/(?:^|\s)(\d{4})(?:NDV)?(?=\s|$)/);
  if (!metric) return;
  const meters = Number(metric[1]);
  if (meters === 9999) return '≥ 10 km';
  if (meters === 0) return '< 50 m';
  return meters >= 1000 ? meters / 1000 + ' km' : meters + ' m';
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
    return { layers, summary: 'Χωρίς σημαντική νέφωση' };
  }
  if (tokens.some((token) => /^(?:SKC|CLR|NCD)$/.test(token))) {
    return { layers, summary: 'Δεν αναφέρονται νέφη' };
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
