import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import './index.css';
import './lib/theme.ts';
import { runMigrations } from './migrations.ts';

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
