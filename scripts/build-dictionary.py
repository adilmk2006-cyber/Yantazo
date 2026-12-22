"""Build src/engine/content/dictionary.ts from the public-domain 12dicts lists.

Headwords: 12dicts 2of5core (single lowercase words, both spellings of a
pair) plus a short original supplement. Inflections: regular forms of each
headword plus a hand list of irregular forms, each kept only when the
12dicts 3of6game list (also public domain) contains it.

Dev-only. Download 12dicts 6.0.2 from the wordlist project on SourceForge
(12Dicts/6.0/12dicts-6.0.2.zip), unzip it, then run
    python3 -I scripts/build-dictionary.py <unzipped dir> src/engine/content/dictionary.ts
"""
import re
import sys

src, out = sys.argv[1], sys.argv[2]


def read(path):
    with open(path, encoding='latin-1') as f:
        return [line.strip().replace('\r', '') for line in f if line.strip()]


core_raw = read(f'{src}/Special/2of5core.txt')

names = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
game = set()
for w in read(f'{src}/International/3of6game.txt'):
    w = re.sub(r'[^a-z]+$', '', w)
    if re.fullmatch(r'[a-z]+', w):
        game.add(w)

core = {w for entry in core_raw for w in entry.split('/') if re.fullmatch(r'[a-z]+', w)}
# An original supplement of everyday words (animals, household things, places, nature, food,
# common verbs) that the learner's core list leaves out; each is kept only when the
# public-domain 3of6game list confirms the spelling.
SUPPLEMENT = """
bakery bench biscuit bloom brick chalk clown crow dragon dusk ferry fireplace footprint fox harbour harbor howl lantern
lighthouse muddy pinch rabbit railing snail sneeze staircase teapot upside willow wizard owl oak mill barn attic cellar
chimney compass torch ladder rope basket blanket pillow mirror puzzle riddle castle tower bridge island forest meadow
orchard stable cottage village valley cliff beach wolf deer goat duck robin sparrow eagle hawk badger hedgehog squirrel
rat bat toad lizard snake whale dolphin shark crab seal penguin tiger lion bear monkey zebra giraffe camel donkey pig hen
chick kitten lamb pony ant beetle butterfly moth wasp worm pear plum cherry lemon grape melon carrot onion jam pie flour
honey coin lamp bell drum flute violin guitar trumpet kettle teacup saucer jug pan stove sink tap towel soap comb broom
bucket spade shovel rake hammer nail screw drill glue tape needle thread button pocket scarf glove boot sock jacket
sweater umbrella wallet purse envelope postcard notebook crayon ruler eraser scissors sail anchor oar raft canoe wagon
cart sledge sled bicycle scooter tractor rocket planet comet galaxy rainbow thunder lightning fog frost hail breeze
puddle stream volcano desert jungle lane cave waterfall nest vase fence bowl kite elephant pond ghost balloon frog swan
parrot spider web spoon feather hedge picnic quiz robot polite giant pepper golden crown puppy chew rose teapot sugar
cheese spare tunnel parade pirate treasure painting cooling platform parcel supper fridge battery whistle check owl
acorn apron bonnet bucket cabin candle canyon carpet chest cloak clover cobweb cocoa cookie cradle crumb cushion dagger
daisy dew doorstep drawer fern fiddle flask fountain gem glow goblet gravel harp hatch hive hut igloo ink ivy jewel
lace leash lily lock locket log loft maze mitten moss mug nut oven pebble pillar pine plank porch pouch quill
rattle reed ribbon saddle satchel scroll shed shell sleeve slipper snowball snowman sock sponge spool stool straw
tent thimble thorn tile tin toast trunk tulip twig vine wand well wheel whisker wick windmill wreath yarn
""".split()
core |= {w for w in SUPPLEMENT if w in game}
core = sorted(core)
coreset = set(core)
VOWELS = 'aeiou'


def cvc(w):
    return len(w) >= 3 and w[-1] not in VOWELS + 'wxy' and w[-2] in VOWELS and w[-3] not in VOWELS


