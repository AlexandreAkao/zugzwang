import { ecoMatches, normalizeSearch } from './format.ts';
import { flattenVariations, getVariationTree } from './lines.ts';
import type { LocalizedText, Opening } from './types.ts';

const both = (text: LocalizedText) => [text['pt-BR'], text.en];

/**
 * Normalized search text of a course in both languages (names, description,
 * variation and trap names), so either language finds it regardless of the UI locale.
 */
export function searchIndex(opening: Opening): string {
  const variations = flattenVariations(getVariationTree(opening)).flatMap(({ node }) => both(node.name));
  const traps = opening.traps.flatMap((trap) => both(trap.name));
  return normalizeSearch([...both(opening.name), opening.eco, ...both(opening.description), ...variations, ...traps].join(' '));
}

/**
 * True when every word of `query` appears in the course's search text or is an
 * ECO code inside its range ("Caro-Kann Advance", "avanço", "B12", "sicilian b90").
 */
export function matchesQuery(opening: Opening, index: string, query: string): boolean {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return words.every((word) => index.includes(word) || ecoMatches(opening.eco, word));
}

/** Courses matching `query` (all of them for an empty query), in catalog order. */
export function searchOpenings(openings: readonly Opening[], query: string): Opening[] {
  return openings.filter((o) => matchesQuery(o, searchIndex(o), query));
}
