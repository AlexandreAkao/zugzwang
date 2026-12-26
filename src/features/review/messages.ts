import { defineMessages } from '../../i18n/index.ts';
import type { PieceKind } from './types';

/**
 * Strings of the /review feature (pt-BR original + en). Domain labels
 * (classifications, phases, motifs, pieces, colors) live in `labels.ts`.
 */

const s = (n: number) => (n === 1 ? '' : 's');

// ---------------------------------------------------------------- explanations

const PT_PIECE: Record<PieceKind, string> = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' };
/** Article for each pt-BR piece name ("o cavalo", "a dama"); also the hanging-piece agreement ("pendurado/a"). */
const PT_ARTICLE: Record<PieceKind, string> = { p: 'o', n: 'o', b: 'o', r: 'a', q: 'a', k: 'o' };
const EN_PIECE: Record<PieceKind, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

const ptPawns = (n: number) => (n === 1 ? '1 peão de material' : `${n} peões de material`);
const enPawns = (n: number) => (n === 1 ? '1 pawn' : `${n} pawns`);

/** One sentence per explanation reason code (see `Reason` in `types.ts`). */
export const EXPLAIN = defineMessages({
  'pt-BR': {
    allowedMate: (n: number) => (n <= 1 ? 'Permitiu mate em 1 lance.' : `Permitiu um mate forçado em ${n} lances.`),
    missedMate: (n: number, san: string | null) =>
      n === 1 ? `Não viu o mate em 1${san ? ` (${san})` : ''}.` : `Não viu o mate em ${n}${san ? ` começando com ${san}` : ''}.`,
    hangingPiece: (piece: PieceKind, square: string) =>
      `Deixou ${PT_ARTICLE[piece]} ${PT_PIECE[piece]} pendurad${PT_ARTICLE[piece]} em ${square}.`,
    badTrade: (san: string, pawns: number) => `Troca ruim: ${san} acaba perdendo material (${ptPawns(pawns)}).`,
    materialLoss: (pawns: number) => `Perdeu material (${ptPawns(pawns)}) após a melhor resposta do adversário.`,
    missedTactic: (san: string | null, pawns: number) =>
      `Não viu a tática: ${san ?? 'o melhor lance'} ganhava material (${ptPawns(pawns)}).`,
    lostAdvantage: (worse: boolean): string => (worse ? 'Jogou fora uma posição melhor e ficou pior.' : 'Perdeu a vantagem que tinha.'),
    equalToLost: 'A posição equilibrada ficou perdida.',
    bestWas: (san: string) => `O melhor era ${san}.`,
  },
  en: {
    allowedMate: (n: number) => (n <= 1 ? 'Allowed mate in 1.' : `Allowed a forced mate in ${n} moves.`),
    missedMate: (n: number, san: string | null) =>
      n === 1 ? `Missed mate in 1${san ? ` (${san})` : ''}.` : `Missed mate in ${n}${san ? ` starting with ${san}` : ''}.`,
    hangingPiece: (piece: PieceKind, square: string) => `Left the ${EN_PIECE[piece]} hanging on ${square}.`,
    badTrade: (san: string, pawns: number) => `Bad trade: ${san} ends up losing material (${enPawns(pawns)}).`,
    materialLoss: (pawns: number) => `Lost material (${enPawns(pawns)}) after the opponent’s best reply.`,
    missedTactic: (san: string | null, pawns: number) =>
      `Missed a tactic: ${san ?? 'the best move'} won material (${enPawns(pawns)}).`,
    lostAdvantage: (worse: boolean): string => (worse ? 'Threw away a better position and ended up worse.' : 'Lost the advantage.'),
    equalToLost: 'A balanced position became lost.',
    bestWas: (san: string) => `The best move was ${san}.`,
  },
});

// ---------------------------------------------------------------- insights (logic)

export const INSIGHT_TEXT = defineMessages({
  'pt-BR': {
    unknownOpening: 'Abertura desconhecida',
    /** "com a Defesa Siciliana" / "com o Gambito da Dama". */
    withOpening: (name: string) => `com ${/^(Defesa|Abertura)\b/i.test(name) ? 'a' : 'o'} ${name}`,
  },
  en: {
    unknownOpening: 'Unknown opening',
    withOpening: (name: string) => `with the ${name}`,
  },
});

// ---------------------------------------------------------------- errors raised in logic

