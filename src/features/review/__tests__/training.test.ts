import { describe, expect, it } from 'vitest';
import type { StoredGame } from '../../../lib/games';
import { FILTER_THEMES, isFilterTheme } from '../../tactics/themes';
import { computeInsights, UNKNOWN_OPENING_KEY } from '../insights';
import {
  courseCoverage,
  courseForGame,
  coursesByOpening,
  ecoOfPgn,
  mateTheme,
  normalizeEco,
  themeForMistake,
  themeForMotif,
} from '../training';
import { OPENINGS } from '../../openings/data/index.ts';
import { emptyClassCounts, emptyPhaseCounts, type MistakeRecord, type Motif, type ReviewIndexEntry } from '../types';

const course = (opening: string | null, color: 'white' | 'black' | null, eco?: string) =>
  courseForGame({ opening, color, eco })?.id ?? null;

describe('courseForGame', () => {
  it('matches the course about the opening family, for the side the user played', () => {
    expect(course('Caro-Kann Defense: Advance Variation', 'black')).toBe('caro-kann');
    expect(course('Sicilian Defense: Najdorf Variation', 'black')).toBe('siciliana');
    expect(course('French Defense: Winawer Variation', 'black')).toBe('francesa');
    expect(course("King's Indian Defense: Classical Variation", 'black')).toBe('india-do-rei');
    expect(course('Italian Game: Giuoco Pianissimo', 'white')).toBe('italiana');
    expect(course('Ruy Lopez: Berlin Defense', 'white')).toBe('espanhola');
    expect(course('Spanish Game: Closed', 'white')).toBe('espanhola');
    expect(course('London System', 'white')).toBe('londres');
  });

  it('understands pt-BR family names (games detected from their first moves)', () => {
    expect(course('Defesa Francesa', 'black')).toBe('francesa');
    expect(course('Abertura Italiana', 'white')).toBe('italiana');
    expect(course('Sistema Londres', 'white')).toBe('londres');
  });

  it('uses a course that faces the opening from the other side', () => {
    // As White against the Sicilian or the Caro-Kann: the 1.e4 repertoire.
    expect(course('Sicilian Defense: Najdorf Variation', 'white')).toBe('repertorio-e4');
    expect(course('Caro-Kann Defense', 'white')).toBe('repertorio-e4');
    // As Black against the Italian or the Ruy Lopez: the 1...e5 course.
    expect(course('Italian Game: Two Knights Defense', 'black')).toBe('jogo-aberto');
    expect(course('Ruy Lopez: Morphy Defense', 'black')).toBe('jogo-aberto');
    // Lines of a course reaching another family: the Italian course covers the Two Knights and the Petrov.
    expect(course('Two Knights Defense', 'white')).toBe('italiana');
    expect(course("Petrov's Defense: Classical Attack", 'white')).toBe('italiana');
    expect(course("Queen's Gambit Declined: Orthodox Defense", 'white')).toBe('gambito-da-dama');
    expect(course('Slav Defense', 'white')).toBe('gambito-da-dama');
  });

  it('finds a course named in the variation', () => {
    expect(course("Queen's Pawn Game: London System", 'white')).toBe('londres');
    // The King's Indian course has a line against the London.
    expect(course("Queen's Pawn Game: London System", 'black')).toBe('india-do-rei');
  });

  it('falls back to the ECO code, narrowest course range first', () => {
    expect(course(null, 'black', 'B12')).toBe('caro-kann');
    expect(course(null, 'white', 'C55')).toBe('italiana');
    expect(course('Some Unknown Opening', 'white', 'c20')).toBe('repertorio-e4');
    expect(course(null, 'black', 'E62')).toBe('india-do-rei');
  });

  it('returns null when no course fits', () => {
    expect(course("Queen's Gambit Declined", 'black')).toBeNull();
    expect(course('Dutch Defense', 'black', 'A80')).toBeNull();
    expect(course('English Opening', 'white', 'A20')).toBeNull();
    expect(course(null, 'white')).toBeNull();
    expect(course(null, 'white', 'Z99')).toBeNull();
  });

  it('considers both sides when the color is unknown', () => {
    expect(course('Caro-Kann Defense', null)).toBe('caro-kann');
    expect(course('Italian Game', null)).toBe('italiana');
  });

  it('derives what each course covers from its own lines', () => {
    const byId = new Map(OPENINGS.map((o) => [o.id, o]));
    expect([...courseCoverage(byId.get('jogo-aberto')!).keys()]).toEqual(expect.arrayContaining(['Italian Game', 'Ruy Lopez', 'Scotch Game']));
    expect([...courseCoverage(byId.get('repertorio-e4')!).keys()]).toEqual(expect.arrayContaining(['Sicilian Defense', 'French Defense']));
  });
});

