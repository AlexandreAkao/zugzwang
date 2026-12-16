import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Badge, EmptyState, FeedbackBox, Spinner } from '../index.ts';
import { InfoIcon } from '../icons.ts';

afterEach(cleanup);

describe('Feedback', () => {
  it('Spinner is a named status, or only seen when decorative', () => {
    const { container } = render(
      <>
        <Spinner />
        <Spinner size="sm" decorative />
      </>,
    );
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument();
    const decorative = container.children[1];
    expect(decorative).not.toHaveAttribute('role');
    expect(decorative).not.toHaveAttribute('aria-label');
    expect(decorative).toHaveAttribute('aria-hidden', 'true');
    expect(decorative).toHaveClass('h-4', 'w-4', 'animate-spin');
  });

  it('FeedbackBox forwards role and renders the title', () => {
    render(
      <FeedbackBox tone="danger" role="alert" title="Fora do repertório">
        1...e5 não é o lance.
      </FeedbackBox>,
    );
    const box = screen.getByRole('alert');
    expect(box).toHaveTextContent('Fora do repertório');
    expect(box).toHaveTextContent('1...e5 não é o lance.');
    expect(box.className).toContain('bg-danger-soft');
    expect(box.className).toContain('border-danger');
  });

  it('FeedbackBox without role renders no role attribute and still renders its actions', () => {
    const { container } = render(
      <FeedbackBox tone="info" actions={<button>Repetir</button>}>
        Análise pronta.
      </FeedbackBox>,
    );
    expect(container.firstElementChild).not.toHaveAttribute('role');
    expect(container.firstElementChild?.className).toContain('bg-info-soft');
    expect(screen.getByRole('button', { name: 'Repetir' })).toBeInTheDocument();
  });

  it('FeedbackBox neutral tone uses surface tokens and the lg size', () => {
    render(
      <FeedbackBox tone="neutral" size="lg" role="status">
        Nota.
      </FeedbackBox>,
    );
    const box = screen.getByRole('status');
    expect(box.className).toContain('bg-surface-2');
    expect(box.className).toContain('border-line-strong');
    expect(box.className).toContain('p-4');
  });

  it('FeedbackBox keeps the icon decorative', () => {
    const { container } = render(
      <FeedbackBox tone="warning" icon={InfoIcon} title="Atenção" role="status">
        Verifique o lance.
      </FeedbackBox>,
    );
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  });

  it('uses the tint ink for badge and feedback', () => {
    render(
      <>
        <Badge tone="danger">Erro</Badge>
        <FeedbackBox tone="danger" title="Fora do repertório">
          1...e5 não é o lance.
        </FeedbackBox>
      </>,
    );
    const badge = screen.getByText('Erro');
    const title = screen.getByText('Fora do repertório');
    expect(badge).toHaveClass('text-danger-text');
    expect(title).toHaveClass('text-danger-text');
    expect(screen.getByText('1...e5 não é o lance.')).not.toHaveClass('text-danger-text');
  });

  it('EmptyState renders title, description and actions', () => {
    render(
      <EmptyState
        title="Nenhuma partida"
        description="Importe do Lichess."
        action={<button>Importar</button>}
      />,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Nenhuma partida' })).toBeInTheDocument();
    expect(screen.getByText('Importe do Lichess.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Importar' })).toBeInTheDocument();
  });

  it('EmptyState renders without an action or description wrapper', () => {
    const { container } = render(<EmptyState title="Vazio" />);
    const title = screen.getByRole('heading', { level: 3, name: 'Vazio' });
    // The title is all there is: no description box and no action row.
    expect(container.firstElementChild!.children).toHaveLength(1);
    expect(container.firstElementChild).toContainElement(title);
  });

  it('titles the empty state at the requested level', () => {
    const { rerender } = render(<EmptyState title="Vazio" />);
    expect(screen.getByRole('heading', { name: 'Vazio' }).tagName).toBe('H3');

    rerender(<EmptyState title="Vazio" titleAs="h1" />);
    const h1 = screen.getByRole('heading', { level: 1, name: 'Vazio' });
    expect(h1).toHaveClass('text-2xl', 'font-semibold', 'tracking-tight');
  });

  it('EmptyState focusOnMount focuses its title', () => {
    render(<EmptyState title="Sessão concluída" titleAs="h2" focusOnMount />);
    const title = screen.getByRole('heading', { level: 2, name: 'Sessão concluída' });
    expect(title).toHaveFocus();
    expect(title).toHaveAttribute('tabindex', '-1');
  });

  it('EmptyState leaves focus alone by default', () => {
    render(<EmptyState title="Vazio" />);
    expect(screen.getByRole('heading', { name: 'Vazio' })).not.toHaveAttribute('tabindex');
    expect(document.body).toHaveFocus();
  });

  it('keeps a zero description and action', () => {
    const { container } = render(<EmptyState title="Vazio" description={0} action={0} />);
    // The title, the description box and the action row, each zero in its own box.
    expect(container.firstElementChild!.children).toHaveLength(3);
    expect(screen.getAllByText('0')).toHaveLength(2);
  });

  it('EmptyState hides true and empty-string slots', () => {
    const { container } = render(<EmptyState title="Vazio" description="" action={true} secondaryAction="" />);
    // Only the title: no empty description box and no empty action row.
    expect(container.firstElementChild!.children).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Vazio' })).toBe(container.firstElementChild!.firstElementChild);
  });

  it('EmptyState drops the border when bare', () => {
    const { container, rerender } = render(<EmptyState title="Vazio" />);
    const box = container.firstElementChild!;
    expect(box).toHaveClass('border', 'border-dashed', 'rounded-card', 'py-10');

    rerender(<EmptyState title="Vazio" bare />);
    const bare = container.firstElementChild!;
    expect(bare).toHaveClass('py-6');
    for (const c of ['border', 'border-dashed', 'border-line', 'rounded-card', 'py-10']) {
      expect(bare).not.toHaveClass(c);
    }
  });
});
