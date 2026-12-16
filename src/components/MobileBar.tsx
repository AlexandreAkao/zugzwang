import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useMessages } from '../i18n/index.ts';
import { cn } from '../lib/cn.ts';
import { paths } from '../lib/paths.ts';
import { LanguageSwitcher } from './LanguageSwitcher.tsx';
import { shellMessages } from './messages.ts';
import { NAV_ITEMS } from './nav.ts';
import { SoundToggle } from './SoundToggle.tsx';
import { ThemeSwitcher } from './ThemeSwitcher.tsx';
import { AnalysisIcon, Button, DataIcon, Dialog, IconButton, MoreIcon } from './ui/index.ts';

/** The app's name, not translatable copy: the page's own title is the h1 right below the bar. */
const APP_NAME = 'Zugzwang';

/** Mobile navigation: a top bar with the "More" sheet, and the bottom tabs. */
export function MobileBar({ onOpenData }: { onOpenData: () => void }) {
  const m = useMessages(shellMessages);
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  // A route change (a link, or browser Back) closes the sheet.
  const [sheetPath, setSheetPath] = useState(pathname);
  if (sheetPath !== pathname) {
    setSheetPath(pathname);
    setMoreOpen(false);
  }

  function openData() {
    setMoreOpen(false);
    onOpenData();
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex h-[var(--zz-top-bar)] items-center justify-between border-b border-line bg-surface/90 px-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2">
          <img src="/favicon.svg?v=3" width="28" height="28" alt="" />
          <span className="font-semibold">{APP_NAME}</span>
        </div>
        <IconButton icon={MoreIcon} aria-label={m.more} onClick={() => setMoreOpen(true)} />
      </header>

      <Dialog variant="sheet" open={moreOpen} onClose={() => setMoreOpen(false)} title={m.moreTitle}>
        <div className="flex flex-col items-start gap-3">
          <NavLink
            to={paths.analysis()}
            onClick={() => setMoreOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex w-full items-center gap-2 rounded-control px-3 py-2 text-sm font-medium',
                isActive ? 'bg-accent-soft text-accent-text' : 'text-fg hover:bg-surface-2',
              )
            }
          >
            <AnalysisIcon size={20} aria-hidden="true" />
            {m.nav.analysis}
          </NavLink>
          <SoundToggle />
          <ThemeSwitcher variant="segmented" />
          <LanguageSwitcher />
          <Button variant="secondary" icon={DataIcon} onClick={openData}>
            {m.data.title}
          </Button>
          <p className="text-xs text-fg-muted">
            {m.data.local} {m.data.engine}
          </p>
        </div>
      </Dialog>

      <nav
        aria-label={m.tabsLabel}
        className="fixed inset-x-0 bottom-0 z-30 flex min-h-[var(--zz-tab-bar)] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {NAV_ITEMS.filter((item) => item.mobile).map(({ key, to, end, icon: Icon }) => (
          <NavLink
            key={key}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium',
                isActive ? 'text-accent-text' : 'text-fg-muted',
              )
            }
          >
            <Icon size={20} aria-hidden="true" />
            {m.nav[key]}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
