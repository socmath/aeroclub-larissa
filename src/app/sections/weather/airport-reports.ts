import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { AirportWeatherService } from './airport-weather.service';
import { readMetar } from './aviation-report';
import { MetarObservationView } from './metar-observation';
import type { RunwayWindContext } from './runway-wind';
import { TafForecastView } from './taf-forecast';
import { readTaf } from './taf-timeline';

@Component({
  selector: 'app-airport-reports',
  imports: [DatePipe, MetarObservationView, TafForecastView],
  templateUrl: './airport-reports.html',
  styleUrl: './airport-reports.scss',
})
export class AirportReports {
  readonly airportId = input.required<string>();
  readonly availableOnly = input(false);
  readonly referenceAirfieldId = input<string | null>(null);
  readonly runwayWind = input<RunwayWindContext | null>(null);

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
}
