import { Location } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { PRIMARY_OUTLET, Router, RouterOutlet } from '@angular/router';
import { AIRPORTS_ROUTE, PRIVACY_ROUTE } from './core/page-metadata';
import { Header } from './layout/header/header';
import { Footer } from './layout/footer/footer';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, Footer],
  template: `
    @if (showSiteChrome()) {
      <app-header />
    }
    <main>
      <router-outlet />
    </main>
    @if (showSiteChrome()) {
      <app-footer />
    }
  `,
})
export class App {
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  protected readonly showSiteChrome = computed(() => {
    const url =
      this.router.lastSuccessfulNavigation()?.finalUrl ??
      this.router.parseUrl(this.location.path());
    const segments = url.root.children[PRIMARY_OUTLET]?.segments;
    const path = segments?.length === 1 ? segments[0].path : undefined;
    return path !== AIRPORTS_ROUTE && path !== PRIVACY_ROUTE;
  });
}
