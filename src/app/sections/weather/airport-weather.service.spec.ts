import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AirportWeatherService, metarTemperature } from './airport-weather.service';

const AIRPORTS_URL = '/api/aviation/airports';

describe('AirportWeatherService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    vi.useRealTimers();
  });

  it('uses the same EMY feed for the airport catalogue and Larissa', () => {
    const airportWeather = TestBed.inject(AirportWeatherService);
    const http = TestBed.inject(HttpTestingController);
    expect(airportWeather.state().status).toBe('loading');

    vi.advanceTimersByTime(0);
    const request = http.expectOne(AIRPORTS_URL);
    expect(request.request.credentials).toBe('omit');
    request.flush({
      data: {
        createdAt: '2026-01-02T18:20:00Z',
        airports: [
          {
            location: {
              id: 0,
              name: 'Larissa',
              localName: 'Λάρισα',
              latitude: 39.65,
              longitude: 22.45,
            },
            metar: 'METAR LGLR 021750Z 30008KT 9999 FEW035 01/M04 Q1029=',
            taf: 'TAF LGLR 021700Z 0218/0303 02008KT 9999 FEW025=',
          },
          {
            location: {
              id: 0,
              name: 'Karpathos',
              localName: 'Κάρπαθος',
              latitude: 35.42,
              longitude: 27.15,
            },
            metar: 'LGKP NIL=',
            taf: 'TAF AMD LGKP 021700Z 0218/0303 32012KT 9999 FEW015=',
          },
          {
            location: {
              id: 0,
              name: 'Athens Hellinikon',
              localName: null,
              latitude: 37.89,
              longitude: 23.73,
            },
            metar: 'METAR 840 021800Z AUTO 35004KT //// 10/04 Q1020=',
            taf: null,
          },
        ],
      },
    });

    expect(airportWeather.larissa()).toMatchObject({
      id: 'LGLR',
      code: 'LGLR',
      metar: expect.stringContaining('METAR LGLR'),
      taf: expect.stringContaining('TAF LGLR'),
    });
    expect(airportWeather.state().publishedAt?.toISOString()).toBe('2026-01-02T18:20:00.000Z');
    expect(airportWeather.state().airports).toMatchObject([
      { id: 'LGLR' },
      { id: 'Karpathos', name: 'Κάρπαθος', code: 'LGKP', metar: null, taf: expect.any(String) },
      { id: 'Athens Hellinikon', code: '840', taf: null },
    ]);
  });

  it('keeps the airport list through an interruption and rejects another station’s report for Larissa', () => {
    const airportWeather = TestBed.inject(AirportWeatherService);
    const http = TestBed.inject(HttpTestingController);
    const location = {
      id: 0,
      name: 'Larissa',
      localName: 'Λάρισα',
      latitude: 39.65,
      longitude: 22.45,
    };
    const snapshot = (metar: string) => ({
      data: {
        createdAt: '2026-01-02T18:20:00Z',
        airports: [{ location, metar, taf: null }],
      },
    });

    vi.advanceTimersByTime(0);
    http.expectOne(AIRPORTS_URL).flush(snapshot('METAR LGLR 021750Z 30008KT 9999 01/M04 Q1029='));

    vi.advanceTimersByTime(5 * 60 * 1000);
    http.expectOne(AIRPORTS_URL).flush(null, { status: 503, statusText: 'Unavailable' });
    expect(airportWeather.state().status).toBe('error');
    expect(airportWeather.state().airports[0].id).toBe('LGLR');
    expect(airportWeather.larissa()).toBeUndefined();

    vi.advanceTimersByTime(5 * 60 * 1000);
    http.expectOne(AIRPORTS_URL).flush(snapshot('METAR LGBL 021750Z 30008KT 9999 04/M01 Q1029='));
    expect(airportWeather.state().status).toBe('ok');
    expect(airportWeather.larissa()?.metar).toBeNull();
  });
});

describe('metarTemperature', () => {
  it('preserves zero and negative temperatures and ignores remarks and missing values', () => {
    expect(metarTemperature('METAR LGLR 021750Z 30008KT CAVOK 00/M04 Q1029=')).toBe(0);
    expect(metarTemperature('METAR LGLR 021750Z 30008KT CAVOK M03/M04 Q1029=')).toBe(-3);
    expect(metarTemperature('METAR LGLR 021750Z 30008KT CAVOK ///// Q1029 RMK 02/03=')).toBeNull();
    expect(metarTemperature(null)).toBeNull();
  });
});
