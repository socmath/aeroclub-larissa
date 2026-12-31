import { mergeApplicationConfig, signal } from '@angular/core';
import { BootstrapContext, bootstrapApplication } from '@angular/platform-browser';
import { RenderMode, provideServerRendering, withRoutes } from '@angular/ssr';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { SUPABASE_CONFIG } from './app/core/auth/auth.config';
import { GTM_CONTAINER_ID } from './app/core/consent/analytics.config';
import { AIRPORTS_ROUTE, PRIVACY_ROUTE } from './app/core/page-metadata';
import { AirportWeatherService } from './app/sections/weather/airport-weather.service';
import { WeatherService } from './app/sections/weather/weather.service';

const serverConfig = mergeApplicationConfig(appConfig, {
  providers: [
    provideServerRendering(
      withRoutes([
        { path: '', renderMode: RenderMode.Prerender },
        { path: AIRPORTS_ROUTE, renderMode: RenderMode.Prerender },
        { path: PRIVACY_ROUTE, renderMode: RenderMode.Prerender },
        { path: '**', renderMode: RenderMode.Client },
      ]),
    ),
    // Load live weather and visitor-specific services in the browser.
    { provide: WeatherService, useValue: { state: signal({ status: 'loading' }) } },
    {
      provide: AirportWeatherService,
      useValue: {
        state: signal({ status: 'loading', airports: [], publishedAt: null }),
        larissa: signal(undefined),
      },
    },
    { provide: SUPABASE_CONFIG, useValue: { url: '', publishableKey: '' } },
    { provide: GTM_CONTAINER_ID, useValue: '' },
  ],
});

export default (context: BootstrapContext) => bootstrapApplication(App, serverConfig, context);
