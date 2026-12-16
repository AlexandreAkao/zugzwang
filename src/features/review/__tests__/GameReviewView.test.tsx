import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../../engine/index.ts';
import { setLocale, type Locale } from '../../../i18n/index.ts';
import { displaySan } from '../../../lib/chess.ts';
import { saveGame, type StoredGame } from '../../../lib/games.ts';
import { paths } from '../../../lib/paths.ts';
import { REDUCED_MOTION_QUERY } from '../../../lib/useMediaQuery.ts';
import { setMediaQuery } from '../../../test/matchMedia.ts';
import { displayLoss } from '../classify.ts';
import GameReviewView from '../GameReviewView.tsx';
import { LABELS } from '../labels.ts';
import { MoveDetails } from '../MoveDetails.tsx';
import { COMMON, GAME } from '../messages.ts';
import { displayOpening } from '../openings.ts';
import { openingOfPgn, parseGame } from '../pgn.ts';
import * as store from '../store.ts';
import { fakeEngine, SCHOLAR_PGN, type FakeEval } from './testUtils.ts';
import { fixed, percent } from '../format.ts';

// A calibrated blitz curve for the rated tests; games without ratings ignore it.
vi.mock('../ratingCurveData.ts', () => ({
  RATING_CURVE: {
    source: 'test',
    blitz: { a: Math.log(0.5 * 0.00368208), b: 0.3, c: 0, rmin: 800, rmax: 2400 },
    rapid: null,
    bullet: 'blitz',
  },
}));

const DESKTOP = '(min-width: 64rem)';

function openGame(id: string, ply?: number) {
  return render(
    <MemoryRouter initialEntries={[paths.reviewGame(id, ply)]}>
      <Routes><Route path="/review/game/:id" element={<GameReviewView />} /></Routes>
    </MemoryRouter>,
  );
}

/** The engine of `sounds mistake jumps…`: 3...Nf6 lets White mate at once. `extra` adds evaluations by ply. */
function scholarEngine(extra: Record<number, FakeEval> = {}) {
  const { fens } = parseGame(SCHOLAR_PGN);
  const more = Object.fromEntries(Object.entries(extra).map(([ply, e]) => [fens[Number(ply)], e]));
  vi.spyOn(engine, 'createEngine').mockImplementation(() => fakeEngine({
    [fens[5]]: { score: { type: 'cp', value: 10 }, pv: ['g7g6'] },
    [fens[6]]: { score: { type: 'mate', value: 1 }, pv: ['h5f7'] },
    ...more,
  }));
}

/** Saves the Scholar's mate game, played by the user with Black, and its finished review. */
async function reviewedScholar(locale: Locale): Promise<StoredGame> {
  scholarEngine();
  const game = saveGame({
    pgn: SCHOLAR_PGN, white: 'Alice', black: 'Bob', source: 'pgn', playedAt: null, result: '1-0', playerColor: 'black',
  })!;
  const view = openGame(game.id);
  await screen.findByText(GAME[locale].done);
  view.unmount();
  return game;
}

/** An engine that answers the quick preview pass at once and the full pass only when released. */
function gatedEngine() {
  let open = () => {};
  let gate = Promise.resolve();
  vi.spyOn(engine, 'createEngine').mockImplementation(() => {
    const e = fakeEngine();
    const analyze = e.analyze;
    e.analyze = async (fen, options) => {
      if (options?.depth !== 10) await gate;
      return analyze(fen, options);
    };
    return e;
  });
  const hold = () => {
    gate = new Promise<void>((resolve) => {
      open = resolve;
    });
  };
  hold();
  return { hold, release: () => open() };
}

const RATED_PGN = SCHOLAR_PGN.replace(
  '[Result "1-0"]',
  '[Site "Chess.com"]\n[TimeControl "180"]\n[WhiteElo "676"]\n[BlackElo "707"]\n[Result "1-0"]',
);

