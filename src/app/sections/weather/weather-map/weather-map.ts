import { DecimalPipe, Location, LocationStrategy } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  type TemplateRef,
  ViewEncapsulation,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import {
  MatAutocompleteModule,
  type MatAutocomplete,
  type MatAutocompleteTrigger,
} from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { SITE_LOCALE } from '../../../core/site-locale';
import { LanguageSwitch } from '../../../shared/language-switch';
import { AirportReports } from '../airport-reports';
import { AirportWeatherService } from '../airport-weather.service';
import { FieldForecast } from '../field-forecast';
import { LARISSA_AIRPORT, TERPSITHEA } from '../weather-locations';
import { WeatherService } from '../weather.service';
import {
  AIRFIELD_CATALOG,
  AIRFIELD_FILTERS,
  Airfield,
  AirfieldFilter,
  matchesAirfieldFilter,
  nearbyWeatherStation,
} from './airfield-catalog';
import { AirfieldDetails } from './airfield-details';
import {
  type MapStatus,
  type WeatherMapMarker,
  type WeatherMapView,
  WEATHER_MAP_ZOOM,
} from './weather-map-view';

const LOCATION_ORDER = new Intl.Collator(SITE_LOCALE);
const LOCAL_FIELDS = [TERPSITHEA.id, LARISSA_AIRPORT.id];
function localFieldRank(id: string): number {
  const index = LOCAL_FIELDS.indexOf(id);
  return index < 0 ? LOCAL_FIELDS.length : index;
}

const SORTED_AIRFIELDS = [...AIRFIELD_CATALOG].sort(
  (a, b) => localFieldRank(a.id) - localFieldRank(b.id) || LOCATION_ORDER.compare(a.name, b.name),
);

function normalizeSearchText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ');
}

@Component({
  selector: 'app-weather-map',
  imports: [
    MatAutocompleteModule,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatSelectModule,
    AirportReports,
    FieldForecast,
    AirfieldDetails,
    DecimalPipe,
    LanguageSwitch,
  ],
  templateUrl: './weather-map.html',
  styleUrls: ['./weather-map.scss', './weather-map-header.scss', './weather-map-controls.scss'],
  encapsulation: ViewEncapsulation.None,
})
export class WeatherMap {
  protected readonly homeHref = inject(LocationStrategy).prepareExternalUrl('/');
  protected readonly labels = {
    showMap: $localize`Map, εμφάνιση χάρτη`,
    showSatellite: $localize`Satellite, δορυφορική προβολή`,
    clearSearch: $localize`Διαγραφή αναζήτησης`,
    showLocations: $localize`Λίστα τοποθεσιών`,
    emyStation: $localize`Σταθμός ΕΜΥ`,
    nearbyEmyStation: $localize`Κοντινός σταθμός ΕΜΥ`,
  };
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly satelliteLabel = viewChild<ElementRef<HTMLElement>>('satelliteLabel');
  private readonly markers = new Map<string, WeatherMapMarker>();
  private readonly map = signal<WeatherMapView | null>(null);
  private focusOnLoad = false;

  protected readonly forecast = inject(WeatherService).state;
  protected readonly airportState = inject(AirportWeatherService).state;
  protected readonly filters = AIRFIELD_FILTERS;
  protected readonly filter = signal<AirfieldFilter>('all');
  protected readonly airfields = computed(() => {
    const filter = this.filter();
    return SORTED_AIRFIELDS.filter((airfield) => matchesAirfieldFilter(airfield, filter));
  });
  protected readonly field = TERPSITHEA;
  protected readonly selected = linkedSignal<readonly Airfield[], Airfield | null>({
    source: this.airfields,
    computation: (airfields, previous) =>
      airfields.find(({ id }) => id === previous?.value?.id) ?? airfields[0] ?? null,
  });
  protected readonly locationQuery = signal<string | null>(null);
  protected readonly locationOptions = computed(() => {
    const query = normalizeSearchText(this.locationQuery()?.trim() ?? '');
    const airfields = this.airfields();
    if (!query) return airfields;

    return airfields.filter((airfield) =>
      [airfield.name, airfield.alternateName, this.locationCode(airfield), airfield.municipality].some(
        (text) => text && normalizeSearchText(text).includes(query),
      ),
    );
  });
  protected readonly locationLabel = (airfield: Airfield | null): string => {
    if (!airfield) return '';

    const code = this.locationCode(airfield);
    return code ? `${airfield.name} (${code})` : airfield.name;
  };
  protected readonly weatherStation = computed(() => {
    const airfield = this.selected();
    const { status, airports } = this.airportState();
    return airfield && status === 'ok' ? nearbyWeatherStation(airfield, airports) : null;
  });
  protected readonly mapStatus = signal<MapStatus>('loading');
  protected readonly zoomLimits = WEATHER_MAP_ZOOM;
  protected readonly zoom = signal<number>(WEATHER_MAP_ZOOM.min);
  protected readonly markerZoomScale = computed(() => {
    const progress = (this.zoom() - WEATHER_MAP_ZOOM.min) / (9 - WEATHER_MAP_ZOOM.min);
    return 0.65 + 0.35 * Math.min(1, Math.max(0, progress));
  });
  protected readonly heading = signal<number | null>(null);
  protected readonly satelliteAvailable = computed(() => !!this.map()?.setSatellite);
  protected readonly satelliteEnabled = signal(false);
  protected readonly abbreviateSatellite = signal(false);
  protected readonly mapControlsDisabled = computed(() => {
    const status = this.mapStatus();
    return status === 'loading' || status === 'unavailable';
  });

