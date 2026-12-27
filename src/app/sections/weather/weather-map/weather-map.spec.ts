import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatAutocomplete } from '@angular/material/autocomplete';
import { MatDialog } from '@angular/material/dialog';
import { MatSelect } from '@angular/material/select';
import { By } from '@angular/platform-browser';
import { environment } from '../../../../environments/environment';
import { AirportWeather, AirportWeatherService } from '../airport-weather.service';
import { runwayBearings, trueRunwayEnds } from '../runway-wind';
import { LARISSA_AIRPORT } from '../weather-locations';
import { WeatherService } from '../weather.service';
import { AIRFIELD_CATALOG, matchesAirfieldFilter, nearbyWeatherStation } from './airfield-catalog';
import { WeatherMap } from './weather-map';

const LARISSA_TAF: AirportWeather = {
  ...LARISSA_AIRPORT,
  metar: null,
  taf: 'TAF LGLR 041100Z 0412/0421 30008KT 9999 FEW020=',
};

const mapSettings = {
  googleMapsApiKey: environment.googleMapsApiKey,
  googleMapsMapId: environment.googleMapsMapId,
};

function mapSelect(fixture: ComponentFixture<WeatherMap>, id: string): MatSelect {
  return fixture.debugElement.query(By.css(`#${id}`)).injector.get(MatSelect);
}

function selectOptionElement(select: MatSelect, value: string): HTMLElement {
  const option = select.options.find((item) => item.value === value)!;
  return document.getElementById(option.id)!;
}

function chooseOption(fixture: ComponentFixture<WeatherMap>, select: MatSelect, value: string) {
  select.open();
  fixture.detectChanges();
  selectOptionElement(select, value).click();
  fixture.detectChanges();
}

