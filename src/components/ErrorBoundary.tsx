import { Component, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMessages } from '../i18n/index.ts';
import { downloadBackup } from '../lib/downloadBackup.ts';
import { paths } from '../lib/paths.ts';
import { shellMessages } from './messages.ts';
import { Button, EmptyState } from './ui/index.ts';

const RELOAD_KEY = 'zugzwang:chunk-reload';

interface Props {
  children: ReactNode;
  resetKey: string;
}

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prevProps: Props, prevState: { failed: boolean }) {
    if (prevState.failed && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  componentDidCatch(error: unknown) {
    if (!(error instanceof Error) || !/dynamically imported module|importing a module script failed/i.test(error.message)) return;
    // A stale chunk URL can recover after a deploy. Never reload without a durable guard.
    try {
      if (sessionStorage.getItem(RELOAD_KEY)) return;
      sessionStorage.setItem(RELOAD_KEY, '1');
    } catch {
      return;
    }
    location.reload();
  }

  render() {
    return this.state.failed ? <RouteError /> : this.props.children;
  }
}

function RouteError() {
  const { routeError: m, data } = useMessages(shellMessages);
  const [exportFailed, setExportFailed] = useState(false);

  function exportBackup() {
    try {
      downloadBackup();
      setExportFailed(false);
    } catch {
      setExportFailed(true);
    }
  }

  return (
    <EmptyState
      title={m.title}
      description={
        <>
          <p>{m.description}</p>
          {exportFailed && <p role="alert" className="mt-2 text-danger">{data.errors.export}</p>}
        </>
      }
      action={
        <>
          <Button variant="primary" onClick={() => location.reload()}>{m.reload}</Button>
          <Button onClick={exportBackup}>{data.exportBackup}</Button>
        </>
      }
      secondaryAction={<Link className="self-center text-accent-text hover:underline" to={paths.home()}>{m.home}</Link>}
    />
  );
}
