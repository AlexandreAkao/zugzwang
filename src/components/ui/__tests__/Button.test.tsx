import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { Button, IconButton, LinkButton } from '../index.ts';
import { buttonClass, type ButtonVariant } from '../buttonClasses.ts';
import { CloseIcon, DeleteIcon, ImportIcon } from '../icons.ts';

afterEach(cleanup);

describe('Button', () => {
  it('defaults to type=button and the secondary variant', () => {
    render(<Button>Ok</Button>);
    expect(screen.getByRole('button', { name: 'Ok' })).toHaveAttribute('type', 'button');
  });
  it('renders the icon before the label and hides it from assistive tech', () => {
    render(<Button icon={DeleteIcon}>Apagar</Button>);
    const svg = screen.getByRole('button', { name: 'Apagar' }).querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('width', '16');
  });
  it('never lets the icon shrink, in Button or LinkButton, when the label takes the room', () => {
    render(
      <MemoryRouter>
        <Button icon={DeleteIcon}>Apagar</Button>
        <LinkButton to="/review" icon={ImportIcon}>Importar</LinkButton>
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Apagar' }).querySelector('svg')).toHaveClass('shrink-0');
    expect(screen.getByRole('link', { name: 'Importar' }).querySelector('svg')).toHaveClass('shrink-0');
  });
  it('lets a link-variant button wrap its text, unlike the other variants', () => {
    render(
      <>
        <Button variant="link">Curso: Repertório 1.e4 (contra tudo)</Button>
        <Button>Próxima linha</Button>
      </>,
    );
    // Both classes on one element would leave the link unwrapped: Tailwind emits nowrap after normal.
    expect(screen.getByRole('button', { name: /Curso/ })).toHaveClass('whitespace-normal');
    expect(screen.getByRole('button', { name: /Curso/ })).not.toHaveClass('whitespace-nowrap');
    expect(screen.getByRole('button', { name: 'Próxima linha' })).toHaveClass('whitespace-nowrap');
    expect(screen.getByRole('button', { name: 'Próxima linha' })).not.toHaveClass('whitespace-normal');
  });
  it('loading disables the button and shows a spinner', () => {
    render(<Button loading>Salvar</Button>);
    const btn = screen.getByRole('button', { name: /Salvar/ });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(within(btn).getByRole('status', { name: 'Carregando' })).toBeInTheDocument();
  });
  it('uses danger ink on both button states', () => {
    render(<Button variant="danger">Excluir</Button>);
    expect(screen.getByRole('button')).toHaveClass('text-danger-text', 'hover:text-danger-fg');
  });
  it('LinkButton looks like the button of the same variant', () => {
    render(<MemoryRouter><LinkButton to="/review" variant="primary" size="sm" icon={ImportIcon}>Importar</LinkButton></MemoryRouter>);
    const link = screen.getByRole('link', { name: 'Importar' });
    expect(link).toHaveAttribute('href', '/review');
    expect(link).toHaveClass('bg-accent', 'h-8', 'px-3');
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
  const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'ghost', 'danger', 'link'];
  it.each(VARIANTS.flatMap((variant) => (['sm', 'md'] as const).map((size) => [variant, size] as const)))(
    'buttonClass matches the classes Button renders (%s, %s)',
    (variant, size) => {
      render(
        <MemoryRouter>
          <Button variant={variant} size={size}>Ok</Button>
          <LinkButton to="/" variant={variant} size={size}>Ir</LinkButton>
        </MemoryRouter>,
      );
      expect(screen.getByRole('button', { name: 'Ok' }).className).toBe(buttonClass(variant, size));
      expect(screen.getByRole('link', { name: 'Ir' }).className).toBe(buttonClass(variant, size));
    },
  );
  it('IconButton exposes its aria-label as name and title', () => {
    render(<IconButton icon={CloseIcon} aria-label="Fechar" />);
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveAttribute('title', 'Fechar');
  });
  it('IconButton requires an aria-label by type, not a label', () => {
    const neverRendered = () =>
      // @ts-expect-error an IconButton has no visible label, so it takes aria-label
      <IconButton icon={CloseIcon} aria-label="Fechar" label="Fechar" />;
    expect(neverRendered).toBeTypeOf('function');
  });
  it('the legacy barrel still exports Button, Spinner, Card and PageHeader', async () => {
    const legacy = await import('../../ui.tsx');
    expect(typeof legacy.Button).toBe('function');
    expect(typeof legacy.Spinner).toBe('function');
    expect(typeof legacy.Card).toBe('function');
    expect(typeof legacy.PageHeader).toBe('function');
  });
});
