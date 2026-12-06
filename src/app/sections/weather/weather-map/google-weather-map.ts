/// <reference types="google.maps" />
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
import { environment } from '../../../../environments/environment';
import { TERPSITHEA } from '../weather-locations';
import type { Airfield } from './airfield-catalog';
import {
  type CreateWeatherMapView,
  WEATHER_MAP_ZOOM,
  bindMarkerPresentation,
} from './weather-map-view';

let loaderConfigured = false;

function coordinates({ position }: Airfield): google.maps.LatLngLiteral {
  return { lat: position.latitude, lng: position.longitude };
}

export async function loadGoogleWeatherMap(): Promise<CreateWeatherMapView> {
  if (!loaderConfigured) {
    setOptions({
      key: environment.googleMapsApiKey,
      v: 'quarterly',
      language: 'el',
      region: 'GR',
    });
    loaderConfigured = true;
  }

  const [{ Map }, { AdvancedMarkerElement }, { LatLngBounds, event }] = await Promise.all([
    importLibrary('maps'),
    importLibrary('marker'),
    importLibrary('core'),
  ]);

  return (element, reportStatus, reportZoom) => {
    const browser = element.ownerDocument.defaultView as Window & { gm_authFailure?: () => void };
    // Keep the width threshold aligned with the two-column layout in weather-map.scss.
    const desktop = browser.matchMedia('(width > 760px) and (hover: hover) and (pointer: fine)');
    const gestureHandling = () => (desktop.matches ? 'greedy' : 'cooperative');
    const previousAuthFailure = browser.gm_authFailure;
    const authFailure = () => {
      reportStatus('unavailable');
      previousAuthFailure?.();
    };
    const restoreAuthFailure = () => {
      if (browser.gm_authFailure === authFailure) browser.gm_authFailure = previousAuthFailure;
    };
    browser.gm_authFailure = authFailure;

    let map: google.maps.Map;
    try {
      map = new Map(element, {
        mapId: environment.googleMapsMapId,
        center: { lat: TERPSITHEA.latitude, lng: TERPSITHEA.longitude },
        zoom: 6,
        minZoom: WEATHER_MAP_ZOOM.min,
        maxZoom: WEATHER_MAP_ZOOM.max,
        gestureHandling: gestureHandling(),
        disableDefaultUI: true,
        clickableIcons: false,
      });
    } catch (error) {
      restoreAuthFailure();
      throw error;
    }

    const updateGestures = () => map.setOptions({ gestureHandling: gestureHandling() });
    desktop.addEventListener('change', updateGestures);

    const notifyZoom = () => {
      const zoom = map.getZoom();
      if (zoom !== undefined) reportZoom(zoom);
    };
    map.addListener('zoom_changed', notifyZoom);
    notifyZoom();

    let fitListener: google.maps.MapsEventListener | undefined;
    return {
      fit(airfields) {
        fitListener?.remove();
        if (airfields.length === 1) {
          map.moveCamera({ center: coordinates(airfields[0]), zoom: 12 });
          return;
        }
        const bounds = new LatLngBounds();
        for (const airfield of airfields) bounds.extend(coordinates(airfield));

        fitListener = event.addListenerOnce(map, 'idle', () => {
          if ((map.getZoom() ?? 0) > 12) map.setZoom(12);
        });
        map.fitBounds(bounds, 44);
      },
      focus(airfield) {
        fitListener?.remove();
        map.moveCamera({ center: coordinates(airfield), zoom: Math.max(10, map.getZoom() ?? 0) });
      },
      zoomBy(step) {
        const zoom = map.getZoom();
        if (zoom === undefined) return;

        fitListener?.remove();
        map.setZoom(Math.min(WEATHER_MAP_ZOOM.max, Math.max(WEATHER_MAP_ZOOM.min, zoom + step)));
      },
      setSatellite(enabled) {
        map.setMapTypeId(enabled ? 'satellite' : 'roadmap');
      },
      addMarker(airfield, select) {
        let position = coordinates(airfield);
        const pin = new AdvancedMarkerElement({
          map,
          position,
          gmpClickable: true,
          anchorTop: '-50%',
        });
        const content = element.ownerDocument.createElement('div');
        content.className = 'weather-map-marker weather-map-marker-google';
        content.setAttribute('aria-hidden', 'true');
        content.append(element.ownerDocument.createElement('span'));
        pin.append(content);
        pin.addEventListener('gmp-click', select);
        const presentation = bindMarkerPresentation(pin, content, (zIndex) => {
          pin.zIndex = zIndex;
        });

        return {
          update(airfield, selected) {
            const nextPosition = coordinates(airfield);
            if (nextPosition.lat !== position.lat || nextPosition.lng !== position.lng) {
              position = nextPosition;
              pin.position = position;
            }
            presentation.update(airfield, selected);
          },
          remove() {
            presentation.destroy();
            pin.removeEventListener('gmp-click', select);
            pin.map = null;
          },
        };
      },
      destroy() {
        fitListener?.remove();
        desktop.removeEventListener('change', updateGestures);
        event.clearInstanceListeners(map);
        restoreAuthFailure();
        element.replaceChildren();
      },
    };
  };
}
