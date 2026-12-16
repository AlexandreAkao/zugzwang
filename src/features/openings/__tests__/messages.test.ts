import { describe, expect, it } from 'vitest';
import { openingsMessages } from '../messages.ts';

const pt = openingsMessages['pt-BR'];
const en = openingsMessages.en;

/** Every string the messages can produce, calling each function with a few sample arguments. */
function allTexts(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (typeof node === 'function') {
    const fn = node as (...args: unknown[]) => unknown;
    return [fn(1, 1, 1), fn(2, 2, 2), fn('white', 'white'), fn('black', 'black')].flatMap(allTexts);
  }
  if (node && typeof node === 'object') return Object.values(node).flatMap(allTexts);
  return [];
}

describe('openings messages', () => {
  it('spells out the plural of completed lines', () => {
    expect(pt.trainer.stats(0, 1, 0)).toContain('1 linha concluída');
    expect(pt.trainer.stats(0, 2, 0)).toContain('2 linhas concluídas');
    expect(en.trainer.stats(0, 1, 0)).toContain('1 line completed');
    expect(en.trainer.stats(0, 2, 0)).toContain('2 lines completed');
  });

  it('spells out the plural of mistakes', () => {
    expect(pt.trainer.withMistakes(1)).toMatch(/^Linha concluída com 1 erro\./);
    expect(pt.trainer.withMistakes(2)).toMatch(/^Linha concluída com 2 erros\./);
    expect(en.trainer.withMistakes(1)).toContain('1 mistake.');
    expect(en.trainer.withMistakes(2)).toContain('2 mistakes.');
  });

  it('writes the due count in full', () => {
    expect(pt.catalog.due(3)).toBe('3 para revisar');
  });

  it('describes the training without bracketed plurals', () => {
    expect(pt.train.intro('white')).toContain('seguindo as variações que você escolher');
    expect(en.train.intro('white')).toContain('following the variations you choose');
  });

  it('has no "(s)" or "(ões)" in any text', () => {
    for (const messages of [pt, en]) {
      const texts = allTexts(messages);
      expect(texts.length).toBeGreaterThan(100);
      expect(texts.filter((t) => t.includes('(s)') || t.includes('(ões)'))).toEqual([]);
    }
  });
});
