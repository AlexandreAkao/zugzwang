import { describe, expect, it } from 'vitest';
import { getOpening } from '../data/index.ts';
import { flattenVariations, getVariationTree } from '../model/lines.ts';
import { dLabel, dMoves, dSan, dText, dVariationLabel } from '../ui/notation.ts';

describe('figurine display helpers', () => {
  const italiana = getOpening('italiana')!;

  it('formats SAN, labels and move sequences with figurines', () => {
    expect(dSan('Nf3')).toBe('♘f3');
    expect(dSan('O-O')).toBe('O-O');
    expect(dLabel(italiana, 4, 'Bc4')).toBe('3.♗c4');
    expect(dLabel(italiana, 5, 'Nf6')).toBe('3...♘f6');
    expect(dMoves(italiana, ['e4', 'e5', 'Nf3', 'Nc6'])).toBe('1.e4 e5 2.♘f3 ♘c6');
  });

  it('labels variation nodes for display while keeping canonical labels in data', () => {
    const giuoco = flattenVariations(getVariationTree(italiana)).find(({ node }) => node.name['pt-BR'] === 'Giuoco Piano')!.node;
    expect(giuoco.label).toBe('3...Bc5');
    expect(dVariationLabel(italiana, giuoco)).toBe('3...♗c5');
  });

  it('converts SAN embedded in pt-BR text without touching words, pawns or ECO codes', () => {
    expect(dText('Se 4...dxe5 5.Qxd8+ Kxd8 6.Nxe5, as brancas ganham um peão.')).toBe(
      'Se 4...dxe5 5.♕xd8+ ♔xd8 6.♘xe5, as brancas ganham um peão.',
    );
    expect(dText('Rota clássica do cavalo: d2–f1–g3 (Nbd2–f1–g3) e Qb3/Qc1.')).toBe(
      'Rota clássica do cavalo: d2–f1–g3 (♘bd2–f1–g3) e ♕b3/♕c1.',
    );
    expect(dText('7.Ke2 fxg1=N+! e Bxh7+ grego')).toBe('7.♔e2 fxg1=♘+! e ♗xh7+ grego');
    expect(dText('Roque O-O-O, ECO B20–B99, Nível 3, Rei e Bispo.')).toBe('Roque O-O-O, ECO B20–B99, Nível 3, Rei e Bispo.');
    expect(dText(dText('Nf3'))).toBe('♘f3');
  });

  it('picks the requested language of bilingual text', () => {
    const text = { 'pt-BR': 'Ameaça Nxf7.', en: 'Threatens Nxf7.' };
    expect(dText(text)).toBe('Ameaça ♘xf7.');
    expect(dText(text, 'en')).toBe('Threatens ♘xf7.');
  });
});
