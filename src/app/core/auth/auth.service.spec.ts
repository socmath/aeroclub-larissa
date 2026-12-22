import { environment } from '../../../environments/environment';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Header } from '../../layout/header/header';
import { SUPABASE_CONFIG } from './auth.config';
import { AuthService } from './auth.service';

let projectIndex = 0;
let projectUrl: string;
let storageKey: string;
const email = 'member@example.com';
const member = {
  id: '49b49fc4-2ff1-4a59-94f8-ce487be0b6f2',
  email,
  email_confirmed_at: '2026-11-15T00:00:00Z',
  invited_at: '2026-11-14T00:00:00Z',
  app_metadata: {},
  user_metadata: {},
};

function session(user = member) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const payload = btoa(JSON.stringify({ exp: expiresAt }));
  return {
    user,
    access_token: `eyJhbGciOiJIUzI1NiJ9.${payload.replace(/=+$/, '')}.c2ln`,
    refresh_token: 'test-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
  };
}

function setup(
  user = member,
  profile:
    { first_name: string | null; last_name: string | null } | { full_name: string | null } = {
    first_name: 'Μέλος',
    last_name: 'Αερολέσχης',
  },
  hasPassword: boolean | null = true,
) {
  const fetch = vi.fn(async (url: string, _options?: RequestInit) => {
    const request = new URL(url);
    switch (request.pathname) {
      case '/auth/v1/token':
        return Response.json(session(user));
      case '/auth/v1/otp':
        return Response.json({});
      case '/auth/v1/recover':
        return Response.json({});
      case '/auth/v1/user':
        return Response.json(user);
      case '/auth/v1/logout':
        return new Response(null, { status: 204 });
      case '/functions/v1/invite-member':
        return new Response(null, { status: 204 });
      case '/rest/v1/profiles':
        if (
          'full_name' in profile &&
          request.searchParams.get('select') === 'first_name,last_name'
        ) {
          return Response.json(
            { code: '42703', message: 'column profiles.first_name does not exist' },
            { status: 400 },
          );
        }
        return Response.json([profile]);
      case '/rest/v1/user_roles':
        return Response.json([{ role: 'admin' }]);
      case '/rest/v1/rpc/current_member_has_password':
        return hasPassword === null
          ? Response.json({ code: 'PGRST202' }, { status: 404 })
          : Response.json(hasPassword);
      default:
        throw new Error(`Unexpected request to ${url}`);
    }
  });
  vi.stubGlobal('fetch', fetch);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: SUPABASE_CONFIG,
        useValue: { url: projectUrl, publishableKey: 'sb_publishable_test' },
      },
    ],
  });
  return { auth: TestBed.inject(AuthService), fetch };
}

