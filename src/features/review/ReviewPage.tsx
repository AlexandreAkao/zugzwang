import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { paths } from '../../lib/paths.ts';
import DrillsView from './DrillsView.tsx';
import GameReviewView from './GameReviewView.tsx';
import GamesView from './GamesView.tsx';
import ImportView from './ImportView.tsx';
import InsightsView from './InsightsView.tsx';
import { PAGE } from './messages.ts';

/** Mounted at /review/* — game import, Stockfish game review, insights and drills. */
export default function ReviewPage() {
  const t = useMessages(PAGE);
  const tabs = [
    { to: paths.review(), label: t.tabGames, end: true },
    { to: paths.reviewImport(), label: t.tabImport, end: false },
    { to: paths.reviewMistakes(), label: t.tabInsights, end: false },
    { to: paths.reviewTrain(), label: t.tabDrills, end: false },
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
        <Route path="import" element={<ImportView />} />
        <Route path="game/:id" element={<GameReviewView />} />
        <Route path="mistakes" element={<InsightsView />} />
        <Route path="train" element={<DrillsView />} />
        <Route path="*" element={<Navigate to={paths.review()} replace />} />
      </Routes>
    </div>
  );
}
