import { useState } from 'react';
import { matchPath, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { LinkTabs, PageHeader } from '../../components/ui.tsx';
import { useMessages } from '../../i18n/index.ts';
import { paths } from '../../lib/paths.ts';
import DrillsView from './DrillsView.tsx';
import GameReviewView from './GameReviewView.tsx';
import GamesView from './GamesView.tsx';
import ImportView from './ImportView.tsx';
import InsightsView from './InsightsView.tsx';
import { DRILLS, GAMES, IMPORT, INSIGHTS, PAGE } from './messages.ts';

/** Mounted at /review/* — game import, Stockfish game review, insights and drills. */
export default function ReviewPage() {
  return (
    <Routes>
      <Route path="game/:id" element={<GameReviewView />} />
      <Route element={<GamesLayout />}>
        <Route index element={<GamesView />} />
        <Route path="import" element={<ImportView />} />
        <Route path="mistakes" element={<InsightsView />} />
        <Route path="train" element={<DrillsView />} />
      </Route>
      <Route path="*" element={<Navigate to={paths.review()} replace />} />
    </Routes>
  );
}

/**
 * One header and the link tabs over the four games views. It stays mounted while the tab
 * changes, so the clicked tab keeps focus; each view puts its action in the header's slot
 * through HeaderActions.
 */
function GamesLayout() {
  const t = useMessages(PAGE);
  // The browser tab names the open tab, as each view's own header did.
  const games = useMessages(GAMES);
  const imports = useMessages(IMPORT);
  const insights = useMessages(INSIGHTS);
  const drills = useMessages(DRILLS);
  const { pathname } = useLocation();
  // The slot only exists after the first commit, so it is kept in state for the views' portals.
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const tabs = [
    { to: paths.review(), label: t.tabGames, end: true, title: games.title },
    { to: paths.reviewImport(), label: t.tabImport, end: false, title: imports.title },
    { to: paths.reviewMistakes(), label: t.tabInsights, end: false, title: insights.title },
    { to: paths.reviewTrain(), label: t.tabDrills, end: false, title: drills.title },
  ];
  const current = tabs.find((tab) => matchPath({ path: tab.to, end: tab.end }, pathname));
  return (
    <>
      <PageHeader
        title={t.nav}
        documentTitle={current?.title}
        inlineActions
        actions={<div ref={setSlot} className="contents" />}
      />
      <LinkTabs aria-label={t.nav} items={tabs} className="mb-6" />
      <Outlet context={slot} />
    </>
  );
}