describe('member authentication', () => {
  const authEnabled = environment.authEnabled;

  beforeEach(() => {
    environment.authEnabled = true;
    const project = `aeroclub-test-${++projectIndex}`;
    projectUrl = `https://${project}.supabase.co`;
    storageKey = `sb-${project}-auth-token`;
    localStorage.clear();
    history.replaceState(null, '', '/');
  });

  afterEach(() => {
    environment.authEnabled = authEnabled;
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    localStorage.clear();
    history.replaceState(null, '', '/');
  });

  it('requests a Magic Link without creating a user', async () => {
    const { auth, fetch } = setup();
    await auth.sendEmailLink(email, 'magiclink');
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(
        `/auth/v1/otp?redirect_to=${encodeURIComponent(`${location.origin}/auth/callback`)}`,
      ),
      expect.objectContaining({ body: expect.stringContaining('"create_user":false') }),
    );
    expect(auth.user()).toBeNull();
  });

  it('blocks invitation requests from a visitor', async () => {
    const { auth, fetch } = setup();
    await expect(auth.inviteMember('new@example.com', 'John', 'Smith')).rejects.toThrow(
      'Μόνο οι διαχειριστές',
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('requests password recovery and saves a new password after the member signs in', async () => {
    const { auth, fetch } = setup();
    await auth.sendEmailLink(email, 'recovery');
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(
        `/auth/v1/recover?redirect_to=${encodeURIComponent(`${location.origin}/auth/callback`)}`,
      ),
      expect.objectContaining({ body: expect.stringContaining(`"email":"${email}"`) }),
    );
    await expect(auth.updatePassword('new-test-password')).rejects.toThrow('Συνδεθείτε ξανά');

    await auth.signInWithPassword(email, 'test-password');
    await auth.updatePassword('new-test-password');
    expect(fetch).toHaveBeenCalledWith(
      `${projectUrl}/auth/v1/user`,
      expect.objectContaining({
        method: 'PUT',
        body: expect.stringContaining('"password":"new-test-password"'),
      }),
    );
  });

  it('opens the login dialog from the header and offers password, Magic Link and recovery', async () => {
    setup();
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('button[aria-label="Σύνδεση"]')!.click();

    const dialog = await vi.waitFor(() => {
      TestBed.tick();
      const dialog = document.querySelector<HTMLElement>('mat-dialog-container');
      expect(dialog).not.toBeNull();
      return dialog!;
    });
    expect(dialog.querySelector('input[autocomplete="username"]')).not.toBeNull();
    expect(dialog.querySelector('input[autocomplete="current-password"]')).not.toBeNull();

    const buttons = [...dialog.querySelectorAll('button')];
    expect(buttons.some((button) => button.textContent.includes('Ξεχάσατε τον κωδικό σας;'))).toBe(
      true,
    );
    buttons.find((button) => button.textContent.includes('Σύνδεση με Magic Link'))!.click();
    TestBed.tick();
    expect(dialog.querySelector('input[type="password"]')).toBeNull();
    expect(dialog.querySelector('button[type="submit"]')?.textContent).toContain(
      'Αποστολή συνδέσμου',
    );
  });

  it('signs in with a password and clears the session on sign-out', async () => {
    const { auth, fetch } = setup();
    await auth.signInWithPassword(email, 'test-password');
    expect(auth.user()).toMatchObject({ id: member.id, email, hasPassword: true });
    expect(localStorage.getItem(storageKey)).not.toBeNull();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('grant_type=password'),
      expect.anything(),
    );

    await auth.signOut();
    expect(auth.user()).toBeNull();
    expect(localStorage.getItem(storageKey)).toBeNull();
  });

  it('rejects and clears a session for an account that was not invited', async () => {
    const { auth } = setup({ ...member, invited_at: '' });
    await expect(auth.signInWithPassword(email, 'test-password')).rejects.toThrow(
      'Ελέγξτε το email',
    );
    expect(auth.user()).toBeNull();
    expect(localStorage.getItem(storageKey)).toBeNull();
  });

  it('restores the admin profile and sends member metadata from the invitation form', async () => {
    localStorage.setItem(storageKey, JSON.stringify(session()));
    const { auth, fetch } = setup();

    await vi.waitFor(() => {
      TestBed.tick();
      expect(auth.user()).toEqual({
        id: member.id,
        email,
        hasPassword: true,
        firstName: 'Μέλος',
        lastName: 'Αερολέσχης',
        fullName: 'Μέλος Αερολέσχης',
        role: 'admin',
      });
    });
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(`/profiles?select=first_name%2Clast_name&id=eq.${member.id}`),
      expect.anything(),
    );
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(`/user_roles?select=role&user_id=eq.${member.id}`),
      expect.anything(),
    );

    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('button[aria-label="Ο λογαριασμός μου"]')!.click();
    const dialog = await vi.waitFor(() => {
      TestBed.tick();
      const dialog = document.querySelector('mat-dialog-container');
      expect(dialog?.textContent).toContain('Μέλος Αερολέσχης');
      expect(dialog?.textContent).toContain('Ρόλος · Διαχειριστής');
      return dialog!;
    });
    expect(
      [...dialog.querySelectorAll('.account-actions button')].map((b) => b.textContent.trim()),
    ).toEqual(['Αλλαγή κωδικού', 'Πρόσκληση μέλους', 'Αποσύνδεση']);
    [...dialog.querySelectorAll('button')]
      .find((button) => button.textContent.includes('Πρόσκληση μέλους'))!
      .click();
    TestBed.tick();
    const form = dialog.querySelector('form')!;
    form.querySelector<HTMLInputElement>('[name="email"]')!.value = 'new@example.com';
    form.querySelector<HTMLInputElement>('[name="first_name"]')!.value = ' John ';
    form.querySelector<HTMLInputElement>('[name="last_name"]')!.value = 'Smith';
    form.requestSubmit();

    await vi.waitFor(() => {
      TestBed.tick();
      expect(dialog.querySelector('[role="status"]')?.textContent).toContain(
        'Η πρόσκληση στάλθηκε',
      );
    });
    expect(fetch).toHaveBeenCalledWith(
      `${projectUrl}/functions/v1/invite-member`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          email: 'new@example.com',
          data: { first_name: 'John', last_name: 'Smith' },
        }),
      }),
    );
  });

  it.each([
    [false, 'Ορισμός κωδικού'],
    [null, 'Διαχείριση κωδικού'],
  ] as const)(
    'labels the password form when password status is %s and updates it after saving',
    async (status, label) => {
      localStorage.setItem(storageKey, JSON.stringify(session()));
      const { auth } = setup(member, undefined, status);
      await vi.waitFor(() => {
        TestBed.tick();
        expect(auth.user()?.role).toBe('admin');
        expect(auth.user()?.hasPassword).toBe(status);
      });
      const fixture = TestBed.createComponent(Header);
      fixture.detectChanges();
      fixture.nativeElement.querySelector('button[aria-label="Ο λογαριασμός μου"]').click();
      const dialog = await vi.waitFor(() => {
        TestBed.tick();
        const dialog = document.querySelector('mat-dialog-container')!;
        expect(dialog.querySelector('.account-actions button')?.textContent.trim()).toBe(label);
        return dialog;
      });
      dialog.querySelector<HTMLButtonElement>('.account-actions button')!.click();
      TestBed.tick();
      expect(dialog.querySelector('h2')?.textContent.trim()).toBe(label);
      for (const input of dialog.querySelectorAll<HTMLInputElement>('input[type="password"]')) {
        input.value = 'new-test-password';
      }
      dialog.querySelector('form')!.requestSubmit();
      await vi.waitFor(() => {
        TestBed.tick();
        expect(dialog.querySelector('.account-actions button')?.textContent.trim()).toBe(
          'Αλλαγή κωδικού',
        );
      });
    },
  );

  it.each([
    { profile: { full_name: 'Μέλος Αερολέσχης' }, fullName: 'Μέλος Αερολέσχης', firstName: null },
    { profile: { first_name: 'Μέλος', last_name: null }, fullName: 'Μέλος', firstName: 'Μέλος' },
  ])(
    'composes the display name with nullable or legacy name fields',
    async ({ profile, fullName, firstName }) => {
      const { auth } = setup(member, profile);
      await auth.signInWithPassword(email, 'test-password');
      await vi.waitFor(() => {
        TestBed.tick();
        expect(auth.user()).toMatchObject({ firstName, lastName: null, fullName, role: 'admin' });
      });
    },
  );

  it.each([
    ['invite', '/', 'password'],
    ['recovery', '/auth/callback', 'password'],
    ['magiclink', '/auth/callback', 'home'],
  ])(
    'handles a %s link, removing credentials from the URL before sign-in',
    async (type, path, next) => {
      const { access_token, refresh_token } = session();
      history.replaceState(
        null,
        '',
        `${path}#type=${type}&access_token=${access_token}&refresh_token=${refresh_token}`,
      );
      const { auth } = setup();

      expect(location.pathname).toBe('/auth/callback');
      expect(location.hash).toBe('');
      await expect(auth.completeEmailSignIn()).resolves.toBe(next);
      expect(auth.user()?.id).toBe(member.id);
    },
  );

  it('leaves ordinary homepage anchors in place', () => {
    history.replaceState(null, '', '/#contact');
    const { auth } = setup();
    expect(location.hash).toBe('#contact');
    expect(auth.user()).toBeNull();
  });

  it('does not open the password form for an expired email link', async () => {
    history.replaceState(null, '', '/?error_code=otp_expired&error_description=Expired');
    const { auth, fetch } = setup();
    expect(location.pathname).toBe('/auth/callback');
    expect(location.search).toBe('');
    await expect(auth.completeEmailSignIn()).rejects.toThrow('Ο σύνδεσμος έχει λήξει');
    expect(auth.user()).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
