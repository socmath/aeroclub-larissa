import type { Condition } from './weather-conditions';

const WEATHER_GROUP =
  /^[+-]?(VC)?(MI|PR|BC|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS){0,3})$/;

const PHENOMENA: readonly (Condition & { codes: readonly string[] })[] = [
  { codes: ['TS'], icon: 'thunderstorm', color: '#765022', label: $localize`Καταιγίδα` },
  {
    codes: ['FC', 'SQ', 'SS', 'DS', 'PO'],
    icon: 'air',
    color: '#52647a',
    label: $localize`Ισχυρά ανεμολογικά φαινόμενα`,
  },
  { codes: ['GR', 'GS', 'PL'], icon: 'grain', color: '#17669c', label: $localize`Χαλάζι ή παγοσφαιρίδια` },
  { codes: ['SN', 'SG', 'IC'], icon: 'ac_unit', color: '#17669c', label: $localize`Χιόνι ή παγοκρύσταλλοι` },
  { codes: ['RA', 'DZ', 'SH'], icon: 'rainy', color: '#17669c', label: $localize`Βροχή ή όμβροι` },
  { codes: ['FG', 'BR'], icon: 'foggy', color: '#52647a', label: $localize`Ομίχλη ή αχλύς` },
  {
    codes: ['FU', 'VA', 'DU', 'SA', 'HZ', 'PY'],
    icon: 'blur_on',
    color: '#52647a',
    label: $localize`Περιορισμένη ορατότητα`,
  },
  { codes: ['UP'], icon: 'water_drop', color: '#17669c', label: $localize`Υετός άγνωστου τύπου` },
];

const SKY: readonly (Condition & { code: RegExp })[] = [
  {
    code: /^VV(?:\d{3}|\/{3})$/,
    icon: 'foggy',
    color: '#52647a',
    label: $localize`Ο ουρανός δεν είναι ορατός`,
  },
  {
    code: /^OVC(?:\d{3}|\/{3})(?:CB|TCU|\/\/\/)?$/,
    icon: 'cloud',
    color: '#52647a',
    label: $localize`Πλήρης νεφοκάλυψη`,
  },
  {
    code: /^BKN(?:\d{3}|\/{3})(?:CB|TCU|\/\/\/)?$/,
    icon: 'cloud',
    color: '#52647a',
    label: $localize`Αυξημένη νέφωση`,
  },
  {
    code: /^SCT(?:\d{3}|\/{3})(?:CB|TCU|\/\/\/)?$/,
    icon: 'cloud_queue',
    color: '#257cad',
    label: $localize`Διάσπαρτα νέφη`,
  },
  {
    code: /^FEW(?:\d{3}|\/{3})(?:CB|TCU|\/\/\/)?$/,
    icon: 'cloud_queue',
    color: '#257cad',
    label: $localize`Λίγα νέφη`,
  },
  {
    code: /^CAVOK$/,
    icon: 'visibility',
    color: '#257cad',
    label: $localize`Καλή ορατότητα και χωρίς σημαντικά φαινόμενα`,
  },
  {
    code: /^(?:CLR|SKC|NSC|NCD)$/,
    icon: 'visibility',
    color: '#257cad',
    label: $localize`Χωρίς σημαντική νέφωση`,
  },
];

export function describeSky(tokens: readonly string[]): Condition | undefined {
  return SKY.find(({ code }) => tokens.some((token) => code.test(token)));
}

export interface PresentWeatherCodes {
  observed: ReadonlySet<string>;
  vicinity: ReadonlySet<string>;
}

export function readPresentWeatherCodes(tokens: readonly string[]): PresentWeatherCodes {
  const observed = new Set<string>();
  const vicinity = new Set<string>();

  for (const token of tokens) {
    const group = token.match(WEATHER_GROUP);
    if (!group) continue;

    const [, nearby, descriptor, phenomena] = group;
    const target = nearby ? vicinity : observed;
    for (const code of phenomena.match(/../g) ?? []) target.add(code);
    if (descriptor === 'TS' || descriptor === 'SH' || (descriptor === 'FZ' && phenomena)) {
      target.add(descriptor);
    }
  }
  return { observed, vicinity };
}

export function describePresentWeather({
  observed,
  vicinity,
}: PresentWeatherCodes): Condition | undefined {
  const present = PHENOMENA.find(({ codes }) => codes.some((code) => observed.has(code)));
  if (present) return present;

  const nearby = PHENOMENA.find(({ codes }) => codes.some((code) => vicinity.has(code)));
  return nearby ? { ...nearby, label: $localize`${nearby.label}:condition: στην περιοχή` } : undefined;
}
