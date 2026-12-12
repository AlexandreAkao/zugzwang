import { defineMessages } from '../i18n/index.ts';

export const shellMessages = defineMessages({
  'pt-BR': {
    nav: {
      home: 'Início',
      openings: 'Aberturas',
      tactics: 'Táticas',
      play: 'Jogar',
      analysis: 'Análise',
      review: 'Revisão',
    },
    navLabel: 'Navegação principal',
    homeLink: 'Zugzwang — início',
    language: 'Idioma',
    footer: 'Zugzwang · seus dados ficam apenas neste navegador · motor Stockfish (GPLv3)',
    metaDescription:
      'Zugzwang — aprenda aberturas e defesas de xadrez e revise suas partidas com o Stockfish, direto no navegador.',
    loading: 'Carregando',
  },
  en: {
    nav: {
      home: 'Home',
      openings: 'Openings',
      tactics: 'Tactics',
      play: 'Play',
      analysis: 'Analysis',
      review: 'Review',
    },
    navLabel: 'Main navigation',
    homeLink: 'Zugzwang — home',
    language: 'Language',
    footer: 'Zugzwang · your data stays in this browser only · Stockfish engine (GPLv3)',
    metaDescription:
      'Zugzwang — learn chess openings and defenses and review your games with Stockfish, right in your browser.',
    loading: 'Loading',
  },
});

export const boardMessages = defineMessages({
  'pt-BR': {
    promotionDialog: 'Escolha a peça de promoção',
    promoteTo: 'Promover para',
    pieces: { q: 'Dama', r: 'Torre', b: 'Bispo', n: 'Cavalo' },
  },
  en: {
    promotionDialog: 'Choose the promotion piece',
    promoteTo: 'Promote to',
    pieces: { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' },
  },
});

export const evalBarMessages = defineMessages({
  'pt-BR': { label: 'Avaliação', none: 'sem avaliação' },
  en: { label: 'Evaluation', none: 'no evaluation' },
});
