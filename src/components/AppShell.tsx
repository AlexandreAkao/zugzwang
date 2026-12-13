import { useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useMessages } from '../i18n/index.ts';
import { paths } from '../lib/paths.ts';
import { LanguageSwitcher } from './LanguageSwitcher.tsx';
import { shellMessages } from './messages.ts';

const NAV = [
  { to: '/', key: 'home', end: true },
  { to: paths.openings(), key: 'openings', end: false },
  { to: paths.tactics(), key: 'tactics', end: false },
  { to: paths.play(), key: 'play', end: false },
  { to: paths.analysis(), key: 'analysis', end: false },
  { to: paths.review(), key: 'review', end: false },
] as const;

export function AppShell() {
  const m = useMessages(shellMessages);

  useEffect(() => {
    document.querySelector('meta[name="description"]')?.setAttribute('content', m.metaDescription);
  }, [m]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:gap-6">
          <NavLink to="/" aria-label={m.homeLink} className="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
            <img src="/favicon.svg?v=2" alt="" width="32" height="32" />
            <span className="hidden sm:inline">Zugzwang</span>
          </NavLink>
          <nav className="-mx-2 flex min-w-0 flex-1 gap-1 overflow-x-auto" aria-label={m.navLabel}>
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                  }`
                }
              >
                {m.nav[item.key]}
              </NavLink>
            ))}
          </nav>
          <LanguageSwitcher />
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <footer className="border-t border-zinc-900 py-4 text-center text-xs text-zinc-600">{m.footer}</footer>
    </div>
  );
}
