import { BOARD_COLS, BOARD_ROWS, getGhostPosition, isValidPosition } from '../game/engine';
import type { ActivePiece, BoardGrid, TetrominoType } from '../game/types';
import type { BombCell } from '../game/engine';
import type { AnalysisResult } from '../hooks/useAnalyzerPolling';

interface LocalAnalyzeParams {
  board: BoardGrid;
  piece: ActivePiece | null;
  nextPiece?: TetrominoType | null;
  bombs: BombCell[];
  comboCount: number;
  scoreBoostLeft: number;
  gameOver: boolean;
}

function measureBoard(board: BoardGrid) {
  const heights: number[] = [];
  let holes = 0;
  let maxHeight = 0;

  for (let c = 0; c < BOARD_COLS; c++) {
    let topRow = -1;
    for (let r = 0; r < BOARD_ROWS; r++) {
      if (board[r][c] !== 0) {
        if (topRow === -1) topRow = r;
      } else if (topRow !== -1) {
        holes += 1;
      }
    }
    const h = topRow === -1 ? 0 : BOARD_ROWS - topRow;
    heights.push(h);
    if (h > maxHeight) maxHeight = h;
  }

  let bumpiness = 0;
  for (let c = 0; c < BOARD_COLS - 1; c++) {
    bumpiness += Math.abs(heights[c] - heights[c + 1]);
  }

  return { heights, holes, bumpiness, maxHeight };
}

export function analyzeBoardLocally({
  board,
  piece,
  bombs,
  comboCount,
  scoreBoostLeft,
  gameOver,
}: LocalAnalyzeParams): AnalysisResult {
  const base = measureBoard(board);
  const dangerScore = Math.min(
    100,
    Math.max(0, base.maxHeight * 4 + base.holes * 8 + base.bumpiness * 2)
  );
  const dangerLevel: AnalysisResult['danger_level'] =
    dangerScore >= 70 ? 'HIGH' : dangerScore >= 40 ? 'MEDIUM' : 'LOW';

  let bestCol = Math.floor(BOARD_COLS / 2);
  let bestScore = Number.NEGATIVE_INFINITY;

  if (piece && !gameOver) {
    for (let col = 0; col < BOARD_COLS; col++) {
      const startPos = { x: col - 1, y: piece.pos.y };
      if (!isValidPosition(board, piece.shape, startPos)) continue;
      const landing = getGhostPosition(board, piece.shape, startPos);

      // 簡易評価：低さ・穴少なさ・凹凸少なさを優先
      const approxHeight = Math.max(0, BOARD_ROWS - landing.y);
      const centerPenalty = Math.abs(col - 4.5) * 0.25;
      const evalScore = -approxHeight * 2.2 - base.bumpiness * 0.8 - base.holes * 4 - centerPenalty;
      if (evalScore > bestScore) {
        bestScore = evalScore;
        bestCol = col;
      }
    }
  }

  const nearBomb = bombs.some(b => Math.abs(b.col - bestCol) <= 1);
  const bombAdvice = nearBomb ? `${bestCol + 1}列目付近で爆弾連鎖を狙えます` : null;
  const comboAdvice = comboCount >= 1 ? `${comboCount}コンボ継続中！途切れない配置を意識` : null;

  const advice =
    dangerLevel === 'HIGH'
      ? '盤面が高めです。穴を塞ぎつつ低い列へ逃がしましょう'
      : scoreBoostLeft > 0
        ? `1.5x ブースト中（残${scoreBoostLeft}）！まとめて消すと伸びます`
        : '安定した盤面です。段差を抑えてテトリスを狙いましょう';

  const rank = dangerLevel === 'LOW' ? 'A' : dangerLevel === 'MEDIUM' ? 'B' : 'C';

  return {
    danger_score: dangerScore,
    danger_level: dangerLevel,
    max_height: base.maxHeight,
    holes: base.holes,
    bumpiness: base.bumpiness,
    advice,
    best_move: `${bestCol + 1}列目付近（ローカル目安）`,
    review_comment: 'ローカル簡易解析で記録しました',
    rank,
    bomb_advice: bombAdvice,
    combo_advice: comboAdvice,
  };
}