import { Navigate, useLocation } from 'react-router-dom';
import { legacyRedirect } from '../legacyRoutes.ts';

/** Mounted on the old Portuguese URLs: replaces them with the current English ones. */
export function LegacyRedirect() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={legacyRedirect(pathname, search, hash) ?? '/'} replace />;
}
