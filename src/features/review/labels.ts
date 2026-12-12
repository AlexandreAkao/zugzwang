import type { Motif, MoveClass, Phase, PieceKind } from './types';

export const CLASS_LABEL: Record<MoveClass, string> = {
  best: 'Melhor',
  excellent: 'Excelente',
  good: 'Bom',
  inaccuracy: 'Imprecisão',
  mistake: 'Erro',
  blunder: 'Blunder',
};

export const CLASS_LABEL_PLURAL: Record<MoveClass, string> = {
  best: 'Melhores',
  excellent: 'Excelentes',
  good: 'Bons',
  inaccuracy: 'Imprecisões',
  mistake: 'Erros',
  blunder: 'Blunders',
};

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

export const PHASE_LABEL: Record<Phase, string> = {
  opening: 'Abertura',
  middlegame: 'Meio-jogo',
  endgame: 'Final',
};

/** "na abertura", "no meio-jogo", "no final". */
export const PHASE_IN: Record<Phase, string> = {
  opening: 'na abertura',
  middlegame: 'no meio-jogo',
  endgame: 'no final',
};

export const MOTIF_LABEL: Record<Motif, string> = {
  hanging_piece: 'Pendurou peça',
  material_loss: 'Perdeu material',
  bad_trade: 'Troca ruim',
  missed_mate: 'Não viu mate',
  allowed_mate: 'Permitiu mate',
  lost_advantage: 'Perdeu a vantagem',
  missed_tactic: 'Não viu tática',
};

export const PIECE_LABEL: Record<PieceKind, string> = {
  p: 'Peão',
  n: 'Cavalo',
  b: 'Bispo',
  r: 'Torre',
  q: 'Dama',
  k: 'Rei',
};

export const PIECE_PLURAL: Record<PieceKind, string> = {
  p: 'Peões',
  n: 'Cavalos',
  b: 'Bispos',
  r: 'Torres',
  q: 'Dama',
  k: 'Rei',
};

export const PHASE_HEURISTIC_TEXT =
  'Final: restam no máximo 6 peças (damas, torres, bispos e cavalos somados). ' +
  'Meio-jogo: a partir da primeira posição com no máximo 10 dessas peças, ou com a primeira fileira de um lado esvaziada ' +
  '(menos de 4 peças próprias — peças desenvolvidas/roque feito), ou a partir do lance 13. Antes disso: abertura.';
