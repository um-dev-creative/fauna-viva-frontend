import { addDays, dayOf, endOfDay, formatDayLong, formatTime, mondayOf, startOfDay, weekOf } from './agenda-time';

describe('agenda-time', () => {
  it('knows the day of an instant in the clinic zone (Caracas is UTC-4)', () => {
    expect(dayOf('2026-10-20T02:30:00Z')).toBe('2026-10-19');
    expect(dayOf('2026-10-20T04:00:00Z')).toBe('2026-10-20');
    expect(dayOf(new Date('2026-10-20T03:59:59Z'))).toBe('2026-10-19');
  });

  it('starts a day at 04:00 UTC and ends it at the start of the next', () => {
    expect(startOfDay('2026-10-20').toISOString()).toBe('2026-10-20T04:00:00.000Z');
    expect(endOfDay('2026-10-20').toISOString()).toBe('2026-10-21T04:00:00.000Z');
    expect(endOfDay('2026-12-31').toISOString()).toBe('2027-01-01T04:00:00.000Z');
  });

  it('moves calendar days across months and years', () => {
    expect(addDays('2026-02-27', 3)).toBe('2026-03-02');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2026-10-20', 0)).toBe('2026-10-20');
  });

  it('finds the Monday of a week, also when the day already is Monday or Sunday', () => {
    expect(mondayOf('2026-10-21')).toBe('2026-10-19');
    expect(mondayOf('2026-10-19')).toBe('2026-10-19');
    expect(mondayOf('2026-10-25')).toBe('2026-10-19');
    expect(weekOf('2026-10-21')).toEqual([
      '2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25',
    ]);
  });

  it('writes the time of an instant in the clinic zone and a day in words', () => {
    expect(formatTime('2026-10-20T13:30:00Z')).toMatch(/09:30|9:30/);
    expect(formatDayLong('2026-10-19')).toContain('lunes');
    expect(formatDayLong('2026-10-19')).toContain('19');
  });
});
