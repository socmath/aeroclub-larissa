import { tileLayer } from 'leaflet';

export { divIcon, map, marker } from 'leaflet';

let stylesheet: Promise<void> | undefined;

export function loadLeafletStyles(): Promise<void> {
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
  return stylesheet;
}

export function openStreetMapLayer(maxZoom: number) {
  return tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxNativeZoom: 19,
    maxZoom,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    referrerPolicy: 'strict-origin-when-cross-origin',
  });
}
