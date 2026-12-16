import { paths } from '../../lib/paths.ts';
import { useMessages } from '../../i18n/index.ts';
import { useDocumentTitle } from '../../components/useDocumentTitle.ts';
import { EmptyState, LinkButton } from '../../components/ui/index.ts';
import { NotFoundIcon } from '../../components/ui/icons.ts';
import { homeMessages } from './messages.ts';

export default function NotFoundPage() {
  const m = useMessages(homeMessages).notFound;
  useDocumentTitle(m.title);
  return (
    <EmptyState
      titleAs="h1"
      icon={NotFoundIcon}
      title={m.title}
      description={m.body}
      action={<LinkButton to={paths.home()} variant="primary">{m.back}</LinkButton>}
      className="mt-8"
    />
  );
}
