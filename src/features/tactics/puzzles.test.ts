import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { uciToMove } from '../../lib/chess.ts';
import { PUZZLES } from './puzzles.ts';
import { FILTER_THEMES, THEME_LABELS, themeLabel } from './themes.ts';
import { DIFFICULTIES } from './trainer.ts';
import { setLocale } from '../../i18n/index.ts';

describe('bundled puzzles', () => {
  it('has a reasonable, well-spread set', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(400);
    expect(PUZZLES.length).toBeLessThanOrEqual(800);
    const ids = new Set(PUZZLES.map((p) => p.id));
    expect(ids.size).toBe(PUZZLES.length);
    for (const band of [[800, 1200], [1200, 1600], [1600, 2000], [2000, 2200]]) {
      expect(PUZZLES.filter((p) => p.rating >= band[0] && p.rating < band[1]).length).toBeGreaterThan(50);
    }
  });

  it('every puzzle replays legally, and mate puzzles end in checkmate', () => {
    for (const p of PUZZLES) {
      const chess = new Chess(p.fen);
      expect(p.moves.length % 2, p.id).toBe(0); // setup move + user/opponent pairs, ending with the user
      for (const uci of p.moves) {
        expect(() => chess.move(uciToMove(uci)), `${p.id} ${uci}`).not.toThrow();
      }
      if (p.themes.some((t) => /^mateIn\d$/.test(t))) expect(chess.isCheckmate(), p.id).toBe(true);
    }
  });

  it('every filter theme has puzzles and every theme has a pt-BR label', () => {
    for (const t of FILTER_THEMES) {
      expect(PUZZLES.filter((p) => p.themes.includes(t)).length, t).toBeGreaterThanOrEqual(8);
      expect(THEME_LABELS[t], t).toBeTruthy();
    }
    const unlabeled = new Set(PUZZLES.flatMap((p) => p.themes).filter((t) => !THEME_LABELS[t]));
    expect([...unlabeled]).toEqual([]);
    expect(themeLabel('fork')).toBe('Garfo');
    expect(themeLabel('pin')).toBe('Cravada');
    expect(themeLabel('unknownTheme')).toBe('unknownTheme');
  });

  it('every theme label is complete in both languages, with standard English terms', () => {
    for (const [key, label] of Object.entries(THEME_LABELS)) {
      expect(label['pt-BR'], key).toBeTruthy();
      expect(label.en, key).toBeTruthy();
      expect(label.en, key).not.toMatch(/[À-ÿĀ-ž]/);
    }
    expect(themeLabel('fork', 'en')).toBe('Fork');
    expect(themeLabel('pin', 'en')).toBe('Pin');
    expect(themeLabel('skewer', 'en')).toBe('Skewer');
    expect(themeLabel('discoveredAttack', 'en')).toBe('Discovered attack');
    expect(themeLabel('mateIn1', 'en')).toBe('Mate in 1');
    setLocale('en');
    expect(themeLabel('backRankMate')).toBe('Back rank mate');
    expect(themeLabel('unknownTheme')).toBe('unknownTheme');
  });

  it('difficulty labels exist in both languages', () => {
    for (const d of DIFFICULTIES) {
      expect(d.label['pt-BR'] && d.label.en && d.description['pt-BR'] && d.description.en, d.id).toBeTruthy();
      expect(d.label.en + d.description.en, d.id).not.toMatch(/[À-ÿ]/);
    }
  });
});
