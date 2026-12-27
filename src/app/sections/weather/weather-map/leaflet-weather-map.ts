import { divIcon, latLngBounds, map, marker, tileLayer } from 'leaflet';
import type { Airfield } from './airfield-catalog';
import {
  type CreateWeatherMapView,
  WEATHER_MAP_ZOOM,
  bindMarkerPresentation,
} from './weather-map-view';

let stylesheet: Promise<void> | undefined;

export async function loadLeafletWeatherMap(): Promise<CreateWeatherMapView> {
  stylesheet ??= new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('assets/leaflet/leaflet.css', document.baseURI).href;
    link.onload = () => resolve();
    link.onerror = () => {
      link.remove();
      stylesheet = undefined;
      reject(new Error('Could not load the Leaflet stylesheet'));
    };
    document.head.append(link);
  });
  await stylesheet;
  return createLeafletWeatherMap;
}

function coordinates({ position }: Airfield): [number, number] {
  return [position.latitude, position.longitude];
}

const createLeafletWeatherMap: CreateWeatherMapView = (element, reportStatus, reportZoom) => {
  const reducedMotion = element.ownerDocument.defaultView?.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  );
  const leaflet = map(element, {
    minZoom: WEATHER_MAP_ZOOM.min,
    maxZoom: WEATHER_MAP_ZOOM.max,
    zoomControl: false,
    scrollWheelZoom: false,
  });
  leaflet.on('zoomend', () => reportZoom(leaflet.getZoom()));

  const tiles = tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxNativeZoom: 19,
    maxZoom: WEATHER_MAP_ZOOM.max,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    referrerPolicy: 'strict-origin-when-cross-origin',
  });
  tiles.on('loading', () => reportStatus('ready'));
  tiles.on('tileerror', () => reportStatus('partial'));

  const resize = new ResizeObserver(() => leaflet.invalidateSize({ pan: false }));
  resize.observe(element);
  tiles.addTo(leaflet);

  return {
    fit(airfields) {
      leaflet.fitBounds(latLngBounds(airfields.map(coordinates)), {
        padding: [44, 44],
        maxZoom: 12,
        animate: false,
      });
    },
    focus(airfield) {
      const center = coordinates(airfield);
      const currentZoom = leaflet.getZoom();
      const zoom = Math.max(10, currentZoom ?? 0);
      if (
        currentZoom === undefined ||
        reducedMotion?.matches ||
        !element.clientWidth ||
        !element.clientHeight
      ) {
        leaflet.setView(center, zoom, { animate: false });
        return;
      }

      leaflet.flyTo(center, zoom, { duration: 0.85 });
    },
    zoomBy(step) {
      leaflet.setZoom(leaflet.getZoom() + step);
    },
    addMarker(airfield, select) {
      const label = element.ownerDocument.createElement('span');
      label.setAttribute('aria-hidden', 'true');
      const pin = marker(coordinates(airfield), {
        icon: divIcon({
          className: 'weather-map-marker',
          html: label,
          // CSS sizes and centers the icon at all zoom levels.
          iconSize: undefined,
        }),
      }).addTo(leaflet);

      const pinElement = pin.getElement()!;
      const presentation = bindMarkerPresentation(pinElement, pinElement, (zIndex) =>
        pin.setZIndexOffset(zIndex),
      );
      pin.on('click', select);
      pinElement.addEventListener('keydown', (event) => {
        if (event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        select();
      });

      return {
        update(airfield, selected) {
          const [lat, lng] = coordinates(airfield);
          const current = pin.getLatLng();
          if (current.lat !== lat || current.lng !== lng) pin.setLatLng([lat, lng]);

          presentation.update(airfield, selected);
          pinElement.tabIndex = selected ? 0 : -1;
        },
        remove() {
          presentation.destroy();
          pin.remove();
        },
      };
    },
    destroy() {
      resize.disconnect();
      leaflet.remove();
    },
  };
};
