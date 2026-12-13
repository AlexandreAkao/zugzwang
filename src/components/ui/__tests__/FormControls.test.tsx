import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Checkbox } from '../Checkbox.tsx';
import { Radio } from '../Radio.tsx';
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
});

describe('Checkbox', () => {
  it('Checkbox reflects indeterminate on the element', () => {
    render(<Checkbox label="Todas" indeterminate readOnly checked={false} />);
    expect((screen.getByRole('checkbox', { name: 'Todas' }) as HTMLInputElement).indeterminate).toBe(true);
  });
});

describe('Radio', () => {
  it('Radio renders a native radio with its label', () => {
    render(<Radio name="side" value="white" label="Brancas" />);
    expect(screen.getByRole('radio', { name: 'Brancas' })).toHaveAttribute('value', 'white');
  });
});