def candidates(w):
    c = {w + 's', w + 'es', w + 'ed', w + 'ing', w + 'er', w + 'est'}
    if w.endswith('e'):
        c |= {w + 'd', w[:-1] + 'ing', w + 'r', w + 'st'}
    if w.endswith('y') and len(w) > 2 and w[-2] not in VOWELS:
        c |= {w[:-1] + 'ies', w[:-1] + 'ied', w[:-1] + 'ier', w[:-1] + 'iest'}
    if cvc(w):
        c |= {w + w[-1] + 'ed', w + w[-1] + 'ing', w + w[-1] + 'er', w + w[-1] + 'est'}
    if w.endswith('f'):
        c.add(w[:-1] + 'ves')
    if w.endswith('fe'):
        c.add(w[:-2] + 'ves')
    return c


IRREGULAR = """
am is are was were been being has had having does did done doing goes went gone said made took taken came saw seen
knew known got gotten gave given found thought told became left felt brought began begun kept held wrote written stood
heard meant met ran paid sat spoke spoken lay lain led grew grown lost fell fallen sent built understood drew drawn
broke broken spent rose risen drove driven bought wore worn chose chosen sought threw thrown caught dealt won forgot
forgotten laid sold fought ate eaten sang sung swam swum flew flown hid hidden rode ridden shook shaken stole stolen
woke woken slept taught froze frozen hung dug fed shone shot stuck struck swung tore torn bit bitten blew blown lit
bent bled bound crept dreamt drank drunk fled forgave forgiven ground knelt lent shrank shrunk sank sunk slid spun
sprang sprung stung swept wept wound arose arisen awoke bore born borne beaten burnt forbade forbidden mistook mistaken
overcame proven spelt spilt trod trodden underwent undergone men women children people feet teeth mice geese oxen
leaves wolves knives lives wives halves shelves thieves loaves calves potatoes tomatoes heroes echoes crises media
withdrew withdrawn rang rung sewn shown sworn hurried studied cried tried flies dried replied copied carried married
worried buried
""".split()

forms = {}
for w in core:
    keep = sorted(f for f in candidates(w) if f in game and f not in coreset)
    if keep:
        forms[w] = keep