export const ERRORS = defineMessages({
  'pt-BR': {
    pgnInvalidMove: (move: string) => `Lance inválido no PGN: ${move}`,
    pgnInvalid: 'PGN inválido ou mal formatado',
    gameError: (n: number, message: string) => `Partida ${n}: ${message}`,
    noMoves: 'nenhum lance encontrado',
    defaultWhite: 'Brancas',
    defaultBlack: 'Pretas',
    userNotFound: (site: string) => `Usuário não encontrado no ${site}.`,
    rateLimited: (site: string) => `O ${site} limitou as requisições. Tente novamente em um minuto.`,
    httpError: (site: string, status: number) => `Erro ao consultar o ${site} (HTTP ${status}).`,
    connectFailed: (site: string) =>
      `Não foi possível conectar ao ${site}. Verifique sua conexão ou tente mais tarde — ` +
      'como alternativa, baixe o PGN das suas partidas no site e cole aqui.',
    invalidUsername: 'Nome de usuário inválido.',
    unexpectedChessCom: 'Resposta inesperada do Chess.com.',
    anonymous: 'Anônimo',
    analysisCancelled: 'Análise cancelada',
    analysisMismatch: (positions: number, expected: number) =>
      `Análise incompatível com a partida (${positions} posições para ${expected}).`,
  },
  en: {
    pgnInvalidMove: (move: string) => `Invalid move in PGN: ${move}`,
    pgnInvalid: 'Invalid or malformed PGN',
    gameError: (n: number, message: string) => `Game ${n}: ${message}`,
    noMoves: 'no moves found',
    defaultWhite: 'White',
    defaultBlack: 'Black',
    userNotFound: (site: string) => `User not found on ${site}.`,
    rateLimited: (site: string) => `${site} is rate-limiting requests. Try again in a minute.`,
    httpError: (site: string, status: number) => `Error querying ${site} (HTTP ${status}).`,
    connectFailed: (site: string) =>
      `Could not connect to ${site}. Check your connection or try again later — ` +
      'alternatively, download the PGN of your games from the site and paste it here.',
    invalidUsername: 'Invalid username.',
    unexpectedChessCom: 'Unexpected response from Chess.com.',
    anonymous: 'Anonymous',
    analysisCancelled: 'Analysis cancelled',
    analysisMismatch: (positions: number, expected: number) =>
      `Analysis doesn’t match the game (${positions} positions for ${expected}).`,
  },
});

// ---------------------------------------------------------------- shared UI

export const COMMON = defineMessages({
  'pt-BR': {
    importGames: 'Importar partidas',
    myGames: 'Minhas partidas',
    review: 'Revisar',
    viewInGame: 'Ver na partida',
    analyzeOnBoard: 'Analisar no tabuleiro',
    usernamesPlaceholder: 'ex.: meu_usuario, Meu Nome',
  },
  en: {
    importGames: 'Import games',
    myGames: 'My games',
    review: 'Review',
    viewInGame: 'View in game',
    analyzeOnBoard: 'Analyze on the board',
    usernamesPlaceholder: 'e.g. my_username, My Name',
  },
});

export const PAGE = defineMessages({
  'pt-BR': {
    nav: 'Partidas',
    tabGames: 'Minhas partidas',
    tabImport: 'Importar',
    tabInsights: 'Onde estou errando',
    tabDrills: 'Treinar meus erros',
  },
  en: {
    nav: 'Games',
    tabGames: 'My games',
    tabImport: 'Import',
    tabInsights: 'Where I go wrong',
    tabDrills: 'Train my mistakes',
  },
});

// ---------------------------------------------------------------- games list

