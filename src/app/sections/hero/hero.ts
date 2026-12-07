import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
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

const PHOTO_DURATION_MS = 8000;
const HERO_SLIDES = [
  {
    type: 'video',
    src: 'assets/hero/t1.mp4?v=2',
    fallbackSrc: 'assets/hero/t1-sdr.mp4',
    poster: 'assets/hero/t1-poster.jpg?v=2',
  },
  { type: 'photo', src: 'assets/hero/t2.jpg', brighten: true },
  { type: 'photo', src: 'assets/hero/t3.jpg', brighten: true },
  { type: 'photo', src: 'assets/hero/t4.jpg', brighten: true },
  {
    type: 'video',
    src: 'assets/hero/t5.mp4?v=2',
    fallbackSrc: 'assets/hero/t5-sdr.mp4',
    poster: 'assets/hero/t5-poster.jpg?v=2',
  },
  { type: 'photo', src: 'assets/hero/t6.jpg', brighten: true },
  { type: 'photo', src: 'assets/hero/t7.jpg', brighten: true },
] as const;

type HeroSlide = (typeof HERO_SLIDES)[number];

@Component({
  selector: 'app-hero',
  imports: [MatIconModule],
  templateUrl: './hero.html',
  styleUrl: './hero.scss',
})
export class Hero {
  private readonly background = viewChild.required<ElementRef<HTMLElement>>('heroBackground');
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('heroVideo');
  private readonly scroll = inject(ScrollService);
  private readonly airportWeather = inject(AirportWeatherService);
  private readonly nextIndex = computed(() => (this.slideIndex() + 1) % HERO_SLIDES.length);
  private readonly inView = signal(false);
  private photoElapsedMs = 0;

  protected readonly slides = HERO_SLIDES;
  protected readonly slideIndex = signal(0);
  protected readonly slide = computed(() => HERO_SLIDES[this.slideIndex()]);
  protected readonly nextSlide = computed(() => HERO_SLIDES[this.nextIndex()]);
  protected readonly progress = signal(0);
  protected readonly paused = signal(false);
  protected readonly playing = computed(() => this.inView() && !this.paused());
  protected readonly photoReady = signal(false);
  protected readonly field = TERPSITHEA;
  protected readonly airport = LARISSA_AIRPORT;
  protected readonly forecast = inject(WeatherService).state;
  protected readonly describeCondition = describeCondition;
  protected readonly metarStatus = computed(() => this.airportWeather.state().status);
  protected readonly metar = computed(() => this.airportWeather.larissa()?.metar ?? null);

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      this.paused.set(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
      const observer = new IntersectionObserver(
        ([entry]) => this.inView.set(entry.isIntersecting),
        { threshold: 0.25, rootMargin: '50px' },
      );
      observer.observe(this.background().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });

    effect((onCleanup) => {
      const current = this.slide();
      if (!this.playing()) return;

      const video = current.type === 'video' ? this.video()?.nativeElement : undefined;
      if (current.type === 'video' ? !video : !this.photoReady()) return;
      if (video) this.playVideo(video, current);

      let previousTime = performance.now();
      const updateProgress = (now: number) => {
        if (!this.playing() || this.slide() !== current) return;

        let fraction = 0;
        if (video) {
          if (Number.isFinite(video.duration) && video.duration > 0) {
            fraction = video.currentTime / video.duration;
          }
        } else {
          this.photoElapsedMs += now - previousTime;
          if (this.photoElapsedMs >= PHOTO_DURATION_MS) {
            this.advanceSlide(current);
            return;
          }

          fraction = this.photoElapsedMs / PHOTO_DURATION_MS;
          previousTime = now;
        }

        this.progress.set(Math.min(100, Math.round(fraction * 200) / 2));
        frame = requestAnimationFrame(updateProgress);
      };

      let frame = requestAnimationFrame(updateProgress);
      onCleanup(() => {
        cancelAnimationFrame(frame);
        if (video && !video.paused) video.pause();
      });
    });
  }

  protected advanceSlide(current: HeroSlide): void {
    if (!this.playing() || this.slide() !== current) return;

    this.selectSlide(this.nextIndex());
  }

  protected selectSlide(index: number): void {
    if (this.slideIndex() === index) return;

    this.photoReady.set(false);
    this.photoElapsedMs = 0;
    this.progress.set(0);
    this.slideIndex.set(index);
  }

  protected togglePlayback(): void {
    this.paused.update((paused) => !paused);
    const video = this.video()?.nativeElement;
    if (this.playing() && video) this.playVideo(video, this.slide());
  }

  protected showWeather(event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    event.preventDefault();
    this.scroll.scrollTo('weather');
  }

  private playVideo(video: HTMLVideoElement, current: HeroSlide): void {
    video.muted = true;
    if (!video.paused) return;

    void video.play().catch((error: DOMException) => {
      if (this.slide() !== current || this.video()?.nativeElement !== video || !this.playing())
        return;

      if (error.name === 'NotAllowedError') this.paused.set(true);
      if (error.name === 'NotSupportedError') this.advanceSlide(current);
    });
  }
}
