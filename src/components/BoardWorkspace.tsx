import { useId, type CSSProperties, type ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { useMediaQuery } from '../lib/useMediaQuery.ts';
import { Card, TabPanel, Tabs } from './ui/index.ts';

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
  panelLabel: string;
  sections: readonly WorkspaceSection<K>[];
  active: K;
  onChange: (key: K) => void;
}

// The shell switches to the desktop rail at Tailwind's `lg` (64rem), so the workspace does too: in
// rem, both follow the browser's default font size and never disagree.
const DESKTOP_QUERY = '(min-width: 64rem)';

// The board's side: 640px at most, and short enough to fit the viewport under the page chrome.
const BOARD_SIDE = 'min(640px, 100vh - 220px)';
// Player tags make the column taller, and so does Play's verdict once the bot's move and the
// turn take two lines; the board gives way so both still fit a 768px-tall screen.
const BOARD_SIDE_WITH_PLAYERS = 'min(640px, 100vh - 272px)';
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
const DESKTOP_GRID = desktopGrid(BOARD_SIDE);
const DESKTOP_GRID_WITH_PLAYERS = desktopGrid(BOARD_SIDE_WITH_PLAYERS);
const PANEL_STYLE: CSSProperties = { maxHeight: BOARD_SIDE };

const PANEL_BODY = 'min-h-0 flex-1 overflow-y-auto p-4';
const SECTION_TITLE = 'text-[15px] font-semibold text-fg';
const ACTIONS_ROW = 'flex flex-wrap items-center gap-2';

/**
 * The board pages' shared layout: the board column with the feedback line under it, and the
 * sections as a tabbed panel on desktop or as stacked cards below the controls and actions on
 * mobile. Only one layout is rendered at a time; the board and the live node keep their place in
 * the tree across breakpoints, and the page keeps any durable state.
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
  panelLabel,
  sections,
  active,
  onChange,
}: BoardWorkspaceProps<K>) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const id = useId();
  const single = sections.length === 1;
  const grid = topPlayer || bottomPlayer ? DESKTOP_GRID_WITH_PLAYERS : DESKTOP_GRID;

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
      </div>

      {desktop ? (
        <div
          className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-card border border-line bg-surface"
          style={PANEL_STYLE}
        >
          <div className="border-b border-line p-3">
            {single ? (
              <h2 id={`${id}-title`} className={SECTION_TITLE}>
                {sections[0].label}
              </h2>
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
            sections.map(({ key, content }) => (
              <TabPanel key={key} id={id} tabKey={key} activeKey={active} keepMounted className={PANEL_BODY}>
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
