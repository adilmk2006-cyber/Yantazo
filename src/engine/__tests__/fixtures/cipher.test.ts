/**
 * Hand-checked fixtures for W7 `wing.cipher`. Each expected value below was
 * worked out on paper (the working is in the comments); the engine's cipher
 * functions and uniqueness checks must agree.
 */
import { describe, expect, it } from 'vitest';
import { atbash, caesar, caesarReadings, countSubstitutions, forcedChain, keywordAlphabet, railDecrypt, railEncrypt, railOf, splitNumbers, vigenere, vigenereReadings } from '../../codes/cipher';

describe('Caesar and the mirror alphabet', () => {
  it('THE KEY IS LOST moved 3 forward is WKH NHB LV ORVW, and only shift 3 reads', () => {
    // T+3 = W, H+3 = K, E+3 = H; K→N, E→H, Y→B (24+3 = 27 → 1); I→L, S→V; L→O, O→R, S→V, T→W
    expect(caesar('THE KEY IS LOST', 3)).toBe('WKH NHB LV ORVW');
    expect(caesar('WKH NHB LV ORVW', -3)).toBe('THE KEY IS LOST');
    expect(caesarReadings('WKH NHB LV ORVW')).toEqual([3]);
  });

  it('ROT13 undoes itself: GUR PYBJA = THE CLOWN both ways', () => {
    // T(19)+13 = 32 → G, H→U, E→R; C→P, L→Y, O→B, W→J, N→A
    expect(caesar('THE CLOWN', 13)).toBe('GUR PYBJA');
    expect(caesar('GUR PYBJA', 13)).toBe('THE CLOWN');
  });

  it('the mirror alphabet swaps A↔Z, B↔Y…: THE KEY → GSV PVB', () => {
    // T(19) → 25−19 = 6 = G, H(7) → 18 = S, E(4) → 21 = V; K(10) → 15 = P, Y(24) → 1 = B
    expect(atbash('THE KEY')).toBe('GSV PVB');
    expect(atbash('GSV PVB')).toBe('THE KEY');
  });
});

describe('keyword alphabets', () => {
  it('ZEBRA gives ZEBRACDFGHIJKLMNOPQSTUVWXY; BALLOON drops its repeats', () => {
    // ZEBRA, then C D F G H I J K L M N O P Q S T U V W X Y (A, B, E, R, Z already used): 5 + 21 = 26
    expect(keywordAlphabet('ZEBRA')).toBe('ZEBRACDFGHIJKLMNOPQSTUVWXY');
    // B A L O N, then C D E F G H I J K M P Q R S T U V W X Y Z
    expect(keywordAlphabet('BALLOON')).toBe('BALONCDEFGHIJKMPQRSTUVWXYZ');
  });

  it('FOREST encodes A GREEN BOTTLE FLOATED ONTO THE BEACH as F ANSSJ OKQQHS THKFQSE KJQK QBS OSFRB', () => {
    // FOREST alphabet: F O R E S T A B C D G H I J K L M N P Q U V W X Y Z, so
    // A→F B→O C→R D→E E→S F→T G→A H→B L→H N→J O→K R→N T→Q
    const alpha = keywordAlphabet('FOREST');
    expect(alpha).toBe('FORESTABCDGHIJKLMNPQUVWXYZ');
    const enc = (m: string) => m.replace(/[A-Z]/g, (c) => alpha[c.charCodeAt(0) - 65]);
    expect(enc('A GREEN BOTTLE FLOATED ONTO THE BEACH')).toBe('F ANSSJ OKQQHS THKFQSE KJQK QBS OSFRB');
    // with K = O, B = H and N = R shown, the pattern solver finds exactly that reading
    const words = 'F ANSSJ OKQQHS THKFQSE KJQK QBS OSFRB'.split(' ').map((w) => [...w]);
    const c = countSubstitutions(words, { K: 'O', B: 'H', N: 'R' });
    expect(c.count).toBe(1);
    expect(words.map((w) => w.map((s) => c.first![s]).join('')).join(' ')).toBe('A GREEN BOTTLE FLOATED ONTO THE BEACH');
    // and it follows by forced steps, the first being the O??O word
    const chain = forcedChain(words, { K: 'O', B: 'H', N: 'R' });
    expect(chain.complete).toBe(true);
    expect(chain.steps[0].plain).toBe('ONTO');
  });

  it('a two-word code XY YX is ambiguous on its own, but X = N forces NO ON', () => {
    // XY and YX are a word and its reverse with two different letters: NO/ON, and others such as AM/MA
    const words = [
      ['X', 'Y'],
      ['Y', 'X'],
    ];
    expect(countSubstitutions(words, {}, 3).count).toBeGreaterThanOrEqual(2);
    // N? must be NO (the only two-letter word starting with N whose reverse is a word), so Y = O
    const c = countSubstitutions(words, { X: 'N' });
    expect(c.count).toBe(1);
    expect(c.first).toEqual({ X: 'N', Y: 'O' });
  });
});

describe('number codes with the dashes lost', () => {
  it('11525 splits six ways and only 11·5·25 = KEY is a word', () => {
    // 1·1·5·2·5 AAEBE, 1·1·5·25 AAEY, 1·15·2·5 AOBE, 1·15·25 AOY, 11·5·2·5 KEBE, 11·5·25 KEY
    expect(splitNumbers('11525').sort()).toEqual(['AAEBE', 'AAEY', 'AOBE', 'AOY', 'KEBE', 'KEY']);
  });

  it('2085 can only be 20·8·5 = THE (a 0 cannot stand alone; 85 is too big)', () => {
    expect(splitNumbers('2085')).toEqual(['THE']);
  });

  it('22118954 is both BURIED (2·21·18·9·5·4) and VARIED (22·1·18·9·5·4), so such a block is never used', () => {
    const s = splitNumbers('22118954');
    expect(s).toContain('BURIED');
    expect(s).toContain('VARIED');
  });
});

describe('Vigenère', () => {
  it('MEET AT NOON with the key KEY is WICD ER XSMX', () => {
    // M+K = 12+10 = 22 W; E+E = 8 I; E+Y = 28 → 2 C; T+K = 29 → 3 D; A+E = 4 E; T+Y = 43 → 17 R;
    // N+K = 23 X; O+E = 18 S; O+Y = 38 → 12 M; N+K = 23 X
    expect(vigenere('MEET AT NOON', 'KEY', 1)).toBe('WICD ER XSMX');
    expect(vigenere('WICD ER XSMX', 'KEY', -1)).toBe('MEET AT NOON');
  });

  it('a longer message under a 3-letter key has one reading over every key of 1 to 3 letters', () => {
    const code = vigenere('THE KEY IS UNDER THE BLUE STONE', 'OWL', 1);
    const r = vigenereReadings(code, 3);
    expect(r).toEqual([{ key: 'OWL', text: 'THE KEY IS UNDER THE BLUE STONE' }]);
  });
});

describe('rail fence', () => {
  it('MEET AT NINE on 3 rails is MANE TT IEEN', () => {
    // zigzag rails for 10 letters: 0 1 2 1 0 1 2 1 0 1
    // rail 1: M A N; rail 2: E T T I E; rail 3: E N → MANETTIEEN, cut back to 4 + 2 + 4 letters
    expect(railOf(10, 3)).toEqual([0, 1, 2, 1, 0, 1, 2, 1, 0, 1]);
    expect(railEncrypt('MEET AT NINE', 3)).toBe('MANE TT IEEN');
    expect(railDecrypt('MANE TT IEEN', 3)).toBe('MEET AT NINE');
  });
});
