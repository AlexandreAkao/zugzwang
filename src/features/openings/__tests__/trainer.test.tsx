import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { CSSProperties } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardArrow } from '../../../components/Board.tsx';
import { BOARD_ARROW, SQUARE_STYLES } from '../../../components/boardTheme.ts';
import { setLocale } from '../../../i18n/index.ts';
import { paths } from '../../../lib/paths.ts';
import { DESKTOP_QUERY } from '../../../lib/useMediaQuery.ts';
import { expectHeadingOrder } from '../../../test/headings.ts';
import { setMediaQuery } from '../../../test/matchMedia.ts';
import { getOpening } from '../data/index.ts';
import { STANDARD_START_FEN, getLines } from '../model/lines.ts';
import { computePositions, sanSquares } from '../model/position.ts';
import { loadProgress } from '../progressStore.ts';
import OpeningsPage from '../OpeningsPage.tsx';
import TrainerSession from '../ui/TrainerSession.tsx';

type Move = { from: string; to: string };
type BoardProps = {
  fen: string;
  arrows?: BoardArrow[];
  squareStyles?: Record<string, CSSProperties>;
  interactive?: boolean;
  onMove?: (move: Move) => boolean;
};
type Analysis = { lines: { score: { type: 'cp' | 'mate'; value: number } }[] };

// The real board needs drag events; this stand-in keeps the latest props so tests can read the
// position, the arrows and the marked squares, and play moves through `onMove`.
const board = vi.hoisted(() => ({ props: null as null | BoardProps }));
vi.mock('../../../components/Board.tsx', () => ({
  Board: (props: BoardProps) => {
    board.props = props;
    return <div data-testid="board" data-fen={props.fen} />;
  },
}));

// Every analysis waits on the same promise, which the test resolves when it wants the answer,
// unless `byFen` holds a ready answer for the analysed position.
const engine = vi.hoisted(() => ({
  resolve: (_: Analysis) => {},
  promise: null as null | Promise<Analysis>,
  byFen: new Map<string, Analysis>(),
}));
function holdEngine() {
  engine.promise = new Promise<Analysis>((r) => {
    engine.resolve = r;
  });
}
vi.mock('../../../engine/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../engine/index.ts')>()),
  getEngine: () => ({
    analyze: (fen: string) => {
      const ready = engine.byFen.get(fen);
      return ready ? Promise.resolve(ready) : engine.promise;
    },
  }),
}));

beforeEach(() => {
  holdEngine();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  board.props = null;
  engine.byFen.clear();
});

const afterE4 = computePositions(STANDARD_START_FEN, ['e4'])[1].fen;
const live = () => document.querySelector<HTMLElement>('[aria-live="polite"]')!;
/** The FeedbackBox around a text. */
const boxOf = (el: HTMLElement) => el.closest<HTMLElement>('.rounded-control')!;

function startTraining() {
  setLocale('en');
  render(
    <MemoryRouter initialEntries={[`/openings/caro-kann/train?variation=${encodeURIComponent('e4 c6 d4 d5 e5')}`]}>
      <Routes>
        <Route path="/openings/*" element={<OpeningsPage />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: /Start training/ }));
}

function play(move: Move): boolean {
  let accepted = false;
  act(() => {
    accepted = board.props!.onMove!(move);
  });
  return accepted;
}

/** Plays every user move of `sans` as the board asks for it, letting the opponent's pauses run. */
function finishLine(sans: readonly string[]) {
  const fens = computePositions(STANDARD_START_FEN, [...sans]).map((p) => p.fen);
  for (let i = 0; i < sans.length * 2 && !screen.queryByRole('button', { name: 'Next line' }); i++) {
    act(() => vi.advanceTimersByTime(700));
    const ply = fens.indexOf(board.props!.fen);
    if (board.props!.interactive) expect(play(sanSquares(board.props!.fen, sans[ply])!)).toBe(true);
  }
  expect(screen.getByRole('button', { name: 'Next line' })).toBeInTheDocument();
}

/** A one-session TrainerSession over a two-ply line, so the user's single move ends it. */
function renderShortSession() {
  setLocale('en');
  const line = { ...getLines(getOpening('italian')!)[0], id: 'test-line', sans: ['e4', 'e5'] };
  render(
    <MemoryRouter>
      <TrainerSession initialLine={line} pickNext={() => null} exitLabel="Exit" onExit={() => {}} />
    </MemoryRouter>,
  );
}

