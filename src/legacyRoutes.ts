import { currentLineId, currentOpeningId } from './features/openings/legacy.ts';
import { QUERY } from './lib/paths.ts';

/**
 * Old Portuguese URLs → current English ones, so saved bookmarks and shared
 * links keep working. Covers every old section, sub-route, course slug and
 * query parameter (`/aberturas/italiana/treinar?linha=…` →
 * `/openings/italian/train?line=…`, `/taticas?tema=fork` → `/tactics?theme=fork`).
 */

/** Old top-level sections (mounted as redirect routes in `App.tsx`). */
export const LEGACY_SECTIONS: Readonly<Record<string, string>> = {
  aberturas: 'openings',
  taticas: 'tactics',
  jogar: 'play',
  analise: 'analysis',
  revisao: 'review',
};

const OPENING_ACTIONS: Readonly<Record<string, string>> = { estudar: 'study', treinar: 'train' };
const REVIEW_PAGES: Readonly<Record<string, string>> = { importar: 'import', partida: 'game', erros: 'mistakes', treinar: 'train' };

/** Old query parameter names → current ones (values pass through, except line ids). */
const LEGACY_QUERY: Readonly<Record<string, string>> = {
  tema: QUERY.theme,
  lance: QUERY.ply,
  linha: QUERY.line,
  variacao: QUERY.variation,
};

const lookup = (map: Readonly<Record<string, string>>, key: string) => (Object.hasOwn(map, key) ? map[key] : key);

function translateSegments(segments: string[]): string[] {
  const [section, ...rest] = segments;
  const next = lookup(LEGACY_SECTIONS, section);
  if (section === 'aberturas') {
    if (rest[0] === 'revisar') return [next, 'review', ...rest.slice(1)];
    if (rest.length > 0) {
      const [slug, action, ...tail] = rest;
      return [next, currentOpeningId(slug), ...(action === undefined ? [] : [lookup(OPENING_ACTIONS, action)]), ...tail];
    }
  }
  if (section === 'revisao' && rest.length > 0) return [next, lookup(REVIEW_PAGES, rest[0]), ...rest.slice(1)];
  return [next, ...rest];
}

function translateQuery(search: string): string {
  const params = new URLSearchParams(search);
  const out = new URLSearchParams();
  for (const [key, value] of params) {
    const name = lookup(LEGACY_QUERY, key);
    out.append(name, name === QUERY.line ? currentLineId(value) : value);
  }
  const qs = out.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Current URL for an old one, or null when `pathname` is not an old URL.
 * The query string is kept (old parameter names renamed) and so is the hash.
 */
export function legacyRedirect(pathname: string, search = '', hash = ''): string | null {
  const segments = pathname.split('/').filter(Boolean).map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
  if (segments.length === 0 || !Object.hasOwn(LEGACY_SECTIONS, segments[0])) return null;
  const path = `/${translateSegments(segments).map(encodeURIComponent).join('/')}`;
  return `${path}${translateQuery(search)}${hash}`;
}
