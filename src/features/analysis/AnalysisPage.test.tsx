import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { setLocale } from '../../i18n/index.ts';
import AnalysisPage from './AnalysisPage.tsx';

const analyze = vi.hoisted(() => vi.fn());
vi.mock('../../engine/index.ts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../engine/index.ts')>(),
  getEngine: () => ({ analyze }),
}));

afterEach(cleanup);

it('retries live analysis of the current position and replaces the error with results', async () => {
  setLocale('en');
  const fen = '4k3/8/8/8/8/8/4R3/4K3 b - - 1 30';
  analyze.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    fen, depth: 10, bestMove: 'e8d8',
    lines: [{ multipv: 1, depth: 10, score: { type: 'cp', value: 500 }, pv: ['e8d8'] }],
  });
  render(
    <MemoryRouter initialEntries={['/analysis?fen=' + encodeURIComponent(fen)]}>
      <AnalysisPage />
    </MemoryRouter>,
  );
  expect(await screen.findByText('offline')).toBeInTheDocument();
  const retry = screen.getByRole('button', { name: 'Try again' });
  fireEvent.click(retry);
  expect(await screen.findByTestId('engine-depth')).toHaveTextContent('depth 10');
  expect(analyze).toHaveBeenCalledTimes(2);
  expect(analyze).toHaveBeenLastCalledWith(fen, expect.objectContaining({ multiPv: 3 }));
  expect(screen.queryByText('offline')).toBeNull();
  expect(retry).not.toBeInTheDocument();
  expect(screen.getByText(fen)).toHaveClass('text-zinc-500');
  expect(screen.getByRole('textbox')).toHaveClass('placeholder:text-zinc-500');
});
