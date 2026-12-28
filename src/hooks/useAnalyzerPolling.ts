import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActivePiece, BoardGrid, GameStatus, TetrominoType } from '../game/types';
import type { BombCell } from '../game/engine';
import { getAnalyzerApiUrl, isAnalyzerDisabled } from '../utils/analyzerClient';
import { buildMoveFeedback }from '../utils/moveFeedback';

export interface AnalysisResult {
  danger_score: number;
  danger_level: 'LOW' | 'MEDIUM' | 'HIGH';
  max_height: number;
  holes: number;
  bumpiness: number;
  advice: string;
  best_move: string;
  review_comment: string;
  rank: string;
  bomb_advice?: string | null;
  combo_advice?: string | null;
}

interface UseAnalyzerPollingParams {
  status: GameStatus;
  board: BoardGrid;
  score: number;
  lines: number;
  piece: ActivePiece | null;
  queue: TetrominoType[];
  bombs: BombCell[];
  comboCount: number;
  scoreBoostLeft: number;
}



export function useAnalyzerPolling({
  status,
  board,
  score,
  lines,
  piece,
  queue,
  bombs,
  comboCount,
  scoreBoostLeft,
}: UseAnalyzerPollingParams) {
  const [pyConnected, setPyConnected] = useState<'checking' | 'online' | 'offline'>('checking');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [analysisNotice, setAnalysisNotice] = useState<string | null>(null);
  const [moveFeedback, setMoveFeedback] = useState<string | null>(null);

  const analysisReqSeqRef = useRef<number>(0);
  const prevMetricsRef = useRef<{ holes: number; bumpiness: number } | null>(null);

  const resetAnalysisFeedback = useCallback(() => {
    prevMetricsRef.current = null;
    setMoveFeedback(null);
  }, []);

  const runAnalyzeRequest = useCallback(
    (withFeedback: boolean) => {
      
      const reqId = ++analysisReqSeqRef.current;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 2500);

      if (isAnalyzerDisabled()) {
        setPyConnected('offline');
        setAnalysisNotice('ローカルモード（解析API無効）');
        return;
      }

      setPyConnected('checking');
      setAnalysisNotice(null);

      fetch(getAnalyzerApiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          board,
          score,
          lines,
          current_piece: piece?.type ?? null,
          next_piece: queue[0] ?? null,
          bombs,
          combo_count: comboCount,
          score_boost_left: scoreBoostLeft,
          game_over: status === 'gameover',
        }),
      })
        .then(res => {
          window.clearTimeout(timeoutId);
          if (!res.ok) throw new Error('API Error');
          return res.json() as Promise<AnalysisResult>;
        })
        .then(data => {
          if (reqId !== analysisReqSeqRef.current) return;
          setAnalysis(data);
          setPyConnected('online');
          if (withFeedback) {
            setMoveFeedback(buildMoveFeedback(prevMetricsRef.current, data));
          }
          prevMetricsRef.current = { holes: data.holes, bumpiness: data.bumpiness };
        })
        .catch(err => {
          window.clearTimeout(timeoutId);
          if (reqId !== analysisReqSeqRef.current) return;
          setPyConnected('offline');
          const isTimeout = err instanceof DOMException && err.name === 'AbortError';
          setAnalysisNotice(
            isTimeout ? '応答タイムアウト（2.5秒）' : 'オフライン（サーバー未接続）'
          );
        });
    },
    [board, bombs, comboCount, lines, piece?.type, queue, score, scoreBoostLeft, status]
  );

  const retryAnalysis = useCallback(() => {
    if (pyConnected === 'checking') return;
    runAnalyzeRequest(false);
  }, [pyConnected, runAnalyzeRequest]);

  useEffect(() => {
    if (status !== 'playing' || !piece) return;

    const timer = window.setTimeout(() => {
      runAnalyzeRequest(true);
    }, 80);

    return () => window.clearTimeout(timer);
  }, [piece, runAnalyzeRequest, status]);

  return {
    pyConnected,
    analysis,
    analysisNotice,
    moveFeedback,
    retryAnalysis,
    resetAnalysisFeedback,
  };
}