import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { Card } from '../Card.tsx';
import { PageHeader } from '../PageHeader.tsx';

afterEach(cleanup);

describe('Card', () => {
  it('renders title, description, actions and children', () => {
    render(
      <Card title="Treino" description="Hoje" actions={<button>Ação</button>}>
        corpo
      </Card>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Treino' })).toBeInTheDocument();
    expect(screen.getByText('Hoje')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ação' })).toBeInTheDocument();
    expect(screen.getByText('corpo')).toBeInTheDocument();
  });
  it('inset variant has no border', () => {
    const { container } = render(<Card variant="inset">x</Card>);
    expect(container.firstElementChild!.className).not.toMatch(/\bborder\b/);
    expect(container.firstElementChild!.className).toContain('bg-surface-2');
  });
  it('PageHeader renders the back link when backTo is given', () => {
    render(
      <MemoryRouter>
        <PageHeader title="Caro-Kann" backTo="/openings" backLabel="Todas as aberturas" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Todas as aberturas' })).toHaveAttribute('href', '/openings');
    expect(screen.getByRole('heading', { level: 1, name: 'Caro-Kann' })).toBeInTheDocument();
  });
  it('PageHeader renders no link when backTo is absent', () => {
    render(<PageHeader title="X" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'X' })).toBeInTheDocument();
  });
  it('PageHeader can name the document apart from the heading', () => {
    render(<PageHeader title="Partidas" documentTitle="Importar partidas" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Partidas' })).toBeInTheDocument();
    expect(document.title).toBe('Importar partidas · Zugzwang');
  });
  it('PageHeader keeps inline actions beside the title', () => {
    const { container } = render(<PageHeader title="Partidas" inlineActions actions={<button type="button">Importar</button>} />);
    expect(container.firstElementChild).toHaveClass('flex-row');
    expect(container.firstElementChild).not.toHaveClass('flex-col');
  });
  it('PageHeader rejects backTo without backLabel at compile time', () => {
    // Never called: this only has to type-check. Without a label the link has no accessible name.
    const neverRendered = () => (
      // @ts-expect-error backTo requires backLabel
      <PageHeader title="X" backTo="/openings" />
    );
    expect(typeof neverRendered).toBe('function');
  });
});
