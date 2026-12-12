import { describe, expect, it } from 'vitest';
import { fig, figLine, outcomeFor, plural } from '../format';

describe('display helpers', () => {
  it('renders SAN in figurine notation inside text, leaving words alone', () => {
    expect(fig('O melhor era Nf3.')).toBe('O melhor era ♘f3.');
    expect(fig('Não viu a tática: Qxd5+ ganhava material')).toBe('Não viu a tática: ♕xd5+ ganhava material');
    expect(fig('Troca ruim: Bxf7+ e O-O depois, e8=Q#')).toBe('Troca ruim: ♗xf7+ e O-O depois, e8=♕#');
    expect(fig('Bom lance, Rei e Dama')).toBe('Bom lance, Rei e Dama');
    expect(figLine('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ['Nf3', 'Nf6'])).toBe('1. ♘f3 ♘f6');
  });
  it('outcome and plurals', () => {
    expect(outcomeFor('0-1', 'black')).toBe('win');
    expect(outcomeFor('1-0', null)).toBe('unknown');
    expect(plural(1, 'erro', 'erros')).toBe('1 erro');
    expect(plural(0, 'erro', 'erros')).toBe('0 erros');
  });
});
