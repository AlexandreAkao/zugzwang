import { describe, expect, it, vi } from 'vitest';
import { setLocale } from '../../../i18n/index.ts';
import { saveGame, type StoredGame } from '../../../lib/games';
import { analyzePositions, buildGameReview, hashPgn, toIndexEntry } from '../analyze';
import { explainMove, parseLegacyExplanation, recordReasons, renderReason, renderReasons } from '../explain';
import { formatDate, percent, playerName } from '../format';
import { fetchChessComGames, fetchLichessGames, type FetchLike } from '../importers';
import { computeInsights } from '../insights';
import { classLabel, LABELS } from '../labels';
import { displayOpening, familyName, openingFamily, openingFamilyKey, openingFromMoves } from '../openings';
import { parsePgnCollection } from '../pgn';
import { hasLegacyExplanations, loadIndex, loadReview, saveReview } from '../store';
import { getReviewSummary } from '../summary';
import {
  DEFAULT_SETTINGS,
  emptyClassCounts,
  emptyPhaseCounts,
  type MistakeRecord,
  type Reason,
  type ReviewIndexEntry,
  type StoredAnalysis,
} from '../types';
import { fakeEngine, fensOf, SCHOLAR_PGN, SCHOLAR_SANS, type FakeEval } from './testUtils';

vi.mock('../../../lib/storage', async () => (await import('./memoryStorage.ts')).memoryStorage());

const FENS = fensOf(SCHOLAR_SANS);

/** Scholar's mate: every move is the engine's choice except 3...Nf6?? (allows mate in 1). */
function scholarTable(): Record<string, FakeEval> {
  return {
    [FENS[0]]: { score: { type: 'cp', value: 30 }, pv: ['e2e4', 'e7e5'] },
    [FENS[1]]: { score: { type: 'cp', value: 30 }, pv: ['e7e5'] },
    [FENS[2]]: { score: { type: 'cp', value: 30 }, pv: ['f1c4'] },
    [FENS[3]]: { score: { type: 'cp', value: 20 }, pv: ['b8c6'] },
    [FENS[4]]: { score: { type: 'cp', value: 20 }, pv: ['d1h5'] },
    [FENS[5]]: { score: { type: 'cp', value: 10 }, pv: ['g7g6', 'h5f3', 'g8f6'] },
    [FENS[6]]: { score: { type: 'mate', value: 1 }, pv: ['h5f7'] },
  };
}

