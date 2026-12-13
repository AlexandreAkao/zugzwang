import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_PREFIX } from '../../lib/storage.ts';
import TacticsPage from './TacticsPage.tsx';

vi.mock('../../components/Board.tsx', () => ({
  Board: (props: { fen: string }) => <div data-testid="board" data-fen={props.fen} />,
}));

const FILTERS_KEY = `${STORAGE_PREFIX}tactics:filters`;

function Location() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/taticas" element={<TacticsPage />} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

const themeSelect = () => screen.getByLabelText('Tema') as HTMLSelectElement;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('TacticsPage ?theme= parameter', () => {
  it('preselects the theme from the URL without overwriting the saved filters', () => {
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ theme: 'pin', difficulty: 'auto' }));
    renderAt('/taticas?theme=fork');
    expect(themeSelect().value).toBe('fork');
    expect(JSON.parse(localStorage.getItem(FILTERS_KEY)!)).toEqual({ theme: 'pin', difficulty: 'auto' });
  });

  it("falls back to 'all' for an unknown theme", () => {
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ theme: 'pin', difficulty: 'auto' }));
    renderAt('/taticas?theme=nope');
    expect(themeSelect().value).toBe('all');
  });

  it('keeps the saved theme without the parameter', () => {
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ theme: 'pin', difficulty: 'auto' }));
    renderAt('/taticas');
    expect(themeSelect().value).toBe('pin');
  });

  it('saves a filter change and drops the parameter from the URL', () => {
    renderAt('/taticas?theme=fork');
    expect(screen.getByTestId('location').textContent).toBe('/taticas?theme=fork');
    fireEvent.change(themeSelect(), { target: { value: 'skewer' } });
    expect(themeSelect().value).toBe('skewer');
    expect(JSON.parse(localStorage.getItem(FILTERS_KEY)!)).toMatchObject({ theme: 'skewer' });
    expect(screen.getByTestId('location').textContent).toBe('/taticas');
  });
});
