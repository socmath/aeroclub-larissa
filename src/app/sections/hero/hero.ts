import {
  ChangeDetectorRef,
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
import { environment } from '../../../environments/environment';
import { ScrollService } from '../../core/scroll.service';
import { AirportWeatherService } from '../weather/airport-weather.service';
import { describeCondition } from '../weather/weather-conditions';
import { LARISSA_AIRPORT, TERPSITHEA } from '../weather/weather-locations';
import { WeatherService } from '../weather/weather.service';

const PHOTO_DURATION_MS = 8000;
const SWIPE_START_PX = 8;
const SWIPE_THRESHOLD_PX = 50;
const SWIPE_DURATION_MS = 320;
const SWIPE_MIN_DURATION_MS = 80;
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
type SlideDirection = 'forward' | 'backward';
type SwipeSettlement = { animation: Animation; index: number | null };

@Component({
  selector: 'app-hero',
  imports: [MatIconModule],
  templateUrl: './hero.html',
  styleUrls: ['./hero.scss', './hero-weather.scss'],
})
export class Hero {
  protected slideLabel(type: HeroSlide['type'], number: number): string {
    return type === 'video' ? $localize`Βίντεο ${number}:number:` : $localize`Φωτογραφία ${number}:number:`;
  }

  protected readonly labels = {
    loadingForecast: $localize`Φόρτωση πρόγνωσης…`,
    forecastUnavailable: $localize`Πρόγνωση προσωρινά μη διαθέσιμη`,
    loadingMetar: $localize`Φόρτωση METAR…`,
    metarUnavailable: $localize`METAR προσωρινά μη διαθέσιμο`,
    unmute: $localize`Ενεργοποίηση ήχου`,
    mute: $localize`Σίγαση ήχου`,
    playSlideshow: $localize`Έναρξη προβολής`,
    pauseSlideshow: $localize`Παύση προβολής`,
  };
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly background = viewChild.required<ElementRef<HTMLElement>>('heroBackground');
  private readonly track = viewChild.required<ElementRef<HTMLElement>>('heroTrack');
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('heroVideo');
  private readonly scroll = inject(ScrollService);
  private readonly airportWeather = inject(AirportWeatherService);
  private readonly nextIndex = computed(() => (this.slideIndex() + 1) % HERO_SLIDES.length);
  private readonly previousIndex = computed(
    () => (this.slideIndex() - 1 + HERO_SLIDES.length) % HERO_SLIDES.length,
  );
  private readonly inView = signal(false);
  private photoElapsedMs = 0;
  private swipeStart: { pointerId: number; x: number; y: number; width: number } | null = null;
  private swipeOffset = 0;
  private swipeSettlement: SwipeSettlement | null = null;
  private reducedMotion?: MediaQueryList;

  protected readonly slides = HERO_SLIDES;
  protected readonly slideIndex = signal(0);
  protected readonly slide = computed(() => HERO_SLIDES[this.slideIndex()]);
  protected readonly slideDirection = signal<SlideDirection | null>(null);
  protected readonly nextSlide = computed(() => HERO_SLIDES[this.nextIndex()]);
  protected readonly swipeDirection = signal<SlideDirection | null>(null);
  protected readonly swipePreview = computed(() => {
    const direction = this.swipeDirection();
    if (direction === null) return null;
    return direction === 'forward' ? this.nextSlide() : HERO_SLIDES[this.previousIndex()];
  });
  protected readonly progress = signal(0);
  protected readonly paused = signal(false);
  protected readonly playing = computed(
    () => this.inView() && !this.paused() && this.swipeDirection() === null,
  );
  protected readonly videoMuted = signal(true);
  protected readonly showVideoSoundToggle = environment.showHeroVideoSoundToggle;
  protected readonly photoReady = signal(false);
  protected readonly field = TERPSITHEA;
  protected readonly airport = LARISSA_AIRPORT;
  protected readonly forecast = inject(WeatherService).state;
  protected readonly describeCondition = describeCondition;
  protected readonly weatherExpanded = signal(false);
  protected readonly metarStatus = computed(() => this.airportWeather.state().status);
  protected readonly metar = computed(() => this.airportWeather.larissa()?.metar ?? null);

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      this.paused.set(this.reducedMotion?.matches ?? false);
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) this.muteVideo();
          this.inView.set(entry.isIntersecting);
        },
        { threshold: 0.25, rootMargin: '50px' },
      );
      observer.observe(this.background().nativeElement);
      const host = this.host.nativeElement;
      const move = (event: PointerEvent) => this.moveSwipe(event);
      host.addEventListener('pointermove', move, { passive: true });
      destroyRef.onDestroy(() => {
        this.swipeSettlement?.animation.cancel();
        this.swipeSettlement = null;
        host.removeEventListener('pointermove', move);
        observer.disconnect();
      });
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

    this.selectSlide(this.nextIndex(), 'forward');
  }

  protected selectSlide(
    index: number,
    direction: SlideDirection | null = index > this.slideIndex() ? 'forward' : 'backward',
  ): void {
    if (this.slideIndex() === index) return;

    this.clearSwipe();
    this.muteVideo();
    this.photoReady.set(false);
    this.photoElapsedMs = 0;
    this.progress.set(0);
    this.slideDirection.set(direction);
    this.slideIndex.set(index);
  }

  protected startSwipe(event: PointerEvent): void {
    if (event.pointerType !== 'touch') return;
    if (!event.isPrimary) {
      if (this.swipeStart) this.settleSwipe(this.swipeStart.width, 0, null);
      return;
    }
    if ((event.target as Element).closest('button, a')) return;

    if (this.swipeSettlement) this.completeSwipe(this.swipeSettlement);
    else this.clearSwipe();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.swipeStart = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      width: this.background().nativeElement.clientWidth,
    };
  }

  protected finishSwipe(event: PointerEvent): void {
    const start = this.swipeStart;
    if (start?.pointerId !== event.pointerId) return;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy)) {
      this.settleSwipe(start.width, 0, null);
      return;
    }

    const forward = dx < 0;
    const direction = forward ? 'forward' : 'backward';
    const index = forward ? this.nextIndex() : this.previousIndex();
    if (this.swipeDirection() !== direction) {
      this.selectSlide(index, direction);
      return;
    }

    this.settleSwipe(start.width, forward ? -start.width : start.width, index);
  }

  protected cancelSwipe(event: PointerEvent): void {
    const start = this.swipeStart;
    if (start?.pointerId === event.pointerId) this.settleSwipe(start.width, 0, null);
  }

  protected toggleVideoSound(): void {
    const video = this.video()?.nativeElement;
    if (!video) return;

    // Apply the change within the user's click or key activation.
    video.muted = !this.videoMuted();
    this.videoMuted.set(video.muted);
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

  private moveSwipe(event: PointerEvent): void {
    const start = this.swipeStart;
    if (start?.pointerId !== event.pointerId || this.reducedMotion?.matches) return;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (this.swipeDirection() === null) {
      if (Math.abs(dx) < SWIPE_START_PX || Math.abs(dx) <= Math.abs(dy)) return;

      // Hand control to the new drag even if the previous transition is still settling.
      const animations = this.background().nativeElement.getAnimations?.({ subtree: true });
      for (const animation of animations ?? []) animation.finish();
    }

    this.setSwipeOffset(Math.max(-start.width, Math.min(start.width, dx)));
    this.swipeDirection.set(dx < 0 ? 'forward' : 'backward');
  }

  private setSwipeOffset(offset: number): void {
    this.swipeOffset = offset;
    this.background().nativeElement.style.setProperty('--hero-swipe-offset', `${offset}px`);
  }

  private settleSwipe(width: number, offset: number, index: number | null): void {
    this.swipeStart = null;
    const track = this.track().nativeElement;
    const distance = Math.abs(offset - this.swipeOffset);
    if (
      !this.swipeDirection() ||
      !distance ||
      !width ||
      this.reducedMotion?.matches ||
      !track.animate
    ) {
      if (index !== null) this.selectSlide(index, null);
      else this.clearSwipe();
      return;
    }

    if (index !== null) this.muteVideo();

    const duration = Math.max(SWIPE_MIN_DURATION_MS, (distance / width) * SWIPE_DURATION_MS);
    // Animate the already visible slides as soon as the touch ends.
    const animation = track.animate(
      [
        { transform: `translateX(${this.swipeOffset}px)` },
        { transform: `translateX(${offset}px)` },
      ],
      { duration, easing: 'ease-out', fill: 'forwards' },
    );
    const settlement = { animation, index };
    this.swipeSettlement = settlement;
    void animation.finished.then(
      () => this.completeSwipe(settlement),
      () => {},
    );
  }

  private completeSwipe(settlement: SwipeSettlement): void {
    if (this.swipeSettlement !== settlement) return;

    this.swipeSettlement = null;
    if (settlement.index !== null) this.selectSlide(settlement.index, null);
    else this.clearSwipe();

    // Replace the preview with the selected slide before removing the final transform.
    this.changeDetector.detectChanges();
    settlement.animation.cancel();
  }

  private clearSwipe(): void {
    this.swipeStart = null;
    this.swipeDirection.set(null);
    this.swipeSettlement?.animation.cancel();
    this.swipeSettlement = null;
  }

  private muteVideo(): void {
    const video = this.video()?.nativeElement;
    if (video) video.muted = true;
    this.videoMuted.set(true);
  }

  private playVideo(video: HTMLVideoElement, current: HeroSlide): void {
    if (!video.paused) return;

    void video.play().catch((error: DOMException) => {
      if (this.slide() !== current || this.video()?.nativeElement !== video || !this.playing())
        return;

      if (error.name === 'NotAllowedError') this.paused.set(true);
      if (error.name === 'NotSupportedError') this.advanceSlide(current);
    });
  }
}
