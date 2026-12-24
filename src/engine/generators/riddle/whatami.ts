/**
 * "What am I?" riddles (v2) built from the attribute table in
 * `content/things.ts` (282 everyday things).
 *
 * Three kinds of clue: the kind of thing ("I am a musical instrument."), an
 * attribute value of that kind ("You blow into me."), and a pun ("I have
 * teeth but never bite."). A clue is only given when it is plainly true of
 * the answer. Uniqueness is proved over the whole table: every other thing
 * must plainly fail at least one clue — a thing that might arguably fit a
 * clue counts as fitting it. Attribute clues are only meaningful within their
 * kind, so a riddle with an attribute clue always carries the kind clue too.
 * Clue sets are trimmed until every clue is needed.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle } from '../../types';
import type { Thing, ThingKind } from '../../content/things';
import { KIND_CLUES, PUNS, THINGS, VALUE_CLUES, plainValues, valuesIn, valuesOf } from '../../content/things';
import { capitalize, reject } from '../../util';
import { variant, wording } from '../../wording';

export type Clue = { type: 'kind'; kind: ThingKind } | { type: 'attr'; kind: ThingKind; attr: string; value: string } | { type: 'pun'; pun: string };
type Mode = 'pun' | 'mixed' | 'attr';

const KIND_LABEL: Record<Exclude<ThingKind, 'misc'>, string> = {
  animal: 'an animal',
  produce: 'a fruit, vegetable or nut',
  food: 'a food or drink',
  vehicle: 'a vehicle',
  instrument: 'a musical instrument',
  wear: 'something people wear',
  kitchen: 'kitchenware',
  furnish: 'a furnishing',
  bathroom: 'a bathroom thing',
  building: 'part of a building',
  tool: 'a tool',
  school: 'school or office equipment',
  device: 'an electrical gadget',
  toy: 'a toy or game',
  nature: 'part of nature',
};

const BY_ID = new Map(THINGS.map((t) => [t.id, t]));
export const clueKey = (c: Clue) => (c.type === 'kind' ? `kind:${c.kind}` : c.type === 'attr' ? `attr:${c.kind}.${c.attr}=${c.value}` : `pun:${c.pun}`);

/** Might the clue be true of this thing (plainly or arguably)? */
export function fits(t: Thing, c: Clue): boolean {
  if (c.type === 'kind') return t.kind === c.kind || t.also.includes(c.kind);
  if (c.type === 'attr') {
    const vals = t.kind === c.kind ? valuesOf(t, c.attr) : t.also.includes(c.kind) ? valuesIn(t.alsoAttrs[c.kind]?.[c.attr]) : [];
    return vals.includes(c.value) || vals.includes('?');
  }
  const p = PUNS[c.pun];
  return p.has.includes(t.id) || (p.might ?? []).includes(t.id);
}

/** Is the clue plainly true of this thing? */
export function plainly(t: Thing, c: Clue): boolean {
  if (c.type === 'kind') return t.kind === c.kind;
  if (c.type === 'attr') return t.kind === c.kind && plainValues(t, c.attr).includes(c.value);
  return PUNS[c.pun].has.includes(t.id);
}

export const matching = (clues: Clue[]) => THINGS.filter((t) => clues.every((c) => fits(t, c)));

function cluesFor(t: Thing): { kind: Clue | null; attrs: Clue[]; puns: Clue[] } {
  const kind: Clue | null = t.kind === 'misc' ? null : { type: 'kind', kind: t.kind };
  const attrs: Clue[] = [];
  if (t.kind !== 'misc')
    for (const attr of Object.keys(VALUE_CLUES[t.kind]))
      for (const value of plainValues(t, attr)) if (VALUE_CLUES[t.kind][attr][value]?.length) attrs.push({ type: 'attr', kind: t.kind, attr, value });
  const puns: Clue[] = Object.keys(PUNS)
    .filter((k) => PUNS[k].has.includes(t.id))
    .map((pun) => ({ type: 'pun', pun }));
  return { kind, attrs, puns };
}

function sentenceOptions(c: Clue): string[] {
  if (c.type === 'kind') return KIND_CLUES[c.kind as Exclude<ThingKind, 'misc'>];
  if (c.type === 'attr') return VALUE_CLUES[c.kind][c.attr][c.value];
  return PUNS[c.pun].clues;
}

