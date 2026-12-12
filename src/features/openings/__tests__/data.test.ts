import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { OPENINGS, getOpening } from '../data/index.ts';
import { getLines, getVariationTree, isUserPly, startFenOf, childrenAt, flattenVariations } from '../model/lines.ts';
import { MAX_LINE_PLIES, MIN_LINE_PLIES, isBilingual, validateOpening } from '../model/validate.ts';
import type { LocalizedText, MoveNode } from '../model/types.ts';

describe('opening catalog', () => {
  it('has at least 4 aberturas (White) and 4 defesas (Black)', () => {
    expect(OPENINGS.filter((o) => o.side === 'white').length).toBeGreaterThanOrEqual(4);
    expect(OPENINGS.filter((o) => o.side === 'black').length).toBeGreaterThanOrEqual(4);
  });

  it('has unique ids and complete metadata', () => {
    expect(new Set(OPENINGS.map((o) => o.id)).size).toBe(OPENINGS.length);
    for (const o of OPENINGS) {
      expect(getOpening(o.id)).toBe(o);
      expect(o.name['pt-BR'].length, o.id).toBeGreaterThan(0);
      expect(o.name.en.length, o.id).toBeGreaterThan(0);
      expect(o.eco, o.id).toMatch(/[A-E]\d\d/);
      expect(o.description['pt-BR'].length, o.id).toBeGreaterThan(40);
      expect(o.description.en.length, o.id).toBeGreaterThan(40);
      expect(o.ideas.length, o.id).toBeGreaterThanOrEqual(3);
      expect(o.traps.length, o.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('gives every course several selectable opponent variations', () => {
    for (const o of OPENINGS) {
      expect(getLines(o).length, o.id).toBeGreaterThanOrEqual(4);
      expect(getVariationTree(o).length, o.id).toBeGreaterThanOrEqual(2);
    }
  });
});

describe.each(OPENINGS.map((o) => [o.id, o] as const))('%s', (_id, opening) => {
  it('passes structural validation (legal canonical SAN, unique siblings, named branches, one repertoire move)', () => {
    expect(validateOpening(opening)).toEqual([]);
  });

  it('replays every line legally from the start position', () => {
    for (const l of getLines(opening)) {
      const chess = new Chess(startFenOf(opening));
      for (const san of l.sans) {
        expect(() => chess.move(san), `${l.id} → ${san}`).not.toThrow();
      }
      expect(l.sans.length, l.id).toBeGreaterThanOrEqual(MIN_LINE_PLIES);
      expect(l.sans.length, l.id).toBeLessThanOrEqual(MAX_LINE_PLIES);
    }
  });

  it('has no duplicate sibling moves anywhere in the tree', () => {
    const visit = (sans: string[]) => {
      const kids = childrenAt(opening, sans);
      expect(new Set(kids.map((k) => k.san)).size, sans.join(' ')).toBe(kids.length);
      for (const k of kids) visit([...sans, k.san]);
    };
    visit([]);
  });

  it('names every opponent alternative at a branch point', () => {
    const visit = (sans: string[]) => {
      const kids = childrenAt(opening, sans);
      if (!isUserPly(opening, sans.length) && kids.length > 1) {
        for (const k of kids) expect(isBilingual(k.name), `${sans.join(' ')} ${k.san}`).toBe(true);
      }
      for (const k of kids) visit([...sans, k.san]);
    };
    visit([]);
  });

  it('has unique line ids and opening weights that sum to 1', () => {
    const lines = getLines(opening);
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
    expect(lines.reduce((s, l) => s + l.weight, 0)).toBeCloseTo(1, 6);
  });

  it('covers every line with the variation tree', () => {
    const covered = new Set(flattenVariations(getVariationTree(opening)).flatMap(({ node }) => node.lineIds));
    for (const l of getLines(opening)) expect(covered.has(l.id), l.id).toBe(true);
  });

  it('replays every trap demonstration legally', () => {
    for (const trap of opening.traps) {
      if (!trap.moves) continue;
      const chess = new Chess(startFenOf(opening));
      for (const san of trap.moves) expect(() => chess.move(san), `${trap.name.en} → ${san}`).not.toThrow();
    }
  });

  it('has non-empty pt-BR and English text in every localized field', () => {
    const texts: [string, LocalizedText | undefined][] = [
      ['name', opening.name],
      ['description', opening.description],
      ...opening.ideas.map((idea, i): [string, LocalizedText] => [`idea ${i}`, idea]),
      ...opening.traps.flatMap((trap, i): [string, LocalizedText][] => [
        [`trap ${i} name`, trap.name],
        [`trap ${i} description`, trap.description],
      ]),
    ];
    const walk = (nodes: MoveNode[], sans: string[]) => {
      for (const node of nodes) {
        const path = [...sans, node.san].join(' ');
        if ('comment' in node) texts.push([`comment @ ${path}`, node.comment]);
        if ('name' in node) texts.push([`name @ ${path}`, node.name]);
        walk(node.children, [...sans, node.san]);
      }
    };
    walk(opening.tree, []);
    for (const [where, text] of texts) {
      expect(typeof text, where).toBe('object');
      expect(isBilingual(text), where).toBe(true);
    }
    for (const l of getLines(opening)) expect(isBilingual(l.name), l.id).toBe(true);
  });

  it('keeps English text free of Portuguese words', () => {
    // Proper names keep their accents in English (Légal, Réti).
    const NAMES = /Légal|Réti/g;
    const PT = /[ãõçáéíóúâêô]|\b(?:de|da|das|dos|não|com|para|uma|lance|peão|bispo|cavalo|dama|torre|rei|brancas|pretas|roque)\b/i;
    const all: string[] = [opening.name.en, opening.description.en, ...opening.ideas.map((i) => i.en)];
    for (const trap of opening.traps) all.push(trap.name.en, trap.description.en);
    const walk = (nodes: MoveNode[]) => {
      for (const node of nodes) {
        if (node.comment) all.push(node.comment.en);
        if (node.name) all.push(node.name.en);
        walk(node.children);
      }
    };
    walk(opening.tree);
    for (const text of all) expect(PT.test(text.replace(NAMES, '')), text).toBe(false);
  });
});
