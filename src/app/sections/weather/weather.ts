import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ExternalLink } from '../../shared/external-link';
import { LinkItem } from '../../shared/link-list';
import { AirportReports } from './airport-reports';
import { FieldForecast } from './field-forecast';
import { LARISSA_AIRPORT, TERPSITHEA } from './weather-locations';
import { WeatherService } from './weather.service';

@Component({
  selector: 'app-weather',
  imports: [
    MatButtonModule,
    MatIconModule,
    RouterLink,
    ExternalLink,
    FieldForecast,
    AirportReports,
  ],
  templateUrl: './weather.html',
  styleUrl: './weather.scss',
})
export class WeatherSection {
  protected readonly field = TERPSITHEA;
  protected readonly airport = LARISSA_AIRPORT;
  protected readonly state = inject(WeatherService).state;

  protected readonly meteoLinks: readonly LinkItem[] = [
    { name: $localize`ΕΜΥ`, url: 'https://www.emy.gr/' },
    { name: 'Windy', url: 'https://www.windy.com/?39.656,22.340,15,m:eLgagMp' },
  ];
}
