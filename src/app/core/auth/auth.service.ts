import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import type { AuthError, SupabaseClient, User } from '@supabase/supabase-js';
import { SUPABASE_CONFIG } from './auth.config';
import { ENGLISH_PATH, SITE_IN_ENGLISH } from '../site-locale';
import { AUTH_CALLBACK_PATH, takeEmailLink } from './email-link';

export type MemberRole = 'admin' | 'editor' | 'viewer';

interface MemberIdentity {
  id: string;
  email: string;
}

interface MemberNames {
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
}

type AccountIdentity = MemberIdentity & { hasPassword: boolean | null };
export type SignedInMember = AccountIdentity & MemberNames & { role: MemberRole | null };

const INVALID_LOGIN = $localize`Ελέγξτε το email και τον κωδικό σας ή δοκιμάστε σύνδεση με Magic Link.`;
const INVALID_LINK =
  $localize`Ο σύνδεσμος έχει λήξει ή δεν είναι έγκυρος. Ζητήστε νέο σύνδεσμο από τη φόρμα σύνδεσης. Αν πρόκειται για την πρώτη σας πρόσκληση, επικοινωνήστε με την Αερολέσχη.`;
const UNAVAILABLE = $localize`Η σύνδεση δεν είναι διαθέσιμη αυτή τη στιγμή. Δοκιμάστε ξανά σε λίγο.`;
const EMAIL_ACCOUNT_ERRORS = [
  'otp_disabled',
  'signup_disabled',
  'user_not_found',
  'email_not_confirmed',
  'user_banned',
];

function invitedMember(user: User | null): MemberIdentity | null {
  if (!user?.invited_at || !user.email_confirmed_at || !user.email) return null;
  return { id: user.id, email: user.email };
}

export class AuthFlowError extends Error {}

function authError(error: AuthError | null, fallback: string): AuthFlowError {
  if (error?.status === 429) {
    return new AuthFlowError($localize`Έγιναν πολλές προσπάθειες. Περιμένετε λίγο και δοκιμάστε ξανά.`);
  }
  if (error?.name === 'AuthRetryableFetchError' || (error?.status ?? 0) >= 500) {
    return new AuthFlowError(UNAVAILABLE);
  }
  return new AuthFlowError(fallback);
}

