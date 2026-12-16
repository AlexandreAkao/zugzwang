import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { DESKTOP_QUERY } from '../lib/useMediaQuery.ts';
import { setMediaQuery } from '../test/matchMedia.ts';
import { BoardWorkspace, type WorkspaceSection } from './BoardWorkspace.tsx';

afterEach(cleanup);

type Key = 'a' | 'b';

/** The desktop panel card: the nearest element that holds both the tabs and `panel`. */
function panelCard(panel: HTMLElement): HTMLElement {
  const range = document.createRange();
  range.setStartBefore(screen.getByRole('tablist'));
  range.setEndAfter(panel);
  return range.commonAncestorContainer as HTMLElement;
}

function sections(draft = '', onDraft: (text: string) => void = () => {}): WorkspaceSection<Key>[] {
  return [
    { key: 'a', label: 'A', content: <p>conteúdo A</p> },
    {
      key: 'b',
      label: 'B',
      content: <textarea aria-label="rascunho" value={draft} onChange={(e) => onDraft(e.target.value)} />,
    },
  ];
}

function Harness({
  announcement = '',
  announcementKey,
  below,
}: {
  announcement?: string;
  announcementKey?: number;
  below?: ReactNode;
}) {
  const [active, setActive] = useState<Key>('a');
  const [draft, setDraft] = useState('');
  return (
    <BoardWorkspace
      board={<div>tabuleiro</div>}
      feedback={<p>retorno</p>}
      controls={<button type="button">controles</button>}
      actions={<button type="button">ações</button>}
      below={below}
      announcement={announcement}
      announcementKey={announcementKey}
      panelLabel="Painel"
      sections={sections(draft, setDraft)}
      active={active}
      onChange={setActive}
    />
  );
}

function liveNodes(container: HTMLElement) {
  return container.querySelectorAll('[aria-live="polite"]');
}