  constructor() {
    effect(() => {
      const map = this.map();
      if (!map) return;

      this.syncMarkers(map, this.airfields(), this.selected()?.id);
    });

    afterRenderEffect((onCleanup) => {
      const label = this.satelliteLabel()?.nativeElement;
      const availableSpace = label?.parentElement;
      if (!label || !availableSpace) return;

      const updateLabel = () => {
        this.abbreviateSatellite.set(
          label.getBoundingClientRect().width > availableSpace.getBoundingClientRect().width,
        );
      };
      const resize = new ResizeObserver(updateLabel);
      resize.observe(label);
      resize.observe(availableSpace);
      updateLabel();
      onCleanup(() => resize.disconnect());
    });

    afterNextRender(() => {
      const document = this.mapElement().nativeElement.ownerDocument;
      const pinchEvents = new AbortController();
      const options = { passive: false, signal: pinchEvents.signal };
      const preventPageZoom = (event: Event) => event.preventDefault();

      // Trackpad pinch can arrive as Ctrl+wheel or as Safari gesture events.
      document.addEventListener(
        'wheel',
        (event) => {
          if (event.ctrlKey) preventPageZoom(event);
        },
        options,
      );
      document.addEventListener('gesturestart', preventPageZoom, options);
      document.addEventListener('gesturechange', preventPageZoom, options);
      this.destroyRef.onDestroy(() => pinchEvents.abort());

      void this.initializeMap();
    });
    this.destroyRef.onDestroy(() => {
      for (const pin of this.markers.values()) pin.remove();
      this.map()?.destroy();
    });
  }

  protected returnHome(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();
    const state = this.location.getState() as { fromHome?: boolean } | null;
    if (state?.fromHome && this.router.lastSuccessfulNavigation()?.previousNavigation) {
      this.location.back();
      return;
    }

    void this.router.navigateByUrl('/');
  }

  protected openDisclaimer(template: TemplateRef<unknown>): void {
    const ref = this.dialog.open(template, {
      width: '32rem',
      maxWidth: 'calc(100vw - 2rem)',
      ariaDescribedBy: 'weather-map-disclaimer-dialog-text',
    });
    const unregister = this.destroyRef.onDestroy(() => ref.close());
    ref.afterClosed().subscribe(unregister);
  }

  protected filterByCategory(value: string): void {
    const filter = this.filters.find(({ id }) => id === value);
    if (!filter) return;

    this.locationQuery.set(null);
    this.filter.set(filter.id);
    this.focusOnLoad = false;
    this.fitLocations();
  }

  protected locationCode(airfield: Airfield): string | null {
    return airfield.icaoCode ?? (matchesAirfieldFilter(airfield, 'zzzz') ? 'ZZZZ' : null);
  }

  protected markSelectedLocation(autocomplete: MatAutocomplete): void {
    const selected = this.selected();
    for (const option of autocomplete.options) {
      if (option.value === selected) option.select(false);
      else option.deselect(false);
    }
  }

  protected useLocationButton(input: HTMLInputElement, trigger: MatAutocompleteTrigger): void {
    if (this.locationQuery()) {
      this.locationQuery.set('');
    } else if (trigger.panelOpen) {
      trigger.closePanel();
      return;
    }

    input.focus();
    trigger.openPanel();
  }

  protected selectById(id: string): void {
    const airfield = this.airfields().find((item) => item.id === id);
    if (!airfield) return;

    this.locationQuery.set(null);
    this.selected.set(airfield);
    const map = this.map();
    if (map) map.focus(airfield);
    else this.focusOnLoad = true;
  }

  protected fitLocations(): void {
    const airfields = this.airfields();
    if (!airfields.length) return;

    this.map()?.fit(airfields);
  }

  protected zoomBy(step: -1 | 1): void {
    this.map()?.zoomBy(step);
  }

  protected resetOrientation(): void {
    this.map()?.resetOrientation?.();
  }

  protected toggleSatellite(): void {
    const map = this.map();
    if (!map?.setSatellite) return;

    const enabled = !this.satelliteEnabled();
    map.setSatellite(enabled);
    this.satelliteEnabled.set(enabled);
  }

  private async initializeMap(): Promise<void> {
    try {
      const createMap =
        environment.googleMapsApiKey && environment.googleMapsMapId
          ? await import('./google-weather-map').then(({ loadGoogleWeatherMap }) =>
              loadGoogleWeatherMap(),
            )
          : await import('./leaflet-weather-map').then(({ loadLeafletWeatherMap }) =>
              loadLeafletWeatherMap(),
            );
      if (this.destroyRef.destroyed) return;

      const element = this.mapElement().nativeElement;
      this.mapStatus.set('ready');
      const map = createMap(
        element,
        (status) => this.mapStatus.set(status),
        (zoom) => this.zoom.set(zoom),
        (heading) => this.heading.set(heading),
      );
      this.map.set(map);
      const selected = this.selected();
      if (this.focusOnLoad && selected) map.focus(selected);
      else this.fitLocations();
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.mapStatus.set('unavailable');
      console.error('Could not initialize the weather map', error);
    }
  }

  private syncMarkers(
    map: WeatherMapView,
    airfields: readonly Airfield[],
    selectedId?: string,
  ): void {
    const ids = new Set(airfields.map(({ id }) => id));
    for (const [id, pin] of this.markers) {
      if (ids.has(id)) continue;
      pin.remove();
      this.markers.delete(id);
    }

    for (const location of airfields) {
      const pin =
        this.markers.get(location.id) ??
        map.addMarker(location, () => this.selectById(location.id));
      this.markers.set(location.id, pin);
      pin.update(location, location.id === selectedId);
    }
  }
}
