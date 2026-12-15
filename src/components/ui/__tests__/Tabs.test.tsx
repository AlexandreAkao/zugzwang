import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SegmentedControl } from '../SegmentedControl.tsx';
import { LinkTabs, TabPanel, Tabs } from '../Tabs.tsx';

afterEach(cleanup);

const ITEMS = [{ key: 'a', label: 'Problema' }, { key: 'b', label: 'Desempenho' }, { key: 'c', label: 'Filtros' }] as const;
function Harness({ keepMounted = false }) {
  const [value, setValue] = useState<'a' | 'b' | 'c'>('a');
  return (<>
    <Tabs id="t" label="Painel" items={ITEMS} value={value} onChange={setValue} />
    <TabPanel id="t" tabKey="a" activeKey={value}>painel A</TabPanel>
    <TabPanel id="t" tabKey="b" activeKey={value} keepMounted={keepMounted}>painel B</TabPanel>
  </>);
}
it('selects on click and wires aria-controls', () => {
  render(<Harness />);
  const tabB = screen.getByRole('tab', { name: 'Desempenho' });
  expect(screen.getByRole('tab', { name: 'Problema' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.click(tabB);
  expect(tabB).toHaveAttribute('aria-selected', 'true');
  expect(tabB).toHaveAttribute('aria-controls', 't-panel-b');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('painel B');
  expect(screen.queryByText('painel A')).toBeNull();
});
it('moves with ArrowRight, End and Home and wraps around', () => {
  render(<Harness />);
  const first = screen.getByRole('tab', { name: 'Problema' });
  first.focus();
  fireEvent.keyDown(first, { key: 'ArrowRight' });
  expect(screen.getByRole('tab', { name: 'Desempenho' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'End' });
  expect(screen.getByRole('tab', { name: 'Filtros' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
  expect(first).toHaveFocus();
  fireEvent.keyDown(first, { key: 'End' });
  fireEvent.keyDown(document.activeElement!, { key: 'Home' });
  expect(first).toHaveAttribute('aria-selected', 'true');
});
it('keepMounted keeps the inactive panel in the DOM, hidden', () => {
  render(<Harness keepMounted />);
  expect(screen.getByText('painel B')).not.toBeVisible();
});
it('SegmentedControl is a radiogroup driven by arrows', () => {
  const onChange = vi.fn();
  render(<SegmentedControl label="Lado" value="white" onChange={onChange} options={[{ value: 'white', label: 'Brancas' }, { value: 'black', label: 'Pretas' }]} />);
  expect(screen.getByRole('radiogroup', { name: 'Lado' })).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Brancas' })).toHaveAttribute('aria-checked', 'true');
  fireEvent.keyDown(screen.getByRole('radio', { name: 'Brancas' }), { key: 'ArrowRight' });
  expect(onChange).toHaveBeenCalledWith('black');
});
it('LinkTabs marks the current route', () => {
  render(<MemoryRouter initialEntries={['/review/import']}><LinkTabs label="Seções" items={[{ to: '/review', label: 'Partidas', end: true }, { to: '/review/import', label: 'Importar' }]} /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Importar' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Partidas' })).not.toHaveAttribute('aria-current');
});

describe('keyboard and ARIA details', () => {
  it('keeps only the active tab in the tab order and labels the panel by its tab', () => {
    render(<Harness />);
    expect(screen.getByRole('tablist', { name: 'Painel' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Problema' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Desempenho' })).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('tabpanel', { name: 'Problema' })).toHaveAttribute('id', 't-panel-a');
  });
  it('skips disabled tabs and wraps backwards with ArrowLeft', () => {
    const onChange = vi.fn();
    render(
      <Tabs
        id="d"
        label="Painel"
        value="a"
        onChange={onChange}
        items={[{ key: 'a', label: 'A' }, { key: 'b', label: 'B', disabled: true }, { key: 'c', label: 'C', count: 3 }]}
      />,
    );
    const first = screen.getByRole('tab', { name: 'A' });
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'C 3' })).toHaveFocus();
    expect(screen.getByText('3')).toHaveClass('text-fg-muted');
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    expect(onChange.mock.calls).toEqual([['c'], ['c']]);
  });
  it('leaves modified arrows to the browser', () => {
    const onChange = vi.fn();
    render(<Tabs id="m" label="Painel" items={ITEMS} value="b" onChange={onChange} />);
    // fireEvent returns false when the handler called preventDefault (Alt+ArrowLeft is "back").
    const notPrevented = fireEvent.keyDown(screen.getByRole('tab', { name: 'Desempenho' }), { key: 'ArrowLeft', altKey: true });
    expect(notPrevented).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });
  it('SegmentedControl moves focus, supports End and changes once on click', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="Lado"
        value="white"
        onChange={onChange}
        options={[{ value: 'white', label: 'Brancas' }, { value: 'black', label: 'Pretas' }]}
      />,
    );
    const white = screen.getByRole('radio', { name: 'Brancas' });
    const black = screen.getByRole('radio', { name: 'Pretas' });
    expect(white).toHaveAttribute('tabindex', '0');
    expect(black).toHaveAttribute('tabindex', '-1');
    fireEvent.keyDown(white, { key: 'End' });
    expect(black).toHaveFocus();
    fireEvent.click(black);
    expect(onChange.mock.calls).toEqual([['black'], ['black']]);
  });
  it('LinkTabs is a named navigation landmark', () => {
    render(
      <MemoryRouter>
        <LinkTabs label="Seções" items={[{ to: '/', label: 'Início', end: true }]} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('navigation', { name: 'Seções' })).toBeInTheDocument();
  });
});
