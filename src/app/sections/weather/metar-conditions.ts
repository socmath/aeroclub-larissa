import type { Condition } from './weather-conditions';

const WEATHER_GROUP =
  /^[+-]?(VC)?(MI|PR|BC|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS){0,3})$/;

const PHENOMENA: readonly (Condition & { codes: readonly string[] })[] = [
  { codes: ['TS'], icon: 'thunderstorm', color: '#765022', label: 'Καταιγίδα' },
  {
    codes: ['FC', 'SQ', 'SS', 'DS', 'PO'],
    icon: 'air',
    color: '#52647a',
    label: 'Ισχυρά ανεμολογικά φαινόμενα',
  },
  { codes: ['GR', 'GS', 'PL'], icon: 'grain', color: '#17669c', label: 'Χαλάζι ή παγοσφαιρίδια' },
  { codes: ['SN', 'SG', 'IC'], icon: 'ac_unit', color: '#17669c', label: 'Χιόνι ή παγοκρύσταλλοι' },
  { codes: ['RA', 'DZ', 'SH'], icon: 'umbrella', color: '#17669c', label: 'Βροχή ή όμβροι' },
  { codes: ['FG', 'BR'], icon: 'foggy', color: '#52647a', label: 'Ομίχλη ή αχλύς' },
  {
    codes: ['FU', 'VA', 'DU', 'SA', 'HZ', 'PY'],
    icon: 'blur_on',
    color: '#52647a',
    label: 'Περιορισμένη ορατότητα',
  },
  { codes: ['UP'], icon: 'water_drop', color: '#17669c', label: 'Υετός άγνωστου τύπου' },
];

const SKY: readonly (Condition & { code: RegExp })[] = [
  {
    code: /^VV(?:\d{3}|\/{3})$/,
    icon: 'foggy',
    color: '#52647a',
    label: 'Ο ουρανός δεν είναι ορατός',
  },
  {
    code: /^OVC(?:\d{3}|\/{3})(?:CB|TCU|\/\/\/)?$/,
    icon: 'cloud',
    color: '#52647a',
    label: 'Πλήρης νεφοκάλυψη',
  },
  {
    code: /^BKN(?:\d{3}|\/{3})(?:CB|TCU|\/\/\/)?$/,
    icon: 'cloud',
    color: '#52647a',
    label: 'Αυξημένη νέφωση',
  },
  {
    code: /^SCT(?:\d{3}|\/{3})(?:CB|TCU|\/\/\/)?$/,
    icon: 'cloud_queue',
    color: '#257cad',
    label: 'Διάσπαρτα νέφη',
  },
  {
    code: /^FEW(?:\d{3}|\/{3})(?:CB|TCU|\/\/\/)?$/,
    icon: 'cloud_queue',
    color: '#257cad',
    label: 'Λίγα νέφη',
  },
  {
    code: /^CAVOK$/,
    icon: 'visibility',
    color: '#257cad',
    label: 'Καλή ορατότητα και χωρίς σημαντικά φαινόμενα',
  },
  {
    code: /^(?:CLR|SKC|NSC|NCD)$/,
    icon: 'visibility',
    color: '#257cad',
    label: 'Χωρίς σημαντική νέφωση',
  },
];

export function describeMetarCondition(metar: string | null): Condition | undefined {
  if (!metar) return;

  const tokens = metarObservation(metar).split(/\s+/);
  return describePresentWeather(tokens) ?? describeSky(tokens);
}

export function describeSky(tokens: readonly string[]): Condition | undefined {
  return SKY.find(({ code }) => tokens.some((token) => code.test(token)));
}

export function metarObservation(metar: string): string {
  // Trends and remarks are separate from the current observation.
  return metar.split(/\s(?:BECMG|TEMPO|NOSIG|RMK)\b|=/, 1)[0].trim();
}

export function describePresentWeather(tokens: readonly string[]): Condition | undefined {
  const observed = new Set<string>();
  const vicinity = new Set<string>();

  for (const token of tokens) {
    const group = token.match(WEATHER_GROUP);
    if (!group) continue;

    const [, nearby, descriptor, phenomena] = group;
    const target = nearby ? vicinity : observed;
    for (const code of phenomena.match(/../g) ?? []) target.add(code);
    if (descriptor === 'TS' || descriptor === 'SH') target.add(descriptor);
  }

  const present = PHENOMENA.find(({ codes }) => codes.some((code) => observed.has(code)));
  if (present) return present;

  const nearby = PHENOMENA.find(({ codes }) => codes.some((code) => vicinity.has(code)));
  return nearby ? { ...nearby, label: nearby.label + ' στην περιοχή' } : undefined;
}
