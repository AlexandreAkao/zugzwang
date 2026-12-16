import { useId, type CSSProperties, type ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { DESKTOP_QUERY, useMediaQuery } from '../lib/useMediaQuery.ts';
import { boardSide } from './boardLayout.ts';
import { Card, SectionTitle, TabPanel, Tabs } from './ui/index.ts';

export interface WorkspaceSection<K extends string> {
  key: K;
  label: string;
  content: ReactNode;
}

export interface BoardWorkspaceProps<K extends string> {
  board: ReactNode;
  evalBar?: ReactNode;
  topPlayer?: ReactNode;
  bottomPlayer?: ReactNode;
  controls?: ReactNode;
  /** The visible verdict line, right under the board. It has no live role of its own. */
  feedback?: ReactNode;
  /** Text read by screen readers; an empty string announces nothing. */
  announcement: string;
  /** Change it to read the same `announcement` again. */
  announcementKey?: number;
  actions?: ReactNode;
  /**
   * Content under the board: in the board column after the controls on desktop, after the
   * controls and actions on mobile. It changes place in the tree across breakpoints and remounts,
   * so the page keeps its state.
   */
  below?: ReactNode;
  /** Height in px the page needs beyond the phase 2 pages' chrome, 0 by default; the board gives it up. */
  extraHeight?: number;
  panelLabel: string;
  sections: readonly WorkspaceSection<K>[];
  active: K;
  onChange: (key: K) => void;
}

const GAP = 24;
const PANEL_MIN = 320;
const PANEL_MAX = 440;

// The board track takes its full side first and gives way only to keep the panel at 320px; the
// panel takes the rest, up to 440px. With `minmax(0, side)` the grid would grow both tracks
// evenly, shrinking the board to make room for a wider panel.
function desktopGrid(side: string): CSSProperties {
  return {
    gridTemplateColumns: `min(${side}, 100% - ${GAP + PANEL_MIN}px) minmax(${PANEL_MIN}px, ${PANEL_MAX}px)`,
    columnGap: GAP,
    maxWidth: `calc(${side} + ${GAP + PANEL_MAX}px)`,
  };
}
// The panel keeps the plain board's height, so it does not shrink along with a board that gives
// way to player tags or to a page's extra height.
const PANEL_STYLE: CSSProperties = { maxHeight: boardSide(false) };

// The panel clips to its rounded corners: the body's 4px margin holds its 2px focus ring and the
// ring's 2px offset, and 12px of padding keep the content 16px from the panel's edge.
const PANEL_BODY = 'm-1 min-h-0 flex-1 overflow-y-auto p-3';
const ACTIONS_ROW = 'flex flex-wrap items-center gap-2';

/**
 * The board pages' shared layout: the board column with the feedback line under it, and the
 * sections as a tabbed panel on desktop or as stacked cards below the controls, actions and
 * `below` on mobile. Only one layout is rendered at a time; the board and the live node keep their
 * place in the tree across breakpoints, while `below` moves, and the page keeps any durable state.
 */
export function BoardWorkspace<K extends string>({
  board,
  evalBar,
  topPlayer,
  bottomPlayer,
  controls,
  feedback,
  announcement,
  announcementKey,
  actions,
  below,
  extraHeight,
  panelLabel,
  sections,
  active,
  onChange,
}: BoardWorkspaceProps<K>) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const id = useId();
  const single = sections.length === 1;
  const grid = desktopGrid(boardSide(Boolean(topPlayer || bottomPlayer), extraHeight));

  return (
    <div
      className={desktop ? 'mx-auto grid w-full' : 'flex flex-col gap-4'}
      style={desktop ? grid : undefined}
    >
      <div className="flex min-w-0 flex-col gap-3">
        {topPlayer}
        <div className="flex gap-2">
          {evalBar && <div className="flex shrink-0">{evalBar}</div>}
          <div className="min-w-0 flex-1">{board}</div>
        </div>
        {bottomPlayer}
        {/* Persistent, so screen readers keep listening; the key re-reads a repeated verdict. */}
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement && <span key={announcementKey}>{announcement}</span>}
        </div>
        {feedback}
        {desktop && controls && <div className={cn(ACTIONS_ROW, 'justify-center')}>{controls}</div>}
        {desktop && below}
      </div>

      {desktop ? (
        <div
          className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-card border border-line bg-surface"
          style={PANEL_STYLE}
        >
          <div className="border-b border-line p-3">
            {single ? (
              <SectionTitle id={`${id}-title`}>{sections[0].label}</SectionTitle>
            ) : (
              <Tabs
                id={id}
                aria-label={panelLabel}
                variant="segmented"
                items={sections.map(({ key, label }) => ({ key, label }))}
                value={active}
                onChange={onChange}
              />
            )}
          </div>
          {single ? (
            // Focusable like a tab panel, so a keyboard user can scroll a long section.
            <div role="region" aria-labelledby={`${id}-title`} tabIndex={0} className={PANEL_BODY}>
              {sections[0].content}
            </div>
          ) : (
            sections.map(({ key, label, content }) => (
              <TabPanel key={key} id={id} tabKey={key} activeKey={active} keepMounted className={PANEL_BODY}>
                {/* The tabs are no heading, so the panel names itself for the outline under the page's h1. */}
                <h2 className="sr-only">{label}</h2>
                {content}
              </TabPanel>
            ))
          )}
          {actions && <div className={cn(ACTIONS_ROW, 'border-t border-line p-3')}>{actions}</div>}
        </div>
      ) : (
        <>
          {(controls || actions) && (
            <div className={cn(ACTIONS_ROW, 'border-t border-line bg-surface p-3')}>
              {controls}
              {actions}
            </div>
          )}
          {below}
          {sections.map(({ key, label, content }) => (
            <Card key={key} title={label}>
              {content}
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
