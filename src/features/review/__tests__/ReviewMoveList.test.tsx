import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { parseGame } from '../pgn.ts';
import { ReviewMoveList } from '../ReviewMoveList.tsx';
import { SCHOLAR_PGN } from './testUtils.ts';

afterEach(cleanup);

it('leaves room inside the bounded list for the focus ring of every move', () => {
  render(<ReviewMoveList parsed={parseGame(SCHOLAR_PGN)} review={null} ply={0} shown onSelect={() => {}} />);
  const list = screen.getAllByRole('listitem')[0].closest('ol')!;
  // Below lg the list scrolls and clips: 4px of padding (and of scroll padding, for a move Tab
  // scrolls to) hold the 2px ring and its 2px offset; the negative margin keeps the moves in place.
  expect(list).toHaveClass('overflow-y-auto', 'p-1', '-m-1', 'scroll-py-1');
  for (const move of list.querySelectorAll('button')) expect(move).not.toHaveAttribute('tabindex', '-1');
});
