import { Component, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { AuthService, authErrorMessage } from './auth.service';

@Component({
  selector: 'app-password-form',
  imports: [MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <form (submit)="save($event, password, confirmation)">
      <input type="email" name="email" autocomplete="username" [value]="email()" hidden />
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label i18n>Νέος κωδικός</mat-label>
        <input
          matInput
          #password
          type="password"
          name="new-password"
          autocomplete="new-password"
          required
          minlength="8"
          [readonly]="busy()"
        />
        <mat-hint i18n>Τουλάχιστον 8 χαρακτήρες</mat-hint>
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label i18n>Επιβεβαίωση κωδικού</mat-label>
        <input
          matInput
          #confirmation
          type="password"
          name="confirm-password"
          autocomplete="new-password"
          required
          minlength="8"
          [readonly]="busy()"
        />
      </mat-form-field>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      <button mat-flat-button type="submit" [disabled]="busy()">
        {{ busy() ? labels.saving : labels.savePassword }}
      </button>
    </form>
  `,
  styles: `
    form {
      display: grid;
      gap: 0.875rem;
    }
    button {
      justify-self: var(--password-form-submit-alignment, start);
    }
    .error {
      color: var(--mat-sys-error);
      margin: 0;
    }
  `,
})
export class PasswordForm {
  protected readonly labels = {
    saving: $localize`Αποθήκευση…`,
    savePassword: $localize`Αποθήκευση κωδικού`,
  };
  private readonly auth = inject(AuthService);
  readonly email = input.required<string>();
  readonly saved = output<void>();
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async save(
    event: Event,
    password: HTMLInputElement,
    confirmation: HTMLInputElement,
  ): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    if (password.value !== confirmation.value) {
      this.error.set($localize`Οι δύο κωδικοί πρέπει να είναι ίδιοι.`);
      confirmation.focus();
      return;
    }

    this.error.set('');
    this.busy.set(true);
    try {
      await this.auth.updatePassword(password.value);
      this.saved.emit();
    } catch (error) {
      this.error.set(authErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
