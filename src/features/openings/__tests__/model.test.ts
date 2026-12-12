import { describe, expect, it } from 'vitest';
import { line, v } from '../model/build.ts';
import {
  childrenAt,
  flattenVariations,
  formatMoves,
  getLines,
  getVariationTree,
  isUserPly,
  moveLabel,
  nodeAt,
} from '../model/lines.ts';
import type { Opening } from '../model/types.ts';
import { validateOpening } from '../model/validate.ts';

const fixture: Opening = {
  id: 'fx',
  name: 'Fixture',
  englishName: 'Fixture',
  eco: 'C50',
  side: 'white',
  description: '',
  ideas: [],
  traps: [],
  tree: line(['e4', 'e5', ['Nf3', 'ataca e5']], [
    v('Principal', 3, ['Nc6', 'Bc4'], [
      v('Giuoco', 1, ['Bc5', 'c3', 'Nf6', 'd3']),
      v('Dois Cavalos', 1, ['Nf6', 'd3', 'Bc5', 'c3']),
    ]),
    v('Philidor', 1, ['d6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nc3']),
  ]),
};

describe('tree builder and lines', () => {
  it('builds the expected lines with names and weights', () => {
    const lines = getLines(fixture);
    expect(lines.map((l) => l.name)).toEqual(['Principal › Giuoco', 'Principal › Dois Cavalos', 'Philidor']);
    expect(lines[0].sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3']);
    expect(lines[0].id).toBe('fx:e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3');
    expect(lines.map((l) => l.weight)).toEqual([0.375, 0.375, 0.25]);
  });

  it('keeps comments on steps', () => {
    expect(nodeAt(fixture, ['e4', 'e5', 'Nf3'])?.comment).toBe('ataca e5');
    expect(nodeAt(fixture, [])).toBeUndefined();
    expect(childrenAt(fixture, ['e4', 'e5', 'Nf3']).map((n) => n.san)).toEqual(['Nc6', 'd6']);
    expect(childrenAt(fixture, ['d4'])).toEqual([]);
  });

  it('labels moves and plies', () => {
    expect(isUserPly(fixture, 0)).toBe(true);
    expect(isUserPly(fixture, 1)).toBe(false);
    expect(moveLabel(fixture, 0, 'e4')).toBe('1.e4');
    expect(moveLabel(fixture, 5, 'Bc5')).toBe('3...Bc5');
    expect(formatMoves(fixture, ['e4', 'e5', 'Nf3'])).toBe('1.e4 e5 2.Nf3');
    expect(formatMoves(fixture, ['Nc6', 'Bb5'], 3)).toBe('2...Nc6 3.Bb5');
  });

  it('respects a custom start FEN with Black to move', () => {
    const blackFirst: Opening = { ...fixture, startFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', side: 'black' };
    expect(isUserPly(blackFirst, 0)).toBe(true);
    expect(moveLabel(blackFirst, 0, 'c5')).toBe('1...c5');
    expect(moveLabel(blackFirst, 1, 'Nf3')).toBe('2.Nf3');
  });

  it('builds a nested variation tree with line ids', () => {
    const tree = getVariationTree(fixture);
    expect(tree.map((n) => [n.label, n.name, n.lineIds.length])).toEqual([
      ['2...Nc6', 'Principal', 2],
      ['2...d6', 'Philidor', 1],
    ]);
    expect(tree[0].children.map((n) => n.label)).toEqual(['3...Bc5', '3...Nf6']);
    expect(flattenVariations(tree).map((f) => f.depth)).toEqual([0, 1, 1, 0]);
  });

  it('validates the fixture (lines shorter than 8 plies are flagged)', () => {
    expect(validateOpening(fixture)).toEqual([]);
    const short: Opening = { ...fixture, tree: line(['e4', 'e5', 'Nf3']) };
    expect(validateOpening(short).some((p) => p.includes('meios-lances'))).toBe(true);
  });

  it('flags illegal moves, non-canonical SAN, unnamed branches and duplicate siblings', () => {
    const broken: Opening = {
      ...fixture,
      tree: line(['e4', 'e5', 'Nf3'], [
        v('A', 1, ['Nc6', 'Bb5+', 'a6', 'Ba4', 'Nf6', 'O-O']),
        v('', 1, ['Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3']),
        v('B', 1, ['d6', 'Ke3']),
      ]),
    };
    const problems = validateOpening(broken).join('\n');
    expect(problems).toContain('lance repetido');
    expect(problems).toContain('sem nome');
    expect(problems).toContain('SAN não canônico Bb5+');
    expect(problems).toContain('lance ilegal Ke3');
  });
});
