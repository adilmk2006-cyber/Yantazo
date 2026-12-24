/**
 * Murder-mystery case model. Text is for the player; the structured `facts`
 * and `claim` fields encode what each piece of evidence establishes so the
 * case can be verified mechanically (see verify.ts).
 */

export type Clock = string; // "HH:MM"

export type Fact =
  /** The killing (or, for poisonings, the poisoning) happened inside this window. */
  | { t: 'window'; from: Clock; to: Clock }
  /** Independently verified: the person was somewhere else (or incapable of acting) for this interval. */
  | { t: 'elsewhere'; who: string; from: Clock; to: Clock; where: string }
  /** Independently verified: the person was at (or entering) the scene during this interval. */
  | { t: 'seen'; who: string; from: Clock; to: Clock; where: string }
  /** Whether the person could have used the murder method. */
  | { t: 'means'; who: string; value: boolean; note: string }
  /** Whether the person could physically reach the scene. */
  | { t: 'access'; who: string; value: boolean; note: string }
  /** A documented fact on a topic, used to expose lies that are not about the murder itself. */
  | { t: 'record'; topic: string }
  /** Phase 7: establishes (value true) or rules out (value false) one of the case's method options. */
  | { t: 'method'; method: string; value: boolean; note: string };

export type Claim = { t: 'whereabouts'; who: string; from: Clock; to: Clock; where: string } | { t: 'topic'; topic: string };

export interface Statement {
  id: string;
  question: string;
  answer: string;
  claim?: Claim;
  /** Phase 7: the statement is given only once this evidence has been presented to the suspect. */
  unlock?: { evidence: string };
}

export interface Portrait {
  hue: number;
  skin: number;
  hair: 'short' | 'long' | 'bun' | 'bald' | 'curly' | 'swept';
  hairColor: number;
  accessory: 'none' | 'glasses' | 'hat' | 'beard' | 'scarf' | 'earrings';
}

export interface Suspect {
  id: string;
  name: string;
  role: string;
  portrait: Portrait;
  bio: string;
  relationship: string;
  motive: string;
  alibi: string;
  statements: Statement[];
}

export interface Evidence {
  id: string;
  title: string;
  kind: 'physical' | 'document' | 'forensic' | 'testimony' | 'record' | 'photo';
  location: string;
  summary: string;
  details: string;
  facts: Fact[];
  /** Phase 7: the evidence turns up only once this statement has been heard. */
  unlock?: { statement: string };
}

export interface TimelineEvent {
  id: string;
  time: Clock;
  text: string;
  /** Evidence or statement ids that reveal this event to the player. */
  sources: string[];
  kind: 'established' | 'claimed';
}

export interface Contradiction {
  id: string;
  statementId: string;
  evidenceId: string;
  explanation: string;
  /** Suspect whose lie this exposes. */
  exposes: string;
  /** True when the lie hides something other than the murder. */
  redHerring: boolean;
}

/**
 * Phase 7 case formats. whodunit: name the one culprit. howdunit: the culprit
 * is known; prove how it was done. accident: decide whether anyone killed the
 * victim at all. two-culprits: two people share the guilt. columbo: the killer
 * is shown at the start; break their alibi.
 */
export type CaseFormat = 'whodunit' | 'howdunit' | 'accident' | 'two-culprits' | 'columbo';

/** Phase 7: a plan of the place, for cases built on where people were. */
export interface FloorPlan {
  width: number;
  height: number;
  rooms: { id: string; name: string; x: number; y: number; w: number; h: number }[];
  /** Every place named in a whereabouts fact or claim → the room it is in. */
  places: Record<string, string>;
  /** The room where the victim was found. */
  scene: string;
}

export interface MysteryCase {
  id: string;
  /** Phase 7; absent means a classic whodunit. */
  format?: CaseFormat;
  floorPlan?: FloorPlan;
  title: string;
  subtitle: string;
  setting: string;
  difficulty: 1 | 2 | 3 | 4;
  /** One-line description of the investigative structure, shown on the case card. */
  structure: string;
  crossesMidnight: boolean;
  synopsis: string;
  victim: { name: string; description: string; found: string };
  scene: string;
  suspects: Suspect[];
  evidence: Evidence[];
  timeline: TimelineEvent[];
  contradictions: Contradiction[];
  /** accidental: an explanation in which nobody killed the victim (accident format). */
  methods: { id: string; text: string; accidental?: boolean }[];
  truth: {
    /** The culprit; '' when the format is accident and nobody killed the victim. */
    culprit: string;
    /** two-culprits: both people (the culprit above is the one who struck). */
    culprits?: string[];
    method: string;
    motive: string;
    /** Evidence that, on its own, points decisively at the culprit (any one is accepted as the key evidence). */
    keyEvidence: string[];
    narrative: { time: Clock; text: string }[];
  };
  solution: {
    summary: string;
    decisive: { evidenceId: string; why: string }[];
    eliminations: { suspectId: string; reason: string; evidence: string[] }[];
    redHerrings: { ref: string; explanation: string }[];
  };
}
