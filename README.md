# Αερολέσχη Λάρισας

Single-page website for Aeroclub Larissa, built with Angular 22 and Angular Material, and deployed to [Fly.io](https://fly.io) as a static site served by nginx.

## Stack

- Angular 22 (standalone components, signals, zoneless) + Angular Material 22
- Fonts and icons are self-hosted (`@fontsource/*`), no third-party CDNs
- Weather data from the [Open-Meteo](https://open-meteo.com) API
- nginx (Docker) with an SPA fallback in production

## Requirements

Angular 22 needs **Node `^22.22.3 || ^24.15.0 || >=26`**. With nvm: `nvm use` (see `.nvmrc`).

## Development

```bash
npm install
npm start          # dev server on http://localhost:4200
npm test           # unit tests (Vitest)
npm run build      # production build -> dist/aeroclub-larissa/browser
```

The Angular dev server and nginx on Fly.io serve these EMY routes:

- `/api/aviation/airports` for METAR and TAF
- `/api/forecasts` for general forecasts
- `/api/cities/<id>/measurements` for station measurements
- `/api/cities/<id>/measurementsShip` for ship measurements

Both verify HTTPS to `api.emy.gr` using their usual CA certificates plus the intermediate in `config/tls/`. Restart `npm start` after changing the proxy configuration. [DigiCert RapidSSL TLS RSA CA G1](https://cacerts.digicert.com/RapidSSLTLSRSACAG1.crt.pem)

## Google Maps for the weather map

The weather map uses Google Maps when both `googleMapsApiKey` and `googleMapsMapId` are set in [environment.ts](src/environments/environment.ts). With either value empty, it uses Leaflet and OpenStreetMap. For `npm start`, configure [environment.development.ts](src/environments/environment.development.ts), which already sets the test map ID `DEMO_MAP_ID`.

1. In Google Cloud Console, select a project with billing enabled and enable **Maps JavaScript API**. [Google Maps setup](https://developers.google.com/maps/documentation/javascript/get-api-key)
2. Under **APIs & Services → Credentials**, create a browser API key or use an existing compatible key. Restrict its application to **Websites** with the site's production origins. For local development, allow `http://localhost:4200/*` on the key used locally. Restrict the key's allowed APIs to **Maps JavaScript API**. [Google Maps API key restrictions](https://developers.google.com/maps/documentation/javascript/get-api-key#restrict_key)
3. In **Google Maps Platform → Map Management**, create a **JavaScript** map ID for the airport markers. Enter the key and map ID in the environment file for the build you use. [Map ID setup](https://developers.google.com/maps/documentation/javascript/map-ids/get-map-id)

## Languages

The production build and `npm start` serve Greek at `/` and English at `/en/`. Each locale has its own home page and airport map. For local development, `npm start` runs one Angular dev server per locale and proxies the English routes through port 4200. The English server listens on loopback port 4201, which you can override with `AEROCLUB_EN_DEV_PORT` when needed. Use `npm start -- --configuration en` to run only the English dev server.

Mark template text with `i18n` and TypeScript messages with `$localize`. Run `ng extract-i18n` to refresh the Greek source messages and merge new or changed entries into `src/locale/messages.en-GB.xlf`. The English build reports missing translations as errors. Airport names come from the bilingual fields in `airfields.json` and the weather feed.

## Project structure

```
src/app/
├── core/          scroll service (active section, scrolled header)
├── layout/        header, footer
├── pages/home/    the single page, composed of sections
├── sections/      hero (+ banner), about (+ photo lightbox), weather, links, contact
└── shared/        link list, external-link directive, scroll reveal directive
public/assets/     logos, images, hero video
```

Content lives next to the components that render it: gallery photos in `sections/about/gallery.data.ts`, link categories in `sections/links/links.ts`, contact details in `sections/contact/contact.ts`.

## Cookie consent & Google Tag Manager

Google Tag Manager is **opt-in**: nothing is loaded and no cookies are set until the visitor clicks "Αποδοχή" in the cookie banner. The app uses Consent Mode v2 (all storage `denied` by default, `analytics_storage` set to `granted` on accept), so tags such as GA4 should be configured in GTM to require analytics consent. The choice is stored in `localStorage` for 12 months and can be changed from "Ρυθμίσεις cookies" in the footer. Withdrawing consent updates Consent Mode to `denied` and deletes the `_ga*` cookies.

Do not paste the GTM snippet into `src/index.html`; the app injects it after consent. The container ID is set in `src/app/core/consent/analytics.config.ts`:

```ts
export const GTM_CONTAINER_ID_VALUE = 'GTM-XXXXXXX';
```

While the ID is empty, the banner and footer link are hidden and no Google script is ever requested.

## Member sign-in (Supabase)

Set `authEnabled: false` in [environment.ts](src/environments/environment.ts) for production or [environment.development.ts](src/environments/environment.development.ts) for local development to hide the sign-in and account button. The setting is applied at build time.

Apply the [password status migration](supabase/migrations/20261201120000_current_member_has_password.sql) so the account dialog can distinguish setting a first password from changing an existing one, including after Magic Link sign-in.

1. `src/app/core/auth/auth.config.ts` holds the project's URL and publishable key from **Connect** in the Supabase Dashboard. The Angular bundle is public. Use a publishable (`sb_publishable_…`) key or the legacy `anon` key.
2. In **Authentication → Sign In / Providers**, enable the email provider and **Confirm email**. Turn off **Allow new users to sign up** and **Allow anonymous sign-ins**. Use **Authentication → Users → Add user → Send invitation** to bootstrap the first administrator, then set that account's `public.user_roles.role` to `admin` in the SQL Editor.
3. In **Authentication → URL Configuration**, set **Site URL** to the production site origin and allow `<site origin>/auth/callback` and `<site origin>/en/auth/callback`. Add the equivalent localhost paths for local testing. Use the Supabase email templates with `{{ .ConfirmationURL }}` for invites, Magic Links and password resets. Dashboard invites without an explicit redirect use the Site URL and the app forwards them to the callback.
4. For production email delivery, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp). The default Supabase mailer sends only to project team addresses and has a low rate limit.

The app recognizes users with a confirmed email and a Supabase invitation. `AuthService.user()` exposes `firstName`, `lastName`, `fullName` and `role` from `public.profiles` and `public.user_roles` under the existing RLS policies. The Supabase SDK keeps the session across reloads and refreshes it independently of analytics consent. Authorization for protected data belongs in Supabase RLS.

Apply the profile name migration to the existing Supabase schema. The migration uses the first word of each existing `full_name` as `first_name` and keeps the rest as `last_name`. Review entries with compound given names after applying it. The original `full_name` is kept for compatibility with existing clients and the invitation trigger. The Angular app composes the display name from the separate fields and reads the legacy column until the migration is applied. [Profile name migration](supabase/migrations/20261126170000_split_profile_names.sql)

### Invitations from the application

Apply the Auth trigger migration after the profile name migration, then deploy `invite-member` with JWT verification enabled. The trigger copies `first_name` and `last_name` from Auth metadata into the new profile when Supabase creates the account and assigns the `viewer` role. [Auth trigger migration](supabase/migrations/20261128120000_provision_profile_names_from_auth.sql)

```bash
supabase functions deploy invite-member --project-ref <project-ref>
```

Sign in as an `admin` and open **Λογαριασμός → Πρόσκληση μέλους**. The form sends the invitee's email and `data: { first_name, last_name }`. The function verifies the caller and reads their current role using the caller's session. It sends the invitation with the server secret supplied by Supabase. The invite link uses the project's **Site URL**. [Supabase Edge Function deployment](https://supabase.com/docs/guides/functions/deploy)

To check the flow, open an invitation and set a password. Sign out and try password sign-in, Magic Link and password reset. Reload after sign-in to check the restored identity and sign out to return to the public site. Try requesting a Magic Link for an unknown email and verify that no user was created in Auth. An expired invitation for an unconfirmed account needs to be renewed from Supabase. An already confirmed member can request a Magic Link and set a password from **Λογαριασμός**.

## Deploying to Fly.io

The app is configured in `fly.toml` (`aeroclub-larissa`); the `Dockerfile` builds the Angular app and serves it with nginx on port 8080 (`nginx.conf` handles SPA routing and caching).

```bash
fly auth login
fly deploy
```

Test the production image locally:

```bash
docker build -t aeroclub-larissa .
docker run --rm -p 8080:8080 aeroclub-larissa   # http://localhost:8080
```
