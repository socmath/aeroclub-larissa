export const AUTH_CALLBACK_ROUTE = 'auth/callback';
export const AUTH_CALLBACK_PATH = `/${AUTH_CALLBACK_ROUTE}`;

type EmailLinkType = 'invite' | 'magiclink' | 'recovery';

export type EmailLink = {
  type: EmailLinkType;
  access_token: string;
  refresh_token: string;
};

// Read and remove Supabase's credentials before the router or analytics sees the URL.
export function takeEmailLink(window: Window, callbackPath = AUTH_CALLBACK_PATH): EmailLink | null {
  const { pathname, hash, search } = window.location;
  const homePath = callbackPath.slice(0, -AUTH_CALLBACK_ROUTE.length);
  if (pathname !== callbackPath && pathname !== homePath) return null;

  const fragment = new URLSearchParams(hash.slice(1));
  const query = new URLSearchParams(search);
  const access_token = fragment.get('access_token');
  const refresh_token = fragment.get('refresh_token');
  const type = fragment.get('type');
  const hasCredentials = fragment.has('access_token') || fragment.has('refresh_token');
  const hasError = fragment.has('error_code') || query.has('error_code');
  if (!hasCredentials && !hasError) return null;

  // Dashboard invitations can redirect to the site's root when no URL is provided.
  window.history.replaceState(window.history.state, '', callbackPath);
  if (hasError || !access_token || !refresh_token) return null;
  if (type !== 'invite' && type !== 'magiclink' && type !== 'recovery') return null;

  return { type, access_token, refresh_token };
}
