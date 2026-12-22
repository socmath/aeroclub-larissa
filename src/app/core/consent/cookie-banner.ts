import { Component, ElementRef, Injector, afterNextRender, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ConsentChoice, ConsentService } from './consent.service';

@Component({
  selector: 'app-cookie-banner',
  imports: [MatButtonModule],
  template: `
    @if (consent.bannerVisible()) {
      <section
        class="cookie-banner"
        role="dialog"
        aria-live="polite"
        aria-labelledby="cookie-title"
      >
        <h2 id="cookie-title">Cookies</h2>
        <p i18n>
          Χρησιμοποιούμε cookies του Google Analytics για να μετράμε την επισκεψιμότητα και να
          βελτιώνουμε τον ιστότοπο. Θα ενεργοποιηθούν μόνο αν συμφωνήσετε. Μπορείτε να αλλάξετε την
          επιλογή σας οποιαδήποτε στιγμή από τις «Ρυθμίσεις cookies» στο κάτω μέρος της σελίδας.
        </p>
        <div class="actions">
          <button #firstAction mat-stroked-button type="button" (click)="saveChoice('denied')" i18n>
            Απόρριψη
          </button>
          <button mat-flat-button type="button" (click)="saveChoice('granted')" i18n>Αποδοχή</button>
        </div>
      </section>
    } @else if (consent.analyticsConfigured) {
      <button
        #settingsTrigger
        class="cookie-settings"
        type="button"
        aria-haspopup="dialog"
        (click)="openSettings()"
        i18n
      >
        Ρυθμίσεις cookies
      </button>
    }
  `,
  styleUrl: './cookie-banner.scss',
})
export class CookieBanner {
  private readonly injector = inject(Injector);
  private readonly firstAction = viewChild('firstAction', {
    read: ElementRef<HTMLButtonElement>,
  });
  private readonly settingsTrigger = viewChild<ElementRef<HTMLButtonElement>>('settingsTrigger');
  private openedFromFooter = false;
  protected readonly consent = inject(ConsentService);

  protected openSettings(): void {
    this.openedFromFooter = true;
    this.consent.reopen();
    afterNextRender(() => this.firstAction()?.nativeElement.focus(), { injector: this.injector });
  }

  protected saveChoice(choice: ConsentChoice): void {
    if (choice === 'granted') {
      this.consent.grant();
    } else {
      this.consent.deny();
    }

    if (this.openedFromFooter) {
      this.openedFromFooter = false;
      afterNextRender(() => this.settingsTrigger()?.nativeElement.focus(), {
        injector: this.injector,
      });
    }
  }
}
