import { describe, expect, it } from 'vitest';
import { parseBestMoveSuggestion, type BestMoveAnalysisLike } from './bestMoveSuggestion';

const baseAnalysis: BestMoveAnalysisLike = {
  danger_level: 'LOW',
  holes: 1,
  bumpiness: 8,
  bomb_advice: null,
  combo_advice: null,
};

describe('parseBestMoveSuggestion', () => {
  it('returns empty suggestion when bestMove or analysis is missing', () => {
    expect(parseBestMoveSuggestion(undefined, baseAnalysis)).toEqual({ col: null, tags: [] });
    expect(parseBestMoveSuggestion('4列目に置く', null)).toEqual({ col: null, tags: [] });
  });

  it('parses 1-based column numbers into 0-based index', () => {
    expect(parseBestMoveSuggestion('1列目へ', baseAnalysis).col).toBe(0);
    expect(parseBestMoveSuggestion('col 10 に落とす', baseAnalysis).col).toBe(9);
  });

  it('parses left/right edge keywords', () => {
    expect(parseBestMoveSuggestion('左端に逃がす', baseAnalysis).col).toBe(0);
    expect(parseBestMoveSuggestion('右端で受ける', baseAnalysis).col).toBe(9);
  });

  it('caps advice tags at 3 items in priority order', () => {
    const result = parseBestMoveSuggestion('5列目', {
      danger_level: 'HIGH',
      holes: 0,
      bumpiness: 4,
      bomb_advice: '連鎖あり',
      combo_advice: 'コンボ継続',
    });

    expect(result.col).toBe(4);
    expect(result.tags).toEqual([
      '💣 連鎖が狙える',
      '🔥 コンボ継続',
      '✨ 穴なし維持',
    ]);
  });

  it('shows HIGH danger cleanup tag when holes exist', () => {
    const result = parseBestMoveSuggestion('3列目', {
      danger_level: 'HIGH',
      holes: 2,
      bumpiness: 9,
    });

    expect(result.tags).toContain('🛡️ 穴を塞ぐ・整地');
  });
});