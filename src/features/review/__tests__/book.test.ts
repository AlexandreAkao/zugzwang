import { Chess } from 'chess.js';
import { describe, expect, it, vi } from 'vitest';
import { setLocale } from '../../../i18n/index.ts';
import { saveGame } from '../../../lib/games';
import { OPENINGS } from '../../openings/data/index.ts';
import { getLines } from '../../openings/model/lines.ts';
import { analyzePositions, buildGameReview, CLASSIFIER_VERSION, hashPgn } from '../analyze';
import { bookKey, createBook, decodeHashes, getLoadedBook, hashKey, loadBook, startsInBook, type OpeningBook } from '../book';
import { BOOK_HASHES, BOOK_SIZE } from '../bookData';
import { buildPuzzles } from '../drills';
import { classLabel } from '../labels';
import { isStaleEntry, loadIndex, loadReview, refreshStaleIndex, saveReview } from '../store';
import { DEFAULT_SETTINGS, emptyClassCounts, type StoredAnalysis } from '../types';
import { fakeEngine, fensOf, SCHOLAR_PGN, SCHOLAR_SANS, type FakeEval } from './testUtils';

vi.mock('../../../lib/storage', async () => (await import('./memoryStorage.ts')).memoryStorage());

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const RUY = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Na5 10. Bc2 c5 11. a3 h6 12. Kh2';

function pgnOf(movetext: string, headers = '[White "Eu"]\n[Black "Oponente"]\n[Result "*"]'): string {
  return `${headers}\n\n${movetext} *`;
}

async function review(movetext: string, table: Record<string, FakeEval> = {}, book?: OpeningBook | null) {
  const pgn = pgnOf(movetext);
  const chess = new Chess();
  chess.loadPgn(pgn);
  const fens = [START, ...chess.history({ verbose: true }).map((m) => m.after)];
  const positions = await analyzePositions(fens, fakeEngine(table), DEFAULT_SETTINGS);
  return buildGameReview('g', pgn, positions, DEFAULT_SETTINGS, '2024-01-01T00:00:00.000Z', book === undefined ? {} : { book });
}

