import { readMetar } from './aviation-report';

const reference = new Date('2026-01-02T18:20:00Z');

function conditionOf(report: string) {
  const { conditions } = readMetar(report, reference);
  return conditions.weather ?? conditions.sky?.condition;
}

describe('METAR conditions', () => {
  it.each([
    ['9999 FEW035 01/M04 Q1029 RMK FEW080 FEW180 BLU', 'cloud_queue'],
    ['9999 FEW015 SCT025 BKN070 OVC090', 'cloud'],
    ['1200 +TSRAGR BKN008CB', 'thunderstorm'],
    ['3000 -RASN OVC015', 'ac_unit'],
    ['5000 -SHRA BR SCT015', 'umbrella'],
    ['0200 FZFG VV002', 'foggy'],
    ['0300 VV///', 'foggy'],
    ['CAVOK', 'visibility'],
  ])('uses the observed conditions in %s', (body, icon) => {
    expect(conditionOf(`METAR LGLR 021750Z 30008KT ${body}=`)?.icon).toBe(icon);
  });

  it.each(['TEMPO 1500 TSRA BKN008CB', 'BECMG 2000 SN', 'NOSIG RMK TSRA', 'RMK -SHRA'])(
    'keeps forecast and remarks out of the observed weather icon: %s',
    (extra) => {
      expect(conditionOf(`METAR LGLR 021750Z 30008KT CAVOK 01/M04 Q1029 ${extra}=`)?.icon).toBe(
        'visibility',
      );
    },
  );

  it('distinguishes vicinity weather from weather at the airport', () => {
    const report = 'METAR LGLR 021750Z 30008KT 9999 VCTS SCT018CB 01/M04 Q1029=';
    expect(conditionOf(report)).toMatchObject({
      icon: 'thunderstorm',
      label: 'Καταιγίδα στην περιοχή',
    });
    expect(conditionOf(report.replace('VCTS', '-RA VCTS'))?.icon).toBe('umbrella');
  });

  it('leaves the icon unset when observations are missing', () => {
    expect(conditionOf('METAR LGLR 021750Z AUTO /////KT //// ////// ///=')).toBeUndefined();
  });
});
