import type { MoveNode } from './types.ts';

/** A move, optionally with a pt-BR comment. */
export type Step = string | readonly [san: string, comment: string];

export interface VariationSpec {
  name: string;
  weight: number;
  steps: readonly Step[];
  then: readonly VariationSpec[];
}

function toNode(step: Step): MoveNode {
  if (typeof step === 'string') return { san: step, children: [] };
  return { san: step[0], comment: step[1], children: [] };
}

function chain(steps: readonly Step[], then: readonly VariationSpec[]): MoveNode {
  if (steps.length === 0) throw new Error('A line needs at least one move');
  const nodes = steps.map(toNode);
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].children.push(nodes[i + 1]);
  nodes[nodes.length - 1].children.push(...then.map(buildVariation));
  return nodes[0];
}

function buildVariation(spec: VariationSpec): MoveNode {
  const head = chain(spec.steps, spec.then);
  head.name = spec.name;
  head.weight = spec.weight;
  return head;
}

/** Builds the root of a tree: a straight sequence that may end in named branches. */
export function line(steps: readonly Step[], then: readonly VariationSpec[] = []): MoveNode[] {
  return [chain(steps, then)];
}

/**
 * A named opponent alternative. The first step is the opponent's move that gives
 * the variation its name; following steps alternate user/opponent moves.
 */
export function v(
  name: string,
  weight: number,
  steps: readonly Step[],
  then: readonly VariationSpec[] = [],
): VariationSpec {
  return { name, weight, steps, then };
}
