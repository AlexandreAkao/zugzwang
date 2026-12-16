import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boardMessages } from '../../components/messages.ts';
import { ConfirmHost } from '../../components/ui/index.ts';
import { setLocale, type Locale } from '../../i18n/index.ts';
import { setMediaQuery } from '../../test/matchMedia.ts';
import { listGames } from '../../lib/games.ts';
import { saveJSON } from '../../lib/storage.ts';
import { playMessages } from './messages.ts';
import PlayPage from './PlayPage.tsx';

const engine = vi.hoisted(() => ({ replies: [] as ((uci: string) => void)[], bestMove: vi.fn() }));
vi.mock('../../engine/index.ts', () => ({
  getEngine: () => ({
    newGame: () => Promise.resolve(),
    bestMove: engine.bestMove,
    stop: () => {},
  }),
}));

const DESKTOP = '(min-width: 64rem)';
/** The bot's minimum reply delay. */
const BOT_DELAY_MS = 350;
const LOCALES: Locale[] = ['pt-BR', 'en'];

/** Runs the fake clock forward, settling the promises in between. */
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const live = () => document.querySelector('[aria-live="polite"]')!;
const square = (name: string) => document.querySelector(`[data-square="${name}"]`)!;

function renderPage() {
  render(
    <MemoryRouter>
      <PlayPage />
      <ConfirmHost />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  engine.replies = [];
  engine.bestMove.mockReset().mockImplementation(() => new Promise<string>((resolve) => engine.replies.push(resolve)));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(Math, 'random').mockReturnValue(0.99); // never a random bot move
  // Black (the bot) is to move and has mate in one: 2... Qh4#.
  saveJSON('play:current', { playerColor: 'white', levelId: 3, moves: ['f2f3', 'e7e5', 'g2g4'], startedAt: '2026-12-13T12:00:00.000Z' });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('retries the failed bot move in the same game and clears the error', async () => {
  engine.bestMove.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('b8c6');
  render(<MemoryRouter><PlayPage /></MemoryRouter>);
  await advance(0);
  expect(screen.getByRole('alert')).toHaveTextContent('offline');
  const retry = screen.getByRole('button', { name: 'Tentar de novo' });
  expect(screen.queryByText('Stockfish está pensando…')).toBeNull();
  vi.mocked(Math.random).mockReturnValue(0); // retry the engine even at levels with random moves
  fireEvent.click(retry);
  await advance(BOT_DELAY_MS);
  expect(screen.getByTestId('turn-status')).toHaveTextContent('Sua vez');
  expect(engine.bestMove).toHaveBeenCalledTimes(2);
  expect(engine.bestMove.mock.calls[1]).toEqual(engine.bestMove.mock.calls[0]);
  expect(screen.queryByText('offline')).toBeNull();
  expect(retry).not.toBeInTheDocument();
});

it('turn-status stays on screen when the engine fails', async () => {
  // The bot plays White and its first move fails.
  saveJSON('play:current', { playerColor: 'black', levelId: 3, moves: [], startedAt: '2026-12-13T12:00:00.000Z' });
  engine.bestMove.mockRejectedValueOnce(new Error('offline'));
  renderPage();
  await advance(0);
  expect(screen.getByRole('alert')).toHaveTextContent('offline');
  expect(screen.getByTestId('turn-status')).toHaveTextContent('offline');
  expect(screen.getByTestId('turn-status')).not.toHaveTextContent(playMessages['pt-BR'].thinking);
});

describe('PlayPage confirmations', () => {
  describe.each(LOCALES)('in %s', (locale) => {
    const m = playMessages[locale];

    it.each(['resign', 'newGame'] as const)('holds even a mating reply while confirming (%s)', async (trigger) => {
      setLocale(locale);
      renderPage();
      await advance(0);
      expect(engine.replies).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: m[trigger] }));
      await advance(0);
      const dialog = screen.getByRole('dialog', { name: m[trigger] });

      engine.replies[0]('d8h4');
      await advance(BOT_DELAY_MS);
      expect(listGames()).toHaveLength(0);
      expect(live()).not.toHaveTextContent('Qh4#');
      expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
      expect(screen.queryByTestId('game-verdict')).toBeNull();

      fireEvent.click(within(dialog).getByRole('button', { name: locale === 'en' ? 'Cancel' : 'Cancelar' }));
      await advance(0);
      expect(engine.replies).toHaveLength(2);
      engine.replies[1]('d8h4');
      await advance(BOT_DELAY_MS - 1);
      expect(screen.queryByTestId('game-verdict')).toBeNull();
      expect(listGames()).toHaveLength(0);

      await advance(1);
      expect(listGames()).toHaveLength(1);
      expect(live()).toHaveTextContent(m.botPlayed('Qh4#'));
      expect(live()).toHaveTextContent(m.lost);
      expect(live()).not.toHaveTextContent(m.yourTurn);
      expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
      expect(vi.mocked(HTMLMediaElement.prototype.play).mock.contexts[0]).toHaveAttribute('src', '/sounds/felt/check.wav');
      expect(screen.getByTestId('game-verdict')).toHaveTextContent(m.lost);
    });
  });
});

