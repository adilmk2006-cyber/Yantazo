/**
 * W6 — the Wason selection task. Each card has one side of two kinds (a
 * letter and a number, a ride and a height, …). A rule links them; the
 * player picks exactly the cards that must be turned to check the rule.
 *
 * A card must be turned exactly when some value on its hidden side would
 * break the rule — `mustTurn` finds that by trying every hidden value, which
 * is also what the verifier relies on.
 */
export type Form = 'if' | 'onlyif' | 'contra' | 'iff' | 'negcons' | 'negante';

export interface Dim {
  /** Values that make the predicate true, and values that make it false. */
  yes: string[];
  no: string[];
}

export interface WasonTheme {
  id: string;
  family: 'abstract' | 'social' | 'everyday';
  setup: string;
  /** Dimension of the antecedent's predicate, and of the consequent's. */
  a: Dim;
  b: Dim;
  /** Rule wording pieces: A, not A, B, not B (as clauses). */
  A: string;
  notA: string;
  B: string;
  notB: string;
  /** The same rule phrased with "only if", and as its contrapositive (written out, not assembled). */
  onlyIf: string;
  contra: string;
  /** The claim the rule does NOT make — the confirmation trap ("only vowels may have even numbers"). */
  onlyClaim: string;
  /** How one card's side is spoken of ("the card showing", "the visitor whose card shows"). */
  plural: { aYes: string; aNo: string; bYes: string; bNo: string };
  /** Which forms read naturally for this theme. */
  forms: Form[];
}

export const THEMES: WasonTheme[] = [
  {
    id: 'letters',
    family: 'abstract',
    setup: 'Each card has a letter on one side and a number on the other.',
    a: { yes: ['A', 'E', 'I', 'O', 'U'], no: ['K', 'M', 'R', 'T', 'S', 'D'] },
    b: { yes: ['2', '4', '6', '8'], no: ['3', '5', '7', '9'] },
    A: 'a card has a vowel on one side',
    notA: 'a card does not have a vowel on one side',
    B: 'it has an even number on the other side',
    notB: 'it does not have an even number on the other side',
    onlyIf: 'A card has a vowel on one side only if it has an even number on the other side.',
    contra: 'If a card does not have an even number on one side, it does not have a vowel on the other side.',
    onlyClaim: 'only vowels may have even numbers',
    plural: { aYes: 'vowels', aNo: 'consonants', bYes: 'even numbers', bNo: 'odd numbers' },
    forms: ['if', 'onlyif', 'contra', 'iff', 'negcons', 'negante'],
  },
  {
    id: 'numbers',
    family: 'abstract',
    setup: 'Each card has a number on one side and a letter on the other.',
    a: { yes: ['2', '4', '6', '8'], no: ['3', '5', '7', '9'] },
    b: { yes: ['A', 'E', 'I', 'O', 'U'], no: ['K', 'M', 'R', 'T', 'S', 'D'] },
    A: 'a card has an even number on one side',
    notA: 'a card does not have an even number on one side',
    B: 'it has a vowel on the other side',
    notB: 'it does not have a vowel on the other side',
    onlyIf: 'A card has an even number on one side only if it has a vowel on the other side.',
    contra: 'If a card does not have a vowel on one side, it does not have an even number on the other side.',
    onlyClaim: 'only even numbers may have vowels',
    plural: { aYes: 'even numbers', aNo: 'odd numbers', bYes: 'vowels', bNo: 'consonants' },
    forms: ['if', 'onlyif', 'contra', 'iff', 'negcons', 'negante'],
  },
  {
    id: 'shapes',
    family: 'abstract',
    setup: 'Each card has a shape on one side and a colour word on the other.',
    a: { yes: ['circle'], no: ['square', 'triangle', 'star'] },
    b: { yes: ['BLUE'], no: ['RED', 'GREEN', 'YELLOW'] },
    A: 'a card has a circle on one side',
    notA: 'a card does not have a circle on one side',
    B: 'it has the word BLUE on the other side',
    notB: 'it does not have the word BLUE on the other side',
    onlyIf: 'A card has a circle on one side only if it has the word BLUE on the other side.',
    contra: 'If a card does not have the word BLUE on one side, it does not have a circle on the other side.',
    onlyClaim: 'only circles may have the word BLUE',
    plural: { aYes: 'circles', aNo: 'other shapes', bYes: 'BLUE', bNo: 'other colour words' },
    forms: ['if', 'onlyif', 'contra', 'iff', 'negcons', 'negante'],
  },
  {
    id: 'words',
    family: 'abstract',
    setup: 'Each card has a colour word on one side and a shape on the other.',
    a: { yes: ['RED'], no: ['BLUE', 'GREEN', 'YELLOW'] },
    b: { yes: ['triangle'], no: ['circle', 'square', 'star'] },
    A: 'a card has the word RED on one side',
    notA: 'a card does not have the word RED on one side',
    B: 'it has a triangle on the other side',
    notB: 'it does not have a triangle on the other side',
    onlyIf: 'A card has the word RED on one side only if it has a triangle on the other side.',
    contra: 'If a card does not have a triangle on one side, it does not have the word RED on the other side.',
    onlyClaim: 'only the word RED may go with a triangle',
    plural: { aYes: 'RED', aNo: 'other colour words', bYes: 'triangles', bNo: 'other shapes' },
    forms: ['if', 'onlyif', 'contra', 'iff', 'negcons', 'negante'],
  },
  {
    id: 'coaster',
    family: 'social',
    setup: 'Each card is a visitor at a fair: one side shows the ride they are queuing for, the other shows their height.',
    a: { yes: ['big roller coaster'], no: ['carousel', 'teacup ride', 'ghost train'] },
    b: { yes: ['126 cm', '131 cm', '138 cm', '145 cm'], no: ['104 cm', '109 cm', '112 cm', '117 cm'] },
    A: 'someone queues for the big roller coaster',
    notA: 'someone does not queue for the big roller coaster',
    B: 'they must be at least 120 cm tall',
    notB: 'they are under 120 cm tall',
    onlyIf: 'Someone may queue for the big roller coaster only if they are at least 120 cm tall.',
    contra: 'If someone is under 120 cm tall, they must not queue for the big roller coaster.',
    onlyClaim: 'only people queuing for the coaster may be that tall',
    plural: { aYes: 'coaster riders', aNo: 'other rides', bYes: 'tall enough visitors', bNo: 'visitors under 120 cm' },
    forms: ['if', 'onlyif', 'contra'],
  },
  {
    id: 'lab',
    family: 'social',
    setup: 'Each card is a member of staff: one side shows where they are, the other whether they are wearing safety goggles.',
    a: { yes: ['in the lab'], no: ['in the canteen', 'in the library', 'in the office'] },
    b: { yes: ['wearing goggles'], no: ['no goggles'] },
    A: 'someone is in the lab',
    notA: 'someone is not in the lab',
    B: 'they must be wearing goggles',
    notB: 'they are not wearing goggles',
    onlyIf: 'Someone may be in the lab only if they are wearing goggles.',
    contra: 'If someone is not wearing goggles, they must not be in the lab.',
    onlyClaim: 'only people in the lab may wear goggles',
    plural: { aYes: 'people in the lab', aNo: 'people elsewhere', bYes: 'goggle wearers', bNo: 'people without goggles' },
    forms: ['if', 'onlyif', 'contra'],
  },
  {
    id: 'envelopes',
    family: 'everyday',
    setup: 'Each card is a letter for the post: the back shows whether the envelope is sealed, the front shows its stamp.',
    a: { yes: ['sealed'], no: ['open'] },
    b: { yes: ['50p stamp'], no: ['20p stamp', '10p stamp', '30p stamp'] },
    A: 'an envelope is sealed',
    notA: 'an envelope is not sealed',
    B: 'it must carry a 50p stamp',
    notB: 'it does not carry a 50p stamp',
    onlyIf: 'An envelope may be sealed only if it carries a 50p stamp.',
    contra: 'If an envelope does not carry a 50p stamp, it must not be sealed.',
    onlyClaim: 'only sealed envelopes may carry a 50p stamp',
    plural: { aYes: 'sealed envelopes', aNo: 'open envelopes', bYes: '50p stamps', bNo: 'cheaper stamps' },
    forms: ['if', 'onlyif', 'contra'],
  },
  {
    id: 'trains',
    family: 'everyday',
    setup: 'Each card is a train passenger: one side shows the carriage they sit in, the other the colour of their ticket.',
    a: { yes: ['first class'], no: ['standard class'] },
    b: { yes: ['gold ticket'], no: ['silver ticket', 'green ticket'] },
    A: 'a passenger sits in first class',
    notA: 'a passenger does not sit in first class',
    B: 'they must hold a gold ticket',
    notB: 'they do not hold a gold ticket',
    onlyIf: 'A passenger may sit in first class only if they hold a gold ticket.',
    contra: 'If a passenger does not hold a gold ticket, they must not sit in first class.',
    onlyClaim: 'only first-class passengers may hold a gold ticket',
    plural: { aYes: 'first-class passengers', aNo: 'standard-class passengers', bYes: 'gold tickets', bNo: 'other tickets' },
    forms: ['if', 'onlyif', 'contra'],
  },
];