export const GAMES = defineMessages({
  'pt-BR': {
    title: 'Minhas partidas',
    subtitle: 'Importe partidas e deixe o Stockfish mostrar onde você está errando.',
    empty: 'Nenhuma partida ainda.',
    emptyHint: 'Cole um PGN ou importe do Lichess ou do Chess.com pelo nome de usuário.',
    playBot: 'Jogar contra o Stockfish',
    filterLabel: 'Filtrar partidas',
    filterAll: (n: number) => `Todas (${n})`,
    filterPending: (n: number) => `Não revisadas (${n})`,
    filterReviewed: (n: number) => `Revisadas (${n})`,
    noneInFilter: 'Nenhuma partida neste filtro.',
    colDate: 'Data',
    colGame: 'Partida',
    colResult: 'Resultado',
    colOpening: 'Abertura',
    colYou: 'Você',
    colStatus: 'Status',
    colActions: 'Ações',
    colSelect: 'Selecionar',
    colorAria: 'Sua cor nesta partida',
    reviewed: 'Revisada',
    blunders: (n: number) => `${n} blunder${s(n)}`,
    notReviewed: 'Não revisada',
    viewReview: 'Ver revisão',
    deleteGame: 'Excluir partida',
    confirmDelete: 'Excluir esta partida e sua análise?',
    deleted: 'Partida excluída.',
    selectAll: 'Selecionar todas',
    selectGame: (white: string, black: string) => `Selecionar ${white} × ${black}`,
    clearSelection: 'Limpar seleção',
    deleteSelected: (n: number) => `Excluir selecionadas (${n})`,
    /** Title and confirm button of both bulk dialogs. */
    deleteCount: (n: number) => (n === 1 ? 'Excluir 1 partida' : `Excluir ${n} partidas`),
    confirmDeleteSelected: (n: number) =>
      n === 1 ? 'Excluir a partida selecionada e sua análise?' : `Excluir as ${n} partidas selecionadas e suas análises?`,
    deleteAll: 'Excluir todas',
    deleteAllTitle: 'Excluir todas as partidas',
    confirmDeleteAll: (n: number) =>
      `${n === 1 ? 'Excluir a única partida e sua análise' : `Excluir todas as ${n} partidas e suas análises`}? Isso não pode ser desfeito.`,
    deletedCount: (n: number) => (n === 1 ? 'Partida excluída.' : `${n} partidas excluídas.`),
    noColor: (n: number) =>
      `${n === 1 ? '1 partida está' : `${n} partidas estão`} sem a sua cor definida — elas não entram em “Onde estou errando”. ` +
      'Informe seus nomes de usuário (separados por vírgula) ou escolha a cor na lista.',
    colorDetected: (n: number) => (n > 0 ? `Cor detectada em ${n} partida${s(n)}.` : 'Nenhuma partida corresponde a esses nomes.'),
    usernamesLabel: 'Seus nomes de usuário',
    detectColor: 'Detectar minha cor',
  },
  en: {
    title: 'My games',
    subtitle: 'Import your games and let Stockfish show you where you go wrong.',
    empty: 'No games yet.',
    emptyHint: 'Paste a PGN or import from Lichess or Chess.com by username.',
    playBot: 'Play against Stockfish',
    filterLabel: 'Filter games',
    filterAll: (n: number) => `All (${n})`,
    filterPending: (n: number) => `Not reviewed (${n})`,
    filterReviewed: (n: number) => `Reviewed (${n})`,
    noneInFilter: 'No games in this filter.',
    colDate: 'Date',
    colGame: 'Game',
    colResult: 'Result',
    colOpening: 'Opening',
    colYou: 'You',
    colStatus: 'Status',
    colActions: 'Actions',
    colSelect: 'Select',
    colorAria: 'Your color in this game',
    reviewed: 'Reviewed',
    blunders: (n: number) => `${n} blunder${s(n)}`,
    notReviewed: 'Not reviewed',
    viewReview: 'View review',
    deleteGame: 'Delete game',
    confirmDelete: 'Delete this game and its analysis?',
    deleted: 'Game deleted.',
    selectAll: 'Select all',
    selectGame: (white: string, black: string) => `Select ${white} × ${black}`,
    clearSelection: 'Clear selection',
    deleteSelected: (n: number) => `Delete selected (${n})`,
    deleteCount: (n: number) => (n === 1 ? 'Delete 1 game' : `Delete ${n} games`),
    confirmDeleteSelected: (n: number) =>
      n === 1 ? 'Delete the selected game and its analysis?' : `Delete the ${n} selected games and their analyses?`,
    deleteAll: 'Delete all',
    deleteAllTitle: 'Delete all games',
    confirmDeleteAll: (n: number) =>
      `${n === 1 ? 'Delete the only game and its analysis' : `Delete all ${n} games and their analyses`}? This cannot be undone.`,
    deletedCount: (n: number) => (n === 1 ? 'Game deleted.' : `${n} games deleted.`),
    noColor: (n: number) =>
      `${n === 1 ? '1 game has' : `${n} games have`} no color set for you — ${n === 1 ? 'it is' : 'they are'} left out of “Where I go wrong”. ` +
      'Enter your usernames (comma-separated) or pick the color in the list.',
    colorDetected: (n: number) => (n > 0 ? `Color detected in ${n} game${s(n)}.` : 'No games match those names.'),
    usernamesLabel: 'Your usernames',
    detectColor: 'Detect my color',
  },
});

// ---------------------------------------------------------------- import

