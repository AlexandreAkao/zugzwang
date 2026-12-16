import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SegmentedControl } from '../SegmentedControl.tsx';
import { LinkTabs, TabPanel, Tabs } from '../Tabs.tsx';
import { tabClass } from '../tabStyles.ts';

afterEach(cleanup);

const ITEMS = [{ key: 'a', label: 'Problema' }, { key: 'b', label: 'Desempenho' }, { key: 'c', label: 'Filtros' }] as const;
function Harness({ keepMounted = false }) {
  const [value, setValue] = useState<'a' | 'b' | 'c'>('a');
  return (<>
    <Tabs id="t" aria-label="Painel" items={ITEMS} value={value} onChange={setValue} />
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
  render(<SegmentedControl aria-label="Lado" value="white" onChange={onChange} options={[{ value: 'white', label: 'Brancas' }, { value: 'black', label: 'Pretas' }]} />);
  // Radios wrap onto a new line in a narrow group instead of scrolling.
  expect(screen.getByRole('radiogroup', { name: 'Lado' })).toHaveClass('flex-wrap');
  expect(screen.getByRole('radio', { name: 'Brancas' })).toHaveAttribute('aria-checked', 'true');
  fireEvent.keyDown(screen.getByRole('radio', { name: 'Brancas' }), { key: 'ArrowRight' });
  expect(onChange).toHaveBeenCalledWith('black');
});
it('LinkTabs marks the current route', () => {
  render(<MemoryRouter initialEntries={['/review/import']}><LinkTabs aria-label="Seções" items={[{ to: '/review', label: 'Partidas', end: true }, { to: '/review/import', label: 'Importar' }]} /></MemoryRouter>);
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
    expect(screen.getByRole('tabpanel')).toHaveAttribute('tabindex', '0');
    const inactive = document.getElementById('t-panel-b');
    expect(inactive).not.toBeVisible();
    expect(inactive).not.toHaveAttribute('tabindex');
  });
  it('skips disabled tabs and wraps backwards with ArrowLeft', () => {
    const onChange = vi.fn();
    render(
      <Tabs
        id="d"
        aria-label="Painel"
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
    render(<Tabs id="m" aria-label="Painel" items={ITEMS} value="b" onChange={onChange} />);
    // fireEvent returns false when the handler called preventDefault (Alt+ArrowLeft is "back").
    const notPrevented = fireEvent.keyDown(screen.getByRole('tab', { name: 'Desempenho' }), { key: 'ArrowLeft', altKey: true });
    expect(notPrevented).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });
  it('SegmentedControl moves focus, supports End and changes once on click', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        aria-label="Lado"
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
        <LinkTabs aria-label="Seções" items={[{ to: '/', label: 'Início', end: true }]} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('navigation', { name: 'Seções' })).toBeInTheDocument();
  });
});

type Key = 'a' | 'b' | 'c' | 'x';
const SPARSE = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B', disabled: true },
  { value: 'c', label: 'C' },
] as const;

