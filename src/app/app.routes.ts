import { Routes } from '@angular/router';
import { AUTH_CALLBACK_ROUTE } from './core/auth/email-link';
import { HomePage } from './pages/home/home';

export const routes: Routes = [
  { path: '', component: HomePage, title: 'Αερολέσχη Λάρισας - Πτήσεις ΥΠΑΜ και αερομοντελισμός' },
  {
    path: AUTH_CALLBACK_ROUTE,
    loadComponent: () => import('./pages/auth-callback/auth-callback').then((m) => m.AuthCallbackPage),
    title: 'Σύνδεση · Αερολέσχη Λάρισας',
  },
  { path: '**', redirectTo: '' },
];