export const IMPORT = defineMessages({
  'pt-BR': {
    title: 'Importar partidas',
    subtitle: 'Suas partidas ficam salvas apenas neste navegador. Depois, abra cada uma para a revisão com o Stockfish.',
    usernamesTitle: 'Seus nomes de usuário',
    usernamesHelp:
      'Usados para descobrir com que cor você jogou cada partida (separe por vírgula). Os usuários do Lichess e do Chess.com ' +
      'abaixo são adicionados automaticamente.',
    example: (u: string) => `ex.: ${u}`,
    pasteTitle: 'Colar PGN',
    pgnPlaceholder: '[White "Você"]\n[Black "Adversário"]\n\n1. e4 e5 2. Nf3 Nc6 …\n\n(uma ou várias partidas)',
    pgnAria: 'Texto do PGN',
    openFile: 'Abrir arquivo .pgn',
    fileAria: 'Arquivo PGN',
    noGamesInText: 'Nenhuma partida encontrada no texto.',
    importPgn: 'Importar PGN',
    noGamesFor: (user: string, site: string) => `Nenhuma partida encontrada para ${user} no ${site}.`,
    usernameOn: (site: string) => `Nome de usuário no ${site}`,
    recentGames: 'Partidas recentes',
    fetching: 'Buscando…',
    importFrom: (site: string) => `Importar do ${site}`,
    publicApi: (site: string) => `Usa a API pública do ${site}; apenas partidas de xadrez padrão.`,
    resultTitle: (source: string) => `Resultado — ${source}`,
    failed: (n: number) => `Não foi possível salvar ${n} partida${s(n)} neste navegador.`,
    added: (n: number) => (n === 0 ? 'Nenhuma partida nova.' : `${n} partida${s(n)} importada${s(n)}.`),
    duplicates: (n: number) => ` ${n} já estava${n > 1 ? 'm' : ''} salva${s(n)}.`,
    someNoColor:
      'Algumas partidas ficaram sem a sua cor — informe seu nome de usuário acima ou escolha a cor em “Minhas partidas”.',
  },
  en: {
    title: 'Import games',
    subtitle: 'Your games are saved only in this browser. Then open each one for a Stockfish review.',
    usernamesTitle: 'Your usernames',
    usernamesHelp:
      'Used to find out which color you played in each game (comma-separated). The Lichess and Chess.com usernames ' +
      'below are added automatically.',
    example: (u: string) => `e.g. ${u}`,
    pasteTitle: 'Paste PGN',
    pgnPlaceholder: '[White "You"]\n[Black "Opponent"]\n\n1. e4 e5 2. Nf3 Nc6 …\n\n(one or more games)',
    pgnAria: 'PGN text',
    openFile: 'Open .pgn file',
    fileAria: 'PGN file',
    noGamesInText: 'No games found in the text.',
    importPgn: 'Import PGN',
    noGamesFor: (user: string, site: string) => `No games found for ${user} on ${site}.`,
    usernameOn: (site: string) => `${site} username`,
    recentGames: 'Recent games',
    fetching: 'Fetching…',
    importFrom: (site: string) => `Import from ${site}`,
    publicApi: (site: string) => `Uses the public ${site} API; standard chess games only.`,
    resultTitle: (source: string) => `Result — ${source}`,
    failed: (n: number) => `Could not save ${n} game${s(n)} in this browser.`,
    added: (n: number) => (n === 0 ? 'No new games.' : `${n} game${s(n)} imported.`),
    duplicates: (n: number) => ` ${n} ${n > 1 ? 'were' : 'was'} already saved.`,
    someNoColor: 'Some games have no color set for you — enter your username above or pick the color in “My games”.',
  },
});

// ---------------------------------------------------------------- game review

