import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '../../../i18n/index.ts';
import { expectHeadingOrder } from '../../../test/headings.ts';
import { getOpening } from '../data/index.ts';
import { getLines } from '../model/lines.ts';
import { recordLineResult } from '../progressStore.ts';
import OpeningsPage from '../OpeningsPage.tsx';

// The real board needs drag events; the pages here only need to know it is on screen.
vi.mock('../../../components/Board.tsx', () => ({
  Board: (props: { fen: string }) => <div data-testid="board" data-fen={props.fen} />,
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/openings/*" element={<OpeningsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const checkbox = (name: RegExp) => screen.getByRole<HTMLInputElement>('checkbox', { name });

describe('opening training setup', () => {
  it('chooses how the opponent plays with kit controls', () => {
    setLocale('pt-BR');
    renderAt('/openings/caro-kann/train');
    expect(screen.getByRole('heading', { level: 1, name: 'Treinar: Defesa Caro-Kann' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Defesa Caro-Kann' })).toHaveAttribute('href', '/openings/caro-kann');

    const specific = screen.getByRole('radio', { name: 'Uma variação específica' });
    const custom = screen.getByRole('radio', { name: 'Escolher várias variações' });
    const random = screen.getByRole('radio', { name: 'Aleatório (ponderado)' });
    expect(random).toBeChecked();

    // The whole tile takes the click, not only the radio and its label.
    fireEvent.click(screen.getByText('Marque as variações que o oponente pode usar.'));
    expect(custom).toBeChecked();
    expect(specific).not.toBeChecked();

    // Unticking one leaf leaves its parent variation half-ticked.
    const advance = checkbox(/^3\.e5 Avanço/);
    expect(advance).toBeChecked();
    fireEvent.click(checkbox(/Sistema Short/));
    expect(checkbox(/Sistema Short/)).not.toBeChecked();
    expect(advance.indeterminate).toBe(true);
    expect(checkbox(/^4\.♘c3 Ataque com/)).toBeChecked();
    expect(screen.getByText('6 linhas selecionadas')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(screen.getByRole('button', { name: 'Começar treino' })).toBeDisabled();
    expect(screen.getByText('Selecione pelo menos uma variação.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Marcar todas' }));
    expect(screen.getByRole('button', { name: 'Começar treino' })).toBeEnabled();

    const variation = screen.getByRole('combobox', { name: 'Variação do oponente' });
    fireEvent.change(variation, { target: { value: 'e4 c6 d4 d5 e5' } });
    expect(specific).toBeChecked();
    expect(screen.getByText('2 linhas selecionadas')).toBeInTheDocument();
    // Two lines fit the preview, written with figurines.
    expect(screen.getByText(/1\.e4 c6 2\.d4 d5 3\.e5 ♗f5 4\.♘f3/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Começar treino' }));
    expect(screen.getByTestId('board')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Treinar: Defesa Caro-Kann' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Defesa Caro-Kann' })).toHaveAttribute('href', '/openings/caro-kann');
  });
});

describe('daily review queue', () => {
  it("shows today's queue or an empty state", () => {
    setLocale('pt-BR');
    const first = renderAt('/openings/review');
    expect(screen.getByRole('heading', { level: 1, name: 'Para revisar hoje' })).toBeInTheDocument();
    expect(screen.getByText('Nenhuma linha pendente para hoje.')).toBeInTheDocument();
    const pick = screen.getByRole('link', { name: 'Escolher uma abertura para treinar' });
    expect(pick).toHaveAttribute('href', '/openings');
    // As in every other empty state, the way out is the primary action.
    expect(pick).toHaveClass('bg-accent', 'text-accent-fg');
    expect(screen.getByRole('link', { name: 'Todas as aberturas' })).toHaveAttribute('href', '/openings');
    expect(screen.queryByRole('button', { name: /Revisar/ })).not.toBeInTheDocument();
    first.unmount();

    const [overdue, dueToday] = getLines(getOpening('caro-kann')!);
    recordLineResult(overdue.id, 1, new Date(2026, 0, 5));
    recordLineResult(dueToday.id, 1);
    renderAt('/openings/review');

    const reviewAll = screen.getByRole('button', { name: 'Revisar 2 linhas' });
    const card = screen.getByRole('heading', { name: /Defesa Caro-Kann/ }).closest('section')!;
    expect(within(card).getByText('Pretas')).toBeInTheDocument();
    const items = within(card).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Com 2.d4 › Clássica (3.♘c3)');
    expect(items[0]).toHaveTextContent('1.e4 c6 2.d4 d5 3.♘c3');
    expect(items[0]).toHaveTextContent('atrasada desde 05/01');
    expect(items[1]).toHaveTextContent('Sistema Short (4.♘f3)');
    expect(items[1]).toHaveTextContent(/hoje$/);

    fireEvent.click(reviewAll);
    expect(screen.getByRole('heading', { level: 1, name: 'Revisão do dia' })).toBeInTheDocument();
    expect(screen.getByText('2 linhas na fila')).toBeInTheDocument();
    expect(screen.getByTestId('board')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Todas as aberturas' })).toHaveAttribute('href', '/openings');
  });
});

describe('headings', () => {
  it('keeps heading levels in order on the empty review queue', () => {
    setLocale('pt-BR');
    renderAt('/openings/review');
    expect(screen.getByRole('heading', { level: 2, name: 'Nenhuma linha pendente para hoje.' })).toBeInTheDocument();
    expectHeadingOrder();
  });

  it('keeps heading levels in order once the review session is over', () => {
    setLocale('pt-BR');
    const [line] = getLines(getOpening('caro-kann')!);
    recordLineResult(line.id, 1, new Date(2026, 0, 5));
    renderAt('/openings/review');
    fireEvent.click(screen.getByRole('button', { name: 'Revisar 1 linha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pular linha' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Sessão concluída' })).toHaveFocus();
    expectHeadingOrder();
  });
});

describe('missing opening', () => {
  it.each(['/openings/xyz', '/openings/xyz/study', '/openings/xyz/train'])('explains a missing opening at %s', (path) => {
    setLocale('pt-BR');
    renderAt(path);
    const heading = screen.getByRole('heading', { level: 1, name: 'Abertura não encontrada' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const emptyState = heading.closest('.border-dashed') as HTMLElement;
    expect(emptyState).not.toBeNull();
    expect(within(emptyState).getByText('O endereço pode estar errado ou a abertura foi removida.')).toBeInTheDocument();
    expect(within(emptyState).getByRole('link', { name: 'Ver todas as aberturas' })).toHaveAttribute('href', '/openings');
  });
});
