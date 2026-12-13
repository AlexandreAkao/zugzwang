import { describe, expect, it } from 'vitest';
import { setLocale } from '../../../i18n/index.ts';
import { OPENINGS } from '../data/index.ts';
import { searchOpenings } from '../model/search.ts';

const ids = (query: string) => searchOpenings(OPENINGS, query).map((o) => o.id);

describe('bilingual opening search', () => {
  it('returns every course for an empty query', () => {
    expect(ids('  ')).toHaveLength(OPENINGS.length);
  });

  it('finds courses by English names, word by word, in English mode', () => {
    setLocale('en');
    expect(ids('Caro-Kann Advance')).toContain('caro-kann');
    expect(ids('caro-kann advance')).not.toContain('italian');
    expect(ids('Fried Liver')).toEqual(expect.arrayContaining(['italian', 'open-games']));
    expect(ids("King's Indian")).toContain('kings-indian');
    expect(ids('Ruy Lopez')).toContain('ruy-lopez');
  });

  it('finds courses by Portuguese names (accents optional) in pt-BR mode', () => {
    expect(ids('Avanço')).toContain('caro-kann');
    expect(ids('avanco')).toContain('caro-kann');
    expect(ids('Índia do Rei')).toContain('kings-indian');
    expect(ids('Sistema Londres')).toContain('london');
    expect(ids('Armadilha do Elefante')).toEqual(['queens-gambit']);
  });

  it('searches both languages whatever the UI locale', () => {
    setLocale('en');
    expect(ids('Avanço')).toContain('caro-kann');
    setLocale('pt-BR');
    expect(ids('Advance')).toContain('caro-kann');
  });

  it('matches ECO codes inside ranges, also combined with words', () => {
    expect(ids('B12')).toEqual(['e4-repertoire', 'caro-kann']);
    expect(ids('sicilian b90')).toContain('sicilian');
    expect(ids('london b90')).toEqual([]);
    expect(ids('zzz')).toEqual([]);
  });
});
