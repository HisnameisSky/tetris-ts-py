import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActivePiece,
  BoardGrid,
  CellValue,
  GameStatus,
  Position,
  TetrominoType,
} from './game/types';
import {
  BOARD_COLS,
  BOARD_ROWS,
  TETROMINO_SHAPES,
  applyBoardGravity,
  bombKey,
  clearFullLines,
  createEmptyBoard,
  createInitialBombs,
  getGhostPosition,
  isValidPosition,
  mergePieceToBoard,
  rotateMatrixCW,
  rotateMatrixCCW,
  spawnExtraBomb,
  spawnPiece,
  type BombCell,
  detonateBombsWithChain,
  findDirectlyTriggeredBombs,
} from './game/engine';
import { THEMES, type ThemeMode } from './constants/theme';
import { PiecePreviewBox } from './components/PiecePreviewBox';
import { AnalyzerPanel } from './components/AnalyzerPanel';
import { HistoryPanel } from './components/HistoryPanel';
import {
  STORAGE_HIGH_SCORE_KEY,
  STORAGE_HISTORY_KEY,
  STORAGE_SHOW_MOVE_GUIDE_KEY,
  DAS_ARR_PRESETS,
  type DasArrPresetKey,
  loadHighScore,
  loadHistory,
  type PlayHistoryItem,
  clampDasMs,
  clampArrMs,
  loadControlSettings,
  saveControlSettings,
  type CcwKeyPreset,
  loadShowMoveGuide,
} from './utils/storage';
import { soundEngine } from './utils/sound';
import { useGameControls } from './hooks/useGameControls';
import { useAnalyzerPolling } from './hooks/useAnalyzerPolling';
import { parseBestMoveSuggestion } from './utils/bestMoveSuggestion';

const LINE_CLEAR_BASE_POINTS: Record<number, number> = {
  1: 100,
  2: 300,
  3: 500,
  4: 800,
};

const formatDuration = (ms: number) => {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
};

type GameMode = 'endless' | 'sprint40' | 'timeattack120';

const MODE_LABELS: Record<GameMode, string> = {
  endless: 'エンドレス',
  sprint40: '40L スプリント',
  timeattack120: '2分 タイムアタック',
};

const SPRINT_TARGET_LINES = 40;
const TIME_ATTACK_DURATION_MS = 120_000;
const MAX_LOCK_RESETS = 15;


interface ClearBanner {
  id: number;
  text: string;
  points: number;
  breakdown: string[];
  accent?: 'tspin' | 'b2b' | 'bomb' | 'normal';
}

