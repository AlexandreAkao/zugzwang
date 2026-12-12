import { LOCALES, setLocale, useLocale, useMessages, type Locale } from '../i18n/index.ts';
import { cn } from '../lib/cn.ts';
import { shellMessages } from './messages.ts';

const SHORT: Record<Locale, string> = { 'pt-BR': 'PT', en: 'EN' };
const NATIVE: Record<Locale, string> = { 'pt-BR': 'Português', en: 'English' };

/** Compact PT | EN toggle. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const m = useMessages(shellMessages);
  return (
    <div
      role="group"
      aria-label={m.language}
      className={cn('flex shrink-0 items-center rounded-lg border border-zinc-800 bg-zinc-900/70 p-0.5 text-xs font-semibold', className)}
    >
      {LOCALES.map((l) => {
        const active = l === locale;
        return (
          <button
            key={l}
            type="button"
            lang={l}
            title={NATIVE[l]}
            aria-label={NATIVE[l]}
            aria-pressed={active}
            onClick={() => setLocale(l)}
            className={cn(
              'rounded-md px-2 py-1 transition-colors',
              active ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100',
            )}
          >
            {SHORT[l]}
          </button>
        );
      })}
    </div>
  );
}
