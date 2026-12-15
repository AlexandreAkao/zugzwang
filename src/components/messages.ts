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
    documentTitle: (page?: string) => page ? `${page} · Zugzwang` : 'Zugzwang',
    skipToContent: 'Pular para o conteúdo',
    navLabel: 'Navegação principal',
    homeLink: 'Zugzwang — início',
    analysesRemoved: 'Removemos as análises mais antigas para liberar espaço. Suas partidas continuam salvas e podem ser analisadas de novo.',
    storageFull: 'O armazenamento do navegador está cheio ou indisponível. As alterações recentes não estão sendo salvas.',
    routeError: {
      title: 'Não foi possível abrir esta página',
      description: 'Tente recarregar a página. Você também pode exportar uma cópia dos dados salvos neste navegador.',
      reload: 'Recarregar',
      home: 'Voltar ao início',
    },
    language: 'Idioma',
    tabsLabel: 'Seções',
    more: 'Mais',
    moreTitle: 'Mais opções',
    soundOn: 'Som dos lances ativado',
    soundOff: 'Som dos lances desativado',
    theme: { label: 'Tema', system: 'Sistema', light: 'Claro', dark: 'Escuro' },
    data: {
      title: 'Seus dados',
      local: 'Seus dados ficam apenas neste navegador.',
      engine: 'Motor Stockfish, licença GPLv3.',
      intro:
        'Seu progresso fica só neste navegador: limpar os dados do navegador apaga tudo. Exporte um backup para guardar ' +
        'ou levar para outro computador.',
      exportBackup: 'Exportar backup',
      exportBackupHint: 'Arquivo .json com aberturas, táticas, partidas e revisões.',
      importBackup: 'Importar backup',
      importBackupHint: 'Substitui os dados deste navegador pelos do arquivo.',
      exportGames: 'Exportar partidas (PGN)',
      exportGamesHint: (n: number) =>
        n === 0 ? 'Nenhuma partida salva ainda.' : `${n} ${n === 1 ? 'partida' : 'partidas'} (Partidas e Jogar) em um arquivo .pgn.`,
      exported: 'Backup exportado.',
      exportedGames: (n: number) => `${n} ${n === 1 ? 'partida exportada' : 'partidas exportadas'}.`,
      confirmImport: (games: number, date: string) =>
        `Substituir todos os dados do Zugzwang neste navegador pelo backup${date ? ` de ${date}` : ''} ` +
        `(${games} ${games === 1 ? 'partida' : 'partidas'})? Os dados atuais serão apagados.`,
      confirmReplace: 'Substituir',
      importing: 'Importando…',
      errors: {
        invalid_json: 'Este arquivo não é um backup válido: o conteúdo não é JSON.',
        not_zugzwang: 'Este arquivo não é um backup do Zugzwang.',
        unsupported_version: 'Este backup foi feito por uma versão mais nova do Zugzwang e não pode ser importado.',
        invalid_data: 'Este backup está corrompido: os dados não estão no formato esperado.',
        storage: 'Não foi possível gravar o backup (armazenamento do navegador cheio?). Seus dados atuais foram mantidos.',
        read: 'Não foi possível ler o arquivo.',
        export: 'Não foi possível exportar os dados.',
      },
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
    documentTitle: (page?: string) => page ? `${page} · Zugzwang` : 'Zugzwang',
    skipToContent: 'Skip to content',
    navLabel: 'Main navigation',
    homeLink: 'Zugzwang — home',
    analysesRemoved: 'Older analyses were removed to free up space. Your games are still saved and can be analyzed again.',
    storageFull: 'Browser storage is full or unavailable. Recent changes aren’t being saved.',
    routeError: {
      title: 'This page couldn’t load',
      description: 'Try reloading the page. You can also export a copy of the data saved in this browser.',
      reload: 'Reload',
      home: 'Back to home',
    },
    language: 'Language',
    tabsLabel: 'Sections',
    more: 'More',
    moreTitle: 'More options',
    soundOn: 'Move sounds on',
    soundOff: 'Move sounds off',
    theme: { label: 'Theme', system: 'System', light: 'Light', dark: 'Dark' },
    data: {
      title: 'Your data',
      local: 'Your data stays in this browser only.',
      engine: 'Stockfish engine, GPLv3 license.',
      intro:
        'Your progress lives only in this browser: clearing the browser data erases it. Export a backup to keep it safe ' +
        'or move it to another computer.',
      exportBackup: 'Export backup',
      exportBackupHint: 'A .json file with your openings, tactics, games and reviews.',
      importBackup: 'Import backup',
      importBackupHint: 'Replaces the data in this browser with the file’s.',
      exportGames: 'Export games (PGN)',
      exportGamesHint: (n) => (n === 0 ? 'No saved games yet.' : `${n} ${n === 1 ? 'game' : 'games'} (Games and Play) in one .pgn file.`),
      exported: 'Backup exported.',
      exportedGames: (n) => `${n} ${n === 1 ? 'game' : 'games'} exported.`,
      confirmImport: (games, date) =>
        `Replace all Zugzwang data in this browser with the backup${date ? ` from ${date}` : ''} ` +
        `(${games} ${games === 1 ? 'game' : 'games'})? Your current data will be erased.`,
      confirmReplace: 'Replace',
      importing: 'Importing…',
      errors: {
        invalid_json: 'This file is not a valid backup: its content is not JSON.',
        not_zugzwang: 'This file is not a Zugzwang backup.',
        unsupported_version: 'This backup was made by a newer version of Zugzwang and can’t be imported.',
        invalid_data: 'This backup is corrupted: its data is not in the expected format.',
        storage: 'Couldn’t save the backup (is the browser storage full?). Your current data was kept.',
        read: 'Couldn’t read the file.',
        export: 'Couldn’t export the data.',
      },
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
