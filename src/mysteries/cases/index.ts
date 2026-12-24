import type { MysteryCase } from '../types';
import { chalet } from './chalet';
import { chess } from './chess';
import { cruise } from './cruise';
import { gallery } from './gallery';
import { glasshouse } from './glasshouse';
import { hospital } from './hospital';
import { lighthouse } from './lighthouse';
import { nighttrain } from './nighttrain';
import { observatory } from './observatory';
import { radio } from './radio';
import { theatre } from './theatre';

/** The finite, hand-authored campaign, in recommended order. */
export const CASES: MysteryCase[] = [lighthouse, gallery, theatre, observatory, nighttrain, glasshouse, chalet, chess, radio, cruise, hospital];

export function caseById(id: string): MysteryCase | undefined {
  return CASES.find((c) => c.id === id);
}
