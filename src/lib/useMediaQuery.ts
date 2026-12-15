import { useCallback, useSyncExternalStore } from 'react';

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// The shell switches to the desktop rail at Tailwind's `lg` (64rem), and so do the pages: in rem,
// both follow the browser's default font size and never disagree.
export const DESKTOP_QUERY = '(min-width: 64rem)';

/** Tailwind's `sm` (40rem), where a phone layout can widen for a tablet. */
export const TABLET_QUERY = '(min-width: 40rem)';

function mediaQueryList(query: string): MediaQueryList | null {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function' ? null : window.matchMedia(query);
}

/** Whether the media query matches; re-renders on change. `false` when it cannot be queried. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = mediaQueryList(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    [query],
  );
  const getSnapshot = () => mediaQueryList(query)?.matches ?? false;
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
