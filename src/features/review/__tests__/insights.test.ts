import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getGame, saveGame, type StoredGame } from '../../../lib/games';
import { backfillOpenings } from '../importGames';
import { analyzePositions, buildGameReview, hashPgn, toIndexEntry } from '../analyze';
import { computeInsights, resultFor, withOpening } from '../insights';
import {
  buildPuzzles,
  checkDrillMove,
  drillStats,
  duePuzzles,
  gradeDrill,
  isDue,
  loadDrillStates,
  matchingDrills,
  recheckDrillMove,
  recordDrillResult,
} from '../drills';
import { saveJSON } from '../../../lib/storage';
import { deleteReview, loadIndex, loadReview, loadSettings, rememberUsername, saveReview, saveSettings } from '../store';
import { DEFAULT_SETTINGS, emptyClassCounts, emptyPhaseCounts, type ChanceRecord, type MistakeRecord, type ReviewIndexEntry } from '../types';
import { fakeEngine, fensOf, SCHOLAR_PGN, SCHOLAR_SANS, type FakeEval } from './testUtils';

vi.mock('../../../lib/storage', async () => (await import('./memoryStorage.ts')).memoryStorage());

function game(id: string, over: Partial<StoredGame> = {}): StoredGame {
  return {
    id,
    pgn: `pgn-${id}`,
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

function mistake(over: Partial<MistakeRecord>): MistakeRecord {
  return {
    ply: 21,
    moveNumber: 11,
    color: 'white',
    san: 'Nf3',
    uci: 'g1f3',
    piece: 'n',
    classification: 'blunder',
    phase: 'middlegame',
    motifs: ['hanging_piece'],
    winLoss: 30,
    winBefore: 55,
    winAfter: 25,
    fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    evalBefore: { type: 'cp', value: 20 },
    evalAfter: { type: 'cp', value: -300 },
    bestMove: 'e2e4',
    bestSan: 'e4',
    bestLineSan: ['e4', 'e5'],
    goodMoves: ['e2e4', 'd2d4'],
    missedMate: null,
    allowedMate: null,
    explanation: ['Deixou o cavalo pendurado em f3.'],
    ...over,
  };
}

function entry(gameId: string, acc: { white: number | null; black: number | null }, mistakes: MistakeRecord[]): ReviewIndexEntry {
  const counts = { white: emptyClassCounts(), black: emptyClassCounts() };
  for (const m of mistakes) counts[m.color][m.classification]++;
  counts.white.best += 10;
  counts.black.best += 10;
  return {
    gameId,
    analyzedAt: '2024-01-02T00:00:00.000Z',
    plies: 60,
    accuracy: acc,
    counts,
    phaseMoves: {
      white: { ...emptyPhaseCounts(), opening: 10, middlegame: 15, endgame: 5 },
      black: { ...emptyPhaseCounts(), opening: 10, middlegame: 15, endgame: 5 },
    },
    mistakes,
  };
}

const GAMES: StoredGame[] = [
  game('a', { opening: 'Sicilian Defense: Najdorf Variation', playedAt: '2024-03-01T00:00:00.000Z', result: '0-1' }),
  game('b', { opening: 'Sicilian Defense: Alapin', playedAt: '2024-03-03T00:00:00.000Z', playerColor: 'black', white: 'x', black: 'me', result: '0-1' }),
  game('c', { opening: 'Italian Game', playedAt: '2024-03-02T00:00:00.000Z', result: '1/2-1/2' }),
  game('d', { playerColor: null }),
  game('e', { opening: 'French Defense' }), // not reviewed
];

const INDEX: Record<string, ReviewIndexEntry> = {
  a: entry('a', { white: 60, black: 90 }, [
    mistake({ ply: 21 }),
    mistake({ ply: 25, classification: 'mistake', piece: 'q', motifs: ['material_loss'], winLoss: 12 }),
    mistake({ ply: 30, color: 'black', classification: 'blunder', winLoss: 50 }), // opponent's: ignored
  ]),
  b: entry('b', { white: 95, black: 70 }, [
    mistake({ ply: 22, color: 'black', piece: 'b', motifs: ['allowed_mate'], allowedMate: 2, winLoss: 45 }),
    mistake({ ply: 8, color: 'black', classification: 'inaccuracy', phase: 'opening', piece: 'p', motifs: [], winLoss: 6 }),
  ]),
  c: entry('c', { white: 85, black: 80 }, [
    mistake({ ply: 70, phase: 'endgame', classification: 'mistake', piece: 'k', motifs: ['lost_advantage'], winLoss: 11 }),
  ]),
  d: entry('d', { white: 50, black: 50 }, [mistake({})]),
};

describe('insights aggregation', () => {
  it('counts only the user moves in reviewed games with a known color', () => {
    const ins = computeInsights(GAMES, INDEX);
    expect(ins.games).toBe(3);
    expect(ins.gamesWithoutColor).toBe(1);
    expect(ins.avgAccuracy).toBeCloseTo((60 + 70 + 85) / 3, 6);
    expect(ins.counts.blunder).toBe(2);
    expect(ins.counts.mistake).toBe(2);
    expect(ins.counts.inaccuracy).toBe(1);
    expect(ins.blundersPerGame).toBeCloseTo(2 / 3, 6);
    expect(ins.moves).toBe(90);
  });

  it('groups by phase, opening (pt-BR family), piece and motif', () => {
    const ins = computeInsights(GAMES, INDEX);
    const mid = ins.byPhase.find((p) => p.phase === 'middlegame')!;
    expect(mid).toMatchObject({ moves: 45, blunders: 2, mistakes: 1 });
    expect(mid.seriousPer100).toBeCloseTo((3 / 45) * 100, 6);
    expect(ins.byPhase.find((p) => p.phase === 'opening')).toMatchObject({ inaccuracies: 1 });
    expect(ins.byPhase.find((p) => p.phase === 'endgame')).toMatchObject({ mistakes: 1 });

    expect(ins.byOpening[0]).toMatchObject({ name: 'Defesa Siciliana', games: 2, blunders: 2, mistakes: 1, wins: 1, losses: 1 });
    expect(ins.byOpening[0].avgAccuracy).toBeCloseTo(65, 6);
    expect(ins.byOpening[1]).toMatchObject({ name: 'Abertura Italiana', games: 1, draws: 1 });

    expect(ins.byPiece.map((p) => p.piece)).toEqual(['n', 'b', 'q', 'k', 'p']);
    expect(ins.motifs[0]).toMatchObject({ motif: 'hanging_piece', count: 1 });
    expect(ins.motifs.map((m) => m.motif).sort()).toEqual(['allowed_mate', 'hanging_piece', 'lost_advantage', 'material_loss']);
  });

  it('builds a chronological accuracy trend and the worst positions', () => {
    const ins = computeInsights(GAMES, INDEX);
    expect(ins.trend.map((t) => t.gameId)).toEqual(['a', 'c', 'b']);
    expect(ins.trend[0]).toMatchObject({ accuracy: 60, opponent: 'them', result: 'loss' });
    expect(ins.trend[2]).toMatchObject({ accuracy: 70, opponent: 'x', result: 'win' });
    expect(ins.worst.map((w) => `${w.gameId}:${w.ply}`)).toEqual(['b:22', 'a:21', 'a:25', 'c:70']);
    expect(ins.worst[0]).toMatchObject({ opponent: 'x', opening: 'Sicilian Defense: Alapin' });
  });

  it('phrases the top weakness', () => {
    expect(computeInsights(GAMES, INDEX).topWeakness).toBe('Blunders no meio-jogo com a Defesa Siciliana');
    expect(computeInsights([], {}).topWeakness).toBeNull();
    const clean = { a: entry('a', { white: 99, black: 99 }, []) };
    expect(computeInsights([GAMES[0]], clean).topWeakness).toBeNull();
    expect(withOpening('Gambito da Dama')).toBe('com o Gambito da Dama');
    expect(resultFor('1-0', 'black')).toBe('loss');
  });
});

describe("the opponent's mistakes", () => {
  const chances = (white: ChanceRecord[], black: ChanceRecord[] = []) => ({ mistakesOf: 'white' as const, chances: { white, black } });

  it('adds up the chances of the user and the kinds that got away', () => {
    const index = {
      a: { ...INDEX.a, ...chances([{ ply: 20, kind: 'mate', taken: false }, { ply: 24, kind: 'material', taken: true }], [{ ply: 11, kind: 'other', taken: false }]) },
      c: { ...INDEX.c, ...chances([{ ply: 30, kind: 'mate', taken: false }, { ply: 40, kind: 'other', taken: false }]) },
      d: { ...INDEX.d, ...chances([{ ply: 30, kind: 'mate', taken: false }]) }, // the user's color is unknown
    };
    expect(computeInsights(GAMES, index).chances).toEqual({ total: 4, taken: 1, missed: { material: 0, mate: 2, other: 1 } });
    expect(computeInsights([], {}).chances).toEqual({ total: 0, taken: 0, missed: { material: 0, mate: 0, other: 0 } });
  });

  it('counts a review the update to the smaller index has not reached', () => {
    // Ply 20 hangs a piece and leaves White winning; White's blunder at 21 lets it go.
    const old = { a: entry('a', { white: 60, black: 90 }, [mistake({ ply: 20, color: 'black', winAfter: 20 }), mistake({ ply: 21 })]) };
    expect(computeInsights(GAMES, old).chances).toEqual({ total: 1, taken: 0, missed: { material: 1, mate: 0, other: 0 } });
    expect(buildPuzzles(GAMES, old).map((p) => [p.id, p.chance])).toEqual([['a:21', 'material']]);
    // The game ended with the mistake: nobody answered it.
    const last = { a: { ...old.a, plies: 20, mistakes: [old.a.mistakes[0]] } };
    expect(computeInsights(GAMES, last).chances.total).toBe(0);
  });

  it('marks and filters the drills that answer a chance', () => {
    const index = { a: { ...INDEX.a, ...chances([{ ply: 20, kind: 'mate', taken: false }]) } };
    const puzzles = buildPuzzles(GAMES, index);
    expect(puzzles.map((p) => [p.ply, p.chance])).toEqual([[21, 'mate'], [25, null]]);
    expect(matchingDrills(puzzles, { chance: 'mate' }).map((p) => p.ply)).toEqual([21]);
    expect(matchingDrills(puzzles, { chance: 'material' })).toEqual([]);
    // A drill can also come from a softened class, whose reply counts as punishing.
    const taken = { a: { ...INDEX.a, ...chances([{ ply: 20, kind: 'mate', taken: true }]) } };
    expect(buildPuzzles(GAMES, taken).map((p) => p.chance)).toEqual([null, null]);
  });
});

describe('games against the bot', () => {
  const bots = GAMES.map((g) => (g.id === 'a' ? { ...g, source: 'bot' as const } : g));

  it('stay out of every figure', () => {
    const ins = computeInsights(bots, INDEX);
    expect(ins).toEqual({ ...computeInsights(GAMES.filter((g) => g.id !== 'a'), INDEX), gamesAgainstBot: 1 });
    expect(ins).toMatchObject({ games: 2, gamesWithoutColor: 1 });
    expect(computeInsights(GAMES, INDEX).gamesAgainstBot).toBe(0);
  });

  it('ask for the color first: without it they are not in the drills either', () => {
    const colorless = GAMES.map((g) => (g.id === 'd' ? { ...g, source: 'bot' as const } : g));
    expect(computeInsights(colorless, INDEX)).toMatchObject({ gamesAgainstBot: 0, gamesWithoutColor: 1 });
  });

  it('stay in the drills', () => {
    expect(buildPuzzles(bots, INDEX).map((p) => p.id)).toEqual(buildPuzzles(GAMES, INDEX).map((p) => p.id));
  });
});

describe('drills', () => {
  it('turns serious mistakes of the user into puzzles', () => {
    const puzzles = buildPuzzles(GAMES, INDEX);
    expect(puzzles.map((p) => p.id).sort()).toEqual(['a:21', 'a:25', 'b:22', 'c:70']);
    const p = puzzles.find((x) => x.id === 'b:22')!;
    expect(p).toMatchObject({ color: 'black', bestMove: 'e2e4', opponent: 'x', playedSan: 'Nf3' });
  });

  it('an objective mistake that gives up material stays a drill', () => {
    const idx = (m: Partial<MistakeRecord>) => ({ a: entry('a', { white: 60, black: 90 }, [mistake({ ply: 9, classification: 'inaccuracy', winLoss: 11, judged: 'mistake', ...m })]) });
    expect(buildPuzzles([GAMES[0]], idx({ materialLost: 1 })).map((p) => p.id)).toEqual(['a:9']);
    expect(buildPuzzles([GAMES[0]], idx({ materialLost: 0 }))).toEqual([]);
  });

  it('old index entries build drills by the old rule', () => {
    const old = { ...entry('a', { white: 60, black: 90 }, [mistake({ ply: 9 }), mistake({ ply: 11, classification: 'inaccuracy', winLoss: 6 })]), classifier: 4 };
    expect(buildPuzzles([GAMES[0]], { a: old }).map((p) => p.id)).toEqual(['a:9']);
  });

  it('puzzles carry the rated loss', () => {
    const idx = { a: entry('a', { white: 60, black: 90 }, [mistake({ ply: 9, winLoss: 30, ratedWinLoss: 12 }), mistake({ ply: 11, winLoss: 30 })]) };
    const [rated, legacy] = buildPuzzles([GAMES[0]], idx);
    expect(rated.ratedWinLoss).toBe(12);
    expect(legacy.ratedWinLoss).toBe(30);
  });

  it('schedules with Leitner boxes', () => {
    const now = new Date(2024, 4, 1, 23, 59);
    const s1 = gradeDrill(undefined, true, now);
    expect(s1).toMatchObject({ box: 1, attempts: 1, successes: 1, lastResult: 'pass', due: new Date(2024, 4, 2).toISOString() });
    const s2 = gradeDrill(s1, true, now);
    expect(s2.box).toBe(2);
    expect(s2.due).toBe(new Date(2024, 4, 4).toISOString());
    const s3 = gradeDrill(s2, false, now);
    expect(s3).toMatchObject({ box: 0, attempts: 3, successes: 2, lastResult: 'fail', due: now.toISOString() });
    let s = s1;
    for (let i = 0; i < 10; i++) s = gradeDrill(s, true, now);
    expect(s.box).toBe(5);
  });

  it('lists due puzzles (failed first, then new by severity) and stats', () => {
    const now = new Date('2024-05-01T12:00:00.000Z');
    const puzzles = buildPuzzles(GAMES, INDEX);
    const states = {
      'a:21': gradeDrill(undefined, true, now), // due tomorrow
      'c:70': gradeDrill(undefined, false, now), // failed, due now
    };
    const due = duePuzzles(puzzles, states, now);
    expect(due.map((p) => p.id)).toEqual(['c:70', 'b:22', 'a:25']);
    expect(drillStats(puzzles, states, now)).toEqual({ total: 4, due: 3, fresh: 2, waiting: 0, mastered: 0 });
    expect(duePuzzles(puzzles, states, new Date('2024-05-03T00:00:00.000Z')).map((p) => p.id)).toContain('a:21');
  });

  it('introduces the ten biggest new mistakes and keeps reviews outside the daily cap', () => {
    const now = new Date(2026, 11, 31, 23, 59);
    const tomorrow = new Date(2027, 0, 1);
    const [base] = buildPuzzles(GAMES, INDEX);
    const puzzles = Array.from({ length: 13 }, (_, i) => ({ ...base, id: String(i), winLoss: i }));
    expect(duePuzzles(puzzles, {}, now).map((p) => p.winLoss)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
    const states = Object.fromEntries(puzzles.slice(3).map((p) => [p.id, gradeDrill(undefined, true, now)]));
    states['3'] = gradeDrill(states['3'], false, now);
    const old = gradeDrill(undefined, true, new Date(2026, 11, 30));
    delete old.introducedAt;
    states['0'] = gradeDrill(old, false, now);
    expect(duePuzzles(puzzles, states, now).map((p) => p.id)).toEqual(['3', '0']);
    expect(drillStats(puzzles, states, now)).toMatchObject({ due: 2, fresh: 2, waiting: 2 });
    expect(duePuzzles(puzzles, states, tomorrow)).toHaveLength(13);
    expect(drillStats(puzzles, states, tomorrow)).toMatchObject({ due: 13, waiting: 0 });
  });

  it('uses local midnight even for reviews saved with a later time of day', () => {
    const now = new Date(2026, 11, 31, 23, 59);
    const saved = { ...gradeDrill(undefined, true, now), due: new Date(2027, 0, 1, 22).toISOString() };
    expect(isDue(saved, now)).toBe(false);
    expect(isDue(saved, new Date(2027, 0, 1))).toBe(true);
  });

  it('keeps the current box after a hint and schedules tomorrow even in box zero', () => {
    const now = new Date(2026, 11, 31, 23, 59);
    const learned = gradeDrill(undefined, true, new Date(2026, 11, 30));
    for (const prev of [undefined, learned]) {
      const result = gradeDrill(prev, true, now, true);
      expect(result.box).toBe(prev?.box ?? 0);
      expect(isDue(result, now)).toBe(false);
      expect(isDue(result, new Date(2027, 0, 1))).toBe(true);
    }
  });

  it('accepts a stored loss of exactly five points but rejects a larger one', () => {
    const [p] = buildPuzzles(GAMES, INDEX);
    expect(checkDrillMove({ ...p, winLoss: 5 }, p.playedUci)).toBe('good');
    expect(checkDrillMove({ ...p, winLoss: 5.01 }, p.playedUci)).toBe('played');
  });

  it('checks moves against stored lines and re-checks unknown moves with the engine', async () => {
    const [p] = buildPuzzles(GAMES, INDEX).filter((x) => x.id === 'a:21');
    expect(checkDrillMove(p, 'e2e4')).toBe('best');
    expect(checkDrillMove(p, 'd2d4')).toBe('good');
    expect(checkDrillMove(p, 'g1f3')).toBe('played');
    expect(checkDrillMove(p, 'c2c4')).toBe('unknown');

    const afterC4 = 'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq - 0 1';
    const afterA4 = 'rnbqkbnr/pppppppp/8/8/P7/8/1PPPPPPP/RNBQKBNR b KQkq - 0 1';
    const engine = fakeEngine({
      [afterC4]: { score: { type: 'cp', value: -20 }, pv: ['e7e5'] },
      [afterA4]: { score: { type: 'cp', value: -120 }, pv: ['e7e5'] },
    });
    expect((await recheckDrillMove(p, afterC4, engine)).accepted).toBe(true);
    const bad = await recheckDrillMove(p, afterA4, engine);
    expect(bad.accepted).toBe(false);
    expect(bad.winLoss).toBeGreaterThan(5);
  });

  it('persists drill results', () => {
    recordDrillResult('a:21', true, new Date('2024-05-01T00:00:00.000Z'));
    expect(loadDrillStates()['a:21']).toMatchObject({ box: 1, successes: 1 });
  });
});

describe('store (mocked storage)', () => {
  const FENS = fensOf(SCHOLAR_SANS);
  const table: Record<string, FakeEval> = { [FENS[5]]: { score: { type: 'cp', value: 0 }, pv: ['g7g6'] }, [FENS[6]]: { score: { type: 'mate', value: 1 }, pv: ['h5f7'] } };
  const g = game('s', { pgn: SCHOLAR_PGN, playerColor: 'black', white: 'Alice', black: 'Bob' });

  beforeEach(() => {
    deleteReview('s');
    saveJSON('games', [g]);
  });
  afterEach(() => { saveJSON('games', []); });

  it('saves, reloads (cache) and deletes a review', async () => {
    const positions = await analyzePositions(FENS, fakeEngine(table), DEFAULT_SETTINGS);
    const analyzedAt = '2024-01-01T00:00:00.000Z';
    const { review, stored } = saveReview(g, { version: 1, gameId: 's', pgnHash: hashPgn(g.pgn), analyzedAt, settings: DEFAULT_SETTINGS, positions });
    expect(stored).toBe(true);
    expect(loadIndex().s).toEqual(toIndexEntry(review, 'black'));
    const again = loadReview(g);
    expect(again?.moves[5].classification).toBe('blunder');
    // stale cache when the PGN changes
    expect(loadReview({ ...g, pgn: `${g.pgn} ` })).toBeNull();
    // puzzles from the stored index
    expect(buildPuzzles([g], loadIndex()).map((p) => p.id)).toEqual(['s:6']);
    deleteReview('s');
    expect(loadReview(g)).toBeNull();
    expect(loadIndex().s).toBeUndefined();
    void buildGameReview;
  });

  it('validates settings and remembers usernames', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    saveSettings({ depth: 99, movetimeMs: 10, multiPv: 9 });
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    saveSettings({ depth: 18, movetimeMs: 500, multiPv: 3 });
    expect(loadSettings()).toEqual({ depth: 18, movetimeMs: 500, multiPv: 3 });
    rememberUsername('Bob');
    expect(rememberUsername('bob').usernames).toEqual(['Bob']);
  });
});

describe('backfillOpenings (mocked storage)', () => {
  it('names games without an opening and repairs castling debris from old imports', () => {
    const ecoUrl = 'https://www.chess.com/openings/Four-Knights-Game-Glek-Variation-4...Bc5-5.Bg2-O-O-6.O-O';
    const base = { white: 'A', black: 'B', result: '*', playerColor: null, source: 'pgn' as const, playedAt: null };
    const broken = saveGame({ ...base, pgn: `[ECOUrl "${ecoUrl}"]\n\n1. e4 e5 *`, opening: 'Four Knights Game: Glek Variation O O O' })!;
    const missing = saveGame({ ...base, pgn: '1. e4 c5 *', opening: null })!;
    const fine = saveGame({ ...base, pgn: '1. d4 d5 *', opening: 'Custom Name' })!;
    expect(backfillOpenings()).toBe(2);
    expect(getGame(broken.id)?.opening).toBe('Four Knights Game: Glek Variation');
    expect(getGame(missing.id)?.opening).toBe('Defesa Siciliana');
    expect(getGame(fine.id)?.opening).toBe('Custom Name');
    expect(backfillOpenings()).toBe(0);
  });
});
