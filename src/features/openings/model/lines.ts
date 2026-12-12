import type { LocalizedText, MoveNode, Opening, OpeningLine, Side } from './types.ts';

export const STANDARD_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function startFenOf(opening: Opening): string {
  return opening.startFen ?? STANDARD_START_FEN;
}

function startInfo(opening: Opening): { turn: Side; fullmove: number } {
  const parts = startFenOf(opening).split(' ');
  return { turn: parts[1] === 'b' ? 'black' : 'white', fullmove: Number(parts[5] ?? '1') || 1 };
}

/** Side that makes the move at 0-based `ply` (ply 0 = first move of the tree). */
export function moverAt(opening: Opening, ply: number): Side {
  const { turn } = startInfo(opening);
  const same = ply % 2 === 0;
  if (turn === 'white') return same ? 'white' : 'black';
  return same ? 'black' : 'white';
}

export function isUserPly(opening: Opening, ply: number): boolean {
  return moverAt(opening, ply) === opening.side;
}

type SanFormatter = (san: string) => string;
const canonical: SanFormatter = (san) => san;

/** Move number label like "3.Bb5" or "3...a6" for the move at `ply` (`fmt` maps the SAN for display). */
export function moveLabel(opening: Opening, ply: number, san: string, fmt: SanFormatter = canonical): string {
  const { turn, fullmove } = startInfo(opening);
  const offset = turn === 'white' ? ply : ply + 1;
  const number = fullmove + Math.floor(offset / 2);
  return moverAt(opening, ply) === 'white' ? `${number}.${fmt(san)}` : `${number}...${fmt(san)}`;
}

/** Formats a SAN sequence as PGN-like text: "1.e4 e5 2.Nf3". */
export function formatMoves(opening: Opening, sans: readonly string[], fromPly = 0, fmt: SanFormatter = canonical): string {
  return sans
    .map((san, i) => {
      const ply = fromPly + i;
      const isWhite = moverAt(opening, ply) === 'white';
      if (isWhite || i === 0) return moveLabel(opening, ply, san, fmt);
      return fmt(san);
    })
    .join(' ');
}

export function lineId(openingId: string, sans: readonly string[]): string {
  return `${openingId}:${sans.join(' ')}`;
}

const MAIN_LINE: LocalizedText = { 'pt-BR': 'Linha principal', en: 'Main line' };

/** Joins variation names into a display name in both languages ("A › B"). */
export function joinNames(names: readonly LocalizedText[]): LocalizedText {
  if (names.length === 0) return MAIN_LINE;
  return { 'pt-BR': names.map((n) => n['pt-BR']).join(' › '), en: names.map((n) => n.en).join(' › ') };
}

const linesCache = new WeakMap<Opening, OpeningLine[]>();

/** Every root-to-leaf line of an opening, in tree order. */
export function getLines(opening: Opening): OpeningLine[] {
  const cached = linesCache.get(opening);
  if (cached) return cached;

  const lines: OpeningLine[] = [];
  const walk = (siblings: MoveNode[], sans: string[], names: LocalizedText[], weight: number) => {
    const total = siblings.reduce((sum, n) => sum + (n.weight ?? 1), 0);
    for (const node of siblings) {
      const share = siblings.length > 1 ? (node.weight ?? 1) / total : 1;
      const nextSans = [...sans, node.san];
      const nextNames = node.name ? [...names, node.name] : names;
      const nextWeight = weight * share;
      if (node.children.length === 0) {
        lines.push({
          id: lineId(opening.id, nextSans),
          openingId: opening.id,
          sans: nextSans,
          names: nextNames,
          name: joinNames(nextNames),
          weight: nextWeight,
        });
      } else {
        walk(node.children, nextSans, nextNames, nextWeight);
      }
    }
  };
  walk(opening.tree, [], [], 1);
  linesCache.set(opening, lines);
  return lines;
}

/** Child moves available after playing `sans` from the start (empty if unknown path). */
export function childrenAt(opening: Opening, sans: readonly string[]): MoveNode[] {
  let siblings = opening.tree;
  for (const san of sans) {
    const node = siblings.find((n) => n.san === san);
    if (!node) return [];
    siblings = node.children;
  }
  return siblings;
}

/** The node reached by playing `sans` (undefined at the root or for unknown paths). */
export function nodeAt(opening: Opening, sans: readonly string[]): MoveNode | undefined {
  if (sans.length === 0) return undefined;
  const parent = childrenAt(opening, sans.slice(0, -1));
  return parent.find((n) => n.san === sans[sans.length - 1]);
}

/** A selectable named opponent variation, nested by where it occurs in the tree. */
export interface VariationNode {
  /** Path (SANs joined by spaces) up to and including the variation's first move. */
  key: string;
  name: LocalizedText;
  /** e.g. "3...Bc5" (canonical SAN). */
  label: string;
  /** Ply index and SAN of the variation's first move. */
  ply: number;
  san: string;
  /** Ids of every line that goes through this variation. */
  lineIds: string[];
  children: VariationNode[];
}

/** Tree of named opponent alternatives, used for selecting what to train. */
export function getVariationTree(opening: Opening): VariationNode[] {
  const roots: VariationNode[] = [];
  const walk = (node: MoveNode, sans: string[], parent: VariationNode | null, ancestors: VariationNode[]) => {
    const path = [...sans, node.san];
    let current = parent;
    let chain = ancestors;
    if (node.name) {
      const variation: VariationNode = {
        key: path.join(' '),
        name: node.name,
        label: moveLabel(opening, path.length - 1, node.san),
        ply: path.length - 1,
        san: node.san,
        lineIds: [],
        children: [],
      };
      (parent ? parent.children : roots).push(variation);
      current = variation;
      chain = [...ancestors, variation];
    }
    if (node.children.length === 0) {
      const id = lineId(opening.id, path);
      for (const v of chain) v.lineIds.push(id);
      return;
    }
    for (const child of node.children) walk(child, path, current, chain);
  };
  for (const root of opening.tree) walk(root, [], null, []);
  return roots;
}

/** Flattens a variation tree depth-first, with nesting depth. */
export function flattenVariations(nodes: readonly VariationNode[], depth = 0): { node: VariationNode; depth: number }[] {
  return nodes.flatMap((node) => [{ node, depth }, ...flattenVariations(node.children, depth + 1)]);
}
