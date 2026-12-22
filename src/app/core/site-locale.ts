// The Angular CLI sets the locale before evaluating either localized bundle.
export const SITE_LOCALE = $localize.locale ?? 'el';
export const SITE_IN_ENGLISH = SITE_LOCALE.startsWith('en');
export const ENGLISH_PATH = '/en';
