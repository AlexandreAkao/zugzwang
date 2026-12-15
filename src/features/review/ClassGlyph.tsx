import { BookIcon, ExcellentIcon } from '../../components/ui/icons.ts';
import { CLASS_SYMBOL } from './labels.ts';
import type { MoveClass } from './types.ts';

/**
 * Decorative glyph of a move class: an icon for book and excellent, a short mark for the rest.
 * Sized at 1em in the inherited color; the parent names it when it stands alone.
 */
export function ClassGlyph({ cls }: { cls: MoveClass }) {
  if (cls === 'book' || cls === 'excellent') {
    const Icon = cls === 'book' ? BookIcon : ExcellentIcon;
    return <Icon size="1em" aria-hidden="true" className="inline-block shrink-0 align-[-0.125em]" />;
  }
  return <span aria-hidden="true">{CLASS_SYMBOL[cls]}</span>;
}
