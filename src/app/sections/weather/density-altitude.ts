import type { MetarObservation } from './aviation-report';
import { AIRFIELD_CATALOG } from './weather-map/airfield-catalog';

const ISA_PRESSURE_HPA = 1013.25;
const ISA_TEMPERATURE_K = 288.15;
const ISA_LAPSE_RATE = 0.0065;
const ISA_PRESSURE_EXPONENT = 5.25588;
const METERS_PER_FOOT = 0.3048;

export function densityAltitudeFt(
  { temperature, dewPoint, pressureHpa }: MetarObservation,
  stationCode: string | null,
): number | null {
  if (temperature === null || pressureHpa === null || pressureHpa <= 0) return null;
  if (!stationCode || stationCode === 'ZZZZ') return null;

  const elevationFt = AIRFIELD_CATALOG.find(
    ({ icaoCode }) => icaoCode === stationCode,
  )?.elevationFt;
  if (elevationFt == null) return null;

  // Invert the ISA altimeter relation to recover pressure at the reporting aerodrome.
  const pressureBase =
    (pressureHpa / ISA_PRESSURE_HPA) ** (1 / ISA_PRESSURE_EXPONENT) -
    (ISA_LAPSE_RATE * elevationFt * METERS_PER_FOOT) / ISA_TEMPERATURE_K;
  if (pressureBase <= 0) return null;
  const stationPressureHpa = ISA_PRESSURE_HPA * pressureBase ** ISA_PRESSURE_EXPONENT;

  // NWS virtual temperature correction. Assume dry air when dew point is missing.
  const dewPointC = Math.min(dewPoint ?? temperature, temperature);
  const vaporPressureHpa =
    dewPoint === null ? 0 : 6.11 * 10 ** ((7.5 * dewPointC) / (237.3 + dewPointC));
  if (vaporPressureHpa >= stationPressureHpa) return null;
  const virtualTemperatureK =
    (temperature + 273.15) / (1 - 0.378 * (vaporPressureHpa / stationPressureHpa));

  // Find the ISA altitude with the same air density (proportional to pressure / temperature).
  const densityRatio =
    (stationPressureHpa / ISA_PRESSURE_HPA) * (ISA_TEMPERATURE_K / virtualTemperatureK);
  const altitudeM =
    (ISA_TEMPERATURE_K / ISA_LAPSE_RATE) * (1 - densityRatio ** (1 / (ISA_PRESSURE_EXPONENT - 1)));
  return Math.round(altitudeM / METERS_PER_FOOT / 100) * 100 || 0;
}
