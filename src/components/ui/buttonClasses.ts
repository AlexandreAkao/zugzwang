/** Button class strings, shared by Button, LinkButton, IconButton and controls dressed as buttons. */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link';

export const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-control font-medium transition-colors duration-150 disabled:cursor-not-allowed';

// A button never wraps its label, so a row of actions wraps between buttons instead. The text link is
// the exception: it may carry long text from data and wraps like text. The two live in the variants,
// not in BUTTON_BASE, because `cn` does not merge classes and Tailwind emits `whitespace-normal` before
// `whitespace-nowrap`, so a link given both would still not wrap.
export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'whitespace-nowrap bg-accent text-accent-fg hover:bg-accent-hover hover:text-accent-hover-fg disabled:opacity-50',
  secondary: 'whitespace-nowrap border border-line bg-surface-2 text-fg hover:border-line-strong disabled:opacity-50',
  ghost: 'whitespace-nowrap text-fg-muted hover:bg-surface-2 hover:text-fg disabled:opacity-50',
  danger: 'whitespace-nowrap border border-danger/30 bg-danger-soft text-danger-text hover:bg-danger hover:text-danger-fg disabled:opacity-50',
  link: 'h-auto whitespace-normal px-0 text-accent-text underline-offset-4 hover:underline',
};

/**
 * The classes of a text button: Button, LinkButton, or another element dressed as one. The link
 * variant sizes itself; a fixed height and padding would fight its `h-auto px-0`.
 */
export function buttonClass(variant: ButtonVariant, size: 'sm' | 'md'): string {
  const box = variant === 'link' ? '' : size === 'sm' ? ' h-8 px-3' : ' h-10 px-4';
  return `${BUTTON_BASE} text-sm${box} ${BUTTON_VARIANTS[variant]}`;
}
