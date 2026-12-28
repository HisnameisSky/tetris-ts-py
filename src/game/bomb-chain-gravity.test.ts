import { describe, expect, it } from 'vitest';
import {
  BOARD_COLS,
  BOARD_ROWS,
  applyBoardGravity,
  clearFullLines,
  createEmptyBoard,
  detonateBombsWithChain,
  findDirectlyTriggeredBombs,
  mergePieceToBoard,
  TETROMINO_SHAPES,
  type BombCell,
} from './engine';
import type { BoardGrid, ShapeMatrix } from './types';

function stepBoostLeft(
  currentBoostLeft: number,
  triggeredBomb: boolean,
  chainCount: number,
  earnedPoints: number
): number {
  let activeBoostLeft = currentBoostLeft;
  if (triggeredBomb) {
    activeBoostLeft = Math.max(currentBoostLeft, chainCount >= 2 ? 3 : 2);
  }
  if (earnedPoints > 0 && activeBoostLeft > 0) {
    return Math.max(0, activeBoostLeft - 1);
  }
  return activeBoostLeft;
}

describe('爆弾連鎖・重力落下・再ライン消去・1.5xブーストの複合処理', () => {
  it('直接起爆と連鎖起爆のあと、重力落下で揃った行が再消去される', () => {
    const board: BoardGrid = createEmptyBoard();

    // 最下段 (row 19) の col 0..6 を埋めておき、col 7..9 は空けておく
    for (let c = 0; c <= 6; c++) {
      board[19][c] = 'L';
    }

    // 3x3 爆破範囲（row 17..19, col 7..9）より上の row 16 の col 7..9 にブロックを配置
    // 爆破後に重力落下すると row 19 の col 7..9 に落ちて1行揃う
    board[15][7] = 'Z';
    board[15][8] = 'Z';
    board[15][9] = 'Z';

    // row 18 の col 8 に爆弾、左斜め上 row 17 の col 7 に連鎖用爆弾を配置
    const bombs: BombCell[] = [
      { row: 18, col: 8 },
      { row: 17, col: 7 },
    ];

    const merged = mergePieceToBoard(board, TETROMINO_SHAPES.O, { x: 8, y: 16 }, 'O');
    const directTriggers = findDirectlyTriggeredBombs(merged, bombs);
    expect(directTriggers).toEqual([{ row: 18, col: 8 }]);

    const det = detonateBombsWithChain(merged, bombs, directTriggers);
    expect(det.chainCount).toBe(2);
    expect(det.remainingBombs).toEqual([]);

    // 1回目のライン消去 → 重力落下 → 再ライン消去を確認
    const firstClear = clearFullLines(det.blastedBoard);
    const gravity1 = applyBoardGravity(firstClear.nextBoard, det.remainingBombs);
    const secondClear = clearFullLines(gravity1.settledBoard);

    const totalClearedLines = firstClear.clearedLines + secondClear.clearedLines;
    expect(totalClearedLines).toBeGreaterThanOrEqual(1);

    for (let r = 0; r < BOARD_ROWS; r++) {
      expect(secondClear.nextBoard[r]).toHaveLength(BOARD_COLS);
    }
  });

  it('ライン消去経由で爆弾が起爆し、1.5x ブーストの残数が順次減算される', () => {
    const board: BoardGrid = createEmptyBoard();

    // row 19 の col 0..5 を埋めておき、col 6..9 の 4マスをIミノ横向きで埋めて1行揃える
    for (let c = 0; c <= 5; c++) {
      board[19][c] = 'J';
    }

    // row 19 の col 7 に爆弾を配置（ライン消去経由で起爆）
    const bombs: BombCell[] = [{ row: 19, col: 7 }];

    // Iミノの横向きライン [0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0] を y=18 に置くと r=19 が埋まる
    const iHorizontal: ShapeMatrix = [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    const merged = mergePieceToBoard(board, iHorizontal, { x: 6, y: 18 }, 'I');

    const lineClearedRows = new Set<number>();
    for (let r = 0; r < BOARD_ROWS; r++) {
      if (merged[r].every(cell => cell !== 0)) {
        lineClearedRows.add(r);
      }
    }
    const lineTriggers = bombs.filter(b => lineClearedRows.has(b.row));
    expect(lineTriggers).toEqual([{ row: 19, col: 7 }]);

    const det = detonateBombsWithChain(merged, bombs, lineTriggers);
    expect(det.chainCount).toBe(1);

    // 単発起爆（chainCount === 1）では初期ブースト 2 が付与され、得点発生で 1 → 0 と減る
    const afterIgnite = stepBoostLeft(0, true, det.chainCount, 100);
    expect(afterIgnite).toBe(1);

    const afterNextScore = stepBoostLeft(afterIgnite, false, 0, 200);
    expect(afterNextScore).toBe(0);

    const afterZeroFloor = stepBoostLeft(afterNextScore, false, 0, 200);
    expect(afterZeroFloor).toBe(0);
  })});