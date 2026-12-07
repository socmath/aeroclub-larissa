import { readMetar } from './aviation-report';
import { densityAltitudeFt } from './density-altitude';

describe('METAR density altitude', () => {
  const reference = new Date('2026-07-14T12:00:00Z');
  const estimate = (groups: string, stationCode = 'LGLR') =>
    densityAltitudeFt(
      readMetar(`METAR ${stationCode} 141200Z CAVOK ${groups}=`, reference),
      stationCode,
    );

  it('uses the dew point when reported and accepts both altimeter units', () => {
    expect(estimate('35/25 Q1013')).toBe(3000);
    expect(estimate('35/25 A2992')).toBe(3000);
    expect(estimate('35/// Q1013')).toBe(2600);
  });

  it('requires the reporting station elevation, temperature and altimeter setting', () => {
    expect(estimate('35/25 Q1013', 'ZZZZ')).toBeNull();
    expect(estimate('35/25 Q1013', '840')).toBeNull();
    expect(estimate('35/25 Q////')).toBeNull();
    expect(estimate('///25 Q1013')).toBeNull();
  });
});
