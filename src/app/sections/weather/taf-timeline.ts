import { AviationConditions, readConditions, resolveReportTime } from './aviation-report';

type PeriodKind = 'prevailing' | 'from' | 'change' | 'temporary' | 'probability';

interface Period {
  kind: PeriodKind;
  label: string;
  indicator?: string;
  start: Date;
  end: Date;
  conditions: AviationConditions;
}

export interface TafPeriod extends Period {
  id: string;
}

export interface TafTimeline {
  issued: Date;
  start: Date;
  end: Date;
  cancelled: boolean;
  periods: readonly TafPeriod[];
  temperatures: readonly { time: Date; degrees: number; kind: 'max' | 'min' }[];
}

export function readTaf(report: string, reference: Date): TafTimeline | null {
  const text = report.split(/\sRMK\b|=/, 1)[0].trim();
  const header = /\b(\d{2})(\d{2})(\d{2})Z\s+(\d{4}\/\d{4})(?=\s|$)/.exec(text);
  if (!header) return null;
  const issued = resolveReportTime(reference, header[1], header[2], header[3]);
  const validity = issued && readRange(header[4], issued);
  if (!issued || !validity) return null;

  const { start, end } = validity;
  const body = text.slice(header.index + header[0].length).trim();
  const cancelled = /^CNL(?:\s|$)/.test(body);
  const periods = cancelled ? [] : readPeriods(body, start, end);
  return {
    issued,
    start,
    end,
    cancelled,
    temperatures: [...body.matchAll(/\bT([XN])(M?\d{2})\/(\d{2})(\d{2})Z(?=\s|$)/g)].flatMap(
      ([, type, value, day, hour]) => {
        const time = resolveReportTime(start, day, hour);
        return time && time >= start && time <= end
          ? [{ time, degrees: Number(value.replace('M', '-')), kind: type === 'X' ? 'max' : 'min' }]
          : [];
      },
    ),
    periods: periods.map((period, index) => ({
      ...period,
      id: `${period.kind}-${+period.start}-${+period.end}-${index}`,
    })),
  };
}

function readPeriods(body: string, start: Date, end: Date): Period[] {
  const groups = [...body.matchAll(/\b(FM\d{6}|BECMG|TEMPO|PROB(?:30|40)(?:\s+TEMPO)?)(?=\s|$)/g)];
  const prevailing: Period[] = [];
  const alternatives: Period[] = [];
  let conditions = readConditions(body.slice(0, groups[0]?.index ?? body.length));
  let cursor = start;
  let kind: PeriodKind = 'prevailing';
  let label = $localize`Επικρατούσα πρόγνωση`;

  const addPrevailing = (until: Date) => {
    if (cursor < until) {
      prevailing.push({
        kind,
        label,
        indicator: kind === 'from' ? 'FM' : undefined,
        start: cursor,
        end: until,
        conditions,
      });
    }
  };

  for (const [index, group] of groups.entries()) {
    const type = group[1];
    const section = body
      .slice(group.index + group[0].length, groups[index + 1]?.index ?? body.length)
      .trim();
    if (type.startsWith('FM')) {
      const from = resolveReportTime(start, type.slice(2, 4), type.slice(4, 6), type.slice(6, 8));
      if (!from || from < cursor || from >= end) continue;
      addPrevailing(from);
      cursor = from;
      conditions = readConditions(section);
      kind = 'from';
      label = $localize`Νέα επικρατούσα πρόγνωση`;
      continue;
    }

    const range = readRange(section.split(/\s+/, 1)[0], start);
    if (!range || range.start < start || range.end > end) continue;

    const updates = readConditions(section.slice(9));
    if (type === 'BECMG') {
      if (range.start < cursor) continue;
      addPrevailing(range.start);
      prevailing.push({
        kind: 'change',
        label: $localize`Σταδιακή αλλαγή`,
        indicator: type,
        ...range,
        conditions: updates,
      });
      cursor = range.end;
      conditions = { ...conditions, ...updates };
      kind = 'prevailing';
      label = $localize`Μετά τη σταδιακή αλλαγή`;
    } else {
      const probability = type.startsWith('PROB');
      const periodLabel = probability
        ? (type.endsWith('TEMPO')
            ? $localize`Προσωρινά · Πιθανότητα ${type.slice(4, 6)}:probability:%`
            : $localize`Πιθανότητα ${type.slice(4, 6)}:probability:%`)
        : $localize`Προσωρινή μεταβολή`;
      alternatives.push({
        kind: probability ? 'probability' : 'temporary',
        label: periodLabel,
        indicator: type.replace(/\s+/g, ' '),
        ...range,
        conditions: updates,
      });
    }
  }

  addPrevailing(end);
  return [...prevailing, ...alternatives];
}

function readRange(code: string, reference: Date): { start: Date; end: Date } | null {
  const match = code.match(/^(\d{2})(\d{2})\/(\d{2})(\d{2})$/);
  if (!match) return null;
  const start = resolveReportTime(reference, match[1], match[2]);
  const end = start && resolveReportTime(start, match[3], match[4]);
  return start && end && start < end ? { start, end } : null;
}
