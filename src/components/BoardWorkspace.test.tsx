import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { setMediaQuery } from '../test/matchMedia.ts';
import { BoardWorkspace, type WorkspaceSection } from './BoardWorkspace.tsx';

afterEach(cleanup);

const DESKTOP = '(min-width: 64rem)';

type Key = 'a' | 'b';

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

function Harness({ announcement = '', announcementKey }: { announcement?: string; announcementKey?: number }) {
  const [active, setActive] = useState<Key>('a');
  const [draft, setDraft] = useState('');
  return (
    <BoardWorkspace
      board={<div>tabuleiro</div>}
      feedback={<p>retorno</p>}
      controls={<button type="button">controles</button>}
      actions={<button type="button">ações</button>}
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

describe('BoardWorkspace', () => {
  it('keeps the verdict before actions and cards', () => {
    const { container } = render(<Harness />);

    const lives = liveNodes(container);
    expect(lives).toHaveLength(1);
    const live = lives[0];
    expect(live).toBeEmptyDOMElement();
    expect(live).toHaveAttribute('aria-atomic', 'true');
    expect(screen.queryByRole('tablist')).toBeNull();

    const order = [
      screen.getByText('tabuleiro'),
      screen.getByText('retorno'),
      screen.getByText('controles'),
      screen.getByText('ações'),
      screen.getByRole('heading', { name: 'A' }),
      screen.getByRole('heading', { name: 'B' }),
    ];
    for (let i = 1; i < order.length; i++) {
      const before = order[i - 1];
      const after = order[i];
      expect(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('keeps the draft and live node across breakpoints', () => {
    const { container, rerender } = render(<Harness />);
    const live = liveNodes(container)[0];

    act(() => setMediaQuery(DESKTOP, true));
    fireEvent.click(screen.getByRole('tab', { name: 'B' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '1. e4' } });
    rerender(<Harness announcement="e5" />);

    act(() => setMediaQuery(DESKTOP, false));
    act(() => setMediaQuery(DESKTOP, true));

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
    setMediaQuery(DESKTOP, true);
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

  it('renders the board, controls and actions once on desktop, with the actions on every tab', () => {
    setMediaQuery(DESKTOP, true);
    render(<Harness />);

    for (const text of ['tabuleiro', 'controles', 'ações', 'retorno']) expect(screen.getAllByText(text)).toHaveLength(1);
    fireEvent.click(screen.getByRole('tab', { name: 'B' }));
    expect(screen.getByRole('tabpanel', { name: 'B' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'ações' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'controles' })).toBeVisible();
  });

  it('puts the eval bar before the board, the top tag above and the bottom tag below', () => {
    setMediaQuery(DESKTOP, true);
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

    const order = ['bot', 'barra', 'tabuleiro', 'você'].map((text) => screen.getByText(text));
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it.each([
    ['without player tags', {}, 'min(640px, 100vh - 220px)'],
    ['with a top player tag', { topPlayer: <p>bot</p> }, 'min(640px, 100vh - 272px)'],
    ['with a bottom player tag', { bottomPlayer: <p>você</p> }, 'min(640px, 100vh - 272px)'],
  ])('sizes the board column %s and keeps the panel height', (_, players, side) => {
    setMediaQuery(DESKTOP, true);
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
    const panel = screen.getByRole('tablist').closest<HTMLElement>('.rounded-card');
    expect(panel?.style.maxHeight).toBe('min(640px, 100vh - 220px)');
  });
});
