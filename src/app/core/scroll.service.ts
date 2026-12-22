import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent, throttleTime } from 'rxjs';

export const SECTIONS = [
  { id: 'home', label: $localize`Αρχική` },
  { id: 'about', label: $localize`Σχετικά` },
  { id: 'weather', label: $localize`Καιρός` },
  { id: 'links', label: $localize`Σύνδεσμοι` },
  { id: 'contact', label: $localize`Επικοινωνία` },
] as const;

/** Tracks scroll position (scrolled header + active section) and scrolls to sections. */
@Injectable({ providedIn: 'root' })
export class ScrollService {
  private readonly document = inject(DOCUMENT);

  readonly scrolled = signal(false);
  readonly activeSection = signal<string>('home');

  constructor() {
    const win = this.document.defaultView;
    if (!win) return;

    fromEvent(win, 'scroll', { passive: true })
      .pipe(throttleTime(50, undefined, { leading: true, trailing: true }), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.update(win));
  }

  scrollTo(id: string): void {
    const el = this.document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const history = this.document.defaultView?.history;
    history?.replaceState(history.state, '', `#${id}`);
  }

  private update(win: Window): void {
    const y = win.scrollY;
    this.scrolled.set(y > 32);

    let current: string = SECTIONS[0].id;
    for (const { id } of SECTIONS) {
      const el = this.document.getElementById(id);
      if (el && y >= el.offsetTop - 200) current = id;
    }
    this.activeSection.set(current);
  }
}
