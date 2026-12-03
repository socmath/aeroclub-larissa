import { readMetar } from './aviation-report';
import { readTaf } from './taf-timeline';

describe('METAR observation', () => {
  const reference = new Date('2027-01-01T00:10:00Z');

  it('decodes the observation without taking fields from the trend or remarks', () => {
    const report =
      'METAR LGLR 312350Z 30008G20KT 270V330 0800 -RA BR BKN012CB OVC020 M01/M04 Q1029 TEMPO 9999 RMK FEW080=';
    const result = readMetar(report, reference);

    expect(result.time?.toISOString()).toBe('2026-12-31T23:50:00.000Z');
    expect(result).toMatchObject({ temperature: -1, dewPoint: -4, pressure: '1029 hPa' });
    expect(result.conditions).toMatchObject({
      wind: { direction: 300, speed: 8, gust: 20, range: '270°–330°', unit: 'kt' },
      visibility: '800 m',
      weather: { icon: 'umbrella' },
      sky: {
        layers: [
          { code: 'BKN', height: 1200, type: 'CB' },
          { code: 'OVC', height: 2000 },
        ],
      },
    });
  });

  it('handles a variable wind, statute-mile limits and missing observations', () => {
    expect(
      readMetar('METAR KABC 010000Z VRB05KT M1/4SM FG VV/// 00/// A2992=', reference),
    ).toMatchObject({
      temperature: 0,
      dewPoint: null,
      pressure: '29.92 inHg',
      conditions: {
        wind: { direction: null, variable: true, speed: 5 },
        visibility: '< 1/4 SM',
        sky: { layers: [{ code: 'VV', height: null }] },
      },
    });

    expect(
      readMetar('METAR 1234 010000Z AUTO 00000KT //// ////// /////=', reference).conditions,
    ).not.toHaveProperty('visibility');
  });
});

describe('TAF timeline', () => {
  const reference = new Date('2027-01-01T00:15:00Z');

  it('keeps temporary and probability windows separate across year rollover', () => {
    const report =
      'TAF AMD LGLR 312330Z 3123/0112 02008KT CAVOK TEMPO 0100/0102 5000 RA PROB30 TEMPO 0101/0103 2000 TSRA BKN014CB=';
    const result = readTaf(report, reference);

    expect(result?.start.toISOString()).toBe('2026-12-31T23:00:00.000Z');
    expect(result?.end.toISOString()).toBe('2027-01-01T12:00:00.000Z');
    expect(result?.periods).toMatchObject([
      {
        kind: 'prevailing',
        start: result?.start,
        end: result?.end,
        conditions: { visibility: '≥ 10 km' },
      },
      { kind: 'temporary', conditions: { visibility: '5 km', weather: { icon: 'umbrella' } } },
      {
        kind: 'probability',
        label: 'Προσωρινά · Πιθανότητα 30%',
        conditions: { visibility: '2 km' },
      },
    ]);
    expect(result?.periods[1].conditions.wind).toBeUndefined();
  });

  it('applies BECMG changes after the transition and replaces the whole forecast at FM', () => {
    const report =
      'TAF LGLR 010000Z 0100/0124 01005KT 5000 -RA BKN016 BECMG 0104/0106 SCT025 NSW FM011025 03012KT 9999 FEW012=';
    const result = readTaf(report, reference);

    expect(result?.end.toISOString()).toBe('2027-01-02T00:00:00.000Z');
    expect(result?.periods).toMatchObject([
      { kind: 'prevailing', conditions: { wind: { speed: 5 }, weather: { icon: 'umbrella' } } },
      { kind: 'change', conditions: { sky: { layers: [{ code: 'SCT', height: 2500 }] } } },
      {
        kind: 'prevailing',
        conditions: { wind: { speed: 5 }, visibility: '5 km', weather: { icon: 'visibility' } },
      },
      { kind: 'from', conditions: { wind: { speed: 12 }, visibility: '≥ 10 km' } },
    ]);
    expect(result?.periods[3].start.toISOString()).toBe('2027-01-01T10:25:00.000Z');
    expect(result?.periods[3].conditions.weather).toBeUndefined();
  });

  it('handles cancellations and invalid validity ranges', () => {
    expect(readTaf('TAF LGLR 010000Z 0100/0112 CNL=', reference)).toMatchObject({
      cancelled: true,
      periods: [],
    });
    expect(readTaf('TAF LGLR 010000Z 0100/0125 CAVOK=', reference)).toBeNull();
  });
});
