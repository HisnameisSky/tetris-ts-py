import type { BoardGrid, CellValue, Position, ShapeMatrix, TetrominoType } from './types';

export const BOARD_ROWS = 20;
export const BOARD_COLS = 10;

export const ALL_TETROMINOS: readonly TetrominoType[] = [
  'I',
  'O',
  'T',
  'S',
  'Z',
  'J',
  'L',
];

export const TETROMINO_SHAPES: Record<TetrominoType, ShapeMatrix> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
};

export function createShuffledBag(): TetrominoType[] {
  const bag = [...ALL_TETROMINOS];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

export function drawNextPiece(
  queue: TetrominoType[],
  minQueueLength = 7
): {
  nextType: TetrominoType;
  nextQueue: TetrominoType[];
} {
  const workingQueue = [...queue];

  while (workingQueue.length < minQueueLength + 1) {
    workingQueue.push(...createShuffledBag());
  }

  const nextType = workingQueue.shift()!;
  return {
    nextType,
    nextQueue: workingQueue,
  };
}

export function getGhostPosition(
  board: BoardGrid,
  shape: ShapeMatrix,
  currentPos: Position
): Position {
  let ghostY = currentPos.y;

  while (isValidPosition(board, shape, { x: currentPos.x, y: ghostY + 1 })) {
    ghostY += 1;
  }

  return {
    x: currentPos.x,
    y: ghostY,
  };
}

export function createEmptyBoard(): BoardGrid {
  return Array.from({ length: BOARD_ROWS }, () =>
    Array.from<CellValue>({ length: BOARD_COLS }).fill(0)
  );
}

export function rotateMatrixCW(matrix: ShapeMatrix): ShapeMatrix {
  const size = matrix.length;
  return Array.from({ length: size }, (_, rowIdx) =>
    Array.from({ length: size }, (__, colIdx) => matrix[size - 1 - colIdx][rowIdx])
  );
}

export function rotateMatrixCCW(matrix: ShapeMatrix): ShapeMatrix {
  const size = matrix.length;
  return Array.from({ length: size }, (_, rowIdx) =>
    Array.from({ length: size }, (__, colIdx) => matrix[colIdx][size - 1 - rowIdx])
  );
}

export function isValidPosition(
  board: BoardGrid,
  shape: ShapeMatrix,
  pos: Position
): boolean {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c] === 0) continue;

      const targetX = pos.x + c;
      const targetY = pos.y + r;

      if (targetX < 0 || targetX >= BOARD_COLS || targetY >= BOARD_ROWS) {
        return false;
      }

      if (targetY < 0) continue;

      if (board[targetY][targetX] !== 0) {
        return false;
      }
    }
  }
  return true;
}

export function mergePieceToBoard(
  board: BoardGrid,
  shape: ShapeMatrix,
  pos: Position,
  type: TetrominoType
): BoardGrid {
  const nextBoard = board.map(row => [...row]);

  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c] === 0) continue;

      const targetX = pos.x + c;
      const targetY = pos.y + r;

      if (targetY >= 0 && targetY < BOARD_ROWS && targetX >= 0 && targetX < BOARD_COLS) {
        nextBoard[targetY][targetX] = type;
      }
    }
  }

  return nextBoard;
}

export function clearFullLines(board: BoardGrid): {
  nextBoard: BoardGrid;
  clearedLines: number;
} {
  const isFilledCell = (cell: unknown): boolean =>
    cell !== 0 && cell !== '' && cell !== null && cell !== undefined;

  const remainingRows = board.filter(row => !row.every(isFilledCell));
  const clearedLines = BOARD_ROWS - remainingRows.length;

  if (clearedLines <= 0) {
    return {
      nextBoard: board.map(row => [...row]),
      clearedLines: 0,
    };
  }

  const emptyRows: BoardGrid = Array.from({ length: clearedLines }, () =>
    Array.from<CellValue>({ length: BOARD_COLS }).fill(0)
  );

  return {
    nextBoard: [...emptyRows, ...remainingRows.map(row => [...row])],
    clearedLines,
  };
}

