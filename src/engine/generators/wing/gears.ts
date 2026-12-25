/**
 * W21 — gears and belts (Curiosity Wing, Curios).
 *
 * Tier 1: a chain of three or four meshing gears — which way does the last
 * turn? Tier 2: chains with open and crossed belts — direction, or speed (in-
 * between gears do not change the speed). Tier 3: gears sharing an axle —
 * speed of the last gear, or which gear turns fastest. Tier 4: loops — does
 * the mechanism jam (an odd number of reversing links round a loop), and if
 * not, which way does the last gear turn?
 *
 * Answers by spreading the motion along the links (`curios/gears.ts`);
 * `verify()` re-derives with a union–find (`curios/gearsCheck.ts`).
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { GearsVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Link, LinkKind, Mechanism } from '../../curios/gears';
import { dirWord, layout, reverses, speedText, spin } from '../../curios/gears';
import { checkSpin } from '../../curios/gearsCheck';
import type { Frac } from '../../chance/frac';
import { div, eq, frac, mul } from '../../chance/frac';

type Question = 'direction' | 'speed' | 'fastest' | 'jam';
const TEETH = [8, 10, 12, 15, 16, 18, 20, 24, 30, 36];
const NAMES = 'ABCDEFGH';
const LINKWORD: Record<LinkKind, string> = { mesh: 'meshes with', open: 'is joined by an open belt to', crossed: 'is joined by a crossed belt to', axle: 'is fixed on the same axle as' };

function build(rng: Rng, n: number, kinds: LinkKind[], axles: number, loop: boolean, branch = false): Mechanism {
  const gears = Array.from({ length: n }, (_, i) => ({ name: NAMES[i], teeth: rng.pick(TEETH) }));
  const links: Link[] = [];
  let axleLeft = axles;
  for (let i = 1; i < n; i++) {
    const prevAxle = links.some((l) => l.kind === 'axle' && l.b === i - 1);
    const kind: LinkKind = axleLeft > 0 && !prevAxle && i < n - 1 && rng.chance(0.5) ? 'axle' : rng.pick(kinds);
    if (kind === 'axle') {
      axleLeft--;
      // a different size on the same axle, or there is nothing to learn
      while (gears[i].teeth === gears[i - 1].teeth) gears[i].teeth = rng.pick(TEETH);
    }
    // a branch: hang this gear off an earlier one instead (never off an axle pair's far side)
    const from = branch && kind !== 'axle' && i >= 2 && rng.chance(0.4) ? rng.int(0, i - 2) : i - 1;
    links.push({ a: from, b: i, kind });
  }
  if (loop && n >= 3) {
    // close a loop to the last gear from one two or three places back
    const j = n - 1 - rng.pick([2, 3].filter((d) => n - 1 - d >= 0));
    links.push({ a: j, b: n - 1, kind: rng.pick(['mesh', 'mesh', 'open', 'crossed'] as LinkKind[]) });
  }
  return { gears, links };
}

interface GearsHidden {
  question: Question;
  m: Mechanism;
  rpm: number;
  target: number;
  [k: string]: unknown;
}

export const wingGears: GeneratorDef = {
  id: 'wing.gears',
  category: 'curios',
  // v2: "there is 1, an odd number" was "there are 1".
  version: 2,
  family: 'Gears and belts',
  description: 'Which way does the last gear turn, how fast — and does the whole thing jam?',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const question: Question =
      difficulty === 1
        ? 'direction'
        : difficulty === 2
          ? rng.pick(['direction', 'speed'])
          : difficulty === 3
            ? rng.pick(['speed', 'speed', 'fastest', 'direction'])
            : rng.pick(['jam', 'jam', 'speed']);
    const n = difficulty === 1 ? rng.int(3, 5) : difficulty === 2 ? rng.int(4, 5) : rng.int(4, 6);
    const kinds: LinkKind[] = difficulty === 1 ? ['mesh'] : ['mesh', 'mesh', 'open', 'crossed'];
    const axles = difficulty >= 3 && question !== 'jam' ? rng.int(1, 2) : difficulty === 4 ? rng.int(0, 1) : 0;
    let m: Mechanism | null = null;
    let pos = null;
    for (let t = 0; t < 30 && !pos; t++) {
      m = build(rng, n, kinds, axles, question === 'jam', question === 'direction');
      pos = layout(rng, m);
    }
    if (!m || !pos) reject('no layout fits');
    const RPMS = [12, 20, 24, 30, 36, 40, 45, 48, 60, 72, 90, 120];
    // the gear asked about: the last one, or (for direction) any gear but A
    const last = question === 'direction' ? rng.pick(m.gears.map((_, i) => i).filter((i) => i >= Math.max(1, n - 3))) : m.gears.length - 1;
    // pick a starting speed that makes the asked gear's speed a whole number
    const unit = spin(m, 1);
    const fits = RPMS.filter((r) => !unit.speed[last] || (r * unit.speed[last]!.n) % unit.speed[last]!.d === 0);
    const rpm = rng.pick(fits.length ? fits : RPMS);
    const sp = spin(m, rpm);
    if (question !== 'jam' && sp.jam) reject('jams');
    const title = variant(w, ['Gear train', 'Turning wheels', 'Cogs and belts']);
    const what = variant(w, ['a clock-maker’s workbench', 'a toy factory’s machine', 'the inside of a music box']);
    const visual: GearsVisual = { kind: 'gears', gears: m.gears.map((g, i) => ({ ...g, ...pos![i] })), links: m.links, turns: m.gears.map((_, i) => (i === 0 ? 'cw' : null)) };
    const linkLines = m.links.map((l) => `${m!.gears[l.a].name} ${LINKWORD[l.kind]} ${m!.gears[l.b].name}.`);
    const rules = {
      type: 'list' as const,
      title: 'How it is joined',
      items: [...linkLines, `Gear A turns clockwise${question === 'speed' || question === 'fastest' ? ` at ${rpm} turns a minute` : ''}.`],
    };
    const display = { blocks: [{ type: 'visual' as const, visual }, rules] };
    const skills = ['spatial visualisation', 'numerical reasoning', 'deduction'] as Skill[];
    const hidden: GearsHidden = { question, m, rpm, target: last };
    const count = (k: LinkKind) => m!.links.filter((l) => l.kind === k).length;
    const fp = (extra: string) => ({
      structure: `gears|${question}|n${n}|m${count('mesh')}o${count('open')}x${count('crossed')}a${count('axle')}|${extra}`,
      features: [`teeth:${m!.gears.map((g) => g.teeth).join(',')}`],
      detail: JSON.stringify(m!.links),
    });
    const answerVisual = (speeds: boolean): GearsVisual => ({
      ...visual,
      turns: sp.jam ? m!.gears.map(() => 'jam') : sp.speed.map((v) => (v ? (v.n > 0 ? 'cw' : 'acw') : null)),
      speeds: speeds && !sp.jam ? sp.speed.map((v) => (v ? `${speedText(v)} a minute` : null)) : undefined,
    });
    // the path of links from A to the last gear (first time each gear is reached)
    const pathSteps = (): string[] => {
      const out: string[] = [];
      const seen = new Set([0]);
      const queue = [0];
      for (let h = 0; h < queue.length; h++) {
        const g = queue[h];
        for (const l of m!.links) {
          if (l.a !== g && l.b !== g) continue;
          const to = l.a === g ? l.b : l.a;
          if (seen.has(to)) continue;
          seen.add(to);
          queue.push(to);
          const v = sp.speed[to]!;
          out.push(
            `${m!.gears[g].name} → ${m!.gears[to].name} (${l.kind === 'axle' ? 'same axle: same direction and speed' : l.kind === 'open' ? 'open belt: same direction' : l.kind === 'crossed' ? 'crossed belt: reversed' : 'meshing: reversed'}${l.kind === 'axle' ? '' : `, speed × ${m!.gears[g].teeth}/${m!.gears[to].teeth}`}): ${dirWord(v)}${question === 'speed' || question === 'fastest' ? `, ${speedText(v)} turns a minute` : ''}.`,
          );
        }
      }
      return out;
    };

    if (question === 'direction') {
      const v = sp.speed[last]!;
      const right = dirWord(v);
      // reversing links on the path from A to the asked gear (the mechanism is a tree here)
      const path: Link[] = [];
      for (let g = last; g !== 0; ) {
        const l = m.links.find((x) => x.b === g)!;
        path.unshift(l);
        g = l.a;
      }
      const flips = path.filter((l) => reverses(l.kind)).length;
      const opts = [
        { key: 'clockwise', text: 'Clockwise' },
        { key: 'anticlockwise', text: 'Anticlockwise' },
        { key: 'jam', text: 'Neither — it jams' },
      ];
      const built = buildChoices(
        opts.find((o) => o.key === right)!,
        opts
          .filter((o) => o.key !== right)
          .map((o) => ({
            ...o,
            reason:
              o.key === 'jam'
                ? 'Nothing closes a loop here, so every gear can turn: each one is reached from A along a single path.'
                : `Count the links that reverse the direction (meshing gears and crossed belts) between A and ${m!.gears[last].name}: there ${flips === 1 ? 'is' : 'are'} ${flips}, an ${flips % 2 ? 'odd' : 'even'} number, so ${m!.gears[last].name} turns ${right}.`,
          })),
        rng,
      );
      return {
        title,
        prompt: `On ${what}, gear A turns clockwise. Which way does gear ${m.gears[last].name} turn?`,
        display,
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Two meshing gears always turn opposite ways.',
          'An open belt keeps the direction; a crossed belt reverses it; gears on one axle turn together.',
          `Count the reversals between A and ${m.gears[last].name}.`,
        ],
        explanation: {
          answer: `${right.charAt(0).toUpperCase() + right.slice(1)}.`,
          rule: 'Meshing gears and crossed belts reverse the direction; open belts and shared axles keep it.',
          steps: [
            `The way from A to ${m.gears[last].name}: ${path.map((l) => `${m!.gears[l.a].name}–${m!.gears[l.b].name} (${l.kind === 'mesh' ? 'meshing: reversed' : l.kind === 'crossed' ? 'crossed belt: reversed' : l.kind === 'open' ? 'open belt: same' : 'axle: same'})`).join(', ')}.`,
            `${flips} reversal${flips === 1 ? '' : 's'}: ${flips % 2 ? 'odd, so the opposite of A' : 'even, so the same as A'}.`,
          ],
          alternatives: built.alternatives,
          skills,
          answerVisual: answerVisual(false),
        },
        metrics: { rules: m.links.length, steps: n, choices: 3 },
        fingerprint: fp(`${right}|f${flips}|${m.links.some((l) => l.a !== l.b - 1) ? 'branch' : 'chain'}|t${last}`),
        hidden,
      };
    }

    if (question === 'jam') {
      const jams = !!sp.jam;
      const v = sp.speed[last];
      const loop = m.links[m.links.length - 1];
      const loopGears = [m.gears[loop.a].name, m.gears[loop.b].name];
      const loopLinks = (() => {
        // the loop: path from loop.a to loop.b along the chain, plus the closing link
        const ls = m!.links.slice(Math.min(loop.a, loop.b), Math.max(loop.a, loop.b));
        return [...ls, loop];
      })();
      const rev = loopLinks.filter((l) => reverses(l.kind)).length;
      const opts = [
        { key: 'cw', text: `Everything turns; ${m.gears[last].name} turns clockwise` },
        { key: 'acw', text: `Everything turns; ${m.gears[last].name} turns anticlockwise` },
        { key: 'jam', text: 'It jams' },
      ];
      const rightKey = jams ? 'jam' : v!.n > 0 ? 'cw' : 'acw';
      const loopWhy = `The loop ${loopGears[0]} … ${loopGears[1]} back to ${loopGears[0]} has ${rev} link${rev === 1 ? '' : 's'} that reverse the direction (meshing or crossed belt)`;
      const built = buildChoices(
        opts.find((o) => o.key === rightKey)!,
        opts
          .filter((o) => o.key !== rightKey)
          .map((o) => ({
            ...o,
            reason:
              o.key === 'jam'
                ? `${loopWhy} — an even number, so the directions agree all the way round${sp.jam === null ? '' : ''}.`
                : jams
                  ? `${loopWhy} — an odd number, so ${loopGears[1]} would have to turn both ways at once: nothing can move.`
                  : `${m!.gears[last].name} turns ${dirWord(v!)}: count the reversing links from A.`,
          })),
        rng,
      );
      if (sp.jam && sp.jam.why === 'speed' && rev % 2 === 0) reject('jams only by speed — not the lesson here');
      return {
        title,
        prompt: `On ${what}, someone tries to turn gear A clockwise. What happens?`,
        display,
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Find the loop: a ring of gears and belts that comes back to where it started.',
          'Go round the loop counting the links that reverse the direction.',
          'An odd number of reversals round a loop means some gear would have to turn both ways.',
        ],
        explanation: {
          answer: jams ? 'It jams.' : `${opts.find((o) => o.key === rightKey)!.text}.`,
          rule: 'Round any loop, the number of reversing links (meshes and crossed belts) must be even, or the mechanism locks.',
          steps: [
            `The loop: ${loopLinks.map((l) => `${m!.gears[l.a].name}–${m!.gears[l.b].name} (${l.kind === 'axle' ? 'axle' : l.kind === 'mesh' ? 'mesh' : `${l.kind} belt`})`).join(', ')}.`,
            `${rev} reversing link${rev === 1 ? '' : 's'}: ${rev % 2 ? 'odd — it jams' : 'even — it turns'}.`,
            ...(jams ? [] : pathSteps()),
          ],
          alternatives: built.alternatives,
          skills,
          answerVisual: answerVisual(false),
        },
        metrics: { rules: m.links.length, steps: 3, choices: 3 },
        fingerprint: fp(`${jams ? 'jams' : 'turns'}|loop${loopLinks.length}|${loop.kind}`),
        hidden,
      };
    }

    if (question === 'fastest') {
      const speeds = sp.speed.map((v) => Math.abs(v!.n / v!.d));
      const top = Math.max(...speeds);
      if (speeds.filter((x) => x === top).length !== 1) reject('a tie for fastest');
      const fast = speeds.indexOf(top);
      const others = rng.shuffle(m.gears.map((_, i) => i).filter((i) => i !== fast)).slice(0, 3);
      const built = buildChoices(
        { key: m.gears[fast].name, text: `Gear ${m.gears[fast].name}` },
        others.map((i) => ({
          key: m!.gears[i].name,
          text: `Gear ${m!.gears[i].name}`,
          reason: `Gear ${m!.gears[i].name} turns ${speedText(sp.speed[i]!)} times a minute; gear ${m!.gears[fast].name} turns ${speedText(sp.speed[fast]!)}.`,
        })),
        rng,
      );
      return {
        title,
        prompt: `On ${what}, gear A turns at ${rpm} turns a minute. Which gear turns fastest?`,
        display,
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Smaller gears driven by bigger ones spin faster: speed × (teeth of the driver ÷ teeth of the driven).',
          'Gears on one axle turn at the same speed, whatever their size.',
          'Work out each gear’s speed from A outwards.',
        ],
        explanation: {
          answer: `Gear ${m.gears[fast].name}.`,
          rule: 'Across a mesh or belt, speed × teeth stays the same; on an axle, the speed stays the same.',
          steps: pathSteps(),
          alternatives: built.alternatives,
          skills,
          answerVisual: answerVisual(true),
        },
        metrics: { rules: m.links.length, steps: n, choices: 4 },
        fingerprint: fp(`fast${fast === last ? 'last' : 'mid'}`),
        hidden,
      };
    }

    // speed of the last gear
    const v = sp.speed[last]!;
    if (v.d !== 1) reject('not a whole number of turns');
    const val = Math.abs(v.n);
    const ratioFL = div(frac(m.gears[0].teeth), frac(m.gears[last].teeth));
    const lastLink = m.links.filter((l) => l.b === last || l.a === last)[0];
    const prev = lastLink.a === last ? lastLink.b : lastLink.a;
    const wrongs: { v: Frac; why: string }[] = [
      { v: frac(rpm), why: `That keeps A’s speed, but gears of different sizes turn at different speeds: across a mesh or belt, speed × teeth stays the same.` },
      { v: mul(frac(rpm), div(frac(m.gears[last].teeth), frac(m.gears[0].teeth))), why: 'That turns the ratio upside down: a smaller gear driven by a bigger one turns faster, not slower.' },
      {
        v: mul(frac(rpm), ratioFL),
        why: m.links.some((l) => l.kind === 'axle')
          ? 'That uses only the first and last tooth counts, but gears on a shared axle start a new ratio — each stage multiplies.'
          : 'That is right only if nothing in between changes the ratio.',
      },
      {
        v: mul(sp.speed[prev]!.n < 0 ? frac(-1) : frac(1), mul(sp.speed[prev]!, lastLink.kind === 'axle' ? frac(1) : div(frac(m.gears[last].teeth), frac(m.gears[prev].teeth)))),
        why: 'That inverts the last step: speed × teeth stays the same across a mesh or belt.',
      },
      { v: frac(val * 2), why: `${val} turns a minute is what the ratios give.` },
    ];
    const ws = wrongs
      .map((x) => ({ ...x, v: frac(Math.abs(x.v.n), x.v.d) }))
      .filter((x) => x.v.d === 1 && x.v.n > 0 && x.v.n !== val)
      .filter((x, i, a) => a.findIndex((y) => eq(y.v, x.v)) === i)
      .slice(0, 3);
    if (ws.length < 3) reject('too few whole-number wrong speeds');
    const built = buildChoices(
      { key: String(val), text: String(val) },
      ws.map((x) => ({ key: String(x.v.n), text: String(x.v.n), reason: x.why })),
      rng,
    );
    return {
      title,
      prompt: `On ${what}, gear A turns clockwise at ${rpm} turns a minute. How many turns a minute does gear ${m.gears[last].name} make?`,
      display,
      interaction: { type: 'number', placeholder: 'Turns a minute', fallback: built.choices },
      answer: { type: 'number', value: val, fallbackCorrect: built.correctId },
      hints: [
        'Across a mesh or a belt, speed × number of teeth is the same on both sides.',
        'Gears in a plain chain between two others do not change the overall ratio.',
        'Gears on one axle turn at the same speed — a new ratio starts there.',
      ],
      explanation: {
        answer: `${val} turns a minute.`,
        rule: 'Across a mesh or belt, speed × teeth stays the same; on an axle, the speed stays the same.',
        steps: pathSteps(),
        alternatives: built.alternatives,
        skills,
        answerVisual: answerVisual(true),
      },
      metrics: { rules: m.links.length, steps: n, choices: 4 },
      fingerprint: fp(`${val > rpm ? 'faster' : 'slower'}`),
      hidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as GearsHidden;
    const c = checkSpin(h.m, h.rpm);
    const correct = p.interaction.type === 'choice' && p.answer.type === 'choice' ? p.interaction.choices.find((x) => x.id === (p.answer as { correct: string }).correct)!.text! : '';
    const last = h.target;
    if (h.question === 'jam') {
      if (c.jam !== (correct === 'It jams')) return ['the union–find disagrees about jamming'];
      if (!c.jam && !correct.endsWith(c.speed![last].n > 0 ? 'clockwise' : 'anticlockwise')) return ['direction disagrees'];
      return [];
    }
    if (c.jam) return ['the union–find says it jams'];
    const v = c.speed![last];
    if (h.question === 'direction') return correct.toLowerCase() === (v.n > 0 ? 'clockwise' : 'anticlockwise') ? [] : ['direction disagrees'];
    if (h.question === 'speed') return p.answer.type === 'number' && p.answer.value === Math.abs(v.n / v.d) ? [] : ['speed disagrees'];
    const speeds = c.speed!.map((x) => Math.abs(x.n / x.d));
    const fast = speeds.indexOf(Math.max(...speeds));
    return correct === `Gear ${h.m.gears[fast].name}` ? [] : ['fastest disagrees'];
  },
};