describe('opening book data', () => {
  it('loads lazily and finds positions by hash', async () => {
    expect(getLoadedBook()).toBeNull();
    const book = await loadBook();
    expect(getLoadedBook()).toBe(book);
    expect(book.size).toBe(BOOK_SIZE);
    expect(book.size).toBeGreaterThan(7000);
    expect(BOOK_HASHES.length).toBeLessThan(150 * 1024);

    const after = (sans: string[]) => fensOf(sans).at(-1)!;
    expect(book.has(START)).toBe(true);
    expect(book.has(after(['e4']))).toBe(true);
    expect(book.has(after(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7']))).toBe(true);
    expect(book.has(after(['e4', 'e5', 'Nf3', 'Nf6', 'Ng1']))).toBe(false);
    expect(book.has(after(['a3', 'h6', 'Ra2', 'Rh7']))).toBe(false);
    // Transposition-friendly key: en passant square and move counters are ignored.
    expect(bookKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')).toBe(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq',
    );
    expect(book.has('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 5 9')).toBe(true);
    expect(startsInBook(START, book)).toBe(true);
    expect(startsInBook('8/8/4k3/8/8/4K3/8/8 w - - 0 1', book)).toBe(false);
  });

  it('hashes with 32-bit FNV-1a and decodes the sorted list', () => {
    expect(hashKey('')).toBe(0x811c9dc5);
    expect(hashKey('a')).toBe(0xe40c292c);
    const list = decodeHashes(BOOK_HASHES);
    expect(list.length).toBe(BOOK_SIZE);
    for (let i = 1; i < list.length; i++) expect(list[i]).toBeGreaterThan(list[i - 1]);
    const tiny = createBook(new Uint32Array([hashKey(bookKey(START))]));
    expect(tiny.has(START)).toBe(true);
    expect(tiny.has(fensOf(['e4']).at(-1)!)).toBe(false);
  });

  it('contains every position of the app’s opening courses', async () => {
    const book = await loadBook();
    for (const opening of OPENINGS) {
      for (const line of getLines(opening)) {
        for (const fen of fensOf(line.sans)) expect(book.has(fen), `${opening.id}: ${line.sans.join(' ')}`).toBe(true);
      }
    }
  });
});

describe('book moves in the review', () => {
  it('labels the opening of a Ruy Lopez as book, as a contiguous prefix', async () => {
    const book = await loadBook();
    const r = await review(RUY, {}, book);
    const cls = r.moves.map((m) => m.classification);
    // 1.e4 … 10…c5 is all Chigorin main line; 11.a3 leaves the book.
    expect(cls.slice(0, 20).every((c) => c === 'book')).toBe(true);
    expect(cls[20]).not.toBe('book');
    expect(cls.slice(20).includes('book')).toBe(false);
    expect(r.counts.white.book).toBe(10);
    expect(r.counts.black.book).toBe(10);
    expect(r.withBook).toBe(true);
    // Book moves carry no explanation.
    expect(r.moves[0].reasons).toEqual([]);
  });

  it('stops the prefix at the first non-book move, even if the game returns to a book position', async () => {
    const book = await loadBook();
    // 2…Nf6 (Petrov) is book; 3.Ng1 is not; 3…Ng8 4.Nf3 repeats the position after 2.Nf3, but the prefix is broken.
    expect(book.has(fensOf(['e4', 'e5', 'Nf3']).at(-1)!)).toBe(true);
    const r = await review('1. e4 e5 2. Nf3 Nf6 3. Ng1 Ng8 4. Nf3', {}, book);
    expect(r.moves.map((m) => m.classification === 'book')).toEqual([true, true, true, true, false, false, false]);
  });

  it('does not call a blunder book (Fool’s Mate line of the dataset)', async () => {
    const book = await loadBook();
    const fens = fensOf(['f3', 'e5', 'g4', 'Qh4#']);
    expect(book.has(fens[3])).toBe(true); // 2.g4 is in the Lichess file ("Barnes Opening: Fool's Mate")
    const r = await review(
      '1. f3 e5 2. g4 Qh4#',
      {
        [fens[2]]: { score: { type: 'cp', value: -60 }, pv: ['b1c3'] },
        [fens[3]]: { score: { type: 'mate', value: -1 }, pv: ['d8h4'] },
      },
      book,
    );
    expect(r.moves.map((m) => m.classification)).toEqual(['book', 'book', 'blunder', 'best']);
  });

  it('scholar’s mate: book until the blunder, which stays a blunder', async () => {
    const book = await loadBook();
    const fens = fensOf(SCHOLAR_SANS);
    const r = await review('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#', {
      [fens[5]]: { score: { type: 'cp', value: 10 }, pv: ['g7g6', 'h5f3'] },
      [fens[6]]: { score: { type: 'mate', value: 1 }, pv: ['h5f7'] },
    }, book);
    const cls = r.moves.map((m) => m.classification);
    expect(cls[0]).toBe('book');
    expect(cls[5]).toBe('blunder');
    expect(cls[6]).not.toBe('book');
  });

  it('without the book (null) no move is book', async () => {
    const r = await review(RUY, {}, null);
    expect(r.moves.some((m) => m.classification === 'book')).toBe(false);
    expect(r.withBook).toBe(false);
  });
});

describe('old cached reviews', () => {
  it('get the new classes and an upgraded index entry without re-analysis', async () => {
    const fens = fensOf(SCHOLAR_SANS);
    const positions = await analyzePositions(
      fens,
      fakeEngine({
        [fens[5]]: { score: { type: 'cp', value: 10 }, pv: ['g7g6', 'h5f3'] },
        [fens[6]]: { score: { type: 'mate', value: 1 }, pv: ['h5f7'] },
      }),
      DEFAULT_SETTINGS,
    );
    const game = saveGame({ pgn: SCHOLAR_PGN, white: 'Alice', black: 'Bob', result: '1-0', playerColor: 'black', source: 'pgn', playedAt: null })!;
    const analysis: StoredAnalysis = {
      version: 1,
      gameId: game.id,
      pgnHash: hashPgn(game.pgn),
      analyzedAt: '2023-05-01T00:00:00.000Z',
      settings: DEFAULT_SETTINGS,
      positions,
    };
    saveReview(game, analysis);
    // Rewrite the index entry the way the previous version stored it: six buckets, no `classifier`.
    const { saveJSON } = await import('../../../lib/storage');
    const idx = loadIndex();
    const old = idx[game.id];
    const counts6 = (c: Record<string, number>) => ({ best: c.best + c.book, excellent: c.excellent, good: c.good, inaccuracy: c.inaccuracy, mistake: c.mistake, blunder: c.blunder });
    const legacy = { ...old, counts: { white: counts6(old.counts.white), black: counts6(old.counts.black) } } as typeof old;
    delete legacy.classifier;
    saveJSON('review:index', { [game.id]: legacy });
    expect(isStaleEntry(loadIndex()[game.id], true)).toBe(true);

    await loadBook();
    const r = loadReview(game);
    expect(r?.moves[0].classification).toBe('book');
    expect(r?.moves[5].classification).toBe('blunder');
    const upgraded = loadIndex()[game.id];
    expect(upgraded.classifier).toBe(CLASSIFIER_VERSION);
    expect(upgraded.counts.white.book).toBeGreaterThan(0);
    expect(Object.keys(upgraded.counts.black).sort()).toEqual(Object.keys(emptyClassCounts()).sort());
    expect(await refreshStaleIndex()).toBe(0);
    expect(buildPuzzles([game], loadIndex()).map((p) => p.ply)).toEqual([6]);
    setLocale('en');
    expect(classLabel('book')).toBe('Book');
    setLocale('pt-BR');
    expect(classLabel('book')).toBe('Teórico');
  });

  it('refreshStaleIndex upgrades entries of games that were never reopened', async () => {
    await loadBook();
    const pgn = pgnOf(RUY, '[White "Ana"]\n[Black "Bia"]\n[Result "*"]');
    const chess = new Chess();
    chess.loadPgn(pgn);
    const fens = [START, ...chess.history({ verbose: true }).map((m) => m.after)];
    const positions = await analyzePositions(fens, fakeEngine(), DEFAULT_SETTINGS);
    const game = saveGame({ pgn, white: 'Ana', black: 'Bia', result: '*', playerColor: 'white', source: 'pgn', playedAt: null })!;
    saveReview(game, { version: 1, gameId: game.id, pgnHash: hashPgn(game.pgn), analyzedAt: '2023-06-01T00:00:00.000Z', settings: DEFAULT_SETTINGS, positions });
    const { saveJSON } = await import('../../../lib/storage');
    const idx = loadIndex();
    delete idx[game.id].classifier;
    idx[game.id].counts.white.book = 0;
    saveJSON('review:index', idx);
    expect(await refreshStaleIndex()).toBe(1);
    expect(loadIndex()[game.id].counts.white.book).toBe(10);
  });
});
