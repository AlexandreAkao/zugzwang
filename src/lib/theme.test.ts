import { act, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setMediaQuery } from '../test/matchMedia.ts';
import {
  detectThemeSetting,
  getThemeSetting,
  PREFERS_DARK_QUERY,
  resolveTheme,
  setThemeSetting,
  subscribeTheme,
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
