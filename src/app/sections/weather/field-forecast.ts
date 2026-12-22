import { SITE_LOCALE } from '../../core/site-locale';
import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { assessVfr, describeCondition } from './weather-conditions';
import type { ForecastState } from './weather.service';

const TIME_FORMAT = new Intl.DateTimeFormat(SITE_LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Europe/Athens',
});
const TIMESTAMP_FORMAT = new Intl.DateTimeFormat(SITE_LOCALE, {
  dateStyle: 'short',
  timeStyle: 'short',
  hourCycle: 'h23',
  timeZone: 'Europe/Athens',
});

@Component({
  selector: 'app-field-forecast',
  imports: [MatIconModule, MatProgressSpinnerModule],
  templateUrl: './field-forecast.html',
  styleUrl: './field-forecast.scss',
})
export class FieldForecast {
  readonly state = input.required<ForecastState>();

  protected readonly condition = computed(() => {
    const state = this.state();
    return state.status === 'ok' ? describeCondition(state.weather.weatherCode) : null;
  });

  protected readonly vfr = computed(() => {
    const state = this.state();
    return state.status === 'ok' ? assessVfr(state.weather, state.checkedAt, this.time) : null;
  });

  protected readonly time = (date: Date) => TIME_FORMAT.format(date);
  protected readonly timestamp = (date: Date) => TIMESTAMP_FORMAT.format(date);
}
