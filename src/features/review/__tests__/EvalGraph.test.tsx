import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EvalGraph } from '../EvalGraph.tsx';

const VALUES = [50, 55, 48, 60, 30, 35, 70, 65, 50, 40, 45];

describe('EvalGraph', () => {
  it('is one tab stop with mouse-only markers', () => {
    const onSelect = vi.fn();
    render(
      <EvalGraph
        values={VALUES}
        selected={3}
        valueText="3... Nf6"
        onSelect={onSelect}
        markers={[
          { ply: 4, color: '#ff0000', label: 'Blunder' },
          { ply: 7, color: '#00ff00', label: 'Great' },
        ]}
      />,
    );
    const slider = screen.getByRole('slider');
    expect(slider).toHaveAttribute('tabIndex', '0');
    expect(slider).toHaveAttribute('aria-valuenow', '3');
    expect(slider).toHaveAttribute('aria-valuetext', '3... Nf6');

    const blunder = screen.getByRole('button', { name: 'Blunder' });
    const great = screen.getByRole('button', { name: 'Great' });
    for (const marker of [blunder, great]) {
      expect(marker).toHaveAttribute('tabIndex', '-1');
      expect(slider).not.toContainElement(marker);
    }

    fireEvent.click(great);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenLastCalledWith(7);

    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 96));
    fireEvent.click(slider, { clientX: 500 });
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenLastCalledWith(5);
  });

  it('keeps phase labels inside', () => {
    const { rerender } = render(
      <EvalGraph values={VALUES} selected={0} valueText="Início" onSelect={() => {}} phaseStart={{ middlegame: null, endgame: 11 }} />,
    );
    expect(screen.getByText('Final')).toHaveClass('right-full');

    rerender(
      <EvalGraph values={VALUES} selected={0} valueText="Início" onSelect={() => {}} phaseStart={{ middlegame: 3, endgame: null }} />,
    );
    expect(screen.getByText('Meio-jogo')).toHaveClass('left-full');
  });
});
