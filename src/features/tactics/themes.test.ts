import { describe, expect, it } from 'vitest';
import { FILTER_THEMES, isFilterTheme, tacticsThemeUrl, themeFromParam } from './themes.ts';
import { DEFAULT_FILTERS, initialFilters } from './trainer.ts';

describe('theme URL parameter', () => {
  it('accepts the themes offered in the filter', () => {
    for (const theme of FILTER_THEMES) expect(themeFromParam(theme)).toBe(theme);
    expect(themeFromParam(' fork ')).toBe('fork');
  });

  it("falls back to 'all' for an unknown theme", () => {
    expect(themeFromParam('notATheme')).toBe('all');
    expect(themeFromParam('')).toBe('all');
    expect(themeFromParam('all')).toBe('all');
    // Known Lichess theme that the filter does not offer.
    expect(isFilterTheme('mateIn5')).toBe(false);
    expect(themeFromParam('mateIn5')).toBe('all');
  });

  it('returns null when the parameter is absent', () => {
    expect(themeFromParam(null)).toBeNull();
    expect(themeFromParam(undefined)).toBeNull();
  });

  it('builds the trainer link', () => {
    expect(tacticsThemeUrl('hangingPiece')).toBe('/taticas?theme=hangingPiece');
  });
});

describe('initialFilters', () => {
  it('starts from the defaults and the saved filters', () => {
    expect(initialFilters(null, null)).toEqual(DEFAULT_FILTERS);
    expect(initialFilters({ theme: 'pin', difficulty: 'hard' }, null)).toEqual({ theme: 'pin', difficulty: 'hard' });
  });

  it('lets the URL theme override the saved theme, keeping the saved difficulty', () => {
    expect(initialFilters({ theme: 'pin', difficulty: 'hard' }, 'fork')).toEqual({ theme: 'fork', difficulty: 'hard' });
    expect(initialFilters({ theme: 'pin', difficulty: 'easy' }, 'bogus')).toEqual({ theme: 'all', difficulty: 'easy' });
  });
});
