import { paths } from '../lib/paths.ts';
import { AnalysisIcon, GamesIcon, OpeningsIcon, PlayIcon, TacticsIcon, TodayIcon, type LucideIcon } from './ui/index.ts';

export type NavKey = 'home' | 'openings' | 'tactics' | 'play' | 'analysis' | 'review';

export interface NavItem {
  key: NavKey;
  to: string;
  end: boolean;
  icon: LucideIcon;
  /** Listed in the mobile bottom tabs; the rest live in the "More" sheet. */
  mobile: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'home', to: paths.home(), end: true, icon: TodayIcon, mobile: true },
  { key: 'openings', to: paths.openings(), end: false, icon: OpeningsIcon, mobile: true },
  { key: 'tactics', to: paths.tactics(), end: false, icon: TacticsIcon, mobile: true },
  { key: 'play', to: paths.play(), end: false, icon: PlayIcon, mobile: true },
  { key: 'analysis', to: paths.analysis(), end: false, icon: AnalysisIcon, mobile: false },
  { key: 'review', to: paths.review(), end: false, icon: GamesIcon, mobile: true },
];

/** The section a path belongs to, or `null` outside every section. */
export function activeNavItem(pathname: string): NavItem | null {
  return (
    NAV_ITEMS.find((item) => pathname === item.to || (!item.end && pathname.startsWith(`${item.to}/`))) ?? null
  );
}