const wordRe = (w: string) => new RegExp(`\\b${w.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}s?\\b`, 'i');
const mentions = (text: string, t: Thing) => t.accepted.some((a) => wordRe(a).test(text));

const SIZE: Record<number, Record<Mode, [number, number]>> = {
  1: { pun: [1, 2], mixed: [2, 3], attr: [2, 3] },
  2: { pun: [2, 3], mixed: [3, 4], attr: [3, 3] },
  3: { pun: [2, 3], mixed: [3, 4], attr: [3, 4] },
  4: { pun: [3, 4], mixed: [4, 5], attr: [4, 5] },
};
/** At higher tiers an attribute clue must be shared by at least this many things of the kind, so no single clue gives the answer away. */
const MIN_SHARE: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 3 };

/** Attribute clues a tier may use for a thing: at higher tiers, only those shared by several things of its kind. */
function usableAttrs(t: Thing, difficulty: number): Clue[] {
  const c = cluesFor(t);
  return c.kind ? c.attrs.filter((a) => matching([c.kind!, a]).length >= MIN_SHARE[difficulty]) : [];
}

/** Things each tier and mode can single out at all (with every clue it may use); worked out once per tier. */
const SOLVABLE = new Map<string, Thing[]>();
function solvable(difficulty: number, mode: Mode): Thing[] {
  const key = `${difficulty}|${mode}`;
  let list = SOLVABLE.get(key);
  if (!list) {
    list = THINGS.filter((t) => {
      const c = cluesFor(t);
      if (mode === 'pun') return c.puns.length > 0 && matching(c.puns).length === 1;
      const attrs = usableAttrs(t, difficulty);
      if (mode === 'mixed') return !!c.kind && c.puns.length > 0 && matching([c.kind, ...c.puns, ...attrs]).length === 1;
      return !!c.kind && attrs.length > 0 && matching([c.kind, ...attrs]).length === 1;
    });
    SOLVABLE.set(key, list);
  }
  return list;
}

/** Builds a clue set for one answer, or says why it could not. Every clue in the result is needed. */
function buildClues(thing: Thing, mode: Mode, difficulty: number, rng: { next(): number; pick<T>(x: readonly T[]): T; shuffle<T>(x: readonly T[]): T[] }): Clue[] | string {
  const avail = cluesFor(thing);
  // Start from the kind (and a pun in mixed mode), then add clues that rule things out.
  const clues: Clue[] = mode === 'pun' ? [] : [avail.kind!];
  if (mode === 'mixed') clues.push(rng.pick(avail.puns));
  const pickable = mode === 'pun' ? avail.puns : usableAttrs(thing, difficulty);
  // At higher tiers, broad clues tend to come first (with some randomness), so the answer emerges from a combination.
  const within = (c: Clue) => (avail.kind ? matching([avail.kind, c]).length : 1);
  const keyed = pickable.map((c) => ({ c, k: difficulty >= 3 ? within(c) * (0.5 + rng.next()) : rng.next() }));
  const extra = keyed.sort((a, b) => b.k - a.k).map((x) => x.c);
  let left = matching(clues);
  for (const c of extra) {
    if (left.length === 1) break;
    const next = left.filter((t) => fits(t, c));
    if (next.length < left.length) {
      clues.push(c);
      left = next;
    }
  }
  if (left.length !== 1 || left[0].id !== thing.id) return 'no unique clue set';
  // Trim: drop any clue (never the kind, nor the only pun in mixed mode) that is not needed.
  for (const c of rng.shuffle(clues.slice())) {
    if (c.type === 'kind' || (c.type === 'pun' && mode === 'mixed' && clues.filter((x) => x.type === 'pun').length === 1)) continue;
    if (matching(clues.filter((x) => x !== c)).length === 1) clues.splice(clues.indexOf(c), 1);
  }
  const [lo, hi] = SIZE[difficulty][mode];
  if (clues.length < lo || clues.length > hi) return `clue count ${clues.length} outside ${lo}–${hi}`;
  if (difficulty >= 3 && mode === 'attr' && clues.filter((c) => c.type === 'attr').length < 2) return 'too few attribute clues';
  return clues;
}