export function spawnPiece(
  board: BoardGrid,
  queue: TetrominoType[],
  spawnX = 3,
  spawnY = -1
): {
  piece: { type: TetrominoType; shape: ShapeMatrix; pos: Position };
  ghostPos: Position;
  nextQueue: TetrominoType[];
  isGameOver: boolean;
} {
  const { nextType, nextQueue } = drawNextPiece(queue);
  const shape = TETROMINO_SHAPES[nextType];
  const pos: Position = { x: spawnX, y: spawnY };
  const ghostPos = getGhostPosition(board, shape, pos);
  const isGameOver = !isValidPosition(board, shape, pos);

  return {
    piece: { type: nextType, shape, pos },
    ghostPos,
    nextQueue,
    isGameOver,
  };
}


export type BombKind = 'normal' | 'cross' | 'bottom';

export interface BombCell {
  row: number;
  col: number;
  kind?: BombKind;
}

export function bombKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function createInitialBombs(count = 2): BombCell[] {
  const bombs: BombCell[] = [];
  const used = new Set<string>();
  // 下半分（row 12〜18）の空きマスあたりに配置して、ライン揃えを狙いやすくする
  let safety = 0;
  while (bombs.length < count && safety < 100) {
    safety += 1;
    const row = Math.floor(Math.random() * (BOARD_ROWS - 2 - 12 + 1)) + 12;
    const col = Math.floor(Math.random() * BOARD_COLS);
    const key = bombKey(row, col);
    if (!used.has(key)) {
      used.add(key);
      bombs.push({ row, col });
    }
  }
  return bombs;
}

export function spawnExtraBomb(board: BoardGrid, existingBombs: BombCell[]): BombCell[] {
  const existingSet = new Set(existingBombs.map(b => bombKey(b.row, b.col)));
  const candidates: BombCell[] = [];

  for (let r = 8; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const key = bombKey(r, c);
      if (!existingSet.has(key) && board[r][c] === 0) {
        candidates.push({ row: r, col: c });
      }
    }
  }

  if (candidates.length === 0) return existingBombs;
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  return [...existingBombs, picked];
}

export function didClearIncludeBomb(
  boardBeforeClear: BoardGrid,
  bombs: BombCell[]
): boolean {
  const isFilledCell = (cell: unknown): boolean =>
    cell !== 0 && cell !== '' && cell !== null && cell !== undefined;

  const fullRowIndices = new Set<number>();
  for (let r = 0; r < BOARD_ROWS; r++) {
    if (boardBeforeClear[r].every(isFilledCell)) {
      fullRowIndices.add(r);
    }
  }

  return bombs.some(b => fullRowIndices.has(b.row));
}

export function blastHighestPeak3x3(
  board: BoardGrid,
  bombs: BombCell[]
): {
  blastedBoard: BoardGrid;
  remainingBombs: BombCell[];
  center: Position;
  clearedCount: number;
} {
  let highestRow = BOARD_ROWS;
  let peakCol = Math.floor(BOARD_COLS / 2);

  for (let c = 0; c < BOARD_COLS; c++) {
    for (let r = 0; r < BOARD_ROWS; r++) {
      if (board[r][c] !== 0) {
        if (r < highestRow) {
          highestRow = r;
          peakCol = c;
        }
        break;
      }
    }
  }

  const centerRow = highestRow < BOARD_ROWS ? Math.min(BOARD_ROWS - 2, Math.max(1, highestRow + 1)) : 14;
  const centerCol = Math.min(BOARD_COLS - 2, Math.max(1, peakCol));

  const blastedBoard = board.map(row => [...row]);
  let clearedCount = 0;

  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const tr = centerRow + dr;
      const tc = centerCol + dc;
      if (tr >= 0 && tr < BOARD_ROWS && tc >= 0 && tc < BOARD_COLS) {
        if (blastedBoard[tr][tc] !== 0) {
          clearedCount += 1;
        }
        blastedBoard[tr][tc] = 0;
      }
    }
  }

  const remainingBombs = bombs.filter(
    b => Math.abs(b.row - centerRow) > 1 || Math.abs(b.col - centerCol) > 1
  );

  return {
    blastedBoard,
    remainingBombs,
    center: { x: centerCol, y: centerRow },
    clearedCount,
  };
}

