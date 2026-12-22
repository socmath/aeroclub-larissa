import { SITE_LOCALE } from '../../core/site-locale';
import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { interval, map } from 'rxjs';
import { AviationConditionsView } from './aviation-conditions';
import { AviationWind, cloudCeiling, MetarObservation } from './aviation-report';
import { flightCategory, solarDays, weatherAt } from './aviation-weather';
import { densityAltitudeFt } from './density-altitude';
import { MetarPressure } from './metar-pressure';
import type { RunwayWindContext } from './runway-wind';
import type { WeatherLocation } from './weather-locations';
import { AIRFIELD_CATALOG, greatCircleDistanceKm } from './weather-map/airfield-catalog';

const MINUTE_MS = 60_000;
const LOCAL_TIME = new Intl.DateTimeFormat(SITE_LOCALE, {
  timeZone: 'Europe/Athens',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const WEATHER_INDICATORS = [
  { icon: 'thunderstorm', label: $localize`Καταιγίδα`, codes: ['TS'] },
  { icon: 'rainy', label: $localize`Βροχή / ψιχάλα`, codes: ['RA', 'DZ'] },
  { icon: 'foggy', label: $localize`Ομίχλη / αχλύς`, codes: ['FG', 'BR'] },
  {
    icon: 'blur_on',
    label: $localize`Καπνός / σκόνη / θόλωση`,
    codes: ['FU', 'DU', 'SA', 'DS', 'SS', 'HZ'],
  },
  { icon: 'terrain', label: $localize`Ηφαιστειακή τέφρα`, codes: ['VA'] },
  { icon: 'ac_unit', label: $localize`Χιόνι / χαλάζι`, codes: ['SN', 'SG', 'IC', 'PL', 'GR', 'GS'] },
  { icon: 'water_drop', label: $localize`Παγωμένη βροχή / ομίχλη`, codes: ['FZ'] },
];

interface Indicator {
  icon: string;
  label: string;
  state: 'observed' | 'vicinity';
  detail?: string;
}

@Component({
  selector: 'app-metar-observation',
  imports: [DatePipe, MatIconModule, AviationConditionsView, MetarPressure],
  templateUrl: './metar-observation.html',
  styleUrl: './metar-observation.scss',
})
export class MetarObservationView {
  private trendWind(wind: AviationWind, direction: string): string {
    const speed = `${wind.speed} ${wind.unit}`;
    const summary = direction
      ? $localize`Άνεμος ${direction}:direction: · ${speed}:speed:`
      : $localize`Άνεμος ${speed}:speed:`;
    return wind.gust === null
      ? summary
      : $localize`${summary}:wind: · ριπές ${wind.gust}:gust: ${wind.unit}:unit:`;
  }

  protected readonly labels = {
    unreported: $localize`Δεν αναφέρεται`,
    expired: $localize`Έληξε`,
    validUntil: $localize`Ισχύς έως`,
    gradualChange: $localize`Σταδιακή μεταβολή`,
    temporaryChange: $localize`Προσωρινή μεταβολή`,
  };
  readonly observation = input.required<MetarObservation>();
  readonly location = input.required<WeatherLocation | null>();
  readonly referenceAirfieldId = input<string | null>(null);
  readonly runwayWind = input<RunwayWindContext | null>(null);

  protected readonly conditions = computed(() => this.observation().conditions);
  protected readonly runwayContext = computed(() => {
    const context = this.runwayWind();
    if (context) return context;

    const station = this.location();
    const referenceId = this.referenceAirfieldId();
    const field = AIRFIELD_CATALOG.find(({ id }) => id === (referenceId ?? station?.id));
    if (!field) return null;

    const onSite =
      !referenceId ||
      field.id === station?.id ||
      (!!field.icaoCode && field.icaoCode !== 'ZZZZ' && field.icaoCode === station?.code);
    return {
      runways: field.runways,
      onSite,
      stationDistanceKm: !onSite && station ? greatCircleDistanceKm(field.position, station) : null,
    };
  });
  protected readonly ceiling = computed(() => cloudCeiling(this.conditions().sky));
  protected readonly densityAltitude = computed(() =>
    densityAltitudeFt(this.observation(), this.location()?.code ?? null),
  );
  protected readonly densityAltitudeTitle = computed(() =>
    this.observation().dewPoint === null
      ? $localize`Εκτίμηση για τον σταθμό METAR με παραδοχή ξηρού αέρα`
      : $localize`Εκτίμηση για τον σταθμό METAR με βάση και το σημείο δρόσου`,
  );
  protected readonly category = computed(() => flightCategory(this.conditions(), this.ceiling()));
  protected readonly trendEndsAt = computed(() => {
    const time = this.observation().time;
    return time ? new Date(+time + 120 * MINUTE_MS) : null;
  });
  protected readonly trend = computed(() => {
    const trend = this.observation().trend;
    if (!trend || trend === 'NOSIG') return trend;

    return trend.map((group) => {
      const { wind, weather, visibility, sky } = group.conditions;
      const direction = wind?.variable
        ? 'VRB'
        : wind?.direction != null
          ? `${wind.direction}°`
          : '';
      return {
        ...group,
        details: [
          wind && this.trendWind(wind, direction),
          visibility && $localize`Ορατότητα ${visibility}:visibility:`,
          weather?.label,
          sky?.summary,
          ...(sky?.layers.map(
            ({ code, height, type }) =>
              `${code}${type ? ` ${type}` : ''} · ${height === null ? $localize`Άγνωστο ύψος` : `${height} ft AGL`}`,
          ) ?? []),
        ].filter(Boolean),
      };
    });
  });

  private readonly daylight = computed(() => {
    const time = this.observation().time;
    const location = this.location();
    return time && location ? solarDays(time, time, location) : null;
  });
  protected readonly weather = computed(() => {
    const time = this.observation().time;
    const isDay =
      time && this.daylight()?.some(({ sunrise, sunset }) => sunrise <= +time && +time < sunset);
    return weatherAt(this.conditions(), isDay ?? undefined);
  });

  protected readonly sunEvent = computed(() => {
    const time = this.observation().time;
    if (!time) return null;
    const days = this.daylight()?.filter(({ polar }) => !polar) ?? [];
    const next = days
      .flatMap(({ sunrise, sunset }) => [
        { time: sunrise, label: $localize`Ανατολή`, icon: 'wb_sunny' },
        { time: sunset, label: $localize`Δύση`, icon: 'brightness_3' },
      ])
      .find((event) => event.time > +time);
    return next && { ...next, text: LOCAL_TIME.format(next.time) };
  });

  protected readonly humidity = computed(() => {
    const { temperature, dewPoint } = this.observation();
    if (temperature === null || dewPoint === null) return null;
    // Magnus approximation from the reported temperature and dew point in Celsius.
    const exponent = (degrees: number) => (17.625 * degrees) / (243.04 + degrees);
    return Math.min(100, Math.round(100 * Math.exp(exponent(dewPoint) - exponent(temperature))));
  });

  protected readonly now = toSignal(interval(MINUTE_MS).pipe(map(() => Date.now())), {
    initialValue: Date.now(),
  });
  protected readonly age = computed(() => {
    const time = this.observation().time;
    if (!time) return null;
    const minutes = Math.floor((this.now() - +time) / MINUTE_MS);
    if (minutes < 0) return null;
    const hours = Math.floor(minutes / 60);
    return hours
      ? $localize`${hours}:hours: ω ${minutes % 60}:minutes: λ`
      : $localize`${minutes}:minutes: λ`;
  });

  protected readonly indicators = computed<readonly Indicator[]>(() => {
    const { sky, weatherCodes, wind } = this.conditions();
    const report = this.observation();
    const verticalVisibility = sky?.layers.find(({ code }) => code === 'VV');
    const items = WEATHER_INDICATORS.flatMap(({ icon, label, codes }): Indicator[] => {
      if (codes.some((code) => weatherCodes?.observed.has(code))) {
        return [{ icon, label, state: 'observed' }];
      }
      return codes.some((code) => weatherCodes?.vicinity.has(code))
        ? [{ icon, label, state: 'vicinity' }]
        : [];
    });
    if (sky?.layers.some(({ type }) => type === 'CB' || type === 'TCU')) {
      items.push({ icon: 'cloud', label: 'CB / TCU', state: 'observed' });
    }
    if (wind?.gust != null) {
      items.push({ icon: 'air', label: $localize`Ριπές`, state: 'observed' });
    }
    if (wind?.variable || wind?.range) {
      items.push({ icon: 'swap_horiz', label: $localize`Μεταβλητή διεύθυνση`, state: 'observed' });
    }
    if (report.windShear.length) {
      items.push({
        icon: 'air',
        label: $localize`Διάτμηση ανέμου (WS)`,
        state: 'observed',
        detail: report.windShear.join(', '),
      });
    }
    if (report.snowClosure) {
      items.push({ icon: 'block', label: $localize`Κλείσιμο λόγω χιονιού (SNOCLO)`, state: 'observed' });
    }
    if (verticalVisibility) {
      items.push({
        icon: 'vertical_align_bottom',
        label: $localize`Κατακόρυφη ορατότητα (VV)`,
        state: 'observed',
        detail:
          verticalVisibility.height === null
            ? $localize`Άγνωστο ύψος`
            : `${verticalVisibility.height} ft AGL`,
      });
    }
    if (report.cavok) {
      items.push({
        icon: 'visibility',
        label: 'CAVOK',
        state: 'observed',
        detail: $localize`Ορατότητα ≥ 10 km · χωρίς σημαντικά νέφη ή φαινόμενα`,
      });
    }
    return items;
  });
}
