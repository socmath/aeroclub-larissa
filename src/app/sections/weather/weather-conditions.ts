import { Weather } from './weather.service';

export interface Condition {
  icon: string;
  color: string;
  label: string;
}

const CONDITIONS: Record<number, Condition> = {
  0: { icon: 'wb_sunny', color: '#FFD700', label: $localize`Καθαρός ουρανός` },
  1: { icon: 'wb_sunny', color: '#FFA500', label: $localize`Κυρίως καθαρός` },
  2: { icon: 'cloud_queue', color: '#87CEEB', label: $localize`Μερικώς συννεφιασμένος` },
  3: { icon: 'cloud', color: '#B0C4DE', label: $localize`Συννεφιασμένος` },
  45: { icon: 'foggy', color: '#A9A9A9', label: $localize`Ομίχλη` },
  48: { icon: 'foggy', color: '#778899', label: $localize`Παγωμένη ομίχλη` },
  51: { icon: 'grain', color: '#4682B4', label: $localize`Ελαφριά ψιλή βροχή` },
  53: { icon: 'grain', color: '#4169E1', label: $localize`Μέτρια ψιλή βροχή` },
  55: { icon: 'grain', color: '#0000FF', label: $localize`Έντονη ψιλή βροχή` },
  61: { icon: 'water_drop', color: '#4682B4', label: $localize`Ελαφριά βροχή` },
  63: { icon: 'water_drop', color: '#4169E1', label: $localize`Μέτρια βροχή` },
  65: { icon: 'water_drop', color: '#0000FF', label: $localize`Έντονη βροχή` },
  80: { icon: 'rainy', color: '#6495ED', label: $localize`Ελαφριοί όμβροι` },
  81: { icon: 'rainy', color: '#4169E1', label: $localize`Μέτριοι όμβροι` },
  82: { icon: 'rainy', color: '#800080', label: $localize`Έντονοι όμβροι` },
  95: { icon: 'thunderstorm', color: '#FFD700', label: $localize`Καταιγίδα` },
  96: { icon: 'thunderstorm', color: '#FF4500', label: $localize`Καταιγίδα με χαλάζι` },
  99: { icon: 'thunderstorm', color: '#DC143C', label: $localize`Έντονη καταιγίδα με χαλάζι` },
};

const UNKNOWN: Condition = { icon: 'cloud_queue', color: '#87CEEB', label: $localize`Μεταβλητές συνθήκες` };

export function describeCondition(code: number): Condition {
  return CONDITIONS[code] ?? UNKNOWN;
}

export type VfrStatus = 'check-required' | 'marginal' | 'night';

export interface VfrAssessment {
  status: VfrStatus;
  title: string;
  details: string;
  isDaylight: boolean;
}

const STRONG_WIND_KNOTS = 25;

/** Very basic daylight/wind based VFR hint; official METAR/TAF remains the source of truth. */
export function assessVfr(weather: Weather, now: Date, formatTime: (d: Date) => string): VfrAssessment {
  const isDaylight = now >= weather.sunrise && now <= weather.sunset;

  if (!isDaylight) {
    return {
      status: 'night',
      isDaylight,
      title: $localize`Μη Εφικτές (Νύχτα)`,
      details: $localize`Νυχτερινές συνθήκες - VFR δεν επιτρέπονται μετά τη δύση (${formatTime(weather.sunset)})`,
    };
  }
  if (weather.windKnots > STRONG_WIND_KNOTS) {
    return {
      status: 'marginal',
      isDaylight,
      title: $localize`Οριακές`,
      details: $localize`Ισχυροί άνεμοι - Προσοχή για VFR πτήσεις`,
    };
  }
  return {
    status: 'check-required',
    isDaylight,
    title: $localize`Απαιτείται Έλεγχος`,
    details: $localize`Ελέγξτε επίσημα METAR/TAF για ορατότητα και νεφοκάλυψη`,
  };
}
