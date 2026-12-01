import {
  Component,
  DestroyRef,
  ElementRef,
  Signal,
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
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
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
import { FieldForecast, ForecastState } from '../field-forecast';
import { LARISSA_AIRPORT, TERPSITHEA, WeatherLocation } from '../weather-locations';

const LOCATION_ORDER = new Intl.Collator('el');

export interface WeatherMapData {
  forecast: Signal<ForecastState>;
}

@Component({
  selector: 'app-weather-map',
  imports: [MatButtonModule, MatDialogModule, MatIconModule, AirportReports, FieldForecast],
  templateUrl: './weather-map.html',
  styleUrl: './weather-map.scss',
  encapsulation: ViewEncapsulation.None,
})
export class WeatherMap {
  private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly markers = new Map<string, Marker>();
  private readonly map = signal<LeafletMap | null>(null);
  private loadedCatalog = false;

  protected readonly data = inject<WeatherMapData>(MAT_DIALOG_DATA);
  protected readonly airportState = inject(AirportWeatherService).state;
  protected readonly locations = computed<readonly WeatherLocation[]>(() => {
    const { airports } = this.airportState();
    const larissa = airports.find(({ id }) => id === LARISSA_AIRPORT.id) ?? LARISSA_AIRPORT;
    const otherAirports = airports.filter(({ id }) => id !== LARISSA_AIRPORT.id);
    otherAirports.sort((a, b) => LOCATION_ORDER.compare(a.name, b.name));
    return [TERPSITHEA, larissa, ...otherAirports];
  });
  protected readonly larissaAirport = LARISSA_AIRPORT;
  protected readonly field = TERPSITHEA;
  protected readonly selected = linkedSignal<readonly WeatherLocation[], WeatherLocation>({
    source: this.locations,
    computation: (locations, previous) =>
      locations.find(({ id }) => id === previous?.value.id) ?? TERPSITHEA,
  });
  protected readonly tilesUnavailable = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    effect(() => {
      const leafletMap = this.map();
      if (!leafletMap) return;

      const locations = this.locations();
      const selectedId = this.selected().id;
      this.syncMarkers(leafletMap, locations, selectedId);
      if (!this.loadedCatalog && locations.length > 2) {
        this.loadedCatalog = true;
        if (selectedId === TERPSITHEA.id) this.fitLocations();
      }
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
      this.loadedCatalog = this.locations().length > 2;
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

  protected selectById(id: string): void {
    const location = this.locations().find((item) => item.id === id);
    if (!location) return;

    this.selected.set(location);
    const leafletMap = this.map();
    if (leafletMap) {
      leafletMap.setView(
        [location.latitude, location.longitude],
        Math.max(10, leafletMap.getZoom()),
        {
          animate: false,
        },
      );
    }
  }

  protected fitLocations(): void {
    const bounds = latLngBounds(
      this.locations().map(({ latitude, longitude }) => [latitude, longitude]),
    );
    this.map()?.fitBounds(bounds, { padding: [44, 44], maxZoom: 12, animate: false });
  }

  private syncMarkers(
    leafletMap: LeafletMap,
    locations: readonly WeatherLocation[],
    selectedId: string,
  ): void {
    const ids = new Set(locations.map(({ id }) => id));
    for (const [id, pin] of this.markers) {
      if (ids.has(id)) continue;
      pin.remove();
      this.markers.delete(id);
    }

    for (const location of locations) {
      const pin = this.markers.get(location.id) ?? this.addMarker(leafletMap, location);
      const current = pin.getLatLng();
      if (current.lat !== location.latitude || current.lng !== location.longitude) {
        pin.setLatLng([location.latitude, location.longitude]);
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
        if (label) label.textContent = location.code ?? location.name;
      }
      pin.setZIndexOffset(active ? 1000 : 0);
    }
  }

  private addMarker(leafletMap: LeafletMap, location: WeatherLocation): Marker {
    const label = document.createElement('span');
    label.setAttribute('aria-hidden', 'true');
    const pin = marker([location.latitude, location.longitude], {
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
