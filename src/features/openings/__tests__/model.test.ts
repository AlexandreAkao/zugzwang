import { describe, expect, it } from 'vitest';
import { line, t, v } from '../model/build.ts';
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
  name: t('Fixture', 'Fixture'),
  eco: 'C50',
  side: 'white',
  description: t('Uma abertura de teste.', 'A test opening.'),
  ideas: [],
  traps: [],
  tree: line(['e4', 'e5', ['Nf3', 'ataca e5', 'attacks e5']], [
    v(t('Principal', 'Main'), 3, ['Nc6', 'Bc4'], [
      v(t('Giuoco', 'Giuoco'), 1, ['Bc5', 'c3', 'Nf6', 'd3']),
      v(t('Dois Cavalos', 'Two Knights'), 1, ['Nf6', 'd3', 'Bc5', 'c3']),
    ]),
    v(t('Philidor', 'Philidor'), 1, ['d6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nc3']),
  ]),
};

describe('tree builder and lines', () => {
  it('builds the expected lines with names and weights', () => {
    const lines = getLines(fixture);
    expect(lines.map((l) => l.name['pt-BR'])).toEqual(['Principal › Giuoco', 'Principal › Dois Cavalos', 'Philidor']);
    expect(lines.map((l) => l.name.en)).toEqual(['Main › Giuoco', 'Main › Two Knights', 'Philidor']);
    expect(lines[1].names).toEqual([t('Principal', 'Main'), t('Dois Cavalos', 'Two Knights')]);
    expect(lines[0].sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3']);
    expect(lines[0].id).toBe('fx:e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3');
    expect(lines.map((l) => l.weight)).toEqual([0.375, 0.375, 0.25]);
  });

  it('keeps comments on steps', () => {
    expect(nodeAt(fixture, ['e4', 'e5', 'Nf3'])?.comment).toEqual({ 'pt-BR': 'ataca e5', en: 'attacks e5' });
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
    expect(tree.map((n) => [n.label, n.name['pt-BR'], n.lineIds.length])).toEqual([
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
        v(t('A', 'A'), 1, ['Nc6', 'Bb5+', 'a6', 'Ba4', 'Nf6', 'O-O']),
        v(t('', ''), 1, ['Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3']),
        v(t('B', 'B'), 1, ['d6', 'Ke3']),
      ]),
    };
    const problems = validateOpening(broken).join('\n');
    expect(problems).toContain('lance repetido');
    expect(problems).toContain('sem nome');
    expect(problems).toContain('SAN não canônico Bb5+');
    expect(problems).toContain('lance ilegal Ke3');
  });

  it('flags text missing one of the languages', () => {
    const halfTranslated: Opening = {
      ...fixture,
      description: t('Só em português.', ''),
      tree: line(['e4', 'e5', ['Nf3', 'ataca e5', '']], [
        v(t('Principal', ''), 1, ['Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3']),
        v(t('Philidor', 'Philidor'), 1, ['d6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nc3']),
      ]),
    };
    const problems = validateOpening(halfTranslated).join('\n');
    expect(problems).toContain('descrição sem pt-BR e en');
    expect(problems).toContain('comentário de Nf3 sem pt-BR e en');
    expect(problems).toContain('alternativa Nc6 do oponente sem nome');
  });
});
