/**
 * W15 — clock arithmetic. Times on a 12-hour dial are minutes after 12:00
 * (0 ≤ t < 720), times of day are minutes after midnight. Answers are exact
 * (thirds of a degree never occur: angles are halves of degrees, hand
 * meetings happen at elevenths of a minute).
 *
 * The `simulate…` functions are the independent check: they step the hands
 * (or the drifting clocks) forward tick by tick instead of solving.
 */

export const pad = (n: number) => String(n).padStart(2, '0');

/** "3:05" on a 12-hour dial (t in whole minutes after 12:00). */
export function dial(t: number): string {
  const tt = ((t % 720) + 720) % 720;
  const h = Math.floor(tt / 60);
  return `${h === 0 ? 12 : h}:${pad(tt % 60)}`;
}

/** "22:40" (minutes after midnight). */
export const clock24 = (t: number) => `${pad(Math.floor((((t % 1440) + 1440) % 1440) / 60))}:${pad((((t % 1440) + 1440) % 1440) % 60)}`;

/** The smaller angle between the hands at t minutes after 12:00, in degrees (a multiple of ½). */
export function handAngle(t: number): number {
  const minute = 6 * (t % 60);
  const hour = 0.5 * (t % 720);
  const d = Math.abs(minute - hour) % 360;
  return Math.min(d, 360 - d);
}

/**
 * The first time strictly after t0 (whole minutes after 12:00) when the
 * hands are `angle` degrees apart, as elevenths of a minute after 12:00.
 * The minute hand gains 5½° a minute on the hour hand, so the gap is
 * 5½·t: it equals the angle (or 360 minus it) at t = (2·angle + 720k)/11.
 */
export function nextAngle(t0: number, angle: number): number {
  const targets: number[] = [];
  for (let k = 0; k < 13; k++) {
    targets.push(2 * angle + 720 * k);
    if (angle !== 0 && angle !== 180) targets.push(720 - 2 * angle + 720 * k);
  }
  const after = targets.filter((x) => x > 11 * t0).sort((a, b) => a - b);
  return after[0];
}

/** The last time at or before t0 (whole minutes after 12:00) when the hands are `angle` apart, in elevenths. */
export function previousAngle(t0: number, angle: number): number {
  const targets: number[] = [];
  for (let k = -2; k < 13; k++) {
    targets.push(2 * angle + 720 * k);
    if (angle !== 0 && angle !== 180) targets.push(720 - 2 * angle + 720 * k);
  }
  return Math.max(...targets.filter((x) => x <= 11 * t0));
}

/** A number of elevenths as a mixed number: 180 → "16 4/11". */
export function mixedElevenths(u: number): string {
  return `${Math.floor(u / 11)}${u % 11 ? ` ${u % 11}/11` : ''}`;
}

/** Elevenths of a minute after 12:00 → "16 4/11 minutes past 3" (or "16 minutes past 3"). */
export function elevenths(u: number): string {
  const whole = Math.floor(u / 11);
  const rest = u % 11;
  const h = Math.floor(whole / 60) % 12;
  const m = whole % 60;
  const hourName = h === 0 ? 12 : h;
  if (m === 0 && rest === 0) return `${hourName} o’clock`;
  return `${m}${rest ? ` ${rest}/11` : ''} minute${m === 1 && !rest ? '' : 's'} past ${hourName}`;
}

/** What a mirror shows a clock at t as, and the other way round: the hands reflected about the 12–6 line. */
export const mirror = (t: number) => (720 - (t % 720)) % 720;

// ---------- the independent checks ----------

/** The angle at t, by moving both hands a minute at a time from 12:00 (in half-degree units). */
export function simulateAngle(t: number): number {
  let minute = 0;
  let hour = 0;
  for (let k = 0; k < t % 720; k++) {
    minute = (minute + 12) % 720; // 6° a minute, in half degrees
    hour = (hour + 1) % 720; // ½° a minute
  }
  const d = Math.abs(minute - hour);
  return Math.min(d, 720 - d) / 2;
}

/**
 * The first tick after t0 when the hands are `angle` apart, stepping in
 * elevenths of a minute (the minute hand moves 12 units of 1/22° a tick,
 * the hour hand 1 unit; a full turn is 7,920 units).
 */
export function simulateNextAngle(t0: number, angle: number): number {
  const want = Math.round(angle * 22);
  for (let tick = 11 * t0 + 1; tick < 11 * (t0 + 1440); tick++) {
    const minute = (12 * tick) % 7920;
    const hour = tick % 7920;
    const d = Math.abs(minute - hour);
    if (Math.min(d, 7920 - d) === want) return tick;
  }
  throw new Error('no such time within a day');
}

/** The real time behind a mirror image, by trying every minute of the dial and reflecting its hands. */
export function simulateMirror(shown: number): number {
  const handsOf = (t: number) => [(6 * (t % 60)) % 360, (0.5 * t) % 360];
  const [sm, sh] = handsOf(shown);
  for (let t = 0; t < 720; t++) {
    const [m, h] = handsOf(t);
    if ((360 - m) % 360 === sm && (360 - h) % 360 === sh) return t;
  }
  throw new Error('no real time');
}

/** What a clock gaining `gain` minutes an hour shows after `minutes` real minutes, stepping a minute at a time (in sixtieths). */
export function simulateGain(start: number, gain: number, minutes: number): number {
  let shown = start * 60;
  for (let k = 0; k < minutes; k++) shown += 60 + gain;
  return Math.floor(shown / 60);
}

/** Hours until two clocks drifting `a` and `b` minutes an hour (gain positive) next show the same time, hour by hour. */
export function simulateAgree(a: number, b: number): number {
  let gap = 0;
  for (let h = 1; h < 100000; h++) {
    gap += a - b;
    if (gap % 720 === 0) return h;
  }
  throw new Error('they never agree');
}

/** Local arrival time (minutes after midnight, and days later), stepping the flight a minute at a time. */
export function simulateFlight(departLocal: number, flight: number, zoneHours: number): { time: number; days: number } {
  let t = departLocal;
  for (let k = 0; k < flight; k++) t++;
  t += zoneHours * 60;
  const days = Math.floor(t / 1440);
  return { time: ((t % 1440) + 1440) % 1440, days };
}
