import { defineMessages, msg, type Locale } from '../../i18n/index.ts';
import type { ChanceKind, Color, Motif, MoveClass, Phase, PieceKind } from './types';

/** Text glyph of each class shown next to moves and on the board; book and excellent use icons (ClassGlyph). */
export const CLASS_SYMBOL: Record<Exclude<MoveClass, 'book' | 'excellent'>, string> = {
  brilliant: '!!',
  great: '!',
  best: '★',
  good: '✓',
  inaccuracy: '?!',
  mistake: '?',
  miss: '✗',
  blunder: '??',
  forced: '□',
};

/** Classes whose two-character glyph needs the compact square badge; book and excellent are icons. */
export function hasCompactGlyph(c: MoveClass): boolean {
  return c !== 'book' && c !== 'excellent' && CLASS_SYMBOL[c].length === 2;
}

/** Hex colors (also used for board arrows and badges). */
export const CLASS_COLOR: Record<MoveClass, string> = {
  book: '#a88865',
  brilliant: '#1baca6',
  great: '#5b8bd6',
  best: '#22c55e',
  excellent: '#4ade80',
  good: '#94a3b8',
  inaccuracy: '#facc15',
  mistake: '#fb923c',
  miss: '#f472b6',
  blunder: '#ef4444',
  forced: '#a1a1aa',
};

/** Text color of each class, per theme (CLASS_COLOR is for fills and board drawings). */
export const CLASS_TEXT: Record<MoveClass, string> = {
  book: 'var(--zz-class-book-text)',
  brilliant: 'var(--zz-class-brilliant-text)',
  great: 'var(--zz-class-great-text)',
  best: 'var(--zz-class-best-text)',
  excellent: 'var(--zz-class-excellent-text)',
  good: 'var(--zz-class-good-text)',
  inaccuracy: 'var(--zz-class-inaccuracy-text)',
  mistake: 'var(--zz-class-mistake-text)',
  miss: 'var(--zz-class-miss-text)',
  blunder: 'var(--zz-class-blunder-text)',
  forced: 'var(--zz-class-forced-text)',
};

interface LabelSet {
  classLabel: Record<MoveClass, string>;
  classPlural: Record<MoveClass, string>;
  /** "♘f3 é um lance teórico" / "♘f3 is a book move" (`san` already formatted). */
  classSentence: Record<MoveClass, (san: string) => string>;
  /** One-line meaning of each class (legend tooltips). */
  classHelp: Record<MoveClass, string>;
  /** Note under the legend: classes follow the players' ratings. */
  classNote: string;
  phase: Record<Phase, string>;
  /** "na abertura" / "in the opening". */
  phaseIn: Record<Phase, string>;
  motif: Record<Motif, string>;
  /** What a mistake by the opponent left. */
  chanceKind: Record<ChanceKind, string>;
  piece: Record<PieceKind, string>;
  piecePlural: Record<PieceKind, string>;
  color: Record<Color, string>;
  outcome: Record<'win' | 'draw' | 'loss' | 'unknown', string>;
  phaseHeuristic: string;
}