function expectInDocumentOrder(nodes: readonly Node[]) {
  for (let i = 1; i < nodes.length; i++) {
    expect(nodes[i - 1].compareDocumentPosition(nodes[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
}

describe('BoardWorkspace', () => {
  it('keeps the verdict before actions and cards', () => {
    const { container } = render(<Harness />);

    const lives = liveNodes(container);
    expect(lives).toHaveLength(1);
    const live = lives[0];
    expect(live).toBeEmptyDOMElement();
    expect(live).toHaveAttribute('aria-atomic', 'true');
    expect(screen.queryByRole('tablist')).toBeNull();

    expectInDocumentOrder([
      screen.getByText('tabuleiro'),
      screen.getByText('retorno'),
      screen.getByText('controles'),
      screen.getByText('ações'),
      screen.getByRole('heading', { name: 'A' }),
      screen.getByRole('heading', { name: 'B' }),
    ]);
  });

  it('puts the below slot after the actions on a phone and under the controls on desktop', () => {
    const { container } = render(<Harness below={<p>abaixo</p>} />);
    const live = liveNodes(container)[0];

    expectInDocumentOrder([
      screen.getByText('tabuleiro'),
      live,
      screen.getByText('retorno'),
      screen.getByText('controles'),
      screen.getByText('ações'),
      screen.getByText('abaixo'),
      screen.getByRole('heading', { name: 'A' }),
    ]);

    act(() => setMediaQuery(DESKTOP_QUERY, true));

    const below = screen.getByText('abaixo');
    const boardColumn = container.firstElementChild?.firstElementChild as HTMLElement;
    expect(boardColumn).toContainElement(screen.getByText('tabuleiro'));
    expect(boardColumn).toContainElement(below);
    expectInDocumentOrder([screen.getByText('controles'), below]);
    const panel = panelCard(screen.getByRole('tabpanel', { name: 'A' }));
    expect(panel).toContainElement(screen.getByRole('tablist'));
    expect(panel).not.toContainElement(below);
    expect(liveNodes(container)).toHaveLength(1);
    expect(liveNodes(container)[0]).toBe(live);
  });

  it('keeps the draft and live node across breakpoints', () => {
    const { container, rerender } = render(<Harness />);
    const live = liveNodes(container)[0];

    act(() => setMediaQuery(DESKTOP_QUERY, true));
    fireEvent.click(screen.getByRole('tab', { name: 'B' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '1. e4' } });
    rerender(<Harness announcement="e5" />);

    act(() => setMediaQuery(DESKTOP_QUERY, false));
    act(() => setMediaQuery(DESKTOP_QUERY, true));

    expect(screen.getByRole('tab', { name: 'B' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('textbox')).toHaveValue('1. e4');
    expect(liveNodes(container)).toHaveLength(1);
    expect(container.querySelector('[aria-live="polite"]')).toBe(live);
    expect(live).toHaveTextContent('e5');
  });

  it('repeats the same verdict without replacing the region', () => {
    const { container, rerender } = render(<Harness announcement="Correto" announcementKey={1} />);
    const live = liveNodes(container)[0];
    const previousChild = live.firstChild;

    rerender(<Harness announcement="Correto" announcementKey={2} />);

    expect(container.querySelector('[aria-live="polite"]')).toBe(live);
    expect(live.firstChild).not.toBe(previousChild);
    expect(live).toHaveTextContent('Correto');
  });

  it('single section has a heading instead of tabs', () => {
    setMediaQuery(DESKTOP_QUERY, true);
    render(
      <BoardWorkspace
        board={<div>tabuleiro</div>}
        announcement=""
        panelLabel="Painel"
        sections={[{ key: 'a', label: 'A', content: <p>conteúdo A</p> }]}
        active="a"
        onChange={() => {}}
      />,
    );

    expect(screen.queryByRole('tablist')).toBeNull();
    const heading = screen.getByRole('heading', { name: 'A' });
    expect(heading).toBeVisible();
    const body = screen.getByRole('region', { name: 'A' });
    expect(body).toHaveAttribute('aria-labelledby', heading.id);
    expect(body).toHaveAttribute('tabindex', '0');
    expect(body).toHaveTextContent('conteúdo A');
  });

  it('leaves room inside the clipped panel for the focus ring of its scrolling body', () => {
    setMediaQuery(DESKTOP_QUERY, true);
    const view = render(<Harness />);
    // 4px of margin for the 2px ring and its 2px offset; 12px of padding keep the content at 16px.
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('tabindex', '0');
    expect(panel).toHaveClass('m-1', 'p-3');
    view.unmount();
    render(<BoardWorkspace board={<div />} announcement="" panelLabel="Painel" sections={[sections()[0]]} active="a" onChange={() => {}} />);
    expect(screen.getByRole('region', { name: 'A' })).toHaveClass('m-1', 'p-3');
  });

  it('each desktop tab panel starts with a screen-reader h2 named like its tab', () => {
    setMediaQuery(DESKTOP_QUERY, true);
    render(<Harness />);

    for (const name of ['A', 'B']) {
      const panel = document.getElementById(screen.getByRole('tab', { name }).getAttribute('aria-controls')!)!;
      const first = panel.firstElementChild!;
      expect(first.tagName).toBe('H2');
      expect(first).toHaveTextContent(name);
      expect(first).toHaveClass('sr-only');
    }
  });

  it('renders the board, controls and actions once on desktop, with the actions on every tab', () => {
    setMediaQuery(DESKTOP_QUERY, true);
    render(<Harness />);

    for (const text of ['tabuleiro', 'controles', 'ações', 'retorno']) expect(screen.getAllByText(text)).toHaveLength(1);
    fireEvent.click(screen.getByRole('tab', { name: 'B' }));
    expect(screen.getByRole('tabpanel', { name: 'B' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'ações' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'controles' })).toBeVisible();
  });

  it('puts the eval bar before the board, the top tag above and the bottom tag below', () => {
    setMediaQuery(DESKTOP_QUERY, true);
    render(
      <BoardWorkspace
        board={<div>tabuleiro</div>}
        evalBar={<div>barra</div>}
        topPlayer={<p>bot</p>}
        bottomPlayer={<p>você</p>}
        announcement=""
        panelLabel="Painel"
        sections={sections()}
        active="a"
        onChange={() => {}}
      />,
    );

    expectInDocumentOrder(['bot', 'barra', 'tabuleiro', 'você'].map((text) => screen.getByText(text)));
  });

  it.each([
    ['without player tags', {}, 'clamp(320px, 100vh - 220px, 640px)'],
    ['with a top player tag', { topPlayer: <p>bot</p> }, 'clamp(320px, 100vh - 272px, 640px)'],
    ['with a bottom player tag', { bottomPlayer: <p>você</p> }, 'clamp(320px, 100vh - 272px, 640px)'],
    ['with player tags and extra height', { topPlayer: <p>bot</p>, extraHeight: 72 }, 'clamp(320px, 100vh - 344px, 640px)'],
  ])('sizes the board column %s and keeps the panel height', (_, players, side) => {
    setMediaQuery(DESKTOP_QUERY, true);
    const { container } = render(
      <BoardWorkspace
        board={<div>tabuleiro</div>}
        {...players}
        announcement=""
        panelLabel="Painel"
        sections={sections()}
        active="a"
        onChange={() => {}}
      />,
    );
    const grid = container.firstElementChild as HTMLElement;
    expect(grid.style.gridTemplateColumns).toBe(`min(${side}, 100% - 344px) minmax(320px, 440px)`);
    expect(grid.style.maxWidth).toBe(`calc(${side} + 464px)`);
    expect(grid.style.columnGap).toBe('24px');
    const panel = panelCard(screen.getByRole('tabpanel'));
    expect(panel.style.maxHeight).toBe('clamp(320px, 100vh - 220px, 640px)');
  });
});
