import { TestBed } from '@angular/core/testing';
import { TafForecastView } from './taf-forecast';
import { readTaf } from './taf-timeline';

function render(report: string, reference: string) {
  const fixture = TestBed.createComponent(TafForecastView);
  fixture.componentRef.setInput('forecast', readTaf(report, new Date(reference)));
  fixture.componentRef.setInput('airportId', 'LGBL');
  fixture.componentRef.setInput('location', { latitude: 39.22, longitude: 22.79 });
  fixture.detectChanges();
  const view: HTMLElement = fixture.nativeElement;
  return { fixture, view };
}

describe('TAF forecast view', () => {
  it('repeats stable conditions per local hour and marks sunset in the relevant column', () => {
    const { fixture, view } = render(
      'TAF LGBL 041100Z 0412/0421 30008KT 9999 FEW020=',
      '2026-12-04T11:00:00Z',
    );
    const headers = () =>
      [...view.querySelectorAll('.hour-select time')].map((time) => time.textContent?.trim());
    expect(headers()).toEqual([
      '14:00',
      '15:00',
      '16:00',
      '17:00',
      '18:00',
      '19:00',
      '20:00',
      '21:00',
      '22:00',
    ]);
    expect([...view.querySelectorAll('.category')].map(({ textContent }) => textContent)).toEqual(
      Array(9).fill('VFR'),
    );
    const weather = view.querySelectorAll('[data-metric="weather"] td');
    expect(weather[0].querySelector('mat-icon')?.getAttribute('fontIcon')).toBe('wb_sunny');
    expect(weather[4].querySelector('mat-icon')?.getAttribute('fontIcon')).toBe('brightness_3');
    expect(view.querySelector<HTMLTimeElement>('.solar-event time')?.dateTime).toMatch(
      /^2026-12-04T15:0[0-9]:00\.000Z$/,
    );
    expect(view.querySelector('[data-metric="direction"] td')?.textContent).toContain('300°');
    expect(view.querySelector('[data-metric="speed"] td')?.textContent).toContain('8 kt');
    expect(view.querySelector('[data-metric="gusts"] td')?.textContent).toContain('—');

    view.querySelectorAll<HTMLButtonElement>('.time-zones button')[1].click();
    fixture.detectChanges();
    expect(headers()[0]).toBe('12:00');
    expect(headers().at(-1)).toBe('20:00');
  });

  it('keeps intrahour FM times and overlapping TEMPO and PROB groups distinct', () => {
    const { fixture, view } = render(
      'TAF LGBL 312330Z 3123/0112 02008KT CAVOK ' +
        'BECMG 0102/0104 5000 BR BKN012 ' +
        'TEMPO 0103/0105 3000 RA ' +
        'PROB30 TEMPO 0104/0106 1200 TSRA BKN008CB ' +
        'FM011025 03012G24KT 9999 FEW012 TX10/0111Z=',
      '2027-01-01T00:15:00Z',
    );
    const details = () => view.querySelector('.period-details')?.textContent;
    expect(view.querySelectorAll('.hour-select')).toHaveLength(13);
    expect(view.querySelector('[data-metric="category"]')?.textContent).toContain('BECMG');
    expect(view.querySelector('[data-metric="category"]')?.textContent).toContain('MVFR');
    expect(view.querySelector('[data-metric="gusts"]')?.textContent).toContain('24 kt');
    expect(view.querySelector('[data-metric="ceiling"]')?.textContent).toContain('1200 ft');
    expect(view.querySelector('.change-select[data-kind="from"]')?.textContent).toContain('12:25');
    expect(view.textContent).toContain('TX 10°C');

    const probability = view.querySelector<HTMLButtonElement>(
      '.change-select[data-kind="probability"]',
    )!;
    expect(probability.parentElement?.querySelector('[data-kind="temporary"]')).not.toBeNull();
    probability.click();
    fixture.detectChanges();
    expect(probability.getAttribute('aria-pressed')).toBe('true');
    expect(details()).toContain('PROB30 TEMPO');
    expect(details()).toContain('1.2 km');

    fixture.componentRef.setInput('airportId', 'LGLR');
    fixture.detectChanges();
    expect(details()).toBeUndefined();
    expect(probability.getAttribute('aria-pressed')).toBe('false');
  });

  it('leaves the category blank for unknown ceiling or ambiguous visibility', () => {
    const { view } = render(
      'TAF LGBL 041100Z 0412/0415 30008KT 9999 VV/// FM041300 30008KT P2SM FEW007 FM041400 30008KT M1/4SM OVC020=',
      '2026-12-04T11:00:00Z',
    );
    const categories = [...view.querySelectorAll('[data-metric="category"] td')];
    expect(categories.map((cell) => cell.textContent?.trim())).toEqual(['—', '—', 'LIFR']);
  });
});