/** Saves the Scholar's mate game and its finished review, rated or not. */
async function reviewedScholarWith(locale: Locale, pgn: string, extra: Record<number, FakeEval> = {}): Promise<StoredGame> {
  scholarEngine(extra);
  const game = saveGame({ pgn, white: 'Alice', black: 'Bob', source: 'pgn', playedAt: null, result: '1-0', playerColor: 'black' })!;
  const view = openGame(game.id);
  await screen.findByText(GAME[locale].done);
  view.unmount();
  return game;
}

const follows = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(4);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe.each<Locale>(['pt-BR', 'en'])('the game review (%s)', (locale) => {
  const t = GAME[locale];
  const c = COMMON[locale];
  const l = LABELS[locale];

  it('reads the verdict before the summary', async () => {
    setLocale(locale);
    const game = await reviewedScholar(locale);
    openGame(game.id, 6);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alice 1-0 Bob');
    expect(screen.getByRole('link', { name: c.myGames })).toHaveAttribute('href', '/review');
    expect(screen.getByTestId('move-class')).toHaveTextContent(l.classSentence.blunder(displaySan('Nf6')));
    const live = document.querySelector('[aria-live="polite"]')!;
    expect(live).toHaveTextContent(l.classSentence.blunder('Nf6'));
    expect(live).toHaveTextContent(t.turn.white);

    const order = [
      screen.getByTestId('move-class'),
      screen.getByRole('button', { name: t.navNext }),
      screen.getByRole('slider'),
      screen.getByRole('heading', { level: 2, name: t.move }),
      screen.getByRole('heading', { level: 2, name: t.moves }),
      screen.getByRole('heading', { level: 2, name: t.summary }),
    ];
    order.slice(1).forEach((node, i) => expect(follows(order[i], node)).toBe(true));

    act(() => setMediaQuery(DESKTOP, true));
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([t.move, t.moves, t.summary]);
    expect(screen.getByRole('slider').closest('[role="tabpanel"]')).toBeNull();
  });

  it('keeps the strip in place when the analysis ends', async () => {
    setLocale(locale);
    const engineButtons = () =>
      screen.queryAllByRole('button').filter((b) => [t.analyze, t.resume, t.reanalyze].includes(b.textContent ?? ''));
    const { hold, release } = gatedEngine();
    const game = saveGame({
      pgn: SCHOLAR_PGN, white: 'Alice', black: 'Bob', source: 'pgn', playedAt: null, result: '1-0', playerColor: null,
    })!;
    const view = openGame(game.id);

    const strip = await screen.findByRole('region', { name: t.analysis });
    // jsdom cannot measure: the fixed height class stands for "the workspace under it never moves".
    expect(strip).toHaveClass('h-11');
    expect(within(strip).getByRole('progressbar')).toBeInTheDocument();
    expect(within(strip).getByRole('button', { name: t.pause })).toBeInTheDocument();
    expect(engineButtons()).toHaveLength(0);
    expect(screen.getByRole('combobox', { name: t.analysis })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: t.lines })).toBeDisabled();

    release();
    expect(await within(strip).findByText(t.done)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: t.analysis })).toBe(strip);
    expect(strip).toHaveClass('h-11');
    expect(within(strip).queryByRole('button')).toBeNull();
    expect(engineButtons()).toHaveLength(1);
    expect(screen.getByRole('combobox', { name: t.analysis })).toBeEnabled();
    view.unmount();

    openGame(game.id);
    expect(screen.queryByRole('region', { name: t.analysis })).toBeNull();
    const [reanalyze] = engineButtons();
    expect(reanalyze).toHaveTextContent(t.reanalyze);
    expect(screen.getByRole('heading', { level: 2, name: t.summary }).closest('section')).toContainElement(reanalyze);

    hold();
    fireEvent.click(reanalyze);
    const rerun = screen.getByRole('region', { name: t.analysis });
    expect(within(rerun).getByRole('status')).toHaveTextContent(t.updating);
    expect(rerun).toHaveClass('h-11');
    expect(engineButtons()).toHaveLength(0);
    fireEvent.click(within(rerun).getByRole('button', { name: t.pause }));
    expect(within(rerun).getByRole('status')).toHaveTextContent(t.paused);
    expect(rerun).toHaveClass('h-11');
    expect(engineButtons()).toHaveLength(1);
    expect(rerun).toContainElement(engineButtons()[0]);
    release();
  });

  it('gives up the strip’s height from the board while the strip shows', async () => {
    setLocale(locale);
    act(() => setMediaQuery(DESKTOP, true));
    const boardTrack = () => document.querySelector<HTMLElement>('[style*="grid-template-columns"]')?.style.gridTemplateColumns;
    const { release } = gatedEngine();
    const game = saveGame({
      pgn: SCHOLAR_PGN, white: 'Alice', black: 'Bob', source: 'pgn', playedAt: null, result: '1-0', playerColor: 'black',
    })!;
    const view = openGame(game.id);
    // 220px of chrome, 52px of player tags, 72px of the page and 60px of the strip with its margin.
    await screen.findByRole('region', { name: t.analysis });
    expect(boardTrack()).toContain('clamp(320px, 100vh - 404px, 640px)');
    release();
    await screen.findByText(t.done);
    expect(boardTrack()).toContain('clamp(320px, 100vh - 404px, 640px)');
    view.unmount();

    // A saved review opens without the strip.
    openGame(game.id);
    expect(screen.queryByRole('region', { name: t.analysis })).toBeNull();
    expect(boardTrack()).toContain('clamp(320px, 100vh - 344px, 640px)');
  });

  it('shows the strip with the storage warning when the analysis could not be saved', async () => {
    setLocale(locale);
    scholarEngine();
    const saveReview = store.saveReview;
    vi.spyOn(store, 'saveReview').mockImplementation((g, analysis) => ({ ...saveReview(g, analysis), stored: false }));
    const game = saveGame({
      pgn: SCHOLAR_PGN, white: 'Alice', black: 'Bob', source: 'pgn', playedAt: null, result: '1-0', playerColor: 'black',
    })!;
    openGame(game.id);
    const strip = await screen.findByRole('region', { name: t.analysis });
    expect(await within(strip).findByText(t.storageFull)).toBeInTheDocument();
    expect(strip).toHaveClass('h-11');
  });

  it('the header shows the opening as soon as the analysis finds it', async () => {
    setLocale(locale);
    scholarEngine();
    const game = saveGame({
      pgn: SCHOLAR_PGN, white: 'Alice', black: 'Bob', source: 'pgn', playedAt: null, result: '1-0', playerColor: 'black',
    })!;
    expect(game.opening).toBeUndefined();
    openGame(game.id);
    // The subtitle under the title: the result, the facts and, from the desktop up, the opening.
    const subtitle = () => screen.getByRole('heading', { level: 1 }).nextElementSibling!;
    expect(subtitle()).toHaveTextContent(displayOpening(null, locale));

    await screen.findByText(t.done);
    const detected = displayOpening(openingOfPgn(SCHOLAR_PGN), locale);
    expect(detected).not.toBe(displayOpening(null, locale));
    expect(subtitle()).toHaveTextContent(detected);
    expect(subtitle()).not.toHaveTextContent(displayOpening(null, locale));
  });

  it.each(['notFound', 'pgnUnreadable'] as const)('explains a %s game and leads back to the list', (kind) => {
    setLocale(locale);
    const game = saveGame({
      pgn: '1. e5 *', white: 'Ana', black: 'Bia', source: 'pgn', playedAt: null, result: '*', playerColor: null,
    })!;
    openGame(kind === 'notFound' ? 'missing' : game.id);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(t[kind]);
    expect(screen.getByRole('link', { name: c.myGames })).toHaveAttribute('href', '/review');
    expect(screen.getByText(kind === 'notFound' ? t.notFoundHelp : t.pgnUnreadableHelp)).toBeInTheDocument();
    expect(document.title).toBe(`${t[kind]} · Zugzwang`);
  });
});

