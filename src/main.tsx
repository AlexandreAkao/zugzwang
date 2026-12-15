import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import { shellMessages } from './components/messages.ts';
import { toast } from './components/ui/toast.ts';
import { reclaimAnalyses } from './features/review/reclaimAnalyses.ts';
import { msg } from './i18n/index.ts';
import './index.css';
import { setStorageReclaimer } from './lib/storage.ts';
import './lib/theme.ts';
import { runMigrations } from './migrations.ts';

const NOTICE_KEY = 'zugzwang:analysis-eviction-notice';
let notified = false;

function notifyEviction() {
  if (notified) return;
  notified = true;
  try {
    if (sessionStorage.getItem(NOTICE_KEY)) return;
    sessionStorage.setItem(NOTICE_KEY, '1');
  } catch {
    // If sessionStorage is unavailable, still notify only once per page load.
  }
  toast(msg(shellMessages).analysesRemoved, 'info');
}

setStorageReclaimer((key, store) => reclaimAnalyses(key, store, notifyEviction));

// Upgrade saved data before any store reads it.
runMigrations();

function logError(error: unknown, info: { componentStack?: string | null }) {
  console.error(error, info.componentStack);
}

createRoot(document.getElementById('root')!, {
  onCaughtError: logError,
  onUncaughtError: logError,
}).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
