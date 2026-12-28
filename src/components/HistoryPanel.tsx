import { useEffect, useMemo, useState } from 'react';
import type { ThemePalette } from '../constants/theme';
import {
  STORAGE_HISTORY_FILTER_KEY,
  STORAGE_HISTORY_SORT_KEY,
  loadHistoryFilter,
  loadHistorySort,
  type HistoryFilterMode,
  type HistorySortMode,
  type PlayHistoryItem,
} from '../utils/storage';

interface HistoryPanelProps {
  palette: ThemePalette;
  history: PlayHistoryItem[];
  onClearHistory: () => void;
}

export function HistoryPanel({ palette, history, onClearHistory }: HistoryPanelProps) {
  const [historySort, setHistorySort] = useState<HistorySortMode>(() => loadHistorySort());
  const [historyFilter, setHistoryFilter] = useState<HistoryFilterMode>(() => loadHistoryFilter());
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_SORT_KEY, historySort);
    } catch {
      // ignore
    }
  }, [historySort]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_FILTER_KEY, historyFilter);
    } catch {
      // ignore
    }
  }, [historyFilter]);

  const bestRunMetrics = useMemo(() => {
    if (history.length === 0) {
      return { maxScore: -1, maxLines: -1 };
    }
    return {
      maxScore: Math.max(...history.map(item => item.score)),
      maxLines: Math.max(...history.map(item => item.lines)),
    };
  }, [history]);

  const runSummary = useMemo(() => {
    if (history.length === 0) {
      return { count: 0, avgScore: 0, totalLines: 0 };
    }
    const totalScore = history.reduce((acc, item) => acc + item.score, 0);
    const totalLines = history.reduce((acc, item) => acc + item.lines, 0);
    return {
      count: history.length,
      avgScore: Math.round(totalScore / history.length),
      totalLines,
    };
  }, [history]);

  const displayedHistory = useMemo(() => {
    const filtered = history.filter(item => {
      if (historyFilter === 'sa') return item.rank === 'S' || item.rank === 'A';
      if (historyFilter === 'high') return item.score >= 1500;
      return true;
    });

    if (historySort === 'score') {
      return [...filtered].sort((a, b) => b.score - a.score);
    }
    return filtered;
  }, [history, historyFilter, historySort]);

  const handleClear = () => {
    setExpandedHistoryId(null);
    onClearHistory();
  };

  return (
    <div style={{ borderTop: `1px solid ${palette.panelBorder}`, paddingTop: 10 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 6,
        }}
      >
        <span style={{ fontSize: 12, fontWeight: 'bold', color: palette.mutedText }}>
          RECENT RUNS ({displayedHistory.length}/{history.length})
        </span>
        {history.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, cursor: 'pointer' }}
          >
            クリア
          </button>
        )}
      </div>

      {history.length > 0 && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 8, fontSize: 10 }}>
          <select
            aria-label="履歴の並び替え"
            value={historySort}
            onChange={e => setHistorySort(e.target.value as HistorySortMode)}
            style={{
              background: palette.subtleBoxBg,
              color: palette.pageText,
              border: `1px solid ${palette.panelBorder}`,
              borderRadius: 4,
              padding: '2px 4px',
              fontSize: 10,
            }}
          >
            <option value="recent">新しい順</option>
            <option value="score">スコア順</option>
          </select>

          <select
            aria-label="履歴の絞り込み"
            value={historyFilter}
            onChange={e => setHistoryFilter(e.target.value as HistoryFilterMode)}
            style={{
              background: palette.subtleBoxBg,
              color: palette.pageText,
              border: `1px solid ${palette.panelBorder}`,
              borderRadius: 4,
              padding: '2px 4px',
              fontSize: 10,
            }}
          >
            <option value="all">すべて</option>
            <option value="sa">Rank S / A</option>
            <option value="high">1500pt以上</option>
          </select>
        </div>
      )}

      {history.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: 6,
            marginBottom: 8,
            fontSize: 10,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <div style={{ background: palette.subtleBoxBg, padding: '5px 6px', borderRadius: 4 }}>
            <div style={{ color: palette.mutedText }}>平均スコア</div>
            <div style={{ fontWeight: 'bold', marginTop: 2 }}>{runSummary.avgScore}</div>
          </div>
          <div style={{ background: palette.subtleBoxBg, padding: '5px 6px', borderRadius: 4 }}>
            <div style={{ color: palette.mutedText }}>累計ライン</div>
            <div style={{ fontWeight: 'bold', marginTop: 2 }}>{runSummary.totalLines}</div>
          </div>
        </div>
      )}

      {displayedHistory.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11 }}>
          {displayedHistory.map(item => {
            const displayLevel = item.level ?? 1 + Math.floor(item.lines / 5);
            const isExpanded = expandedHistoryId === item.id;
            const isBestScore = item.score === bestRunMetrics.maxScore && bestRunMetrics.maxScore > 0;
            const isBestLines = item.lines === bestRunMetrics.maxLines && bestRunMetrics.maxLines > 0;

            const rankBadgeColor =
              item.rank === 'S'
                ? palette.accentText
                : item.rank === 'A'
                  ? '#22c55e'
                  : palette.mutedText;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setExpandedHistoryId(prev => (prev === item.id ? null : item.id))}
                aria-expanded={isExpanded}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  background: palette.subtleBoxBg,
                  color: palette.pageText,
                  padding: '6px 8px',
                  borderRadius: 4,
                  border: `1px solid ${isExpanded ? palette.accentText : palette.panelBorder}`,
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 'bold',
                        padding: '1px 6px',
                        borderRadius: 4,
                        color: rankBadgeColor,
                        border: `1px solid ${rankBadgeColor}`,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Rank {item.rank}
                    </span>
                    {isBestScore && (
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 'bold',
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: palette.panelBg,
                          border: `1px solid ${palette.accentText}`,
                          color: palette.accentText,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        BEST SCORE
                      </span>
                    )}
                    {isBestLines && (
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 'bold',
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: palette.panelBg,
                          border: `1px solid ${palette.panelBorder}`,
                          color: palette.mutedText,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        MAX LINES
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 'bold', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    {item.score} pt
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 10, color: palette.mutedText, fontVariantNumeric: 'tabular-nums' }}>
                  <span>Lines: {item.lines}</span>
                  <span>{isExpanded ? '閉じる ▲' : '詳細 ▼'}</span>
                </div>

                {isExpanded && (
                  <div
                    style={{
                      marginTop: 4,
                      paddingTop: 6,
                      borderTop: `1px solid ${palette.panelBorder}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      fontSize: 10,
                      color: palette.mutedText,
                      lineHeight: 1.45,
                    }}
                  >
                    <div>
                      Lv.{displayLevel}
                      {item.playedAt ? ` · ${item.playedAt}` : ''}
                    </div>
                    <div style={{ color: palette.pageText }}>{item.comment}</div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div style={{ fontSize: 11, color: palette.mutedText }}>
          {history.length > 0 ? '条件に一致する履歴はありません' : 'まだ履歴はありません'}
        </div>
      )}
    </div>
  );
}