interface WaiHidden {
  thing: string;
  clues: Clue[];
  mode: Mode;
  [k: string]: unknown;
}

export const riddleWhatAmI: GeneratorDef = {
  id: 'riddle.whatami',
  category: 'riddle',
  // v2: a 282-thing attribute table (kinds, attributes, puns), uniqueness proved over the whole table, every clue needed.
  version: 2,
  family: '“What am I?” riddles',
  description: 'Riddles assembled from an attribute table of everyday things and checked for a unique answer.',
  weight: 1.1,
  candidates: 8,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const roll = rng.next();
    const mode: Mode = difficulty === 1 ? (roll < 0.5 ? 'pun' : 'attr') : difficulty === 2 ? (roll < 0.25 ? 'pun' : roll < 0.55 ? 'mixed' : 'attr') : roll < 0.3 ? 'mixed' : 'attr';
    const pool = solvable(difficulty, mode);
    if (!pool.length) reject(`nothing solvable in ${mode} mode`);
    // Several tries inside one generation: a fresh answer and a fresh clue order each time.
    let found: { thing: Thing; clues: Clue[] } | null = null;
    let failure = 'no unique clue set';
    for (let attempt = 0; attempt < 12 && !found; attempt++) {
      const t = rng.pick(pool);
      const result = buildClues(t, mode, difficulty, rng);
      if (typeof result === 'string') failure = result;
      else found = { thing: t, clues: result };
    }
    if (!found) reject(failure);
    const { thing, clues } = found;

    // Order: the kind first; then the rest, most widely shared first, so the riddle narrows as it is read.
    const share = (c: Clue) => THINGS.filter((t) => fits(t, c)).length;
    const ordered = [...clues.filter((c) => c.type === 'kind'), ...clues.filter((c) => c.type !== 'kind').sort((a, b) => share(b) - share(a) || clueKey(a).localeCompare(clueKey(b)))];
    const lines = ordered.map((c) => rng.pick(sentenceOptions(c)));
    const framing = variant(w, ['What am I?', 'What could I be?', 'Name me.', 'What am I called?']);
    const text = `${lines.join(' ')} ${framing}`;
    if (mentions(text, thing)) reject('riddle names its answer');

    // How many things remain after each clue — the deduction trace.
    const remaining = ordered.map((_, i) => matching(ordered.slice(0, i + 1)).length);

    // Options: near misses fail exactly one clue; then others of the same kind; then anything.
    const others = THINGS.filter((t) => t.id !== thing.id);
    const failing = (t: Thing) => ordered.filter((c) => !fits(t, c));
    const near = rng.shuffle(others.filter((t) => failing(t).length === 1));
    const sameKind = rng.shuffle(others.filter((t) => t.kind === thing.kind && failing(t).length > 1));
    const rest = rng.shuffle(others.filter((t) => t.kind !== thing.kind && failing(t).length > 1));
    const picks: Thing[] = [];
    for (const t of [...near, ...sameKind, ...rest]) if (picks.length < 3 && !picks.some((p) => p.name === t.name) && t.name !== thing.name) picks.push(t);
    const lineOf = (c: Clue) => lines[ordered.indexOf(c)];
    const reasonFor = (t: Thing) => {
      const f = failing(t);
      const plainRest = ordered.filter((c) => !f.includes(c)).every((c) => plainly(t, c));
      return `“${lineOf(f[0]).replace(/\.$/, '')}” rules out ${t.name}.${f.length === 1 && plainRest ? ' It fits every other clue.' : ''}`;
    };
    const built = buildChoices(
      { key: thing.id, text: capitalize(thing.name) },
      picks.map((t) => ({ key: t.id, text: capitalize(t.name), reason: reasonFor(t) })),
      rng,
    );

    const kind = thing.kind === 'misc' ? null : thing.kind;
    const why = (c: Clue) =>
      c.type === 'kind' ? `${thing.name} is ${KIND_LABEL[c.kind as Exclude<ThingKind, 'misc'>]}` : c.type === 'pun' ? `${thing.name} has ${PUNS[c.pun].hint}` : `true of ${thing.name}`;
    const last = ordered[ordered.length - 1];
    const middle = ordered.filter((c) => c.type !== 'kind' && c !== last);
    const narrowest = middle.length ? middle.reduce((a, b) => (share(b) < share(a) ? b : a)) : null;
    const beforeLast = matching(ordered.slice(0, -1)).length;
    const hints: [string, string, string] = [
      mode === 'pun'
        ? 'Every clue is a pun: read each body word or human habit in an unexpected, literal sense.'
        : `Start from the kind of thing: ${KIND_LABEL[kind as Exclude<ThingKind, 'misc'>]}. Then let each clue rule some of them out.`,
      narrowest
        ? `On its own, “${lineOf(narrowest).replace(/\.$/, '')}” fits only ${share(narrowest)} of the ${THINGS.length} things in the riddle library. List a few that fit it.`
        : `List a few things that fit “${lineOf(last).replace(/\.$/, '')}”.`,
      `Before the last clue there are still ${beforeLast} possibilities; “${lineOf(last).replace(/\.$/, '')}” leaves exactly one.`,
    ];
    if (hints.some((h) => mentions(h, thing))) reject('hint names the answer');
    const near2 = near.slice(0, 2);

    return {
      title: variant(w, ['What am I?', 'Name the thing', 'Guess the object', 'Riddle me this']),
      prompt: variant(w, ['Read the riddle and name the thing it describes.', 'Every clue is true of just one thing. What is it?', 'Work out what is speaking.']),
      display: { blocks: [{ type: 'text', text, tone: 'quote' }] },
      interaction: { type: 'text', placeholder: 'One or two words', fallback: built.choices },
      answer: { type: 'text', canonical: thing.accepted[0], accepted: thing.accepted, fallbackCorrect: built.correctId },
      hints,
      explanation: {
        answer: `${capitalize(thing.name)} (${thing.accepted[0]}).`,
        rule: `Every clue is plainly true of ${thing.name}, and no other thing in the riddle library (${THINGS.length} everyday things) fits them all.`,
        steps: [
          ...ordered.map(
            (c, i) =>
              `“${lineOf(c).replace(/\.$/, '')}” — ${why(c)}. ${i === 0 ? 'On its own this fits' : 'With the clues before it, this leaves'} ${remaining[i]} thing${remaining[i] === 1 ? '' : 's'}.`,
          ),
          ...(near2.length ? [`Close but wrong: ${near2.map((t) => `${t.name} (ruled out by “${lineOf(failing(t)[0]).replace(/\.$/, '')}”)`).join('; ')}.`] : []),
        ],
        alternatives: built.alternatives,
        skills: mode === 'pun' ? ['verbal reasoning', 'lateral thinking'] : ['verbal reasoning', 'deduction'],
      },
      metrics: { rules: ordered.length, steps: ordered.length, choices: 4 },
      fingerprint: {
        structure: `wai|${mode}|${kind ?? 'misc'}|${ordered.length}`,
        features: [`mode:${mode}`, `kind:${thing.kind}`, `thing:${thing.id}`, ...ordered.map(clueKey)],
        detail: `${thing.id}|${ordered.map(clueKey).sort().join(',')}`,
      },
      hidden: { thing: thing.id, clues: ordered, mode } satisfies WaiHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as WaiHidden;
    const t = BY_ID.get(h.thing);
    if (!t) return ['unknown thing'];
    const problems: string[] = [];
    const m = matching(h.clues);
    if (m.length !== 1 || m[0].id !== t.id) problems.push(`clues fit ${m.length} things`);
    if (!h.clues.every((c) => plainly(t, c))) problems.push('a clue is not plainly true of the answer');
    if (h.clues.some((c) => c.type === 'attr') && !h.clues.some((c) => c.type === 'kind')) problems.push('attribute clue without its kind');
    for (const c of h.clues) {
      if (c.type === 'kind') continue;
      if (matching(h.clues.filter((x) => x !== c)).length === 1 && !(c.type === 'pun' && h.mode === 'mixed' && h.clues.filter((x) => x.type === 'pun').length === 1))
        problems.push(`${clueKey(c)} is not needed`);
    }
    if (p.answer.type !== 'text' || p.answer.canonical !== t.accepted[0]) problems.push('answer mismatch');
    return problems;
  },
};
