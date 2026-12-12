import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LOCALES,
  defineMessages,
  detectLocale,
  formatDate,
  formatNumber,
  getLocale,
  msg,
  setLocale,
  subscribeLocale,
  tx,
  useLocale,
  useMessages,
} from './index.ts';

const KEY = 'zugzwang:settings:locale';

const M = defineMessages({
  'pt-BR': { title: 'Olá', games: (n: number) => (n === 1 ? '1 partida' : `${n} partidas`) },
  en: { title: 'Hello', games: (n) => (n === 1 ? '1 game' : `${n} games`) },
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('i18n core', () => {
  it('exposes both locales', () => {
    expect(LOCALES).toEqual(['pt-BR', 'en']);
  });

  it('starts each test in pt-BR (setup) with no saved choice', () => {
    expect(getLocale()).toBe('pt-BR');
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('setLocale persists, sets <html lang> and notifies subscribers', () => {
    const fn = vi.fn();
    const off = subscribeLocale(fn);
    setLocale('en');
    expect(getLocale()).toBe('en');
    expect(localStorage.getItem(KEY)).toBe('"en"');
    expect(document.documentElement.lang).toBe('en');
    expect(fn).toHaveBeenCalledTimes(1);
    setLocale('en'); // no-op change
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    setLocale('pt-BR');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(document.documentElement.lang).toBe('pt-BR');
  });

  it('detects the saved choice first', () => {
    localStorage.setItem(KEY, '"en"');
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['pt-BR']);
    expect(detectLocale()).toBe('en');
  });

  it('falls back to the browser language: pt* → pt-BR, anything else → en', () => {
    const langs = vi.spyOn(navigator, 'languages', 'get');
    langs.mockReturnValue(['pt-PT', 'en']);
    expect(detectLocale()).toBe('pt-BR');
    langs.mockReturnValue(['pt']);
    expect(detectLocale()).toBe('pt-BR');
    langs.mockReturnValue(['en-US', 'pt-BR']);
    expect(detectLocale()).toBe('en');
    langs.mockReturnValue(['de-DE']);
    expect(detectLocale()).toBe('en');
    langs.mockReturnValue([]);
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('pt-BR');
    expect(detectLocale()).toBe('pt-BR');
  });

  it('ignores a malformed saved value', () => {
    localStorage.setItem(KEY, '"fr"');
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['pt-BR']);
    expect(detectLocale()).toBe('pt-BR');
  });

  it('msg picks the dictionary for the current or given locale', () => {
    expect(msg(M).title).toBe('Olá');
    expect(msg(M, 'en').games(3)).toBe('3 games');
    setLocale('en');
    expect(msg(M).title).toBe('Hello');
    expect(msg(M).games(1)).toBe('1 game');
  });

  it('tx picks a LocalizedText and passes plain strings through', () => {
    const t = { 'pt-BR': 'Garfo', en: 'Fork' };
    expect(tx(t)).toBe('Garfo');
    expect(tx(t, 'en')).toBe('Fork');
    expect(tx('Zugzwang')).toBe('Zugzwang');
    setLocale('en');
    expect(tx(t)).toBe('Fork');
  });

  it('formats numbers per locale', () => {
    expect(formatNumber(1234.5)).toBe('1.234,5');
    expect(formatNumber(1234.5, undefined, 'en')).toBe('1,234.5');
    expect(formatNumber(0.42, { style: 'percent' }, 'en')).toBe('42%');
    setLocale('en');
    expect(formatNumber(1234.5)).toBe('1,234.5');
  });

  it('formats dates per locale and tolerates invalid input', () => {
    const d = new Date(2026, 0, 31);
    const opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' };
    expect(formatDate(d, opts)).toBe('31/01/2026');
    expect(formatDate(d, opts, 'en')).toBe('01/31/2026');
    expect(formatDate(d.getTime(), { month: 'long' }, 'en')).toBe('January');
    expect(formatDate(d.toISOString(), { month: 'long' })).toBe('janeiro');
    expect(formatDate('not a date')).toBe('');
  });

  it('useLocale/useMessages re-render on change', () => {
    function Probe() {
      const l = useLocale();
      const m = useMessages(M);
      return (
        <p>
          {l} · {m.title} · {m.games(2)}
        </p>
      );
    }
    render(<Probe />);
    expect(screen.getByText('pt-BR · Olá · 2 partidas')).toBeInTheDocument();
    act(() => setLocale('en'));
    expect(screen.getByText('en · Hello · 2 games')).toBeInTheDocument();
  });

  it('type-checks en against the pt-BR shape', () => {
    // @ts-expect-error — missing key in en
    defineMessages({ 'pt-BR': { a: 'a', b: 'b' }, en: { a: 'a' } });
    // @ts-expect-error — extra key in en
    defineMessages({ 'pt-BR': { a: 'a' }, en: { a: 'a', b: 'b' } });
    // @ts-expect-error — wrong value type in en
    defineMessages({ 'pt-BR': { n: (x: number) => String(x) }, en: { n: 'x' } });
    expect(true).toBe(true);
  });
});
