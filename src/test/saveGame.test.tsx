import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ConfirmHost } from '../components/ui/index.ts';
import * as engine from '../engine/index.ts';
import AnalysisPage from '../features/analysis/AnalysisPage.tsx';
import PlayPage from '../features/play/PlayPage.tsx';
import { fakeEngine } from '../features/review/__tests__/testUtils.ts';
import { setLocale } from '../i18n/index.ts';
import { paths } from '../lib/paths.ts';
import { saveJSON } from '../lib/storage.ts';
import { QuotaStorage } from './quotaStorage.ts';

beforeEach(() => {
  const store = new QuotaStorage();
  vi.stubGlobal('localStorage', store);
  saveJSON('play:current', { playerColor: 'white', levelId: 3, moves: ['e2e4', 'e7e5'], startedAt: '2026-12-13T12:00:00.000Z' });
  store.quota = store.used;
  vi.spyOn(engine, 'getEngine').mockReturnValue(fakeEngine());
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('stays on the analysis board when the line cannot be saved for review', async () => {
  render(
    <MemoryRouter initialEntries={[paths.analysis({ pgn: '1. e4 e5 *' })]}>
      <Routes>
        <Route path="/analysis" element={<AnalysisPage />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  );
  const review = await screen.findByRole('button', { name: 'Revisar partida completa' });
  fireEvent.click(review);
  expect(review).toBeInTheDocument();
  expect(screen.getByText(/Não foi possível salvar a partida para revisão/)).toBeInTheDocument();
  act(() => setLocale('en'));
  expect(screen.getByText(/Could not save the game for review/)).toBeInTheDocument();
});

it('keeps the finished game available for analysis without offering a broken review', async () => {
  render(<MemoryRouter><PlayPage /><ConfirmHost /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Desistir' }));
  const dialog = await screen.findByRole('dialog', { name: 'Desistir' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Desistir' }));
  expect(await screen.findByRole('button', { name: 'Abrir na análise' })).toBeInTheDocument();
  expect(screen.getByTestId('game-verdict')).toHaveTextContent('Você perdeu');
  expect(screen.getAllByRole('button', { name: 'Nova partida' })[0]).toBeEnabled();
  expect(screen.getByText(/Não foi possível salvar a partida.*armazenamento do navegador está cheio/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Revisar partida' })).toBeNull();
});