describe('ECO helpers', () => {
  it('normalizes and reads ECO codes', () => {
    expect(normalizeEco(' b90 ')).toBe('B90');
    expect(normalizeEco('?')).toBeNull();
    expect(normalizeEco(undefined)).toBeNull();
    expect(ecoOfPgn('[Event "x"]\n[ECO "C50"]\n\n1. e4 e5 *')).toBe('C50');
    expect(ecoOfPgn('1. e4 e5 *')).toBeNull();
  });
});

function game(id: string, over: Partial<StoredGame>): StoredGame {
  return {
    id,
    pgn: `1. e4 *`,
    white: 'me',
    black: 'them',
    result: '1-0',
    playerColor: 'white',
    source: 'pgn',
    playedAt: null,
    importedAt: '2024-01-01T00:00:00.000Z',
    opening: null,
    ...over,
  };
}

function entry(gameId: string, mistakes: MistakeRecord[] = []): ReviewIndexEntry {
  const counts = { white: emptyClassCounts(), black: emptyClassCounts() };
  for (const m of mistakes) counts[m.color][m.classification]++;
  return {
    gameId,
    analyzedAt: '2024-01-02T00:00:00.000Z',
    plies: 40,
    accuracy: { white: 80, black: 80 },
    counts,
    phaseMoves: { white: { ...emptyPhaseCounts(), middlegame: 20 }, black: { ...emptyPhaseCounts(), middlegame: 20 } },
    mistakes,
  };
}

describe('coursesByOpening', () => {
  it('maps each opening family of the breakdown to the course most of its games match', () => {
    const games = [
      game('a', { opening: 'Sicilian Defense: Najdorf Variation', playerColor: 'black' }),
      game('b', { opening: 'Sicilian Defense: Dragon Variation', playerColor: 'black' }),
      game('c', { opening: 'Sicilian Defense: Alapin Variation', playerColor: 'white' }),
      game('d', { opening: 'Dutch Defense', playerColor: 'black' }),
      game('e', { opening: null, playerColor: 'black', pgn: '[ECO "B13"]\n\n1. e4 c6 *' }),
      // Skipped: no review, or no color.
      game('f', { opening: 'French Defense', playerColor: 'black' }),
      game('g', { opening: 'Caro-Kann Defense', playerColor: null }),
    ];
    const index = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'g'].map((id) => [id, entry(id)]));
    const map = coursesByOpening(games, index);
    expect(map.get('Sicilian Defense')?.id).toBe('siciliana');
    expect(map.get(UNKNOWN_OPENING_KEY)?.id).toBe('caro-kann');
    expect(map.has('Dutch Defense')).toBe(false);
    expect(map.has('French Defense')).toBe(false);
    expect(map.has('Caro-Kann Defense')).toBe(false);
  });
});

