import { signal } from '@angular/core';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { AirportReports } from './airport-reports';
import { AirportWeatherService } from './airport-weather.service';
import { LARISSA_AIRPORT } from './weather-locations';

describe('METAR observation view', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T13:35:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('shows the raw report and updates indicators from the observation only', async () => {
    const report = 'METAR LGLR 041320Z 35007KT 9999 FEW030 12/M04 Q1030 NOSIG=';
    const state = signal({
      status: 'ok',
      publishedAt: new Date('2026-12-04T13:35:00Z'),
      airports: [
        {
          ...LARISSA_AIRPORT,
          metar: report,
          taf: 'TAF LGLR 041100Z 0412/0421 30008KT 9999 FEW020 TEMPO 0414/0416 3000 SN FM041625 34014KT 9999 SCT030=',
        },
      ],
    });
    TestBed.configureTestingModule({
      providers: [{ provide: AirportWeatherService, useValue: { state } }],
      deferBlockBehavior: DeferBlockBehavior.Manual,
    });
    const fixture = TestBed.createComponent(AirportReports);
    fixture.componentRef.setInput('airportId', 'LGLR');
    fixture.detectChanges();
    const [observation] = await fixture.getDeferBlocks();
    await observation.render(DeferBlockState.Complete);

    const view: HTMLElement = fixture.nativeElement;
    const card = view.querySelector('app-metar-observation')!;
    const indicator = (label: string) =>
      [...card.querySelectorAll('.indicators li')].find((item) =>
        item.textContent?.includes(label),
      );

    expect(card.previousElementSibling?.textContent).toBe(report);
    expect(card.querySelector('.temperature')?.textContent).toContain('12');
    expect(card.querySelector('.category')?.textContent).toBe('VFR');
    expect(card.querySelector('.summary-values')?.textContent).toContain('≥ 10 km');
    expect(card.querySelector('.sky')?.textContent).toContain('3000 ft AGL');
    expect(card.querySelector('.measurements')?.textContent).toContain('≈ 32%');
    expect(card.querySelector('.indicators')).toBeNull();
    expect(card.querySelector('.metar-trend')?.textContent).toContain(
      'Δεν αναμένεται σημαντική αλλαγή',
    );
    expect(card.textContent).not.toContain('Επόμενες ώρες · TAF');
    const taf = view.querySelector('app-taf-forecast');
    expect(taf?.querySelectorAll('.hour-select')).toHaveLength(9);
    expect(taf?.textContent).toContain('TEMPO');
    expect(taf?.textContent).toContain('18:25');

    state.update((snapshot) => ({
      ...snapshot,
      airports: [
        {
          ...snapshot.airports[0],
          metar:
            'METAR LGLR 041330Z VRB05G18KT 0800 -RA BR VCTS BKN006CB 07/06 Q1006 TEMPO FM1345 TL1430 0200 SN RMK FZRA=',
        },
      ],
    }));
    fixture.detectChanges();

    expect(card.querySelector('.category')?.textContent).toBe('LIFR');
    expect(indicator('Καταιγίδα')?.getAttribute('data-state')).toBe('vicinity');
    expect(indicator('Καταιγίδα')?.textContent).toContain('Στην περιοχή');
    expect(indicator('Βροχή / ψιχάλα')?.getAttribute('data-state')).toBe('observed');
    expect(indicator('Ομίχλη / αχλύς')?.getAttribute('data-state')).toBe('observed');
    expect(indicator('CB / TCU')?.getAttribute('data-state')).toBe('observed');
    expect(indicator('Ριπές')?.getAttribute('data-state')).toBe('observed');
    expect(indicator('Μεταβλητή διεύθυνση')?.getAttribute('data-state')).toBe('observed');
    expect(indicator('Χιόνι / χαλάζι')).toBeUndefined();
    expect(indicator('Παγωμένη βροχή / ομίχλη')).toBeUndefined();
    expect(card.querySelector('.metar-trend')?.textContent).toContain('Από 13:45 UTC');
    expect(card.querySelector('.metar-trend')?.textContent).toContain('Χιόνι');

    const setMetar = (metar: string) => {
      state.update((snapshot) => ({ ...snapshot, airports: [{ ...snapshot.airports[0], metar }] }));
      fixture.detectChanges();
    };
    setMetar('METAR LGLR 041335Z 32008KT 0800 -SN VV/// M02/M02 Q1006 WS ALL RWY R/SNOCLO=');
    expect(indicator('Κλείσιμο λόγω χιονιού')?.getAttribute('data-state')).toBe('observed');
    expect(indicator('Διάτμηση ανέμου')?.textContent).toContain('Όλοι οι διάδρομοι');
    expect(indicator('Κατακόρυφη ορατότητα')?.textContent).toContain('Άγνωστο ύψος');
    expect(card.querySelector('.metar-trend')).toBeNull();

    setMetar('METAR LGLR 041335Z 32008KT CAVOK 02/M02 Q1006 RMK SNOCLO WS ALL RWY=');
    expect(indicator('CAVOK')?.getAttribute('data-state')).toBe('observed');
    expect(card.querySelectorAll('.indicators li')).toHaveLength(1);

    setMetar(report);
    expect(card.querySelector('.indicators')).toBeNull();
  });
});
