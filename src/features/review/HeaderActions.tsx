import { type ReactNode, type ReactPortal } from 'react';
import { createPortal } from 'react-dom';
import { useOutletContext } from 'react-router-dom';

/**
 * Puts a tab's main action in the games area's page header. The layout route passes the header's
 * slot node as the outlet context; a view rendered outside that layout has no slot and shows nothing.
 */
export function HeaderActions({ children }: { children: ReactNode }): ReactPortal | null {
  const slot = useOutletContext<HTMLElement | null>();
  return slot ? createPortal(children, slot) : null;
}
