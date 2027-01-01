import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { environment } from '../../../environments/environment';
import { AEROCLUB_LOCATION } from './aeroclub-location';

const CONTACT_MAP_ZOOM = 17;
const PAN_STEP = 80;

interface ContactMapView {
  panBy(x: number, y: number): void;
  centerOnAeroclub(): void;
  zoomBy(step: -1 | 1): void;
  setSatellite?(enabled: boolean): void;
}

@Component({
  selector: 'app-contact-map',
  imports: [MatIconModule],
  templateUrl: './contact-map.html',
  styleUrl: './contact-map.scss',
})
export class ContactMap {
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private destroyMap?: () => void;
  protected readonly view = signal<ContactMapView | null>(null);
  protected readonly status = signal<'ready' | 'partial' | 'unavailable'>('ready');
  protected readonly satellite = signal(false);
  protected readonly fullscreen = signal(false);
  protected readonly fullscreenAvailable = signal(false);
  protected readonly labels = {
    map: $localize`Χάρτης`,
    satellite: $localize`Δορυφόρος`,
    partial: $localize`Το υπόβαθρο του χάρτη δεν φορτώθηκε πλήρως.`,
    fullscreen: $localize`:@@contact.map.fullscreen:Πλήρης οθόνη`,
    exitFullscreen: $localize`:@@contact.map.exitFullscreen:Έξοδος από την πλήρη οθόνη`,
  };
  protected readonly directions = [
    {
      area: 'up',
      icon: 'keyboard_arrow_up',
      label: $localize`:@@contact.map.panUp:Μετακίνηση πάνω`,
      x: 0,
      y: -PAN_STEP,
    },
    {
      area: 'left',
      icon: 'keyboard_arrow_left',
      label: $localize`:@@contact.map.panLeft:Μετακίνηση αριστερά`,
      x: -PAN_STEP,
      y: 0,
    },
    {
      area: 'right',
      icon: 'keyboard_arrow_right',
      label: $localize`:@@contact.map.panRight:Μετακίνηση δεξιά`,
      x: PAN_STEP,
      y: 0,
    },
    {
      area: 'down',
      icon: 'keyboard_arrow_down',
      label: $localize`:@@contact.map.panDown:Μετακίνηση κάτω`,
      x: 0,
      y: PAN_STEP,
    },
  ];

  constructor() {
    afterNextRender(() => {
      const { ownerDocument } = this.host;
      this.fullscreenAvailable.set(
        ownerDocument.fullscreenEnabled && !!this.host.requestFullscreen,
      );
      const syncFullscreen = () =>
        this.fullscreen.set(ownerDocument.fullscreenElement === this.host);
      ownerDocument.addEventListener('fullscreenchange', syncFullscreen);
      this.destroyRef.onDestroy(() =>
        ownerDocument.removeEventListener('fullscreenchange', syncFullscreen),
      );
      void this.initializeMap(this.canvas().nativeElement);
    });
    this.destroyRef.onDestroy(() => this.destroyMap?.());
  }

  protected setSatellite(enabled: boolean): void {
    this.view()?.setSatellite?.(enabled);
    this.satellite.set(enabled);
  }

  protected async toggleFullscreen(): Promise<void> {
    try {
      if (this.fullscreen()) await this.host.ownerDocument.exitFullscreen();
      else await this.host.requestFullscreen();
    } catch {
      // The browser may reject the request, in which case fullscreenchange does not fire.
    }
  }

  private async initializeMap(element: HTMLElement): Promise<void> {
    if (environment.googleMapsApiKey && environment.googleMapsMapId) {
      try {
        await this.showGoogleMap(element);
        return;
      } catch {
        // Use the same OpenStreetMap fallback as the airports map when Google fails to load.
      }
    }
    await this.showLeafletMap(element);
  }

