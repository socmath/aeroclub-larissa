import { Component, booleanAttribute, computed, input, linkedSignal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { cloudCeiling } from './aviation-report';
import type { AviationConditions } from './aviation-report';
import { runwayBearings, runwayWindComponents, trueRunwayEnds } from './runway-wind';
import type { RunwayWindContext } from './runway-wind';

@Component({
  selector: 'app-aviation-conditions',
  imports: [MatIconModule],
  templateUrl: './aviation-conditions.html',
  styleUrl: './aviation-conditions.scss',
  host: { '[class.instruments-only]': 'instrumentsOnly()' },
})
export class AviationConditionsView {
  readonly conditions = input.required<AviationConditions>();
  readonly instrumentsOnly = input(false, { transform: booleanAttribute });
  readonly runwayWind = input<RunwayWindContext | null>(null);

  protected readonly runways = computed(
    () =>
      this.runwayWind()?.runways.map((runway) => {
        const ends = trueRunwayEnds(runway);
        return {
          designator: runway.designator,
          ends,
          magneticBearings: ends.length ? [] : runwayBearings(runway.designator),
        };
      }) ?? [],
  );
  protected readonly selectedRunway = linkedSignal(
    () => this.runways().find(({ ends }) => ends.length) ?? this.runways()[0] ?? null,
  );
  protected readonly components = computed(() => {
    const wind = this.conditions().wind;
    const runway = this.selectedRunway();
    return wind && runway && this.runwayWind()?.onSite
      ? runwayWindComponents(wind, runway.ends)
      : [];
  });

  protected readonly cloudProfile = computed(() => {
    const layers = this.conditions().sky?.layers.filter((layer) => layer.height !== null) ?? [];
    if (!layers.length && !this.instrumentsOnly()) return null;
    const max = Math.max(5000, ...layers.map(({ height }) => height ?? 0));
    const top = Math.ceil(max / 5000) * 5000;
    return {
      ticks: [0, 1, 2, 3, 4, 5].map((step) => ({ height: (top / 5) * step, offset: step * 20 })),
      clouds: layers.map((layer, index) => ({
        ...layer,
        offset: ((layer.height ?? 0) / top) * 100,
        position: 18 + (index % 3) * 25,
      })),
    };
  });

  protected readonly ceiling = computed(() => {
    const height = cloudCeiling(this.conditions().sky);
    return typeof height === 'number' ? height : null;
  });
}
