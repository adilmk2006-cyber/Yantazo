/**
 * Colour arithmetic for the style tests (nothing here is in the game's
 * bundle): WCAG contrast, and how far apart two colours look, also to someone
 * with a colour-vision deficiency.
 */
export type Rgb = readonly [number, number, number];
export type Vision = 'usual' | 'protan' | 'deutan' | 'tritan';

export function rgb(hex: string): Rgb {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) throw new Error(`Not a #rrggbb colour: ${hex}`);
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

const dot = (a: Rgb, b: Rgb) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const each = (a: Rgb, f: (v: number, i: number) => number): Rgb => [f(a[0], 0), f(a[1], 1), f(a[2], 2)];

/** `share` of `a` in `b`, as CSS `color-mix(in srgb, a share%, b)` does it. */
export const mix = (a: Rgb, share: number, b: Rgb): Rgb => each(a, (v, i) => v * share + b[i] * (1 - share));

const linear = (c: Rgb): Rgb =>
  each(c, (v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });

export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [a, b].map((c) => dot(linear(c), [0.2126, 0.7152, 0.0722]));
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Machado, Oliveira and Fernandes (2009), complete deficiency, on linear RGB. */
const SEEN: Record<Exclude<Vision, 'usual'>, readonly [Rgb, Rgb, Rgb]> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

function oklab(c: Rgb): Rgb {
  const lms: Rgb = [dot(c, [0.4122214708, 0.5363325363, 0.0514459929]), dot(c, [0.2119034982, 0.6806995451, 0.1073969566]), dot(c, [0.0883024619, 0.2817188376, 0.6299787005])];
  const r = each(lms, (v) => Math.cbrt(Math.max(0, v)));
  return [dot(r, [0.2104542553, 0.793617785, -0.0040720468]), dot(r, [1.9779984951, -2.428592205, 0.4505937099]), dot(r, [0.0259040371, 0.7827717662, -0.808675766])];
}

/** Distance in OKLab between two colours as seen with this vision (black to white is 1; under about 0.02 they look the same). */
export function apart(a: Rgb, b: Rgb, vision: Vision): number {
  const [x, y] = [a, b].map((c) => {
    const l = linear(c);
    if (vision === 'usual') return oklab(l);
    const m = SEEN[vision];
    return oklab(each([dot(m[0], l), dot(m[1], l), dot(m[2], l)], (v) => Math.min(1, Math.max(0, v))));
  });
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** The custom properties set by the rule with exactly this selector (comments removed). */
export function declared(sheet: string, selector: string): Record<string, string> {
  const css = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
  const at = `\n${css}`.indexOf(`\n${selector} {`);
  if (at < 0) throw new Error(`No rule ${selector}`);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('\n}', at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