  private async showGoogleMap(element: HTMLElement): Promise<void> {
    const { loadGoogleMaps, watchGoogleMapsAuthFailure } = await import('../../shared/google-maps');
    const [{ Map }, { AdvancedMarkerElement }, { event }] = await loadGoogleMaps();
    if (this.destroyRef.destroyed) return;

    let map: google.maps.Map | undefined;
    let pin: google.maps.marker.AdvancedMarkerElement | undefined;
    const stopWatching = watchGoogleMapsAuthFailure(element.ownerDocument.defaultView!, () => {
      queueMicrotask(() => {
        if (this.destroyRef.destroyed || !this.destroyMap) return;
        this.view.set(null);
        this.destroyMap();
        this.destroyMap = undefined;
        void this.showLeafletMap(element);
      });
    });
    const destroy = () => {
      stopWatching();
      if (pin) pin.map = null;
      if (map) event.clearInstanceListeners(map);
      element.replaceChildren();
    };

    try {
      const googleMap = new Map(element, {
        mapId: environment.googleMapsMapId,
        center: AEROCLUB_LOCATION.position,
        zoom: CONTACT_MAP_ZOOM,
        clickableIcons: false,
        gestureHandling: 'cooperative',
        disableDefaultUI: true,
        cameraControl: false,
      });
      map = googleMap;
      const content = element.ownerDocument.createElement('div');
      content.className = 'contact-map-marker contact-map-marker-google is-selected';
      content.append(this.createLabel(element.ownerDocument));
      pin = new AdvancedMarkerElement({
        map,
        position: AEROCLUB_LOCATION.position,
        title: AEROCLUB_LOCATION.name,
        anchorTop: '-50%',
      });
      pin.append(content);
      this.destroyMap = destroy;
      this.view.set({
        panBy: (x, y) => googleMap.panBy(x, y),
        centerOnAeroclub: () => googleMap.panTo(AEROCLUB_LOCATION.position),
        zoomBy: (step) =>
          googleMap.setZoom(Math.max(0, (googleMap.getZoom() ?? CONTACT_MAP_ZOOM) + step)),
        setSatellite: (enabled) => googleMap.setMapTypeId(enabled ? 'hybrid' : 'roadmap'),
      });
    } catch (error) {
      destroy();
      throw error;
    }
  }

  private async showLeafletMap(element: HTMLElement): Promise<void> {
    if (this.destroyRef.destroyed) return;

    try {
      const { divIcon, map, marker, loadLeafletStyles, openStreetMapLayer } =
        await import('../../shared/leaflet-maps');
      await loadLeafletStyles();
      if (this.destroyRef.destroyed) return;

      const leaflet = map(element, {
        center: AEROCLUB_LOCATION.position,
        zoom: CONTACT_MAP_ZOOM,
        zoomControl: false,
        scrollWheelZoom: false,
      });
      const resize = new ResizeObserver(() => leaflet.invalidateSize());
      this.destroyMap = () => {
        resize.disconnect();
        leaflet.remove();
      };
      resize.observe(element);
      openStreetMapLayer(19)
        .on('loading', () => this.status.set('ready'))
        .on('tileerror', () => this.status.set('partial'))
        .addTo(leaflet);
      marker(AEROCLUB_LOCATION.position, {
        icon: divIcon({
          className: 'contact-map-marker is-selected',
          html: this.createLabel(element.ownerDocument),
          iconSize: undefined,
        }),
        interactive: false,
        keyboard: false,
      }).addTo(leaflet);
      this.view.set({
        panBy: (x, y) => leaflet.panBy([x, y]),
        centerOnAeroclub: () => leaflet.panTo(AEROCLUB_LOCATION.position),
        zoomBy: (step) => leaflet.setZoom(leaflet.getZoom() + step),
      });
    } catch {
      this.destroyMap?.();
      this.destroyMap = undefined;
      if (!this.destroyRef.destroyed) this.status.set('unavailable');
    }
  }

  private createLabel(document: Document): HTMLSpanElement {
    const label = document.createElement('span');
    label.textContent = AEROCLUB_LOCATION.name;
    return label;
  }
}
