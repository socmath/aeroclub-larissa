import { InjectionToken } from '@angular/core';

export const SUPABASE_CONFIG = new InjectionToken<{ url: string; publishableKey: string }>(
  'Supabase project configuration',
  {
    providedIn: 'root',
    factory: () => ({
      url: 'https://wcvbnevyxwlroflllrxa.supabase.co',
      publishableKey: 'sb_publishable_UAWIyh6_g6Qbyz89JrRVxg_KpGSQ240',
    }),
  },
);
