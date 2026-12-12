import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import DrillsView from './DrillsView.tsx';
import GameReviewView from './GameReviewView.tsx';
import GamesView from './GamesView.tsx';
import ImportView from './ImportView.tsx';
import InsightsView from './InsightsView.tsx';
import { PAGE } from './messages.ts';

/** Mounted at /revisao/* — game import, Stockfish game review, insights and drills. */
export default function ReviewPage() {
  const t = useMessages(PAGE);
  const tabs = [
    { to: '/revisao', label: t.tabGames, end: true },
    { to: '/revisao/importar', label: t.tabImport, end: false },
    { to: '/revisao/erros', label: t.tabInsights, end: false },
    { to: '/revisao/treinar', label: t.tabDrills, end: false },
  ];
  return (
    <div>
      <nav className="-mx-1 mb-6 flex gap-1 overflow-x-auto border-b border-zinc-800 pb-2" aria-label={t.nav}>
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cn(
                'whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                isActive ? 'bg-accent-500/15 text-accent-300' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100',
              )
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<GamesView />} />
        <Route path="importar" element={<ImportView />} />
        <Route path="partida/:id" element={<GameReviewView />} />
        <Route path="erros" element={<InsightsView />} />
        <Route path="treinar" element={<DrillsView />} />
        <Route path="*" element={<Navigate to="/revisao" replace />} />
      </Routes>
    </div>
  );
}
