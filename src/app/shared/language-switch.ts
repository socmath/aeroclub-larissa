import { Component, computed, inject } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { Router } from '@angular/router';
import { ENGLISH_PATH, SITE_IN_ENGLISH } from '../core/site-locale';

@Component({
  selector: 'app-language-switch',
  imports: [MatIcon],
  template: `
    <a [href]="url()" [attr.hreflang]="language" [attr.lang]="language" [attr.aria-label]="label">
      <span class="badge">
        <mat-icon aria-hidden="true">language</mat-icon>
        {{ abbreviation }}
      </span>
    </a>
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    a {
      display: grid;
      place-items: center;
      min-width: 2.75rem;
      min-height: 2.75rem;
      color: inherit;
      text-decoration: none;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.1875rem;
      padding: 0.3125rem 0.25rem;
      border: 1px solid color-mix(in srgb, currentColor 40%, transparent);
      border-radius: 0.375rem;
      background: color-mix(in srgb, currentColor 8%, transparent);
      font-size: 0.6875rem;
      font-weight: 700;
      line-height: 1;
    }

    mat-icon {
      width: 0.875rem;
      height: 0.875rem;
      font-size: 0.875rem;
    }

    a:is(:hover, :focus-visible) .badge {
      border-color: currentColor;
      background: color-mix(in srgb, currentColor 16%, transparent);
    }

    a:focus-visible {
      outline: none;
    }

    a:focus-visible .badge {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }
  `,
})
export class LanguageSwitch {
  private readonly router = inject(Router);
  protected readonly language = SITE_IN_ENGLISH ? 'el' : 'en';
  protected readonly abbreviation = SITE_IN_ENGLISH ? 'ΕΛ' : 'EN';
  protected readonly label = SITE_IN_ENGLISH ? 'Ελληνικά' : 'English';
  protected readonly url = computed(() => {
    const navigation = this.router.lastSuccessfulNavigation();
    const path = navigation?.finalUrl ? this.router.serializeUrl(navigation.finalUrl) : '/';
    return SITE_IN_ENGLISH ? path : ENGLISH_PATH + path;
  });
}
