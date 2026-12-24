/** The symbols of the code-cracking game (10.4): each has its own outline on a 24 × 24 square, so they never differ by colour alone. None is a plain circle, because the feedback is drawn with circles. */
export const CODE_SYMBOLS: Record<string, string> = {
  square: 'M4 4h16v16H4Z',
  triangle: 'M12 3L22 20H2Z',
  star: 'M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8l-6.3 3.6 1.5-7.1L1.8 9.4 9 8.6Z',
  moon: 'M17 3a9.6 9.6 0 1 0 4 14.5A9 9 0 0 1 17 3Z',
  heart: 'M12 21C5 15.5 2 12 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 4-3 7.5-10 13Z',
  plus: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  diamond: 'M12 2L20 12 12 22 4 12Z',
  drop: 'M12 2C8 8 5 11 5 15a7 7 0 0 0 14 0c0-4-3-7-7-13Z',
  bolt: 'M14 2L4 14h6l-2 8 11-13h-7Z',
  arrow: 'M12 2l9 10h-5v10H8V12H3Z',
  hourglass: 'M4 3h16L14 12l6 9H4l6-9Z',
  crown: 'M3 20V6l5 5 4-8 4 8 5-5v14Z',
};
export const CODE_SYMBOL_NAMES = Object.keys(CODE_SYMBOLS);
