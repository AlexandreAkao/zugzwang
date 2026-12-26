/**
 * Every in-app URL, in one place. Old Portuguese URLs (`/aberturas`, `/revisao/partida/…`)
 * are redirected to these by `legacyRoutes.ts`.
 */

function withQuery(path: string, params: Record<string, string | number | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '') query.set(key, String(value));
  }
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Query parameter names. */
export const QUERY = {
  /** Tactics theme filter (`/tactics?theme=fork`). */
  theme: 'theme',
  /** Analysis board position or game. */
  fen: 'fen',
  pgn: 'pgn',
  /** Stored game id of an analysis-board game, so it shows that game's review classes. */
  game: 'game',
  /** Personal drill filters. */
  motif: 'motif',
  phase: 'phase',
  chance: 'chance',
  /** Ply (1-based) to open a reviewed game at. */
  ply: 'ply',
  /** Opening line id to study or train. */
  line: 'line',
  /** Opening variation key to train. */
  variation: 'variation',
} as const;

export const paths = {
  home: () => '/',

  openings: () => '/openings',
  openingsReview: () => '/openings/review',
  opening: (id: string) => `/openings/${encodeURIComponent(id)}`,
  openingStudy: (id: string, line?: string | null) => withQuery(`/openings/${encodeURIComponent(id)}/study`, { [QUERY.line]: line }),
  openingTrain: (id: string, opts: { line?: string | null; variation?: string | null } = {}) =>
    withQuery(`/openings/${encodeURIComponent(id)}/train`, { [QUERY.line]: opts.line, [QUERY.variation]: opts.variation }),

  tactics: (theme?: string | null) => withQuery('/tactics', { [QUERY.theme]: theme }),

  play: () => '/play',

  analysis: (opts: { fen?: string | null; pgn?: string | null; game?: string | null } = {}) =>
    withQuery('/analysis', { [QUERY.fen]: opts.fen, [QUERY.pgn]: opts.pgn, [QUERY.game]: opts.game }),

  review: () => '/review',
  reviewImport: () => '/review/import',
  reviewGame: (id: string, ply?: number | null) => withQuery(`/review/game/${encodeURIComponent(id)}`, { [QUERY.ply]: ply }),
  reviewMistakes: () => '/review/mistakes',
  reviewTrain: (opts: { motif?: string; phase?: string; chance?: string } = {}) =>
    withQuery('/review/train', { [QUERY.motif]: opts.motif, [QUERY.phase]: opts.phase, [QUERY.chance]: opts.chance }),
};
