import { Component, booleanAttribute, computed, input, linkedSignal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { cloudCeiling } from './aviation-report';
import type { AviationConditions } from './aviation-report';
import { runwayBearings, runwayWindComponents, trueRunwayEnds } from './runway-wind';
import type { RunwayWindContext } from './runway-wind';

const DIAL_RADIUS = 96;
const RUNWAY_WIDTH = 36;
const RADIANS = Math.PI / 180;
const CARDINAL_POINTS = [
  { label: $localize`Β`, x: 0, y: -DIAL_RADIUS },
  { label: $localize`Α`, x: DIAL_RADIUS, y: 0 },
  { label: $localize`Ν`, x: 0, y: DIAL_RADIUS },
  { label: $localize`Δ`, x: -DIAL_RADIUS, y: 0 },
];

@Component({
  selector: 'app-aviation-conditions',
  imports: [MatIconModule],
  templateUrl: './aviation-conditions.html',
  styleUrl: './aviation-conditions.scss',
  host: { '[class.instruments-only]': 'instrumentsOnly()' },
})
export class AviationConditionsView {
  protected compassLabel(direction: number | null, runway: string | undefined, schematic: boolean): string {
    const wind = direction === null ? $localize`Πυξίδα ανέμου` : $localize`Άνεμος από ${direction}:direction:° αληθείς`;
    if (!runway) return wind;

    return schematic
      ? $localize`${wind}:wind: · Σχηματικός διάδρομος ${runway}:runway:`
      : $localize`${wind}:wind: · Διάδρομος ${runway}:runway:`;
  }

  protected readonly labels = {
    fromRight: $localize`από δεξιά`,
    fromLeft: $localize`από αριστερά`,
    verticalVisibility: $localize`Κατακόρυφη ορατότητα`,
    unknownHeight: $localize`Άγνωστο ύψος`,
  };
  readonly conditions = input.required<AviationConditions>();
  readonly instrumentsOnly = input(false, { transform: booleanAttribute });
  readonly runwayWind = input<RunwayWindContext | null>(null);

  protected readonly dialRadius = DIAL_RADIUS;
  protected readonly runwayWidth = RUNWAY_WIDTH;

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
  protected readonly runwayDiagram = computed(() => {
    const runway = this.selectedRunway();
    if (!runway) return null;

    const [first, second] = runway.ends;
    if (first && second) {
      return { ends: [first.designator, second.designator], rotation: first.bearing + 180 };
    }

    const [bearing, reciprocal] = runway.magneticBearings;
    const ends = runway.designator.split('/').map((end) => end.trim());
    return ends.length === 2 && Math.abs(bearing - reciprocal) === 180
      ? { ends, rotation: bearing + 180 }
      : null;
  });
  protected readonly headwindEnd = computed(
    () => this.components().find(({ longitudinal }) => longitudinal > 0)?.designator,
  );
  protected readonly cardinalPoints = computed(() => {
    const runway = this.runwayDiagram();
    if (!runway) return CARDINAL_POINTS;

    const angle = runway.rotation * RADIANS;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // Project the letter bounds onto the axis across the runway.
    const labelExtent = 13 * Math.abs(cos) + 15 * Math.abs(sin);
    return CARDINAL_POINTS.filter(({ x, y }) => {
      const offset = x * cos + y * sin;
      return Math.abs(offset) > RUNWAY_WIDTH / 2 + labelExtent;
    });
  });
  protected readonly windDirection = computed(() => {
    const wind = this.conditions().wind;
    return wind && wind.speed > 0 && !wind.variable ? wind.direction : null;
  });
  protected readonly windSector = computed(() => {
    const range = this.conditions().wind?.range?.match(/^(\d{3})°–(\d{3})°$/);
    if (this.windDirection() === null || !range) return null;

    const start = Number(range[1]);
    const end = Number(range[2]);
    const sweep = (end - start + 360) % 360;
    if (start > 360 || end > 360 || !sweep) return null;

    const radius = 73;
    const point = (angle: number) =>
      `${radius * Math.sin(angle * RADIANS)} ${-radius * Math.cos(angle * RADIANS)}`;
    return `M 0 0 L ${point(start)} A ${radius} ${radius} 0 ${sweep > 180 ? 1 : 0} 1 ${point(end)} Z`;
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
