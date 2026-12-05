import { DecimalPipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import {
  Map as LeafletMap,
  Marker,
  control,
  divIcon,
  latLngBounds,
  map,
  marker,
  tileLayer,
} from 'leaflet';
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
  indexedAirportsWithPositions,
  matchesAirfieldFilter,
  nearbyWeatherStation,
} from './airfield-catalog';
import { AirfieldDetails } from './airfield-details';

const LOCATION_ORDER = new Intl.Collator('el');
const LOCAL_FIELDS = [TERPSITHEA.id, LARISSA_AIRPORT.id];
function localFieldRank(id: string): number {
  const index = LOCAL_FIELDS.indexOf(id);
  return index < 0 ? LOCAL_FIELDS.length : index;
}

@Component({
  selector: 'app-weather-map',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    AirportReports,
    FieldForecast,
    AirfieldDetails,
    DecimalPipe,
  ],
  templateUrl: './weather-map.html',
  styleUrl: './weather-map.scss',
  encapsulation: ViewEncapsulation.None,
})
export class WeatherMap {
  private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly markers = new Map<string, Marker>();
  private readonly map = signal<LeafletMap | null>(null);

  protected readonly forecast = inject(WeatherService).state;
  protected readonly airportState = inject(AirportWeatherService).state;
  protected readonly filters = AIRFIELD_FILTERS;
  protected readonly filter = signal<AirfieldFilter>('all');
  protected readonly airfields = computed(() => {
    const filter = this.filter();
    const indexed = indexedAirportsWithPositions(this.airportState().airports);
    return [...AIRFIELD_CATALOG, ...indexed]
      .filter((airfield) => matchesAirfieldFilter(airfield, filter))
      .sort(
        (a, b) =>
          localFieldRank(a.id) - localFieldRank(b.id) || LOCATION_ORDER.compare(a.name, b.name),
      );
  });
  protected readonly field = TERPSITHEA;
  protected readonly selected = linkedSignal<readonly Airfield[], Airfield | null>({
    source: this.airfields,
    computation: (airfields, previous) =>
      airfields.find(({ id }) => id === previous?.value?.id) ?? airfields[0] ?? null,
  });
  protected readonly weatherStation = computed(() => {
    const airfield = this.selected();
    const { status, airports } = this.airportState();
    return airfield && status === 'ok' ? nearbyWeatherStation(airfield, airports) : null;
  });
  protected readonly tilesUnavailable = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    effect(() => {
      const leafletMap = this.map();
      if (!leafletMap) return;

      this.syncMarkers(leafletMap, this.airfields(), this.selected()?.id);
    });

    afterNextRender(() => {
      const element = this.mapElement().nativeElement;
      const leafletMap = map(element, {
        minZoom: 4,
        maxZoom: 16,
        zoomControl: false,
        scrollWheelZoom: false,
      });
      control.zoom({ zoomInTitle: 'Μεγέθυνση', zoomOutTitle: 'Σμίκρυνση' }).addTo(leafletMap);
      this.map.set(leafletMap);
      this.fitLocations();

      const tiles = tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
        referrerPolicy: 'strict-origin-when-cross-origin',
      });
      tiles.on('loading', () => this.tilesUnavailable.set(false));
      tiles.on('tileerror', () => this.tilesUnavailable.set(true));
      tiles.addTo(leafletMap);

      const resize = new ResizeObserver(() => leafletMap.invalidateSize({ pan: false }));
      resize.observe(element);
      destroyRef.onDestroy(() => {
        resize.disconnect();
        leafletMap.remove();
      });
    });
  }

  protected filterByCategory(value: string): void {
    const filter = this.filters.find(({ id }) => id === value);
    if (!filter) return;

    this.filter.set(filter.id);
    this.fitLocations();
  }

  protected selectById(id: string): void {
    const airfield = this.airfields().find((item) => item.id === id);
    if (!airfield) return;

    this.selected.set(airfield);
    const leafletMap = this.map();
    if (leafletMap) {
      leafletMap.setView(
        [airfield.position.latitude, airfield.position.longitude],
        Math.max(10, leafletMap.getZoom()),
        {
          animate: false,
        },
      );
    }
  }

  protected fitLocations(): void {
    const airfields = this.airfields();
    if (!airfields.length) return;

    const bounds = latLngBounds(
      airfields.map(({ position }) => [position.latitude, position.longitude]),
    );
    this.map()?.fitBounds(bounds, { padding: [44, 44], maxZoom: 12, animate: false });
  }

  private syncMarkers(
    leafletMap: LeafletMap,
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
      const pin = this.markers.get(location.id) ?? this.addMarker(leafletMap, location);
      const { latitude, longitude } = location.position;
      const current = pin.getLatLng();
      if (current.lat !== latitude || current.lng !== longitude) {
        pin.setLatLng([latitude, longitude]);
      }

      const active = location.id === selectedId;
      const element = pin.getElement();
      if (element) {
        const title = location.code ? `${location.name} (${location.code})` : location.name;
        element.title = title;
        element.setAttribute('aria-label', title);
        element.tabIndex = active ? 0 : -1;
        element.classList.toggle('is-selected', active);
        element.setAttribute('aria-pressed', String(active));
        const label = element.firstElementChild;
        if (label)
          label.textContent =
            location.code === 'ZZZZ' ? location.name : (location.code ?? location.name);
      }
      pin.setZIndexOffset(active ? 1000 : 0);
    }
  }

  private addMarker(leafletMap: LeafletMap, location: Airfield): Marker {
    const label = document.createElement('span');
    label.setAttribute('aria-hidden', 'true');
    const pin = marker([location.position.latitude, location.position.longitude], {
      icon: divIcon({
        className: 'weather-map-marker',
        html: label,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      }),
    }).addTo(leafletMap);

    pin.on('click', () => this.selectById(location.id));
    pin.getElement()?.addEventListener('keydown', (event) => {
      if (event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      this.selectById(location.id);
    });
    this.markers.set(location.id, pin);
    return pin;
  }
}
