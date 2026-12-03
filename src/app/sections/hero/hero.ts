import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ScrollService } from '../../core/scroll.service';
import { AirportWeatherService } from '../weather/airport-weather.service';
import { describeCondition } from '../weather/weather-conditions';
import { LARISSA_AIRPORT, TERPSITHEA } from '../weather/weather-locations';
import { WeatherService } from '../weather/weather.service';

@Component({
  selector: 'app-hero',
  imports: [MatIconModule],
  templateUrl: './hero.html',
  styleUrl: './hero.scss',
})
export class Hero {
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('heroVideo');
  private readonly scroll = inject(ScrollService);
  private readonly airportWeather = inject(AirportWeatherService);
  private pausedByUser = false;

  protected readonly videoPlaying = signal(false);
  protected readonly field = TERPSITHEA;
  protected readonly airport = LARISSA_AIRPORT;
  protected readonly forecast = inject(WeatherService).state;
  protected readonly describeCondition = describeCondition;
  protected readonly metarStatus = computed(() => this.airportWeather.state().status);
  protected readonly metar = computed(() => this.airportWeather.larissa()?.metar ?? null);

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const video = this.video().nativeElement;
      video.muted = true;

      // Preserve the visitor's choice when the video comes back into view.
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting && !this.pausedByUser) {
            void video.play().catch(() => {});
          } else {
            video.pause();
          }
        },
        { threshold: 0.25, rootMargin: '50px' },
      );
      observer.observe(video);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected toggleVideo(): void {
    const video = this.video().nativeElement;
    this.pausedByUser = !video.paused;

    if (this.pausedByUser) {
      video.pause();
    } else {
      void video.play().catch(() => {});
    }
  }

  protected showWeather(event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    event.preventDefault();
    this.scroll.scrollTo('weather');
  }
}
