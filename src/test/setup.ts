import '@testing-library/jest-dom/vitest';
import { beforeEach } from 'vitest';
import { LOCALE_STORAGE_KEY, setLocale } from '../i18n/index.ts';
import { STORAGE_PREFIX } from '../lib/storage.ts';
import { installMatchMedia, resetMediaQueries } from './matchMedia.ts';

installMatchMedia();
// Imported dynamically: static imports are hoisted above the install, and the theme
// store registers its media-query listener at import time.
const { setThemeSetting, THEME_STORAGE_KEY } = await import('../lib/theme.ts');

// jsdom has HTMLDialogElement but neither showModal nor close.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); };
}

// jsdom logs "Not implemented" for window.scrollTo; the pages call it when a session starts.
if (typeof window !== 'undefined') window.scrollTo = () => {};

// Existing assertions are written in pt-BR; tests that need English set it explicitly.
beforeEach(() => {
  setLocale('pt-BR');
  try {
    localStorage.removeItem(STORAGE_PREFIX + LOCALE_STORAGE_KEY);
  } catch {
    /* no storage in this environment */
  }
  resetMediaQueries();
  setThemeSetting('system');
  try {
    localStorage.removeItem(STORAGE_PREFIX + THEME_STORAGE_KEY);
  } catch {
    /* no storage in this environment */
  }
});