/** Is the pair (antecedent predicate true?, consequent predicate true?) allowed by the rule? */
export function allowed(form: Form, A: boolean, B: boolean): boolean {
  switch (form) {
    case 'if':
    case 'onlyif':
    case 'contra':
      return !A || B;
    case 'iff':
      return A === B;
    case 'negcons':
      return !A || !B;
    case 'negante':
      return A || B;
  }
}

export interface WasonCard {
  /** Which kind of side is showing: 'a' (antecedent kind) or 'b'. */
  side: 'a' | 'b';
  value: string;
}

/** A card must be turned when some value on its hidden side would break the rule. */
export function mustTurn(t: WasonTheme, form: Form, card: WasonCard): boolean {
  const hidden = card.side === 'a' ? [...t.b.yes, ...t.b.no] : [...t.a.yes, ...t.a.no];
  return hidden.some((h) => {
    const aVal = card.side === 'a' ? card.value : h;
    const bVal = card.side === 'b' ? card.value : h;
    return !allowed(form, t.a.yes.includes(aVal), t.b.yes.includes(bVal));
  });
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The rule as written for a form. */
export function ruleText(t: WasonTheme, form: Form): string {
  switch (form) {
    case 'if':
      return `If ${t.A}, ${t.B}.`;
    case 'onlyif':
      return t.onlyIf;
    case 'contra':
      return t.contra;
    case 'iff':
      return `${cap(t.A)} if and only if ${t.B}.`;
    case 'negcons':
      return `If ${t.A}, ${t.notB}.`;
    case 'negante':
      return `If ${t.notA}, ${t.B}.`;
  }
}
