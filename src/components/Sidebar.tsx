import { NavLink } from 'react-router-dom';
import { useMessages } from '../i18n/index.ts';
import { cn } from '../lib/cn.ts';
import { paths } from '../lib/paths.ts';
import { LanguageSwitcher } from './LanguageSwitcher.tsx';
import { shellMessages } from './messages.ts';
import { NAV_ITEMS } from './nav.ts';
import { SoundToggle } from './SoundToggle.tsx';
import { ThemeSwitcher } from './ThemeSwitcher.tsx';
import { DataIcon, IconButton } from './ui/index.ts';

/** Desktop navigation rail; the mobile counterpart is `MobileBar`. */
export function Sidebar({ onOpenData }: { onOpenData: () => void }) {
  const m = useMessages(shellMessages);
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[72px] flex-col items-center overflow-y-auto border-r border-line bg-surface py-3 lg:flex">
      <NavLink to={paths.home()} aria-label={m.homeLink}>
        <img src="/favicon.svg?v=3" width="36" height="36" alt="" />
      </NavLink>
      <nav aria-label={m.navLabel} className="mt-4 flex w-full flex-1 flex-col gap-1 px-2">
        {NAV_ITEMS.map(({ key, to, end, icon: Icon }) => (
          <NavLink
            key={key}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-1 rounded-control py-2 text-[11px] font-medium',
                isActive ? 'bg-accent-soft text-accent-text' : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
              )
            }
          >
            <Icon size={20} aria-hidden="true" />
            {m.nav[key]}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col items-center gap-2">
        <SoundToggle />
        <ThemeSwitcher variant="cycle" />
        <LanguageSwitcher className="flex-col" />
        <IconButton icon={DataIcon} aria-label={m.data.title} onClick={onOpenData} />
      </div>
    </aside>
  );
}
