/** Text fields and composite widgets with their own arrow, Home and End keys. */
const KEY_OWNERS =
  'input, select, textarea, [contenteditable=""], [contenteditable="true"], dialog, [role="dialog"], [role="tablist"], [role="radiogroup"]';

/** Whether a page-wide key handler should leave the arrows, Home and End to the event's target. */
export function ownsKeys(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return (target instanceof HTMLElement && target.isContentEditable) || target.closest(KEY_OWNERS) !== null;
}
