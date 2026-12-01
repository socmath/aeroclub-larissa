import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { catchError, of, switchMap, timer } from 'rxjs';
import { ExternalLink } from '../../shared/external-link';
import { LinkItem } from '../../shared/link-list';
import { AirportReports } from './airport-reports';
import { FieldForecast, ForecastState } from './field-forecast';
import { LARISSA_AIRPORT, TERPSITHEA } from './weather-locations';
import type { WeatherMapData } from './weather-map/weather-map';
import { WeatherService } from './weather.service';

const REFRESH_MS = 30 * 60 * 1000;
const WEATHER_MAP_ID = 'weather-map-dialog';

@Component({
  selector: 'app-weather',
  imports: [MatButtonModule, MatIconModule, ExternalLink, FieldForecast, AirportReports],
  templateUrl: './weather.html',
  styleUrl: './weather.scss',
})
export class WeatherSection {
  private readonly weatherService = inject(WeatherService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly field = TERPSITHEA;
  protected readonly airport = LARISSA_AIRPORT;
  protected readonly state = signal<ForecastState>({ status: 'loading' });
  protected readonly openingMap = signal(false);
  protected readonly mapError = signal(false);

  protected readonly meteoLinks: readonly LinkItem[] = [
    { name: 'ΕΜΥ', url: 'https://www.emy.gr/' },
    { name: 'Windy', url: 'https://www.windy.com/?39.656,22.340,15,m:eLgagMp' },
  ];

  constructor() {
    timer(0, REFRESH_MS)
      .pipe(
        switchMap(() => this.weatherService.load().pipe(catchError(() => of(null)))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((weather) => {
        const checkedAt = new Date();
        if (weather) {
          this.state.set({ status: 'ok', weather, checkedAt });
        } else {
          this.state.update((state) =>
            state.status === 'ok' ? { ...state, checkedAt } : { status: 'error' },
          );
        }
      });
  }

  protected async openMap(): Promise<void> {
    if (this.openingMap() || this.dialog.getDialogById(WEATHER_MAP_ID)) return;

    this.openingMap.set(true);
    this.mapError.set(false);
    try {
      const { WeatherMap } = await import('./weather-map/weather-map');
      if (this.destroyRef.destroyed) return;

      this.dialog.open(WeatherMap, {
        id: WEATHER_MAP_ID,
        data: {
          forecast: this.state.asReadonly(),
        } satisfies WeatherMapData,
        ariaLabelledBy: 'weather-map-title',
        ariaModal: true,
        panelClass: 'weather-map-panel',
        width: '100vw',
        maxWidth: '100vw',
        height: '100dvh',
        maxHeight: '100dvh',
      });
    } catch (error) {
      console.error('Could not open the weather map', error);
      this.mapError.set(true);
    } finally {
      this.openingMap.set(false);
    }
  }
}