irregular = sorted({w for w in IRREGULAR if w in game and w not in coreset and not any(w in fs for fs in forms.values())})
names = [n for n in names if n not in coreset]
# the pronoun I is listed capitalised in the source
names = sorted(set(names) | {'i'})
# plural days ("on Tuesdays")
names += [n + 's' for n in ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']]

SENSITIVE_HEADS = """
abuse alcohol beer bet blood bomb breast cancer church cigarette crime criminal death disease drug drunk enemy fat
gambling gay god gun hell holy idiot illness kill killer killing lottery murder murderer naked political politics pray
prayer prison racism racist rape refugee religion religious sex sexual sexy shoot shooting slave slavery smoking stupid
suicide terror terrorism terrorist toilet torture ugly victim violence violent virus vomit war weapon weed wine damn
""".split()
sensitive = set()
for h in SENSITIVE_HEADS:
    sensitive.add(h)
    sensitive |= set(forms.get(h, []))
sensitive = sorted(w for w in sensitive if w in coreset or any(w in fs for fs in forms.values()))


def token(head, form):
    # longest common prefix, then "<dropped count if any><rest>"
    k = 0
    while k < min(len(head), len(form)) and head[k] == form[k]:
        k += 1
    drop = len(head) - k
    return (str(drop) if drop else '') + form[k:]


entries = []
for w in core:
    entries.append('/'.join([w] + [token(w, f) for f in forms.get(w, [])]))

# round-trip check of the encoding
for e in entries:
    head, *toks = e.split('/')
    for t in toks:
        m = re.fullmatch(r'(\d*)([a-z]+)', t)
        drop = int(m.group(1) or 0)
        f = head[: len(head) - drop] + m.group(2)
        assert f in forms[head], (head, t, f)


def wrap(words, width=118):
    lines, cur = [], ''
    for x in words:
        if len(cur) + len(x) + 1 > width:
            lines.append(cur)
            cur = x
        else:
            cur = f'{cur} {x}' if cur else x
    if cur:
        lines.append(cur)
    return '\n'.join(lines)


n_forms = sum(len(v) for v in forms.values())
total = len(core) + n_forms + len(irregular) + len(names)
import textwrap
intro = (
    "The shared dictionary of common English words (ciphers, and later the cryptarithm, word-ladder and word-square families)."
)
src_para = (
    f"Headwords: the 2of5core list from Alan Beale's 12dicts (6.0.2) - the words that at least two of five learner's "
    f"dictionaries flag as the most important for a learner of English - keeping single lowercase words and both spellings "
    f"where it gives two (colour/color), plus a short original supplement of everyday words it leaves out (animals, household "
    f"things, places), each confirmed against 12dicts 3of6game: {len(core)} headwords. Inflections: regular plurals, verb "
    f"forms and comparatives of those headwords, and a hand list of irregular forms, each kept only when 3of6game also "
    f"contains it ({n_forms} regular and {len(irregular)} irregular forms); plus the pronoun I and the days (also plural) and "
    f"months ({len(names)}). {total} words in all. Both 12dicts lists are released to the public domain by their compiler, "
    f"who asks for this acknowledgement. Rebuilt from those two lists by scripts/build-dictionary.py; edit the script, not this file."
)
fmt_para = (
    "Format: one entry per headword, `head/tok/tok`, where each token is an inflected form written as "
    "\"<letters dropped from the end of the head, if any><letters added>\" - e.g. `stop/ped/ping/s` or `try/1ied/1ies/ing`."
)
use_para = (
    "Membership (`isWord`) uses every word, including the few listed as sensitive: a reading that uses one of them is "
    "still a reading, so a uniqueness check must see it. Families that SHOW dictionary words they did not author draw "
    "from `displayWords()`, which leaves the sensitive ones out."
)
def para(t):
    return '\n'.join(' * ' + line for line in textwrap.wrap(t.replace(' - ', ' — '), 76))
header = '/**\n' + '\n *\n'.join(para(t) for t in [intro, src_para, fmt_para, use_para]) + '\n */\n'
ts = header + f"""
const HEADWORDS = `
{wrap(entries)}
`;

const IRREGULAR = `
{wrap(irregular)}
`;

const NAMES = `
{wrap(names)}
`;

const SENSITIVE = `
{wrap(sensitive)}
`;

interface Dictionary {{
  /** Every word: headwords, inflected forms and names. */
  all: Set<string>;
  /** Headwords only (no inflections or names), alphabetical. */
  heads: string[];
  /** Inflected form → headword (regular forms only). */
  baseOf: Map<string, string>;
  sensitive: Set<string>;
}}

let built: Dictionary | null = null;

function split(s: string): string[] {{
  return s.split(/\\s+/).filter(Boolean);
}}

export function dictionary(): Dictionary {{
  if (built) return built;
  const all = new Set<string>();
  const heads: string[] = [];
  const baseOf = new Map<string, string>();
  for (const entry of split(HEADWORDS)) {{
    const [head, ...toks] = entry.split('/');
    heads.push(head);
    all.add(head);
    for (const t of toks) {{
      const m = /^(\\d*)([a-z]+)$/.exec(t)!;
      const form = head.slice(0, head.length - Number(m[1] || 0)) + m[2];
      all.add(form);
      if (!baseOf.has(form)) baseOf.set(form, head);
    }}
  }}
  for (const w of split(IRREGULAR)) all.add(w);
  for (const w of split(NAMES)) all.add(w);
  built = {{ all, heads, baseOf, sensitive: new Set(split(SENSITIVE)) }};
  return built;
}}

/** Is this (lowercase or uppercase) string a word in the dictionary? */
export function isWord(w: string): boolean {{
  return dictionary().all.has(w.toLowerCase());
}}

/** Words a generator may show the player (no sensitive words), optionally only headwords. */
export function displayWords(opts: {{ headsOnly?: boolean }} = {{}}): string[] {{
  const d = dictionary();
  const pool = opts.headsOnly ? d.heads : [...d.all];
  return pool.filter((w) => !d.sensitive.has(w)).sort();
}}
"""
with open(out, 'w') as f:
    f.write(ts)
print(f'heads {len(core)}  regular forms {n_forms}  irregular {len(irregular)}  names {len(names)}  total {total}  sensitive {len(sensitive)}')
