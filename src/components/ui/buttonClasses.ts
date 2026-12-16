/** Button class strings, shared by Button and IconButton. */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link';

export const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium transition-colors duration-150 disabled:cursor-not-allowed';

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover hover:text-accent-hover-fg disabled:opacity-50',
  secondary: 'border border-line bg-surface-2 text-fg hover:border-line-strong disabled:opacity-50',
  ghost: 'text-fg-muted hover:bg-surface-2 hover:text-fg disabled:opacity-50',
  danger: 'border border-danger/30 bg-danger-soft text-danger-text hover:bg-danger hover:text-danger-fg disabled:opacity-50',
  link: 'h-auto px-0 text-accent-text underline-offset-4 hover:underline',
};
