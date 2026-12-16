import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardArrow } from '../../../components/Board.tsx';
import { BOARD_ARROW } from '../../../components/boardTheme.ts';
import { setLocale, type Locale } from '../../../i18n/index.ts';
import { paths } from '../../../lib/paths.ts';
import { DESKTOP_QUERY } from '../../../lib/useMediaQuery.ts';
import { expectHeadingOrder } from '../../../test/headings.ts';
import { setMediaQuery } from '../../../test/matchMedia.ts';
import { getOpening } from '../data/index.ts';
import { getLines, lineId, startFenOf } from '../model/lines.ts';
import OpeningsPage from '../OpeningsPage.tsx';

type Move = { from: string; to: string };
type BoardProps = { fen: string; arrows?: BoardArrow[]; onMove?: (move: Move) => boolean };

// The real board needs drag events; this stand-in keeps the latest props so tests can read the
// position and the arrows, and play moves through `onMove`.
const board = vi.hoisted(() => ({ props: null as null | BoardProps }));
vi.mock('../../../components/Board.tsx', () => ({
  Board: (props: BoardProps) => {
    board.props = props;
    return <div data-testid="board" data-fen={props.fen} />;
  },
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  board.props = null;
});

function renderStudy(entry = '/openings/caro-kann/study') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/openings/*" element={<OpeningsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const live = () => document.querySelector<HTMLElement>('[aria-live="polite"]')!;
/** The FeedbackBox around a text. */
const boxOf = (el: HTMLElement) => el.closest<HTMLElement>('.rounded-control')!;
const arrowColors = () => (board.props?.arrows ?? []).map((a) => a.color);

describe('openings study', () => {
  it('keeps heading levels in order on desktop', () => {
    setMediaQuery(DESKTOP_QUERY, true);
    setLocale('en');
    renderStudy();
    expectHeadingOrder();
  });

  it('reads the move and whose turn after each step', () => {
    setLocale('en');
    renderStudy();
    expect(screen.getByText('Starting position. Step forward to begin.')).toBeInTheDocument();
    expect(live()).toHaveTextContent('Starting position. Step forward to begin.');

    const forward = screen.getByRole('button', { name: 'Forward' });
    fireEvent.click(forward);
    expect(boxOf(screen.getByText('Your turn'))).toHaveTextContent('1.e4');
    expect(live()).toHaveTextContent('1.e4. Your turn.');
    // The user's move is next: the arrows are the user's.
    expect(arrowColors().length).toBeGreaterThan(0);
    expect(arrowColors().every((c) => c === BOARD_ARROW.accent)).toBe(true);

    fireEvent.click(forward);
    const feedback = boxOf(screen.getByText('1...c6'));
    // The verdict names whose turn it is, not the move just played.
    expect(within(feedback).getByText('Opponent to move')).toBeInTheDocument();
    expect(within(feedback).queryByText("Opponent's reply")).not.toBeInTheDocument();
    expect(live()).toHaveTextContent('1...c6');
    expect(live()).toHaveTextContent('Opponent to move');
    // The Move section's heading still captions the list of replies below it.
    expect(screen.getByRole('heading', { level: 3, name: "Opponent's reply" })).toBeInTheDocument();

    // The comment sits in the Move section and is not read out at each step.
    const comment = 'The Caro-Kann: prepares ...d5 with support from the c-pawn.';
    const moveSection = screen.getByRole('heading', { level: 2, name: 'Move' }).closest<HTMLElement>('.rounded-card')!;
    expect(within(moveSection).getByText(comment)).toBeInTheDocument();
    expect(live()).not.toHaveTextContent(comment);

    // The opponent's replies are next: the arrows are the opponent's.
    expect(arrowColors().length).toBeGreaterThan(0);
    expect(arrowColors().every((c) => c === BOARD_ARROW.info)).toBe(true);
  });

  it.each<[Locale, string, string, string]>([
    ['en', 'Forward', "1...e5 isn't part of this repertoire.", 'Choose one of the suggested moves.'],
    ['pt-BR', 'Avançar', '1...e5 não faz parte deste repertório.', 'Escolha um dos lances indicados.'],
  ])('marks a move outside the repertoire (%s)', (locale, forwardName, title, text) => {
    setLocale(locale);
    renderStudy();
    fireEvent.click(screen.getByRole('button', { name: forwardName })); // 1.e4

    let accepted = true;
    act(() => {
      accepted = board.props!.onMove!({ from: 'e7', to: 'e5' });
    });
    expect(accepted).toBe(false);
    const feedback = boxOf(screen.getByText(title));
    expect(feedback).toHaveClass('border-danger');
    expect(within(feedback).getByText(text)).toBeInTheDocument();
    expect(live()).toHaveTextContent(`${title} ${text}`);
    expect(board.props!.arrows).toContainEqual({ from: 'e7', to: 'e5', color: BOARD_ARROW.danger });

    fireEvent.click(screen.getByRole('button', { name: forwardName }));
    expect(screen.queryByText(title)).not.toBeInTheDocument();
    expect(arrowColors()).not.toContain(BOARD_ARROW.danger);
  });

  it('names the sections in both languages', () => {
    renderStudy();
    expect(screen.getByRole('heading', { level: 2, name: 'Jogada' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Lances' })).toBeInTheDocument();
    act(() => setLocale('en'));
    expect(screen.getByRole('heading', { level: 2, name: 'Move' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Moves' })).toBeInTheDocument();
  });

  it('keeps the analyze link in the Move panel, on the current position', () => {
    setMediaQuery(DESKTOP_QUERY, true);
    setLocale('en');
    renderStudy();
    const forward = screen.getByRole('button', { name: 'Forward' });
    fireEvent.click(forward);
    fireEvent.click(forward);

    const link = screen.getByRole('link', { name: 'Analyze on the board' });
    expect(screen.getByRole('tabpanel', { name: 'Move' })).toContainElement(link);
    // The row under the board holds the four steps and Show arrows only.
    const controls = forward.parentElement!;
    expect(controls).not.toContainElement(link);
    expect(controls.children).toHaveLength(5);
    expect(link).toHaveAttribute('href', paths.analysis({ fen: board.props!.fen }));
  });

  it('leaves the arrows to the control that owns them', () => {
    setMediaQuery(DESKTOP_QUERY, true);
    setLocale('en');
    renderStudy();
    const start = board.props!.fen;

    const moveTab = screen.getByRole('tab', { name: 'Move' });
    moveTab.focus();
    fireEvent.keyDown(moveTab, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Moves' })).toHaveAttribute('aria-selected', 'true');
    expect(board.props!.fen).toBe(start);

    const arrows = screen.getByRole('checkbox', { name: 'Show arrows' });
    arrows.focus();
    fireEvent.keyDown(arrows, { key: 'ArrowRight' });
    expect(board.props!.fen).toBe(start);

    arrows.blur();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    const afterE4 = board.props!.fen;
    expect(afterE4).not.toBe(start);
    expect(screen.getByRole('button', { name: '1.e4' })).toHaveAttribute('aria-current', 'step');
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    expect(board.props!.fen).toBe(start);
  });

  it('offers to train the line at its end, and goes back to the start', () => {
    setLocale('en');
    const opening = getOpening('caro-kann')!;
    const line = getLines(opening)[1];
    renderStudy(paths.openingStudy(opening.id, line.id));
    expect(board.props!.fen).toBe(startFenOf(opening));

    fireEvent.click(screen.getByRole('button', { name: 'End' }));
    expect(screen.getByText('You have reached the end of this repertoire line.')).toBeInTheDocument();

    // The link trains this one line, and its name is plain text.
    const train = screen.getByRole('link', { name: 'Train this line' });
    expect(train).toHaveAttribute('href', paths.openingTrain(opening.id, { line: lineId(opening.id, line.sans) }));
    expect(train).toHaveAccessibleName('Train this line');
    expect(train.textContent).not.toMatch(/\p{Extended_Pictographic}/u);

    fireEvent.click(screen.getByRole('button', { name: 'Back to the start' }));
    expect(board.props!.fen).toBe(startFenOf(opening));
    expect(screen.getByText('Starting position. Step forward to begin.')).toBeInTheDocument();
  });
});
