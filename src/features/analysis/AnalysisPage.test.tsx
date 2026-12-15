import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { dismissToast, ToastHost } from '../../components/ui/index.ts';
import { setLocale, type Locale } from '../../i18n/index.ts';
import { START_FEN } from '../../lib/chess.ts';
import { setMediaQuery } from '../../test/matchMedia.ts';
import { LABELS } from '../review/labels.ts';
import { GAME } from '../review/messages.ts';
import type { OpeningBook } from '../review/book.ts';
import AnalysisPage from './AnalysisPage.tsx';
import { currentFen, parseInput } from './line.ts';
import { analysisMessages } from './messages.ts';

const analyze = vi.hoisted(() => vi.fn());
vi.mock('../../engine/index.ts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../engine/index.ts')>(),
  getEngine: () => ({ analyze }),
}));

const book = vi.hoisted(() => ({ current: null as OpeningBook | null }));
vi.mock('../review/useBook.ts', () => ({ useBook: () => book.current }));

const DESKTOP = '(min-width: 1024px)';

beforeEach(() => {
  // The engine stays busy unless a test resolves it.
  analyze.mockReturnValue(new Promise(() => {}));
});

afterEach(() => {
  cleanup();
  act(() => dismissToast());
  analyze.mockReset();
  book.current = null;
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
  renderAt('/analysis?pgn=' + encodeURIComponent('1. e4'));
  fireEvent.click(screen.getByRole('tab', { name: m.moves }));

  expect(screen.getByTestId('move-class')).toHaveTextContent(l.classSentence.book('e4'));
  expect(screen.getByTestId('square-badge')).toHaveAttribute('data-square', 'e4');
  expect(document.querySelector('[data-class="book"] svg')).not.toBeNull();
  expect(screen.getByText(GAME[locale].legend).closest('details')).not.toHaveAttribute('open');
  const live = document.querySelector('[aria-live="polite"]');
  expect(live).toHaveTextContent(m.blackTurn);
  expect(live).toHaveTextContent(l.classSentence.book('e4'));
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
