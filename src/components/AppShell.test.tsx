/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { getLocale } from '../i18n/index.ts';
import { saveJSON } from '../lib/storage.ts';
import { AppShell } from './AppShell.tsx';
import { activeNavItem } from './nav.ts';
import { LightThemeIcon, requestConfirm, TodayIcon } from './ui/index.ts';

afterEach(cleanup);

function renderShell(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppShell />
    </MemoryRouter>,
  );
}

describe('AppShell', () => {
  it('shows the six sections in pt-BR, five of them in the bottom tabs, and switches to English and back', () => {
    renderShell();
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    for (const label of ['Hoje', 'Aberturas', 'Táticas', 'Jogar', 'Análise', 'Partidas']) expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument();
    const tabs = screen.getByRole('navigation', { name: 'Seções' });
    expect(within(tabs).getAllByRole('link')).toHaveLength(5);
    expect(within(tabs).queryByRole('link', { name: 'Análise' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Português' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(getLocale()).toBe('en');
    expect(localStorage.getItem('zugzwang:settings:locale')).toBe('"en"');
    expect(document.documentElement.lang).toBe('en');
    const navEn = screen.getByRole('navigation', { name: 'Main navigation' });
    for (const label of ['Today', 'Openings', 'Tactics', 'Play', 'Analysis', 'Games']) expect(within(navEn).getByRole('link', { name: label })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Português' }));
    expect(within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole('link', { name: 'Táticas' })).toBeInTheDocument();
  });

  it('shares the persisted move sound preference between the sidebar and the More sheet', () => {
    renderShell();
    const sidebar = within(screen.getByRole('complementary'));
    fireEvent.click(sidebar.getByRole('button', { name: 'Som dos lances', pressed: true }));
    expect(sidebar.getByRole('button', { name: 'Som dos lances', pressed: false })).toHaveAttribute('title', 'Som dos lances');
    expect(localStorage.getItem('zugzwang:settings:sound')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const sheet = within(screen.getByRole('dialog'));
    fireEvent.click(sheet.getByRole('button', { name: 'Move sounds', pressed: false }));
    expect(sheet.getByRole('button', { name: 'Move sounds', pressed: true })).toBeInTheDocument();
    expect(sidebar.getByRole('button', { name: 'Move sounds', pressed: true })).toHaveAttribute('title', 'Move sounds');
    expect(localStorage.getItem('zugzwang:settings:sound')).toBe('true');
  });

  it('offers a skip link first and moves focus to the main content on activation', () => {
    const { container } = renderShell();
    const skip = screen.getByRole('link', { name: 'Pular para o conteúdo' });
    const main = screen.getByRole('main');
    expect(container.querySelector('a[href], button, [tabindex="0"]')).toBe(skip);
    expect(main).toHaveAttribute('tabindex', '-1');
    expect(skip).toHaveAttribute('href', `#${main.id}`);
    skip.focus();
    fireEvent.click(skip);
    expect(main).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(skip).toHaveAccessibleName('Skip to content');
  });

  it('scrolls a control that takes focus on a phone clear of the top bar and the bottom tabs', () => {
    renderShell();
    const top = screen.getByRole('button', { name: 'Mais' }).closest('header');
    const tabs = screen.getByRole('navigation', { name: 'Seções' });
    // The bars take their heights from the variables the page's scroll padding adds up.
    expect(top).toHaveClass('h-[var(--zz-top-bar)]');
    expect(tabs).toHaveClass('min-h-[var(--zz-tab-bar)]');
    const css = readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8').replace(/\s+/g, ' ');
    expect(css).toMatch(/--zz-top-bar: 52px;/);
    expect(css).toMatch(/--zz-tab-bar: 56px;/);
    // Room for the 2px ring and its 2px offset past each bar, below lg where the bars show.
    expect(css).toContain('@media (width < 64rem) { html { scroll-padding-top: calc(var(--zz-top-bar) + 0.5rem); scroll-padding-bottom: calc(var(--zz-tab-bar) + env(safe-area-inset-bottom) + 0.5rem); } }');
  });

  it('cycles the theme from the sidebar and persists it', () => {
    renderShell();
    expect(screen.getByRole('button', { name: 'Tema: Sistema' })).toHaveAttribute('title', 'Tema: Sistema');
    fireEvent.click(screen.getByRole('button', { name: 'Tema: Sistema' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('zugzwang:settings:theme')).toBe('"light"');
    fireEvent.click(screen.getByRole('button', { name: 'Tema: Claro' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Tema: Escuro' }));
    expect(screen.getByRole('button', { name: 'Tema: Sistema' })).toBeInTheDocument();
  });

  it('opens "Seus dados" with the backup warning and engine notice', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Seus dados' }));
    const dialog = screen.getByRole('dialog', { name: 'Seus dados' });
    expect(within(dialog).getByText(/limpar os dados do navegador apaga tudo/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Stockfish/)).toBeInTheDocument();
    expect(document.querySelector('footer')).toBeNull();
  });

  it.each(['/', '/tactics'])('the phone top bar shows the app name, not the page title (%s)', (path) => {
    renderShell(path);
    const bar = screen.getByRole('banner');
    expect(bar).toHaveTextContent('Zugzwang');
    expect(bar).not.toHaveTextContent('Hoje');
    expect(bar).not.toHaveTextContent('Táticas');
  });

  it('Today uses the sunrise icon', () => {
    renderShell();
    const today = within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole('link', { name: 'Hoje' });
    expect(today.querySelector('svg')).toHaveClass('lucide-sunrise');
  });

  it('distinguishes Today from Light and stacks only rail languages', () => {
    renderShell();
    expect(TodayIcon).not.toBe(LightThemeIcon);
    const rail = screen.getByRole('complementary');
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    const sheet = screen.getByRole('dialog', { name: 'Mais opções' });
    expect(within(rail).getByRole('group', { name: 'Idioma' })).toHaveClass('flex-col');
    expect(within(sheet).getByRole('group', { name: 'Idioma' })).not.toHaveClass('flex-col');
  });

  it('the "Mais" sheet offers Análise, theme and language', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    const sheet = screen.getByRole('dialog', { name: 'Mais opções' });
    expect(within(sheet).getByRole('link', { name: 'Análise' })).toHaveAttribute('href', '/analysis');
    expect(within(sheet).getByRole('radiogroup', { name: 'Tema' })).toBeInTheDocument();
    expect(within(sheet).getByRole('group', { name: 'Idioma' })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Seus dados' })).toBeInTheDocument();
  });

  it('closes the "Mais" sheet when it hands over to a page or to "Seus dados"', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Mais opções' })).getByRole('link', { name: 'Análise' }));
    expect(screen.queryByRole('dialog', { name: 'Mais opções' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Mais opções' })).getByRole('button', { name: 'Seus dados' }));
    expect(screen.queryByRole('dialog', { name: 'Mais opções' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Seus dados' })).toBeInTheDocument();
  });

  it('closes "Seus dados" when the route changes, e.g. on browser Back', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Seus dados' }));
    expect(screen.getByRole('dialog', { name: 'Seus dados' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole('link', { name: 'Aberturas' }));
    expect(screen.queryByRole('dialog', { name: 'Seus dados' })).toBeNull();
  });

  it('closes the "Mais" sheet when the route changes, e.g. on browser Back', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    expect(screen.getByRole('dialog', { name: 'Mais opções' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole('link', { name: 'Aberturas' }));
    expect(screen.queryByRole('dialog', { name: 'Mais opções' })).toBeNull();
  });

  it('cancels a pending confirmation when the route changes', async () => {
    renderShell();
    let answer!: Promise<boolean>;
    act(() => {
      answer = requestConfirm({ title: 'Apagar tudo?', description: 'Não dá para desfazer.' });
    });
    expect(screen.getByRole('dialog', { name: 'Apagar tudo?' })).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole('link', { name: 'Aberturas' }));

    expect(screen.queryByRole('dialog', { name: 'Apagar tudo?' })).toBeNull();
    await expect(answer).resolves.toBe(false);
  });
});

describe('activeNavItem', () => {
  it('maps a path to its section, only across a "/" boundary', () => {
    expect(activeNavItem('/')?.key).toBe('home');
    expect(activeNavItem('/openings/italian/train')?.key).toBe('openings');
    expect(activeNavItem('/review/game/abc')?.key).toBe('review');
    expect(activeNavItem('/openingsx')).toBeNull();
    expect(activeNavItem('/nope')).toBeNull();
  });
});

it('shows a dismissible storage alert again on a later failure and opens Your data', () => {
  renderShell();
  const fail = () => act(() => { saveJSON('test', true, null); });
  fail();
  expect(screen.getByRole('alert')).toHaveTextContent(/armazenamento do navegador está cheio/i);
  fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Dispensar' }));
  expect(screen.queryByRole('alert')).toBeNull();
  fail();
  fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Seus dados' }));
  expect(screen.getByRole('dialog', { name: 'Seus dados' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
  fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Dispensar' }));
});
