import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, linkedSignal, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AviationConditionsView } from './aviation-conditions';
import type { AviationLocation } from './aviation-weather';
import { tafHours } from './taf-hours';
import type { TafPeriod, TafTimeline } from './taf-timeline';

const METRICS = [
  { id: 'category', label: 'Κατηγορία' },
  { id: 'weather', label: 'Καιρός' },
  { id: 'visibility', label: 'Ορατότητα' },
  { id: 'ceiling', label: 'Οροφή' },
  { id: 'direction', label: 'Διεύθυνση' },
  { id: 'speed', label: 'Ταχύτητα' },
  { id: 'gusts', label: 'Ριπές' },
] as const;

const TIME_ZONES = [
  { id: 'Europe/Athens', label: 'Ώρα Ελλάδας' },
  { id: 'UTC', label: 'UTC' },
] as const;

interface PeriodSelection {
  hour: number;
  period: TafPeriod;
}

@Component({
  selector: 'app-taf-forecast',
  imports: [NgTemplateOutlet, MatIconModule, AviationConditionsView],
  templateUrl: './taf-forecast.html',
  styleUrl: './taf-forecast.scss',
})
export class TafForecastView {
  readonly forecast = input.required<TafTimeline>();
  readonly airportId = input.required<string>();
  readonly location = input.required<AviationLocation | null>();

  protected readonly awcUrl = 'https://aviationweather.gov/gfa/help/#flightcategory';
  protected readonly timeZones = TIME_ZONES;
  protected readonly zone = signal<(typeof TIME_ZONES)[number]['id']>('Europe/Athens');
  protected readonly clock = computed(() => {
    const timeZone = this.zone();
    const time = { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;
    return {
      time: new Intl.DateTimeFormat('el-GR', time),
      day: new Intl.DateTimeFormat('el-GR', {
        timeZone,
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
      }),
      dateTime: new Intl.DateTimeFormat('el-GR', { ...time, day: '2-digit', month: '2-digit' }),
    };
  });

  protected readonly metrics = METRICS;
  protected readonly hours = computed(() => tafHours(this.forecast(), this.location()));
  protected readonly hasChanges = computed(() =>
    this.hours().some(({ changes }) => changes.length),
  );
  protected readonly hasSunOrTemperature = computed(() =>
    this.hours().some(({ sunEvents, temperatures }) => sunEvents.length || temperatures.length),
  );
  protected readonly currentHour = computed(() => {
    const now = Date.now();
    return this.hours().find(({ time, until }) => +time <= now && now < +until)?.time;
  });

  protected readonly selection = linkedSignal<
    { airportId: string; periods: readonly TafPeriod[] },
    PeriodSelection | null
  >({
    source: () => ({ airportId: this.airportId(), periods: this.forecast().periods }),
    computation: ({ airportId, periods }, previous) => {
      const selected = previous?.value;
      if (!selected || previous.source.airportId !== airportId) return null;
      const period = periods.find(({ id }) => id === selected.period.id);
      return period ? { hour: selected.hour, period } : null;
    },
  });

  protected select(hour: Date, period: TafPeriod): void {
    const time = +hour;
    this.selection.update((current) =>
      current?.hour === time && current.period.id === period.id ? null : { hour: time, period },
    );
  }

  protected openAwc(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }

    // Keep the named tab reachable from this page after a reload.
    const tab = window.open(this.awcUrl, 'awc-flight-categories');
    if (tab) {
      event.preventDefault();
      tab.focus();
    }
  }
}
