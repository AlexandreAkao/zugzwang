import { useEffect, useState } from 'react';
import { getLoadedBook, loadBook, type OpeningBook } from './book.ts';

/**
 * The opening book (lazy chunk), or null until it has loaded. Safe under
 * StrictMode: the load promise is shared and a stale effect never sets state.
 */
export function useBook(): OpeningBook | null {
  const [book, setBook] = useState<OpeningBook | null>(() => getLoadedBook());
  useEffect(() => {
    if (book) return;
    let alive = true;
    loadBook().then(
      (b) => {
        if (alive) setBook(b);
      },
      () => {
        /* offline without the chunk: no Book moves */
      },
    );
    return () => {
      alive = false;
    };
  }, [book]);
  return book;
}
