import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-metar-pressure',
  imports: [DecimalPipe, MatIconModule],
  template: `
    <dl>
      <dt>
        <mat-icon>speed</mat-icon>
        {{ pressure().endsWith('hPa') ? 'QNH' : labels.altimeterSetting }}
      </dt>
      <dd>{{ pressure() }}</dd>
    </dl>
    @if (nearby(); as station) {
      @let code = icaoCode();
      @let distance = station.distanceKm | number: '1.0-1';
      @let distanceLabel = distance === null ? '' : distance + ' km';
      @let details = code && distanceLabel ? code + ' - ' + distanceLabel : code || distanceLabel;
      <p class="nearby-station">
        <span i18n>Κοντινός σταθμός METAR</span>
        @if (details) {
          <small>{{ details }}</small>
        }
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block-start: 0.6rem;
      padding-block-start: 0.6rem;
      border-block-start: 1px solid var(--dial-tick);
      color: var(--wind-text);
    }

    dl {
      display: grid;
      grid-template-columns: minmax(0, 1fr) max-content;
      align-items: baseline;
      gap: 0.2rem 0.55rem;
      margin: 0;
    }

    dt {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.12rem 0.28rem;
      font-size: 0.77rem;
      font-weight: 650;
    }

    .nearby-station {
      display: grid;
      gap: 0.1rem;
      margin: 0.12rem 0 0;
      font-size: 0.72rem;
    }

    .nearby-station small {
      font-size: 0.65rem;
    }

    mat-icon {
      flex: 0 0 1em;
      width: 1em;
      height: 1em;
      font-size: 1rem;
    }

    dd {
      margin: 0;
      font-size: 1rem;
      font-weight: 750;
      white-space: nowrap;
    }
  `,
})
export class MetarPressure {
  protected readonly labels = {
    altimeterSetting: $localize`Ρύθμιση υψομέτρου`,
  };
  readonly pressure = input.required<string>();
  readonly nearby = input<{ code: string | null; distanceKm: number | null } | null>(null);

  protected readonly icaoCode = computed(() => {
    const code = this.nearby()?.code;
    return code && code !== 'ZZZZ' && /^[A-Z]{4}$/.test(code) ? code : null;
  });
}
