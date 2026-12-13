import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { setMediaQuery } from '../test/matchMedia.ts';
import { REDUCED_MOTION_QUERY, useMediaQuery } from './useMediaQuery.ts';

describe('useMediaQuery', () => {
  it('reflects the query and updates on change', () => {
    function Probe() { return <p>{String(useMediaQuery(REDUCED_MOTION_QUERY))}</p>; }
    render(<Probe />);
    expect(screen.getByText('false')).toBeInTheDocument();
    act(() => setMediaQuery(REDUCED_MOTION_QUERY, true));
    expect(screen.getByText('true')).toBeInTheDocument();
  });
});
