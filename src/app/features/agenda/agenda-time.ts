import { LOCALE, TIME_ZONE } from '../../core/format/format';

/** `YYYY-MM-DD` of a date as the clinic lives it (America/Caracas), whatever the browser's zone. */
export function dayOf(value: Date | string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    typeof value === 'string' ? new Date(value) : value,
  );
  return parts;
}

/** How far the clinic's zone is from UTC at an instant, in minutes (Caracas is UTC-4: -240). */
function offsetMinutes(at: Date): number {
  const text = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, timeZoneName: 'longOffset' })
    .formatToParts(at)
    .find((p) => p.type === 'timeZoneName')!.value;
  const match = /GMT(?:([+-])(\d{2}):(\d{2}))?/.exec(text)!;
  return match[1] === undefined ? 0 : (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]));
}

/** The instant at which a calendar day starts in the clinic's zone. */
export function startOfDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  const guess = new Date(Date.UTC(year, month - 1, date));
  return new Date(guess.getTime() - offsetMinutes(guess) * 60000);
}

/** The first instant after a calendar day (the start of the next one). */
export function endOfDay(day: string): Date {
  return startOfDay(addDays(day, 1));
}

/** A calendar day moved by whole days (`YYYY-MM-DD` in, `YYYY-MM-DD` out; it has no zone, so there is no shifting). */
export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + days)).toISOString().slice(0, 10);
}

/** The Monday of the week that holds a calendar day. */
export function mondayOf(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** The seven days of the week that holds a calendar day, from Monday. */
export function weekOf(day: string): string[] {
  const monday = mondayOf(day);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function formatTime(value: string): string {
  return new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

/** «lunes 5 de marzo» for a calendar day. */
export function formatDayLong(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(Date.UTC(year, month - 1, date)),
  );
}
