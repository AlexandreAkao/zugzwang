// Height the phase 2 pages keep for their chrome around the board.
const CHROME = 220;
// Player tags make the column taller, and so does Play's verdict once the bot's move and the turn
// take two lines; the board gives way so both still fit a 768px-tall screen.
const PLAYER_TAGS = 52;
const SIDE_MIN = 320;
const SIDE_MAX = 640;

/**
 * The board's side as one CSS value: 640px at most, short enough to fit the viewport under the
 * page chrome plus `extraHeight` (px a page reserves for its own content), and never under 320px,
 * so a very short window scrolls instead of shrinking the board until it is unreadable.
 */
export function boardSide(players: boolean, extraHeight = 0): string {
  const reserved = CHROME + (players ? PLAYER_TAGS : 0) + extraHeight;
  return `clamp(${SIDE_MIN}px, 100vh - ${reserved}px, ${SIDE_MAX}px)`;
}
