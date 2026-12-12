import { Route, Routes } from 'react-router-dom';
import CatalogPage from './ui/CatalogPage.tsx';
import NotFound from './ui/NotFound.tsx';
import OpeningDetailPage from './ui/OpeningDetailPage.tsx';
import ReviewQueuePage from './ui/ReviewQueuePage.tsx';
import StudyPage from './ui/StudyPage.tsx';
import TrainPage from './ui/TrainPage.tsx';

/** Mounted at /aberturas/*. */
export default function OpeningsPage() {
  return (
    <Routes>
      <Route index element={<CatalogPage />} />
      <Route path="revisar" element={<ReviewQueuePage />} />
      <Route path=":openingId" element={<OpeningDetailPage />} />
      <Route path=":openingId/estudar" element={<StudyPage />} />
      <Route path=":openingId/treinar" element={<TrainPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
