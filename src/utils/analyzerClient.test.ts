import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyBoard } from '../game/engine';
import type { BoardGrid } from '../game/types';
import { getAnalyzerApiUrl } from './analyzerClient';

const DEFAULT_ANALYZER_API_URL = 'http://localhost:8000/api/analyze';

describe('getAnalyzerApiUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('falls back to default URL when VITE_ANALYZER_API_URL is unset', () => {
    vi.stubEnv('VITE_ANALYZER_API_URL', '');
    expect(getAnalyzerApiUrl()).toBe(DEFAULT_ANALYZER_API_URL);
  });

  it('falls back to default URL when VITE_ANALYZER_API_URL is whitespace only', () => {
    vi.stubEnv('VITE_ANALYZER_API_URL', '   \t\n  ');
    expect(getAnalyzerApiUrl()).toBe(DEFAULT_ANALYZER_API_URL);
  });

  it('returns trimmed VITE_ANALYZER_API_URL when configured', () => {
    vi.stubEnv(
      'VITE_ANALYZER_API_URL',
      '  http://127.0.0.1:8001/api/analyze  '
    );
    expect(getAnalyzerApiUrl()).toBe('http://127.0.0.1:8001/api/analyze');
  });
});

export type AnalyzerStatus = 'checking' | 'online' | 'offline';

export interface AnalyzerSnapshot {
  danger_score: number;
  danger_level: 'LOW' | 'MEDIUM' | 'HIGH';
  max_height: number;
  holes: number;
  bumpiness: number;
  advice: string;
  best_move: string;
  review_comment: string;
  rank: string;
}

export function createAnalyzerController(endpoint = 'http://localhost:8000/api/analyze') {
  let reqSeq = 0;
  let status: AnalyzerStatus = 'checking';
  let notice: string | null = null;
  let analysis: AnalyzerSnapshot | null = null;

  async function requestAnalysis(
    board: BoardGrid,
    score: number,
    timeoutMs = 2500
  ): Promise<AnalyzerSnapshot | null> {
    const currentSeq = ++reqSeq;
    const controller = new AbortController();
    const timerId = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    status = 'checking';
    notice = null;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ board, score }),
      });
      clearTimeout(timerId);

      if (!res.ok) {
        throw new Error('API Error');
      }

      const data = (await res.json()) as AnalyzerSnapshot;
      if (currentSeq !== reqSeq) {
        return null;
      }

      analysis = data;
      status = 'online';
      notice = null;
      return data;
    } catch (err) {
      clearTimeout(timerId);
      if (currentSeq === reqSeq) {
        status = 'offline';
        const isTimeout =
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err instanceof Error && err.name === 'AbortError');
        notice = isTimeout
          ? '応答タイムアウト（2.5秒）'
          : 'オフライン（サーバー未接続）';
      }
      return null;
    }
  }

  return {
    requestAnalysis,
    getState: () => ({ status, notice, analysis, reqSeq }),
  };
}

describe('アナライザ通信のタイムアウト・レースコンディション・手動再試行', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('2500ms 超過で AbortController が発火し、offline に遷移する', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('The operation was aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        });
      })
    );

    const client = createAnalyzerController();
    const promise = client.requestAnalysis(createEmptyBoard(), 0, 2500);

    expect(client.getState().status).toBe('checking');

    await vi.advanceTimersByTimeAsync(2500);
    await promise;

    expect(client.getState().status).toBe('offline');
    expect(client.getState().notice).toBe('応答タイムアウト（2.5秒）');
  });

  it('古いレスポンスが後から返っても最新盤面の解析結果を上書きしない', async () => {
    let resolveFirst!: (value: unknown) => void;
    let resolveSecond!: (value: unknown) => void;

    const firstPayload: AnalyzerSnapshot = {
      danger_score: 80,
      danger_level: 'HIGH',
      max_height: 16,
      holes: 5,
      bumpiness: 14,
      advice: '古い解析',
      best_move: '古い手',
      review_comment: 'old',
      rank: 'C',
    };

    const secondPayload: AnalyzerSnapshot = {
      danger_score: 20,
      danger_level: 'LOW',
      max_height: 4,
      holes: 0,
      bumpiness: 3,
      advice: '最新解析',
      best_move: '最新の手',
      review_comment: 'new',
      rank: 'A',
    };

    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirst = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveSecond = resolve;
          })
      );

    vi.stubGlobal('fetch', fetchMock);

    const client = createAnalyzerController();
    const req1 = client.requestAnalysis(createEmptyBoard(), 100, 2500);
    const req2 = client.requestAnalysis(createEmptyBoard(), 500, 2500);

    // 2回目が先に完了
    resolveSecond({
      ok: true,
      json: async () => secondPayload,
    });
    await req2;
    expect(client.getState().analysis?.advice).toBe('最新解析');
    expect(client.getState().status).toBe('online');

    // 1回目が遅れて完了しても破棄される
    resolveFirst({
      ok: true,
      json: async () => firstPayload,
    });
    await req1;
    expect(client.getState().analysis?.advice).toBe('最新解析');
    expect(client.getState().status).toBe('online');
  });

  it('offline 状態で再試行すると checking を経て最新盤面で online または offline に戻る', async () => {
    const okPayload: AnalyzerSnapshot = {
      danger_score: 35,
      danger_level: 'MEDIUM',
      max_height: 8,
      holes: 1,
      bumpiness: 6,
      advice: '再試行成功',
      best_move: '中央寄せ',
      review_comment: 'ok',
      rank: 'B',
    };

    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => okPayload,
      })
      .mockRejectedValueOnce(new Error('Network error again'));

    vi.stubGlobal('fetch', fetchMock);

    const client = createAnalyzerController();
    const latestBoard = createEmptyBoard();
    latestBoard[19][0] = 'I';

    // 1回目: offline
    await client.requestAnalysis(createEmptyBoard(), 0, 2500);
    expect(client.getState().status).toBe('offline');

    // 2回目（再試行）: checking を経由して online に復帰
    const retryOkPromise = client.requestAnalysis(latestBoard, 1200, 2500);
    expect(client.getState().status).toBe('checking');
    await retryOkPromise;

    expect(client.getState().status).toBe('online');
    expect(client.getState().analysis?.advice).toBe('再試行成功');
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8000/api/analyze',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ board: latestBoard, score: 1200 }),
      })
    );

    // 3回目: 再び失敗した場合は offline に戻る
    await client.requestAnalysis(latestBoard, 1200, 2500);
    expect(client.getState().status).toBe('offline');
  });
});