describe('WeatherMap', () => {
  beforeEach(() => {
    environment.googleMapsApiKey = '';
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    Object.assign(environment, mapSettings);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows published airports before weather reports arrive and filters the map', async () => {
    const corfuTaf = 'TAF LGKR 041100Z 0412/0421 30008KT 9999 FEW020=';
    const stations = [
      LARISSA_TAF,
      { ...LARISSA_TAF, id: 'Corfu', code: 'LGKR', taf: corfuTaf },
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
    const canvas = view.querySelector<HTMLElement>('.weather-map-canvas')!;
    vi.spyOn(canvas, 'clientWidth', 'get').mockReturnValue(800);
    vi.spyOn(canvas, 'clientHeight', 'get').mockReturnValue(500);
    const { Map: LeafletMap } = await import('leaflet');
    const flyTo = vi.spyOn(LeafletMap.prototype, 'flyTo').mockImplementation(function (
      this: InstanceType<typeof LeafletMap>,
      center,
      zoom,
    ) {
      return this.setView(center, zoom, { animate: false });
    });
    const category = mapSelect(fixture, 'airfield-category');
    const location = view.querySelector<HTMLInputElement>('#weather-location')!;
    const locationButton = view.querySelector<HTMLButtonElement>(
      '.weather-location-search button',
    )!;
    const locations = fixture.debugElement
      .query(By.directive(MatAutocomplete))
      .injector.get(MatAutocomplete);
    const locationOption = (id: string) =>
      document.getElementById(locations.options.find(({ value }) => value?.id === id)!.id)!;
    const openLocations = () => {
      location.click();
      fixture.detectChanges();
    };
    const chooseLocation = (id: string) => {
      openLocations();
      locationOption(id).click();
      fixture.detectChanges();
    };
    const searchLocations = (text: string) => {
      location.value = text;
      location.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    };
    const optionIds = () =>
      locations.options.filter(({ disabled }) => !disabled).map(({ value }) => value.id);
    const selectedMarker = () => view.querySelector('.weather-map-marker.is-selected');

    expect(category.options.map(({ viewValue }) => viewValue)).toEqual([
      'Όλες οι κατηγορίες',
      'Αεροδρόμια',
      'Πεδία ZZZZ',
    ]);
    expect(location.value).toBe('Πεδίο Τερψιθέας (ZZZZ)');
    expect(optionIds()).toHaveLength(AIRFIELD_CATALOG.length);
    expect(optionIds()).toEqual(expect.arrayContaining(['LGAV', 'LGKJ', 'LGKR', 'LGKV', 'LGZA']));
    expect(optionIds()).not.toContain('AD3.81');
    expect(optionIds()).not.toContain('AD3.82');
    const stylesheet = await vi.waitFor(() => {
      const link = document.head.querySelector('link[href$="assets/leaflet/leaflet.css"]');
      expect(link).not.toBeNull();
      return link!;
    });
    stylesheet.dispatchEvent(new Event('load'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(view.querySelectorAll('.weather-map-marker')).toHaveLength(AIRFIELD_CATALOG.length);
    });
    expect(view.querySelector('.map-type-toggle')).toBeNull();
    locationButton.click();
    fixture.detectChanges();
    expect(location.getAttribute('aria-expanded')).toBe('true');
    expect(locationOption('4ZTER').getAttribute('aria-selected')).toBe('true');
    expect(location.selectionEnd).toBe(location.value.length);
    searchLocations('κερκυρα');
    expect(optionIds()).toEqual(['LGKR']);
    expect(locationButton.getAttribute('aria-label')).toBe('Διαγραφή αναζήτησης');
    expect(view.querySelectorAll('.weather-map-marker')).toHaveLength(AIRFIELD_CATALOG.length);
    expect(locationButton.querySelector('mat-icon')?.textContent?.trim()).toBe('close');
    searchLocations('lg');
    expect(optionIds()).toContain('LGKR');
    expect(optionIds()).not.toContain('4ZTER');
    searchLocations('  lgkr ');
    expect(optionIds()).toEqual(['LGKR']);
    searchLocations('ΘΗΒΑ');
    expect(optionIds()).toEqual(expect.arrayContaining(['DIME', 'IKAR', 'PERN']));
    expect(optionIds()).toHaveLength(3);
    expect(locationOption('DIME').textContent).toContain('Θήβα');
    searchLocations('xxxxx');
    expect(optionIds()).toEqual([]);
    expect(locations.panel.nativeElement.textContent).toContain('Δεν βρέθηκαν τοποθεσίες.');
    searchLocations('');
    expect(optionIds()).toHaveLength(AIRFIELD_CATALOG.length);
    expect(locationButton.getAttribute('aria-label')).toBe('Λίστα τοποθεσιών');
    searchLocations('lgkr');
    locationButton.click();
    fixture.detectChanges();
    expect(location.value).toBe('');
    expect(location.getAttribute('aria-expanded')).toBe('true');
    expect(optionIds()).toHaveLength(AIRFIELD_CATALOG.length);
    expect(locationButton.getAttribute('aria-label')).toBe('Λίστα τοποθεσιών');
    searchLocations('lgkr');
    locationOption('LGKR').click();
    fixture.detectChanges();
    const corfu = AIRFIELD_CATALOG.find(({ id }) => id === 'LGKR')!.position;
    expect(flyTo).toHaveBeenLastCalledWith([corfu.latitude, corfu.longitude], 10, {
      duration: 0.85,
    });
    expect(locationButton.getAttribute('aria-label')).toBe('Λίστα τοποθεσιών');
    expect(selectedMarker()?.getAttribute('aria-label')).toBe(
      'Κέρκυρα / Ιωάννης Καποδίστριας (LGKR)',
    );
    expect(view.querySelector('.coordinates-source')?.textContent).toContain('AIP');
    expect(view.querySelector('.runway-surface')?.textContent).toContain('2373 × 45 m');
    const position = view.querySelector('.coordinates-source')?.parentElement?.textContent;
    state.update((snapshot) => ({ ...snapshot, status: 'ok', airports: stations }));
    fixture.detectChanges();

    expect(location.value).toBe('Κέρκυρα / Ιωάννης Καποδίστριας (LGKR)');
    expect(view.querySelector('.coordinates-source')?.parentElement?.textContent).toBe(position);
    expect(view.querySelector('.report-code')?.textContent).toBe(corfuTaf);
    expect(optionIds().filter((id) => id === 'LGKR')).toHaveLength(1);
    expect(view.querySelectorAll('.weather-map-marker')).toHaveLength(AIRFIELD_CATALOG.length);

    chooseLocation('4ZTER');
    expect(location.value).toBe('Πεδίο Τερψιθέας (ZZZZ)');
    expect(optionIds()).not.toContain('LGXX');
    expect(optionIds()).not.toContain('TERP');
    expect(view.querySelector('.runway-bearings')?.textContent).toContain('170° / 350°');
    expect(view.querySelector('.frequencies')?.textContent).toContain('119.7 MHz');
    expect(view.querySelectorAll('.catalog-source a')).toHaveLength(2);
    expect(view.querySelector('.station-status')?.textContent).toContain('Κοντινός σταθμός ΕΜΥ');
    expect(view.querySelector('.report-code')?.textContent).toBe(LARISSA_TAF.taf);
    expect(view.querySelector('[aria-label="Παρατήρηση METAR"]')).toBeNull();

    state.update((snapshot) => ({
      ...snapshot,
      airports: [{ ...LARISSA_TAF, metar: 'METAR LGLR 041320Z 31008KT 9999 FEW030 12/M04 Q1030=' }],
    }));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(view.querySelector('.wind app-metar-pressure small')?.textContent).toBe(
        'LGLR - 10,6 km',
      );
    });
    state.update((snapshot) => ({ ...snapshot, airports: stations }));
    fixture.detectChanges();

    openLocations();
    const optionText = (value: string, selector: string) =>
      Array.from(locationOption(value).querySelectorAll(selector), (element) =>
        element.textContent?.trim(),
      );
    expect(optionText('LGBL', '.airfield-option-name')).toEqual(['Νέα Αγχίαλος']);
    expect(optionText('LGBL', '.airfield-option-meta > span')).toEqual([
      'LGBL',
      'πολιτικό',
      'στρατιωτικό',
    ]);
    expect(optionText('LGLR', '.airfield-option-meta > span')).toEqual(['LGLR', 'στρατιωτικό']);
    expect(optionText('LGKY', '.airfield-option-meta > span')).toEqual(['LGKY', 'πολιτικό']);
    expect(optionText('4ZTER', '.airfield-option-meta > span')).toEqual(['ZZZZ', 'Λάρισα']);
    expect(optionText('TIMBAKION', '.airfield-option-meta > span')).toEqual(['στρατιωτικό']);
    locationButton.click();
    fixture.detectChanges();

    chooseOption(fixture, category, 'aerodrome');
    expect(optionIds()).toHaveLength(
      AIRFIELD_CATALOG.filter((field) => matchesAirfieldFilter(field, 'aerodrome')).length,
    );
    chooseLocation('LGAD');
    expect(view.querySelector('.details dd')?.textContent).toBe(
      'Πολιτική χρήση · Στρατιωτικό αεροδρόμιο',
    );
    expect(optionIds()).toEqual(
      expect.arrayContaining([
        'LGAD',
        'LGBL',
        'LGKL',
        'LGKM',
        'LGKY',
        'LGLR',
        'LGPZ',
        'LGKR',
        'LGZA',
      ]),
    );
    expect(optionIds().filter((id) => id === 'LGBL')).toHaveLength(1);
    chooseLocation('LGBL');
    expect(view.querySelector('.details dd')?.textContent).toBe(
      'Πολιτική χρήση · Στρατιωτικό αεροδρόμιο',
    );

    chooseLocation('LGKL');
    expect(location.value).toBe('Καλαμάτα (LGKL)');
    expect(view.querySelector('.catalog-source')?.textContent).toContain('Ομαδοποίηση I/MIL');

    chooseLocation('LGKY');
    expect(selectedMarker()?.getAttribute('aria-label')).toBe('Κάλυμνος (LGKY)');
    expect(selectedMarker()?.hasAttribute('title')).toBe(false);
    expect(view.querySelector('.coordinates-source')?.textContent).toContain('AIP');
    expect(view.querySelector('app-airport-reports')).toBeNull();

    chooseLocation('TIMBAKION');
    expect(location.value).toBe('Τυμπάκι');
    expect(view.querySelector('.runways strong')?.textContent).toBe('09/27');
    expect(view.querySelector('.runway-surface')?.textContent).toMatch(/2740 × 30 m\s+· Asphalt/);

    chooseOption(fixture, category, 'zzzz');
    expect(optionIds()).toHaveLength(
      AIRFIELD_CATALOG.filter((field) => matchesAirfieldFilter(field, 'zzzz')).length,
    );
    expect(optionIds()).toContain('AGRI');
    expect(optionIds()).not.toContain('LGLR');
    expect(optionIds()).not.toContain('LGKM');
    expect(optionIds()).not.toContain('TIMBAKION');
    expect(location.value).toBe('Πεδίο Τερψιθέας (ZZZZ)');
    expect(view.querySelector('.weather-map-marker[aria-label="Λάρισα (LGLR)"]')).toBeNull();

    openLocations();
    searchLocations('lgkr');
    expect(optionIds()).toEqual([]);
    searchLocations('έδεσσα');
    expect(optionIds()).toEqual(['ARNI']);
    await vi.waitFor(() => {
      expect(location.getAttribute('aria-activedescendant')).toBe(locationOption('ARNI').id);
    });
    location.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13 }));
    fixture.detectChanges();
    expect(selectedMarker()?.getAttribute('aria-label')).toBe('Άρνισσα (Παναγίτσα) (ZZZZ)');
    expect(view.textContent).toContain('θέση προς επαλήθευση');
    expect(view.textContent).toContain('08/26');
    expect(view.querySelector('app-airport-reports')).toBeNull();

    state.update((snapshot) => ({ ...snapshot, status: 'error' }));
    fixture.detectChanges();
    expect(location.value).toBe('Άρνισσα (Παναγίτσα) (ZZZZ)');
    expect(view.textContent).toContain('Τα δελτία ΕΜΥ είναι προσωρινά μη διαθέσιμα.');
  });

  it('opens the full disclaimer in a dialog and leaves the map open when it closes', async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AirportWeatherService,
          useValue: { state: signal({ status: 'loading', airports: [] }) },
        },
        { provide: WeatherService, useValue: { state: signal({ status: 'loading' }) } },
      ],
    });
    const dialogs = TestBed.inject(MatDialog);
    const map = dialogs.open(WeatherMap);
    TestBed.tick();
    const mapElement = document.getElementById(map.id)!;
    expect(mapElement.textContent).not.toContain('αποκλειστικά για ενημερωτικούς σκοπούς');

    mapElement.querySelector<HTMLButtonElement>('.weather-map-disclaimer-button')!.click();
    TestBed.tick();

    const modalText = document.getElementById('weather-map-disclaimer-dialog-text')!;
    expect(modalText.textContent).toContain('αποκλειστικά για ενημερωτικούς σκοπούς');
    expect(modalText.textContent).toContain('τα σχετικά NOTAM');
    const modal = modalText.closest('[role="dialog"]')!;
    expect(modal.getAttribute('aria-describedby')).toBe(modalText.id);
    modal.querySelector<HTMLButtonElement>('button[mat-dialog-close]')!.click();
    await vi.waitFor(() => expect(dialogs.openDialogs).toEqual([map]));

    map.close();
  });

  it('blocks browser pinch zoom while the airport map page is open', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AirportWeatherService,
          useValue: { state: signal({ status: 'loading', airports: [] }) },
        },
        { provide: WeatherService, useValue: { state: signal({ status: 'loading' }) } },
      ],
    });
    const fixture = TestBed.createComponent(WeatherMap);
    fixture.detectChanges();

    const canvas = fixture.nativeElement.querySelector('.weather-map-canvas') as HTMLElement;
    const options = { bubbles: true, cancelable: true };
    const mapWheel = vi.fn();
    canvas.addEventListener('wheel', mapWheel);

    expect(canvas.dispatchEvent(new WheelEvent('wheel', options))).toBe(true);
    expect(canvas.dispatchEvent(new WheelEvent('wheel', { ...options, ctrlKey: true }))).toBe(false);
    expect(mapWheel).toHaveBeenCalledTimes(2);
    expect(canvas.dispatchEvent(new Event('gesturestart', options))).toBe(false);
    expect(canvas.dispatchEvent(new Event('gesturechange', options))).toBe(false);

    fixture.destroy();
    expect(document.dispatchEvent(new WheelEvent('wheel', { ...options, ctrlKey: true }))).toBe(true);
    expect(document.dispatchEvent(new Event('gesturestart', options))).toBe(true);
    expect(document.dispatchEvent(new Event('gesturechange', options))).toBe(true);
  });

  it('uses the configured Google map and keeps its markers in sync with the filters and selection', async () => {
    environment.googleMapsApiKey = 'test-browser-key';
    environment.googleMapsMapId = 'test-map-id';
    const initialize = vi.fn();
    const fitBounds = vi.fn();
    const clearInstanceListeners = vi.fn();
    const setMapOptions = vi.fn();
    const setMapTypeId = vi.fn();
    const desktop = Object.assign(new EventTarget(), {
      matches: false,
      addListener() {},
      removeListener() {},
    });
    const reducedMotion = { matches: false };
    vi.stubGlobal('matchMedia', (query: string) =>
      query === '(prefers-reduced-motion: reduce)' ? reducedMotion : desktop,
    );
    let resizeLabel: () => void;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(update: () => void) {
          resizeLabel = update;
        }
        observe() {}
        disconnect() {}
      },
    );
    let zoom = 6;
    let heading = 0;
    let renderingType = 'VECTOR';
    const startCenter = { lat: 39.5, lng: 22.5 };
    let center = startCenter;
    let notifyZoom: () => void;
    let notifyHeading: () => void;
    let notifyRenderingType: () => void;
    const setZoom = vi.fn((value: number) => {
      zoom = value;
      notifyZoom();
    });
    const moveCamera = vi.fn((camera: google.maps.CameraOptions) => {
      if (camera.center) center = camera.center as google.maps.LatLngLiteral;
      if (camera.zoom !== undefined) setZoom(camera.zoom);
      if (camera.heading !== undefined) {
        heading = camera.heading;
        notifyHeading();
      }
    });

    class MockMap {
      constructor(
        readonly element: HTMLElement,
        options: object,
      ) {
        initialize(options);
      }

      fitBounds = fitBounds;
      moveCamera = moveCamera;
      setZoom = setZoom;
      getZoom = () => zoom;
      getHeading = () => heading;
      getRenderingType = () => renderingType;
      getCenter = () => ({ toJSON: () => center });
      getBounds = () => ({ toSpan: () => ({ lat: () => 0.1, lng: () => 0.1 }) });
      get = () => true;
      setOptions = setMapOptions;
      setMapTypeId = setMapTypeId;

      addListener(event: string, listener: () => void) {
        if (event === 'zoom_changed') notifyZoom = listener;
        if (event === 'heading_changed') notifyHeading = listener;
        if (event === 'renderingtype_changed') notifyRenderingType = listener;
      }
    }

    class MockMarker extends HTMLElement {
      zIndex = 0;
      readonly position: google.maps.LatLngLiteral;

      constructor({ map, position }: { map: MockMap; position: google.maps.LatLngLiteral }) {
        super();
        this.position = position;
        map.element.append(this);
      }

      set map(map: MockMap | null) {
        if (!map) this.remove();
      }
    }

    customElements.define('mock-weather-map-marker', MockMarker);
    const libraries = {
      maps: { Map: MockMap },
      marker: { AdvancedMarkerElement: MockMarker },
      core: {
        LatLngBounds: class {
          extend() {}
        },
        event: { addListenerOnce: () => ({ remove() {} }), clearInstanceListeners },
      },
    };
    vi.stubGlobal('google', {
      maps: { importLibrary: async (name: keyof typeof libraries) => libraries[name] },
    });

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AirportWeatherService,
          useValue: { state: signal({ status: 'ok', airports: [] }) },
        },
        { provide: WeatherService, useValue: { state: signal({ status: 'loading' }) } },
      ],
    });
    const fixture = TestBed.createComponent(WeatherMap);
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.querySelector('.map-status')?.textContent).toContain('Φόρτωση χάρτη');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(view.querySelectorAll('mock-weather-map-marker')).toHaveLength(
        AIRFIELD_CATALOG.length,
      );
    });
    expect(initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        mapId: 'test-map-id',
        gestureHandling: 'cooperative',
        renderingType: 'VECTOR',
        headingInteractionEnabled: true,
        disableDefaultUI: true,
        maxZoom: 21,
      }),
    );
    expect(fitBounds).toHaveBeenCalledTimes(1);
    expect(view.querySelector('.map-reset-orientation')).toBeNull();

    heading = 75;
    notifyHeading!();
    fixture.detectChanges();
    const resetOrientation = view.querySelector<HTMLButtonElement>('.map-reset-orientation')!;
    const compass = resetOrientation.querySelector<HTMLElement>('mat-icon')!;
    expect(compass.style.rotate).toBe('-75deg');
    resetOrientation.click();
    fixture.detectChanges();
    expect(moveCamera).toHaveBeenCalledExactlyOnceWith({ heading: 0, tilt: 0 });
    expect(view.querySelector('.map-reset-orientation')).toBeNull();
    expect(center).toEqual(startCenter);
    expect(zoom).toBe(6);
    moveCamera.mockClear();

    heading = 359.8;
    notifyHeading!();
    fixture.detectChanges();
    expect(view.querySelector('.map-reset-orientation')).toBeNull();

    heading = 285;
    renderingType = 'RASTER';
    notifyRenderingType!();
    fixture.detectChanges();
    expect(view.querySelector('.map-reset-orientation')).toBeNull();
    renderingType = 'VECTOR';
    notifyRenderingType!();
    fixture.detectChanges();
    expect(view.querySelector('.map-reset-orientation')).not.toBeNull();

    const layerToggle = view.querySelector<HTMLButtonElement>('.map-type-toggle')!;
    const expectPreview = (label: string, preview: string) => {
      expect(layerToggle.textContent?.trim()).toBe(label);
      expect(layerToggle.querySelector('img')?.getAttribute('src')).toBe(
        `assets/images/weather-map-preview-${preview}`,
      );
    };
    expectPreview('Δορυφόρος', 'satellite.webp');
    const fullLabel = layerToggle.querySelector<HTMLElement>('[aria-hidden] > span')!;
    const labelWidth = vi
      .spyOn(fullLabel, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 0, 70, 12));
    const availableWidth = vi.spyOn(fullLabel.parentElement!, 'getBoundingClientRect');
    availableWidth.mockReturnValue(new DOMRect(0, 0, 66, 12));
    const fullAccessibleName = layerToggle.getAttribute('aria-label');
    resizeLabel!();
    fixture.detectChanges();
    expect(fullLabel.style.visibility).toBe('hidden');
    expect(fullLabel.nextElementSibling?.textContent?.trim()).toBe('Δορυφ.');
    expect(layerToggle.getAttribute('aria-label')).toBe(fullAccessibleName);

    availableWidth.mockReturnValue(new DOMRect(0, 0, 70, 12));
    resizeLabel!();
    fixture.detectChanges();
    expect(fullLabel.style.visibility).toBe('');
    expectPreview('Δορυφόρος', 'satellite.webp');
    labelWidth.mockRestore();
    availableWidth.mockRestore();

    layerToggle.click();
    fixture.detectChanges();
    expect(setMapTypeId).toHaveBeenLastCalledWith('hybrid');
    expectPreview('Χάρτης', 'road.webp?v=2');
    layerToggle.click();
    fixture.detectChanges();
    expect(setMapTypeId).toHaveBeenLastCalledWith('roadmap');
    expectPreview('Δορυφόρος', 'satellite.webp');
    expect(fitBounds).toHaveBeenCalledTimes(1);

    desktop.matches = true;
    desktop.dispatchEvent(new Event('change'));
    expect(setMapOptions).toHaveBeenLastCalledWith({ gestureHandling: 'greedy' });
    desktop.matches = false;
    desktop.dispatchEvent(new Event('change'));
    expect(setMapOptions).toHaveBeenLastCalledWith({ gestureHandling: 'cooperative' });

    const [zoomIn, showLocations, zoomOut] = view.querySelectorAll<HTMLButtonElement>(
      '.weather-map-controls button',
    );
    zoomIn.click();
    expect(setZoom).toHaveBeenLastCalledWith(7);
    zoomOut.click();
    expect(setZoom).toHaveBeenLastCalledWith(6);
    setZoom(20);
    fixture.detectChanges();
    expect(zoomIn.disabled).toBe(false);
    zoomIn.click();
    expect(setZoom).toHaveBeenLastCalledWith(21);
    fixture.detectChanges();
    expect(zoomIn.disabled).toBe(true);
    const stage = view.querySelector<HTMLElement>('.weather-map-stage')!;
    expect(stage.style.getPropertyValue('--weather-map-marker-scale')).toBe('1');
    setZoom(4);
    fixture.detectChanges();
    expect(stage.style.getPropertyValue('--weather-map-marker-scale')).toBe('0.65');
    expect(zoomIn.disabled).toBe(false);
    expect(zoomOut.disabled).toBe(true);
    showLocations.click();
    expect(fitBounds).toHaveBeenCalledTimes(2);

    chooseOption(fixture, mapSelect(fixture, 'airfield-category'), 'aerodrome');
    const markers = view.querySelectorAll<MockMarker>('mock-weather-map-marker');
    expect(markers).toHaveLength(
      AIRFIELD_CATALOG.filter((field) => matchesAirfieldFilter(field, 'aerodrome')).length,
    );
    expect(fitBounds).toHaveBeenCalledTimes(3);

    const [selected, other] = markers;
    expect(other.querySelectorAll('.weather-map-marker > span')).toHaveLength(1);
    expect(other.hasAttribute('title')).toBe(false);
    other.dispatchEvent(new Event('pointerenter'));
    expect(other.querySelector('.weather-map-marker')?.classList.contains('is-highlighted')).toBe(
      true,
    );
    expect(other.zIndex).toBeGreaterThan(selected.zIndex);
    other.dispatchEvent(new Event('focusin'));
    other.dispatchEvent(new Event('pointerleave'));
    expect(other.zIndex).toBeGreaterThan(selected.zIndex);
    other.dispatchEvent(new Event('focusout'));
    expect(other.zIndex).toBeLessThan(selected.zIndex);

    let frameId = 0;
    const frames = new Map<number, FrameRequestCallback>();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.set(++frameId, callback);
      return frameId;
    });
    const cancelFrame = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      frames.delete(id);
    });
    const time = vi.spyOn(window.performance, 'now').mockReturnValue(0);
    const drawFrame = (now: number) => {
      time.mockReturnValue(now);
      const callbacks = [...frames.values()];
      frames.clear();
      for (const callback of callbacks) callback(now);
    };

    setZoom(14);
    other.dispatchEvent(new Event('gmp-click'));
    fixture.detectChanges();
    expect(other.getAttribute('aria-pressed')).toBe('true');
    expect(view.querySelector('#selected-location-title')?.textContent?.trim()).toBe(
      other.getAttribute('aria-label'),
    );
    expect(moveCamera).not.toHaveBeenCalled();
    drawFrame(200);
    expect(center).toEqual(startCenter);
    expect(zoom).toBeLessThan(14);
    drawFrame(500);
    expect(center).not.toEqual(startCenter);
    expect(center).not.toEqual(other.position);
    drawFrame(1000);
    expect(moveCamera).toHaveBeenLastCalledWith({ center: other.position, zoom: 14 });

    moveCamera.mockClear();
    selected.dispatchEvent(new Event('gmp-click'));
    showLocations.click();
    expect(cancelFrame).toHaveBeenCalled();
    drawFrame(2000);
    expect(moveCamera).not.toHaveBeenCalled();

    reducedMotion.matches = true;
    selected.dispatchEvent(new Event('gmp-click'));
    expect(moveCamera).toHaveBeenCalledExactlyOnceWith({ center: selected.position, zoom: 14 });

    const browser = window as Window & { gm_authFailure?: () => void };
    browser.gm_authFailure?.();
    fixture.detectChanges();
    expect(view.querySelector('.map-status')?.textContent).toContain('Δεν ήταν δυνατή η φόρτωση');
    expect(view.querySelector<HTMLInputElement>('#weather-location')?.disabled).toBe(false);

    fixture.destroy();
    setMapOptions.mockClear();
    desktop.dispatchEvent(new Event('change'));
    expect(setMapOptions).not.toHaveBeenCalled();
    expect(clearInstanceListeners).toHaveBeenCalledOnce();
    expect(browser.gm_authFailure).toBeUndefined();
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

  it('uses the published true bearing before deriving one from WGS84 thresholds', () => {
    const thresholds = [
      { end: '09', coordinate: { latitude: 0, longitude: 0, datum: 'WGS84' } },
      { end: '27', coordinate: { latitude: 0, longitude: 0.02, datum: 'WGS84' } },
    ];
    const runway = { designator: '09/27', thresholds };
    expect(trueRunwayEnds(runway)).toEqual([
      { designator: '09', bearing: 90 },
      { designator: '27', bearing: 270 },
    ]);
    expect(trueRunwayEnds({ ...runway, trueBearings: { '09': 92, '27': 272 } })).toEqual([
      { designator: '09', bearing: 92 },
      { designator: '27', bearing: 272 },
    ]);
    expect(trueRunwayEnds({ ...runway, thresholds: [thresholds[0]] })).toEqual([]);
    expect(
      trueRunwayEnds({
        ...runway,
        thresholds: [{ ...thresholds[0], coordinate: null }, thresholds[1]],
      }),
    ).toEqual([]);
  });
});
