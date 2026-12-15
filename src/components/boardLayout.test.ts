import { describe, expect, it } from 'vitest';
import { boardSide, PAGE_ROWS } from './boardLayout.ts';

describe('boardSide', () => {
  it('reserves the page chrome above the board', () => {
    expect(boardSide(false)).toBe('clamp(320px, 100vh - 220px, 640px)');
    expect(boardSide(true)).toBe('clamp(320px, 100vh - 272px, 640px)');
    expect(boardSide(true, 72)).toBe('clamp(320px, 100vh - 344px, 640px)');
  });
});

describe('PAGE_ROWS', () => {
  it('names the rows pages add above the board', () => {
    expect(PAGE_ROWS.backLink + PAGE_ROWS.twoLineFeedback).toBe(72);
    expect(PAGE_ROWS.tabsAndIntro).toBe(76);
    expect(PAGE_ROWS.analysisStrip).toBe(60);
  });
});
