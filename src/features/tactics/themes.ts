import { tx, type Locale, type LocalizedText } from '../../i18n/index.ts';
import { QUERY, paths } from '../../lib/paths.ts';

/** pt-BR and English names for Lichess puzzle themes (English follows Lichess). */
export const THEME_LABELS: Record<string, LocalizedText> = {
  mate: { 'pt-BR': 'Mate', en: 'Checkmate' },
  mateIn1: { 'pt-BR': 'Mate em 1', en: 'Mate in 1' },
  mateIn2: { 'pt-BR': 'Mate em 2', en: 'Mate in 2' },
  mateIn3: { 'pt-BR': 'Mate em 3', en: 'Mate in 3' },
  mateIn4: { 'pt-BR': 'Mate em 4', en: 'Mate in 4' },
  mateIn5: { 'pt-BR': 'Mate em 5', en: 'Mate in 5' },
  fork: { 'pt-BR': 'Garfo', en: 'Fork' },
  pin: { 'pt-BR': 'Cravada', en: 'Pin' },
  skewer: { 'pt-BR': 'Espeto', en: 'Skewer' },
  discoveredAttack: { 'pt-BR': 'Ataque descoberto', en: 'Discovered attack' },
  discoveredCheck: { 'pt-BR': 'Xeque descoberto', en: 'Discovered check' },
  doubleCheck: { 'pt-BR': 'Xeque duplo', en: 'Double check' },
  hangingPiece: { 'pt-BR': 'Peça pendurada', en: 'Hanging piece' },
  backRankMate: { 'pt-BR': 'Mate no corredor', en: 'Back rank mate' },
  smotheredMate: { 'pt-BR': 'Mate abafado', en: 'Smothered mate' },
  sacrifice: { 'pt-BR': 'Sacrifício', en: 'Sacrifice' },
  deflection: { 'pt-BR': 'Desvio', en: 'Deflection' },
  attraction: { 'pt-BR': 'Atração', en: 'Attraction' },
  clearance: { 'pt-BR': 'Liberação', en: 'Clearance' },
  interference: { 'pt-BR': 'Interferência', en: 'Interference' },
  intermezzo: { 'pt-BR': 'Lance intermediário', en: 'Intermezzo' },
  quietMove: { 'pt-BR': 'Lance silencioso', en: 'Quiet move' },
  trappedPiece: { 'pt-BR': 'Peça presa', en: 'Trapped piece' },
  xRayAttack: { 'pt-BR': 'Raio X', en: 'X-ray attack' },
  capturingDefender: { 'pt-BR': 'Eliminação do defensor', en: 'Capture the defender' },
  zugzwang: { 'pt-BR': 'Zugzwang', en: 'Zugzwang' },
  promotion: { 'pt-BR': 'Promoção', en: 'Promotion' },
  underPromotion: { 'pt-BR': 'Subpromoção', en: 'Underpromotion' },
  advancedPawn: { 'pt-BR': 'Peão avançado', en: 'Advanced pawn' },
  exposedKing: { 'pt-BR': 'Rei exposto', en: 'Exposed king' },
  kingsideAttack: { 'pt-BR': 'Ataque na ala do rei', en: 'Kingside attack' },
  queensideAttack: { 'pt-BR': 'Ataque na ala da dama', en: 'Queenside attack' },
  defensiveMove: { 'pt-BR': 'Lance defensivo', en: 'Defensive move' },
  attackingF2F7: { 'pt-BR': 'Ataque em f2/f7', en: 'Attacking f2/f7' },
  enPassant: { 'pt-BR': 'En passant', en: 'En passant' },
  castling: { 'pt-BR': 'Roque', en: 'Castling' },
  opening: { 'pt-BR': 'Abertura', en: 'Opening' },
  middlegame: { 'pt-BR': 'Meio-jogo', en: 'Middlegame' },
  endgame: { 'pt-BR': 'Final', en: 'Endgame' },
  rookEndgame: { 'pt-BR': 'Final de torres', en: 'Rook endgame' },
  bishopEndgame: { 'pt-BR': 'Final de bispos', en: 'Bishop endgame' },
  pawnEndgame: { 'pt-BR': 'Final de peões', en: 'Pawn endgame' },
  knightEndgame: { 'pt-BR': 'Final de cavalos', en: 'Knight endgame' },
  queenEndgame: { 'pt-BR': 'Final de damas', en: 'Queen endgame' },
  queenRookEndgame: { 'pt-BR': 'Final de dama e torre', en: 'Queen and rook endgame' },
  operaMate: { 'pt-BR': 'Mate da ópera', en: 'Opera mate' },
  pillsburysMate: { 'pt-BR': 'Mate de Pillsbury', en: "Pillsbury's mate" },
  cornerMate: { 'pt-BR': 'Mate no canto', en: 'Corner mate' },
  swallowstailMate: { 'pt-BR': 'Mate rabo de andorinha', en: "Swallow's tail mate" },
  hookMate: { 'pt-BR': 'Mate do gancho', en: 'Hook mate' },
  vukovicMate: { 'pt-BR': 'Mate de Vuković', en: 'Vukovic mate' },
  morphysMate: { 'pt-BR': 'Mate de Morphy', en: "Morphy's mate" },
  arabianMate: { 'pt-BR': 'Mate árabe', en: 'Arabian mate' },
  dovetailMate: { 'pt-BR': 'Mate cauda de andorinha', en: 'Dovetail mate' },
  balestraMate: { 'pt-BR': 'Mate balestra', en: 'Balestra mate' },
  killBoxMate: { 'pt-BR': 'Mate da caixa', en: 'Kill box mate' },
  blindSwineMate: { 'pt-BR': 'Mate dos porcos cegos', en: 'Blind swine mate' },
  triangleMate: { 'pt-BR': 'Mate do triângulo', en: 'Triangle mate' },
  epauletteMate: { 'pt-BR': 'Mate das dragonas', en: 'Epaulette mate' },
  anastasiaMate: { 'pt-BR': 'Mate de Anastasia', en: "Anastasia's mate" },
  bodenMate: { 'pt-BR': 'Mate de Boden', en: "Boden's mate" },
  doubleBishopMate: { 'pt-BR': 'Mate dos dois bispos', en: 'Double bishop mate' },
};

