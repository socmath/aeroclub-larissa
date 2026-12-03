import { Component, booleanAttribute, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { cloudCeiling } from './aviation-report';
import type { AviationConditions } from './aviation-report';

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
