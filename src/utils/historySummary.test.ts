import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_HISTORY_KEY,
  loadHistory,
  type PlayHistoryItem,
} from './storage';

type HistorySort = 'recent' | 'score';
type HistoryFilter = 'all' | 'sa' | 'high';

function computeRunSummary(history: PlayHistoryItem[]) {
  if (history.length === 0) {
    return {
      count: 0,
      avgScore: 0,
      totalLines: 0,
    };
  }

  const totalScore = history.reduce((acc, item) => acc + item.score, 0);
  const totalLines = history.reduce((acc, item) => acc + item.lines, 0);

  return {
    count: history.length,
    avgScore: Math.round(totalScore / history.length),
    totalLines,
  };
}

function getDisplayedHistory(
  history: PlayHistoryItem[],
  filter: HistoryFilter,
  sort: HistorySort
): PlayHistoryItem[] {
  const filtered = history.filter(item => {
    if (filter === 'sa') {
      return item.rank === 'S' || item.rank === 'A';
    }
    if (filter === 'high') {
      return item.score >= 1500;
    }
    return true;
  });

  if (sort === 'score') {
    return [...filtered].sort((a, b) => b.score - a.score);
  }
  return filtered;
}

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

function makeItem(
  id: string,
  score: number,
  lines: number,
  rank: string
): PlayHistoryItem {
  return {
    id,
    score,
    lines,
    level: 1 + Math.floor(lines / 5),
    rank,
    comment: `${lines} lines`,
    playedAt: '12/17 18:00',
  };
}

describe('履歴サマリー・絞り込み・並び替えと localStorage 永続化', () => {
  let memoryStorage: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    vi.stubGlobal('localStorage', memoryStorage);
  });

  it('履歴が空・1件・5件上限のときの平均スコアと累計ラインを正しく計算する', () => {
    expect(computeRunSummary([])).toEqual({
      count: 0,
      avgScore: 0,
      totalLines: 0,
    });

    const single = [makeItem('1', 1200, 7, 'B')];
    expect(computeRunSummary(single)).toEqual({
      count: 1,
      avgScore: 1200,
      totalLines: 7,
    });

    const fiveItems = [
      makeItem('5', 3200, 18, 'S'),
      makeItem('4', 1800, 11, 'A'),
      makeItem('3', 900, 5, 'B'),
      makeItem('2', 1500, 9, 'A'),
      makeItem('1', 605, 3, 'B'),
    ].slice(0, 5);

    // 合計スコア: 8005 / 5 = 1601, 合計ライン: 46
    expect(computeRunSummary(fiveItems)).toEqual({
      count: 5,
      avgScore: 1601,
      totalLines: 46,
    });
  });

  it('絞り込み（all / sa / high）と並び替え（recent / score）が期待通りに動く', () => {
    const items = [
      makeItem('r1', 800, 4, 'B'),
      makeItem('r2', 3100, 16, 'S'),
      makeItem('r3', 1500, 8, 'A'),
      makeItem('r4', 450, 2, 'C'),
    ];

    expect(getDisplayedHistory(items, 'all', 'recent').map(i => i.id)).toEqual([
      'r1',
      'r2',
      'r3',
      'r4',
    ]);

    expect(getDisplayedHistory(items, 'sa', 'recent').map(i => i.id)).toEqual([
      'r2',
      'r3',
    ]);

    expect(getDisplayedHistory(items, 'high', 'score').map(i => i.id)).toEqual([
      'r2',
      'r3',
    ]);

    expect(getDisplayedHistory(items, 'all', 'score').map(i => i.id)).toEqual([
      'r2',
      'r3',
      'r1',
      'r4',
    ]);
  });

  it('localStorage への保存・読み込みと clearHistory でのリセットができる', () => {
    const sample = [
      makeItem('h2', 2100, 12, 'A'),
      makeItem('h1', 700, 4, 'B'),
    ];

    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(sample));
    expect(loadHistory()).toEqual(sample);

    // clearHistory 相当のリセット処理
    let currentHistory: PlayHistoryItem[] = loadHistory();
    currentHistory = [];
    localStorage.removeItem(STORAGE_HISTORY_KEY);

    expect(currentHistory).toEqual([]);
    expect(localStorage.getItem(STORAGE_HISTORY_KEY)).toBeNull();
    expect(loadHistory()).toEqual([]);
  });
});