export const GAME = defineMessages({
  'pt-BR': {
    notFound: 'Partida não encontrada.',
    notFoundHelp: 'Ela pode ter sido excluída ou estar salva em outro navegador.',
    pgnUnreadable: 'Não foi possível ler o PGN desta partida.',
    pgnUnreadableHelp: 'Exclua a partida em Minhas partidas e importe o PGN de novo.',
    youPlayed: (color: string) => `você jogou de ${color}`,
    panel: 'Revisão da partida',
    openInAnalysis: 'Abrir na análise',
    navStart: 'Início',
    navStartTitle: 'Início (Home)',
    navPrev: 'Lance anterior',
    navPrevTitle: 'Anterior (←)',
    navNext: 'Próximo lance',
    navNextTitle: 'Próximo (→)',
    navEnd: 'Fim',
    navEndTitle: 'Fim (End)',
    prevMistake: 'Erro anterior',
    nextMistake: 'Próximo erro',
    flipTitle: 'Girar tabuleiro (F)',
    flip: 'Girar',
    turn: { white: 'Vez das brancas.', black: 'Vez das pretas.' },
    clockUnavailable: 'Tempo restante indisponível',
    graphHelp:
      'Gráfico da chance de vitória das Brancas. Clique para ir ao lance; pontos = lances brilhantes, ótimos, erros, chances perdidas e blunders. Teclas ← → navegam.',
    graphRated: 'Chance de vitória para jogadores deste nível.',
    graphAria: 'Gráfico de avaliação — clique para ir ao lance',
    presetQuick: 'Rápida (profundidade 10)',
    presetBalanced: 'Equilibrada (profundidade 12)',
    presetNormal: 'Normal (profundidade 14)',
    presetDeep: 'Profunda (profundidade 18)',
    preset300: '300 ms por posição',
    preset1000: '1 s por posição',
    analyzing: (done: number, total: number) => `Stockfish analisou ${done} de ${total} posições`,
    preview: 'Prévia da partida. As avaliações podem mudar até a conclusão da análise.',
    updating: 'Exibindo a revisão anterior enquanto o Stockfish reanalisa a partida.',
    pause: 'Pausar',
    paused: 'Análise pausada.',
    resume: 'Retomar análise',
    analysisError: (error: string) => `Erro na análise: ${error}`,
    done: 'Análise do Stockfish concluída.',
    notAnalyzed: 'Esta partida ainda não foi analisada.',
    analysis: 'Análise',
    linesTitle: 'Quantas linhas o motor calcula por posição (usado para aceitar lances alternativos nos exercícios)',
    lines: 'Linhas',
    reanalyze: 'Reanalisar',
    analyze: 'Analisar com Stockfish',
    storageFull:
      'O armazenamento do navegador está cheio: o resumo foi salvo, mas a análise completa precisará ser refeita ao reabrir.',
    summary: 'Resumo',
    summaryPending: 'A precisão e a contagem de lances aparecem quando a análise terminar.',
    accuracy: 'Precisão (fórmula do lichess)',
    ratedClasses: (white: string, black: string, site: string) =>
      `Classes ajustadas ao rating dos jogadores (${white} e ${black}, ${site})`,
    move: 'Lance',
    startPosition: 'Posição inicial. Use → ou clique em um lance para começar.',
    evaluation: (text: string) => `Avaliação: ${text}`,
    waiting: 'Aguardando análise…',
    noAnalysis: 'Sem análise.',
    missedMate: (n: number) => `Lance perdido: mate${n > 0 ? ` em ${n}` : ''}`,
    evalBeforeAfter: 'Avaliação antes → depois',
    winChance: 'Chance de vitória',
    bestLine: 'Melhor linha',
    after: (san: string) => `Depois de ${san}`,
    showBefore: 'Ver posição antes do lance',
    moves: 'Lances',
    legend: 'Legenda das classificações',
    trainTheme: (theme: string) => `Treinar este tema: ${theme}`,
  },
  en: {
    notFound: 'Game not found.',
    notFoundHelp: 'It may have been deleted or saved in another browser.',
    pgnUnreadable: 'Couldn’t read the PGN of this game.',
    pgnUnreadableHelp: 'Delete the game in My games and import its PGN again.',
    youPlayed: (color: string) => `you played ${color}`,
    panel: 'Game review',
    openInAnalysis: 'Open in analysis',
    navStart: 'Start',
    navStartTitle: 'Start (Home)',
    navPrev: 'Previous move',
    navPrevTitle: 'Previous (←)',
    navNext: 'Next move',
    navNextTitle: 'Next (→)',
    navEnd: 'End',
    navEndTitle: 'End (End)',
    prevMistake: 'Previous mistake',
    nextMistake: 'Next mistake',
    flipTitle: 'Flip board (F)',
    flip: 'Flip',
    turn: { white: 'White to move.', black: 'Black to move.' },
    clockUnavailable: 'Remaining time unavailable',
    graphHelp:
      'White’s winning chances over the game. Click to jump to a move; dots = brilliant and great moves, mistakes, misses and blunders. ← → keys navigate.',
    graphRated: 'Winning chances for players of this level.',
    graphAria: 'Evaluation graph — click to jump to a move',
    presetQuick: 'Quick (depth 10)',
    presetBalanced: 'Balanced (depth 12)',
    presetNormal: 'Normal (depth 14)',
    presetDeep: 'Deep (depth 18)',
    preset300: '300 ms per position',
    preset1000: '1 s per position',
    analyzing: (done: number, total: number) => `Stockfish analyzed ${done} of ${total} positions`,
    preview: 'Game preview. Evaluations may change as the analysis finishes.',
    updating: 'Showing the previous review while Stockfish reanalyzes the game.',
    pause: 'Pause',
    paused: 'Analysis paused.',
    resume: 'Resume analysis',
    analysisError: (error: string) => `Analysis error: ${error}`,
    done: 'Stockfish analysis complete.',
    notAnalyzed: 'This game hasn’t been analyzed yet.',
    analysis: 'Analysis',
    linesTitle: 'How many lines the engine calculates per position (used to accept alternative moves in the drills)',
    lines: 'Lines',
    reanalyze: 'Re-analyze',
    analyze: 'Analyze with Stockfish',
    storageFull:
      'Browser storage is full: the summary was saved, but the full analysis will have to be redone when you reopen the game.',
    summary: 'Summary',
    summaryPending: 'Accuracy and move counts appear when the analysis ends.',
    accuracy: 'Accuracy (lichess formula)',
    ratedClasses: (white: string, black: string, site: string) =>
      `Classes adjusted to the players' ratings (${white} and ${black}, ${site})`,
    move: 'Move',
    startPosition: 'Starting position. Press → or click a move to begin.',
    evaluation: (text: string) => `Evaluation: ${text}`,
    waiting: 'Waiting for the analysis…',
    noAnalysis: 'Not analyzed.',
    missedMate: (n: number) => `Missed mate${n > 0 ? ` in ${n}` : ''}`,
    evalBeforeAfter: 'Evaluation before → after',
    winChance: 'Winning chances',
    bestLine: 'Best line',
    after: (san: string) => `After ${san}`,
    showBefore: 'Show position before the move',
    moves: 'Moves',
    legend: 'Classification legend',
    trainTheme: (theme: string) => `Train this theme: ${theme}`,
  },
});

// ---------------------------------------------------------------- insights view