/** Themes offered in the trainer filter, in display order. */
export const FILTER_THEMES = [
  'mateIn1',
  'mateIn2',
  'mateIn3',
  'backRankMate',
  'smotheredMate',
  'fork',
  'pin',
  'skewer',
  'discoveredAttack',
  'doubleCheck',
  'hangingPiece',
  'trappedPiece',
  'sacrifice',
  'deflection',
  'attraction',
  'clearance',
  'interference',
  'intermezzo',
  'quietMove',
  'xRayAttack',
  'capturingDefender',
  'promotion',
  'endgame',
] as const;

/** Theme name in the given (default: current) locale; unknown themes pass through. */
export function themeLabel(theme: string, locale?: Locale): string {
  const label = THEME_LABELS[theme];
  return label ? tx(label, locale) : theme;
}

/** URL search parameter that preselects the theme filter: `/tactics?theme=fork`. */
export const THEME_PARAM = QUERY.theme;

/** Is `theme` one of the themes offered in the trainer filter? */
export function isFilterTheme(theme: string): boolean {
  return (FILTER_THEMES as readonly string[]).includes(theme);
}

/**
 * Theme filter requested by the `?theme=` URL parameter: the theme itself when
 * it is offered in the filter, `'all'` for any other value, and `null` when
 * the parameter is absent (keep the saved filter).
 */
export function themeFromParam(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const theme = value.trim();
  return isFilterTheme(theme) ? theme : 'all';
}

/** Link to the tactics trainer with `theme` preselected. */
export function tacticsThemeUrl(theme: string): string {
  return paths.tactics(theme);
}
