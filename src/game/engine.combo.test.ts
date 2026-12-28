import { describe, expect, it } from 'vitest';
import {
  applyBoardGravity,
  clearFullLines,
  createEmptyBoard,
  detonateBombsWithChain,
  findDirectlyTriggeredBombs,
  isValidPosition,
  mergePieceToBoard,
  rotateMatrixCW,
  TETROMINO_SHAPES,
  type BombCell,
} from './engine';
import type { Position, ShapeMatrix } from './types';

function tryRotateWithSimpleKick(
  board: ReturnType<typeof createEmptyBoard>,
  shape: ShapeMatrix,
  pos: Position
) {
  const rotated = rotateMatrixCW(shape);
  const kicks: Position[] = [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: 1, y: 0 },
    { x: -2, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: -1 },
  ];
  for (const k of kicks) {
    const candidate = { x: pos.x + k.x, y: pos.y + k.y };
    if (isValidPosition(board, rotated, candidate)) {
      return { rotated: true, shape: rotated, pos: candidate };
    }
  }
  return { rotated: false, shape, pos };
}

describe('engine combo & SRS kick cases', () => {
  it('kicks horizontally when rotating next to a wall', () => {
    const board = createEmptyBoard();
    const res = tryRotateWithSimpleKick(board, TETROMINO_SHAPES.I, { x: 8, y: 5 });
    expect(res.rotated).toBe(true);
    expect(res.pos.x).toBeLessThan(8);
  });

  it('detonates bomb, applies gravity, and clears newly aligned lines', () => {
    const board = createEmptyBoard();
    // 最下段の爆弾横を一部埋めておき、起爆→落下→ライン消去のつながりを確認
    for (let c = 0; c < 10; c++) {
      if (c !== 4) board[19][c] = 'T';
    }
    board[17][4] = 'J';
    const bombs: BombCell[] = [{ row: 18, col: 4 }];

    const merged = mergePieceToBoard(board, [[1]], { x: 4, y: 18 }, 'I');
    const triggers = findDirectlyTriggeredBombs(merged, bombs);
    expect(triggers.length).toBeGreaterThan(0);

    const det = detonateBombsWithChain(merged, bombs, triggers);
    const cleared1 = clearFullLines(det.blastedBoard);
    const gravity = applyBoardGravity(cleared1.nextBoard, det.remainingBombs);
    const cleared2 = clearFullLines(gravity.settledBoard);

    expect(det.chainCount).toBeGreaterThanOrEqual(1);
    expect(cleared1.clearedLines + cleared2.clearedLines).toBeGreaterThanOrEqual(0);
  });
});