describe.each<Locale>(['pt-BR', 'en'])('the rating-aware review (%s)', (locale) => {
  const t = GAME[locale];

  it("move details show the mover's rated chances and no move accuracy", async () => {
    setLocale(locale);
    // 3.Qh5 drops White from +1.00 to +0.10: a loss without a mate, so the rated curve applies.
    const game = await reviewedScholarWith(locale, RATED_PGN, { 4: { score: { type: 'cp', value: 100 }, pv: ['b1c3'] } });
    const review = store.loadReview(game)!;
    const move = review.moves[4]; // 3.Qh5
    expect(move.ratedWinLoss).not.toBeCloseTo(move.winLoss, 3);
    // 3...Nf6 allows Qxf7#: a move with a forced mate shows the objective numbers.
    expect(review.moves[5].allowedMate).toBe(1);
    expect(review.moves[5].ratedWinLoss).toBe(review.moves[5].winLoss);
    openGame(game.id, 5);

    const row = screen.getByText(t.winChance).nextElementSibling!;
    expect(row).toHaveTextContent(`${percent(move.ratedWinBefore, 0, locale)} → ${percent(move.ratedWinAfter, 0, locale)}`);
    expect(row).toHaveTextContent(`(−${fixed(displayLoss(move.ratedWinLoss, 1), 1, locale)})`);
    expect(screen.queryByText(locale === 'en' ? 'Move accuracy' : 'Precisão do lance')).toBeNull();
  });

  it('the loss next to the class never rounds up across its band', async () => {
    setLocale(locale);
    const game = await reviewedScholarWith(locale, RATED_PGN);
    // A Mistake 0.05 short of the Blunder band must not read as 15.0.
    const move = { ...store.loadReview(game)!.moves[4], classification: 'mistake' as const, ratedWinLoss: 14.95 };
    render(
      <MemoryRouter>
        <MoveDetails ply={5} move={move} san={move.san} evalText={null} showBefore={false} onToggleBefore={() => {}} analyzing={false} playerColor="white" />
      </MemoryRouter>,
    );
    const row = screen.getByText(t.winChance).nextElementSibling!;
    expect(row).toHaveTextContent(`(−${fixed(14.9, 1, locale)})`);
    expect(row).not.toHaveTextContent(`(−${fixed(15, 1, locale)})`);
  });

  it('the summary names the accuracy formula and the rated players', async () => {
    setLocale(locale);
    const game = await reviewedScholarWith(locale, RATED_PGN);
    openGame(game.id);
    expect(screen.getByText(t.accuracy)).toBeInTheDocument();
    expect(t.accuracy).toBe(locale === 'en' ? 'Accuracy (lichess formula)' : 'Precisão (fórmula do lichess)');
    expect(screen.getByText(t.ratedClasses('676', '707', 'chess.com'))).toBeInTheDocument();
  });

  it("opens the analysis with the game's id, so the board shows the review's classes", async () => {
    setLocale(locale);
    const game = await reviewedScholarWith(locale, SCHOLAR_PGN);
    openGame(game.id);
    const link = screen.getByRole('link', { name: GAME[locale].openInAnalysis });
    expect(link).toHaveAttribute('href', paths.analysis({ pgn: game.pgn, game: game.id }));
  });

  it('leaves out the rated line without ratings', async () => {
    setLocale(locale);
    const game = await reviewedScholarWith(locale, SCHOLAR_PGN);
    openGame(game.id);
    expect(screen.getByText(t.accuracy)).toBeInTheDocument();
    expect(screen.queryByText(/676/)).toBeNull();
    expect(screen.queryByText(t.ratedClasses('676', '707', 'chess.com'))).toBeNull();
  });

  it('the graph says the chances are for players of this level', async () => {
    setLocale(locale);
    const rated = await reviewedScholarWith(locale, RATED_PGN);
    openGame(rated.id);
    expect(screen.getByText(t.graphRated)).toBeInTheDocument();
    cleanup();

    const plain = await reviewedScholarWith(locale, SCHOLAR_PGN);
    openGame(plain.id);
    expect(screen.getByText(t.graphHelp)).toBeInTheDocument();
    expect(screen.queryByText(t.graphRated)).toBeNull();
  });
});

