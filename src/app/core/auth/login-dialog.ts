import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { AuthService, authErrorMessage, type MemberRole } from './auth.service';
import { PasswordForm } from './password-form';

type LoginMethod = 'password' | 'magiclink' | 'recovery';
type AccountPanel = 'account' | 'password' | 'invite';

@Component({
  selector: 'app-login-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    PasswordForm,
  ],
  templateUrl: './login-dialog.html',
  styleUrl: './login-dialog.scss',
})
export class LoginDialog {
  private readonly dialog = inject(MatDialogRef<LoginDialog>);
  protected readonly auth = inject(AuthService);
  protected readonly roleLabels: Record<MemberRole, string> = {
    admin: 'Διαχειριστής',
    editor: 'Συντάκτης',
    viewer: 'Αναγνώστης',
  };
  protected readonly method = signal<LoginMethod>('password');
  protected readonly accountPanel = signal<AccountPanel>('account');
  protected readonly email = signal('');
  protected readonly busy = signal(false);
  protected readonly message = signal('');
  protected readonly error = signal('');
  protected readonly passwordAction = computed(() => {
    switch (this.auth.user()?.hasPassword) {
      case true:
        return 'Αλλαγή κωδικού';
      case false:
        return 'Ορισμός κωδικού';
      default:
        return 'Διαχείριση κωδικού';
    }
  });
  protected readonly title = computed(() => {
    const user = this.auth.user();
    if (user) {
      if (this.accountPanel() === 'password') return this.passwordAction();
      if (this.accountPanel() === 'invite' && user.role === 'admin') return 'Πρόσκληση μέλους';
      return 'Ο λογαριασμός μου';
    }
    switch (this.method()) {
      case 'magiclink':
        return 'Σύνδεση με Magic Link';
      case 'recovery':
        return 'Επαναφορά κωδικού';
      default:
        return 'Σύνδεση';
    }
  });

  protected selectMethod(method: LoginMethod): void {
    this.method.set(method);
    this.clearFeedback();
  }

  protected showAccountPanel(panel: AccountPanel): void {
    this.accountPanel.set(panel);
    this.clearFeedback();
  }

  protected passwordSaved(): void {
    this.showAccountPanel('account');
    this.message.set('Ο κωδικός σας αποθηκεύτηκε.');
  }

  protected async invite(event: Event, form: HTMLFormElement): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    const fields = new FormData(form);
    this.clearFeedback();
    this.busy.set(true);
    try {
      await this.auth.inviteMember(
        String(fields.get('email') ?? ''),
        String(fields.get('first_name') ?? ''),
        String(fields.get('last_name') ?? ''),
      );
      form.reset();
      this.message.set('Η πρόσκληση στάλθηκε.');
    } catch (error) {
      this.error.set(authErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async submit(event: Event, form: HTMLFormElement): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    const fields = new FormData(form);
    const email = String(fields.get('email') ?? '');
    this.clearFeedback();
    this.busy.set(true);
    try {
      const method = this.method();
      if (method === 'password') {
        await this.auth.signInWithPassword(email, String(fields.get('password') ?? ''));
        this.dialog.close();
      } else {
        await this.auth.sendEmailLink(email, method);
        this.message.set(
          'Αν η διεύθυνση αντιστοιχεί σε λογαριασμό, θα λάβετε email με τον σύνδεσμο.',
        );
      }
    } catch (error) {
      this.error.set(authErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async signOut(): Promise<void> {
    if (this.busy()) return;
    this.clearFeedback();
    this.busy.set(true);
    try {
      await this.auth.signOut();
      this.dialog.close();
    } catch (error) {
      this.error.set(authErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  private clearFeedback(): void {
    this.message.set('');
    this.error.set('');
  }
}
