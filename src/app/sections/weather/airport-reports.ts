import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AirportWeatherService } from './airport-weather.service';
import { AviationConditionsView } from './aviation-conditions';
import { readMetar } from './aviation-report';
import { TafPeriod, readTaf } from './taf-timeline';

const HOUR_MS = 60 * 60 * 1000;

@Component({
  selector: 'app-airport-reports',
  imports: [DatePipe, MatIconModule, AviationConditionsView],
  templateUrl: './airport-reports.html',
  styleUrl: './airport-reports.scss',
})
export class AirportReports {
  readonly airportId = input.required<string>();

  protected readonly state = inject(AirportWeatherService).state;
  protected readonly airport = computed(() =>
    this.state().airports.find((airport) => airport.id === this.airportId()),
  );
  protected readonly metar = computed(() => {
    const report = this.airport()?.metar;
    return report ? readMetar(report, this.state().publishedAt ?? new Date()) : null;
  });
  protected readonly taf = computed(() => {
    const report = this.airport()?.taf;
    return report ? readTaf(report, this.state().publishedAt ?? new Date()) : null;
  });
  protected readonly selectedPeriod = linkedSignal<
    { airportId: string; periods: readonly TafPeriod[] },
    TafPeriod | null
  >({
    source: () => ({ airportId: this.airportId(), periods: this.taf()?.periods ?? [] }),
    computation: ({ airportId, periods }, previous) => {
      const selection =
        previous?.source.airportId === airportId
          ? periods.find((period) => period.id === previous?.value?.id)
          : undefined;
      return selection ?? periods[0] ?? null;
    },
  });
  protected readonly forecastHours = computed(() => {
    const forecast = this.taf();
    if (!forecast || forecast.cancelled) return [];

    const prevailing = forecast.periods.filter(
      ({ kind }) => kind !== 'temporary' && kind !== 'probability',
    );
    const hours = [];
    for (let time = +forecast.start; time < +forecast.end; time += HOUR_MS) {
      const period = prevailing.find(({ start, end }) => +start <= time && time < +end);
      if (period) hours.push({ time: new Date(time), period });
    }
    return hours;
  });
}
