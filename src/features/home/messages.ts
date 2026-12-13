import { defineMessages } from '../../i18n/index.ts';

export const homeMessages = defineMessages({
  'pt-BR': {
    title: 'Bem-vindo ao Zugzwang',
    intro:
      'Aprenda aberturas e defesas, jogue contra o Stockfish e descubra seus erros mais comuns. Tudo roda no seu navegador.',
    quick: {
      openings: { title: 'Treinar aberturas', text: 'Aprenda linhas e revise com repetição espaçada.' },
      tactics: { title: 'Resolver táticas', text: 'Garfos, cravadas, mates e mais de 700 problemas.' },
      play: { title: 'Jogar', text: 'Enfrente o Stockfish em 8 níveis.' },
      review: { title: 'Revisar partidas', text: 'Importe do Lichess, Chess.com ou PGN.' },
      analysis: { title: 'Tabuleiro de análise', text: 'Explore qualquer posição com o motor.' },
    },
    openings: {
      title: 'Aberturas',
      action: 'Treinar →',
      learned: 'Linhas aprendidas',
      due: 'Para revisar hoje',
      progress: 'Progresso',
      dueText: (n: number) => `Você tem ${n} ${n === 1 ? 'linha' : 'linhas'} para revisar hoje.`,
      noneDue: 'Nenhuma revisão pendente. Que tal aprender uma linha nova?',
    },
    tactics: {
      title: 'Táticas',
      action: 'Resolver →',
      rating: 'Rating',
      streak: 'Sequência',
      accuracy: 'Acertos',
      empty: 'Resolva problemas de partidas reais: garfos, cravadas, mates e mais.',
      summary: (solved: number, played: number, best: number) =>
        `${solved} de ${played} problemas resolvidos · melhor sequência: ${best}.`,
    },
    review: {
      title: 'Desempenho nas partidas',
      action: 'Revisar →',
      reviewed: 'Partidas revisadas',
      accuracy: 'Precisão média',
      blunders: 'Erros graves/partida',
      toDrill: 'Erros para treinar',
      topWeakness: 'Principal ponto fraco:',
      empty: 'Revise suas partidas para descobrir seus pontos fracos.',
      noWeakness: 'Nenhum ponto fraco recorrente encontrado ainda.',
    },
    recent: {
      title: 'Partidas recentes',
      viewAll: (n: number) => `Ver todas (${n})`,
      vs: 'vs',
      win: 'Vitória',
      loss: 'Derrota',
      empty: 'Nenhuma partida salva ainda.',
      playBot: 'Jogar contra o Stockfish',
      import: 'Importar partidas',
    },
    notFound: { title: 'Página não encontrada', back: 'Voltar ao início' },
    data: {
      title: 'Seus dados',
      intro:
        'Seu progresso fica só neste navegador: limpar os dados do navegador apaga tudo. Exporte um backup para guardar ' +
        'ou levar para outro computador.',
      exportBackup: 'Exportar backup',
      exportBackupHint: 'Arquivo .json com aberturas, táticas, partidas e revisões.',
      importBackup: 'Importar backup',
      importBackupHint: 'Substitui os dados deste navegador pelos do arquivo.',
      exportGames: 'Exportar partidas (PGN)',
      exportGamesHint: (n: number) =>
        n === 0 ? 'Nenhuma partida salva ainda.' : `${n} ${n === 1 ? 'partida' : 'partidas'} (Revisão e Jogar) em um arquivo .pgn.`,
      exported: 'Backup exportado.',
      exportedGames: (n: number) => `${n} ${n === 1 ? 'partida exportada' : 'partidas exportadas'}.`,
      confirmImport: (games: number, date: string) =>
        `Substituir todos os dados do Zugzwang neste navegador pelo backup${date ? ` de ${date}` : ''} ` +
        `(${games} ${games === 1 ? 'partida' : 'partidas'})? Os dados atuais serão apagados.`,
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
  },
  en: {
    title: 'Welcome to Zugzwang',
    intro:
      'Learn openings and defenses, play against Stockfish and discover your most common mistakes. Everything runs in your browser.',
    quick: {
      openings: { title: 'Train openings', text: 'Learn lines and review them with spaced repetition.' },
      tactics: { title: 'Solve tactics', text: 'Forks, pins, mates and over 700 puzzles.' },
      play: { title: 'Play', text: 'Face Stockfish at 8 levels.' },
      review: { title: 'Review games', text: 'Import from Lichess, Chess.com or PGN.' },
      analysis: { title: 'Analysis board', text: 'Explore any position with the engine.' },
    },
    openings: {
      title: 'Openings',
      action: 'Train →',
      learned: 'Lines learned',
      due: 'Due today',
      progress: 'Progress',
      dueText: (n) => `You have ${n} ${n === 1 ? 'line' : 'lines'} to review today.`,
      noneDue: 'No reviews pending. How about learning a new line?',
    },
    tactics: {
      title: 'Tactics',
      action: 'Solve →',
      rating: 'Rating',
      streak: 'Streak',
      accuracy: 'Accuracy',
      empty: 'Solve puzzles from real games: forks, pins, mates and more.',
      summary: (solved, played, best) => `${solved} of ${played} puzzles solved · best streak: ${best}.`,
    },
    review: {
      title: 'Game performance',
      action: 'Review →',
      reviewed: 'Games reviewed',
      accuracy: 'Average accuracy',
      blunders: 'Blunders/game',
      toDrill: 'Mistakes to drill',
      topWeakness: 'Main weakness:',
      empty: 'Review your games to discover your weaknesses.',
      noWeakness: 'No recurring weakness found yet.',
    },
    recent: {
      title: 'Recent games',
      viewAll: (n) => `View all (${n})`,
      vs: 'vs',
      win: 'Win',
      loss: 'Loss',
      empty: 'No saved games yet.',
      playBot: 'Play against Stockfish',
      import: 'Import games',
    },
    notFound: { title: 'Page not found', back: 'Back to home' },
    data: {
      title: 'Your data',
      intro:
        'Your progress lives only in this browser: clearing the browser data erases it. Export a backup to keep it safe ' +
        'or move it to another computer.',
      exportBackup: 'Export backup',
      exportBackupHint: 'A .json file with your openings, tactics, games and reviews.',
      importBackup: 'Import backup',
      importBackupHint: 'Replaces the data in this browser with the file’s.',
      exportGames: 'Export games (PGN)',
      exportGamesHint: (n) => (n === 0 ? 'No saved games yet.' : `${n} ${n === 1 ? 'game' : 'games'} (Review and Play) in one .pgn file.`),
      exported: 'Backup exported.',
      exportedGames: (n) => `${n} ${n === 1 ? 'game' : 'games'} exported.`,
      confirmImport: (games, date) =>
        `Replace all Zugzwang data in this browser with the backup${date ? ` from ${date}` : ''} ` +
        `(${games} ${games === 1 ? 'game' : 'games'})? Your current data will be erased.`,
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
  },
});
