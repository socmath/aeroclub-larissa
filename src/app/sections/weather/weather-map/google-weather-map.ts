/// <reference types="google.maps" />
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
import { environment } from '../../../../environments/environment';
import { SITE_IN_ENGLISH } from '../../../core/site-locale';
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

function ease(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  return t * t * (3 - 2 * t);
}

export async function loadGoogleWeatherMap(): Promise<CreateWeatherMapView> {
  if (!loaderConfigured) {
    setOptions({
      key: environment.googleMapsApiKey,
      v: 'quarterly',
      language: SITE_IN_ENGLISH ? 'en' : 'el',
      region: 'GR',
    });
    loaderConfigured = true;
  }

  const [{ Map }, { AdvancedMarkerElement }, { LatLngBounds, event }] = await Promise.all([
    importLibrary('maps'),
    importLibrary('marker'),
    importLibrary('core'),
  ]);

  return (element, reportStatus, reportZoom, reportHeading) => {
    const browser = element.ownerDocument.defaultView as Window & { gm_authFailure?: () => void };
    // Keep the width threshold aligned with the two-column layout in weather-map.scss.
    const desktop = browser.matchMedia('(width > 760px) and (hover: hover) and (pointer: fine)');
    const reducedMotion = browser.matchMedia('(prefers-reduced-motion: reduce)');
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
        renderingType: 'VECTOR',
        headingInteractionEnabled: true,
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

    const notifyHeading = () => {
      const heading = map.getHeading() ?? 0;
      const degreesFromNorth = Math.min(heading, 360 - heading);
      reportHeading(map.getRenderingType() === 'VECTOR' && degreesFromNorth >= 1 ? heading : null);
    };
    map.addListener('renderingtype_changed', notifyHeading);
    map.addListener('heading_changed', notifyHeading);
    notifyHeading();

    let fitListener: google.maps.MapsEventListener | undefined;
    let focusFrame: number | undefined;
    const cancelFocus = () => {
      if (focusFrame === undefined) return;
      browser.cancelAnimationFrame(focusFrame);
      focusFrame = undefined;
    };
    map.addListener('dragstart', cancelFocus);
    element.addEventListener('wheel', cancelFocus, { capture: true, passive: true });

    return {
      fit(airfields) {
        cancelFocus();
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
        cancelFocus();
        fitListener?.remove();
        const center = coordinates(airfield);
        const start = map.getCenter()?.toJSON();
        const startZoom = map.getZoom();
        const zoom = Math.max(10, startZoom ?? 0);
        if (!start || startZoom === undefined || reducedMotion.matches) {
          map.moveCamera({ center, zoom });
          return;
        }

        const latDistance = center.lat - start.lat;
        const lngDistance = ((center.lng - start.lng + 540) % 360) - 180;
        if (!latDistance && !lngDistance && zoom === startZoom) return;

        const span = map.getBounds()?.toSpan();
        const spanLat = span?.lat();
        const spanLng = span?.lng();
        const viewports =
          spanLat && spanLng
            ? Math.max(1, Math.abs(latDistance) / spanLat, Math.abs(lngDistance) / spanLng)
            : 1;
        const travelZoom = Math.max(
          WEATHER_MAP_ZOOM.min,
          startZoom - Math.ceil(Math.log2(viewports)),
        );
        const longTrip = travelZoom < startZoom;
        const duration = longTrip ? 1000 : 700;
        const fractionalZoom = map.get('isFractionalZoomEnabled') === true;
        const startedAt = browser.performance.now();

        const step = (now: number) => {
          const progress = (now - startedAt) / duration;
          if (progress >= 1) {
            focusFrame = undefined;
            map.moveCamera({ center, zoom });
            return;
          }

          // For longer trips, zoom out before panning, then zoom into the destination.
          const pan = ease(longTrip ? (progress - 0.25) / 0.5 : progress);
          const currentZoom = longTrip
            ? startZoom +
              (travelZoom - startZoom) * ease(progress / 0.25) +
              (zoom - travelZoom) * ease((progress - 0.75) / 0.25)
            : startZoom + (zoom - startZoom) * pan;
          map.moveCamera({
            center: { lat: start.lat + latDistance * pan, lng: start.lng + lngDistance * pan },
            zoom: fractionalZoom ? currentZoom : Math.round(currentZoom),
          });
          focusFrame = browser.requestAnimationFrame(step);
        };
        focusFrame = browser.requestAnimationFrame(step);
      },
      zoomBy(step) {
        cancelFocus();
        const zoom = map.getZoom();
        if (zoom === undefined) return;

        fitListener?.remove();
        map.setZoom(Math.min(WEATHER_MAP_ZOOM.max, Math.max(WEATHER_MAP_ZOOM.min, zoom + step)));
      },
      resetOrientation() {
        map.moveCamera({ heading: 0, tilt: 0 });
      },
      setSatellite(enabled) {
        map.setMapTypeId(enabled ? 'hybrid' : 'roadmap');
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
        cancelFocus();
        fitListener?.remove();
        element.removeEventListener('wheel', cancelFocus, true);
        desktop.removeEventListener('change', updateGestures);
        event.clearInstanceListeners(map);
        restoreAuthFailure();
        element.replaceChildren();
      },
    };
  };
}