/** Domain labels shared by the review views and the text generated in logic. */
export const LABELS = defineMessages<LabelSet>({
  'pt-BR': {
    classLabel: {
      book: 'Teórico',
      brilliant: 'Brilhante',
      great: 'Ótimo',
      best: 'Melhor',
      excellent: 'Excelente',
      good: 'Bom',
      inaccuracy: 'Imprecisão',
      mistake: 'Erro',
      miss: 'Perdeu',
      blunder: 'Blunder',
      forced: 'Forçado',
    },
    classPlural: {
      book: 'Lances teóricos',
      brilliant: 'Brilhantes',
      great: 'Ótimos',
      best: 'Melhores',
      excellent: 'Excelentes',
      good: 'Bons',
      inaccuracy: 'Imprecisões',
      mistake: 'Erros',
      miss: 'Chances perdidas',
      blunder: 'Blunders',
      forced: 'Forçados',
    },
    classSentence: {
      book: (san) => `${san} é um lance teórico`,
      brilliant: (san) => `${san} é brilhante!!`,
      great: (san) => `${san} é um ótimo lance!`,
      best: (san) => `${san} é o melhor lance`,
      excellent: (san) => `${san} é excelente`,
      good: (san) => `${san} é um bom lance`,
      inaccuracy: (san) => `${san} é uma imprecisão`,
      mistake: (san) => `${san} é um erro`,
      miss: (san) => `${san} perdeu uma chance`,
      blunder: (san) => `${san} é um blunder`,
      forced: (san) => `${san} era o único lance`,
    },
    classHelp: {
      book: 'Posição conhecida da teoria de aberturas.',
      brilliant: 'Sacrifício de material correto, que o motor aprova.',
      great: 'O único lance bom: as alternativas eram bem piores.',
      best: 'O lance escolhido pelo motor.',
      excellent: 'Quase igual ao melhor (perde menos de 2% de chance de vitória).',
      good: 'Perde de 2% a 5% de chance de vitória.',
      inaccuracy: 'Perde de 5% a 10% de chance de vitória, ou entrega material.',
      mistake: 'Perde de 10% a 15% de chance de vitória, ou entrega uma peça.',
      miss: 'Não aproveitou a chance (em geral um erro do adversário) e a vantagem escapou.',
      blunder: 'Perde 15% ou mais de chance de vitória.',
      forced: 'O único lance legal.',
    },
    classNote:
      'Quando a partida traz o rating dos jogadores, a chance de vitória é a de jogadores daquele nível. Um lance que entrega material é no mínimo Imprecisão. Um lance que permite mate forçado, ou que deixa escapar o próprio mate, é julgado pela regra do mate (Imprecisão, Erro, Perdeu ou Blunder), seja qual for a perda mostrada.',
    phase: { opening: 'Abertura', middlegame: 'Meio-jogo', endgame: 'Final' },
    phaseIn: { opening: 'na abertura', middlegame: 'no meio-jogo', endgame: 'no final' },
    chanceKind: { material: 'Peça ou material', mate: 'Mate', other: 'Outros' },
    motif: {
      hanging_piece: 'Pendurou peça',
      material_loss: 'Perdeu material',
      bad_trade: 'Troca ruim',
      missed_mate: 'Não viu mate',
      allowed_mate: 'Permitiu mate',
      lost_advantage: 'Perdeu a vantagem',
      missed_tactic: 'Não viu tática',
    },
    piece: { p: 'Peão', n: 'Cavalo', b: 'Bispo', r: 'Torre', q: 'Dama', k: 'Rei' },
    piecePlural: { p: 'Peões', n: 'Cavalos', b: 'Bispos', r: 'Torres', q: 'Dama', k: 'Rei' },
    color: { white: 'Brancas', black: 'Pretas' },
    outcome: { win: 'Vitória', draw: 'Empate', loss: 'Derrota', unknown: '' },
    phaseHeuristic:
      'Final: restam no máximo 6 peças (damas, torres, bispos e cavalos somados). ' +
      'Meio-jogo: a partir da primeira posição com no máximo 10 dessas peças, ou com a primeira fileira de um lado esvaziada ' +
      '(menos de 4 peças próprias — peças desenvolvidas/roque feito), ou a partir do lance 13. Antes disso: abertura.',
  },
  en: {
    classLabel: {
      book: 'Book',
      brilliant: 'Brilliant',
      great: 'Great',
      best: 'Best',
      excellent: 'Excellent',
      good: 'Good',
      inaccuracy: 'Inaccuracy',
      mistake: 'Mistake',
      miss: 'Miss',
      blunder: 'Blunder',
      forced: 'Forced',
    },
    classPlural: {
      book: 'Book moves',
      brilliant: 'Brilliant moves',
      great: 'Great moves',
      best: 'Best moves',
      excellent: 'Excellent moves',
      good: 'Good moves',
      inaccuracy: 'Inaccuracies',
      mistake: 'Mistakes',
      miss: 'Misses',
      blunder: 'Blunders',
      forced: 'Forced moves',
    },
    classSentence: {
      book: (san) => `${san} is a book move`,
      brilliant: (san) => `${san} is brilliant!!`,
      great: (san) => `${san} is a great move!`,
      best: (san) => `${san} is the best move`,
      excellent: (san) => `${san} is excellent`,
      good: (san) => `${san} is a good move`,
      inaccuracy: (san) => `${san} is an inaccuracy`,
      mistake: (san) => `${san} is a mistake`,
      miss: (san) => `${san} is a miss`,
      blunder: (san) => `${san} is a blunder`,
      forced: (san) => `${san} was the only move`,
    },
    classHelp: {
      book: 'A known position from opening theory.',
      brilliant: 'A sound material sacrifice the engine approves of.',
      great: 'The only good move: the alternatives were much worse.',
      best: 'The engine’s choice.',
      excellent: 'Almost as good as the best (loses under 2% winning chances).',
      good: 'Loses 2% to 5% winning chances.',
      inaccuracy: 'Loses 5% to 10% winning chances, or gives away material.',
      mistake: 'Loses 10% to 15% winning chances, or gives away a piece.',
      miss: 'Failed to punish (usually an opponent’s error) and let the advantage slip.',
      blunder: 'Loses 15% or more winning chances.',
      forced: 'The only legal move.',
    },
    classNote:
      "When the game has the players' ratings, winning chances are those of players at that level. A move that gives away material is at least an Inaccuracy. A move that allows a forced mate, or lets one's own forced mate slip, is judged by the mate rule (Inaccuracy, Mistake, Miss or Blunder), whatever loss is shown.",
    phase: { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' },
    phaseIn: { opening: 'in the opening', middlegame: 'in the middlegame', endgame: 'in the endgame' },
    chanceKind: { material: 'Piece or material', mate: 'Mate', other: 'Other' },
    motif: {
      hanging_piece: 'Hung a piece',
      material_loss: 'Lost material',
      bad_trade: 'Bad trade',
      missed_mate: 'Missed mate',
      allowed_mate: 'Allowed mate',
      lost_advantage: 'Lost the advantage',
      missed_tactic: 'Missed tactic',
    },
    piece: { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' },
    piecePlural: { p: 'Pawns', n: 'Knights', b: 'Bishops', r: 'Rooks', q: 'Queen', k: 'King' },
    color: { white: 'White', black: 'Black' },
    outcome: { win: 'Win', draw: 'Draw', loss: 'Loss', unknown: '' },
    phaseHeuristic:
      'Endgame: at most 6 pieces left (queens, rooks, bishops and knights combined). ' +
      'Middlegame: from the first position with at most 10 of those pieces, or with one side’s back rank cleared ' +
      '(fewer than 4 of its own pieces — pieces developed/castled), or from move 13 on. Before that: opening.',
  },
});

/** Classification label in `locale` ("Imprecisão" / "Inaccuracy"). */
export function classLabel(c: MoveClass, locale?: Locale): string {
  return msg(LABELS, locale).classLabel[c];
}
