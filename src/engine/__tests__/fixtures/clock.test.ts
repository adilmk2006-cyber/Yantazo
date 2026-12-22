/**
 * Hand-checked fixtures for W15 clocks. The working for each is in the
 * comments; the tests check the exact answers, the formatting, and that the
 * formulas and the tick-by-tick simulations agree everywhere.
 */
import { describe, expect, it } from 'vitest';
import { clock24, dial, elevenths, handAngle, mirror, nextAngle, simulateAgree, simulateAngle, simulateFlight, simulateGain, simulateMirror, simulateNextAngle } from '../../curios/clock';

describe('the angle between the hands', () => {
  it('3:40 is 130°: the minute hand at 240°, the hour hand at 3 × 30 + 40 × ½ = 110°', () => {
    expect(handAngle(3 * 60 + 40)).toBe(130);
  });
  it('6:05 is 152.5°: 30° against 182.5°', () => {
    expect(handAngle(6 * 60 + 5)).toBe(152.5);
  });
  it('9:00 is 90°, 12:00 is 0°, 6:00 is 180°', () => {
    expect([handAngle(540), handAngle(0), handAngle(360)]).toEqual([90, 0, 180]);
  });
  it('the formula and the minute-by-minute simulation agree at every minute of the dial', () => {
    for (let t = 0; t < 720; t++) expect(simulateAngle(t), dial(t)).toBe(handAngle(t));
  });
});

describe('when the hands next meet or make an angle', () => {
  it('after 3:00 they overlap at 16 4/11 minutes past 3 (the hour hand is 90° ahead; 90 ÷ 5½ = 16 4/11)', () => {
    expect(elevenths(nextAngle(180, 0))).toBe('16 4/11 minutes past 3');
  });
  it('after 11:00 they are opposite at 27 3/11 minutes past 11 (the minute hand must gain 150°: 150 ÷ 5½)', () => {
    expect(elevenths(nextAngle(660, 180))).toBe('27 3/11 minutes past 11');
  });
  it('after 3:00 (already a right angle) the next right angle is 32 8/11 minutes past 3 (gain 180°)', () => {
    expect(elevenths(nextAngle(180, 90))).toBe('32 8/11 minutes past 3');
  });
  it('the hands overlap 11 times in 12 hours, every 65 5/11 minutes', () => {
    const times: number[] = [];
    let t = 0;
    while (true) {
      const u = nextAngle(t, 0);
      if (u > 11 * 720) break;
      times.push(u);
      t = Math.ceil(u / 11);
      if (u === 11 * 720) break;
    }
    expect(times).toHaveLength(11);
    expect(times.slice(1).map((u, i) => u - times[i])).toEqual(new Array(10).fill(720));
  });
  it('the formula and the tick simulation agree for every hour and angle used', () => {
    for (let h = 1; h <= 11; h++) for (const a of [0, 30, 60, 90, 120, 150, 180]) expect(simulateNextAngle(60 * h, a), `${h} o'clock, ${a}°`).toBe(nextAngle(60 * h, a));
  });
});

describe('mirrors', () => {
  it('2:35 in a mirror is really 9:25, and 11:46 is really 12:14 (12:00 minus the shown time)', () => {
    expect(dial(mirror(2 * 60 + 35))).toBe('9:25');
    expect(dial(mirror(11 * 60 + 46))).toBe('12:14');
  });
  it('reflecting the hands, minute by minute, gives the same for every time', () => {
    for (let t = 0; t < 720; t++) expect(simulateMirror(t)).toBe(mirror(t));
  });
});

describe('drifting clocks and flights', () => {
  it('a clock gaining 6 minutes an hour from 12:00 shows 20:48 at 20:00 (8 × 6 = 48)', () => {
    expect(clock24(simulateGain(12 * 60, 6, 8 * 60))).toBe('20:48');
  });
  it('gaining 10 minutes an hour, it is right again after 720 ÷ 10 = 72 hours', () => {
    expect(simulateAgree(10, 0)).toBe(72);
  });
  it('one gaining 2 and one losing 3 agree again after 720 ÷ 5 = 144 hours', () => {
    expect(simulateAgree(2, -3)).toBe(144);
  });
  it('07:00 + 11 h 05, 5 hours behind: 13:05 the same day; 22:40 + 7 h 35, 5 hours ahead: 11:15 the next day', () => {
    expect(simulateFlight(7 * 60, 11 * 60 + 5, -5)).toEqual({ time: 13 * 60 + 5, days: 0 });
    expect(simulateFlight(22 * 60 + 40, 7 * 60 + 35, 5)).toEqual({ time: 11 * 60 + 15, days: 1 });
  });
});

describe('formatting', () => {
  it('times read naturally', () => {
    expect([dial(0), dial(65), clock24(0), clock24(1439), elevenths(720), elevenths(11 * 60)]).toEqual(['12:00', '1:05', '00:00', '23:59', '5 5/11 minutes past 1', '1 o’clock']);
  });
});
