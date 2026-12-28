export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export type CellValue = 0 | TetrominoType;

export type BoardGrid = CellValue[][];

export type ShapeMatrix = (0 | 1)[][];

export interface Position {
  x: number;
  y: number;
}

export interface ActivePiece {
  type: TetrominoType;
  shape: ShapeMatrix;
  pos: Position;
}

export type GameStatus = 'idle' | 'playing' | 'paused' | 'gameover';