import type { Airfield } from './airfield-catalog';

export type MapStatus = 'loading' | 'ready' | 'partial' | 'unavailable';
export const WEATHER_MAP_ZOOM = { min: 4, max: 21 } as const;

export interface WeatherMapView {
  fit(airfields: readonly Airfield[]): void;
  focus(airfield: Airfield): void;
  zoomBy(step: -1 | 1): void;
  resetOrientation?(): void;
  setSatellite?(enabled: boolean): void;
  addMarker(airfield: Airfield, select: () => void): WeatherMapMarker;
  destroy(): void;
}

export interface WeatherMapMarker {
  update(airfield: Airfield, selected: boolean): void;
  remove(): void;
}

export type CreateWeatherMapView = (
  element: HTMLElement,
  reportStatus: (status: MapStatus) => void,
  reportZoom: (zoom: number) => void,
  reportHeading: (heading: number | null) => void,
) => WeatherMapView;

export function bindMarkerPresentation(
  marker: HTMLElement,
  content: HTMLElement,
  setZIndex: (zIndex: number) => void,
) {
  const label = content.firstElementChild!;
  const events = new AbortController();
  const { signal } = events;
  let selected = false;
  let hovered = false;
  let focused = false;

  function updatePriority() {
    const highlighted = hovered || focused;
    content.classList.toggle('is-highlighted', highlighted);
    setZIndex(highlighted ? 2000 : selected ? 1000 : 0);
  }

  marker.addEventListener(
    'pointerenter',
    () => {
      hovered = true;
      updatePriority();
    },
    { signal },
  );
  marker.addEventListener(
    'pointerleave',
    () => {
      hovered = false;
      updatePriority();
    },
    { signal },
  );
  marker.addEventListener(
    'focusin',
    () => {
      focused = true;
      updatePriority();
    },
    { signal },
  );
  marker.addEventListener(
    'focusout',
    () => {
      focused = false;
      updatePriority();
    },
    { signal },
  );

  return {
    update(airfield: Airfield, isSelected: boolean) {
      selected = isSelected;
      const { name, code } = airfield;
      label.textContent = code && code !== 'ZZZZ' ? code : name;
      marker.setAttribute('aria-label', code ? `${name} (${code})` : name);
      marker.setAttribute('aria-pressed', String(selected));
      content.classList.toggle('is-selected', selected);
      updatePriority();
    },
    destroy: () => events.abort(),
  };
}
