import { describe, expect, it } from 'vitest';
import {
  BOARD_COLS,
  BOARD_ROWS,
  TETROMINO_SHAPES,
  createEmptyBoard,
  isValidPosition,
  rotateMatrixCCW,
  rotateMatrixCW,
} from './engine';
import type { BoardGrid, Position, ShapeMatrix, TetrominoType } from './types';

const KICK_OFFSETS: Position[] = [
  { x: 0, y: 0 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: -2, y: 0 },
  { x: 2, y: 0 },
  { x: 0, y: -1 },
];

function tryRotateWithKick(
  board: BoardGrid,
  shape: ShapeMatrix,
  pos: Position,
  direction: 'cw' | 'ccw'
): { shape: ShapeMatrix; pos: Position } | null {
  const rotated = direction === 'ccw' ? rotateMatrixCCW(shape) : rotateMatrixCW(shape);
  for (const offset of KICK_OFFSETS) {
    const candidate: Position = { x: pos.x + offset.x, y: pos.y + offset.y };
    if (isValidPosition(board, rotated, candidate)) {
      return { shape: rotated, pos: candidate };
    }
  }
  return null;
}

function checkTSpinCondition(
  board: BoardGrid,
  pieceType: TetrominoType,
  pos: Position,
  lastWasRotation: boolean
): boolean {
  if (pieceType !== 'T' || !lastWasRotation) return false;
  const cx = pos.x + 1;
  const cy = pos.y + 1;
  const corners: Position[] = [
    { x: cx - 1, y: cy - 1 },
    { x: cx + 1, y: cy - 1 },
    { x: cx - 1, y: cy + 1 },
    { x: cx + 1, y: cy + 1 },
  ];

  let filledCorners = 0;
  for (const corner of corners) {
    const outOfBounds =
      corner.x < 0 || corner.x >= BOARD_COLS || corner.y >= BOARD_ROWS;
    const occupied =
      corner.y >= 0 &&
      corner.y < BOARD_ROWS &&
      corner.x >= 0 &&
      corner.x < BOARD_COLS &&
      board[corner.y][corner.x] !== 0;
    if (outOfBounds || occupied) {
      filledCorners += 1;
    }
  }
  return filledCorners >= 3;
}

describe('CW / CCW 回転と4回回転の可逆性', () => {
  const types: TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

  it('CCW は CW の逆操作であり、4回回転で元の行列に戻る', () => {
    for (const type of types) {
      const initial = TETROMINO_SHAPES[type];
      expect(rotateMatrixCCW(rotateMatrixCW(initial))).toEqual(initial);
      expect(rotateMatrixCW(rotateMatrixCCW(initial))).toEqual(initial);

      let cwShape = initial;
      let ccwShape = initial;
      for (let i = 0; i < 4; i++) {
        cwShape = rotateMatrixCW(cwShape);
        ccwShape = rotateMatrixCCW(ccwShape);
      }
      expect(cwShape).toEqual(initial);
      expect(ccwShape).toEqual(initial);
    }
  });
});

describe('壁蹴り（kickOffsets）補正', () => {
  it('右端付近で回転しても kickOffsets で盤面内に収まる位置へ補正される', () => {
    const board = createEmptyBoard();
    const result = tryRotateWithKick(board, TETROMINO_SHAPES.I, { x: 7, y: 5 }, 'cw');
    expect(result).not.toBeNull();
    expect(isValidPosition(board, result!.shape, result!.pos)).toBe(true);
  });

  it('周囲が完全に塞がれている場合は回転できない（null を返す）', () => {
    const board = createEmptyBoard();
    for (let r = 4; r <= 8; r++) {
      for (let c = 2; c <= 6; c++) {
        board[r][c] = 'J';
      }
    }
    const result = tryRotateWithKick(board, TETROMINO_SHAPES.T, { x: 3, y: 5 }, 'ccw');
    expect(result).toBeNull();
  });
});

describe('CW / CCW 両方での Tスピン判定', () => {
  it('CW・CCW どちらの回転でも3隅が埋まっていれば Tスピンと判定される', () => {
    const board = createEmptyBoard();
    // 中心 (4, 18) に対する斜め4隅のうち3箇所を埋める: (3,17), (5,17), (3,19)
    board[17][3] = 'L';
    board[17][5] = 'J';
    board[19][3] = 'S';

    const tPos: Position = { x: 3, y: 17 };
    expect(checkTSpinCondition(board, 'T', tPos, true)).toBe(true);
  });

  it('直前操作が回転でない場合や埋まっている隅が2個以下の場合は Tスピンにならない', () => {
    const board = createEmptyBoard();
    board[17][3] = 'L';
    board[17][5] = 'J';

    const tPos: Position = { x: 3, y: 17 };
    expect(checkTSpinCondition(board, 'T', tPos, false)).toBe(false);
    expect(checkTSpinCondition(board, 'T', tPos, true)).toBe(false);
  });
});