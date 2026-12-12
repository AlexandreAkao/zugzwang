import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { getLocale } from '../i18n/index.ts';
import { AppShell } from './AppShell.tsx';

function renderShell() {
  return render(
    <MemoryRouter>
      <AppShell />
    </MemoryRouter>,
  );
}

describe('AppShell language switcher', () => {
  it('shows pt-BR by default and switches to English and back', () => {
    renderShell();
    const group = screen.getByRole('group', { name: 'Idioma' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Aberturas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Português' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(getLocale()).toBe('en');
    expect(localStorage.getItem('zugzwang:settings:locale')).toBe('"en"');
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('group', { name: 'Language' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    for (const label of ['Home', 'Openings', 'Tactics', 'Play', 'Analysis', 'Review']) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
    }
    expect(screen.getByText(/your data stays in this browser/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Português' }));
    expect(getLocale()).toBe('pt-BR');
    expect(screen.getByRole('link', { name: 'Táticas' })).toBeInTheDocument();
    expect(screen.getByText(/seus dados ficam apenas neste navegador/)).toBeInTheDocument();
  });
});
