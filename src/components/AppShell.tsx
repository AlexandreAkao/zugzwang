import { NavLink, Outlet } from 'react-router-dom';

const NAV = [
  { to: '/', label: 'Início', end: true },
  { to: '/aberturas', label: 'Aberturas', end: false },
  { to: '/taticas', label: 'Táticas', end: false },
  { to: '/jogar', label: 'Jogar', end: false },
  { to: '/analise', label: 'Análise', end: false },
  { to: '/revisao', label: 'Revisão', end: false },
];

export function AppShell() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
          <NavLink to="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent-500 text-lg text-zinc-950">♞</span>
            <span className="hidden sm:inline">Zugzwang</span>
          </NavLink>
          <nav className="-mx-2 flex min-w-0 flex-1 gap-1 overflow-x-auto" aria-label="Navegação principal">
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
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <footer className="border-t border-zinc-900 py-4 text-center text-xs text-zinc-600">
        Zugzwang · seus dados ficam apenas neste navegador · motor Stockfish (GPLv3)
      </footer>
    </div>
  );
}