describe('the before view', () => {
  const t = GAME['pt-BR'];
  const pieceOn = (square: string) => document.querySelector(`[data-square="${square}"] [data-piece]`)?.getAttribute('data-piece');
  const badgeSquare = () => screen.queryByTestId('square-badge')?.getAttribute('data-square');
  /** The library applies a new position after a tick, even with no animation. */
  const showsPiece = (square: string, piece: string | undefined) => waitFor(() => expect(pieceOn(square)).toBe(piece));

  it('shows a best move as played and comes back on the next move it applies to', async () => {
    setMediaQuery(REDUCED_MOTION_QUERY, true);
    const game = await reviewedScholar('pt-BR');
    openGame(game.id, 6); // 3...Nf6, a blunder
    expect(pieceOn('f6')).toBe('bN');
    expect(badgeSquare()).toBe('f6');

    fireEvent.click(screen.getByRole('button', { name: t.showBefore }));
    await showsPiece('g8', 'bN');
    expect(badgeSquare()).toBeUndefined();

    fireEvent.keyDown(window, { key: 'ArrowRight' }); // 4. Qxf7#, the best move: no toggle, no before view
    expect(screen.queryByRole('button', { name: t.showBefore })).toBeNull();
    await showsPiece('f7', 'wQ');
    expect(badgeSquare()).toBe('f7');

    fireEvent.keyDown(window, { key: 'ArrowLeft' }); // back on Nf6: the stored preference shows the before view again
    expect(screen.getByRole('button', { name: t.showBefore })).toHaveAttribute('aria-pressed', 'true');
    await showsPiece('g8', 'bN');
    expect(pieceOn('f6')).toBeUndefined();
    expect(badgeSquare()).toBeUndefined();
  });
});

