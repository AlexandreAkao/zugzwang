import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, ToastHost } from '../../components/ui/index.ts';
import { setLocale, type Locale } from '../../i18n/index.ts';
import { START_FEN } from '../../lib/chess.ts';
import { deleteGame, saveGame, updateGame } from '../../lib/games.ts';
import { paths } from '../../lib/paths.ts';
import { setMediaQuery } from '../../test/matchMedia.ts';
import { LABELS } from '../review/labels.ts';
import { GAME } from '../review/messages.ts';
import type { OpeningBook } from '../review/book.ts';
import { hashPgn } from '../review/analyze.ts';
import { loadReview, saveReview } from '../review/store.ts';
import type { MoveClass, PositionEval } from '../review/types.ts';
import AnalysisPage from './AnalysisPage.tsx';
import { currentFen, goTo, parseInput, playMove } from './line.ts';
import { analysisMessages } from './messages.ts';

const analyze = vi.hoisted(() => vi.fn());
const batchEngine = vi.hoisted(() => ({ dispose: vi.fn() }));
vi.mock('../../engine/index.ts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../engine/index.ts')>(),
  getEngine: () => ({ analyze }),
  createEngine: () => batchEngine,
}));

// "Classificar lances" runs through this; each test decides when the batch ends.
const analyzePositions = vi.hoisted(() => vi.fn());
vi.mock('../review/analyze.ts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../review/analyze.ts')>(),
  analyzePositions,
}));

const book = vi.hoisted(() => ({ current: null as OpeningBook | null }));
vi.mock('../review/useBook.ts', () => ({ useBook: () => book.current }));

// Forces one class on every move, for classes the engine cannot be made to produce here.
const forcedClass = vi.hoisted(() => ({ current: null as MoveClass | null }));
vi.mock('./classify.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./classify.ts')>();
  return {
    ...actual,
    classifyLine: (...args: Parameters<typeof actual.classifyLine>) => {
      const cls = forcedClass.current;
      return cls ? args[0].plies.map(() => ({ classification: cls, winLoss: null })) : actual.classifyLine(...args);
    },
  };
});

const DESKTOP = '(min-width: 64rem)';

beforeEach(() => {
  // The engine stays busy unless a test resolves it.
  analyze.mockReturnValue(new Promise(() => {}));
});

afterEach(() => {
  cleanup();
  act(() => dismissToast());
  analyze.mockReset();
  analyzePositions.mockReset();
  batchEngine.dispose.mockClear();
  book.current = null;
  forcedClass.current = null;
  vi.unstubAllGlobals();
});

function renderAt(url: string, extra?: ReactNode) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AnalysisPage />
      {extra}
    </MemoryRouter>,
  );
}

it('retries live analysis of the current position and replaces the error with results', async () => {
  setLocale('en');
  const fen = '4k3/8/8/8/8/8/4R3/4K3 b - - 1 30';
  analyze.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    fen, depth: 10, bestMove: 'e8d8',
    lines: [{ multipv: 1, depth: 10, score: { type: 'cp', value: 500 }, pv: ['e8d8'] }],
  });
  renderAt('/analysis?fen=' + encodeURIComponent(fen));
  expect(await screen.findByText('offline')).toBeInTheDocument();
  const retry = screen.getByRole('button', { name: 'Try again' });
  fireEvent.click(retry);
  expect(await screen.findByTestId('engine-depth')).toHaveTextContent('depth 10');
  expect(analyze).toHaveBeenCalledTimes(2);
  expect(analyze).toHaveBeenLastCalledWith(fen, expect.objectContaining({ multiPv: 3 }));
  expect(screen.queryByText('offline')).toBeNull();
  expect(retry).not.toBeInTheDocument();
  expect(screen.getByText(fen)).toHaveClass('text-fg-muted');
  expect(screen.getByRole('textbox')).toHaveClass('placeholder:text-fg-muted');
});

