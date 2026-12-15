import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Badge, ProgressBar, Stat } from '../index.ts';
import { TodayIcon } from '../icons.ts';

afterEach(cleanup);

describe('DataDisplay', () => {
  it('ProgressBar clamps the value and exposes it to assistive tech', () => {
    render(<ProgressBar aria-label="Progresso" value={150} max={100} showValue />);
    const bar = screen.getByRole('progressbar', { name: 'Progresso' });
    expect(bar).toHaveAttribute('aria-valuenow', '100');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(screen.getByText('100%')).toBeInTheDocument();
  });
  it('ProgressBar handles max 0 without NaN', () => {
    render(<ProgressBar aria-label="Vazio" value={0} max={0} />);
    expect(screen.getByRole('progressbar', { name: 'Vazio' })).toHaveAttribute('aria-valuenow', '0');
  });
  it('Stat renders label, value and hint', () => {
    render(<Stat label="Rating tático" value={1620} hint="sequência 4" tone="success" />);
    expect(screen.getByText('Rating tático')).toBeInTheDocument();
    expect(screen.getByText('1620').className).toContain('text-success');
    expect(screen.getByText('sequência 4')).toBeInTheDocument();
  });
  it('wraps a zero hint in an inset stat', () => {
    const { container } = render(<Stat variant="inset" label="Erros" value={10} hint={0} />);
    const stat = container.firstElementChild as HTMLElement;
    expect(stat).not.toHaveClass('border');
    expect(stat).toHaveClass('bg-surface-2', 'p-3');
    expect(within(stat).getByText('0').tagName).toBe('DIV');
  });
  it('Stat holds block content in its hint', () => {
    render(<Stat label="Revisadas" value="3/5" hint={<ProgressBar aria-label="Progresso do dia" value={3} max={5} />} />);
    const hint = screen.getByRole('progressbar', { name: 'Progresso do dia' }).closest<HTMLElement>('.mt-1')!;
    // A div, so the bar's div is valid inside it; the hint keeps its look.
    expect(hint.tagName).toBe('DIV');
    expect(hint).toHaveClass('mt-1', 'block', 'text-xs', 'text-fg-muted');
  });
  it('Badge with an arbitrary color sets inline styles', () => {
    render(<Badge color="#ef4444">??</Badge>);
    expect(screen.getByText('??')).toHaveStyle({ color: '#ef4444' });
  });
  it('Badge hides its icon from assistive tech', () => {
    render(<Badge icon={TodayIcon}>Hoje</Badge>);
    const svg = screen.getByText('Hoje').querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  });
});
