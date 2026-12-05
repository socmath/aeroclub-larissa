import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AirportWeather, AirportWeatherService } from '../airport-weather.service';
import { LARISSA_AIRPORT } from '../weather-locations';
import { WeatherService } from '../weather.service';
import { AIRFIELD_CATALOG, nearbyWeatherStation, runwayBearings } from './airfield-catalog';
import { WeatherMap } from './weather-map';

const LARISSA_TAF: AirportWeather = {
  ...LARISSA_AIRPORT,
  metar: null,
  taf: 'TAF LGLR 041100Z 0412/0421 30008KT 9999 FEW020=',
};

describe('WeatherMap', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it('recovers indexed airports from matching station coordinates and filters the map', () => {
    const stations = [
      LARISSA_TAF,
      { ...LARISSA_TAF, id: 'Kalymnos', code: 'LGKY', latitude: 36, longitude: 26, taf: null },
      { ...LARISSA_TAF, id: 'Unlisted', code: 'LGXX', latitude: 38, longitude: 26, taf: null },
    ];
    const state = signal({
      status: 'loading',
      airports: [] as AirportWeather[],
      publishedAt: new Date('2026-12-04T11:00:00Z'),
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: AirportWeatherService, useValue: { state } },
        { provide: WeatherService, useValue: { state: signal({ status: 'loading' }) } },
      ],
    });
    const fixture = TestBed.createComponent(WeatherMap);
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;
    const category = view.querySelector<HTMLSelectElement>('#airfield-category')!;
    const location = view.querySelector<HTMLSelectElement>('#weather-location')!;
    const choose = (select: HTMLSelectElement, value: string) => {
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    const optionIds = () => [...location.options].map(({ value }) => value);
    const selectedMarker = () => view.querySelector('.weather-map-marker.is-selected');

    expect(location.value).toBe('4ZTER');
    expect(optionIds()).toHaveLength(31);
    state.update((snapshot) => ({ ...snapshot, status: 'ok', airports: stations }));
    fixture.detectChanges();

    expect(location.value).toBe('4ZTER');
    expect(optionIds()).toHaveLength(32);
    expect(view.querySelectorAll('.weather-map-marker')).toHaveLength(32);
    expect(optionIds()).toEqual(expect.arrayContaining(['AD3.81', 'ARNI', 'LGKY']));
    expect(optionIds()).not.toContain('LGAV');
    expect(optionIds()).not.toContain('LGXX');
    expect(optionIds()).not.toContain('TERP');
    expect(view.querySelector('.runway-bearings')?.textContent).toContain('170° / 350°');
    expect(view.querySelector('.frequencies')?.textContent).toContain('119.7 MHz');
    expect(view.querySelectorAll('.catalog-source a')).toHaveLength(2);
    expect(view.querySelector('.station-status')?.textContent).toContain('Κοντινός σταθμός ΕΜΥ');
    expect(view.querySelector('.report-code')?.textContent).toBe(LARISSA_TAF.taf);
    expect(view.querySelector('[aria-label="Παρατήρηση METAR"]')).toBeNull();

    choose(location, 'LGKY');
    expect(selectedMarker()?.getAttribute('title')).toBe('Kalymnos (LGKY)');
    expect(view.querySelector('.coordinates-source')?.textContent).toContain('ΕΜΥ');
    expect(view.querySelector('app-airport-reports')).toBeNull();

    choose(category, 'zzzz');
    expect(optionIds()).toContain('AGRI');
    expect(optionIds()).not.toContain('LGLR');
    expect(location.value).toBe('4ZTER');
    expect(view.querySelector('.weather-map-marker[title="Λάρισα (LGLR)"]')).toBeNull();

    choose(location, 'ARNI');
    expect(selectedMarker()?.getAttribute('title')).toBe('Άρνισσα (Παναγίτσα) (ZZZZ)');
    expect(view.textContent).toContain('θέση προς επαλήθευση');
    expect(view.textContent).toContain('08/26');
    expect(view.querySelector('app-airport-reports')).toBeNull();

    state.update((snapshot) => ({ ...snapshot, status: 'error' }));
    fixture.detectChanges();
    expect(location.value).toBe('ARNI');
    expect(view.textContent).toContain('Τα δελτία ΕΜΥ είναι προσωρινά μη διαθέσιμα.');

    choose(category, 'heliport');
    expect(optionIds()).toHaveLength(2);
    expect(selectedMarker()?.getAttribute('title')).toBe(
      location.selectedOptions[0].textContent?.trim(),
    );
    expect(view.textContent).toContain('Διάμετρος TLOF');
  });

  it('prefers reporting stations at the field and rejects distant or empty reports', () => {
    const field = AIRFIELD_CATALOG.find(({ id }) => id === 'LGLR')!;
    const position = field.position;
    const station = (id: string, latitude: number, taf = LARISSA_TAF.taf): AirportWeather => ({
      ...LARISSA_TAF,
      id,
      code: id,
      latitude,
      longitude: position.longitude,
      taf,
    });
    const nearest = station('LG01', position.latitude + 0.05);
    const farther = station('LG02', position.latitude - 0.1);
    const outsideRadius = station('LG03', position.latitude + 0.28);
    const empty = station('LG04', position.latitude + 0.01, null);

    expect(nearbyWeatherStation(field, [farther, nearest, empty])?.station).toBe(nearest);
    expect(nearbyWeatherStation(field, [outsideRadius, empty])).toBeNull();
    expect(nearbyWeatherStation(field, [nearest, LARISSA_TAF])).toMatchObject({
      station: LARISSA_TAF,
      onSite: true,
    });
    expect(runwayBearings('08C/26C')).toEqual([80, 260]);
    expect(runwayBearings('18/36')).toEqual([180, 360]);
    expect(runwayBearings('00/37')).toEqual([]);
  });
});
