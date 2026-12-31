import { Routes } from '@angular/router';
import { AUTH_CALLBACK_ROUTE } from './core/auth/email-link';
import {
  AIRPORTS_METADATA,
  AIRPORTS_ROUTE,
  AIRPORTS_TITLE,
  HOME_METADATA,
  HOME_TITLE,
  PRIVACY_METADATA,
  PRIVACY_ROUTE,
  PRIVACY_TITLE,
} from './core/page-metadata';
import { HomePage } from './pages/home/home';

export const routes: Routes = [
  { path: '', component: HomePage, title: HOME_TITLE, data: { metadata: HOME_METADATA } },
  {
    path: AIRPORTS_ROUTE,
    loadComponent: () =>
      import('./sections/weather/weather-map/weather-map').then((m) => m.WeatherMap),
    title: AIRPORTS_TITLE,
    data: { metadata: AIRPORTS_METADATA },
  },
  {
    path: PRIVACY_ROUTE,
    loadComponent: () => import('./pages/privacy/privacy').then((m) => m.PrivacyPage),
    title: PRIVACY_TITLE,
    data: { metadata: PRIVACY_METADATA },
  },
  {
    path: AUTH_CALLBACK_ROUTE,
    loadComponent: () =>
      import('./pages/auth-callback/auth-callback').then((m) => m.AuthCallbackPage),
    title: $localize`Σύνδεση · Αερολέσχη Λάρισας`,
  },
  { path: '**', redirectTo: '' },
];