it('owns shortcuts only outside controls', () => {
  setMediaQuery(DESKTOP, true);
  const m = analysisMessages['pt-BR'];
  const fen = currentFen(parseInput('1. e4 e5')!);
  renderAt(
    '/analysis?pgn=1.%20e4%20e5',
    <>
      <dialog>
        <button type="button">native dialog</button>
      </dialog>
      <div role="dialog">
        <button type="button">aria dialog</button>
      </div>
      <div role="radiogroup">
        <button type="button">radio group</button>
      </div>
      <div role="tablist">
        <button type="button">tab list</button>
      </div>
    </>,
  );
  const unchanged = () => {
    expect(screen.getByText(fen)).toBeInTheDocument();
    expect(analyze).toHaveBeenCalledTimes(1);
  };
  unchanged();

  const engineTab = screen.getByRole('tab', { name: m.engine });
  engineTab.focus();
  fireEvent.keyDown(engineTab, { key: 'ArrowRight' });
  expect(screen.getByRole('tab', { name: m.moves })).toHaveFocus();
  unchanged();

  fireEvent.keyDown(screen.getByRole('tab', { name: m.moves }), { key: 'Home' });
  expect(engineTab).toHaveFocus();
  unchanged();

  for (const name of ['native dialog', 'aria dialog', 'radio group', 'tab list']) {
    fireEvent.keyDown(screen.getByText(name), { key: 'Home' });
    unchanged();
  }

  const prevented = new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true });
  prevented.preventDefault();
  act(() => {
    document.body.dispatchEvent(prevented);
  });
  unchanged();

  fireEvent.keyDown(document.body, { key: 'Home', ctrlKey: true });
  unchanged();

  const bottom = screen.getByRole('meter').firstElementChild;
  fireEvent.keyDown(screen.getByRole('textbox', { hidden: true }), { key: 'f' });
  expect(bottom).toHaveStyle({ bottom: '0px' });
  unchanged();

  fireEvent.keyDown(document.body, { key: 'Home' });
  expect(analyze).toHaveBeenLastCalledWith(START_FEN, expect.anything());
  fireEvent.keyDown(document.body, { key: 'End' });
  expect(analyze).toHaveBeenLastCalledWith(fen, expect.anything());
});

it.each<Locale>(['pt-BR', 'en'])('connects a book move, verdict and square badge (%s)', (locale) => {
  setLocale(locale);
  setMediaQuery(DESKTOP, true);
  book.current = { size: 1, has: () => true };
  const m = analysisMessages[locale];
  const l = LABELS[locale];
  const { container } = renderAt('/analysis?pgn=' + encodeURIComponent('1. e4'));
  fireEvent.click(screen.getByRole('tab', { name: m.moves }));

  expect(screen.getByTestId('move-class')).toHaveTextContent(l.classSentence.book('e4'));
  expect(screen.getByTestId('square-badge')).toHaveAttribute('data-square', 'e4');
  expect(screen.getByTestId('square-badge').querySelector('svg')).not.toBeNull();
  expect(document.querySelector('[data-class="book"] svg')).not.toBeNull();
  expect(screen.getByText(GAME[locale].legend).closest('details')).not.toHaveAttribute('open');
  // The page renders here without the shell, so its container stands for `main`. The board
  // library adds its own assertive region next to the board (ruling D3); every other one is ours.
  const lives = [...container.querySelectorAll('[aria-live]')].filter((n) => !n.id.startsWith('DndLiveRegion'));
  expect(lives).toHaveLength(1);
  const [live] = lives;
  expect(live).toHaveTextContent(m.blackTurn);
  expect(live).toHaveTextContent(l.classSentence.book('e4'));
});

describe.each<Locale>(['pt-BR', 'en'])('the move announcement (%s)', (locale) => {
  const m = analysisMessages[locale];
  const l = LABELS[locale];

  it.each(['brilliant', 'great'] as const)('keeps the closing punctuation of a %s move', (cls) => {
    setLocale(locale);
    forcedClass.current = cls;
    renderAt('/analysis?pgn=' + encodeURIComponent('1. e4'));
    const sentence = l.classSentence[cls]('e4');
    expect(sentence).toMatch(/[!?]$/);
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(`${sentence} ${m.blackTurn}`, { normalizeWhitespace: false });
  });

  it('ends a plain class sentence with a period', () => {
    setLocale(locale);
    forcedClass.current = 'best';
    renderAt('/analysis?pgn=' + encodeURIComponent('1. e4'));
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(`${l.classSentence.best('e4')}. ${m.blackTurn}`, { normalizeWhitespace: false });
  });
});

it('keeps load errors inline and copies via toast', async () => {
  const m = analysisMessages['pt-BR'];
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  renderAt('/analysis?fen=invalid', <ToastHost />);

  expect(screen.getByRole('alert')).toHaveTextContent(m.urlError);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'abc' } });
  fireEvent.click(screen.getByRole('button', { name: m.loadButton }));
  expect(screen.getByRole('alert')).toHaveTextContent(m.urlError);
  expect(screen.getByRole('alert')).toHaveTextContent(m.invalidInput);
  expect(screen.getByRole('textbox')).toHaveValue('abc');

  fireEvent.click(screen.getByRole('button', { name: m.copyFen }));
  expect(writeText).toHaveBeenCalledWith(START_FEN);
  const copied = await screen.findByText(m.copied('FEN'));
  expect(copied.closest('[role="status"]')).not.toBeNull();
});

