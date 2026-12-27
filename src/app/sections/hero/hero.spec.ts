import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AirportWeatherService } from '../weather/airport-weather.service';
import { WeatherSection } from '../weather/weather';
import { LARISSA_AIRPORT } from '../weather/weather-locations';
import { WeatherService } from '../weather/weather.service';
import { Hero } from './hero';

@Component({
  imports: [Hero, WeatherSection],
  template: '<app-hero /><app-weather />',
})
class WeatherPageFixture {}

describe('Hero controls', () => {
  const soundToggleSetting = environment.showHeroVideoSoundToggle;
  let setHeroVisibility: (isIntersecting: boolean) => void;

  beforeEach(() => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(notify: (entries: { isIntersecting: boolean }[]) => void) {
          setHeroVisibility = (isIntersecting) => notify([{ isIntersecting }]);
        }
        observe() {}
        disconnect() {}
      },
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: WeatherService, useValue: { state: signal({ status: 'loading' }) } },
        {
          provide: AirportWeatherService,
          useValue: { state: signal({ status: 'loading' }), larissa: signal(null) },
        },
      ],
    });
  });

  afterEach(() => {
    environment.showHeroVideoSoundToggle = soundToggleSetting;
    vi.unstubAllGlobals();
  });

  it('lets the compact weather card reveal and hide the full forecast and METAR', () => {
    const fixture = TestBed.createComponent(Hero);
    const view: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();

    const toggle = view.querySelector<HTMLButtonElement>('.weather-toggle')!;
    const details = view.querySelector(`#${toggle.getAttribute('aria-controls')}`)!;
    expect(toggle.textContent).toContain('Καιρός και METAR');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(details.classList.contains('is-expanded')).toBe(false);

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(details.classList.contains('is-expanded')).toBe(true);
    expect(details.textContent).toContain('Τοπική πρόγνωση');
    expect(details.textContent).toContain('METAR LGLR');

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(details.classList.contains('is-expanded')).toBe(false);
  });

  it('lets the visitor toggle sound and mutes each video when switching slides', () => {
    environment.showHeroVideoSoundToggle = true;
    const fixture = TestBed.createComponent(Hero);
    const view: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();

    const firstVideo = view.querySelector('video')!;
    const soundButton = view.querySelector<HTMLButtonElement>('.hero-sound-toggle')!;
    expect(firstVideo.muted).toBe(true);
    expect(soundButton.getAttribute('aria-label')).toBe('Ενεργοποίηση ήχου');

    soundButton.click();
    fixture.detectChanges();
    expect(firstVideo.muted).toBe(false);
    expect(soundButton.getAttribute('aria-label')).toBe('Σίγαση ήχου');

    soundButton.click();
    expect(firstVideo.muted).toBe(true);
    soundButton.click();
    expect(firstVideo.muted).toBe(false);

    const slides = view.querySelectorAll<HTMLButtonElement>('.hero-slide-dot');
    slides[1].click();
    fixture.detectChanges();
    expect(firstVideo.muted).toBe(true);
    expect(view.querySelector('.hero-sound-toggle')).toBeNull();

    slides[4].click();
    fixture.detectChanges();
    expect(view.querySelector('video')?.muted).toBe(true);
    expect(view.querySelector('.hero-sound-toggle')?.getAttribute('aria-label')).toBe(
      'Ενεργοποίηση ήχου',
    );
  });

  it('keeps the video muted and hides the sound control when the setting is off', () => {
    environment.showHeroVideoSoundToggle = false;
    const fixture = TestBed.createComponent(Hero);
    const view: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();

    expect(view.querySelector('video')?.muted).toBe(true);
    expect(view.querySelector('.hero-sound-toggle')).toBeNull();
  });

  it('mutes when scrolling away and resumes muted when returning to the same video', () => {
    environment.showHeroVideoSoundToggle = true;
    const fixture = TestBed.createComponent(Hero);
    const view: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();

    const video = view.querySelector('video')!;
    const soundButton = view.querySelector<HTMLButtonElement>('.hero-sound-toggle')!;
    let paused = true;
    vi.spyOn(video, 'paused', 'get').mockImplementation(() => paused);
    vi.spyOn(video, 'play').mockImplementation(async () => {
      paused = false;
    });
    vi.spyOn(video, 'pause').mockImplementation(() => {
      paused = true;
    });

    setHeroVisibility(true);
    fixture.detectChanges();
    soundButton.click();
    expect(video.paused).toBe(false);
    expect(video.muted).toBe(false);

    setHeroVisibility(false);
    fixture.detectChanges();
    expect(video.paused).toBe(true);
    expect(video.muted).toBe(true);

    setHeroVisibility(true);
    fixture.detectChanges();
    expect(view.querySelector('video')).toBe(video);
    expect(video.paused).toBe(false);
    expect(video.muted).toBe(true);
    expect(soundButton.getAttribute('aria-label')).toBe('Ενεργοποίηση ήχου');

    soundButton.click();
    expect(video.muted).toBe(false);
  });

  it('starts settling the dragged slides on touch release and ignores other gestures', async () => {
    const fixture = TestBed.createComponent(Hero);
    const view: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();

    const hero = view.querySelector<HTMLElement>('.hero')!;
    const background = hero.querySelector<HTMLElement>('.hero-background')!;
    const track = hero.querySelector<HTMLElement>('.hero-track')!;
    const dots = [...hero.querySelectorAll('.hero-slide-dot')];
    const activeSlide = () => dots.findIndex((dot) => dot.getAttribute('aria-current') === 'true');
    hero.setPointerCapture = vi.fn();
    vi.spyOn(background, 'clientWidth', 'get').mockReturnValue(360);
    let finishAnimation!: () => void;
    const animate = vi.fn(() => {
      const finished = new Promise<void>((resolve) => {
        finishAnimation = resolve;
      });
      return { finished, cancel: vi.fn() } as unknown as Animation;
    });
    track.animate = animate;

    const pointer = (type: string, options: PointerEventInit = {}, target: Element = hero) => {
      target.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: 'touch',
          pointerId: 1,
          isPrimary: true,
          clientX: 120,
          clientY: 120,
          ...options,
        }),
      );
      fixture.detectChanges();
    };

    pointer('pointerdown');
    pointer('pointermove', { clientX: 150 });
    expect(activeSlide()).toBe(0);
    expect(background.dataset['swipeDirection']).toBe('backward');
    expect(background.style.getPropertyValue('--hero-swipe-offset')).toBe('30px');
    expect(background.querySelector('.hero-swipe-preview')?.getAttribute('src')).toBe(
      'assets/hero/t7.jpg',
    );

    pointer('pointermove', { clientX: 200 });
    expect(background.style.getPropertyValue('--hero-swipe-offset')).toBe('80px');
    pointer('pointerup', { clientX: 200 });
    expect(animate).toHaveBeenLastCalledWith(
      [{ transform: 'translateX(80px)' }, { transform: 'translateX(360px)' }],
      { duration: expect.closeTo(249, 0), easing: 'ease-out', fill: 'forwards' },
    );
    expect(activeSlide()).toBe(0);
    expect(background.querySelector('.hero-swipe-preview')).not.toBeNull();
    finishAnimation();
    await Promise.resolve();
    expect(activeSlide()).toBe(dots.length - 1);
    expect(background.dataset['slideDirection']).toBeUndefined();
    expect(background.querySelector('.hero-swipe-preview')).toBeNull();

    pointer('pointerdown');
    pointer('pointerup', { clientX: 40 });
    expect(activeSlide()).toBe(0);
    expect(background.dataset['slideDirection']).toBe('forward');

    pointer('pointerdown');
    pointer('pointermove', { clientX: 100 });
    pointer('pointerup', { clientX: 100 });
    expect(activeSlide()).toBe(0);
    expect(animate).toHaveBeenLastCalledWith(
      [{ transform: 'translateX(-20px)' }, { transform: 'translateX(0px)' }],
      { duration: 80, easing: 'ease-out', fill: 'forwards' },
    );
    finishAnimation();
    await Promise.resolve();
    expect(background.querySelector('.hero-swipe-preview')).toBeNull();

    pointer('pointerdown');
    pointer('pointerup', { clientX: 50, clientY: 20 });
    pointer('pointerdown', { pointerType: 'mouse' });
    pointer('pointerup', { pointerType: 'mouse', clientX: 40 });
    pointer('pointerdown', {}, dots[0]);
    pointer('pointerup', { clientX: 40 });
    pointer('pointerdown');
    pointer('pointercancel');
    pointer('pointerup', { clientX: 40 });
    pointer('pointerdown');
    pointer('pointerdown', { pointerId: 2, isPrimary: false });
    pointer('pointerup', { clientX: 40 });
    expect(activeSlide()).toBe(0);
  });
});

