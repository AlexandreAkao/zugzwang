import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.tsx';
import { LegacyRedirect } from './components/LegacyRedirect.tsx';
import { Spinner } from './components/ui.tsx';
import { LEGACY_SECTIONS } from './legacyRoutes.ts';

const HomePage = lazy(() => import('./features/home/HomePage.tsx'));
const OpeningsPage = lazy(() => import('./features/openings/OpeningsPage.tsx'));
const TacticsPage = lazy(() => import('./features/tactics/TacticsPage.tsx'));
const PlayPage = lazy(() => import('./features/play/PlayPage.tsx'));
const AnalysisPage = lazy(() => import('./features/analysis/AnalysisPage.tsx'));
const ReviewPage = lazy(() => import('./features/review/ReviewPage.tsx'));
const NotFoundPage = lazy(() => import('./features/home/NotFoundPage.tsx'));

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Lazy><HomePage /></Lazy>} />
        <Route path="openings/*" element={<Lazy><OpeningsPage /></Lazy>} />
        <Route path="tactics" element={<Lazy><TacticsPage /></Lazy>} />
        <Route path="play" element={<Lazy><PlayPage /></Lazy>} />
        <Route path="analysis" element={<Lazy><AnalysisPage /></Lazy>} />
        <Route path="review/*" element={<Lazy><ReviewPage /></Lazy>} />
        {/* Old Portuguese URLs (/aberturas, /taticas, …) redirect to the English ones. */}
        {Object.keys(LEGACY_SECTIONS).map((section) => (
          <Route key={section} path={`${section}/*`} element={<LegacyRedirect />} />
        ))}
        <Route path="*" element={<Lazy><NotFoundPage /></Lazy>} />
      </Route>
    </Routes>
  );
}

function Lazy({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-24">
          <Spinner />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