describe('tactics theme for a mistake pattern', () => {
  it('maps mate distances to the mate themes of the filter', () => {
    expect(mateTheme(1)).toBe('mateIn1');
    expect(mateTheme(2)).toBe('mateIn2');
    expect(mateTheme(3)).toBe('mateIn3');
    expect(mateTheme(7)).toBe('mateIn3');
    expect(mateTheme(-1)).toBe('mateIn1');
    expect(mateTheme(null)).toBe('mateIn2');
  });

  it('maps motifs to themes', () => {
    expect(themeForMotif('hanging_piece')).toBe('hangingPiece');
    expect(themeForMotif('missed_tactic')).toBe('fork');
    expect(themeForMotif('missed_mate', 1)).toBe('mateIn1');
    expect(themeForMotif('allowed_mate', 2)).toBe('mateIn2');
    expect(themeForMotif('material_loss')).toBeNull();
    expect(themeForMotif('bad_trade')).toBeNull();
    expect(themeForMotif('lost_advantage')).toBeNull();
  });

  it('only ever links to themes offered in the tactics filter', () => {
    const motifs: Motif[] = ['hanging_piece', 'material_loss', 'bad_trade', 'missed_mate', 'allowed_mate', 'lost_advantage', 'missed_tactic'];
    for (const motif of motifs) {
      for (const n of [null, 1, 2, 3, 9]) {
        const theme = themeForMotif(motif, n);
        if (theme !== null) expect(FILTER_THEMES).toContain(theme);
      }
    }
  });

  it('picks the most specific pattern of a single move', () => {
    const base = { motifs: [] as Motif[], missedMate: null, allowedMate: null };
    expect(themeForMistake({ ...base, motifs: ['missed_mate', 'missed_tactic'], missedMate: 1 })).toBe('mateIn1');
    expect(themeForMistake({ ...base, motifs: ['allowed_mate'], allowedMate: 3 })).toBe('mateIn3');
    expect(themeForMistake({ ...base, motifs: ['lost_advantage', 'hanging_piece', 'missed_tactic'] })).toBe('hangingPiece');
    expect(themeForMistake({ ...base, motifs: ['missed_tactic', 'lost_advantage'] })).toBe('fork');
    expect(themeForMistake({ ...base, motifs: ['material_loss', 'lost_advantage'] })).toBeNull();
    // Mate fields count even without the motif (older reviews).
    expect(themeForMistake({ ...base, missedMate: 2 })).toBe('mateIn2');
    expect(isFilterTheme(themeForMistake({ ...base, allowedMate: 1 })!)).toBe(true);
  });
});

describe('insights motif stats', () => {
  it('report the most frequent mate distance of mate motifs', () => {
    const mk = (ply: number, over: Partial<MistakeRecord>): MistakeRecord => ({
      ply,
      moveNumber: ply,
      color: 'white',
      san: 'Kh1',
      uci: 'g1h1',
      piece: 'k',
      classification: 'blunder',
      phase: 'middlegame',
      motifs: [],
      winLoss: 40,
      winBefore: 60,
      winAfter: 20,
      fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      evalBefore: { type: 'cp', value: 0 },
      evalAfter: { type: 'cp', value: -500 },
      bestMove: null,
      bestSan: null,
      bestLineSan: [],
      goodMoves: [],
      missedMate: null,
      allowedMate: null,
      reasons: [],
      ...over,
    });
    const mistakes = [
      mk(11, { motifs: ['allowed_mate'], allowedMate: 2 }),
      mk(13, { motifs: ['allowed_mate'], allowedMate: 1 }),
      mk(15, { motifs: ['allowed_mate'], allowedMate: 2 }),
      mk(17, { motifs: ['missed_mate'], missedMate: 3 }),
      mk(19, { motifs: ['hanging_piece'] }),
    ];
    const ins = computeInsights([game('a', { opening: 'Italian Game' })], { a: entry('a', mistakes) });
    const byMotif = Object.fromEntries(ins.motifs.map((m) => [m.motif, m]));
    expect(byMotif.allowed_mate.mateIn).toBe(2);
    expect(byMotif.missed_mate.mateIn).toBe(3);
    expect(byMotif.hanging_piece.mateIn).toBeNull();
  });
});
