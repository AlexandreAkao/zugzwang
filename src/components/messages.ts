import { defineMessages } from '../i18n/index.ts';

export const shellMessages = defineMessages({
  'pt-BR': {
    nav: {
      home: 'Hoje',
      openings: 'Aberturas',
      tactics: 'Táticas',
      play: 'Jogar',
      analysis: 'Análise',
      review: 'Partidas',
    },
    navLabel: 'Navegação principal',
    homeLink: 'Zugzwang — início',
    storageFull: 'O armazenamento do navegador está cheio ou indisponível. As alterações recentes não estão sendo salvas.',
    routeError: {
      title: 'Não foi possível abrir esta página',
      description: 'Tente recarregar a página. Você também pode exportar uma cópia dos dados salvos neste navegador.',
      reload: 'Recarregar',
      exportBackup: 'Exportar backup',
      exportFailed: 'Não foi possível exportar os dados.',
      home: 'Voltar ao início',
    },
    language: 'Idioma',
    tabsLabel: 'Seções',
    more: 'Mais',
    moreTitle: 'Mais opções',
    theme: { label: 'Tema', system: 'Sistema', light: 'Claro', dark: 'Escuro' },
    data: {
      title: 'Seus dados',
      local: 'Seus dados ficam apenas neste navegador.',
      engine: 'Motor Stockfish, licença GPLv3.',
    },
    metaDescription:
      'Zugzwang — aprenda aberturas e defesas de xadrez e revise suas partidas com o Stockfish, direto no navegador.',
  },
  en: {
    nav: {
      home: 'Today',
      openings: 'Openings',
      tactics: 'Tactics',
      play: 'Play',
      analysis: 'Analysis',
      review: 'Games',
    },
    navLabel: 'Main navigation',
    homeLink: 'Zugzwang — home',
    storageFull: 'Browser storage is full or unavailable. Recent changes aren’t being saved.',
    routeError: {
      title: 'This page couldn’t load',
      description: 'Try reloading the page. You can also export a copy of the data saved in this browser.',
      reload: 'Reload',
      exportBackup: 'Export backup',
      exportFailed: 'Couldn’t export the data.',
      home: 'Back to home',
    },
    language: 'Language',
    tabsLabel: 'Sections',
    more: 'More',
    moreTitle: 'More options',
    theme: { label: 'Theme', system: 'System', light: 'Light', dark: 'Dark' },
    data: {
      title: 'Your data',
      local: 'Your data stays in this browser only.',
      engine: 'Stockfish engine, GPLv3 license.',
    },
    metaDescription:
      'Zugzwang — learn chess openings and defenses and review your games with Stockfish, right in your browser.',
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
