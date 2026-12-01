import { Component, ElementRef, Injector, afterNextRender, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ConsentChoice, ConsentService } from './consent.service';

@Component({
  selector: 'app-cookie-banner',
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (consent.bannerVisible()) {
      <section
        class="cookie-banner"
        role="dialog"
        aria-live="polite"
        aria-labelledby="cookie-title"
      >
        <h2 id="cookie-title">Cookies</h2>
        <p>
          Χρησιμοποιούμε cookies του Google Analytics για να μετράμε την επισκεψιμότητα και να
          βελτιώνουμε τον ιστότοπο. Θα ενεργοποιηθούν μόνο αν συμφωνήσετε. Μπορείτε να αλλάξετε την
          επιλογή σας οποιαδήποτε στιγμή από το κουμπί «Ρυθμίσεις cookies» κάτω αριστερά.
        </p>
        <div class="actions">
          <button #firstAction mat-stroked-button type="button" (click)="saveChoice('denied')">
            Απόρριψη
          </button>
          <button mat-flat-button type="button" (click)="saveChoice('granted')">Αποδοχή</button>
        </div>
      </section>
    } @else if (consent.analyticsConfigured) {
      <button
        #settingsButton
        class="cookie-settings"
        type="button"
        aria-labelledby="cookie-settings-label"
        aria-haspopup="dialog"
        (click)="openSettings()"
      >
        <span class="cookie-icon"><mat-icon>cookie</mat-icon></span>
        <span id="cookie-settings-label" class="cookie-label">Ρυθμίσεις cookies</span>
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
  private readonly settingsButton = viewChild<ElementRef<HTMLButtonElement>>('settingsButton');
  protected readonly consent = inject(ConsentService);

  protected openSettings(): void {
    this.consent.reopen();
    afterNextRender(() => this.firstAction()?.nativeElement.focus(), { injector: this.injector });
  }

  protected saveChoice(choice: ConsentChoice): void {
    if (choice === 'granted') {
      this.consent.grant();
    } else {
      this.consent.deny();
    }

    afterNextRender(() => this.settingsButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }
}
