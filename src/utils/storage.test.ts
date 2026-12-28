import { beforeEach, describe, expect, it } from 'vitest';
import {
  STORAGE_HIGH_SCORE_KEY,
  STORAGE_HISTORY_KEY,
  loadHighScore,
  loadHistory,
} from './storage';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('storage safe loaders', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  it('loadHighScore: 不正値・NaN・マイナス値・空文字は 0 にフォールバックする', () => {
    localStorage.setItem(STORAGE_HIGH_SCORE_KEY, '-100');
    expect(loadHighScore()).toBe(0);

    localStorage.setItem(STORAGE_HIGH_SCORE_KEY, 'not-a-number');
    expect(loadHighScore()).toBe(0);

    localStorage.setItem(STORAGE_HIGH_SCORE_KEY, '');
    expect(loadHighScore()).toBe(0);

    localStorage.setItem(STORAGE_HIGH_SCORE_KEY, '801795');
    expect(loadHighScore()).toBe(801795);
  });

  it('loadHistory: 破損JSONや不正要素を弾き、有効な履歴のみ正規化して返す', () => {
    localStorage.setItem(STORAGE_HISTORY_KEY, '{broken-json');
    expect(loadHistory()).toEqual([]);

    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify({ invalid: true }));
    expect(loadHistory()).toEqual([]);

    localStorage.setItem(
      STORAGE_HISTORY_KEY,
      JSON.stringify([
        null,
        { id: 'bad-score', score: -50, lines: 2, rank: 'A', comment: 'x', playedAt: '12/8 19:00' },
        { id: 'ok-1', score: 1200, lines: 4, rank: 'UNKNOWN', comment: 'いい調子！', playedAt: '12/8 19:05' },
      ])
    );

    expect(loadHistory()).toEqual([
      {
        id: 'ok-1',
        score: 1200,
        lines: 4,
        rank: 'C',
        comment: 'いい調子！',
        playedAt: '12/8 19:05',
      },
    ]);
  });
  //added:
  it('loadHistory: level の正常読み込み・不正値フォールバック・5件上限切り詰めを行う', () => {
    const sixItems = Array.from({ length: 6 }, (_, idx) => ({
      id: `run-${idx + 1}`,
      score: 1000 + idx * 100,
      lines: idx + 1,
      level: idx === 0 ? 6 : idx === 1 ? -3 : idx === 2 ? 0 : undefined,
      rank: 'A',
      comment: `コメント${idx + 1}`,
      playedAt: `12/11 00:0${idx}`,
    }));

    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(sixItems));

    const loaded = loadHistory();
    expect(loaded).toHaveLength(5);
    expect(loaded[0].level).toBe(6);
    expect(loaded[1].level).toBeUndefined();
    expect(loaded[2].level).toBeUndefined();
    expect(loaded[3].level).toBeUndefined();
    expect(loaded[4].id).toBe('run-5');
  });
});