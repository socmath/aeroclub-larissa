import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, scan, switchMap, timer } from 'rxjs';
import { LARISSA_AIRPORT, WeatherLocation } from './weather-locations';

const AIRPORTS_URL = '/api/aviation/airports';
const REFRESH_MS = 5 * 60 * 1000;

interface EmyAirport {
  location: {
    name: string;
    localName: string | null;
    latitude: number;
    longitude: number;
  };
  metar: string | null;
  taf: string | null;
}

interface EmyResponse {
  data: { createdAt: string; airports: EmyAirport[] };
}

export interface AirportWeather extends WeatherLocation {
  metar: string | null;
  taf: string | null;
}

interface AirportWeatherState {
  status: 'loading' | 'ok' | 'error';
  airports: readonly AirportWeather[];
  publishedAt: Date | null;
}

const INITIAL_STATE: AirportWeatherState = {
  status: 'loading',
  airports: [],
  publishedAt: null,
};

@Injectable({ providedIn: 'root' })
export class AirportWeatherService {
  private readonly http = inject(HttpClient);

  readonly state = toSignal(
    timer(0, REFRESH_MS).pipe(
      switchMap(() =>
        this.http.get<EmyResponse>(AIRPORTS_URL, { credentials: 'omit', timeout: 10_000 }).pipe(
          map(toSnapshot),
          catchError(() => of(null)),
        ),
      ),
      scan(
        (previous, snapshot): AirportWeatherState =>
          snapshot ? { status: 'ok', ...snapshot } : { ...previous, status: 'error' },
        INITIAL_STATE,
      ),
    ),
    { initialValue: INITIAL_STATE },
  );

  readonly larissa = computed(() => {
    const { status, airports } = this.state();
    return status === 'ok' ? airports.find(({ id }) => id === LARISSA_AIRPORT.id) : undefined;
  });
}

function toSnapshot({ data }: EmyResponse): Omit<AirportWeatherState, 'status'> {
  const airports = data.airports.flatMap((entry) => {
    const { location, metar, taf } = entry;
    if (
      !location?.name ||
      !Number.isFinite(location.latitude) ||
      !Number.isFinite(location.longitude) ||
      Math.abs(location.latitude) > 90 ||
      Math.abs(location.longitude) > 180
    ) {
      return [];
    }

    // EMY's location.id is shared by many records. Use the airport name as its stable key.
    const metarCode = stationCode(metar);
    const tafCode = stationCode(taf);
    const isLarissa = location.name === 'Larissa';
    const code = isLarissa ? LARISSA_AIRPORT.code : (metarCode ?? tafCode);
    return [
      {
        id: isLarissa ? LARISSA_AIRPORT.id : location.name,
        code,
        name: isLarissa ? LARISSA_AIRPORT.name : location.localName?.trim() || location.name,
        latitude: location.latitude,
        longitude: location.longitude,
        metar: code && metarCode === code ? availableReport(metar) : null,
        taf: code && tafCode === code ? availableReport(taf) : null,
      },
    ];
  });

  const publishedAt = new Date(data.createdAt);
  return { airports, publishedAt: Number.isFinite(publishedAt.getTime()) ? publishedAt : null };
}

function stationCode(report: string | null): string | null {
  return (
    report
      ?.trim()
      .match(
        /^(?:(?:METAR|SPECI|TAF)\s+)?(?:(?:AMD|COR|RTD)\s+)*([A-Z]{4}|\d{3,5})(?=\s|=|$)/,
      )?.[1] ?? null
  );
}

function availableReport(report: string | null): string | null {
  const text = report?.trim();
  return text && !/\bNIL\s*=?$/.test(text) ? text : null;
}

export function metarTemperature(metar: string | null): number | null {
  const mainReport = metar?.split(/\sRMK\b/, 1)[0];
  const temperature = mainReport?.match(/(?:^|\s)(M?\d{2})\/(?:M?\d{2}|\/\/)?(?=\s|=|$)/)?.[1];
  return temperature ? Number(temperature.replace(/^M/, '-')) : null;
}
