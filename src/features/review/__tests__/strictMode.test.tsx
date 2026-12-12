import { StrictMode } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeEngine } from './testUtils.ts';

const engines: ReturnType<typeof fakeEngine>[] = [];

vi.mock('../../../engine/index.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../engine/index.ts')>();
  return {
    ...actual,
    createEngine: () => {
      const e = fakeEngine({}, { delayMs: 1 });
      engines.push(e);
      return e;
    },
  };
});

const { saveGame } = await import('../../../lib/games.ts');
const { default: ReviewPage } = await import('../ReviewPage.tsx');

const PGN = '[Event "Test"]\n[White "Eu"]\n[Black "Oponente"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0';

describe('game review under React StrictMode', () => {
  beforeEach(() => {
    engines.length = 0;
    localStorage.clear();
  });

  it('auto-started analysis survives the simulated unmount/remount and completes', async () => {
    const game = saveGame({ pgn: PGN, white: 'Eu', black: 'Oponente', result: '1-0', playerColor: 'white', source: 'pgn', playedAt: null });
    render(
      <StrictMode>
        <MemoryRouter initialEntries={[`/revisao/partida/${game.id}`]}>
          <Routes>
            <Route path="/revisao/*" element={<ReviewPage />} />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    );
    // Regression: the first run was aborted by StrictMode's cleanup and the UI stayed on 0% forever.
    expect(await screen.findByText(/Análise do Stockfish concluída/, undefined, { timeout: 5000 })).toBeTruthy();
    expect(engines.length).toBeGreaterThanOrEqual(1);
    expect(engines.at(-1)!.calls.length).toBeGreaterThan(0);
  });
});
