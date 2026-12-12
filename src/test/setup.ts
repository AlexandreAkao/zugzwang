import '@testing-library/jest-dom/vitest';
import { beforeEach } from 'vitest';
import { LOCALE_STORAGE_KEY, setLocale } from '../i18n/index.ts';
import { STORAGE_PREFIX } from '../lib/storage.ts';

// Existing assertions are written in pt-BR; tests that need English set it explicitly.
beforeEach(() => {
  setLocale('pt-BR');
  try {
    localStorage.removeItem(STORAGE_PREFIX + LOCALE_STORAGE_KEY);
  } catch {
    /* no storage in this environment */
  }
});