describe('PlayPage workspace', () => {
  describe.each(LOCALES)('in %s', (locale) => {
    const m = playMessages[locale];

    it('configures one panel and switches to moves', async () => {
      localStorage.clear();
      setLocale(locale);
      setMediaQuery(DESKTOP, true);
      renderPage();

      expect(screen.getByRole('img', { name: boardMessages[locale].label })).toBeVisible();
      expect(screen.queryByRole('tablist')).toBeNull();
      expect(screen.getByRole('heading', { name: m.newGame })).toBeVisible();
      expect(within(screen.getByRole('radiogroup', { name: m.level })).getAllByRole('radio')).toHaveLength(8);
      expect(screen.getByRole('radio', { name: m.colors.white })).toHaveAttribute('aria-checked', 'true');
      expect(within(screen.getByRole('radiogroup', { name: m.level })).getByRole('radio', { checked: true })).toHaveAccessibleName(/^3\./);

      fireEvent.click(screen.getByRole('button', { name: m.start }));
      await advance(0);
      expect(screen.getByRole('group', { name: boardMessages[locale].label })).toBeVisible();
      fireEvent.click(screen.getByRole('tab', { name: m.moves }));
      expect(screen.getByRole('tabpanel', { name: m.moves })).toHaveTextContent(m.firstMove);
      expect(engine.bestMove).not.toHaveBeenCalled();
    });

    it('plays Black when Black is picked, and remembers the choice', async () => {
      localStorage.clear();
      setLocale(locale);
      renderPage();
      // The setup preview is White's view.
      expect(document.querySelector('[data-square]')).toHaveAttribute('data-square', 'a8');

      fireEvent.click(screen.getByRole('radio', { name: m.colors.black }));
      fireEvent.click(screen.getByRole('button', { name: m.start }));
      await advance(0);

      expect(JSON.parse(localStorage.getItem('zugzwang:play:prefs') ?? 'null')).toMatchObject({ color: 'black' });
      expect(JSON.parse(localStorage.getItem('zugzwang:play:current') ?? 'null')).toMatchObject({ playerColor: 'black' });
      // Black at the bottom: the board's first square is h1 instead of a8.
      expect(document.querySelector('[data-square]')).toHaveAttribute('data-square', 'h1');
      expect(engine.replies).toHaveLength(1);
    });

    it('shows a win even on the moves tab', async () => {
      setLocale(locale);
      setMediaQuery(DESKTOP, true);
      saveJSON('play:current', { playerColor: 'black', levelId: 3, moves: ['f2f3', 'e7e5', 'g2g4'], startedAt: '2026-12-13T12:00:00.000Z' });
      renderPage();
      expect(live()).toHaveTextContent(m.botPlayed('g4'));

      fireEvent.click(screen.getByRole('tab', { name: m.moves }));
      fireEvent.click(square('d8'));
      fireEvent.click(square('h4'));
      await advance(0);

      expect(screen.getByTestId('game-verdict')).toHaveTextContent(m.won);
      const box = screen.getByTestId('game-verdict').closest<HTMLElement>('.bg-success-soft')!;
      expect(box).not.toBeNull();
      const panel = screen.getByRole('tabpanel', { name: m.moves });
      expect(panel).toBeVisible();
      // The result actions sit in the panel footer, under the active tab, not in the verdict box.
      const buttons = [m.reviewGame, m.openInAnalysis, m.newGame].map((name) => screen.getByRole('button', { name }));
      for (const button of buttons) {
        expect(button).toBeVisible();
        expect(box).not.toContainElement(button);
        expect(panel.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
      expect(buttons[0].compareDocumentPosition(buttons[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(buttons[1].compareDocumentPosition(buttons[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(live()).toHaveTextContent(m.played('Qh4#'));
      expect(live()).toHaveTextContent(m.won);
      expect(listGames()).toHaveLength(1);
    });
  });

  it('puts the result actions right under the verdict on phones', async () => {
    const m = playMessages['pt-BR'];
    saveJSON('play:current', { playerColor: 'black', levelId: 3, moves: ['f2f3', 'e7e5', 'g2g4'], startedAt: '2026-12-13T12:00:00.000Z' });
    renderPage();
    fireEvent.click(square('d8'));
    fireEvent.click(square('h4'));
    await advance(0);

    const box = screen.getByTestId('game-verdict').closest<HTMLElement>('.bg-success-soft')!;
    const order = [
      box,
      ...[m.reviewGame, m.openInAnalysis, m.newGame].map((name) => screen.getByRole('button', { name })),
      screen.getByRole('heading', { name: m.game }),
    ];
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(box).not.toContainElement(order[1]);
  });

  it('keeps the save-failed alert in the verdict box and two actions in the footer', async () => {
    const m = playMessages['pt-BR'];
    setMediaQuery(DESKTOP, true);
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === 'zugzwang:games') throw new Error('disk full');
      setItem.call(this, key, value);
    });
    saveJSON('play:current', { playerColor: 'black', levelId: 3, moves: ['f2f3', 'e7e5', 'g2g4'], startedAt: '2026-12-13T12:00:00.000Z' });
    renderPage();
    fireEvent.click(square('d8'));
    fireEvent.click(square('h4'));
    await advance(0);

    const box = screen.getByTestId('game-verdict').closest<HTMLElement>('.bg-success-soft')!;
    expect(within(box).getByRole('alert')).toHaveTextContent(m.saveFailed);
    expect(screen.queryByRole('button', { name: m.reviewGame })).toBeNull();
    for (const name of [m.openInAnalysis, m.newGame]) {
      const button = screen.getByRole('button', { name });
      expect(button).toBeVisible();
      expect(box).not.toContainElement(button);
    }
  });

  it('puts Start after the choices on a phone', () => {
    const m = playMessages['pt-BR'];
    localStorage.clear();
    renderPage();
    const level = screen.getByRole('radiogroup', { name: m.level });
    const start = screen.getByRole('button', { name: m.start });
    expect(level.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const card = level.closest('section');
    expect(card).not.toBeNull();
    expect(card).toContainElement(start);

    // On desktop, Start stays in the panel footer, outside the section's body.
    cleanup();
    setMediaQuery(DESKTOP, true);
    renderPage();
    const panel = screen.getByRole('region', { name: m.newGame });
    expect(panel).toContainElement(screen.getByRole('radiogroup', { name: m.level }));
    expect(panel).not.toContainElement(screen.getByRole('button', { name: m.start }));
  });

  it('brings the new game to the top of the page', () => {
    // On a phone Start sits under the levels, so the page is scrolled when the board appears.
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    localStorage.clear();
    renderPage();
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: playMessages['pt-BR'].start }));
    expect(screen.getByRole('group', { name: boardMessages['pt-BR'].label })).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it.each([['pt-BR', 'Voltar lance'], ['en', 'Take back']] as const)('labels the takeback with an icon (%s)', (locale, name) => {
    setLocale(locale);
    renderPage();
    expect(screen.getByRole('button', { name }).querySelector('svg')).not.toBeNull();
  });

  it('says whose turn it is once', async () => {
    const m = playMessages['pt-BR'];
    /** The turn as seen on screen; the live line also reads it to screen readers. */
    const shown = () => screen.getAllByText(m.yourTurn).filter((el) => !live().contains(el));
    setMediaQuery(DESKTOP, true);
    // No move yet: the turn is the feedback line's title.
    saveJSON('play:current', { playerColor: 'white', levelId: 3, moves: [], startedAt: '2026-12-13T12:00:00.000Z' });
    renderPage();
    expect(shown()).toHaveLength(1);
    expect(screen.getByTestId('turn-status')).toHaveTextContent(m.yourTurn);
    expect(screen.getByRole('tabpanel', { name: m.game })).not.toContainElement(screen.getByTestId('turn-status'));
    cleanup();

    // After the bot's move: the move is the title and the turn the paragraph under it.
    saveJSON('play:current', { playerColor: 'white', levelId: 3, moves: ['f2f3', 'e7e5', 'g2g4'], startedAt: '2026-12-13T12:00:00.000Z' });
    renderPage();
    await advance(0);
    engine.replies[0]('b8c6');
    await advance(BOT_DELAY_MS);
    expect(shown()).toHaveLength(1);
    const status = screen.getByTestId('turn-status');
    expect(status).toHaveTextContent(m.yourTurn);
    expect(screen.getByRole('tabpanel', { name: m.game })).not.toContainElement(status);
    const title = screen.getByText(/^Stockfish jogou/, { selector: 'p' });
    expect(title.parentElement).toContainElement(status);
  });

  it('selects a level from anywhere on its tile, including the rating', () => {
    localStorage.clear();
    renderPage();
    const level = screen.getByRole('radio', { name: '6. Avançado' });
    expect(level).not.toBeChecked();

    fireEvent.click(screen.getByText('~2000'));
    expect(level).toBeChecked();
    expect(screen.getByRole('radio', { name: '3. Casual' })).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: playMessages['pt-BR'].start }));
    expect(JSON.parse(localStorage.getItem('zugzwang:play:prefs') ?? 'null')).toMatchObject({ levelId: 6 });
  });

  it('announces the result and reason of a resignation without a new bot move', async () => {
    const m = playMessages['pt-BR'];
    renderPage();
    await advance(0);
    fireEvent.click(screen.getByRole('button', { name: m.resign }));
    await advance(0);
    fireEvent.click(within(screen.getByRole('dialog', { name: m.resign })).getByRole('button', { name: m.resign }));
    await advance(0);
    expect(engine.replies).toHaveLength(1);
    engine.replies[0]('d8h4');
    await advance(BOT_DELAY_MS);

    expect(live()).toHaveTextContent(m.lost);
    expect(live()).toHaveTextContent('Desistência');
    expect(live()).not.toHaveTextContent('Qh4');
    // The verdict's title takes the loss tone.
    expect(screen.getByTestId('game-verdict').closest('p')).toHaveClass('text-danger-text');
  });
});

describe('PlayPage confirmed actions', () => {
  it('resigning after confirmation saves the game as a loss and clears the current game', async () => {
    renderPage();
    await advance(0);
    expect(engine.replies).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Desistir' }));
    await advance(0);
    const dialog = screen.getByRole('dialog', { name: 'Desistir' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Desistir' }));
    await advance(0);

    expect(listGames()).toHaveLength(1);
    const [saved] = listGames();
    expect(saved).toMatchObject({ result: '0-1', playerColor: 'white', source: 'bot' });
    expect(saved.pgn).toContain('1. f3 e5 2. g4');
    expect(localStorage.getItem('zugzwang:play:current')).toBeNull();
    expect(screen.getByTestId('game-verdict')).toHaveTextContent('Você perdeu');
    expect(screen.queryByRole('dialog', { name: 'Desistir' })).toBeNull();
  });

  it('a confirmed new game abandons the current one unsaved and starts a fresh one', async () => {
    renderPage();
    await advance(0);
    expect(engine.replies).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Nova partida' }));
    await advance(0);
    const dialog = screen.getByRole('dialog', { name: 'Nova partida' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Nova partida' }));
    await advance(0);

    const start = screen.getByRole('button', { name: 'Começar partida' });
    expect(localStorage.getItem('zugzwang:play:current')).toBeNull();
    expect(listGames()).toHaveLength(0);

    fireEvent.click(start);
    await advance(0);
    expect(localStorage.getItem('zugzwang:play:current')).not.toBeNull();
    const current = JSON.parse(localStorage.getItem('zugzwang:play:current') ?? 'null');
    expect(current).toMatchObject({ playerColor: 'white', levelId: 3, moves: [] });
    expect(current.startedAt).not.toBe('2026-12-13T12:00:00.000Z');
    expect(listGames()).toHaveLength(0);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it('plays one clip each for a human capture and the bot recapture', async () => {
    saveJSON('play:current', { playerColor: 'white', levelId: 3, moves: ['e2e4', 'd7d5'], startedAt: '2026-12-13T12:00:00.000Z' });
    renderPage();
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    fireEvent.click(square('e4'));
    expect(play).not.toHaveBeenCalled();
    fireEvent.click(square('d5'));
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.contexts[0]).toHaveAttribute('src', '/sounds/felt/capture.wav');
    await advance(0);
    engine.replies[0]('d8d5');
    await advance(BOT_DELAY_MS);
    expect(play).toHaveBeenCalledTimes(2);
    expect(play.mock.contexts[1]).toHaveAttribute('src', '/sounds/felt/capture.wav');
  });
});