export function authErrorMessage(error: unknown): string {
  return error instanceof AuthFlowError ? error.message : UNAVAILABLE;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly config = inject(SUPABASE_CONFIG);
  private readonly callbackPath = (SITE_IN_ENGLISH ? ENGLISH_PATH : '') + AUTH_CALLBACK_PATH;
  private emailLink = this.window ? takeEmailLink(this.window, this.callbackPath) : null;
  private readonly redirectTo = this.window
    ? `${this.window.location.origin}${this.callbackPath}`
    : '';
  readonly configured = Boolean(this.window && this.config.url && this.config.publishableKey);
  private readonly client = this.configured ? this.connect() : Promise.resolve(null);

  private readonly identity = signal<AccountIdentity | null>(null);
  private readonly memberId = computed(() => this.identity()?.id ?? null);
  private readonly details = signal<{
    id: string;
    names: MemberNames | null;
    role: MemberRole | null;
  } | null>(null);

  readonly user = computed<SignedInMember | null>(() => {
    const identity = this.identity();
    if (!identity) return null;
    const details = this.details();
    const memberDetails = details?.id === identity.id ? details : null;
    return {
      ...identity,
      firstName: memberDetails?.names?.firstName ?? null,
      lastName: memberDetails?.names?.lastName ?? null,
      fullName: memberDetails?.names?.fullName ?? null,
      role: memberDetails?.role ?? null,
    };
  });

  constructor() {
    if (!this.configured) return;
    const destroyRef = inject(DestroyRef);
    void this.client.then((client) => {
      if (!client) return;
      if (destroyRef.destroyed) {
        void client.auth.dispose();
        return;
      }
      destroyRef.onDestroy(() => void client.auth.dispose());
      client.auth.onAuthStateChange((_event, session) => {
        const member = invitedMember(session?.user ?? null);
        const current = this.identity();
        if (member) {
          this.identity.set({
            ...member,
            hasPassword: current?.id === member.id ? current.hasPassword : null,
          });
        } else {
          this.identity.set(null);
        }
      });
    });

    // Load RLS-protected data outside the SDK's auth state callback.
    effect((onCleanup) => {
      const id = this.memberId();
      this.details.set(null);
      if (!id) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void this.loadMemberDetails(id, controller.signal);
      void this.loadPasswordStatus(id, controller.signal);
    });
  }

  async signInWithPassword(email: string, password: string): Promise<void> {
    const client = await this.requireClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw authError(error, INVALID_LOGIN);
    if (!invitedMember(data.user)) {
      await client.auth.signOut({ scope: 'local' });
      throw authError(null, INVALID_LOGIN);
    }
    this.confirmPassword(data.user.id);
  }

  async sendEmailLink(email: string, purpose: 'magiclink' | 'recovery'): Promise<void> {
    const client = await this.requireClient();
    const { error } =
      purpose === 'magiclink'
        ? await client.auth.signInWithOtp({
            email,
            options: { shouldCreateUser: false, emailRedirectTo: this.redirectTo },
          })
        : await client.auth.resetPasswordForEmail(email, { redirectTo: this.redirectTo });
    if (error && !EMAIL_ACCOUNT_ERRORS.includes(error.code ?? '')) {
      throw authError(error, $localize`Η αποστολή του συνδέσμου απέτυχε. Δοκιμάστε ξανά σε λίγο.`);
    }
  }

  async inviteMember(email: string, firstName: string, lastName: string): Promise<void> {
    const client = await this.requireClient();
    const forbidden = $localize`Μόνο οι διαχειριστές μπορούν να στείλουν προσκλήσεις.`;
    if (this.user()?.role !== 'admin') throw new AuthFlowError(forbidden);

    const { error, response } = await client.functions.invoke('invite-member', {
      body: {
        email: email.trim(),
        data: { first_name: firstName.trim(), last_name: lastName.trim() },
      },
    });
    if (!error) return;

    switch (response?.status) {
      case 400:
        throw new AuthFlowError($localize`Ελέγξτε το email, το όνομα και το επώνυμο.`);
      case 401:
        throw new AuthFlowError($localize`Συνδεθείτε ξανά για να στείλετε πρόσκληση.`);
      case 403:
        throw new AuthFlowError(forbidden);
      case 409:
        throw new AuthFlowError($localize`Υπάρχει ήδη λογαριασμός με αυτό το email.`);
      case 429:
        throw new AuthFlowError($localize`Περιμένετε λίγο πριν στείλετε νέα πρόσκληση.`);
      default:
        throw new AuthFlowError($localize`Η αποστολή της πρόσκλησης απέτυχε. Δοκιμάστε ξανά σε λίγο.`);
    }
  }

  async completeEmailSignIn(): Promise<'password' | 'home'> {
    const client = await this.requireClient();
    const link = this.emailLink;
    this.emailLink = null;
    if (!link) throw new AuthFlowError(INVALID_LINK);
    const { type, access_token, refresh_token } = link;
    const { data, error } = await client.auth.setSession({ access_token, refresh_token });
    if (error) throw authError(error, INVALID_LINK);
    if (!invitedMember(data.user)) {
      await client.auth.signOut({ scope: 'local' });
      throw authError(null, INVALID_LINK);
    }
    return type === 'magiclink' ? 'home' : 'password';
  }

  async updatePassword(password: string): Promise<void> {
    const client = await this.requireClient();
    if (!this.user()) throw new AuthFlowError($localize`Συνδεθείτε ξανά για να ορίσετε κωδικό.`);
    const { data, error } = await client.auth.updateUser({ password });
    if (error?.code === 'same_password') throw new AuthFlowError($localize`Επιλέξτε διαφορετικό κωδικό.`);
    if (error?.code === 'weak_password')
      throw new AuthFlowError($localize`Επιλέξτε έναν ισχυρότερο κωδικό.`);
    if (error)
      throw authError(
        error,
        $localize`Ο κωδικός δεν αποθηκεύτηκε. Δοκιμάστε να συνδεθείτε ξανά με Magic Link.`,
      );
    this.confirmPassword(data.user.id);
  }

  async signOut(): Promise<void> {
    const client = await this.requireClient();
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw authError(error, $localize`Η αποσύνδεση απέτυχε. Δοκιμάστε ξανά.`);
  }

  private confirmPassword(id: string): void {
    this.identity.update((member) =>
      member?.id === id ? { ...member, hasPassword: true } : member,
    );
  }

  private async loadPasswordStatus(id: string, signal: AbortSignal): Promise<void> {
    const client = await this.client;
    if (!client || signal.aborted) return;
    const { data } = await client.rpc('current_member_has_password').abortSignal(signal);
    if (signal.aborted || typeof data !== 'boolean') return;
    // A password may have been saved while the lookup was in flight.
    this.identity.update((member) =>
      member?.id === id && member.hasPassword === null ? { ...member, hasPassword: data } : member,
    );
  }

  private async loadMemberDetails(id: string, signal: AbortSignal): Promise<void> {
    const client = await this.client;
    if (!client || signal.aborted) return;
    const [names, role] = await Promise.all([
      this.loadMemberNames(client, id, signal),
      client
        .from('user_roles')
        .select('role')
        .eq('user_id', id)
        .abortSignal(signal)
        .maybeSingle<{ role: MemberRole }>(),
    ]);
    if (signal.aborted || this.memberId() !== id) return;
    this.details.set({
      id,
      names,
      role: role.data?.role ?? null,
    });
  }

  private async loadMemberNames(
    client: SupabaseClient,
    id: string,
    signal: AbortSignal,
  ): Promise<MemberNames | null> {
    const profiles = client.from('profiles');
    const { data, error } = await profiles
      .select('first_name,last_name')
      .eq('id', id)
      .abortSignal(signal)
      .maybeSingle<{ first_name: string | null; last_name: string | null }>();

    if (data) {
      const firstName = data.first_name?.trim() || null;
      const lastName = data.last_name?.trim() || null;
      return {
        firstName,
        lastName,
        fullName: [firstName, lastName].filter(Boolean).join(' ') || null,
      };
    }

    // Keep the account usable during rollout, before the new columns exist.
    if (signal.aborted || (error?.code !== '42703' && error?.code !== 'PGRST204')) return null;
    const { data: legacy } = await profiles
      .select('full_name')
      .eq('id', id)
      .abortSignal(signal)
      .maybeSingle<{ full_name: string | null }>();
    return legacy ? { firstName: null, lastName: null, fullName: legacy.full_name } : null;
  }

  private async connect(): Promise<SupabaseClient | null> {
    try {
      const { createClient } = await import('@supabase/supabase-js');
      return createClient(this.config.url, this.config.publishableKey, {
        auth: {
          flowType: 'implicit',
          detectSessionInUrl: false,
          persistSession: true,
          autoRefreshToken: true,
        },
      });
    } catch {
      return null;
    }
  }

  private async requireClient(): Promise<SupabaseClient> {
    const client = await this.client;
    if (!client) throw new AuthFlowError(UNAVAILABLE);
    return client;
  }
}
