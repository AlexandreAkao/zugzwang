import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '../../../i18n/index.ts';
import { paths } from '../../../lib/paths.ts';
import { STORAGE_PREFIX } from '../../../lib/storage.ts';
import { getOpening } from '../data/index.ts';
import { flattenVariations, getLines, getVariationTree } from '../model/lines.ts';
import { PROGRESS_KEY, todayISO } from '../progressStore.ts';
import OpeningsPage from '../OpeningsPage.tsx';
import { dText } from '../ui/notation.ts';

// The trap viewer is read only; a stand-in keeps the test away from the drag library.
vi.mock('../../../components/Board.tsx', () => ({
  Board: (props: { fen: string }) => <div data-testid="board" data-fen={props.fen} />,
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/openings/caro-kann']}>
      <Routes>
        <Route path="/openings/*" element={<OpeningsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const cardOf = (el: HTMLElement) => el.closest<HTMLElement>('.rounded-card')!;

describe('opening detail', () => {
  it('reads as one column beside the variation tree', () => {
    setLocale('en');
    const { container } = renderDetail();
    expect(screen.getByRole('heading', { level: 1, name: 'Caro-Kann Defense' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All openings' })).toHaveAttribute('href', paths.openings());

    const studyLinks = screen.getAllByRole('link', { name: 'Study' }).map((a) => a.getAttribute('href'));
    expect(studyLinks).toContain(paths.openingStudy('caro-kann'));
    expect(screen.getByRole('link', { name: 'Train' })).toHaveAttribute('href', paths.openingTrain('caro-kann'));

    const about = cardOf(screen.getByRole('heading', { level: 2, name: 'About' }));
    expect(about).toBeTruthy();
    expect(within(about).getByRole('heading', { level: 2, name: 'Key ideas' })).toBeInTheDocument();
    expect(within(about).getByRole('heading', { level: 2, name: 'Traps and pitfalls' })).toBeInTheDocument();

    // The description and the ideas are reading text, on the shared token.
    const opening = getOpening('caro-kann')!;
    const description = within(about).getByText(dText(opening.description, 'en'));
    const ideas = within(about).getByText(dText(opening.ideas[0], 'en')).closest('ul')!;
    for (const el of [description, ideas]) {
      expect(el).toHaveClass('text-reading');
      expect(el).not.toHaveClass('text-[15px]');
      expect(el).not.toHaveClass('leading-relaxed');
    }

    const tree = cardOf(screen.getByRole('heading', { level: 2, name: 'How White can attack' }));
    expect(tree).toBeTruthy();
    expect(tree).not.toBe(about);

    // No bordered card inside a bordered card.
    for (const card of container.querySelectorAll('.border.rounded-card')) {
      expect(card.querySelector('.border.rounded-card')).toBeNull();
    }
  });

  it('opens a trap and its board on request', () => {
    setLocale('en');
    renderDetail();
    const trap = getOpening('caro-kann')!.traps.find((t) => t.name.en === 'The Nd6 mate (watch out!)')!;
    const summary = screen.getByText('The ♘d6 mate (watch out!)');
    const details = summary.closest('details')!;
    expect(details).not.toHaveAttribute('open');
    const description = within(details).getByText(dText(trap.description, 'en'));
    expect(description).not.toBeVisible();

    fireEvent.click(summary.closest('summary')!);
    expect(details).toHaveAttribute('open');
    expect(description).toBeVisible();
    const show = within(details).getByRole('button', { name: 'Show on the board' });
    expect(show).toBeVisible();
    expect(within(details).queryByTestId('board')).not.toBeInTheDocument();

    fireEvent.click(show);
    expect(within(details).getByTestId('board')).toBeInTheDocument();
    for (const name of ['Start', 'Back', 'Forward', 'End']) {
      expect(within(details).getByRole('button', { name })).toBeInTheDocument();
    }
    const total = trap.moves!.length;
    expect(within(details).getByText(`${total}/${total}`)).toBeInTheDocument();
    fireEvent.click(within(details).getByRole('button', { name: 'Back' }));
    expect(within(details).getByText(`${total - 1}/${total}`)).toBeInTheDocument();
    fireEvent.click(within(details).getByRole('button', { name: 'Forward' }));
    expect(within(details).getByText(`${total}/${total}`)).toBeInTheDocument();
  });

  it("shows each line's status and actions", () => {
    setLocale('en');
    const opening = getOpening('caro-kann')!;
    const node = flattenVariations(getVariationTree(opening)).map((e) => e.node).find((n) => n.name.en === 'Short System (4.Nf3)')!;
    const [lineId] = node.lineIds;
    expect(getLines(opening).some((l) => l.id === lineId)).toBe(true);
    const yesterday = todayISO(new Date(Date.now() - 24 * 60 * 60 * 1000));
    localStorage.setItem(
      `${STORAGE_PREFIX}${PROGRESS_KEY}`,
      JSON.stringify({ [lineId]: { box: 1, due: yesterday, lastReviewed: yesterday, reps: 1, lapses: 0 } }),
    );
    renderDetail();

    const item = screen.getByText('Short System (4.♘f3)').closest('li')!;
    expect(within(item).getByText('Due today')).toBeInTheDocument();
    expect(within(item).getByRole('link', { name: 'Study' })).toHaveAttribute('href', paths.openingStudy('caro-kann', lineId));
    expect(within(item).getByRole('link', { name: 'Train this line' })).toHaveAttribute(
      'href',
      paths.openingTrain('caro-kann', { variation: node.key }),
    );

    // A variation with children counts its lines and trains against all of them.
    const advance = screen.getByText('Advance (3.e5)').closest('li')!;
    expect(within(advance).getByText('1/2 learned')).toBeInTheDocument();
    const variationKey = flattenVariations(getVariationTree(opening)).map((e) => e.node).find((n) => n.name.en === 'Advance (3.e5)')!.key;
    expect(within(advance).getByRole('link', { name: 'Train this variation' })).toHaveAttribute(
      'href',
      paths.openingTrain('caro-kann', { variation: variationKey }),
    );
  });
});
