import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { AviationConditions, MetarObservation } from './aviation-report';

@Component({
  selector: 'app-aviation-conditions',
  imports: [MatIconModule],
  templateUrl: './aviation-conditions.html',
  styleUrl: './aviation-conditions.scss',
})
export class AviationConditionsView {
  readonly conditions = input.required<AviationConditions>();
  readonly observation = input<MetarObservation | null>(null);

  protected readonly cloudProfile = computed(() => {
    const layers = this.conditions().sky?.layers.filter((layer) => layer.height !== null) ?? [];
    if (!layers.length) return null;
    const max = Math.max(...layers.map(({ height }) => height ?? 0));
    const top = Math.max(5000, Math.ceil(max / 5000) * 5000);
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
    const layers = this.conditions().sky?.layers.filter(({ code }) =>
      /^(?:BKN|OVC|VV)$/.test(code),
    );
    if (!layers?.length || layers.some(({ height }) => height === null)) return null;
    return Math.min(...layers.map(({ height }) => height ?? 0));
  });
}
