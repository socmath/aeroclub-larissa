import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';

const WEATHER_MAP_ID = 'weather-map-dialog';

@Injectable({ providedIn: 'root' })
export class WeatherMapDialogService {
  private readonly dialog = inject(MatDialog);
  private readonly loading = signal(false);

  readonly opening = this.loading.asReadonly();

  async open(owner: DestroyRef, restoreFocus?: HTMLElement): Promise<boolean> {
    if (this.opening() || this.dialog.getDialogById(WEATHER_MAP_ID)) return true;

    this.loading.set(true);
    try {
      const { WeatherMap } = await import('./weather-map');
      if (owner.destroyed) return true;

      this.dialog.open(WeatherMap, {
        id: WEATHER_MAP_ID,
        ariaLabelledBy: 'weather-map-title',
        restoreFocus: restoreFocus ?? true,
        panelClass: 'weather-map-panel',
        width: '100vw',
        maxWidth: '100vw',
        height: '100dvh',
        maxHeight: '100dvh',
      });
      return true;
    } catch (error) {
      console.error('Could not open the weather map', error);
      return false;
    } finally {
      this.loading.set(false);
    }
  }
}
