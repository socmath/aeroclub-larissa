import { Component, inject } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIconModule, MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { CookieBanner } from '../../core/consent/cookie-banner';
import { PRIVACY_ROUTE } from '../../core/page-metadata';

@Component({
  selector: 'app-footer',
  imports: [MatIconModule, MatIconButton, CookieBanner, RouterLink],
  templateUrl: './footer.html',
  styleUrl: './footer.scss',
})
export class Footer {
  protected readonly year = new Date().getFullYear();
  protected readonly privacyPath = `/${PRIVACY_ROUTE}`;

  constructor() {
    const registry = inject(MatIconRegistry);
    const sanitizer = inject(DomSanitizer);
    for (const name of ['facebook', 'instagram']) {
      registry.addSvgIcon(name, sanitizer.bypassSecurityTrustResourceUrl(`assets/icons/${name}.svg`));
    }
  }

  protected openPrivacy(event: MouseEvent, link: HTMLAnchorElement): void {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    // An empty URL retrieves the named tab without reloading it.
    const tab = link.ownerDocument.defaultView?.open('', link.target);
    if (!tab) return;

    event.preventDefault();
    let currentUrl: string | undefined;
    try {
      currentUrl = tab.location.href;
    } catch {
      // The visitor may have navigated the tab to another origin.
    }
    if (currentUrl !== link.href) tab.location.replace(link.href);
    tab.focus();
  }
}
