import { Component, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMessages } from '../i18n/index.ts';
import { downloadBackup } from '../lib/downloadBackup.ts';
import { paths } from '../lib/paths.ts';
import { shellMessages } from './messages.ts';
import { useDocumentTitle } from './useDocumentTitle.ts';
import { Button, EmptyState } from './ui/index.ts';

const RELOAD_KEY = 'zugzwang:chunk-reload';
const ENTRY_SCRIPT = 'script[type="module"][src]';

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
    void this.checkForDeploy(this.props.resetKey);
  }

  private async checkForDeploy(failedPath: string) {
    const src = document.querySelector(ENTRY_SCRIPT)?.getAttribute('src');
    if (!src) return;

    try {
      if (sessionStorage.getItem(RELOAD_KEY)) return;
      const response = await fetch('/', { cache: 'no-store' });
      if (!response.ok) return;
      const html = await response.text();
      if (html.includes(src)) return;

      // A maintenance page can also omit the old URL. Require a replacement entry.
      const page = new DOMParser().parseFromString(html, 'text/html');
      if (!page.querySelector(ENTRY_SCRIPT)?.getAttribute('src')) return;
      if (!this.state.failed || this.props.resetKey !== failedPath || sessionStorage.getItem(RELOAD_KEY)) return;
      sessionStorage.setItem(RELOAD_KEY, '1');
    } catch {
      // Keep the shell usable offline or when the reload guard cannot be saved.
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
  useDocumentTitle(m.title);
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
    // It takes the whole page's place, so its title is the page's h1.
    <EmptyState
      title={m.title}
      titleAs="h1"
      description={
        <>
          <p>{m.description}</p>
          {exportFailed && <p role="alert" className="mt-2 text-danger-text">{data.errors.export}</p>}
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