export const INSIGHTS = defineMessages({
  'pt-BR': {
    title: 'Onde estou errando',
    subtitle: 'Estatísticas dos seus lances (apenas a sua cor) em todas as partidas revisadas com o Stockfish.',
    train: (n: number) => `Treinar meus erros (${n})`,
    withoutColor: (n: number) =>
      `${n} partida${n > 1 ? 's revisadas estão' : ' revisada está'} sem a sua cor definida e não ${n > 1 ? 'entram' : 'entra'} nas estatísticas.`,
    setInGames: 'Definir em Minhas partidas',
    none: 'Ainda não há partidas revisadas com a sua cor definida.',
    noneHelp:
      'Importe partidas, abra cada uma em “Minhas partidas” e deixe a análise terminar. Os padrões dos seus erros aparecem aqui.',
    onlyBot: 'Só há partidas revisadas contra o Stockfish.',
    onlyBotHelp: 'Estas estatísticas contam só as partidas contra pessoas. Importe as suas para ver onde você mais erra.',
    againstBot: (n: number) =>
      n === 1
        ? '1 partida contra o Stockfish não entra aqui. Seus erros nela continuam no treino.'
        : `${n} partidas contra o Stockfish não entram aqui. Seus erros nelas continuam no treino.`,
    opponentMistakes: 'Erros do adversário',
    punished: (taken: number, total: number, rate: string | null) => `Você puniu ${taken} de ${total}${rate ? ` (${rate})` : ''}`,
    opponentMistakesNote:
      'Conta os erros, chances perdidas e blunders do adversário que deixaram você em vantagem. Punir é responder sem cometer um deles.',
    letGo: (n: number) => `Deixou passar ${n}`,
    trainN: (n: number) => `Treinar ${n}`,
    topWeakness: 'Seu principal ponto fraco',
    gamesReviewed: 'Partidas revisadas',
    avgAccuracy: 'Precisão média',
    blundersPerGame: 'Blunders/partida',
    mistakesPerGame: 'Erros/partida',
    inaccuracies: 'Imprecisões',
    inYourMoves: (n: string) => `em ${n} lances seus`,
    byPhase: 'Erros por fase da partida',
    noMoves: 'sem lances',
    seriousPer100: (v: string) => `${v} erros graves / 100 lances`,
    nBlunders: (n: number) => `${n} blunder${s(n)}`,
    nMistakes: (n: number) => `${n} erro${s(n)}`,
    nMisses: (n: number) => `${n} ${n === 1 ? 'chance perdida' : 'chances perdidas'}`,
    nInaccuracies: (n: number) => `${n} ${n === 1 ? 'imprecisão' : 'imprecisões'}`,
    nMoves: (n: number) => `${n} lance${s(n)}`,
    phaseHow: 'Como as fases são definidas: ',
    motifs: 'Padrões recorrentes',
    noMotifs: 'Nenhum padrão detectado ainda.',
    motifCount: (count: number, games: number) => `${count}× em ${games} partida${s(games)}`,
    byOpening: 'Por abertura',
    colOpening: 'Abertura',
    colGames: 'Partidas',
    colWdl: 'V/E/D',
    colAccuracy: 'Precisão',
    colSerious: 'Erros graves/part.',
    seriousNote: 'Erros graves por partida: erros, chances perdidas e blunders somados, divididos pelo número de partidas.',
    byPiece: 'Por peça movida',
    noErrors: 'Sem erros registrados.',
    byClass: 'Seus lances por classificação',
    trend: 'Evolução da precisão',
    worst: 'Piores posições — onde você mais perdeu',
    worstNote: 'Ordenadas pela perda objetiva de chance de vitória, a mesma escala para todas as partidas. Em partidas com rating, a classe é a do seu nível.',
    lossAtLevel: (loss: string) => `−${loss} no seu nível`,
    lossObjective: (loss: string) => `−${loss} objetiva`,
    noWorst: 'Nenhum erro grave. Continue assim!',
    youPlayed: 'Você jogou ',
    best: 'Melhor: ',
    analyze: 'Analisar',
    trendNeedTwo: 'Revise pelo menos duas partidas para ver a evolução.',
    trendAria: 'Precisão por partida ao longo do tempo',
    trendPoint: (date: string, opponent: string, accuracy: string) => `${date} vs ${opponent}: ${accuracy}`,
    versus: (opponent: string) => `vs ${opponent}`,
    trendHelp: 'Cada ponto é uma partida (verde = vitória, vermelho = derrota, cinza = empate). Linha laranja: média das últimas 5.',
    course: (name: string) => `Curso: ${name}`,
    courseTitle: 'Abrir o curso desta abertura',
    studyCourse: (name: string) => `Estudar ${name}`,
    trainTheme: (theme: string) => `Treinar: ${theme}`,
    redo: (n: number) => n === 1 ? 'Refazer meu erro deste tipo' : `Refazer meus ${n} erros deste tipo`,
    trainThemeTitle: 'Resolver problemas de tática com este tema',
  },
  en: {
    title: 'Where I go wrong',
    subtitle: 'Stats on your moves (your color only) across all games reviewed with Stockfish.',
    train: (n: number) => `Train my mistakes (${n})`,
    withoutColor: (n: number) =>
      `${n} reviewed game${n > 1 ? 's have' : ' has'} no color set for you and ${n > 1 ? 'are' : 'is'} left out of the stats.`,
    setInGames: 'Set it in My games',
    none: 'No reviewed games with your color set yet.',
    noneHelp:
      'Import games, open each one in “My games” and let the analysis finish. The patterns in your mistakes show up here.',
    onlyBot: 'All your reviewed games are against Stockfish.',
    onlyBotHelp: 'These stats count only games against people. Import yours to see where you go wrong most.',
    againstBot: (n: number) =>
      n === 1
        ? '1 game against Stockfish is left out. Your mistakes in it stay in training.'
        : `${n} games against Stockfish are left out. Your mistakes in them stay in training.`,
    opponentMistakes: 'Your opponents’ mistakes',
    punished: (taken: number, total: number, rate: string | null) => `You punished ${taken} of ${total}${rate ? ` (${rate})` : ''}`,
    opponentMistakesNote:
      'Counts the opponent’s mistakes, misses and blunders that left you ahead. Punishing one means answering without making one yourself.',
    letGo: (n: number) => `You let ${n} go`,
    trainN: (n: number) => `Train ${n}`,
    topWeakness: 'Your biggest weakness',
    gamesReviewed: 'Games reviewed',
    avgAccuracy: 'Average accuracy',
    blundersPerGame: 'Blunders/game',
    mistakesPerGame: 'Mistakes/game',
    inaccuracies: 'Inaccuracies',
    inYourMoves: (n: string) => `in ${n} of your moves`,
    byPhase: 'Mistakes by game phase',
    noMoves: 'no moves',
    seriousPer100: (v: string) => `${v} serious errors / 100 moves`,
    nBlunders: (n: number) => `${n} blunder${s(n)}`,
    nMistakes: (n: number) => `${n} mistake${s(n)}`,
    nMisses: (n: number) => `${n} miss${n === 1 ? '' : 'es'}`,
    nInaccuracies: (n: number) => `${n} ${n === 1 ? 'inaccuracy' : 'inaccuracies'}`,
    nMoves: (n: number) => `${n} move${s(n)}`,
    phaseHow: 'How the phases are defined: ',
    motifs: 'Recurring patterns',
    noMotifs: 'No patterns detected yet.',
    motifCount: (count: number, games: number) => `${count}× in ${games} game${s(games)}`,
    byOpening: 'By opening',
    colOpening: 'Opening',
    colGames: 'Games',
    colWdl: 'W/D/L',
    colAccuracy: 'Accuracy',
    colSerious: 'Serious/game',
    seriousNote: 'Serious errors per game: mistakes, misses and blunders added up, divided by the number of games.',
    byPiece: 'By piece moved',
    noErrors: 'No mistakes recorded.',
    byClass: 'Your moves by classification',
    trend: 'Accuracy over time',
    worst: 'Worst positions — where you lost the most',
    worstNote: 'Sorted by the objective drop in winning chances, the same scale for every game. In rated games, the class is the one at your level.',
    lossAtLevel: (loss: string) => `−${loss} at your level`,
    lossObjective: (loss: string) => `−${loss} objective`,
    noWorst: 'No serious mistakes. Keep it up!',
    youPlayed: 'You played ',
    best: 'Best: ',
    analyze: 'Analyze',
    trendNeedTwo: 'Review at least two games to see your progress.',
    trendAria: 'Accuracy per game over time',
    trendPoint: (date: string, opponent: string, accuracy: string) => `${date} vs ${opponent}: ${accuracy}`,
    versus: (opponent: string) => `vs ${opponent}`,
    trendHelp: 'Each dot is a game (green = win, red = loss, gray = draw). Orange line: average of the last 5.',
    course: (name: string) => `Course: ${name}`,
    courseTitle: 'Open the course for this opening',
    studyCourse: (name: string) => `Study ${name}`,
    trainTheme: (theme: string) => `Train: ${theme}`,
    redo: (n: number) => n === 1 ? 'Redo my mistake of this kind' : `Redo my ${n} mistakes of this kind`,
    trainThemeTitle: 'Solve tactics puzzles with this theme',
  },
});

