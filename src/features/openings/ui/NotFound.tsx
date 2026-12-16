import { paths } from '../../../lib/paths.ts';
import { EmptyState, LinkButton } from '../../../components/ui.tsx';
import { NotFoundIcon } from '../../../components/ui/icons.ts';
import { useDocumentTitle } from '../../../components/useDocumentTitle.ts';
import { useMessages } from '../../../i18n/index.ts';
import { openingsMessages } from '../messages.ts';

export default function NotFound() {
  const m = useMessages(openingsMessages).notFound;
  useDocumentTitle(m.title);
  return (
    <EmptyState
      titleAs="h1"
      icon={NotFoundIcon}
      title={m.title}
      description={m.body}
      action={<LinkButton to={paths.openings()} variant="primary">{m.link}</LinkButton>}
      className="mt-8"
    />
  );
}
