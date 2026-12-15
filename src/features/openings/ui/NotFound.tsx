import { Link } from 'react-router-dom';
import { paths } from '../../../lib/paths.ts';
import { useMessages } from '../../../i18n/index.ts';
import { useDocumentTitle } from '../../../components/useDocumentTitle.ts';
import { openingsMessages } from '../messages.ts';

export default function NotFound() {
  const m = useMessages(openingsMessages).notFound;
  useDocumentTitle(m.title);
  return (
    <div className="py-16 text-center">
      <p className="text-lg font-semibold">{m.title}</p>
      <p className="mt-1 text-sm text-zinc-400">{m.body}</p>
      <Link to={paths.openings()} className="mt-4 inline-block text-sm text-accent-400 hover:underline">
        {m.link}
      </Link>
    </div>
  );
}
