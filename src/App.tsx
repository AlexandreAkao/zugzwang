import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.tsx';
import { Spinner } from './components/ui.tsx';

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
        <Route path="aberturas/*" element={<Lazy><OpeningsPage /></Lazy>} />
        <Route path="taticas" element={<Lazy><TacticsPage /></Lazy>} />
        <Route path="jogar" element={<Lazy><PlayPage /></Lazy>} />
        <Route path="analise" element={<Lazy><AnalysisPage /></Lazy>} />
        <Route path="revisao/*" element={<Lazy><ReviewPage /></Lazy>} />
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
