import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useMessages } from '../i18n/index.ts';
import { DataDialog } from './DataDialog.tsx';
import { shellMessages } from './messages.ts';
import { MobileBar } from './MobileBar.tsx';
import { Sidebar } from './Sidebar.tsx';
import { ConfirmHost, settleConfirm, ToastHost } from './ui/index.ts';

export function AppShell() {
  const m = useMessages(shellMessages);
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
        <Outlet />
      </main>
      <DataDialog open={dataOpen} onClose={() => setDataOpen(false)} />
      <ConfirmHost />
      <ToastHost />
    </div>
  );
}
