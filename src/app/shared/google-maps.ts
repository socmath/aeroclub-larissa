import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
import { environment } from '../../environments/environment';
import { SITE_IN_ENGLISH } from '../core/site-locale';

let loaderConfigured = false;

export function loadGoogleMaps() {
  if (!loaderConfigured) {
    setOptions({
      key: environment.googleMapsApiKey,
      v: 'quarterly',
      language: SITE_IN_ENGLISH ? 'en' : 'el',
      region: 'GR',
    });
    loaderConfigured = true;
  }

  return Promise.all([importLibrary('maps'), importLibrary('marker'), importLibrary('core')]);
}

export function watchGoogleMapsAuthFailure(window: Window, onFailure: () => void): () => void {
  const browser = window as Window & { gm_authFailure?: () => void };
  const previous = browser.gm_authFailure;
  const callback = () => {
    onFailure();
    previous?.();
  };
  browser.gm_authFailure = callback;
  return () => {
    if (browser.gm_authFailure === callback) browser.gm_authFailure = previous;
  };
}
