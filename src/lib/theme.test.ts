import { act, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import indexHtml from '../../index.html?raw';
import { setMediaQuery } from '../test/matchMedia.ts';
import {
  detectThemeSetting,
  getThemeSetting,
  PREFERS_DARK_QUERY,
  resolveTheme,
  setThemeSetting,
  subscribeTheme,
  THEME_COLORS,
  useResolvedTheme,
  useThemeSetting,
} from './theme.ts';

describe('theme store', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to system and resolves against the OS preference', () => {
    expect(getThemeSetting()).toBe('system');
    expect(resolveTheme('system', 'dark')).toBe('dark');
    expect(resolveTheme('system', 'light')).toBe('light');
    expect(resolveTheme('light', 'dark')).toBe('light');
    expect(resolveTheme('dark', 'light')).toBe('dark');
  });
  it('setThemeSetting persists, applies data-theme and theme-color, notifies once', () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000">';
    const fn = vi.fn(); const off = subscribeTheme(fn);
    setThemeSetting('light');
    expect(localStorage.getItem('zugzwang:settings:theme')).toBe('"light"');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#f3efe8');
    expect(fn).toHaveBeenCalledTimes(1);
    setThemeSetting('light');
    expect(fn).toHaveBeenCalledTimes(1);
    off();
  });
  it.each(['"blue"', '42', 'not json', '""'])('treats the saved value %s as system', (raw) => {
    localStorage.setItem('zugzwang:settings:theme', raw);
    expect(detectThemeSetting()).toBe('system');
  });
  it('reads a valid saved value', () => {
    localStorage.setItem('zugzwang:settings:theme', '"light"');
    expect(detectThemeSetting()).toBe('light');
  });
  it('follows the OS while on system and stops after an explicit choice', () => {
    setMediaQuery(PREFERS_DARK_QUERY, true);
    setThemeSetting('system');
    expect(document.documentElement.dataset.theme).toBe('dark');
    setMediaQuery(PREFERS_DARK_QUERY, false);
    expect(document.documentElement.dataset.theme).toBe('light');
    setThemeSetting('dark');
    setMediaQuery(PREFERS_DARK_QUERY, true);
    setMediaQuery(PREFERS_DARK_QUERY, false);
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
  it('still applies the theme when storage refuses to write', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    expect(() => setThemeSetting('dark')).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
  it('useThemeSetting and useResolvedTheme re-render on change', () => {
    function Probe() { return createElement('p', null, `${useThemeSetting()} · ${useResolvedTheme()}`); }
    render(createElement(Probe));
    act(() => setThemeSetting('light'));
    expect(screen.getByText('light · light')).toBeInTheDocument();
  });
});

// index.html cannot import theme.ts (it runs before the bundle), so its copy of the resolution is run here.
describe('index.html bootstrap script', () => {
  const globals = window as unknown as Record<string, unknown>;

  // Runs the inline script as the browser does: in global scope, after the theme-color meta.
  function runBootstrap(): void {
    const script = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)?.[1];
    if (!script) throw new Error('inline script not found in index.html');
    const meta = /<meta name="theme-color"[^>]*>/.exec(indexHtml)?.[0];
    if (!meta) throw new Error('theme-color meta not found in index.html');
    document.head.innerHTML = meta;
    delete document.documentElement.dataset.theme;
    (0, eval)(script);
  }

  function themeColor(): string | null | undefined {
    return document.querySelector('meta[name="theme-color"]')?.getAttribute('content');
  }

  function boot(raw: string | null, osDark: boolean): string | undefined {
    setMediaQuery(PREFERS_DARK_QUERY, osDark);
    localStorage.clear();
    if (raw !== null) localStorage.setItem('zugzwang:settings:theme', raw);
    runBootstrap();
    return document.documentElement.dataset.theme;
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['"light"', true, 'light'],
    ['"light"', false, 'light'],
    ['"dark"', true, 'dark'],
    ['"dark"', false, 'dark'],
    ['"system"', true, 'dark'],
    ['"system"', false, 'light'],
    ['not json', true, 'dark'],
    ['not json', false, 'light'],
    ['"blue"', false, 'light'],
    [null, true, 'dark'],
    [null, false, 'light'],
  ])('stored %s with OS dark=%s paints %s', (raw, osDark, expected) => {
    expect(boot(raw, osDark)).toBe(expected);
  });

  it('declares the theme-color meta before the script, so the script can set it', () => {
    expect(indexHtml.indexOf('<meta name="theme-color"')).toBeGreaterThan(-1);
    expect(indexHtml.indexOf('<meta name="theme-color"')).toBeLessThan(indexHtml.indexOf('<script>'));
  });

  it.each([
    ['"dark"', false, 'dark'],
    ['"light"', true, 'light'],
    [null, true, 'dark'],
    [null, false, 'light'],
  ] as const)('stored %s with OS dark=%s sets the %s theme-color', (raw, osDark, theme) => {
    boot(raw, osDark);
    expect(themeColor()).toBe(THEME_COLORS[theme]);
  });

  it('leaves no globals behind', () => {
    delete globals.saved;
    delete globals.dark;
    boot('"light"', true);
    expect(globals.saved).toBeUndefined();
    expect(globals.dark).toBeUndefined();
  });

  it('follows the OS when storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    expect(boot(null, false)).toBe('light');
    expect(boot(null, true)).toBe('dark');
  });

  it('paints dark when the OS preference cannot be queried', () => {
    const original = window.matchMedia;
    try {
      // @ts-expect-error simulates a browser without matchMedia
      window.matchMedia = undefined;
      runBootstrap();
      expect(document.documentElement.dataset.theme).toBe('dark');
    } finally {
      window.matchMedia = original;
    }
  });
});
