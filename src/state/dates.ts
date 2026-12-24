/**
 * Calendar helpers shared by the daily, the Vault Heist and the practice
 * profile. Days are counted from 2000-01-01 in the player's local calendar;
 * weeks are ISO weeks (Monday to Sunday). Nothing here reads the clock unless
 * a caller leaves the date out.
 */
const DAY = 86_400_000;
const EPOCH = Date.UTC(2000, 0, 1);
const pad = (n: number) => String(n).padStart(2, '0');

/** Days since 2000-01-01 for a moment's local calendar date. */
export function dayNumber(now: Date = new Date()): number {
  return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - EPOCH) / DAY);
}
const utc = (day: number) => new Date(EPOCH + day * DAY);
const dayOf = (y: number, m: number, d: number) => Math.round((Date.UTC(y, m, d) - EPOCH) / DAY);

/** Monday = 0 … Sunday = 6. */
const weekday = (day: number) => (utc(day).getUTCDay() + 6) % 7;

/** ISO week of a day number, e.g. "2027-W03". */
export function weekIdOfDay(day: number): string {
  const thursday = day - weekday(day) + 3;
  const year = utc(thursday).getUTCFullYear();
  const jan4 = dayOf(year, 0, 4);
  const monday1 = jan4 - weekday(jan4);
  return `${year}-W${pad(Math.floor((thursday - 3 - monday1) / 7) + 1)}`;
}
export const isWeekId = (id: string) => /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(id);
/** Day number of the week's Monday. */
export function weekStart(id: string): number {
  const [y, w] = id.split('-W').map(Number);
  const jan4 = dayOf(y, 0, 4);
  return jan4 - weekday(jan4) + 7 * (w - 1);
}

/** Calendar month of a day number, e.g. "2027-01". */
export function monthIdOfDay(day: number): string {
  const d = utc(day);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}
export const isMonthId = (id: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(id);
export function monthStart(id: string): number {
  const [y, m] = id.split('-').map(Number);
  return dayOf(y, m - 1, 1);
}

export type PeriodKind = 'week' | 'month';
export const periodOf = (kind: PeriodKind, day: number) => (kind === 'week' ? weekIdOfDay(day) : monthIdOfDay(day));
/** First and last day of a week or month. */
export function periodRange(kind: PeriodKind, id: string): [number, number] {
  if (kind === 'week') {
    const s = weekStart(id);
    return [s, s + 6];
  }
  const [y, m] = id.split('-').map(Number);
  return [dayOf(y, m - 1, 1), dayOf(y, m, 1) - 1];
}
export const previousPeriod = (kind: PeriodKind, id: string) => periodOf(kind, periodRange(kind, id)[0] - 1);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "14 Jan 2027" */
export function dayText(day: number): string {
  const d = utc(day);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`;
}
/** "8–14 Jan 2027", "29 Dec 2026 – 4 Jan 2027" */
export function rangeText(from: number, to: number): string {
  const a = utc(from);
  const b = utc(to);
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${dayText(from)} – ${dayText(to)}`;
  if (a.getUTCMonth() !== b.getUTCMonth()) return `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()].slice(0, 3)} – ${dayText(to)}`;
  return `${a.getUTCDate()}–${dayText(to)}`;
}
/** "January 2027" */
export function monthText(id: string): string {
  const [y, m] = id.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}
