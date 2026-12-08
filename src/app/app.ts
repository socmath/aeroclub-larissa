import { Location } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { PRIMARY_OUTLET, Router, RouterOutlet } from '@angular/router';
import { AIRPORTS_ROUTE } from './core/page-metadata';
import { Header } from './layout/header/header';
import { Footer } from './layout/footer/footer';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, Footer],
  template: `
    @if (!showAirportMap()) {
      <app-header />
    }
    <main>
      <router-outlet />
    </main>
    @if (!showAirportMap()) {
      <app-footer />
    }
  `,
})
export class App {
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  protected readonly showAirportMap = computed(() => {
    const url =
      this.router.lastSuccessfulNavigation()?.finalUrl ??
      this.router.parseUrl(this.location.path());
    const segments = url.root.children[PRIMARY_OUTLET]?.segments;
    return segments?.length === 1 && segments[0].path === AIRPORTS_ROUTE;
  });
}
