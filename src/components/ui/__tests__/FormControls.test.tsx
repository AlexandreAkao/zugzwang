import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Checkbox } from '../Checkbox.tsx';
import { Radio } from '../Radio.tsx';
import { RadioTile } from '../RadioTile.tsx';
import { Select } from '../Select.tsx';

afterEach(cleanup);

describe('Select', () => {
  it('Select links its label and forwards value changes', () => {
    const onChange = vi.fn();
    render(
      <Select label="Tema" value="fork" onChange={onChange}>
        <option value="fork">Garfo</option>
        <option value="pin">Cravada</option>
      </Select>,
    );
    const select = screen.getByRole('combobox', { name: 'Tema' }) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'pin' } });
    expect(onChange).toHaveBeenCalled();
    expect(select.className).toContain('appearance-none');
  });

  it('renders the options it is given', () => {
    render(
      <Select label="Tema" defaultValue="fork">
        <option value="fork">Garfo</option>
        <option value="pin">Cravada</option>
      </Select>,
    );
    expect(screen.getByRole('option', { name: 'Garfo' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Cravada' })).toHaveAttribute('value', 'pin');
  });

  it('dims a disabled Select', () => {
    render(
      <Select label="Tema" disabled>
        <option value="fork">Garfo</option>
      </Select>,
    );
    const select = screen.getByRole('combobox', { name: 'Tema' }) as HTMLSelectElement;
    expect(select).toBeDisabled();
    expect(select.classList.contains('disabled:opacity-50')).toBe(true);
  });

  it('names the select with aria-label when no visible label is given', () => {
    const { container } = render(
      <Select aria-label="Depth">
        <option value="a">A</option>
      </Select>,
    );
    expect(screen.getByRole('combobox', { name: 'Depth' })).toBeInTheDocument();
    expect(container.querySelector('label')).toBeNull();
  });

  it('requires a label, aria-label or aria-labelledby by type', () => {
    const neverRendered = () =>
      // @ts-expect-error a Select needs a label, aria-label or aria-labelledby
      <Select><option value="a">A</option></Select>;
    expect(neverRendered).toBeTypeOf('function');
  });
});

describe('Checkbox', () => {
  it('Checkbox reflects indeterminate on the element', () => {
    render(<Checkbox label="Todas" indeterminate readOnly checked={false} />);
    expect((screen.getByRole('checkbox', { name: 'Todas' }) as HTMLInputElement).indeterminate).toBe(true);
  });

  it('keeps indeterminate after a click when the prop stays true, and still fires onChange', () => {
    const onChange = vi.fn();
    render(<Checkbox label="Todas" indeterminate onChange={onChange} />);
    const el = screen.getByRole('checkbox', { name: 'Todas' }) as HTMLInputElement;
    fireEvent.click(el);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(el.indeterminate).toBe(true);
  });

  it('clears indeterminate on rerender when the prop goes from true to false', () => {
    const { rerender } = render(<Checkbox label="Todas" indeterminate readOnly checked={false} />);
    const el = screen.getByRole('checkbox', { name: 'Todas' }) as HTMLInputElement;
    expect(el.indeterminate).toBe(true);
    rerender(<Checkbox label="Todas" indeterminate={false} readOnly checked={false} />);
    expect(el.indeterminate).toBe(false);
  });

  it('keeps descriptions separate', () => {
    render(
      <>
        <p id="ext">C</p>
        <Checkbox label="A" description="B" aria-describedby="ext" />
      </>,
    );
    const input = screen.getByRole('checkbox');
    expect(input).toHaveAccessibleName('A');
    expect(input).toHaveAccessibleDescription('C B');
  });
});

describe('RadioTile', () => {
  it('a RadioTile selects on a click anywhere in the tile and keeps one tab stop', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <RadioTile name="mode" value="custom" checked={false} onSelect={onSelect} label="Escolher" description="Linhas marcadas">
        <span>dentro</span>
      </RadioTile>,
    );
    const radio = screen.getByRole('radio', { name: 'Escolher' });
    expect(radio).toHaveAttribute('name', 'mode');
    expect(radio).toHaveAttribute('value', 'custom');
    expect(radio).toHaveAccessibleDescription('Linhas marcadas');
    const tile = container.firstElementChild!;
    expect(tile).toHaveClass('cursor-pointer', 'rounded-control', 'border', 'border-line', 'hover:border-line-strong');
    // Children sit under the label, indented to its text.
    expect(screen.getByText('dentro').parentElement).toHaveClass('mt-2', 'pl-6');

    fireEvent.click(screen.getByText('dentro'));
    expect(onSelect).toHaveBeenCalledTimes(1);
    fireEvent.click(tile);
    expect(onSelect).toHaveBeenCalledTimes(2);

    // The radio is the only element Tab can reach: the tile itself is not focusable.
    expect(tile).not.toHaveAttribute('tabindex');
    expect(container.querySelectorAll('input, button, [tabindex]')).toHaveLength(1);
  });

  it('marks the selected RadioTile', () => {
    const { container } = render(<RadioTile name="mode" value="random" checked onSelect={() => {}} label="Aleatório" />);
    expect(screen.getByRole('radio', { name: 'Aleatório' })).toBeChecked();
    expect(container.firstElementChild).toHaveClass('border-accent', 'bg-accent-soft');
    expect(container.firstElementChild).not.toHaveClass('border-line');
  });
});

describe('Radio', () => {
  it('Radio renders a native radio with its label', () => {
    render(<Radio name="side" value="white" label="Brancas" />);
    expect(screen.getByRole('radio', { name: 'Brancas' })).toHaveAttribute('value', 'white');
  });

  it('keeps descriptions separate', () => {
    render(
      <>
        <p id="ext">C</p>
        <Radio name="side" value="white" label="A" description="B" aria-describedby="ext" />
      </>,
    );
    const input = screen.getByRole('radio');
    expect(input).toHaveAccessibleName('A');
    expect(input).toHaveAccessibleDescription('C B');
  });
});