// ---------------------------------------------------------------- drills

export const DRILLS = defineMessages({
  'pt-BR': {
    title: 'Treinar meus erros',
    subtitle:
      'Exercícios criados a partir dos seus erros, chances perdidas e blunders: encontre o lance que você não viu na partida.',
    dueToday: 'Para hoje',
    solvedNow: 'Resolvidos agora',
    mastered: 'Dominados',
    masteredHint: 'acertados várias vezes seguidas',
    fresh: 'Novos',
    clearFilters: 'Limpar filtros',
    chanceFilter: (kind: string) => `Erros do adversário: ${kind.toLowerCase()}`,
    noMatches: 'Nenhum exercício corresponde aos filtros.',
    freshHint: 'ainda não tentados',
    waiting: (n: number, limit: number) =>
      `Limite diário de ${limit} novos exercícios. ${n === 1 ? 'Ficou' : 'Ficaram'} ${n} exercício${s(n)} novo${s(n)} para os próximos dias.`,
    none: 'Ainda não há exercícios.',
    noneHelp:
      'Cada Erro, Chance perdida ou Blunder seu em uma partida revisada vira um exercício aqui. Revise partidas (com a sua cor definida) para ' +
      'começar.',
    allDone: 'Tudo em dia!',
    noPending: 'Você não tem exercícios pendentes.',
    nextReview: (date: string) => ` Próxima revisão: ${date}.`,
    intervals: (days: string) => ` Os exercícios voltam em intervalos crescentes (${days} dias) conforme você acerta.`,
    fbBest: (san: string) => `Correto! ${san} é o melhor lance.`,
    fbGood: (san: string, best: string) => `Correto! ${san} é tão bom quanto o melhor lance (${best}).`,
    fbAlsoGood: (san: string, best: string) =>
      `Também serve! O Stockfish avalia ${san} praticamente igual ao melhor lance (${best}).`,
    fbTryAnother: 'Tente outro lance.',
    checkingTitle: (san: string) => `Analisando ${san}…`,
    wrongTitle: (san: string) => `${san} não é o melhor lance.`,
    wrongPlayed: 'Foi o lance da partida. Tente outro.',
    wrongNotBest: (loss: string) => `Perde ${loss}% de chance de vitória. Tente outro.`,
    solutionShown: 'Solução exibida.',
    hintText: 'A peça destacada é a que deve se mover.',
    puzzle: 'Problema',
    remaining: (n: number) => `Faltam ${n} exercício${s(n)} nesta sessão.`,
    findBest: 'Encontre o melhor lance',
    toMove: (color: string, move: string) => `${color} jogam — lance ${move}`,
    gameAgainst: (opponent: string) => `Partida contra ${opponent}`,
    evalBefore: 'Avaliação antes do seu erro: ',
    solution: 'Solução: ',
    youPlayed: 'Na partida você jogou ',
    playedDetail: (loss: string) => `−${loss}% de chance de vitória`,
    hint: 'Dica',
    reveal: 'Ver solução',
    next: 'Próximo',
    skip: 'Pular',
  },
  en: {
    title: 'Train my mistakes',
    subtitle: 'Puzzles built from your mistakes, misses and blunders: find the move you missed in the game.',
    dueToday: 'Due today',
    solvedNow: 'Solved this session',
    mastered: 'Mastered',
    masteredHint: 'solved several times in a row',
    fresh: 'New',
    clearFilters: 'Clear filters',
    chanceFilter: (kind: string) => `Opponents’ mistakes: ${kind.toLowerCase()}`,
    noMatches: 'No puzzles match these filters.',
    freshHint: 'not tried yet',
    waiting: (n: number, limit: number) =>
      `Daily limit of ${limit} new puzzles. ${n} new puzzle${s(n)} will be available in the coming days.`,
    none: 'No puzzles yet.',
    noneHelp:
      'Every Mistake, Miss or Blunder of yours in a reviewed game becomes a puzzle here. Review games (with your color set) to ' +
      'get started.',
    allDone: 'All caught up!',
    noPending: 'You have no pending puzzles.',
    nextReview: (date: string) => ` Next review: ${date}.`,
    intervals: (days: string) => ` Puzzles come back at growing intervals (${days} days) as you solve them.`,
    fbBest: (san: string) => `Correct! ${san} is the best move.`,
    fbGood: (san: string, best: string) => `Correct! ${san} is as good as the best move (${best}).`,
    fbAlsoGood: (san: string, best: string) => `That works too! Stockfish rates ${san} about the same as the best move (${best}).`,
    fbTryAnother: 'Try another move.',
    checkingTitle: (san: string) => `Checking ${san}…`,
    wrongTitle: (san: string) => `${san} isn’t the best move.`,
    wrongPlayed: 'That was the move from the game. Try another one.',
    wrongNotBest: (loss: string) => `Loses ${loss}% winning chances. Try another one.`,
    solutionShown: 'Solution shown.',
    hintText: 'The highlighted piece is the one to move.',
    puzzle: 'Puzzle',
    remaining: (n: number) => `${n} puzzle${s(n)} left in this session.`,
    findBest: 'Find the best move',
    toMove: (color: string, move: string) => `${color} to play — move ${move}`,
    gameAgainst: (opponent: string) => `Game against ${opponent}`,
    evalBefore: 'Evaluation before your mistake: ',
    solution: 'Solution: ',
    youPlayed: 'In the game you played ',
    playedDetail: (loss: string) => `−${loss}% winning chances`,
    hint: 'Hint',
    reveal: 'Show solution',
    next: 'Next',
    skip: 'Skip',
  },
});
