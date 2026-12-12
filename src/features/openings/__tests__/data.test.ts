import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { OPENINGS, getOpening } from '../data/index.ts';
import { getLines, getVariationTree, isUserPly, startFenOf, childrenAt, flattenVariations } from '../model/lines.ts';
import { MAX_LINE_PLIES, MIN_LINE_PLIES, validateOpening } from '../model/validate.ts';

describe('opening catalog', () => {
  it('has at least 4 aberturas (White) and 4 defesas (Black)', () => {
    expect(OPENINGS.filter((o) => o.side === 'white').length).toBeGreaterThanOrEqual(4);
    expect(OPENINGS.filter((o) => o.side === 'black').length).toBeGreaterThanOrEqual(4);
  });

  it('has unique ids and complete metadata', () => {
    expect(new Set(OPENINGS.map((o) => o.id)).size).toBe(OPENINGS.length);
    for (const o of OPENINGS) {
      expect(getOpening(o.id)).toBe(o);
      expect(o.name.length, o.id).toBeGreaterThan(0);
      expect(o.englishName.length, o.id).toBeGreaterThan(0);
      expect(o.eco, o.id).toMatch(/[A-E]\d\d/);
      expect(o.description.length, o.id).toBeGreaterThan(40);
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
        for (const k of kids) expect(k.name?.trim(), `${sans.join(' ')} ${k.san}`).toBeTruthy();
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
      for (const san of trap.moves) expect(() => chess.move(san), `${trap.name} → ${san}`).not.toThrow();
    }
  });
});
