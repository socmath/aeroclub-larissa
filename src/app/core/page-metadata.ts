import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ENGLISH_PATH, SITE_IN_ENGLISH } from './site-locale';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

const SITE_URL = 'https://www.aeroclublarissas.gr';
export const AIRPORTS_ROUTE = 'airports';
export const PRIVACY_ROUTE = 'privacy';

interface PageMetadata {
  path: string;
  description: string;
  image: string;
}

export const HOME_TITLE = $localize`Αερολέσχη Λάρισας - Πτήσεις ΥΠΑΜ και αερομοντελισμός`;
export const HOME_METADATA: PageMetadata = {
  path: '/',
  description:
    $localize`Γνωρίστε την Αερολέσχη Λάρισας, τις πτήσεις ΥΠΑΜ και τον αερομοντελισμό στο πεδίο Τερψιθέας. Δείτε τον τοπικό καιρό και τον χάρτη αεροδρομίων της Ελλάδας.`,
  image: '/assets/hero/t4.jpg',
};

export const AIRPORTS_TITLE = $localize`Χάρτης αεροδρομίων και πεδίων προσγείωσης στην Ελλάδα`;
export const AIRPORTS_METADATA: PageMetadata = {
  path: `/${AIRPORTS_ROUTE}`,
  description:
    $localize`Διαδραστικός χάρτης αεροδρομίων και πεδίων προσγείωσης στην Ελλάδα, με κωδικούς ICAO, στοιχεία διαδρόμων και δελτία METAR/TAF όπου διατίθενται.`,
  image: '/assets/images/weather-map-preview-road.webp',
};

export const PRIVACY_TITLE = $localize`:@@privacy.title:Πολιτική απορρήτου · Αερολέσχη Λάρισας`;
export const PRIVACY_METADATA: PageMetadata = {
  path: `/${PRIVACY_ROUTE}`,
  description:
    $localize`:@@privacy.description:Πώς χρησιμοποιεί η Αερολέσχη Λάρισας τα προσωπικά δεδομένα και τα cookies στον ιστότοπό της.`,
  image: '/assets/hero/t4.jpg',
};

@Injectable()
export class PageTitleStrategy extends TitleStrategy {
  private readonly document = inject(DOCUMENT);
  private readonly meta = inject(Meta);
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const title = this.buildTitle(snapshot);
    if (title) this.title.setTitle(title);

    const page = snapshot.root.firstChild?.data['metadata'] as PageMetadata | undefined;
    const url = page ? SITE_URL + (SITE_IN_ENGLISH ? ENGLISH_PATH : '') + page.path : null;
    const canonical = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (url) {
      const link = canonical ?? this.document.createElement('link');
      link.rel = 'canonical';
      link.href = url;
      if (!canonical) this.document.head.appendChild(link);
    } else {
      canonical?.remove();
    }

    for (const [language, prefix] of [['el', ''], ['en', ENGLISH_PATH]]) {
      const existing = this.document.head.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${language}"]`);
      if (page) {
        const link = existing ?? this.document.createElement('link');
        link.rel = 'alternate';
        link.hreflang = language;
        link.href = SITE_URL + prefix + page.path;
        if (!existing) this.document.head.appendChild(link);
      } else {
        existing?.remove();
      }
    }

    this.updateTag('property', 'og:locale', SITE_IN_ENGLISH ? 'en_GB' : 'el_GR');
    this.updateTag('property', 'og:site_name', $localize`Αερολέσχη Λάρισας`);
    this.updateTag('name', 'author', $localize`Αερολέσχη Λάρισας`);
    this.updateTag('name', 'description', page?.description);
    this.updateTag('property', 'og:title', page ? title : undefined);
    this.updateTag('property', 'og:description', page?.description);
    this.updateTag('property', 'og:url', url ?? undefined);
    this.updateTag('property', 'og:image', page ? SITE_URL + page.image : undefined);
  }

  private updateTag(attribute: 'name' | 'property', key: string, value: string | undefined): void {
    const selector = `${attribute}="${key}"`;
    if (value) this.meta.updateTag({ [attribute]: key, content: value }, selector);
    else this.meta.removeTag(selector);
  }
}
