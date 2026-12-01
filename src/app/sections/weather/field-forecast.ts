import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { assessVfr, describeCondition } from './weather-conditions';
import { Weather } from './weather.service';

export type ForecastState =
  { status: 'loading' } | { status: 'error' } | { status: 'ok'; weather: Weather; checkedAt: Date };

const TIME_FORMAT = new Intl.DateTimeFormat('el-GR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Athens',
});
const TIMESTAMP_FORMAT = new Intl.DateTimeFormat('el-GR', {
  dateStyle: 'short',
  timeStyle: 'short',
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
