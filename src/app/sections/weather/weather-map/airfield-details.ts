import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { ExternalLink } from '../../../shared/external-link';
import { AIRFIELD_CATEGORY_LABELS, Airfield, runwayBearings } from './airfield-catalog';

@Component({
  selector: 'app-airfield-details',
  imports: [DecimalPipe, ExternalLink],
  templateUrl: './airfield-details.html',
  styleUrl: './airfield-details.scss',
})
export class AirfieldDetails {
  readonly airfield = input.required<Airfield>();

  protected readonly categories = AIRFIELD_CATEGORY_LABELS;
  protected readonly runways = computed(() =>
    this.airfield().runways.map((runway) => ({
      ...runway,
      bearings: runwayBearings(runway.designator),
    })),
  );
}
