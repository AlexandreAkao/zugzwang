import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useMessages } from '../i18n/index.ts';
import { dismissStorageFailure, useStorageFailure } from '../lib/storage.ts';
import { DataDialog } from './DataDialog.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { shellMessages } from './messages.ts';
import { MobileBar } from './MobileBar.tsx';
import { Sidebar } from './Sidebar.tsx';
import { Button, ConfirmHost, FeedbackBox, settleConfirm, ToastHost } from './ui/index.ts';
import { uiMessages } from './ui/messages.ts';

export function AppShell() {
  const m = useMessages(shellMessages);
  const ui = useMessages(uiMessages);
  const storageFailure = useStorageFailure();
  const { pathname } = useLocation();
  const [dataOpen, setDataOpen] = useState(false);

  useEffect(() => {
    document.querySelector('meta[name="description"]')?.setAttribute('content', m.metaDescription);
  }, [m]);

  // A pending confirmation belongs to the page that asked for it; leaving that page cancels it.
  useEffect(() => {
    settleConfirm(false);
  }, [pathname]);

  // A route change (a link, or browser Back) closes "Seus dados" too.
  const [dataPath, setDataPath] = useState(pathname);
  if (dataPath !== pathname) {
    setDataPath(pathname);
    setDataOpen(false);
  }

  return (
    <div className="min-h-screen lg:pl-[72px]">
      <Sidebar onOpenData={() => setDataOpen(true)} />
      <MobileBar onOpenData={() => setDataOpen(true)} />
      <main className="mx-auto w-full max-w-[1280px] px-4 pb-24 pt-6 lg:px-6 lg:pb-8">
        {storageFailure && (
          <FeedbackBox
            role="alert"
            tone="danger"
            title={m.storageFull}
            className="mb-4"
            actions={
              <>
                <Button size="sm" onClick={() => setDataOpen(true)}>{m.data.title}</Button>
                <Button size="sm" variant="ghost" onClick={dismissStorageFailure}>{ui.dismiss}</Button>
              </>
            }
          />
        )}
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <DataDialog open={dataOpen} onClose={() => setDataOpen(false)} />
      <ConfirmHost />
      <ToastHost />
    </div>
  );
}
