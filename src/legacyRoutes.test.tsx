import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App.tsx';
import { legacyRedirect } from './legacyRoutes.ts';
import { paths } from './lib/paths.ts';

vi.mock('./components/Board.tsx', () => ({
  Board: (props: { fen: string }) => <div data-testid="board" data-fen={props.fen} />,
}));
vi.mock('./engine/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./engine/index.ts')>()),
  getEngine: () => ({ analyze: async () => ({ lines: [{ score: { type: 'cp', value: 25 } }] }), newGame: async () => {} }),
}));

describe('legacyRedirect', () => {
  it('maps every old section to its English path', () => {
    expect(legacyRedirect('/aberturas')).toBe('/openings');
    expect(legacyRedirect('/taticas')).toBe('/tactics');
    expect(legacyRedirect('/jogar')).toBe('/play');
    expect(legacyRedirect('/analise')).toBe('/analysis');
    expect(legacyRedirect('/revisao')).toBe('/review');
    expect(legacyRedirect('/revisao/')).toBe('/review');
  });

  it('maps the opening sub-routes and course slugs', () => {
    expect(legacyRedirect('/aberturas/revisar')).toBe('/openings/review');
    expect(legacyRedirect('/aberturas/italiana')).toBe('/openings/italian');
    expect(legacyRedirect('/aberturas/italiana/treinar')).toBe('/openings/italian/train');
    expect(legacyRedirect('/aberturas/londres/estudar')).toBe('/openings/london/study');
    expect(legacyRedirect('/aberturas/gambito-da-dama')).toBe('/openings/queens-gambit');
    expect(legacyRedirect('/aberturas/espanhola')).toBe('/openings/ruy-lopez');
    expect(legacyRedirect('/aberturas/repertorio-e4/treinar')).toBe('/openings/e4-repertoire/train');
    expect(legacyRedirect('/aberturas/siciliana')).toBe('/openings/sicilian');
    expect(legacyRedirect('/aberturas/francesa')).toBe('/openings/french');
    expect(legacyRedirect('/aberturas/jogo-aberto')).toBe('/openings/open-games');
    expect(legacyRedirect('/aberturas/india-do-rei')).toBe('/openings/kings-indian');
    // Unchanged slug, unknown slug.
    expect(legacyRedirect('/aberturas/caro-kann/estudar')).toBe('/openings/caro-kann/study');
    expect(legacyRedirect('/aberturas/nao-existe')).toBe('/openings/nao-existe');
  });

  it('maps the review sub-routes', () => {
    expect(legacyRedirect('/revisao/importar')).toBe('/review/import');
    expect(legacyRedirect('/revisao/partida/abc123')).toBe('/review/game/abc123');
    expect(legacyRedirect('/revisao/erros')).toBe('/review/mistakes');
    expect(legacyRedirect('/revisao/treinar')).toBe('/review/train');
  });

  it('keeps the query string, renaming old parameters', () => {
    expect(legacyRedirect('/taticas', '?tema=fork')).toBe('/tactics?theme=fork');
    expect(legacyRedirect('/revisao/partida/abc', '?lance=12')).toBe('/review/game/abc?ply=12');
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const toAnalysis = legacyRedirect('/analise', `?fen=${encodeURIComponent(fen)}`)!;
    expect(toAnalysis.startsWith('/analysis?')).toBe(true);
    expect(new URLSearchParams(toAnalysis.split('?')[1]).get('fen')).toBe(fen);
    expect(new URLSearchParams(legacyRedirect('/analise', '?pgn=1.%20e4%20e5')!.split('?')[1]).get('pgn')).toBe('1. e4 e5');
    // Line ids carry the course slug.
    const study = legacyRedirect('/aberturas/italiana/estudar', `?linha=${encodeURIComponent('italiana:e4 e5 Nf3')}`)!;
    expect(study.split('?')[0]).toBe('/openings/italian/study');
    expect(new URLSearchParams(study.split('?')[1]).get('line')).toBe('italian:e4 e5 Nf3');
    const train = legacyRedirect('/aberturas/caro-kann/treinar', `?variacao=${encodeURIComponent('e4 c6 d4 d5 e5')}`)!;
    expect(train).toBe(paths.openingTrain('caro-kann', { variation: 'e4 c6 d4 d5 e5' }));
    expect(legacyRedirect('/jogar', '', '#top')).toBe('/play#top');
  });

  it('ignores current and unknown paths', () => {
    expect(legacyRedirect('/')).toBeNull();
    expect(legacyRedirect('/openings/italian')).toBeNull();
    expect(legacyRedirect('/tactics', '?theme=fork')).toBeNull();
    expect(legacyRedirect('/whatever')).toBeNull();
  });
});

function Location() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderApp(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <App />
      <Location />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('old URLs in the app', () => {
  it.each([
    ['/aberturas/italiana/treinar', '/openings/italian/train'],
    ['/taticas?tema=fork', '/tactics?theme=fork'],
    ['/revisao/erros', '/review/mistakes'],
    ['/aberturas/revisar', '/openings/review'],
  ])('redirects %s to %s', async (from, to) => {
    renderApp(from);
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(to));
  });

  it('opens the tactics trainer with the theme from an old link', async () => {
    renderApp('/taticas?tema=fork');
    const select = (await screen.findByLabelText('Tema')) as HTMLSelectElement;
    expect(select.value).toBe('fork');
  });
});
