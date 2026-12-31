import { LocationStrategy } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { PRIMARY_OUTLET, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { LanguageSwitch } from '../../shared/language-switch';
import { SECTIONS, ScrollService } from '../../core/scroll.service';

function isModifiedClick(event: MouseEvent): boolean {
  return event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
}

@Component({
  selector: 'app-header',
  imports: [
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    RouterLink,
    RouterLinkActive,
    LanguageSwitch,
  ],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  protected readonly homeHref = inject(LocationStrategy).prepareExternalUrl('/');
  protected readonly labels = {
    myAccount: $localize`Ο λογαριασμός μου`,
    signIn: $localize`Σύνδεση`,
    account: $localize`Λογαριασμός`,
  };
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  protected readonly onHome = computed(() => {
    const path = this.router.lastSuccessfulNavigation()?.finalUrl?.root.children[PRIMARY_OUTLET];
    return !path?.segments.length;
  });
  protected readonly auth = inject(AuthService);
  protected readonly authEnabled = environment.authEnabled;
  protected readonly scroll = inject(ScrollService);
  protected readonly sections = SECTIONS;
  protected readonly compactBrand = computed(() => this.scroll.scrolled() || !this.onHome());
  protected readonly brandProgress = computed(() =>
    this.onHome() ? this.scroll.brandProgress() : 1,
  );
  protected readonly activeSection = computed(() =>
    this.onHome() ? this.scroll.activeSection() : null,
  );

  protected go(event: MouseEvent, id: string): void {
    if (isModifiedClick(event)) return;

    event.preventDefault();
    if (this.router.url.split(/[?#]/)[0] !== '/') {
      void this.router.navigate(['/'], { fragment: id });
      return;
    }
    this.scroll.scrollTo(id);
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
