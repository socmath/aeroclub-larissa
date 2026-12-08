import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AirportWeatherService } from '../weather/airport-weather.service';
import { WeatherSection } from '../weather/weather';
import { LARISSA_AIRPORT } from '../weather/weather-locations';
import { Hero } from './hero';

@Component({
  imports: [Hero, WeatherSection],
  template: '<app-hero /><app-weather />',
})
class WeatherPageFixture {}

describe('Homepage weather', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('updates both forecast cards from one request while keeping the airport report visible', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );

    const airport = {
      ...LARISSA_AIRPORT,
      metar: 'METAR LGLR 021750Z 30008KT CAVOK 01/M04 Q1029=',
      taf: null,
    };
    const publishedAt = new Date('2026-01-02T18:20:00Z');
    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AirportWeatherService,
          useValue: {
            state: signal({ status: 'ok', airports: [airport], publishedAt }),
            larissa: signal(airport),
          },
        },
      ],
    });

    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(WeatherPageFixture);
    const page: HTMLElement = fixture.nativeElement;
    const flushForecast = (temperature: number, weathercode: number) => {
      const time = Math.floor(publishedAt.getTime() / 3_600_000) * 3600;
      http
        .expectOne(({ url }) => url === 'https://api.open-meteo.com/v1/forecast')
        .flush({
          current_weather: { time, temperature, weathercode, winddirection: 90, windspeed: 3 },
          hourly: { time: [time], visibility: [10_000] },
          daily: {
            temperature_2m_min: [12],
            temperature_2m_max: [20],
            precipitation_sum: [0],
            sunrise: [time - 36_000],
            sunset: [time - 3600],
          },
        });
      fixture.detectChanges();
    };

    fixture.detectChanges();
    expect(page.querySelector('#weather-title')?.textContent).toBe('Καιρός πεδίου Τερψιθέας');
    expect(page.querySelector('#airport-map a')?.getAttribute('href')).toBe('/airports');
    expect(page.querySelector('.weather-metar code')?.textContent).toBe(airport.metar);
    expect(page.querySelector('.weather-temperature')).toBeNull();
    for (const block of await fixture.getDeferBlocks()) {
      await block.render(DeferBlockState.Complete);
    }
    expect(page.querySelector('.weather-metar app-metar-pressure')).toBeNull();
    const observed = page.querySelector('#metar')!;
    expect(observed.querySelector('.report-code')?.textContent).toBe(airport.metar);
    expect(
      [...observed.querySelectorAll('.runway-end-label')].map((label) => label.textContent?.trim()),
    ).toEqual(['17', '35']);
    expect(observed.querySelector('.runway-caption')?.textContent).toContain(
      'Άνεμος κοντινού σταθμού',
    );
    expect(observed.querySelector('.runway-components')).toBeNull();
    const pressure = observed.querySelector('.wind app-metar-pressure')!;
    expect(pressure.querySelector('dd')?.textContent).toBe('1029 hPa');
    expect(pressure.querySelector('.nearby-station small')?.textContent).toBe('LGLR - 10.6 km');
    expect(observed.querySelector('.measurements')?.textContent).toMatch(
      /Ύψος πυκνότητας\s*≈ -1900 ft/,
    );

    vi.advanceTimersByTime(0);
    flushForecast(18.2, 3);
    expect(page.querySelector('.weather-temperature')?.textContent).toBe('18°C');
    expect(page.querySelector('.forecast-summary strong')?.textContent).toBe('18°C');
    expect(page.querySelector('.weather-reading')?.textContent).toContain('Συννεφιασμένος');
    expect(page.querySelector('.forecast-summary')?.textContent).toContain('Συννεφιασμένος');

    vi.advanceTimersByTime(30 * 60 * 1000);
    flushForecast(16, 45);
    expect(page.querySelector('.weather-reading')?.textContent).toContain('16°C');
    expect(page.querySelector('.forecast-summary')?.textContent).toContain('16°C');
    expect(page.querySelector('.weather-reading')?.textContent).toContain('Ομίχλη');
    expect(page.querySelector('.forecast-summary')?.textContent).toContain('Ομίχλη');
    expect(page.querySelector('.weather-metar code')?.textContent).toBe(airport.metar);
    http.verify();
  });
});
