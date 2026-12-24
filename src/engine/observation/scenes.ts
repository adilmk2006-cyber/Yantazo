/**
 * E11 — observation scenes: a shelf of labelled jars, a departure board, a
 * desk of documents and a route map. Plain data plus wording; the drawings
 * live in `ui/render/ObsSceneView.tsx`.
 */
import type { ObsDeparture, ObsDoc, ObsJar, ObsLine, ObsSceneVisual, ObsStop } from '../types';
import { listJoin } from '../util';

export const FILL_WORDS = ['empty', 'a third full', 'two-thirds full', 'full'];
export const DOC_NAMES: Record<ObsDoc['kind'], string> = { letter: 'letter', ticket: 'ticket', receipt: 'receipt', photo: 'photo', postcard: 'postcard', map: 'map' };

export const jarText = (j: ObsJar) => `the ${j.label} jar (${j.lid} lid, ${FILL_WORDS[j.fill]}, ${j.band} label)`;
export const docText = (d: ObsDoc) => `a ${DOC_NAMES[d.kind]}${d.stamp || d.clip ? ` (${[d.stamp ? 'stamped' : '', d.clip ? 'paper-clipped' : ''].filter(Boolean).join(', ')})` : ''}`;
export const departureText = (r: ObsDeparture) => `${r.time} to ${r.to}, platform ${r.platform}, ${r.status.toLowerCase()}`;
export const lineText = (l: ObsLine, stops: ObsStop[]) => `the ${l.dash} ${l.name} line: ${l.stops.map((i) => stops[i].name).join(' → ')}`;

/** Full description, so the scene can be memorised without seeing it. */
export function describeObsScene(v: ObsSceneVisual): string {
  switch (v.scene) {
    case 'shelf': {
      const jars = v.slots.map((j, i) => (j ? `space ${i + 1}: ${jarText(j)}` : `space ${i + 1}: empty`));
      return `A shelf with ${v.slots.length} spaces, left to right. ${jars.join('; ')}.`;
    }
    case 'board':
      return `Departure board, top to bottom: ${v.rows.map(departureText).join('; ')}.`;
    case 'desk': {
      const docs = v.slots.map((d, i) => (d ? `place ${i + 1}: ${docText(d)}` : `place ${i + 1}: empty`));
      return `Documents on a desk, left to right. ${docs.join('; ')}.`;
    }
    case 'map':
      return `Route map with stops ${listJoin(v.stops.map((s) => s.name))}. Lines: ${v.lines.map((l) => lineText(l, v.stops)).join('; ')}.`;
  }
}
