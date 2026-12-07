import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { MetarObservation } from './aviation-report';
import { densityAltitudeFt } from './density-altitude';

@Component({
  selector: 'app-metar-pressure',
  imports: [MatIconModule],
  template: `
    @if (observation().pressure; as pressure) {
      <dl>
        <div>
          <dt>
            <mat-icon>speed</mat-icon> {{ pressure.endsWith('hPa') ? 'QNH' : 'Ρύθμιση υψομέτρου' }}
          </dt>
          <dd>{{ pressure }}</dd>
        </div>
        @let altitude = densityAltitude();
        @if (altitude !== null) {
          <div [title]="estimateTitle()">
            <dt><mat-icon>height</mat-icon> Ύψος πυκνότητας</dt>
            <dd>≈ {{ altitude }} ft</dd>
          </div>
        }
      </dl>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    dl {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.35rem;
      margin: 0;
    }

    dl > div {
      display: grid;
      align-content: start;
      gap: 0.15rem;
      padding: 0.4rem 0.45rem;
    }

    dt {
      display: flex;
      align-items: center;
      gap: 0.28rem;
      color: #47647c;
      font-size: 0.77rem;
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
    }
  `,
})
export class MetarPressure {
  readonly observation = input.required<MetarObservation>();
  readonly stationCode = input.required<string | null>();

  protected readonly densityAltitude = computed(() =>
    densityAltitudeFt(this.observation(), this.stationCode()),
  );
  protected readonly estimateTitle = computed(() =>
    this.observation().dewPoint === null
      ? 'Εκτίμηση για τον σταθμό METAR με παραδοχή ξηρού αέρα'
      : 'Εκτίμηση για τον σταθμό METAR με βάση και το σημείο δρόσου',
  );
}