describe('the review keys', () => {
  const t = GAME['pt-BR'];

  it('leaves the arrows to the control that owns them', async () => {
    setMediaQuery(DESKTOP, true);
    const game = await reviewedScholar('pt-BR');
    openGame(game.id, 2);
    const slider = screen.getByRole('slider');
    const current = () => slider.getAttribute('aria-valuenow');
    expect(current()).toBe('2');

    const moveTab = screen.getByRole('tab', { name: t.move });
    moveTab.focus();
    fireEvent.keyDown(moveTab, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: t.moves })).toHaveAttribute('aria-selected', 'true');
    expect(current()).toBe('2');

    fireEvent.click(screen.getByRole('tab', { name: t.summary }));
    const preset = screen.getByRole('combobox', { name: t.analysis });
    preset.focus();
    fireEvent.keyDown(preset, { key: 'ArrowRight' });
    expect(current()).toBe('2');

    slider.focus();
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(current()).toBe('3');
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(current()).toBe('4');

    expect(fireEvent.keyDown(document.body, { key: 'ArrowRight', ctrlKey: true })).toBe(true);
    expect(current()).toBe('4');
    expect(fireEvent.keyDown(document.body, { key: 'End' })).toBe(false);
    expect(current()).toBe('7');
    expect(fireEvent.keyDown(document.body, { key: 'End' })).toBe(true);
    expect(fireEvent.keyDown(document.body, { key: 'ArrowRight' })).toBe(true);
    expect(current()).toBe('7');
  });
});
