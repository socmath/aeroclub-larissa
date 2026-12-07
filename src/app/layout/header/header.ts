import { Component, DestroyRef, ElementRef, computed, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatToolbarModule } from '@angular/material/toolbar';
import { PRIMARY_OUTLET, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { SECTIONS, ScrollService } from '../../core/scroll.service';
import { WeatherMapDialogService } from '../../sections/weather/weather-map/weather-map-dialog.service';

function isModifiedClick(event: MouseEvent): boolean {
  return event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
}

@Component({
  selector: 'app-header',
  imports: [MatToolbarModule, MatButtonModule, MatIconModule, MatMenuModule],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly snackBar = inject(MatSnackBar);
  private readonly weatherMap = inject(WeatherMapDialogService);
  private readonly menuButton = viewChild.required('menuButton', {
    read: ElementRef<HTMLButtonElement>,
  });
  protected readonly auth = inject(AuthService);
  protected readonly authEnabled = environment.authEnabled;
  protected readonly scroll = inject(ScrollService);
  protected readonly sections = SECTIONS;
  protected readonly airportMap = { href: '/#airport-map', label: 'Αεροδρόμια / Πεδία' };
  protected readonly compactBrand = computed(() => {
    const path = this.router.lastSuccessfulNavigation()?.finalUrl?.root.children[PRIMARY_OUTLET];
    return this.scroll.scrolled() || (path?.segments.length ?? 0) > 0;
  });

  protected go(event: MouseEvent, id: string): void {
    if (isModifiedClick(event)) return;

    event.preventDefault();
    if (this.router.url.split(/[?#]/)[0] !== '/') {
      void this.router.navigate(['/'], { fragment: id });
      return;
    }
    this.scroll.scrollTo(id);
  }

  protected async openMap(event: MouseEvent, fromMobileMenu = false): Promise<void> {
    if (isModifiedClick(event)) return;

    event.preventDefault();
    const restoreFocus = fromMobileMenu ? this.menuButton().nativeElement : undefined;
    const opened = await this.weatherMap.open(this.destroyRef, restoreFocus);
    if (!opened && !this.destroyRef.destroyed) {
      this.snackBar.open('Ο χάρτης δεν άνοιξε. Δοκιμάστε ξανά.', 'OK', { duration: 5000 });
    }
  }

  protected async openAccount(): Promise<void> {
    const { LoginDialog } = await import('../../core/auth/login-dialog');
    const id = 'member-account-dialog';
    if (this.dialog.getDialogById(id)) return;
    this.dialog.open(LoginDialog, {
      id,
      panelClass: 'member-account-panel',
      width: '26rem',
      maxWidth: 'calc(100vw - 2rem)',
      maxHeight: 'calc(100dvh - 2rem)',
    });
  }
}
