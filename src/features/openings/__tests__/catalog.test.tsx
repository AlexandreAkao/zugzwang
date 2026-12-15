import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '../../../i18n/index.ts';
import { STORAGE_PREFIX } from '../../../lib/storage.ts';
import { getOpening } from '../data/index.ts';
import { getLines } from '../model/lines.ts';
import { PROGRESS_KEY, todayISO } from '../progressStore.ts';
import OpeningsPage from '../OpeningsPage.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function renderCatalog() {
  return render(
    <MemoryRouter initialEntries={['/openings']}>
      <Routes>
        <Route path="/openings/*" element={<OpeningsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** The Stat tile whose uppercase label is `label`. */
function statTile(label: string): HTMLElement {
  return screen.getByText(label).parentElement!.parentElement!;
}

describe('openings catalogue', () => {
  it('shows progress and due lines as two stats', () => {
    setLocale('pt-BR');
    const view = renderCatalog();
    expect(screen.getByRole('progressbar', { name: 'Linhas aprendidas' })).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText('Nada pendente. Treine uma linha nova!')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Revisar agora' })).not.toBeInTheDocument();
    view.unmount();

    const yesterday = todayISO(new Date(Date.now() - 24 * 60 * 60 * 1000));
    const [lineId] = getLines(getOpening('caro-kann')!).map((l) => l.id);
    localStorage.setItem(
      `${STORAGE_PREFIX}${PROGRESS_KEY}`,
      JSON.stringify({ [lineId]: { box: 1, due: yesterday, lastReviewed: yesterday, reps: 1, lapses: 0 } }),
    );
    renderCatalog();
    expect(within(statTile('Para revisar hoje')).getByText('1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Revisar agora' })).toHaveAttribute('href', '/openings/review');
    expect(screen.queryByText('Nada pendente. Treine uma linha nova!')).not.toBeInTheDocument();
  });

  it('filters by colour with a segmented control', () => {
    setLocale('pt-BR');
    renderCatalog();
    const filter = screen.getByRole('radiogroup', { name: 'Filtrar por cor' });
    expect(within(filter).getByRole('radio', { name: 'Todas' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(within(filter).getByRole('radio', { name: 'Pretas' }));
    expect(within(filter).getByRole('radio', { name: 'Pretas' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('heading', { name: 'Defesas com Pretas' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Aberturas com Brancas' })).not.toBeInTheDocument();

    fireEvent.click(within(filter).getByRole('radio', { name: 'Todas' }));
    expect(screen.getByRole('heading', { name: 'Defesas com Pretas' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Aberturas com Brancas' })).toBeInTheDocument();
  });

  it('keeps the search hint short', () => {
    setLocale('pt-BR');
    renderCatalog();
    const search = screen.getByRole('searchbox', { name: 'Buscar aberturas' });
    expect(search).toHaveAttribute('placeholder', 'Abertura, variação ou ECO');

    fireEvent.change(search, { target: { value: 'Caro-Kann Advance' } });
    expect(screen.getByRole('heading', { name: 'Defesa Caro-Kann' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Abertura Italiana' })).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'xyz' } });
    expect(screen.getByText('Nenhuma abertura encontrada para “xyz”.')).toBeInTheDocument();

    act(() => setLocale('en'));
    expect(screen.getByRole('searchbox', { name: 'Search openings' })).toHaveAttribute('placeholder', 'Opening, variation or ECO');
  });
});
