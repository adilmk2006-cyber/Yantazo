/**
 * W15 — the Gregorian calendar without `Date`. Weekdays come two
 * independent ways: Zeller's congruence, and a running count of days from
 * Saturday 1 January 1600. Every calendar puzzle is checked by both.
 */

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface Ymd {
  y: number;
  /** 1–12 */
  m: number;
  d: number;
}

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function monthLength(y: number, m: number): number {
  return m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
}

/** Zeller's congruence for the Gregorian calendar; returns 0 = Monday … 6 = Sunday. */
export function zeller({ y, m, d }: Ymd): number {
  const mm = m < 3 ? m + 12 : m;
  const yy = m < 3 ? y - 1 : y;
  const K = yy % 100;
  const J = Math.floor(yy / 100);
  // h: 0 = Saturday, 1 = Sunday, … 6 = Friday
  const h = (d + Math.floor((13 * (mm + 1)) / 5) + K + Math.floor(K / 4) + Math.floor(J / 4) + 5 * J) % 7;
  return (h + 5) % 7;
}

/** Days from Saturday 1 January 1600, counted year by year and month by month. */
export function dayCount({ y, m, d }: Ymd): number {
  if (y < 1600) throw new Error('before the epoch');
  let n = 0;
  for (let yy = 1600; yy < y; yy++) n += isLeap(yy) ? 366 : 365;
  for (let mm = 1; mm < m; mm++) n += monthLength(y, mm);
  return n + d - 1;
}

/** Weekday from the running count (1 January 1600 was a Saturday, index 5). */
export const weekdayByCount = (date: Ymd) => (5 + dayCount(date)) % 7;

/** The weekday, insisting the two methods agree. */
export function weekday(date: Ymd): number {
  const a = zeller(date);
  const b = weekdayByCount(date);
  if (a !== b) throw new Error(`the two weekday methods disagree for ${date.y}-${date.m}-${date.d}`);
  return a;
}

/** The date `n` days later (or earlier), stepping a day at a time. */
export function addDays(date: Ymd, n: number): Ymd {
  let { y, m, d } = date;
  for (let k = 0; k < Math.abs(n); k++) {
    if (n > 0) {
      d++;
      if (d > monthLength(y, m)) {
        d = 1;
        m++;
        if (m > 12) {
          m = 1;
          y++;
        }
      }
    } else {
      d--;
      if (d < 1) {
        m--;
        if (m < 1) {
          m = 12;
          y--;
        }
        d = monthLength(y, m);
      }
    }
  }
  return { y, m, d };
}

/** Days from a to b (b later), by the running count. */
export const daysBetween = (a: Ymd, b: Ymd) => dayCount(b) - dayCount(a);

/** The days of a month that fall on a weekday. */
export function daysOn(y: number, m: number, wd: number): number[] {
  const first = weekday({ y, m, d: 1 });
  const out: number[] = [];
  for (let d = 1; d <= monthLength(y, m); d++) if ((first + d - 1) % 7 === wd) out.push(d);
  return out;
}

/** The next year after `y` whose calendar is the same: 1 January on the same weekday and the same leap status. */
export function nextRepeat(y: number): number {
  const wd = weekday({ y, m: 1, d: 1 });
  for (let z = y + 1; z < y + 60; z++) if (isLeap(z) === isLeap(y) && weekday({ y: z, m: 1, d: 1 }) === wd) return z;
  throw new Error('no repeat within 60 years');
}

export const dateText = ({ y, m, d }: Ymd) => `${d} ${MONTHS[m - 1]} ${y}`;
