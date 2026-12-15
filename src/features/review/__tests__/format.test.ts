import { describe, expect, it } from 'vitest';
import { asSentence, fig, figLine, gameTitle, moveLabel, moveNumberLabel, outcomeFor, plural } from '../format';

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
  it('numbers a move by the side that played it', () => {
    expect(moveNumberLabel({ moveNumber: 3, color: 'white' })).toBe('3.');
    expect(moveNumberLabel({ moveNumber: 3, color: 'black' })).toBe('3...');
    expect(moveLabel({ moveNumber: 3, color: 'white' }, 'Nf3')).toBe('3. Nf3');
    expect(moveLabel({ moveNumber: 3, color: 'black' }, fig('Nf6'))).toBe('3... ♘f6');
  });
  it('ends a sentence once', () => {
    expect(asSentence('Nf3 é brilhante!!')).toBe('Nf3 é brilhante!!');
    expect(asSentence('Era o melhor?')).toBe('Era o melhor?');
    expect(asSentence('Fim.')).toBe('Fim.');
    expect(asSentence('Início da partida')).toBe('Início da partida.');
  });
  it('titles a game with its score', () => {
    expect(gameTitle('Alice', 'Bob', '1-0')).toBe('Alice 1-0 Bob');
    expect(gameTitle('Alice', 'Bob', '1/2-1/2')).toBe('Alice ½-½ Bob');
    expect(gameTitle('Ana', 'Bia', '*')).toBe('Ana × Bia');
  });
});
