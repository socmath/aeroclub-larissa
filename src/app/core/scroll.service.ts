import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, afterNextRender, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { animationFrameScheduler, auditTime, fromEvent, tap, throttleTime } from 'rxjs';

const BRAND_SCROLL_DISTANCE = 96;

export const SECTIONS = [
  { id: 'home', label: $localize`Αρχική` },
  { id: 'about', label: $localize`Σχετικά` },
  { id: 'weather', label: $localize`Καιρός` },
  { id: 'links', label: $localize`Σύνδεσμοι` },
  { id: 'contact', label: $localize`Επικοινωνία` },
] as const;

/** Tracks the header and active section and scrolls to sections. */
@Injectable({ providedIn: 'root' })
export class ScrollService {
  private readonly document = inject(DOCUMENT);

  readonly scrolled = signal(false);
  readonly brandProgress = signal(0);
  readonly activeSection = signal<string>('home');

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const win = this.document.defaultView;
      if (!win) return;

      this.updateHeader(win.scrollY);
      this.updateActiveSection(win.scrollY);

      fromEvent(win, 'scroll', { passive: true })
        .pipe(
          auditTime(0, animationFrameScheduler),
          tap(() => this.updateHeader(win.scrollY)),
          throttleTime(50, undefined, { leading: true, trailing: true }),
          takeUntilDestroyed(destroyRef),
        )
        .subscribe(() => this.updateActiveSection(win.scrollY));
    });
  }

  scrollTo(id: string): void {
    const el = this.document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const history = this.document.defaultView?.history;
    history?.replaceState(history.state, '', `#${id}`);
  }

  private updateHeader(y: number): void {
    this.scrolled.set(y > 32);
    this.brandProgress.set(Math.min(1, Math.max(0, y / BRAND_SCROLL_DISTANCE)));
  }

  private updateActiveSection(y: number): void {
    let current: string = SECTIONS[0].id;
    for (const { id } of SECTIONS) {
      const el = this.document.getElementById(id);
      if (el && y >= el.offsetTop - 200) current = id;
    }
    this.activeSection.set(current);
  }
}
