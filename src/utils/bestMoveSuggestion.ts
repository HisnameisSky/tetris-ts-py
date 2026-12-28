import { BOARD_COLS } from '../game/engine';

export interface BestMoveAnalysisLike {
  danger_level: 'LOW' | 'MEDIUM' | 'HIGH';
  holes: number;
  bumpiness: number;
  bomb_advice?: string | null;
  combo_advice?: string | null;
}

export interface SuggestedMove {
  col: number | null;
  tags: string[];
}

export function parseBestMoveSuggestion(
  bestMove: string | undefined,
  analysis: BestMoveAnalysisLike | null
): SuggestedMove {
  if (!bestMove || !analysis) return { col: null, tags: [] };

  let col: number | null = null;
    const numMatch = bestMove.match(/(?:col(?:umn)?\s*|列\s*)?(10|[1-9])\s*列?/i);
  if (numMatch) {
    const parsed = Number(numMatch[1]);
    if (parsed >= 1 && parsed <= BOARD_COLS) {
      col = parsed - 1;
    }
  } else if (/左端/.test(bestMove)) {
    col = 0;
  } else if (/右端/.test(bestMove)) {
    col = BOARD_COLS - 1;
  }

  const tags: string[] = [];
  if (analysis.bomb_advice) tags.push('💣 連鎖が狙える');
  if (analysis.combo_advice) tags.push('🔥 コンボ継続');
  if (analysis.holes === 0) tags.push('✨ 穴なし維持');
  else if (analysis.danger_level === 'HIGH') tags.push('🛡️ 穴を塞ぐ・整地');
  if (analysis.bumpiness <= 6) tags.push('📐 段差フラット');

  return { col, tags: tags.slice(0, 3) };
}