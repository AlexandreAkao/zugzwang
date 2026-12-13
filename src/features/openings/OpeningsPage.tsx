import { Route, Routes } from 'react-router-dom';
import CatalogPage from './ui/CatalogPage.tsx';
import NotFound from './ui/NotFound.tsx';
import OpeningDetailPage from './ui/OpeningDetailPage.tsx';
import ReviewQueuePage from './ui/ReviewQueuePage.tsx';
import StudyPage from './ui/StudyPage.tsx';
import TrainPage from './ui/TrainPage.tsx';

/** Mounted at /openings/*. */
export default function OpeningsPage() {
  return (
    <Routes>
      <Route index element={<CatalogPage />} />
      <Route path="review" element={<ReviewQueuePage />} />
      <Route path=":openingId" element={<OpeningDetailPage />} />
      <Route path=":openingId/study" element={<StudyPage />} />
      <Route path=":openingId/train" element={<TrainPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
