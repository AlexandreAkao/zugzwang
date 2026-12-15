import { paths } from '../../../lib/paths.ts';
import { PageHeader } from '../../../components/ui.tsx';
import { useMessages } from '../../../i18n/index.ts';
import { openingsMessages } from '../messages.ts';

export default function NotFound() {
  const m = useMessages(openingsMessages).notFound;
  return <PageHeader title={m.title} subtitle={m.body} backTo={paths.openings()} backLabel={m.link} />;
}
