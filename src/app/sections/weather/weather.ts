import { Component, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ExternalLink } from '../../shared/external-link';
import { LinkItem } from '../../shared/link-list';
import { AirportReports } from './airport-reports';
import { FieldForecast } from './field-forecast';
import { LARISSA_AIRPORT, TERPSITHEA } from './weather-locations';
import { WeatherMapDialogService } from './weather-map/weather-map-dialog.service';
import { WeatherService } from './weather.service';

@Component({
  selector: 'app-weather',
  imports: [MatButtonModule, MatIconModule, ExternalLink, FieldForecast, AirportReports],
  templateUrl: './weather.html',
  styleUrl: './weather.scss',
})
export class WeatherSection {
  private readonly weatherMap = inject(WeatherMapDialogService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly field = TERPSITHEA;
  protected readonly airport = LARISSA_AIRPORT;
  protected readonly state = inject(WeatherService).state;
  protected readonly openingMap = this.weatherMap.opening;
  protected readonly mapError = signal(false);

  protected readonly meteoLinks: readonly LinkItem[] = [
    { name: 'ΕΜΥ', url: 'https://www.emy.gr/' },
    { name: 'Windy', url: 'https://www.windy.com/?39.656,22.340,15,m:eLgagMp' },
  ];

  protected async openMap(): Promise<void> {
    this.mapError.set(false);
    const opened = await this.weatherMap.open(this.destroyRef);
    if (!opened && !this.destroyRef.destroyed) this.mapError.set(true);
  }
}