describe('openings trainer', () => {
  it('brings the session to the top of the page', async () => {
    // On a phone Start training sits under the long setup card, so the page is scrolled when the board appears.
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    startTraining();
    expect(screen.getByTestId('board')).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('returns to the position after a wrong move without the answer', async () => {
    startTraining();
    await screen.findByText('Opponent played 1.e4.', {}, { timeout: 3000 });

    expect(play({ from: 'e7', to: 'e5' })).toBe(false);
    expect(board.props!.fen).toBe(afterE4);
    expect(board.props!.interactive).toBe(true);
    expect(board.props!.arrows).toEqual([{ from: 'e7', to: 'e5', color: BOARD_ARROW.danger }]);
    expect(live()).toHaveTextContent("1...e5 isn't the repertoire move.");
    expect(live()).toHaveTextContent('Try another move.');
    const verdict = boxOf(screen.getByText("1...e5 isn't the repertoire move."));
    expect(verdict).toHaveClass('border-danger');
    expect(verdict).toHaveTextContent('Try another move.');
    expect(verdict).not.toHaveTextContent('c6');

    await act(async () => engine.resolve({ lines: [{ score: { type: 'cp', value: -80 } }] }));
    expect(verdict).toHaveTextContent('Stockfish, from your point of view:');
    expect(verdict).not.toHaveTextContent('c6');
    // The engine's answer is only on screen; the live region does not read it.
    expect(live()).not.toHaveTextContent('Stockfish, from your point of view:');

    // The same wrong move again is read again, and counts once on this move.
    holdEngine();
    const before = live().firstChild;
    expect(play({ from: 'e7', to: 'e5' })).toBe(false);
    expect(live().firstChild).not.toBe(before);
    expect(live()).toHaveTextContent("1...e5 isn't the repertoire move.");
    expect(document.body).toHaveTextContent('Mistakes in this line: 1');

    // On phones the verdict comes before the panel's sections.
    const training = screen.getByRole('heading', { level: 2, name: 'Training' });
    expect(boxOf(screen.getByText("1...e5 isn't the repertoire move.")).compareDocumentPosition(training)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );

    expect(play({ from: 'c7', to: 'c6' })).toBe(true);
    expect(board.props!.arrows).toEqual([]);
    expect(screen.queryByText("1...e5 isn't the repertoire move.")).not.toBeInTheDocument();
  });

  it("gives both engine scores from a Black player's point of view", async () => {
    // Stockfish scores from White's side: after 1...e5 White stands +0.30, after 1...c6 White stands -0.45.
    const [mine, book] = [['e4', 'e5'], ['e4', 'c6']].map((sans) => computePositions(STANDARD_START_FEN, sans)[2].fen);
    engine.byFen.set(mine, { lines: [{ score: { type: 'cp', value: 30 } }] });
    engine.byFen.set(book, { lines: [{ score: { type: 'cp', value: -45 } }] });
    startTraining();
    await screen.findByText('Opponent played 1.e4.', {}, { timeout: 3000 });

    play({ from: 'e7', to: 'e5' });
    expect(
      await screen.findByText('Stockfish, from your point of view: your move -0.30, the repertoire move +0.45. Try another move.'),
    ).toBeInTheDocument();
  });

  it('turns off Hint once the solution is shown', async () => {
    startTraining();
    await screen.findByText('Opponent played 1.e4.', {}, { timeout: 3000 });
    const hint = screen.getByRole('button', { name: 'Hint' });
    expect(hint).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Show solution' }));
    expect(screen.getByRole('button', { name: 'Show solution' })).toBeDisabled();
    expect(hint).toBeDisabled();
  });

  it('shows hint and solution only on request', async () => {
    startTraining();
    await screen.findByText('Opponent played 1.e4.', {}, { timeout: 3000 });
    expect(board.props!.squareStyles ?? {}).toEqual({});
    expect(board.props!.arrows).toEqual([]);

    // Both stay available after a mistake.
    play({ from: 'e7', to: 'e5' });
    const hint = screen.getByRole('button', { name: 'Hint' });
    const solution = screen.getByRole('button', { name: 'Show solution' });
    expect(hint).toBeEnabled();
    expect(solution).toBeEnabled();

    fireEvent.click(hint);
    expect(board.props!.squareStyles).toEqual({ c7: SQUARE_STYLES.hint });
    expect(screen.getByText('The highlighted piece is the one to move.')).toBeInTheDocument();
    expect(live()).toHaveTextContent('The highlighted piece is the one to move.');
    expect(board.props!.arrows).toEqual([]);
    expect(hint).toBeDisabled();

    fireEvent.click(solution);
    expect(board.props!.arrows).toEqual([{ from: 'c7', to: 'c6', color: BOARD_ARROW.success }]);
    expect(live()).toHaveTextContent('The repertoire move is 1...c6.');
    expect(live()).toHaveTextContent('Play it on the board.');
    expect(solution).toBeDisabled();
    // The mistake, the hint and the solution count once on this move.
    expect(document.body).toHaveTextContent('Mistakes in this line: 1');

    expect(play({ from: 'c7', to: 'c6' })).toBe(true);
    expect(board.props!.arrows).toEqual([]);
    expect(board.props!.squareStyles ?? {}).toEqual({});
  });

  it('drops late answers when the line changes', async () => {
    startTraining();
    await screen.findByText('Opponent played 1.e4.', {}, { timeout: 3000 });
    const region = live();

    play({ from: 'e7', to: 'e5' });
    fireEvent.click(screen.getByRole('button', { name: 'Skip line' }));
    expect(live()).toBe(region);
    await act(async () => engine.resolve({ lines: [{ score: { type: 'cp', value: -80 } }] }));
    expect(document.body).not.toHaveTextContent('Stockfish, from your point of view:');
    expect(screen.queryByText("1...e5 isn't the repertoire move.")).not.toBeInTheDocument();
  });

  it('cancels the opponent pause when the line restarts', () => {
    vi.useFakeTimers();
    startTraining();
    expect(live()).toHaveTextContent('Your opponent is moving…');
    const region = live();

    act(() => vi.advanceTimersByTime(400));
    fireEvent.click(screen.getByRole('button', { name: 'Restart line' }));
    expect(live()).toBe(region);
    act(() => vi.advanceTimersByTime(1000));

    expect(board.props!.fen).toBe(afterE4);
    expect(screen.getAllByText('Opponent played 1.e4.')).toHaveLength(1);
    expect(board.props!.interactive).toBe(true);
  });

  it("records a line that ends on the opponent's move once", async () => {
    setLocale('en');
    const line = { ...getLines(getOpening('italian')!)[0], id: 'test-line', sans: ['e4', 'e5'] };
    render(
      <MemoryRouter>
        <TrainerSession initialLine={line} pickNext={() => null} exitLabel="Exit" onExit={() => {}} />
      </MemoryRouter>,
    );

    expect(play({ from: 'e2', to: 'e4' })).toBe(true);
    const done = await screen.findByText('Perfect! Line completed without mistakes.', {}, { timeout: 3000 });
    expect(boxOf(done)).toHaveClass('border-success');
    await waitFor(() => expect(loadProgress()[line.id]?.reps).toBe(1));
    expect(screen.queryByText('Your turn')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next line' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Study this line' })).toBeInTheDocument();
  });

  it('finishing the session moves focus to its heading', async () => {
    renderShortSession();
    play({ from: 'e2', to: 'e4' });
    fireEvent.click(await screen.findByRole('button', { name: 'Next line' }, { timeout: 3000 }));
    expect(screen.getByRole('heading', { level: 2, name: 'Session complete' })).toHaveFocus();
    cleanup();

    renderShortSession();
    fireEvent.click(screen.getByRole('button', { name: 'Skip line' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Session complete' })).toHaveFocus();
  });

  it('does not take focus when it starts without an opening', () => {
    setLocale('en');
    const line = { ...getLines(getOpening('italian')!)[0], openingId: 'missing' };
    render(
      <MemoryRouter>
        <TrainerSession initialLine={line} pickNext={() => null} exitLabel="Exit" onExit={() => {}} />
      </MemoryRouter>,
    );
    const title = screen.getByRole('heading', { level: 2, name: 'Session complete' });
    expect(title).not.toHaveFocus();
    expect(title).not.toHaveAttribute('tabindex');
  });

  it('the line result actions sit in a grid of equal columns, two where they fit and one below', async () => {
    renderShortSession();
    play({ from: 'e2', to: 'e4' });
    const next = await screen.findByRole('button', { name: 'Next line' }, { timeout: 3000 });
    const actions = [
      next,
      screen.getByRole('button', { name: 'Repeat this line' }),
      screen.getByRole('link', { name: 'Study this line' }),
      screen.getByRole('button', { name: 'Exit' }),
    ];
    const grid = next.parentElement!;
    // Each column is at least 10rem and at least half the row, so there are never more than two.
    expect(grid).toHaveClass('grid', 'w-full', 'gap-2', 'grid-cols-[repeat(auto-fit,minmax(max(10rem,calc(50%_-_0.5rem)),1fr))]');
    for (const action of actions) {
      expect(action.parentElement).toBe(grid);
      expect(action).toHaveClass('w-full');
    }
  });

  it('keeps heading levels in order on desktop, before and after the line result', () => {
    vi.useFakeTimers();
    setMediaQuery(DESKTOP_QUERY, true);
    setLocale('en');
    const line = getLines(getOpening('italian')!).find((l) => l.sans.length === 9)!;
    render(
      <MemoryRouter initialEntries={[paths.openingTrain('italian', { line: line.id })]}>
        <Routes>
          <Route path="/openings/*" element={<OpeningsPage />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Start training/ }));
    expectHeadingOrder();
    finishLine(line.sans);
    expectHeadingOrder();
  });
});
