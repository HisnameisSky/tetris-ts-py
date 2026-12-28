import { useCallback, useEffect, useRef } from 'react';
import type { GameStatus } from '../game/types';

interface UseGameControlsOptions {
  status: GameStatus;
  onMoveHorizontal: (dx: -1 | 1, isDash: boolean) => void;
  onSoftDrop: () => void;
  onRotate: () => void;
  onRotateCCW?: () => void;
  onHardDrop: () => void;
  onHold: () => void;
  onTogglePause: () => void;
  repeatDelayMs?: number;
  horizontalIntervalMs?: number;
  softDropIntervalMs?: number;
}

export function useGameControls({
  status,
  onMoveHorizontal,
  onSoftDrop,
  onRotate,
  onRotateCCW,
  onHardDrop,
  onHold,
  onTogglePause,
  repeatDelayMs = 150,
  horizontalIntervalMs = 55,
  softDropIntervalMs = 65,
}: UseGameControlsOptions) {
  const zKeyPressedRef = useRef<boolean>(false);
  const repeatDelayTimerRef = useRef<number | null>(null);
  const repeatIntervalTimerRef = useRef<number | null>(null);

  const clearRepeatTimers = useCallback(() => {
    if (repeatDelayTimerRef.current !== null) {
      window.clearTimeout(repeatDelayTimerRef.current);
      repeatDelayTimerRef.current = null;
    }
    if (repeatIntervalTimerRef.current !== null) {
      window.clearInterval(repeatIntervalTimerRef.current);
      repeatIntervalTimerRef.current = null;
    }
  }, []);

  const callbacksRef = useRef({
    onMoveHorizontal,
    onSoftDrop,
    onRotate,
    onRotateCCW,
    onHardDrop,
    onHold,
    onTogglePause,
  });

  useEffect(() => {
    callbacksRef.current = {
      onMoveHorizontal,
      onSoftDrop,
      onRotate,
      onRotateCCW,
      onHardDrop,
      onHold,
      onTogglePause,
    };
  }, [onMoveHorizontal, onSoftDrop, onRotate, onRotateCCW, onHardDrop, onHold, onTogglePause]);
  
  useEffect(() => {
    if (status !== 'playing') {
      clearRepeatTimers();
      zKeyPressedRef.current = false;
    }
  }, [clearRepeatTimers, status]);

  useEffect(() => {
    const startRepeat = (action: () => void, delayMs: number, intervalMs: number) => {
      clearRepeatTimers();
      repeatDelayTimerRef.current = window.setTimeout(() => {
        repeatIntervalTimerRef.current = window.setInterval(() => {
          action();
        }, intervalMs);
      }, delayMs);
    };

    const triggerHorizontal = (dx: -1 | 1) => {
      callbacksRef.current.onMoveHorizontal(dx, zKeyPressedRef.current);
    };

    const triggerSoftDrop = () => {
      callbacksRef.current.onSoftDrop();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'z' || e.key === 'Z') {
        zKeyPressedRef.current = true;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'p' || e.key === 'P') {
        callbacksRef.current.onTogglePause();
        return;
      }
      if (status !== 'playing') return;
      if (e.repeat) return;

      if (e.key === 'ArrowLeft') {
        triggerHorizontal(-1);
        startRepeat(() => triggerHorizontal(-1), repeatDelayMs, horizontalIntervalMs);
      } else if (e.key === 'ArrowRight') {
        triggerHorizontal(1);
        startRepeat(() => triggerHorizontal(1), repeatDelayMs, horizontalIntervalMs);
      } else if (e.key === 'ArrowDown') {
        triggerSoftDrop();
        startRepeat(triggerSoftDrop, Math.min(repeatDelayMs, 120), softDropIntervalMs);
      } else if (e.key === ' ') {
        callbacksRef.current.onHardDrop();
      } else if (e.key === 'c' || e.key === 'C' || e.key === 'Shift') {
        callbacksRef.current.onHold();
      } else if (e.key === 'ArrowUp' || e.key === 'x' || e.key === 'X') {
        callbacksRef.current.onRotate();
      } else if (e.key === 'Control' || e.key === 'y' || e.key === 'Y') {
        e.preventDefault();
        callbacksRef.current.onRotateCCW?.();
      } else if (e.key === ' ') {
        callbacksRef.current.onHardDrop();
      } else if (e.key === 'c' || e.key === 'C' || e.key === 'Shift') {
        callbacksRef.current.onHold();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'z' || e.key === 'Z') {
        zKeyPressedRef.current = false;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        clearRepeatTimers();
      }
    };

    const handleWindowBlur = () => {
      zKeyPressedRef.current = false;
      clearRepeatTimers();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      clearRepeatTimers();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [clearRepeatTimers, horizontalIntervalMs, repeatDelayMs, softDropIntervalMs, status]);

  return { clearRepeatTimers };
}