export function findDirectlyTriggeredBombs(
  mergedBoard: BoardGrid,
  bombs: BombCell[]
): BombCell[] {
  return bombs.filter(b => {
    const aboveRow = b.row - 1;
    if (aboveRow < 0 || aboveRow >= BOARD_ROWS) return false;
    return mergedBoard[aboveRow][b.col] !== 0;
  });
}

export function detonateBombsWithChain(
  board: BoardGrid,
  allBombs: BombCell[],
  initialTriggers: BombCell[]
): {
  blastedBoard: BoardGrid;
  remainingBombs: BombCell[];
  blastedCenters: Position[];
  chainCount: number;
  clearedCount: number;
} {
  const blastedBoard = board.map(row => [...row]);
  const triggeredKeys = new Set<string>();
  const queue: BombCell[] = [...initialTriggers];
  const blastedCenters: Position[] = [];
  let clearedCount = 0;

  while (queue.length > 0) {
    const current = queue.shift()!;
    const key = bombKey(current.row, current.col);
    if (triggeredKeys.has(key)) continue;
    triggeredKeys.add(key);

    blastedCenters.push({ x: current.col, y: current.row });

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const tr = current.row + dr;
        const tc = current.col + dc;
        if (tr >= 0 && tr < BOARD_ROWS && tc >= 0 && tc < BOARD_COLS) {
          if (blastedBoard[tr][tc] !== 0) {
            clearedCount += 1;
          }
          blastedBoard[tr][tc] = 0;
        }
      }
    }

    // 爆破範囲（3x3）に含まれた他の爆弾を連鎖キューに追加
    for (const candidate of allBombs) {
      const cKey = bombKey(candidate.row, candidate.col);
      if (
        !triggeredKeys.has(cKey) &&
        Math.abs(candidate.row - current.row) <= 1 &&
        Math.abs(candidate.col - current.col) <= 1
      ) {
        queue.push(candidate);
      }
    }
  }

  const remainingBombs = allBombs.filter(b => !triggeredKeys.has(bombKey(b.row, b.col)));

  return {
    blastedBoard,
    remainingBombs,
    blastedCenters,
    chainCount: triggeredKeys.size,
    clearedCount,
  };
}

export function applyBoardGravity(
  board: BoardGrid,
  bombs: BombCell[]
): {
  settledBoard: BoardGrid;
  settledBombs: BombCell[];
} {
  const settledBoard: BoardGrid = Array.from({ length: BOARD_ROWS }, () =>
    Array.from<CellValue>({ length: BOARD_COLS }).fill(0)
  );
  const bombMap = new Map<string, BombCell>();
  for (const b of bombs) {
    bombMap.set(bombKey(b.row, b.col), b);
  }
  const settledBombs: BombCell[] = [];

  for (let c = 0; c < BOARD_COLS; c++) {
    let writeRow = BOARD_ROWS - 1;
    for (let r = BOARD_ROWS - 1; r >= 0; r--) {
      const cell = board[r][c];
      const bomb = bombMap.get(bombKey(r, c));

      if (cell !== 0) {
        settledBoard[writeRow][c] = cell;
        if (bomb) {
          settledBombs.push({ row: writeRow, col: c });
        }
        writeRow -= 1;
      } else if (bomb) {
        settledBombs.push({ row: writeRow, col: c });
        writeRow -= 1;
      }
    }
  }

  return {
    settledBoard,
    settledBombs,
  };
}
