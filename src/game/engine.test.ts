import { describe, expect, it } from 'vitest';
import {
  BOARD_COLS,
  BOARD_ROWS,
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

describe('game engine core rules', () => {
  it('clearFullLines: 揃った行を消去して上のブロックを下に詰める', () => {
    const board = createEmptyBoard();
    // 最下行をすべて埋める
    for (let c = 0; c < BOARD_COLS; c++) {
      board[BOARD_ROWS - 1][c] = 'I';
    }
    // 1つ上の行に目印ブロックを置く
    board[BOARD_ROWS - 2][0] = 'T';

    const { nextBoard, clearedLines } = clearFullLines(board);

    expect(clearedLines).toBe(1);
    expect(nextBoard[BOARD_ROWS - 1][0]).toBe('T');
    expect(nextBoard[BOARD_ROWS - 2][0]).toBe(0);
  });

  it('isValidPosition & rotateMatrixCW: 壁外判定と回転が正しく動く', () => {
    const board = createEmptyBoard();
    const tShape = TETROMINO_SHAPES.T;

    expect(isValidPosition(board, tShape, { x: 3, y: 0 })).toBe(true);
    expect(isValidPosition(board, tShape, { x: -1, y: 0 })).toBe(false);
    expect(isValidPosition(board, tShape, { x: 0, y: BOARD_ROWS - 1 })).toBe(false);

    const rotated = rotateMatrixCW(tShape);
    expect(rotated).toEqual([
      [0, 1, 0],
      [0, 1, 1],
      [0, 1, 0],
    ]);
  });
  //

  it('detonateBombsWithChain: 真上への配置で起爆し、3x3内の別爆弾へ連鎖する', () => {
    const board = createEmptyBoard();
    const bombs = [
      { row: 18, col: 4 },
      { row: 17, col: 5 }, // 1つ目の3x3範囲内にある2つ目の爆弾
    ];
    board[18][4] = 'O';
    board[17][5] = 'S';

    // 1つ目の爆弾 (row: 18, col: 4) の真上 (x: 4, y: 17) にブロックを置く
    const merged = mergePieceToBoard(board, [[1]], { x: 4, y: 17 }, 'Z');
    const triggers = findDirectlyTriggeredBombs(merged, bombs);
    expect(triggers).toHaveLength(1);

    const result = detonateBombsWithChain(merged, bombs, triggers);
    expect(result.chainCount).toBe(2);
    expect(result.remainingBombs).toHaveLength(0);
    expect(result.blastedBoard[18][4]).toBe(0);
    expect(result.blastedBoard[17][5]).toBe(0);
  });

  //

  it('applyBoardGravity: 宙に浮いたブロックと爆弾が一緒に下まで落ちる', () => {
    const board = createEmptyBoard();
    board[15][2] = 'L';
    board[16][2] = 'J'; // このセルに爆弾がある想定
    const bombs = [{ row: 16, col: 2 }];

    const { settledBoard, settledBombs } = applyBoardGravity(board, bombs);

    expect(settledBoard[BOARD_ROWS - 1][2]).toBe('J');
    expect(settledBoard[BOARD_ROWS - 2][2]).toBe('L');
    expect(settledBombs).toEqual([{ row: BOARD_ROWS - 1, col: 2 }]);
  });
});


describe('engine bomb chain and multi-stage clear', () => {
  it('detonateBombsWithChain: 3x3範囲内の爆弾を連鎖起爆し、対象ブロックを消去する', () => {
    const board = createEmptyBoard();
    board[18][4] = 'T';
    board[18][5] = 'I';
    board[17][6] = 'L';

    const bombA: BombCell = { row: 18, col: 4 };
    const bombB: BombCell = { row: 17, col: 5 }; // (18, 4) の 3x3 内に位置
    const bombFar: BombCell = { row: 10, col: 0 };

    const result = detonateBombsWithChain(board, [bombA, bombB, bombFar], [bombA]);

    expect(result.chainCount).toBe(2);
    expect(result.blastedBoard[18][4]).toBe(0);
    expect(result.blastedBoard[18][5]).toBe(0);
    expect(result.blastedBoard[17][6]).toBe(0);
    expect(result.remainingBombs).toEqual([bombFar]);
  });

  it('ライン消去＋重力落下後に、新しいラインが揃って2段階消去できる', () => {
    const board = createEmptyBoard();

    // row 19 は col 2 だけ空けておき、落下後に col 2 が埋まって 1 ライン揃う状態を作る
    for (let c = 0; c < BOARD_COLS; c++) {
      if (c !== 2) {
        board[19][c] = 'I';
      }
    }

    // row 18 は全列埋めておき、最初の clearFullLines で消えるようにする
    for (let c = 0; c < BOARD_COLS; c++) {
      board[18][c] = 'T';
    }

    // row 17 の col 2 にブロックを置いておくと、row 18 消去＋重力で row 19 の col 2 に落ちる
    board[17][2] = 'O';

    const firstClear = clearFullLines(board);
    expect(firstClear.clearedLines).toBe(1);

    const gravity = applyBoardGravity(firstClear.nextBoard, []);
    expect(gravity.settledBoard[BOARD_ROWS - 1][2]).toBe('O');

    const secondClear = clearFullLines(gravity.settledBoard);
    expect(secondClear.clearedLines).toBe(1);
  });
});