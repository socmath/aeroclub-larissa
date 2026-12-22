import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { ExternalLink } from '../../../shared/external-link';
import { runwayBearings, trueRunwayEnds } from '../runway-wind';
import { AIRFIELD_CATEGORY_LABELS, Airfield } from './airfield-catalog';

@Component({
  selector: 'app-airfield-details',
  imports: [DecimalPipe, ExternalLink],
  templateUrl: './airfield-details.html',
  styleUrl: './airfield-details.scss',
})
export class AirfieldDetails {
  protected readonly labels = {
    categories: $localize`Κατηγορίες`,
    category: $localize`Κατηγορία`,
    positionReview: $localize` · θέση προς επαλήθευση`,
    trueBearing: $localize`αληθής προσανατολισμός`,
    approximateMagneticBearing: $localize`κατά προσέγγιση μαγνητικός προσανατολισμός`,
  };
  readonly airfield = input.required<Airfield>();

  protected readonly categoryLabels = computed(() =>
    this.airfield()
      .categories.map((category) => AIRFIELD_CATEGORY_LABELS[category])
      .join(' · '),
  );
  protected readonly runways = computed(() =>
    this.airfield().runways.map((runway) => {
      const ends = trueRunwayEnds(runway);
      return {
        ...runway,
        bearings: ends.length
          ? ends.map(({ bearing }) => Math.round(bearing))
          : runwayBearings(runway.designator),
        isTrue: ends.length > 0,
      };
    }),
  );
}
