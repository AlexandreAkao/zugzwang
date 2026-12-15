import { Link } from 'react-router-dom';
import { useMessages } from '../../i18n/index.ts';
import { useDocumentTitle } from '../../components/useDocumentTitle.ts';
import { homeMessages } from './messages.ts';

export default function NotFoundPage() {
  const m = useMessages(homeMessages).notFound;
  useDocumentTitle(m.title);
  return (
    <div className="py-24 text-center">
      <p className="text-5xl">♟</p>
      <h1 className="mt-4 text-xl font-semibold">{m.title}</h1>
      <Link to="/" className="mt-4 inline-block text-accent-400 hover:underline">
        {m.back}
      </Link>
    </div>
  );
}