describe('classification and domain labels (en)', () => {
  it('translates every classification', () => {
    expect((['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'] as const).map((c) => classLabel(c, 'en'))).toEqual([
      'Best',
      'Excellent',
      'Good',
      'Inaccuracy',
      'Mistake',
      'Blunder',
    ]);
    expect(classLabel('inaccuracy', 'pt-BR')).toBe('Imprecisão');
    setLocale('en');
    expect(classLabel('mistake')).toBe('Mistake');
  });

  it('translates phases, pieces, motifs and colors', () => {
    const en = LABELS.en;
    expect(en.phase).toEqual({ opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' });
    expect(en.piece.n).toBe('Knight');
    expect(en.motif.hanging_piece).toBe('Hung a piece');
    expect(en.color.black).toBe('Black');
  });
});

describe('explanation reasons', () => {
  const ALL: [Reason, string, string][] = [
    [{ code: 'allowed_mate', n: 1 }, 'Allowed mate in 1.', 'Permitiu mate em 1 lance.'],
    [{ code: 'allowed_mate', n: 3 }, 'Allowed a forced mate in 3 moves.', 'Permitiu um mate forçado em 3 lances.'],
    [{ code: 'missed_mate', n: 1, san: 'Qxf7#' }, 'Missed mate in 1 (Qxf7#).', 'Não viu o mate em 1 (Qxf7#).'],
    [{ code: 'missed_mate', n: 1, san: null }, 'Missed mate in 1.', 'Não viu o mate em 1.'],
    [{ code: 'missed_mate', n: 4, san: 'Rh8+' }, 'Missed mate in 4 starting with Rh8+.', 'Não viu o mate em 4 começando com Rh8+.'],
    [{ code: 'missed_mate', n: 2, san: null }, 'Missed mate in 2.', 'Não viu o mate em 2.'],
    [{ code: 'hanging_piece', piece: 'b', square: 'g5' }, 'Left the bishop hanging on g5.', 'Deixou o bispo pendurado em g5.'],
    [{ code: 'hanging_piece', piece: 'q', square: 'd1' }, 'Left the queen hanging on d1.', 'Deixou a dama pendurada em d1.'],
    [
      { code: 'bad_trade', san: 'Nxe5', pawns: 2 },
      'Bad trade: Nxe5 ends up losing material (2 pawns).',
      'Troca ruim: Nxe5 acaba perdendo material (2 peões de material).',
    ],
    [
      { code: 'material_loss', pawns: 1 },
      'Lost material (1 pawn) after the opponent’s best reply.',
      'Perdeu material (1 peão de material) após a melhor resposta do adversário.',
    ],
    [
      { code: 'missed_tactic', san: 'Nxd5', pawns: 9 },
      'Missed a tactic: Nxd5 won material (9 pawns).',
      'Não viu a tática: Nxd5 ganhava material (9 peões de material).',
    ],
    [
      { code: 'missed_tactic', san: null, pawns: 3 },
      'Missed a tactic: the best move won material (3 pawns).',
      'Não viu a tática: o melhor lance ganhava material (3 peões de material).',
    ],
    [{ code: 'lost_advantage', worse: true }, 'Threw away a better position and ended up worse.', 'Jogou fora uma posição melhor e ficou pior.'],
    [{ code: 'lost_advantage', worse: false }, 'Lost the advantage.', 'Perdeu a vantagem que tinha.'],
    [{ code: 'equal_to_lost' }, 'A balanced position became lost.', 'A posição equilibrada ficou perdida.'],
    [{ code: 'best_was', san: 'g6' }, 'The best move was g6.', 'O melhor era g6.'],
  ];

  it('renders every reason code in English and pt-BR', () => {
    for (const [r, en, pt] of ALL) {
      expect(renderReason(r, 'en')).toBe(en);
      expect(renderReason(r, 'pt-BR')).toBe(pt);
    }
  });

  it('parses every legacy pt-BR sentence back into its reason', () => {
    for (const [r, , pt] of ALL) expect(parseLegacyExplanation(pt)).toEqual(r);
    expect(parseLegacyExplanation('Algo que não reconhecemos.')).toEqual({ code: 'text', text: 'Algo que não reconhecemos.' });
  });

  it('explainMove renders in the current locale', () => {
    setLocale('en');
    // 1.d4 e5 2.Bg5?? Qxg5
    const e = explainMove({
      mover: 'white',
      classification: 'blunder',
      fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR w KQkq e6 0 2',
      fenAfter: 'rnbqkbnr/pppp1ppp/8/4p1B1/3P4/8/PPP1PPPP/RN1QKBNR b KQkq - 1 2',
      san: 'Bg5',
      to: 'g5',
      winBefore: 50,
      winAfter: 20,
      missedMate: null,
      allowedMate: null,
      bestSan: 'dxe5',
      bestPv: ['d4e5'],
      replyPv: ['d8g5', 'g1f3', 'g5e7'],
      isBest: false,
    });
    expect(e.text[0]).toBe('Left the bishop hanging on g5.');
    expect(e.text).toContain('The best move was dxe5.');
  });

  it('a built review stores reason codes and renders them in whatever locale is current', async () => {
    const positions = await analyzePositions(FENS, fakeEngine(scholarTable()), DEFAULT_SETTINGS);
    const review = buildGameReview('g1', SCHOLAR_PGN, positions, DEFAULT_SETTINGS, '2024-01-01T00:00:00.000Z');
    const nf6 = review.moves[5];
    expect(nf6.reasons[0]).toEqual({ code: 'allowed_mate', n: 1 });
    expect(nf6.explanation[0]).toBe('Permitiu mate em 1 lance.');
    setLocale('en');
    expect(nf6.explanation[0]).toBe('Allowed mate in 1.');
    expect(nf6.explanation).toContain('The best move was g6.');

    const stored = toIndexEntry(review).mistakes[0];
    expect(stored.reasons).toEqual(nf6.reasons);
    expect(stored).not.toHaveProperty('explanation');
    expect(JSON.stringify(stored)).not.toMatch(/Permitiu|Allowed/);
  });
});

describe('backward compatibility with pre-i18n caches', () => {
  const legacy: Pick<MistakeRecord, 'reasons' | 'explanation'> = {
    explanation: ['Permitiu mate em 1 lance.', 'O melhor era g6.'],
  };

  it('renders legacy pt-BR explanation strings in both locales', () => {
    const reasons = recordReasons(legacy);
    expect(renderReasons(reasons, 'pt-BR')).toEqual(['Permitiu mate em 1 lance.', 'O melhor era g6.']);
    expect(renderReasons(reasons, 'en')).toEqual(['Allowed mate in 1.', 'The best move was g6.']);
    expect(recordReasons({ reasons: [{ code: 'equal_to_lost' }], explanation: ['ignored'] })).toEqual([{ code: 'equal_to_lost' }]);
    expect(recordReasons({})).toEqual([]);
  });

  it('opens an old cache without re-analysis and upgrades its index entry to reason codes', async () => {
    const positions = await analyzePositions(FENS, fakeEngine(scholarTable()), DEFAULT_SETTINGS);
    const game = saveGame({
      pgn: SCHOLAR_PGN,
      white: 'Alice',
      black: 'Bob',
      result: '1-0',
      playerColor: 'black',
      source: 'pgn',
      playedAt: null,
      opening: null,
    })!;
    const analysis: StoredAnalysis = {
      version: 1,
      gameId: game.id,
      pgnHash: hashPgn(game.pgn),
      analyzedAt: '2024-01-01T00:00:00.000Z',
      settings: DEFAULT_SETTINGS,
      positions,
    };
    saveReview(game, analysis);
    // Rewrite the index entry the way the pre-i18n version stored it: pt-BR strings, no codes.
    const { saveJSON } = await import('../../../lib/storage');
    const idx = loadIndex();
    const old = idx[game.id];
    old.mistakes = old.mistakes.map(({ reasons, ...m }) => ({ ...m, explanation: renderReasons(reasons ?? [], 'pt-BR') }));
    saveJSON('review:index', idx);
    expect(hasLegacyExplanations(loadIndex()[game.id])).toBe(true);

    // Insights read the legacy entry directly, in either language.
    setLocale('en');
    const worst = computeInsights([game], loadIndex()).worst[0];
    expect(renderReasons(recordReasons(worst))[0]).toBe('Allowed mate in 1.');

    // Opening the game re-derives the codes from the cached evaluations (no engine involved).
    const review = loadReview({ ...game, id: game.id });
    expect(review?.moves[5].explanation[0]).toBe('Allowed mate in 1.');
    const upgraded = loadIndex()[game.id];
    expect(hasLegacyExplanations(upgraded)).toBe(false);
    expect(upgraded.mistakes[0].reasons?.[0]).toEqual({ code: 'allowed_mate', n: 1 });
    setLocale('pt-BR');
    expect(review?.moves[5].explanation[0]).toBe('Permitiu mate em 1 lance.');
  });
});

describe('openings', () => {
  it('shows family names in the current locale and keeps a locale-independent key', () => {
    expect(openingFamily('Sicilian Defense: Najdorf Variation', 'en')).toBe('Sicilian Defense');
    expect(openingFamily('Defesa Siciliana', 'en')).toBe('Sicilian Defense');
    expect(openingFamily('Sicilian Defence', 'pt-BR')).toBe('Defesa Siciliana');
    expect(displayOpening('Sicilian Defence: Najdorf Variation', 'en')).toBe('Sicilian Defense: Najdorf Variation');
    expect(displayOpening('Gambito da Dama Recusado', 'en')).toBe("Queen's Gambit Declined");
    expect(displayOpening(null, 'en')).toBe('Unknown opening');
    expect(displayOpening("Van't Kruijs Opening", 'en')).toBe("Van't Kruijs Opening");
    expect(openingFamilyKey('Defesa Siciliana')).toBe(openingFamilyKey('Sicilian Defense: Alapin'));
    expect(familyName('London System', 'pt-BR')).toBe('Sistema Londres');
  });

  it('names book openings in the current locale', () => {
    setLocale('en');
    expect(openingFromMoves(['e4', 'c5', 'Nf3'])).toBe('Sicilian Defense');
    expect(openingFromMoves(['d4', 'd5', 'Bf4', 'Nf6', 'e3'])).toBe('London System');
    expect(openingFromMoves(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'pt-BR')).toBe('Abertura Espanhola');
  });
});

describe('insights phrases (en)', () => {
  function game(id: string, over: Partial<StoredGame>): StoredGame {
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
  function blunder(ply: number): MistakeRecord {
    return {
      ply,
      moveNumber: Math.ceil(ply / 2),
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
      bestLineSan: ['e4'],
      goodMoves: ['e2e4'],
      missedMate: null,
      allowedMate: null,
      reasons: [{ code: 'hanging_piece', piece: 'n', square: 'f3' }],
    };
  }
  function entry(gameId: string, mistakes: MistakeRecord[]): ReviewIndexEntry {
    const counts = { white: emptyClassCounts(), black: emptyClassCounts() };
    for (const m of mistakes) counts[m.color][m.classification]++;
    return {
      gameId,
      analyzedAt: '2024-01-02T00:00:00.000Z',
      plies: 60,
      accuracy: { white: 70, black: 80 },
      counts,
      phaseMoves: { white: { ...emptyPhaseCounts(), middlegame: 20 }, black: { ...emptyPhaseCounts(), middlegame: 20 } },
      mistakes,
    };
  }
  // Same family stored three ways: Lichess tag, Chess.com spelling and a pt-BR book name.
  const GAMES = [
    game('a', { opening: 'Sicilian Defense: Najdorf Variation' }),
    game('b', { opening: 'Sicilian Defence' }),
    game('c', { opening: 'Defesa Siciliana' }),
    game('d', { opening: null }),
  ];
  const INDEX = { a: entry('a', [blunder(21)]), b: entry('b', [blunder(23)]), c: entry('c', [blunder(25)]), d: entry('d', []) };

  it('builds the top weakness in English', () => {
    expect(computeInsights(GAMES, INDEX, 12, 'en').topWeakness).toBe('Blunders in the middlegame with the Sicilian Defense');
    expect(computeInsights(GAMES, INDEX, 12, 'pt-BR').topWeakness).toBe('Blunders no meio-jogo com a Defesa Siciliana');
  });

  it('groups "By opening" by family key, so switching language does not split the groups', () => {
    const en = computeInsights(GAMES, INDEX, 12, 'en').byOpening;
    const pt = computeInsights(GAMES, INDEX, 12, 'pt-BR').byOpening;
    expect(en.map((o) => [o.key, o.name, o.games])).toEqual([
      ['Sicilian Defense', 'Sicilian Defense', 3],
      ['', 'Unknown opening', 1],
    ]);
    expect(pt.map((o) => [o.key, o.name, o.games])).toEqual([
      ['Sicilian Defense', 'Defesa Siciliana', 3],
      ['', 'Abertura desconhecida', 1],
    ]);
  });

  it('getReviewSummary returns topWeakness in the current locale', async () => {
    const { saveJSON } = await import('../../../lib/storage');
    const ids: Record<string, string> = {};
    for (const g of GAMES) {
      const saved = saveGame({ pgn: `[Event "${g.id}"]\n\n1. e4 *`, white: g.white, black: g.black, result: g.result, playerColor: g.playerColor, source: 'pgn', playedAt: null, opening: g.opening })!;
      ids[g.id] = saved.id;
    }
    const index = Object.fromEntries(Object.entries(INDEX).map(([k, e]) => [ids[k], { ...e, gameId: ids[k] }]));
    saveJSON('review:index', { ...loadIndex(), ...index });
    setLocale('en');
    expect(getReviewSummary().topWeakness).toBe('Blunders in the middlegame with the Sicilian Defense');
    setLocale('pt-BR');
    expect(getReviewSummary().topWeakness).toBe('Blunders no meio-jogo com a Defesa Siciliana');
  });
});

describe('import errors and formatting (en)', () => {
  const notFound: FetchLike = async () => ({ ok: false, status: 404, text: async () => '' });

  it('maps HTTP and validation errors to English messages', async () => {
    setLocale('en');
    await expect(fetchLichessGames('ghost', { fetchFn: notFound })).rejects.toThrow('User not found on Lichess.');
    await expect(fetchChessComGames('ghost', { fetchFn: notFound })).rejects.toThrow('User not found on Chess.com.');
    await expect(fetchLichessGames('bad name!', { fetchFn: notFound })).rejects.toThrow('Invalid username.');
    const offline: FetchLike = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(fetchLichessGames('max', { fetchFn: offline })).rejects.toThrow(/^Could not connect to Lichess\./);
  });

  it('reports PGN errors in English', () => {
    setLocale('en');
    const { games, errors } = parsePgnCollection('1. e4 e5 2. Ke3 Ke6 3. Qh9');
    expect(games).toHaveLength(0);
    expect(errors[0]).toMatch(/^Game 1: (Invalid move in PGN: |Invalid or malformed PGN)/);
  });

  it('formats dates and numbers per locale', () => {
    expect(formatDate('2024.03.05', 'pt-BR')).toBe('05/03/2024');
    expect(formatDate('2024-03-05T12:00:00', 'en')).toBe('03/05/2024');
    expect(percent(85.25, 1, 'pt-BR')).toBe('85,3%');
    expect(percent(85.25, 1, 'en')).toBe('85.3%');
    expect(percent(null, 1, 'en')).toBe('—');
  });

  it('shows the app-generated player names in the current locale', () => {
    expect(playerName('Brancas', 'en')).toBe('White');
    expect(playerName('Black', 'pt-BR')).toBe('Pretas');
    expect(playerName('Anônimo', 'en')).toBe('Anonymous');
    expect(playerName('Stockfish nível 4', 'en')).toBe('Stockfish level 4');
    expect(playerName('Você', 'en')).toBe('You');
    expect(playerName('DrNykterstein', 'en')).toBe('DrNykterstein');
  });
});