describe('keeps a focus target without a match', () => {
  it.each<{ case: string; value: Key }>([
    { case: 'an absent value', value: 'x' },
    { case: 'a disabled value', value: 'b' },
  ])('SegmentedControl falls back to the first enabled radio for $case', ({ value }) => {
    const onChange = vi.fn();
    const { rerender } = render(<SegmentedControl<Key> aria-label="Lado" value={value} onChange={onChange} options={SPARSE} />);
    const a = screen.getByRole('radio', { name: 'A' });
    const c = screen.getByRole('radio', { name: 'C' });
    expect(a).toHaveAttribute('tabindex', '0');
    expect(a).toHaveAttribute('aria-checked', 'false');
    expect(c).toHaveAttribute('tabindex', '-1');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(a, { key: 'ArrowDown' });
    expect(c).toHaveFocus();
    expect(onChange).toHaveBeenLastCalledWith('c');
    rerender(<SegmentedControl<Key> aria-label="Lado" value="c" onChange={onChange} options={SPARSE} />);
    fireEvent.keyDown(c, { key: 'ArrowUp' });
    expect(a).toHaveFocus();
    expect(onChange).toHaveBeenLastCalledWith('a');
  });

  it.each<{ case: string; value: Key }>([
    { case: 'an absent value', value: 'x' },
    { case: 'a disabled value', value: 'b' },
  ])('Tabs fall back to the first enabled tab for $case', ({ value }) => {
    const onChange = vi.fn();
    const items = SPARSE.map(({ value: key, label, ...rest }) => ({ key, label, ...rest }));
    render(<Tabs<Key> id="f" aria-label="Painel" value={value} onChange={onChange} items={items} />);
    const a = screen.getByRole('tab', { name: 'A' });
    const c = screen.getByRole('tab', { name: 'C' });
    expect(a).toHaveAttribute('tabindex', '0');
    expect(a).toHaveAttribute('aria-selected', 'false');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(a, { key: 'ArrowRight' });
    expect(c).toHaveFocus();
    expect(onChange).toHaveBeenLastCalledWith('c');
  });

  it('leaves vertical arrows to the browser in a tablist', () => {
    const onChange = vi.fn();
    render(<Tabs id="v" aria-label="Painel" items={ITEMS} value="a" onChange={onChange} />);
    expect(fireEvent.keyDown(screen.getByRole('tab', { name: 'Problema' }), { key: 'ArrowDown' })).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('offers no tab stop when every option is disabled', () => {
    render(
      <SegmentedControl<Key>
        aria-label="Lado"
        value="a"
        onChange={() => {}}
        options={[{ value: 'a', label: 'A', disabled: true }, { value: 'c', label: 'C', disabled: true }]}
      />,
    );
    for (const radio of screen.getAllByRole('radio')) expect(radio).toHaveAttribute('tabindex', '-1');
  });
});

it('keeps a long tablist scrollable', () => {
  // Wider than a 320px screen together; jsdom has no layout, so the real measure is a visual check.
  const long = [
    { key: 'games', label: 'Minhas partidas importadas' },
    { key: 'import', label: 'Importar partidas de um arquivo' },
    { key: 'mistakes', label: 'Onde estou errando com mais frequência' },
    { key: 'train', label: 'Treinar meus erros recorrentes' },
  ] as const;
  render(<Tabs id="l" aria-label="Seções" items={long} value="games" onChange={() => {}} />);
  expect(screen.getByRole('tablist')).toHaveClass('max-w-full', 'overflow-x-auto');
  expect(screen.getAllByRole('tab')[0]).toHaveClass('shrink-0', 'whitespace-nowrap');
});

describe('keeps the active tab whole inside a list that overflows', () => {
  // jsdom has no layout: tabs are 100px wide with a 4px gap, after the list's 4px padding,
  // and move left as the list scrolls.
  const TAB = 100;
  const GAP = 4;
  const PAD = 4;
  const scrollIntoView = vi.fn();
  // The list is a tablist, or the nav of LinkTabs; its items are its children.
  const isList = (element: Element) => element.getAttribute('role') === 'tablist' || element.tagName === 'NAV';
  function fakeLayout(listWidth: number) {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return isList(this) ? listWidth : 0;
    });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (isList(this)) return new DOMRect(0, 0, listWidth, 48);
      const list = this.parentElement;
      if (!list || !isList(list)) return new DOMRect();
      const index = [...list.children].indexOf(this);
      return new DOMRect(PAD + index * (TAB + GAP) - list.scrollLeft, PAD, TAB, 40);
    });
  }
  function Scrolling({ initial = 'a' }: { initial?: 'a' | 'b' | 'c' }) {
    const [value, setValue] = useState<'a' | 'b' | 'c'>(initial);
    return <Tabs id="s" aria-label="Painel" items={ITEMS} value={value} onChange={setValue} />;
  }
  beforeEach(() => {
    scrollIntoView.mockClear();
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('scrolls to the last tab with End and back to the start with Home', () => {
    fakeLayout(160);
    render(<Scrolling />);
    const list = screen.getByRole('tablist');
    expect(list.scrollLeft).toBe(0);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Problema' }), { key: 'End' });
    // 4px + 3 tabs + 2 gaps + the 4px focus slack, minus the 160px the list shows.
    expect(list.scrollLeft).toBe(156);
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(list.scrollLeft).toBe(0);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('leaves the scroll alone when the new tab is already whole', () => {
    fakeLayout(220);
    render(<Scrolling />);
    const list = screen.getByRole('tablist');
    list.scrollLeft = 3;
    fireEvent.click(screen.getByRole('tab', { name: 'Desempenho' }));
    expect(screen.getByRole('tab', { name: 'Desempenho' })).toHaveAttribute('aria-selected', 'true');
    expect(list.scrollLeft).toBe(3);
  });

  it('shows an active last tab on mount', () => {
    fakeLayout(160);
    render(<Scrolling initial="c" />);
    expect(screen.getByRole('tablist').scrollLeft).toBe(156);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('LinkTabs brings the current route into view', () => {
    fakeLayout(160);
    const routes = [
      { to: '/review', label: 'Partidas', end: true },
      { to: '/review/import', label: 'Importar' },
      { to: '/review/insights', label: 'Desempenho' },
      { to: '/review/drills', label: 'Treinar' },
    ];
    render(<MemoryRouter initialEntries={['/review/drills']}><LinkTabs aria-label="Seções" items={routes} /></MemoryRouter>);
    const nav = screen.getByRole('navigation', { name: 'Seções' });
    expect(nav.scrollLeft).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('link', { name: 'Partidas' }));
    expect(screen.getByRole('link', { name: 'Partidas' })).toHaveAttribute('aria-current', 'page');
    expect(nav.scrollLeft).toBe(0);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('LinkTabs brings a link Tab reaches, focus ring included, whole into view', () => {
    fakeLayout(160);
    const routes = [
      { to: '/review', label: 'Partidas', end: true },
      { to: '/review/import', label: 'Importar' },
      { to: '/review/insights', label: 'Desempenho' },
    ];
    render(<MemoryRouter initialEntries={['/review']}><LinkTabs aria-label="Seções" items={routes} /></MemoryRouter>);
    const nav = screen.getByRole('navigation', { name: 'Seções' });
    expect(nav.scrollLeft).toBe(0);
    // Every link is a Tab stop; the last one ends at 312px plus the 4px focus slack.
    screen.getByRole('link', { name: 'Desempenho' }).focus();
    expect(nav.scrollLeft).toBe(156);
    screen.getByRole('link', { name: 'Partidas' }).focus();
    expect(nav.scrollLeft).toBe(0);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

it('fades the underline bar in and out with the colour transition', () => {
  const active = tabClass('underline', true).split(' ');
  const inactive = tabClass('underline', false).split(' ');
  for (const classes of [active, inactive]) expect(classes).toEqual(expect.arrayContaining(['after:transition-colors', 'after:duration-150']));
  expect(active).toContain('after:bg-accent');
  expect(inactive).toContain('after:bg-transparent');
});
