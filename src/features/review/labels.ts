import { defineMessages, msg, type Locale } from '../../i18n/index.ts';
import type { Color, Motif, MoveClass, Phase, PieceKind } from './types';

/** Short glyph shown next to moves. */
export const CLASS_SYMBOL: Record<MoveClass, string> = {
  best: '★',
  excellent: '!',
  good: '✓',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
};

/** Hex colors (also used for board arrows). */
export const CLASS_COLOR: Record<MoveClass, string> = {
  best: '#22c55e',
  excellent: '#4ade80',
  good: '#94a3b8',
  inaccuracy: '#facc15',
  mistake: '#fb923c',
  blunder: '#ef4444',
};

interface LabelSet {
  classLabel: Record<MoveClass, string>;
  classPlural: Record<MoveClass, string>;
  phase: Record<Phase, string>;
  /** "na abertura" / "in the opening". */
  phaseIn: Record<Phase, string>;
  motif: Record<Motif, string>;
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
      best: 'Melhor',
      excellent: 'Excelente',
      good: 'Bom',
      inaccuracy: 'Imprecisão',
      mistake: 'Erro',
      blunder: 'Blunder',
    },
    classPlural: {
      best: 'Melhores',
      excellent: 'Excelentes',
      good: 'Bons',
      inaccuracy: 'Imprecisões',
      mistake: 'Erros',
      blunder: 'Blunders',
    },
    phase: { opening: 'Abertura', middlegame: 'Meio-jogo', endgame: 'Final' },
    phaseIn: { opening: 'na abertura', middlegame: 'no meio-jogo', endgame: 'no final' },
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
      best: 'Best',
      excellent: 'Excellent',
      good: 'Good',
      inaccuracy: 'Inaccuracy',
      mistake: 'Mistake',
      blunder: 'Blunder',
    },
    classPlural: {
      best: 'Best moves',
      excellent: 'Excellent moves',
      good: 'Good moves',
      inaccuracy: 'Inaccuracies',
      mistake: 'Mistakes',
      blunder: 'Blunders',
    },
    phase: { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' },
    phaseIn: { opening: 'in the opening', middlegame: 'in the middlegame', endgame: 'in the endgame' },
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