describe('Homepage weather', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('updates both forecast cards from one request while keeping the airport report visible', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );

    const airport = {
      ...LARISSA_AIRPORT,
      metar: 'METAR LGLR 021750Z 30008KT CAVOK 01/M04 Q1029=',
      taf: null,
    };
    const publishedAt = new Date('2026-01-02T18:20:00Z');
    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AirportWeatherService,
          useValue: {
            state: signal({ status: 'ok', airports: [airport], publishedAt }),
            larissa: signal(airport),
          },
        },
      ],
    });

    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(WeatherPageFixture);
    const page: HTMLElement = fixture.nativeElement;
    const flushForecast = (temperature: number, weathercode: number) => {
      const time = Math.floor(publishedAt.getTime() / 3_600_000) * 3600;
      http
        .expectOne(({ url }) => url === 'https://api.open-meteo.com/v1/forecast')
        .flush({
          current_weather: { time, temperature, weathercode, winddirection: 90, windspeed: 3 },
          hourly: { time: [time], visibility: [10_000] },
          daily: {
            temperature_2m_min: [12],
            temperature_2m_max: [20],
            precipitation_sum: [0],
            sunrise: [time - 36_000],
            sunset: [time - 3600],
          },
        });
      fixture.detectChanges();
    };

    fixture.detectChanges();
    expect(page.querySelector('#weather-title')?.textContent).toBe('Καιρός πεδίου Τερψιθέας');
    expect(page.querySelector('#airport-map a')?.getAttribute('href')).toBe('/airports');
    expect(page.querySelector('.weather-metar code')?.textContent).toBe(airport.metar);
    expect(page.querySelector('.weather-temperature')).toBeNull();
    for (const block of await fixture.getDeferBlocks()) {
      await block.render(DeferBlockState.Complete);
    }
    expect(page.querySelector('.weather-metar app-metar-pressure')).toBeNull();
    const observed = page.querySelector('#metar')!;
    expect(observed.querySelector('.report-code')?.textContent).toBe(airport.metar);
    expect(
      [...observed.querySelectorAll('.runway-end-label')].map((label) => label.textContent?.trim()),
    ).toEqual(['17', '35']);
    expect(observed.querySelector('.runway-caption')?.textContent).toContain(
      'Άνεμος κοντινού σταθμού',
    );
    expect(observed.querySelector('.runway-components')).toBeNull();
    const pressure = observed.querySelector('.wind app-metar-pressure')!;
    expect(pressure.querySelector('dd')?.textContent).toBe('1029 hPa');
    expect(pressure.querySelector('.nearby-station small')?.textContent).toBe('LGLR - 10,6 km');
    expect(observed.querySelector('.measurements')?.textContent).toMatch(
      /Ύψος πυκνότητας\s*≈ -1900 ft/,
    );

    vi.advanceTimersByTime(0);
    flushForecast(18.2, 3);
    expect(page.querySelector('.weather-toggle-reading strong')?.textContent).toBe('18°C');
    expect(page.querySelector('.weather-temperature')?.textContent).toBe('18°C');
    expect(page.querySelector('.forecast-summary strong')?.textContent).toBe('18°C');
    expect(page.querySelector('.weather-reading')?.textContent).toContain('Συννεφιασμένος');
    expect(page.querySelector('.forecast-summary')?.textContent).toContain('Συννεφιασμένος');

    vi.advanceTimersByTime(30 * 60 * 1000);
    flushForecast(16, 45);
    expect(page.querySelector('.weather-reading')?.textContent).toContain('16°C');
    expect(page.querySelector('.forecast-summary')?.textContent).toContain('16°C');
    expect(page.querySelector('.weather-reading')?.textContent).toContain('Ομίχλη');
    expect(page.querySelector('.forecast-summary')?.textContent).toContain('Ομίχλη');
    expect(page.querySelector('.weather-metar code')?.textContent).toBe(airport.metar);
    http.verify();
  });
});
