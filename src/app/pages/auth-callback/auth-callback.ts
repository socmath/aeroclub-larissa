import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from '../../core/auth/auth.service';
import { PasswordForm } from '../../core/auth/password-form';

@Component({
  selector: 'app-auth-callback',
  imports: [MatButtonModule, RouterLink, PasswordForm],
  template: `
    <section class="auth-card" aria-labelledby="auth-title">
      @if (error()) {
        <h1 id="auth-title" i18n>Σύνδεση</h1>
        <p role="alert">{{ error() }}</p>
        <a mat-stroked-button routerLink="/" [replaceUrl]="true" i18n>Επιστροφή στην αρχική</a>
      } @else if (settingPassword()) {
        @if (auth.user(); as user) {
          <h1 id="auth-title" i18n>Ορίστε τον κωδικό σας</h1>
          <p class="member-email">{{ user.email }}</p>
          <app-password-form [email]="user.email" (saved)="goHome()" />
          <a mat-button class="continue-link" routerLink="/" [replaceUrl]="true"
              i18n>Συνέχεια στην αρχική</a
          >
        } @else {
          <h1 id="auth-title" i18n>Η συνεδρία έληξε</h1>
          <a mat-stroked-button routerLink="/" [replaceUrl]="true" i18n>Επιστροφή στην αρχική</a>
        }
      } @else {
        <h1 id="auth-title" i18n>Σύνδεση</h1>
        <p role="status" i18n>Γίνεται επαλήθευση του συνδέσμου σας…</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: calc(var(--app-header-height) + 2rem) 1rem 2rem;
      min-height: 65dvh;
    }

    .auth-card {
      width: min(100%, 28rem);
      margin: 0 auto;
      padding: clamp(1.25rem, 4vw, 2rem);
      border: 1px solid var(--app-border);
      border-radius: 12px;
      background: var(--app-surface-alt);
    }

    h1 {
      color: var(--app-primary-deep);
    }
    .member-email {
      overflow-wrap: anywhere;
    }
    .continue-link {
      margin-top: 0.75rem;
    }
  `,
})
export class AuthCallbackPage implements OnInit {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  protected readonly settingPassword = signal(false);
  protected readonly error = signal('');

  async ngOnInit(): Promise<void> {
    try {
      const next = await this.auth.completeEmailSignIn();
      if (this.destroyRef.destroyed) return;
      if (next === 'home') {
        this.goHome();
      } else {
        this.settingPassword.set(true);
      }
    } catch (error) {
      this.error.set(authErrorMessage(error));
    }
  }

  protected goHome(): void {
    void this.router.navigateByUrl('/', { replaceUrl: true });
  }
}