export function App() {
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  const [board, setBoard] = useState<BoardGrid>(() => createEmptyBoard());
  const [queue, setQueue] = useState<TetrominoType[]>([]);
  const [piece, setPiece] = useState<ActivePiece | null>(null);
  const [holdPiece, setHoldPiece] = useState<TetrominoType | null>(null);
  const [canHold, setCanHold] = useState<boolean>(true);
  const [linesClearedTotal, setLinesClearedTotal] = useState(0);
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [flashBoard, setFlashBoard] = useState<boolean>(false);
  const [clearBanner, setClearBanner] = useState<ClearBanner | null>(null);
  const [highScore, setHighScore] = useState<number>(() => loadHighScore());
  const [history, setHistory] = useState<PlayHistoryItem[]>(() => loadHistory());
  const [status, setStatus] = useState<GameStatus>('idle');
  const [gameMode, setGameMode] = useState<GameMode>('endless');
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [finishReason, setFinishReason] = useState<
    'gameover' | 'sprint_clear' | 'time_up' | null
  >(null);
  const [showMoveGuide, setShowMoveGuide] = useState<boolean>(() => loadShowMoveGuide());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SHOW_MOVE_GUIDE_KEY, String(showMoveGuide));
    } catch {
      // ignore
    }
  }, [showMoveGuide]);

  const remainingMs = useMemo(
    () => Math.max(0, TIME_ATTACK_DURATION_MS - elapsedMs),
    [elapsedMs]
  );

  const [startLevel, setStartLevel] = useState<number>(1);
  const [score, setScore] = useState(0);
  const [bombs, setBombs] = useState<BombCell[]>([]);
  const [scoreBoostLeft, setScoreBoostLeft] = useState<number>(0);
  const [comboCount, setComboCount] = useState<number>(0);
  const [blastZone, setBlastZone] = useState<{
    centers: Position[];
    chainCount: number;
    id: number;
  } | null>(null);

  const elapsedMsRef = useRef<number>(0);

    useEffect(() => {
      elapsedMsRef.current = elapsedMs;
    }, [elapsedMs]);

  const lastWasRotationRef = useRef<boolean>(false);
  const [b2bStreak, setB2bStreak] = useState<number>(0);
  const [dasArrPreset, setDasArrPreset] = useState<DasArrPresetKey>(
    () => loadControlSettings().dasArrPreset
  );
  const [customDasMs, setCustomDasMs] = useState<number>(
    () => loadControlSettings().customDasMs
  );
  const [customArrMs, setCustomArrMs] = useState<number>(
    () => loadControlSettings().customArrMs
  );
  const [ccwKey, setCcwKey] = useState<CcwKeyPreset>(
    () => loadControlSettings().ccwKey
  );

  const activeDasArr = useMemo(() => {
    if (dasArrPreset === 'custom') {
      return {
        dasMs: clampDasMs(customDasMs),
        arrMs: clampArrMs(customArrMs),
      };
    }
    return DAS_ARR_PRESETS[dasArrPreset];
  }, [customArrMs, customDasMs, dasArrPreset]);

  useEffect(() => {
    saveControlSettings({
      dasArrPreset,
      customDasMs,
      customArrMs,
      ccwKey,
    });
  }, [ccwKey, customArrMs, customDasMs, dasArrPreset]);

  const palette = THEMES[theme];
  const recordedRunIdRef = useRef<string | null>(null);
  const lockTimerRef = useRef<number | null>(null);
  const lockResetsRef = useRef<number>(0);
  const latestRunMetaRef = useRef({
    score: 0,
    lines: 0,
    level: 1,
    rank: undefined as string | undefined,
    comment: undefined as string | undefined,
  });

  const level = useMemo(
    () => startLevel + Math.floor(linesClearedTotal / 5),
    [startLevel, linesClearedTotal]
  );

  const {
    pyConnected,
    analysis,
    analysisNotice,
    moveFeedback,
    retryAnalysis,
    resetAnalysisFeedback,
  } = useAnalyzerPolling({
    status,
    board,
    score,
    lines: linesClearedTotal,
    piece,
    queue,
    bombs,
    comboCount,
    scoreBoostLeft,
  });

  useEffect(() => {
    latestRunMetaRef.current = {
      score,
      lines: linesClearedTotal,
      level,
      rank: analysis?.rank,
      comment: analysis?.review_comment,
    };
  }, [analysis?.rank, analysis?.review_comment, level, linesClearedTotal, score]);

  const suggestedMove = useMemo(
    () =>
      status === 'playing' && piece
        ? parseBestMoveSuggestion(analysis?.best_move, analysis)
        : { col: null, tags: [] },
    [analysis, piece, status]
  );

  const dropIntervalMs = useMemo(
    () => Math.max(120, 700 - (level - 1) * 65),
    [level]
  );

  const nextThree = useMemo(() => queue.slice(0, 3), [queue]);

  const bombSet = useMemo(
    () => new Set(bombs.map(b => bombKey(b.row, b.col))),
    [bombs]
  );

  const ghostPos: Position | null = useMemo(() => {
    if (!piece) return null;
    return getGhostPosition(board, piece.shape, piece.pos);
  }, [board, piece]);

  const previewBlastCenters: Position[] = useMemo(() => {
    if (status !== 'playing' || !piece || !ghostPos) return [];
    const ghostMerged = mergePieceToBoard(board, piece.shape, ghostPos, piece.type);
    const triggered = findDirectlyTriggeredBombs(ghostMerged, bombs);
    if (triggered.length === 0) return [];
    const det = detonateBombsWithChain(ghostMerged, bombs, triggered);
    return det.blastedCenters;
  }, [board, bombs, ghostPos, piece, status]);

  const isBombPreviewOverGuide = useMemo(() => {
    if (!showMoveGuide || status !== 'playing' || suggestedMove.col === null) {
      return false;
    }
    return previewBlastCenters.some(
      center => Math.abs(suggestedMove.col! - center.x) <= 1
    );
  }, [previewBlastCenters, showMoveGuide, status, suggestedMove.col]);

  const clearLockTimer = useCallback(() => {
    if (lockTimerRef.current !== null) {
      window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = null;
    }
  }, []);

  const recordRunToStorage = useCallback(
    (
      finalScore: number,
      finalLines: number,
      rankLabel: string,
      commentText: string,
      finalLevel?: number
    ) => {
      if (finalScore <= 0) return;

      if (finalScore > highScore) {
        setHighScore(finalScore);
        localStorage.setItem(STORAGE_HIGH_SCORE_KEY, String(finalScore));
      }

      if (recordedRunIdRef.current !== null) {
        const targetId = recordedRunIdRef.current;
        setHistory(prev => {
          const updated = prev.map(item =>
            item.id === targetId
              ? { ...item, rank: rankLabel, comment: commentText }
              : item
          );
          localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(updated));
          return updated;
        });
        return;
      }

      const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      recordedRunIdRef.current = runId;

      const now = new Date();
      const timeStr = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const newItem: PlayHistoryItem = {
        id: runId,
        score: finalScore,
        lines: finalLines,
        level: finalLevel ?? level,
        rank: rankLabel,
        comment: commentText,
        playedAt: timeStr,
      };
      setHistory(prev => {
        const updated = [newItem, ...prev].slice(0, 5);
        localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(updated));
        return updated;
      });
    },
    [highScore, level]
  );

  const startNewGame = useCallback(() => {
    elapsedMsRef.current = 0;
    resetAnalysisFeedback();
    clearLockTimer();
    lockResetsRef.current = 0;
    const empty = createEmptyBoard();
    const spawned = spawnPiece(empty, []);
    recordedRunIdRef.current = null;
    setBoard(empty);
    setPiece(spawned.piece);
    setQueue(spawned.nextQueue);
    setHoldPiece(null);
    setCanHold(true);
    setScore(0);
    setLinesClearedTotal(0);
    setClearBanner(null);
    setStatus(spawned.isGameOver ? 'gameover' : 'playing');
    lastWasRotationRef.current = false;
    setB2bStreak(0);
    setElapsedMs(0);
    setFinishReason(null);

    const initialBombs = createInitialBombs(2);
    setBombs(initialBombs);
    setScoreBoostLeft(0);
    setComboCount(0);
  }, [clearLockTimer, resetAnalysisFeedback]);

  const togglePause = useCallback(() => {
    clearLockTimer();
    setStatus(prev => {
      if (prev === 'playing') return 'paused';
      if (prev === 'paused') return 'playing';
      return prev;
    });
  }, [clearLockTimer]);

  const holdCurrentPiece = useCallback(() => {
    if (status !== 'playing' || !piece || !canHold) return;
    clearLockTimer();
    lockResetsRef.current = 0;

    const currentType = piece.type;
    if (holdPiece === null) {
      const spawned = spawnPiece(board, queue);
      setHoldPiece(currentType);
      setQueue(spawned.nextQueue);
      setCanHold(false);
      if (spawned.isGameOver) {
        setPiece(null);
        setStatus('gameover');
      } else {
        setPiece(spawned.piece);
      }
    } else {
      const swapType = holdPiece;
      const shape = TETROMINO_SHAPES[swapType];
      const pos: Position = { x: 3, y: -1 };
      setHoldPiece(currentType);
      setCanHold(false);
      if (!isValidPosition(board, shape, pos)) {
        setPiece(null);
        setStatus('gameover');
      } else {
        setPiece({ type: swapType, shape, pos });
      }
    }
  }, [board, canHold, clearLockTimer, holdPiece, piece, queue, status]);

  const lockAndSpawnNext = useCallback(
    (
      currentBoard: BoardGrid,
      currentPiece: ActivePiece,
      currentQueue: TetrominoType[],
      bonusPoints = 0
    ) => {
      clearLockTimer();
      lockResetsRef.current = 0;

      const merged = mergePieceToBoard(
        currentBoard,
        currentPiece.shape,
        currentPiece.pos,
        currentPiece.type
      );
      const directTriggers = findDirectlyTriggeredBombs(merged, bombs);
      const directTriggerKeys = new Set(directTriggers.map(b => bombKey(b.row, b.col)));

      const lineClearedRowIndices = new Set<number>();
      for (let r = 0; r < BOARD_ROWS; r++) {
        if (merged[r].every(cell => cell !== 0)) {
          lineClearedRowIndices.add(r);
        }
      }

      const lineTriggers =
        lineClearedRowIndices.size > 0
          ? bombs.filter(
              b => lineClearedRowIndices.has(b.row) && !directTriggerKeys.has(bombKey(b.row, b.col))
            )
          : [];

      const initialTriggers = [...directTriggers, ...lineTriggers];

      let boardAfterBomb = merged;
      let remainingBombsAfterBomb = bombs;
      let triggeredBomb = false;
      let chainCount = 0;
      let activeBoostLeft = scoreBoostLeft;

      let isTSpin = false;
      if (currentPiece.type === 'T' && lastWasRotationRef.current) {
        const cx = currentPiece.pos.x + 1;
        const cy = currentPiece.pos.y + 1;
        const corners: Position[] = [
          { x: cx - 1, y: cy - 1 },
          { x: cx + 1, y: cy - 1 },
          { x: cx - 1, y: cy + 1 },
          { x: cx + 1, y: cy + 1 },
        ];
        let filledCorners = 0;
        for (const corner of corners) {
          const outOfBounds =
            corner.x < 0 ||
            corner.x >= BOARD_COLS ||
            corner.y >= BOARD_ROWS;
          const occupied =
            corner.y >= 0 &&
            corner.y < BOARD_ROWS &&
            corner.x >= 0 &&
            corner.x < BOARD_COLS &&
            merged[corner.y][corner.x] !== 0;
          if (outOfBounds || occupied) {
            filledCorners += 1;
          }
        }
        if (filledCorners >= 3) {
          isTSpin = true;
        }
      }
      lastWasRotationRef.current = false;

      if (initialTriggers.length > 0) {
        triggeredBomb = true;
        const detResult = detonateBombsWithChain(merged, bombs, initialTriggers);
        boardAfterBomb = detResult.blastedBoard;
        remainingBombsAfterBomb = detResult.remainingBombs;
        chainCount = detResult.chainCount;
        activeBoostLeft = Math.max(scoreBoostLeft, chainCount >= 2 ? 3 : 2);

        const zoneId = Date.now() + Math.random();
        setBlastZone({
          centers: detResult.blastedCenters,
          chainCount,
          id: zoneId,
        });
        window.setTimeout(() => {
          setBlastZone(prev => (prev?.id === zoneId ? null : prev));
        }, 450);
      }

      const { nextBoard: initialClearedBoard, clearedLines: initialClearedLines } =
        clearFullLines(boardAfterBomb);

      let workingBoard = initialClearedBoard;
      let workingBombs = remainingBombsAfterBomb;
      let totalClearedThisTurn = initialClearedLines;

      if (triggeredBomb || initialClearedLines > 0) {
        const gravity = applyBoardGravity(workingBoard, workingBombs);
        workingBoard = gravity.settledBoard;
        workingBombs = gravity.settledBombs;

        const afterGravityClear = clearFullLines(workingBoard);
        if (afterGravityClear.clearedLines > 0) {
          totalClearedThisTurn += afterGravityClear.clearedLines;
          const gravity2 = applyBoardGravity(afterGravityClear.nextBoard, workingBombs);
          workingBoard = gravity2.settledBoard;
          workingBombs = gravity2.settledBombs;
        }
      }

      const clearedLines = totalClearedThisTurn;
      const nextLines = linesClearedTotal + clearedLines;
      const nextCombo = clearedLines > 0 ? comboCount + 1 : 0;
      setComboCount(nextCombo);

      const isSpecialAction = isTSpin || clearedLines >= 4 || triggeredBomb;

      let nextB2b = b2bStreak;
      if (isSpecialAction) {
        nextB2b = b2bStreak + 1;
      } else if (clearedLines > 0) {
        nextB2b = 0;
      }
      setB2bStreak(nextB2b);

      const isB2BTriggered = isSpecialAction && nextB2b >= 2;
      const b2bBonusPoints = isB2BTriggered ? 250 * level : 0;
      const tspinBonusPoints = isTSpin ? (clearedLines > 0 ? 400 : 150) * level : 0;

      let nextBombs = workingBombs;
      if (triggeredBomb) {
        nextBombs = spawnExtraBomb(workingBoard, workingBombs);
      }

      const rawClearPoints =
        clearedLines > 0
          ? (LINE_CLEAR_BASE_POINTS[clearedLines] ?? clearedLines * 200) * level
          : 0;
      const comboBonusPoints = nextCombo >= 2 ? (nextCombo - 1) * 100 * level : 0;
      const chainBonusPoints = triggeredBomb ? chainCount * 150 * level : 0;
      const bonusTotal =
        comboBonusPoints + chainBonusPoints + b2bBonusPoints + tspinBonusPoints;

      const rawEarned = rawClearPoints + bonusTotal + bonusPoints;

      const boostedEarned =
        rawEarned > 0 && activeBoostLeft > 0
          ? Math.round(rawEarned * 1.5)
          : rawEarned;
      const bannerPoints =
        rawClearPoints > 0 || bonusTotal > 0
          ? activeBoostLeft > 0
            ? Math.round((rawClearPoints + bonusTotal) * 1.5)
            : rawClearPoints + bonusTotal
          : 0;

      const nextScore = score + boostedEarned;
      const lineLabel =
        clearedLines === 4
          ? 'TETRIS'
          : clearedLines === 3
            ? 'TRIPLE'
            : clearedLines === 2
              ? 'DOUBLE'
              : clearedLines === 1
                ? 'SINGLE'
                : '';

      const breakdown: string[] = [];
      if (rawClearPoints > 0) breakdown.push(`基本 +${rawClearPoints}`);
      if (tspinBonusPoints > 0) breakdown.push(`🌀 T-SPIN +${tspinBonusPoints}`);
      if (b2bBonusPoints > 0) breakdown.push(`⚡ B2B +${b2bBonusPoints}`);
      if (comboBonusPoints > 0) breakdown.push(`🔥 COMBO +${comboBonusPoints}`);
      if (chainBonusPoints > 0) breakdown.push(`💣 CHAIN +${chainBonusPoints}`);
      if (activeBoostLeft > 0 && rawEarned > 0) breakdown.push('1.5x 適用');

      if (triggeredBomb || clearedLines > 0) {
        if (clearedLines > 0) {
          const titleCore = isTSpin
            ? `T-SPIN ${lineLabel}`
            : clearedLines === 4
              ? 'TETRIS!'
              : clearedLines === 3
                ? 'TRIPLE!'
                : clearedLines === 2
                  ? 'DOUBLE!'
                  : 'CLEAR!';
          const prefixParts: string[] = [];
          if (isB2BTriggered) prefixParts.push(`⚡ B2B x${nextB2b}`);
          if (triggeredBomb) prefixParts.push(`💣 ${chainCount} CHAIN`);
          const title = [...prefixParts, titleCore].join(' · ');

          const id = Date.now() + Math.random();
          soundEngine.playLineClear(clearedLines, nextCombo, isSpecialAction);
          setFlashBoard(true);
          window.setTimeout(() => setFlashBoard(false), 160);
          setClearBanner({
            id,
            text: title,
            points: bannerPoints,
            breakdown,
            accent: isTSpin ? 'tspin' : isB2BTriggered ? 'b2b' : triggeredBomb ? 'bomb' : 'normal',
          });
          window.setTimeout(() => {
            setClearBanner(prev => (prev?.id === id ? null : prev));
          }, 1350);
          setLinesClearedTotal(nextLines);
        } else if (triggeredBomb) {
          const id = Date.now() + Math.random();
          const baseBombTitle =
            chainCount >= 2 ? `💣 ${chainCount} CHAIN!` : '💣 IGNITE!';
          const title = isB2BTriggered ? `⚡ B2B x${nextB2b} · ${baseBombTitle}` : baseBombTitle;
          soundEngine.playExplosion(chainCount);
          setFlashBoard(true);
          window.setTimeout(() => setFlashBoard(false), 160);
          setClearBanner({
            id,
            text: title,
            points: bannerPoints,
            breakdown,
            accent: isB2BTriggered ? 'b2b' : 'bomb',
          });
          window.setTimeout(() => {
            setClearBanner(prev => (prev?.id === id ? null : prev));
          }, 1350);
        }
      }

      if (rawEarned > 0 && activeBoostLeft > 0) {
        setScoreBoostLeft(Math.max(0, activeBoostLeft - 1));
      } else if (triggeredBomb) {
        setScoreBoostLeft(activeBoostLeft);
      }

      if (boostedEarned > 0) {
        setScore(nextScore);
        if (nextScore > highScore) {
          setHighScore(nextScore);
          localStorage.setItem(STORAGE_HIGH_SCORE_KEY, String(nextScore));
        }
      }

      setBombs(nextBombs);
      const spawned = spawnPiece(workingBoard, currentQueue);
      setBoard(workingBoard);
      setQueue(spawned.nextQueue);
      setCanHold(true);

      const fallbackRank =
        nextScore >= 3000 ? 'S' : nextScore >= 1500 ? 'A' : nextScore >= 600 ? 'B' : 'C';
      const fallbackComment = `${nextLines} ライン消去おつかれさま！次の1手も楽しんでいきましょう`;

      if (spawned.isGameOver) {
        setPiece(null);
        setStatus('gameover');
        recordRunToStorage(
          nextScore,
          nextLines,
          analysis?.rank ?? fallbackRank,
          analysis?.review_comment ?? fallbackComment
        );
      } else {
        setPiece(spawned.piece);
      }

      if (gameMode === 'sprint40' && nextLines >= SPRINT_TARGET_LINES) {
        clearLockTimer();
        setPiece(null);
        setFinishReason('sprint_clear');
        setStatus('gameover');
        recordRunToStorage(
          nextScore,
          nextLines,
          analysis?.rank ?? fallbackRank,
          `${formatDuration(elapsedMsRef.current)} で40ライン達成！`
        );
      }
    },
    [
      analysis?.rank,
      analysis?.review_comment,
      b2bStreak,
      bombs,
      clearLockTimer,
      comboCount,
      gameMode,
      highScore,
      level,
      linesClearedTotal,
      recordRunToStorage,
      score,
      scoreBoostLeft,
    ]
  );

  const refreshLockDelayIfGrounded = useCallback(
    (targetBoard: BoardGrid, targetPiece: ActivePiece) => {
      const isGrounded = !isValidPosition(targetBoard, targetPiece.shape, {
        x: targetPiece.pos.x,
        y: targetPiece.pos.y + 1,
      });
      if (isGrounded && lockResetsRef.current < MAX_LOCK_RESETS) {
        lockResetsRef.current += 1;
        clearLockTimer();
      }
    },
    [clearLockTimer]
  );

  const moveHorizontal = useCallback(
    (dx: -1 | 1) => {
      if (status !== 'playing' || !piece) return;
      const nextPos: Position = { x: piece.pos.x + dx, y: piece.pos.y };
      if (isValidPosition(board, piece.shape, nextPos)) {
        const nextPiece = { ...piece, pos: nextPos };
        setPiece(nextPiece);
        refreshLockDelayIfGrounded(board, nextPiece);
      }
    },
    [board, piece, refreshLockDelayIfGrounded, status]
  );

  const dashHorizontal = useCallback(
    (dx: -1 | 1) => {
      if (status !== 'playing' || !piece) return;
      let currentX = piece.pos.x;
      let moved = false;

      while (
        isValidPosition(board, piece.shape, {
          x: currentX + dx,
          y: piece.pos.y,
        })
      ) {
        currentX += dx;
        moved = true;
      }

      if (moved) {
        const nextPiece = {
          ...piece,
          pos: { x: currentX, y: piece.pos.y },
        };
        setPiece(nextPiece);
        refreshLockDelayIfGrounded(board, nextPiece);
      }
    },
    [board, piece, refreshLockDelayIfGrounded, status]
  );

  const softDrop = useCallback(
    (awardPoint = false) => {
      if (status !== 'playing' || !piece) return;
      const nextPos: Position = { x: piece.pos.x, y: piece.pos.y + 1 };
      if (isValidPosition(board, piece.shape, nextPos)) {
        setPiece({ ...piece, pos: nextPos });
        if (awardPoint) {
          setScore(prev => {
            const updated = prev + 1;
            if (updated > highScore) {
              setHighScore(updated);
              localStorage.setItem(STORAGE_HIGH_SCORE_KEY, String(updated));
            }
            return updated;
          });
        }
      } else {
        lockAndSpawnNext(board, piece, queue, 0);
      }
    },
    [board, highScore, lockAndSpawnNext, piece, queue, status]
  );

  const hardDrop = useCallback(() => {
    if (status !== 'playing' || !piece) return;
    const landingPos = getGhostPosition(board, piece.shape, piece.pos);
    const dropDistance = Math.max(0, landingPos.y - piece.pos.y);
    soundEngine.playHardDrop();
    lockAndSpawnNext(board, { ...piece, pos: landingPos }, queue, dropDistance * 2);
  }, [board, lockAndSpawnNext, piece, queue, status]);

  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => {
      softDrop(false);
    }, dropIntervalMs);
    return () => window.clearInterval(timer);
  }, [dropIntervalMs, softDrop, status]);

  const renderGrid = useMemo(() => {
    type RenderCell = { value: CellValue; isGhost: boolean };
    const grid: RenderCell[][] = board.map(row =>
      row.map(cell => ({ value: cell, isGhost: false }))
    );

    if (status === 'playing' && piece && ghostPos) {
      for (let r = 0; r < piece.shape.length; r++) {
        for (let c = 0; c < piece.shape[r].length; c++) {
          if (piece.shape[r][c] === 0) continue;
          const gx = ghostPos.x + c;
          const gy = ghostPos.y + r;
          if (gy >= 0 && gy < BOARD_ROWS && gx >= 0 && gx < BOARD_COLS && grid[gy][gx].value === 0) {
            grid[gy][gx] = { value: piece.type, isGhost: true };
          }
        }
      }
      for (let r = 0; r < piece.shape.length; r++) {
        for (let c = 0; c < piece.shape[r].length; c++) {
          if (piece.shape[r][c] === 0) continue;
          const ax = piece.pos.x + c;
          const ay = piece.pos.y + r;
          if (ay >= 0 && ay < BOARD_ROWS && ax >= 0 && ax < BOARD_COLS) {
            grid[ay][ax] = { value: piece.type, isGhost: false };
          }
        }
      }
    }
    return grid;
  }, [board, ghostPos, piece, status]);

  const secondaryAdvice = useMemo(() => {
    if (status !== 'playing' || !analysis) return null;
    if (analysis.bomb_advice) return analysis.bomb_advice;
    if (analysis.combo_advice) return analysis.combo_advice;
    if (moveFeedback) return moveFeedback;
    return null;
  }, [analysis, moveFeedback, status]);

  const clearHistory = useCallback(() => {
    if (!window.confirm('RECENT RUNS のプレイ履歴をすべて削除しますか？')) {
      return;
    }
    setHistory([]);
    localStorage.removeItem(STORAGE_HISTORY_KEY);
  }, []);

  const rotatePieceWithDirection = useCallback(
    (direction: 'cw' | 'ccw') => {
      if (status !== 'playing' || !piece) return;
      const rotated =
        direction === 'ccw' ? rotateMatrixCCW(piece.shape) : rotateMatrixCW(piece.shape);

      const kickOffsets: Position[] = [
        { x: 0, y: 0 },
        { x: -1, y: 0 },
        { x: 1, y: 0 },
        { x: -2, y: 0 },
        { x: 2, y: 0 },
        { x: 0, y: -1 },
      ];

      for (const offset of kickOffsets) {
        const candidatePos: Position = {
          x: piece.pos.x + offset.x,
          y: piece.pos.y + offset.y,
        };
        if (isValidPosition(board, rotated, candidatePos)) {
          lastWasRotationRef.current = true;
          const nextPiece = { ...piece, shape: rotated, pos: candidatePos };
          setPiece(nextPiece);
          refreshLockDelayIfGrounded(board, nextPiece);
          return;
        }
      }
    },
    [board, piece, refreshLockDelayIfGrounded, status]
  );

  useGameControls({
    status,
    onMoveHorizontal: useCallback(
      (dx: -1 | 1, isDash: boolean) => {
        if (isDash) {
          dashHorizontal(dx);
        } else {
          moveHorizontal(dx);
        }
      },
      [dashHorizontal, moveHorizontal]
    ),
    onSoftDrop: useCallback(() => {
      softDrop(true);
    }, [softDrop]),
    onRotate: useCallback(() => {
      rotatePieceWithDirection('cw');
    }, [rotatePieceWithDirection]),
    onRotateCCW: useCallback(() => {
      rotatePieceWithDirection('ccw');
    }, [rotatePieceWithDirection]),
    onHardDrop: hardDrop,
    onHold: holdCurrentPiece,
    onTogglePause: togglePause,
    repeatDelayMs: activeDasArr.dasMs,
    horizontalIntervalMs: activeDasArr.arrMs,
  });

  const dangerBarColor =
    theme === 'retro'
      ? '#0f380f'
      : analysis?.danger_level === 'HIGH'
        ? '#ef4444'
        : analysis?.danger_level === 'MEDIUM'
          ? '#f59e0b'
          : '#22c55e';

  useEffect(() => {
    if (status !== 'playing' || gameMode === 'endless') return;
    const timer = window.setInterval(() => {
      setElapsedMs(prev => {
        const next = prev + 100;
        if (gameMode === 'timeattack120' && next >= TIME_ATTACK_DURATION_MS) {
          window.clearInterval(timer);
          clearLockTimer();
          setPiece(null);
          setFinishReason('time_up');
          setStatus('gameover');

          const {
            score: finalScore,
            lines: finalLines,
            level: finalLevel,
            rank,
          } = latestRunMetaRef.current;

          const fallbackRank =
            finalScore >= 3000 ? 'S' : finalScore >= 1500 ? 'A' : finalScore >= 600 ? 'B' : 'C';

          recordRunToStorage(
            finalScore,
            finalLines,
            rank ?? fallbackRank,
            `2分タイムアタック終了！${finalLines} ライン消去（${finalScore} pt）`,
            finalLevel
          );
          return TIME_ATTACK_DURATION_MS;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [clearLockTimer, gameMode, recordRunToStorage, status]);

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        margin: '0 auto',
        background: palette.pageBg,
        color: palette.pageText,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
        boxSizing: 'border-box',
        fontFamily: theme === 'retro' ? 'monospace, sans-serif' : 'sans-serif',
        transition: 'background 0.2s ease, color 0.2s ease',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          width: '100%',
          maxWidth: 920,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            alignItems: 'center',
            marginBottom: 14,
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'center',
              justifyContent: 'center',
              flexWrap: 'wrap',
              fontSize: 12,
            }}
          >
            <h1 style={{ margin: 0, fontSize: 18, marginRight: 4 }}>TETRIS</h1>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>開始Lv:</span>
              <select
                value={startLevel}
                onChange={e => setStartLevel(Number(e.target.value))}
                style={{
                  background: palette.panelBg,
                  color: palette.pageText,
                  border: `1px solid ${palette.panelBorder}`,
                  borderRadius: 4,
                  padding: '2px 6px',
                  fontSize: 12,
                }}
              >
                <option value={1}>Lv.1 (通常)</option>
                <option value={3}>Lv.3</option>
                <option value={5}>Lv.5 (腕試し)</option>
                <option value={8}>Lv.8 (高速)</option>
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>モード:</span>
              <select
                value={gameMode}
                onChange={e => setGameMode(e.target.value as GameMode)}
                style={{
                  background: palette.panelBg,
                  color: palette.pageText,
                  border: `1px solid ${palette.panelBorder}`,
                  borderRadius: 4,
                  padding: '2px 6px',
                  fontSize: 12,
                }}
              >
                <option value="endless">{MODE_LABELS.endless}</option>
                <option value="sprint40">{MODE_LABELS.sprint40}</option>
                <option value="timeattack120">{MODE_LABELS.timeattack120}</option>
              </select>
            </label>

            {gameMode === 'sprint40' && (
              <span>
                Goal: {Math.min(linesClearedTotal, SPRINT_TARGET_LINES)}/{SPRINT_TARGET_LINES} · {formatDuration(elapsedMs)}
              </span>
            )}
            {gameMode === 'timeattack120' && (
              <span>残り: {formatDuration(remainingMs)}</span>
            )}

            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>DAS/ARR:</span>
              <select
                value={dasArrPreset}
                onChange={e => setDasArrPreset(e.target.value as DasArrPresetKey)}
                style={{
                  background: palette.panelBg,
                  color: palette.pageText,
                  border: `1px solid ${palette.panelBorder}`,
                  borderRadius: 4,
                  padding: '2px 6px',
                  fontSize: 12,
                }}
              >
                <option value="standard">150/55 (標準)</option>
                <option value="fast">110/40 (高速)</option>
                <option value="custom">カスタム</option>
              </select>
            </label>

            {dasArrPreset === 'custom' && (
              <>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span>DAS:</span>
                  <input
                    type="number"
                    min={40}
                    max={400}
                    step={5}
                    value={customDasMs}
                    onChange={e => setCustomDasMs(clampDasMs(Number(e.target.value)))}
                    style={{ width: 58, fontSize: 12 }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span>ARR:</span>
                  <input
                    type="number"
                    min={10}
                    max={150}
                    step={5}
                    value={customArrMs}
                    onChange={e => setCustomArrMs(clampArrMs(Number(e.target.value)))}
                    style={{ width: 54, fontSize: 12 }}
                  />
                </label>
              </>
            )}

            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>左回転(CCW):</span>
              <select
                value={ccwKey}
                onChange={e => setCcwKey(e.target.value as CcwKeyPreset)}
                style={{
                  background: palette.panelBg,
                  color: palette.pageText,
                  border: `1px solid ${palette.panelBorder}`,
                  borderRadius: 4,
                  padding: '2px 6px',
                  fontSize: 12,
                }}
              >
                <option value="ctrl_y">Ctrl / Y</option>
                <option value="z">Z</option>
                <option value="q">Q</option>
              </select>
            </label>

            <button type="button" onClick={startNewGame} style={{ fontSize: 12, padding: '4px 8px' }}>
              スタート / リスタート
            </button>
            {(status === 'playing' || status === 'paused') && (
              <button type="button" onClick={togglePause} style={{ fontSize: 12, padding: '4px 8px' }}>
                {status === 'paused' ? '再開 (P)' : '一時停止 (P)'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setTheme(prev => (prev === 'dark' ? 'retro' : 'dark'))}
              style={{ fontSize: 12, padding: '4px 8px' }}
            >
              {theme === 'dark' ? 'Dark' : 'Retro LCD'}
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled(prev => !prev)}
              style={{ fontSize: 12, padding: '4px 8px' }}
            >
              {soundEnabled ? '音 ON 🔊' : '音 OFF 🔇'}
            </button>
            <button
              type="button"
              onClick={() => setShowMoveGuide(prev => !prev)}
              style={{ fontSize: 12, padding: '4px 8px' }}
            >
              {showMoveGuide ? 'ガイド ON' : 'ガイド OFF'}
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              justifyContent: 'center',
              flexWrap: 'wrap',
              fontSize: 12,
              fontVariantNumeric: 'tabular-nums',
              background: palette.panelBg,
              border: `1px solid ${palette.panelBorder}`,
              borderRadius: 6,
              padding: '5px 12px',
            }}
          >
            <span>Lv.{level}</span>
            <span>Lines: {linesClearedTotal}</span>
            <span>Score: {score}</span>
            <span style={{ color: palette.accentText, fontWeight: 'bold' }}>
              Best: {highScore}
            </span>
            {scoreBoostLeft > 0 && (
              <span
                style={{
                  color: palette.accentText,
                  fontWeight: 'bold',
                  background: palette.subtleBoxBg,
                  padding: '1px 6px',
                  borderRadius: 4,
                }}
              >
                💣 1.5x (残{scoreBoostLeft})
              </span>
            )}
            {comboCount >= 2 && (
              <span
                style={{
                  color: palette.accentText,
                  fontWeight: 'bold',
                  background: palette.subtleBoxBg,
                  padding: '1px 6px',
                  borderRadius: 4,
                }}
              >
                🔥 {comboCount} COMBO
              </span>
            )}
            {b2bStreak >= 2 && (
              <span
                style={{
                  color: palette.accentText,
                  fontWeight: 'bold',
                  background: palette.subtleBoxBg,
                  padding: '1px 6px',
                  borderRadius: 4,
                }}
              >
                ⚡ B2B x{b2bStreak}
              </span>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 16,
            alignItems: 'flex-start',
            justifyContent: 'center',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 'bold', letterSpacing: 1, color: palette.mutedText }}>
              HOLD
            </div>
            <PiecePreviewBox type={holdPiece} label="C / Shift" palette={palette} dimmed={!canHold} />
          </div>

          <div style={{ position: 'relative' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${BOARD_COLS}, 22px)`,
                gap: 1,
                background: flashBoard ? '#f4f4f5' : palette.boardFrameBg,
                padding: 4,
                width: 'fit-content',
                transition: 'background 0.12s ease',
              }}
            >
              {renderGrid.map((row, rIdx) =>
                row.map((cell, cIdx) => {
                  const pieceType = cell.value;
                  const isSolidPiece = pieceType !== 0 && !cell.isGhost;
                  const isGhostCell = pieceType !== 0 && cell.isGhost;
                  const hasBomb = bombSet.has(bombKey(rIdx, cIdx));

                  const isInBlastZone =
                    blastZone !== null &&
                    blastZone.centers.some(
                      center =>
                        Math.abs(rIdx - center.y) <= 1 &&
                        Math.abs(cIdx - center.x) <= 1
                    );

                  const isPreviewBlast =
                    !isInBlastZone &&
                    previewBlastCenters.some(
                      center =>
                        Math.abs(rIdx - center.y) <= 1 &&
                        Math.abs(cIdx - center.x) <= 1
                    );

                  const isSuggestedCol =
                    showMoveGuide &&
                    status === 'playing' &&
                    suggestedMove.col !== null &&
                    cIdx === suggestedMove.col &&
                    !isSolidPiece &&
                    !isInBlastZone &&
                    !isPreviewBlast;

                  const pieceColor =
                    pieceType !== 0 ? palette.colors[pieceType] : undefined;

                  let cellBg = palette.emptyCellBg;
                  if (isSolidPiece && pieceColor) {
                    cellBg = pieceColor;
                  } else if (isGhostCell) {
                    cellBg = palette.ghostCellBg;
                  }

                  if (isSuggestedCol && cellBg === palette.emptyCellBg) {
                    cellBg =
                      theme === 'retro'
                        ? 'rgba(15, 56, 15, 0.22)'
                        : 'rgba(56, 189, 248, 0.14)';
                  }

                  if (isInBlastZone) {
                    cellBg = '#fde047';
                  } else if (isPreviewBlast) {
                    cellBg = isGhostCell
                      ? 'rgba(250, 204, 21, 0.28)'
                      : 'rgba(250, 204, 21, 0.16)';
                  }

                  let cellBorder = 'none';
                  if (isInBlastZone) {
                    cellBorder = '1px solid #ef4444';
                  } else if (isPreviewBlast) {
                    cellBorder = '1px dashed rgba(250, 204, 21, 0.85)';
                  } else if (isGhostCell && pieceColor) {
                    cellBorder = `1px dashed ${pieceColor}`;
                  }

                  return (
                    <div
                      key={`${rIdx}-${cIdx}`}
                      style={{
                        width: 22,
                        height: 22,
                        minWidth: 22,
                        minHeight: 22,
                        background: cellBg,
                        opacity: isGhostCell && !isInBlastZone ? 0.72 : 1,
                        boxSizing: 'border-box',
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 12,
                        lineHeight: 1,
                        border: cellBorder,
                        boxShadow: isInBlastZone
                          ? 'inset 0 0 8px rgba(239, 68, 68, 0.85)'
                          : isGhostCell && pieceColor
                            ? `inset 0 0 0 1px ${pieceColor}33`
                            : 'none',
                      }}
                    >
                      {isInBlastZone ? '💥' : hasBomb ? '💣' : null}
                    </div>
                  );
                })
              )}

              {(status === 'paused' || status === 'gameover') && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(0, 0, 0, 0.62)',
                    backdropFilter: 'blur(2px)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    padding: 16,
                    textAlign: 'center',
                    zIndex: 10,
                  }}
                >
                  <div
                    style={{
                      fontSize: 20,
                      fontWeight: 'bold',
                      letterSpacing: 1.5,
                      color:
                        status === 'gameover'
                          ? theme === 'retro'
                            ? '#e0f8d0'
                            : '#f87171'
                          : palette.accentText,
                    }}
                  >
                    {status === 'gameover'
                      ? finishReason === 'sprint_clear'
                        ? 'CLEAR!'
                        : finishReason === 'time_up'
                          ? 'TIME UP!'
                          : 'GAME OVER'
                      : 'PAUSED'}
                  </div>

                  {status === 'gameover' && (
                    <div
                      style={{
                        fontSize: 12,
                        color: '#f4f4f5',
                        fontVariantNumeric: 'tabular-nums',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                      }}
                    >
                      <span>Score: {score}</span>
                      <span>Lines: {linesClearedTotal}</span>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    {status === 'paused' && (
                      <button
                        type="button"
                        onClick={togglePause}
                        style={{
                          fontSize: 12,
                          padding: '6px 12px',
                          borderRadius: 6,
                          cursor: 'pointer',
                          fontWeight: 'bold',
                        }}
                      >
                        再開 (P)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={startNewGame}
                      style={{
                        fontSize: 12,
                        padding: '6px 12px',
                        borderRadius: 6,
                        cursor: 'pointer',
                        fontWeight: 'bold',
                      }}
                    >
                      リスタート
                    </button>
                  </div>
                </div>
              )}
            </div>

            {clearBanner && (
              <div
                style={{
                  position: 'absolute',
                  top: '38%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  background: palette.panelBg,
                  border: `1px solid ${
                    clearBanner.accent === 'tspin'
                      ? '#c084fc'
                      : clearBanner.accent === 'b2b'
                        ? '#38bdf8'
                        : clearBanner.accent === 'bomb'
                          ? '#facc15'
                          : palette.accentText
                  }`,
                  borderRadius: 8,
                  padding: '9px 14px',
                  textAlign: 'center',
                  pointerEvents: 'none',
                  boxShadow: '0 8px 22px rgba(0,0,0,0.42)',
                  minWidth: 170,
                  zIndex: 12,
                }}
              >
                <div style={{ fontWeight: 'bold', fontSize: 15, color: palette.accentText }}>
                  {clearBanner.text}
                </div>
                <div style={{ fontSize: 12, color: palette.pageText, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                  +{clearBanner.points}
                </div>
                {clearBanner.breakdown.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'center',
                      gap: 4,
                      marginTop: 6,
                    }}
                  >
                    {clearBanner.breakdown.map(tag => (
                      <span
                        key={tag}
                        style={{
                          fontSize: 10,
                          padding: '1px 6px',
                          borderRadius: 999,
                          background: palette.subtleBoxBg,
                          border: `1px solid ${palette.panelBorder}`,
                          color: palette.mutedText,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 'bold', letterSpacing: 1, color: palette.mutedText }}>
              NEXT
            </div>
            {nextThree.length > 0 ? (
              nextThree.map((type, idx) => (
                <PiecePreviewBox
                  key={`${idx}-${type}`}
                  type={type}
                  label={idx === 0 ? '1st' : idx === 1 ? '2nd' : '3rd'}
                  palette={palette}
                />
              ))
            ) : (
              <div style={{ fontSize: 12, color: palette.mutedText }}>スタートで表示</div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <AnalyzerPanel
              palette={palette}
              status={status}
              hasPiece={piece !== null}
              pyConnected={pyConnected}
              analysis={analysis}
              analysisNotice={analysisNotice}
              secondaryAdvice={secondaryAdvice}
              showMoveGuide={showMoveGuide}
              suggestedMove={suggestedMove}
              isBombPreviewOverGuide={isBombPreviewOverGuide}
              dangerBarColor={dangerBarColor}
              onRetryAnalysis={retryAnalysis}
            />
            <HistoryPanel
              palette={palette}
              history={history}
              onClearHistory={clearHistory}
            />
          </div>
        </div>

        <p style={{ fontSize: 12, color: palette.mutedText, marginTop: 14, textAlign: 'center' }}>
          操作: ←/→ 移動 ・ Z+←/→ 横端ダッシュ ・ ↑/X 右回転 ・ Ctrl/Y 左回転 ・ ↓ ソフトドロップ(+1) ・ Space ハードドロップ ・ C/Shift ホールド ・ P 一時停止
        </p>
      </div>
    </div>
  );
}

export default App;