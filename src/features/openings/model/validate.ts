import { Chess } from 'chess.js';
import { getLines, isUserPly, startFenOf } from './lines.ts';
import type { LocalizedText, MoveNode, Opening } from './types.ts';

export const MIN_LINE_PLIES = 8;
export const MAX_LINE_PLIES = 16;

/** True when both languages of a localized text are non-empty. */
export function isBilingual(text: LocalizedText | undefined): boolean {
  return Boolean(text?.['pt-BR']?.trim() && text?.en?.trim());
}

/** Structural and legality problems in an opening tree (empty when valid). */
export function validateOpening(opening: Opening): string[] {
  const problems: string[] = [];
  const where = (sans: readonly string[]) => `${opening.id} @ ${sans.join(' ') || '(início)'}`;

  const walk = (siblings: MoveNode[], sans: string[], fen: string) => {
    const ply = sans.length;
    const userTurn = isUserPly(opening, ply);
    const seen = new Set<string>();
    for (const node of siblings) {
      if (seen.has(node.san)) problems.push(`${where(sans)}: lance repetido entre irmãos (${node.san})`);
      seen.add(node.san);
    }
    if (userTurn && siblings.length > 1) {
      problems.push(`${where(sans)}: o usuário precisa de um único lance de repertório (tem ${siblings.length})`);
    }
    if (!userTurn && siblings.length > 1) {
      for (const node of siblings) {
        if (!isBilingual(node.name)) problems.push(`${where(sans)}: alternativa ${node.san} do oponente sem nome`);
      }
    }
    for (const node of siblings) {
      if (node.comment && !isBilingual(node.comment)) problems.push(`${where(sans)}: comentário de ${node.san} sem pt-BR e en`);
      if (node.name && !isBilingual(node.name)) problems.push(`${where(sans)}: nome da variação ${node.san} sem pt-BR e en`);
      if (userTurn && node.name) problems.push(`${where(sans)}: lance do usuário ${node.san} não deve ter nome de variação`);
      const chess = new Chess(fen);
      let played: string;
      let after: string;
      try {
        const move = chess.move(node.san);
        played = move.san;
        after = move.after;
      } catch {
        problems.push(`${where(sans)}: lance ilegal ${node.san}`);
        continue;
      }
      if (played !== node.san) problems.push(`${where(sans)}: SAN não canônico ${node.san} (esperado ${played})`);
      walk(node.children, [...sans, node.san], after);
    }
  };
  walk(opening.tree, [], startFenOf(opening));

  const texts: [string, LocalizedText][] = [
    ['nome', opening.name],
    ['descrição', opening.description],
    ...opening.ideas.map((idea, i): [string, LocalizedText] => [`ideia ${i + 1}`, idea]),
    ...opening.traps.flatMap((trap, i): [string, LocalizedText][] => [
      [`armadilha ${i + 1} (nome)`, trap.name],
      [`armadilha ${i + 1} (descrição)`, trap.description],
    ]),
  ];
  for (const [field, text] of texts) {
    if (!isBilingual(text)) problems.push(`${opening.id}: ${field} sem pt-BR e en`);
  }

  for (const l of getLines(opening)) {
    if (l.sans.length < MIN_LINE_PLIES || l.sans.length > MAX_LINE_PLIES) {
      problems.push(`${l.id}: linha com ${l.sans.length} meios-lances (esperado ${MIN_LINE_PLIES}–${MAX_LINE_PLIES})`);
    }
    if (!isUserPly(opening, l.sans.length - 1)) problems.push(`${l.id}: a linha deve terminar com um lance do usuário`);
  }

  opening.traps.forEach((trap) => {
    if (!trap.moves) return;
    const chess = new Chess(startFenOf(opening));
    for (const san of trap.moves) {
      try {
        const move = chess.move(san);
        if (move.san !== san) problems.push(`${opening.id} armadilha "${trap.name['pt-BR']}": SAN não canônico ${san} (esperado ${move.san})`);
      } catch {
        problems.push(`${opening.id} armadilha "${trap.name['pt-BR']}": lance ilegal ${san}`);
        return;
      }
    }
  });
  return problems;
}
