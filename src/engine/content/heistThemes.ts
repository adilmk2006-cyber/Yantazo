/**
 * Phase 5B — Vault Heist themes. Everything here is original text. Each theme
 * frames a heist: a map style, a name for every door (one per stage, up to
 * seven), an opening briefing, a line of story between stages, a closing
 * line, rooms for the vault-route lock and themed words for the word lock
 * (every word is in the shared dictionary and has no repeated letter; tests
 * check both).
 */
export type MapStyle = 'museum' | 'liner' | 'clockwork' | 'orbital' | 'tomb' | 'observatory' | 'mint' | 'library';

export interface HeistTheme {
  id: MapStyle;
  name: string;
  /** What the final lock guards. */
  prize: string;
  doors: string[];
  briefing: string;
  /** Said after stage i is cleared (i = 0 … 5). */
  between: string[];
  closing: string;
  /** Six rooms for the vault-route lock. */
  rooms: string[];
  words: Record<5 | 6 | 7, string[]>;
}

export const HEIST_THEMES: HeistTheme[] = [
  {
    id: 'museum',
    name: 'The Midnight Museum',
    prize: 'the sealed strongroom beneath the east wing',
    doors: ['Gallery Door', 'Sculpture Hall Gate', 'Restorers’ Studio', 'Tapestry Corridor', 'Curator’s Office', 'Map Room', 'Strongroom Stair'],
    briefing:
      'The museum closes at six. By midnight the guards have settled into their rounds, and the strongroom under the east wing is said to hold a painting nobody has seen for a century. Every door between you and it is sealed by a puzzle.',
    between: [
      'The gallery lights hum and dim. Somewhere a guard turns a page of the newspaper.',
      'Marble faces watch you pass. One of them, you could swear, has moved.',
      'Paint and varnish hang in the air of the studio. A brush is still wet.',
      'The tapestries sway in a draught that should not be there.',
      'The curator’s desk is spotless — except for one note in a careful hand.',
      'Old maps curl on the walls. One of them shows the stair you need.',
    ],
    closing: 'The strongroom door swings open on a canvas wrapped in linen. You leave it exactly as you found it — this time you only came to prove it could be done.',
    rooms: ['Gallery', 'Sculpture Hall', 'Studio', 'Tapestry Corridor', 'Office', 'Map Room'],
    words: { 5: ['BRUSH', 'PAINT', 'MODEL'], 6: ['GOBLET', 'PAINTS', 'FRAMES', 'CRAFTS'], 7: ['DRAWING', 'PAINTER', 'PICTURE'] },
  },
  {
    id: 'liner',
    name: 'The Sunken Liner',
    prize: 'the purser’s safe on the lowest deck',
    doors: ['Promenade Hatch', 'Ballroom Doors', 'Galley Bulkhead', 'Engine Room Grate', 'Radio Cabin', 'Captain’s Quarters', 'Purser’s Office'],
    briefing:
      'The liner went down in calm water forty years ago and settled upright on a sandbank. Divers say the purser’s safe is still sealed. Your lamp, your air and your wits will have to last through seven flooded doors.',
    between: [
      'Silver fish scatter through the promenade like startled guests.',
      'The ballroom chandelier sways slowly in the current.',
      'Pots and pans drift past the galley stove, weightless.',
      'The great engines are silent, furred with soft weed.',
      'The radio’s dial still points to the last frequency it heard.',
      'The captain’s log lies open on the desk, the ink long gone.',
    ],
    closing: 'The safe gives with a sigh of trapped air. Inside, wrapped in oilcloth, the ship’s manifest — dry after forty years.',
    rooms: ['Promenade', 'Ballroom', 'Galley', 'Engine Room', 'Radio Cabin', 'Bridge'],
    words: { 5: ['CABIN', 'DECKS', 'WRECK', 'YACHT'], 6: ['ANCHOR', 'BRIDGE', 'SAILOR', 'OCEANS', 'CRUISE'], 7: ['BOATING'] },
  },
  {
    id: 'clockwork',
    name: 'The Clockwork Tower',
    prize: 'the escapement chamber at the top of the tower',
    doors: ['Winding Room', 'Pendulum Shaft', 'Gear Gallery', 'Chime Loft', 'Spring Store', 'Dial Walk', 'Escapement Chamber'],
    briefing:
      'The town clock has not missed a second in two hundred years, and its makers hid something in the escapement chamber at the very top. Climb the tower between ticks — every door is a puzzle, and every puzzle is keeping time.',
    between: [
      'The winding drum creaks as the weights inch downwards.',
      'The pendulum swings past your shoulder, close enough to feel.',
      'Brass teeth mesh above your head with a sound like rain.',
      'The bells wait, silent, for the quarter hour.',
      'Coiled springs line the shelves, each one holding its breath.',
      'From the dial walk you can see the whole sleeping town.',
    ],
    closing: 'The escapement chamber opens as the hour strikes. Behind the bells, a brass box engraved with the makers’ names.',
    rooms: ['Winding Room', 'Pendulum Shaft', 'Gear Gallery', 'Chime Loft', 'Spring Store', 'Dial Walk'],
    words: { 5: ['GEARS', 'DIALS', 'HOURS'], 6: ['SPRING', 'WINDER', 'MINUTE', 'TICKER', 'HANDLE'], 7: ['GOVERNS', 'WATCHES', 'MINUTES', 'MACHINE'] },
  },
  {
    id: 'orbital',
    name: 'The Orbital Station',
    prize: 'the sealed data core in the station’s spine',
    doors: ['Docking Ring', 'Hydroponics Bay', 'Crew Quarters', 'Observation Deck', 'Reactor Gallery', 'Comms Array', 'Data Core'],
    briefing: 'The research station was evacuated in a hurry, and its data core locked itself behind seven airlocks. You have one tank of air and a station that is slowly turning in the dark.',
    between: [
      'Through the docking ring’s window, the planet turns blue and slow.',
      'Lettuce floats in neat rows under the grow lamps.',
      'A crew member’s photo drifts in the air of an empty bunk.',
      'Stars wheel past the observation glass every few minutes.',
      'The reactor hums at the edge of hearing.',
      'Static whispers from every speaker in the comms array.',
    ],
    closing: 'The core’s hatch opens with a soft chime. Every file is intact — and the station’s lights come back on, one ring at a time.',
    rooms: ['Docking Ring', 'Hydroponics', 'Crew Quarters', 'Observation Deck', 'Reactor', 'Comms Array'],
    words: { 5: ['COMET', 'SOLAR', 'SPACE', 'LASER'], 6: ['PLANET', 'ROCKET', 'COMETS', 'PILOTS', 'SIGNAL'], 7: ['PLANETS', 'ROCKETS', 'GRAVITY'] },
  },
  {
    id: 'tomb',
    name: 'The Desert Tomb',
    prize: 'the burial chamber at the heart of the tomb',
    doors: ['Sand Gate', 'Hall of Pillars', 'Scribes’ Passage', 'Well of Echoes', 'Painted Antechamber', 'Treasury Niche', 'Burial Chamber'],
    briefing:
      'A sandstorm uncovered the entrance overnight. By the time the wind returns it will be buried again — so you have until dusk to reach the burial chamber, through doors the builders sealed with riddles.',
    between: [
      'The sand gate grinds shut behind you. Torchlight flickers on carved walls.',
      'Each pillar is painted with a different star.',
      'The scribes’ walls are covered in neat rows of tiny pictures.',
      'Drop a pebble in the well and you hear it land three times.',
      'The painted figures in the antechamber all point the same way.',
      'Gold glints in the treasury niche, but the real prize lies further in.',
    ],
    closing: 'The burial chamber opens onto a ceiling of painted stars. You copy the map on the lid and leave before the sand returns.',
    rooms: ['Sand Gate', 'Pillar Hall', 'Scribes’ Passage', 'Echo Well', 'Antechamber', 'Treasury'],
    words: { 5: ['TOMBS', 'SANDY', 'CAMEL'], 6: ['CAMELS', 'GOLDEN', 'BURIED', 'GRAVES', 'PRINCE'], 7: ['CHAMBER'] },
  },
  {
    id: 'observatory',
    name: 'The Mountain Observatory',
    prize: 'the archive of star charts under the great dome',
    doors: ['Cable-car Station', 'Snow Porch', 'Instrument Store', 'Lens Room', 'Library Gallery', 'Dome Stair', 'Chart Archive'],
    briefing: 'The old observatory sits above the clouds, closed for the winter. Its archive holds hand-drawn charts of a comet that has not returned for three hundred years — until tonight.',
    between: [
      'The cable car sways to a stop. Below, the clouds glow under the moon.',
      'Snow creaks under your boots on the porch.',
      'Brass instruments stand under dust sheets like sleeping animals.',
      'The great lens catches your torch and throws it back as a star.',
      'Ledgers of observations run back two centuries.',
      'The dome stair spirals up into the cold.',
    ],
    closing: 'The archive door opens as the dome slides back. Overhead, right on schedule, the comet.',
    rooms: ['Cable Car', 'Snow Porch', 'Instrument Store', 'Lens Room', 'Gallery', 'Dome Stair'],
    words: { 5: ['NORTH', 'CHART', 'TOWER'], 6: ['COMETS', 'CHARTS'], 7: ['PLANETS', 'CLIMBER'] },
  },
  {
    id: 'mint',
    name: 'The Royal Mint',
    prize: 'the vault of master dies',
    doors: ['Loading Yard', 'Furnace Hall', 'Rolling Mill', 'Press Room', 'Assay Office', 'Counting House', 'Die Vault'],
    briefing:
      'Every coin of the realm is struck from a set of master dies, kept in a vault that only opens for the royal assayer. Tonight the assayer is away, and the mint’s seven doors are locked with puzzles of its own design.',
    between: [
      'The furnaces are banked for the night, glowing orange behind their grilles.',
      'Long ribbons of metal wait on the rolling mill’s spools.',
      'The presses stand ready, each with a coin half-struck.',
      'Tiny scales line the assay benches, perfectly balanced.',
      'Stacks of coins in the counting house are sorted by year.',
      'The die vault’s door is engraved with the royal crest.',
    ],
    closing: 'The vault opens on rows of master dies, each in a velvet nest. You check them against the register — not one is missing.',
    rooms: ['Loading Yard', 'Furnace Hall', 'Rolling Mill', 'Press Room', 'Assay Office', 'Counting House'],
    words: { 5: ['COINS', 'CROWN', 'STAMP', 'METAL', 'ROYAL'], 6: ['SILVER', 'COINED', 'POUNDS', 'WEALTH', 'METALS'], 7: ['BANKERS', 'KINGDOM', 'CROWNED'] },
  },
  {
    id: 'library',
    name: 'The Forgotten Library',
    prize: 'the locked reading room at the bottom of the stacks',
    doors: ['Reading Hall', 'Catalogue Room', 'Map Stacks', 'Bindery', 'Rare Books Cage', 'Spiral Stacks', 'Locked Reading Room'],
    briefing: 'The library was built over and forgotten, its entrance hidden behind a bookshop. Somewhere below lies a reading room locked for a hundred years, and a book that was never catalogued.',
    between: [
      'Dust settles on the long reading tables as you pass.',
      'The catalogue drawers slide open with a whisper.',
      'Rolled maps fill the stacks from floor to ceiling.',
      'Glue pots and thread wait in the bindery, untouched for decades.',
      'Behind the wire of the rare books cage, spines glint with gold.',
      'The spiral stacks wind down further than seems possible.',
    ],
    closing: 'The reading room door opens on a single desk, a single lamp and a single book, its pages blank but for your name.',
    rooms: ['Reading Hall', 'Catalogue Room', 'Map Stacks', 'Bindery', 'Rare Books', 'Spiral Stacks'],
    words: { 5: ['INDEX', 'SHELF', 'NOVEL', 'STORY', 'PAGES'], 6: ['VOLUME', 'SCRIPT', 'NOVELS', 'POETRY', 'AUTHOR'], 7: ['CHAPTER', 'AUTHORS', 'PRINTED', 'READING', 'JOURNAL'] },
  },
];

export const themeById = (id: string) => HEIST_THEMES.find((t) => t.id === id)!;
