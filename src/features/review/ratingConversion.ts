import type { Speed } from './ratingCurve.ts';

/**
 * chess.com -> lichess rating conversion.
 *
 * Source: ChessGoals rating comparison, https://chessgoals.com/rating-comparison/
 * (page marked "Updated July 2026", read on 2026-12-16). Only the rows with a
 * chess.com blitz rating from 500 to 3000 are copied, from two of its tables:
 * chess.com blitz vs chess.com bullet / rapid, and chess.com blitz vs lichess
 * blitz / bullet / rapid.
 *
 * A rating in a chess.com pool goes to chess.com blitz through the inverse of
 * that pool's column, then to the lichess column of the game's speed. Between
 * rows the conversion is linear; beyond the first and last rows it extends the
 * line through the two nearest rows.
 */

interface ConversionRow {
  /** chess.com blitz rating, the key of the table. */
  blitz: number;
  lichessBullet: number;
  lichessBlitz: number;
  lichessRapid: number;
  chesscomBullet: number;
  chesscomRapid: number;
}

const ROWS: readonly ConversionRow[] = [
  { blitz: 500, lichessBullet: 1060, lichessBlitz: 1090, lichessRapid: 1290, chesscomBullet: 550, chesscomRapid: 815 },
  { blitz: 600, lichessBullet: 1120, lichessBlitz: 1160, lichessRapid: 1360, chesscomBullet: 615, chesscomRapid: 905 },
  { blitz: 700, lichessBullet: 1180, lichessBlitz: 1225, lichessRapid: 1425, chesscomBullet: 685, chesscomRapid: 995 },
  { blitz: 800, lichessBullet: 1240, lichessBlitz: 1290, lichessRapid: 1490, chesscomBullet: 760, chesscomRapid: 1085 },
  { blitz: 900, lichessBullet: 1305, lichessBlitz: 1360, lichessRapid: 1555, chesscomBullet: 840, chesscomRapid: 1170 },
  { blitz: 1000, lichessBullet: 1375, lichessBlitz: 1425, lichessRapid: 1615, chesscomBullet: 920, chesscomRapid: 1255 },
  { blitz: 1100, lichessBullet: 1445, lichessBlitz: 1490, lichessRapid: 1680, chesscomBullet: 1010, chesscomRapid: 1340 },
  { blitz: 1150, lichessBullet: 1480, lichessBlitz: 1525, lichessRapid: 1710, chesscomBullet: 1055, chesscomRapid: 1380 },
  { blitz: 1200, lichessBullet: 1515, lichessBlitz: 1555, lichessRapid: 1740, chesscomBullet: 1100, chesscomRapid: 1420 },
  { blitz: 1250, lichessBullet: 1550, lichessBlitz: 1590, lichessRapid: 1765, chesscomBullet: 1145, chesscomRapid: 1460 },
  { blitz: 1300, lichessBullet: 1585, lichessBlitz: 1620, lichessRapid: 1795, chesscomBullet: 1195, chesscomRapid: 1500 },
  { blitz: 1350, lichessBullet: 1625, lichessBlitz: 1655, lichessRapid: 1825, chesscomBullet: 1240, chesscomRapid: 1540 },
  { blitz: 1400, lichessBullet: 1660, lichessBlitz: 1685, lichessRapid: 1850, chesscomBullet: 1290, chesscomRapid: 1580 },
  { blitz: 1450, lichessBullet: 1700, lichessBlitz: 1720, lichessRapid: 1880, chesscomBullet: 1340, chesscomRapid: 1620 },
  { blitz: 1500, lichessBullet: 1735, lichessBlitz: 1755, lichessRapid: 1905, chesscomBullet: 1385, chesscomRapid: 1655 },
  { blitz: 1550, lichessBullet: 1775, lichessBlitz: 1785, lichessRapid: 1935, chesscomBullet: 1435, chesscomRapid: 1690 },
  { blitz: 1600, lichessBullet: 1815, lichessBlitz: 1820, lichessRapid: 1960, chesscomBullet: 1485, chesscomRapid: 1730 },
  { blitz: 1650, lichessBullet: 1855, lichessBlitz: 1850, lichessRapid: 1990, chesscomBullet: 1540, chesscomRapid: 1765 },
  { blitz: 1700, lichessBullet: 1890, lichessBlitz: 1885, lichessRapid: 2015, chesscomBullet: 1590, chesscomRapid: 1800 },
  { blitz: 1750, lichessBullet: 1930, lichessBlitz: 1915, lichessRapid: 2040, chesscomBullet: 1640, chesscomRapid: 1835 },
  { blitz: 1800, lichessBullet: 1970, lichessBlitz: 1950, lichessRapid: 2065, chesscomBullet: 1690, chesscomRapid: 1870 },
  { blitz: 1850, lichessBullet: 2010, lichessBlitz: 1980, lichessRapid: 2090, chesscomBullet: 1745, chesscomRapid: 1900 },
  { blitz: 1900, lichessBullet: 2050, lichessBlitz: 2015, lichessRapid: 2115, chesscomBullet: 1795, chesscomRapid: 1935 },
  { blitz: 1950, lichessBullet: 2095, lichessBlitz: 2045, lichessRapid: 2140, chesscomBullet: 1850, chesscomRapid: 1965 },
  { blitz: 2000, lichessBullet: 2135, lichessBlitz: 2080, lichessRapid: 2165, chesscomBullet: 1900, chesscomRapid: 1995 },
  { blitz: 2100, lichessBullet: 2215, lichessBlitz: 2145, lichessRapid: 2215, chesscomBullet: 2005, chesscomRapid: 2055 },
  { blitz: 2200, lichessBullet: 2300, lichessBlitz: 2210, lichessRapid: 2260, chesscomBullet: 2110, chesscomRapid: 2110 },
  { blitz: 2300, lichessBullet: 2380, lichessBlitz: 2275, lichessRapid: 2310, chesscomBullet: 2215, chesscomRapid: 2165 },
  { blitz: 2400, lichessBullet: 2465, lichessBlitz: 2340, lichessRapid: 2355, chesscomBullet: 2320, chesscomRapid: 2215 },
  { blitz: 2500, lichessBullet: 2550, lichessBlitz: 2410, lichessRapid: 2400, chesscomBullet: 2425, chesscomRapid: 2260 },
  { blitz: 2600, lichessBullet: 2635, lichessBlitz: 2475, lichessRapid: 2445, chesscomBullet: 2530, chesscomRapid: 2300 },
  { blitz: 2700, lichessBullet: 2715, lichessBlitz: 2540, lichessRapid: 2490, chesscomBullet: 2630, chesscomRapid: 2340 },
  { blitz: 2800, lichessBullet: 2800, lichessBlitz: 2610, lichessRapid: 2530, chesscomBullet: 2725, chesscomRapid: 2375 },
  { blitz: 2900, lichessBullet: 2885, lichessBlitz: 2675, lichessRapid: 2575, chesscomBullet: 2825, chesscomRapid: 2405 },
  { blitz: 3000, lichessBullet: 2970, lichessBlitz: 2745, lichessRapid: 2615, chesscomBullet: 2915, chesscomRapid: 2430 },
];

/** Piecewise-linear map through (xs, ys), extended linearly past both ends. xs must increase. */
function interpolate(xs: readonly number[], ys: readonly number[], x: number): number {
  let i = xs.findIndex((value) => value >= x);
  if (i === -1) i = xs.length - 1;
  if (i === 0) i = 1;
  const x0 = xs[i - 1];
  const x1 = xs[i];
  return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - x0)) / (x1 - x0);
}

const LICHESS_COLUMN = {
  bullet: 'lichessBullet',
  blitz: 'lichessBlitz',
  rapid: 'lichessRapid',
} as const;

const POOL_COLUMN = { bullet: 'chesscomBullet', rapid: 'chesscomRapid' } as const;

/** A chess.com rating in `pool`, expressed as the lichess rating of `speed`. */
export function chesscomToLichess(rating: number, pool: Speed, speed: Speed): number {
  const blitz = pool === 'blitz'
    ? rating
    : interpolate(ROWS.map((row) => row[POOL_COLUMN[pool]]), ROWS.map((row) => row.blitz), rating);
  const column = LICHESS_COLUMN[speed];
  return interpolate(ROWS.map((row) => row.blitz), ROWS.map((row) => row[column]), blitz);
}
