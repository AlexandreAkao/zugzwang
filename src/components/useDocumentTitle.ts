import { useEffect } from 'react';
import { useMessages } from '../i18n/index.ts';
import { shellMessages } from './messages.ts';

export function useDocumentTitle(page?: string) {
  const title = useMessages(shellMessages).documentTitle(page);
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => { document.title = previous; };
  }, [title]);
}
