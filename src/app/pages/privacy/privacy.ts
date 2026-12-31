import { DOCUMENT } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-privacy',
  imports: [MatButtonModule],
  templateUrl: './privacy.html',
  styleUrl: './privacy.scss',
})
export class PrivacyPage {
  private readonly document = inject(DOCUMENT);
  protected readonly closeUnavailable = signal(false);

  protected closeTab(): void {
    const view = this.document.defaultView;
    if (!view) return;

    view.close();
    this.closeUnavailable.set(!view.closed);
  }
}