const LONG_PGN = '/analysis?pgn=' + encodeURIComponent('1. e4 e5 2. Nf3 Nc6');

/** Fakes a scroller 40px tall at y=100 and the ply-3 cell at y=130..150, both empty while hidden. */
function fakeGeometry(scroller: HTMLElement, cell: HTMLElement, hidden: () => boolean = () => false) {
  Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => (hidden() ? 0 : 40) });
  vi.spyOn(scroller, 'getBoundingClientRect').mockImplementation(() => (hidden() ? new DOMRect() : new DOMRect(0, 100, 150, 40)));
  vi.spyOn(cell, 'getBoundingClientRect').mockImplementation(() => (hidden() ? new DOMRect() : new DOMRect(0, 130, 50, 20)));
  const scrollIntoView = vi.fn();
  Object.defineProperty(cell, 'scrollIntoView', { configurable: true, value: scrollIntoView });
  return scrollIntoView;
}

const ply = (n: number) => document.querySelector<HTMLElement>(`[data-ply="${n}"]`)!;

it('puts the move actions above the move list', () => {
  renderAt(LONG_PGN);
  const classify = screen.getByRole('button', { name: analysisMessages['pt-BR'].classify });
  expect(classify.compareDocumentPosition(ply(1)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('leaves room inside the bounded move list for the focus ring of every move', () => {
  renderAt(LONG_PGN);
  // 4px of padding and of scroll padding for the 2px ring and its 2px offset; the margin keeps the moves in place.
  expect(ply(1).closest('ol')).toHaveClass('overflow-y-auto', 'p-1', '-m-1', 'scroll-py-1');
});

it('scrolls only the bounded move list to the selected move below desktop', () => {
  renderAt(LONG_PGN);
  const list = ply(3).closest('ol')!;
  const scrollIntoView = fakeGeometry(list, ply(3));
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(list.scrollTop).toBe(10);
  expect(scrollIntoView).not.toHaveBeenCalled();
  fireEvent.keyDown(document.body, { key: 'Home' });
  expect(list.scrollTop).toBe(0);
});

it('scrolls only the panel body to the selected move on desktop, also when the Moves tab opens', () => {
  setMediaQuery(DESKTOP, true);
  const m = analysisMessages['pt-BR'];
  renderAt(LONG_PGN);
  const panel = ply(3).closest<HTMLElement>('[role="tabpanel"]')!;
  const scrollIntoView = fakeGeometry(panel, ply(3), () => panel.hidden !== false);

  // Moved while another tab is open: nothing to measure until the panel shows.
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(panel.scrollTop).toBe(0);
  fireEvent.click(screen.getByRole('tab', { name: m.moves }));
  expect(panel.scrollTop).toBe(10);

  fireEvent.keyDown(document.body, { key: 'Home' });
  expect(panel.scrollTop).toBe(0);
  fireEvent.click(ply(3));
  expect(panel.scrollTop).toBe(10);
  expect(scrollIntoView).not.toHaveBeenCalled();
});

describe('replacing the whole line', () => {
  const m = analysisMessages['pt-BR'];
  const OTHER_PGN = '1. d4 d5 2. c4';
  // A played move makes a sound, which jsdom cannot play.
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function loadGame(text: string) {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: m.loadButton }));
  }
  // The moves panel hides its notes while the line is empty: 1. e4 brings them back into view.
  // The board library places the new pieces after its move animation.
  async function newAnalysisAndE4() {
    fireEvent.click(screen.getByRole('button', { name: m.newAnalysis }));
    await waitFor(() => expect(document.querySelector('[data-square="e2"] [data-piece="wP"]')).not.toBeNull());
    fireEvent.click(document.querySelector('[data-square="e2"]')!);
    fireEvent.click(document.querySelector('[data-square="e4"]')!);
    expect(ply(1)).toHaveTextContent('e4');
  }
  const replacements: [string, () => void | Promise<void>][] = [
    ['loading another game', () => loadGame(OTHER_PGN)],
    ['a new analysis', newAnalysisAndE4],
  ];

  async function classified() {
    analyzePositions.mockResolvedValue([]);
    renderAt(LONG_PGN);
    fireEvent.click(screen.getByRole('button', { name: m.classify }));
    expect(await screen.findByText(m.classifyDone)).toBeInTheDocument();
  }

  it.each(replacements)('clears the classification note on %s', async (_, replace) => {
    await classified();
    await replace();
    expect(screen.queryByText(m.classifyDone)).toBeNull();
  });

  it.each(replacements)('clears a copy error on %s', async (_, replace) => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    renderAt(LONG_PGN);
    fireEvent.click(screen.getByRole('button', { name: m.copyFen }));
    expect(await screen.findByText(m.copyFailed('FEN'))).toBeInTheDocument();
    await replace();
    expect(screen.queryByText(m.copyFailed('FEN'))).toBeNull();
  });

  it('clears the load status on a new analysis', async () => {
    renderAt(LONG_PGN);
    loadGame(OTHER_PGN);
    expect(screen.getByText(m.loadedGame(3))).toBeInTheDocument();
    await newAnalysisAndE4();
    expect(screen.queryByText(m.loadedGame(3))).toBeNull();

    loadGame('abc');
    expect(screen.getByRole('alert')).toHaveTextContent(m.invalidInput);
    await newAnalysisAndE4();
    expect(screen.queryByText(m.invalidInput)).toBeNull();
  });

  it('clears an invalid URL alert on a new analysis', async () => {
    renderAt('/analysis?fen=invalid');
    expect(screen.getByRole('alert')).toHaveTextContent(m.urlError);
    await newAnalysisAndE4();
    expect(screen.queryByText(m.urlError)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the note through an invalid input, a move and navigation', async () => {
    await classified();
    loadGame('abc');
    expect(screen.getByText(m.invalidInput)).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    fireEvent.click(screen.getByRole('button', { name: m.nav.end }));
    fireEvent.click(document.querySelector('[data-square="f1"]')!);
    fireEvent.click(document.querySelector('[data-square="c4"]')!);
    expect(ply(5)).toHaveTextContent('c4');
    expect(screen.getByText(m.classifyDone)).toBeInTheDocument();
  });

  it('stops a running classification when another game is loaded', async () => {
    let finish = () => {};
    let progress: (p: { done: number; total: number; position: unknown }) => void = () => {};
    let signal: AbortSignal | undefined;
    analyzePositions.mockImplementation((_fens, _engine, _settings, opts) => {
      signal = opts.signal;
      progress = opts.onProgress;
      return new Promise<never[]>((resolve) => {
        finish = () => resolve([]);
      });
    });
    renderAt(LONG_PGN);
    fireEvent.click(screen.getByRole('button', { name: m.classify }));
    act(() => progress({ done: 1, total: 5, position: { fen: START_FEN, depth: 0, lines: [], score: { type: 'cp', value: 0 }, bestMove: null } }));
    expect(screen.getByRole('progressbar', { name: m.classify })).toBeInTheDocument();

    loadGame(OTHER_PGN);
    expect(signal?.aborted).toBe(true);
    expect(batchEngine.dispose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('progressbar', { name: m.classify })).toBeNull();

    act(() => progress({ done: 2, total: 5, position: { fen: START_FEN, depth: 0, lines: [], score: { type: 'cp', value: 0 }, bestMove: null } }));
    await act(async () => finish());
    expect(screen.queryByRole('progressbar', { name: m.classify })).toBeNull();
    expect(screen.queryByText(m.classifyDone)).toBeNull();
  });
});

describe.each<Locale>(['pt-BR', 'en'])('a game opened from its review (%s)', (locale) => {
  const m = analysisMessages[locale];
  const fixture = (name: string) => readFileSync(join(process.cwd(), 'src/features/review/__tests__/fixtures', name), 'utf8');

  function reviewedGame() {
    const pgn = fixture('rated-game.pgn');
    const game = saveGame({ pgn, white: 'White', black: 'Black', result: '1-0', playerColor: 'white', source: 'pgn', playedAt: null })!;
    const positions = JSON.parse(fixture('rated-game-d18.json')) as PositionEval[];
    saveReview(game, { version: 1, gameId: game.id, pgnHash: hashPgn(game.pgn), analyzedAt: '2026-12-16T00:00:00Z', settings: { depth: 18, movetimeMs: null, multiPv: 2 }, positions });
    return { game, review: loadReview(game)! };
  }

  const shownClass = (ply: number) => document.querySelector(`[data-ply="${ply}"] [data-class]`)?.getAttribute('data-class') ?? null;

  it("shows the review's class on every move of the game, before any live analysis", () => {
    setLocale(locale);
    setMediaQuery(DESKTOP, true);
    const { game, review } = reviewedGame();
    renderAt(paths.analysis({ pgn: game.pgn, game: game.id }));
    fireEvent.click(screen.getByRole('tab', { name: m.moves }));
    expect(screen.getByText(m.reviewNote)).toBeInTheDocument();
    for (const move of review.moves) expect(shownClass(move.ply)).toBe(move.classification === 'good' ? null : move.classification);
    // 21.Rxa6 is the review's Brilliant, and the cursor's move says where its class comes from.
    expect(shownClass(41)).toBe('brilliant');
    expect(screen.getByText(m.fromReview)).toBeInTheDocument();
  });

  it('without the game id the same PGN waits for the engine', () => {
    setLocale(locale);
    setMediaQuery(DESKTOP, true);
    const { game } = reviewedGame();
    renderAt(paths.analysis({ pgn: game.pgn }));
    fireEvent.click(screen.getByRole('tab', { name: m.moves }));
    expect(screen.queryByText(m.reviewNote)).toBeNull();
    expect(shownClass(41)).toBeNull();
  });

  it('loading another game drops the link to the review', () => {
    setLocale(locale);
    setMediaQuery(DESKTOP, true);
    const { game } = reviewedGame();
    renderAt(paths.analysis({ pgn: game.pgn, game: game.id }));
    // The same opening under other ratings: on its own curve its classes are its own.
    const opening = parseInput(game.pgn)!.plies.slice(0, 13).map((p) => p.san);
    const other = `[Site "Chess.com"]\n[WhiteElo "2200"]\n[BlackElo "2200"]\n\n${opening.join(' ')}`;
    fireEvent.click(screen.getByRole('tab', { name: m.loadTab }));
    fireEvent.change(screen.getByRole('textbox', { name: m.load }), { target: { value: other } });
    fireEvent.click(screen.getByRole('button', { name: m.loadButton }));
    fireEvent.click(screen.getByRole('tab', { name: m.moves }));
    expect(document.querySelector('[data-ply="13"]')).not.toBeNull();
    expect(screen.queryByText(m.reviewNote)).toBeNull();
    expect(screen.queryByText(m.fromReview)).toBeNull();
  });

  it('a deleted game or a changed PGN has no review to show', () => {
    setLocale(locale);
    setMediaQuery(DESKTOP, true);
    const { game } = reviewedGame();
    updateGame(game.id, { pgn: parseInput(game.pgn)!.plies.slice(0, 6).map((p) => p.san).join(' ') });
    renderAt(paths.analysis({ pgn: game.pgn, game: game.id }));
    fireEvent.click(screen.getByRole('tab', { name: m.moves }));
    expect(screen.queryByText(m.reviewNote)).toBeNull();
    cleanup();

    deleteGame(game.id);
    renderAt(paths.analysis({ pgn: game.pgn, game: game.id }));
    fireEvent.click(screen.getByRole('tab', { name: m.moves }));
    expect(screen.queryByText(m.reviewNote)).toBeNull();
    expect(shownClass(41)).toBeNull();
  });

  it("a move played off the game is the analysis's own, and the batch starts there", () => {
    setLocale(locale);
    setMediaQuery(DESKTOP, true);
    const { game, review } = reviewedGame();
    analyzePositions.mockReturnValue(new Promise(() => {}));
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(); // the move sound
    renderAt(paths.analysis({ pgn: game.pgn, game: game.id }));
    // Back to after 20...b5, and play the engine's 21.Bb3 instead of the game's 21.Rxa6.
    fireEvent.click(screen.getByRole('tab', { name: m.moves }));
    fireEvent.click(document.querySelector('[data-ply="40"]')!);
    fireEvent.click(screen.getByRole('tab', { name: m.engine }));
    const before = review.moves[40].fenBefore;
    act(() => {
      analyze.mock.calls.at(-1)![1].onUpdate({ fen: before, depth: 10, bestMove: 'a4b3', lines: [{ multipv: 1, depth: 10, score: { type: 'cp', value: 300 }, pv: ['a4b3'] }] });
    });
    fireEvent.click(screen.getAllByTitle(m.playFirstMove)[0]);
    fireEvent.click(screen.getByRole('tab', { name: m.moves }));

    expect(document.querySelector('[data-ply="41"]')).toHaveTextContent(/b3/);
    expect(shownClass(41)).toBeNull(); // no engine result after 21.Bb3 yet
    expect(screen.getByText(m.reviewNote)).toBeInTheDocument();
    expect(screen.queryByText(m.fromReview)).toBeNull();
    // Every position up to 20...b5 has the review's evaluation: the batch only needs the new one.
    fireEvent.click(screen.getByRole('button', { name: m.classify }));
    expect(analyzePositions).toHaveBeenCalledTimes(1);
    const offGame = playMove(goTo(parseInput(game.pgn)!, 40), 'a4b3')!;
    expect(analyzePositions.mock.calls[0][0]).toEqual([currentFen(offGame)]);
    play.mockRestore();
  });
});
