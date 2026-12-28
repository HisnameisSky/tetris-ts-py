import type { ThemePalette } from '../constants/theme';
import type { GameStatus } from '../game/types';
import type { AnalysisResult } from '../hooks/useAnalyzerPolling';

interface SuggestedMove {
  col: number | null;
  tags: string[];
}

interface AnalyzerPanelProps {
  palette: ThemePalette;
  status: GameStatus;
  hasPiece: boolean;
  pyConnected: 'checking' | 'online' | 'offline';
  analysis: AnalysisResult | null;
  analysisNotice: string | null;
  secondaryAdvice: string | null;
  showMoveGuide: boolean;
  suggestedMove: SuggestedMove;
  isBombPreviewOverGuide: boolean;
  dangerBarColor: string;
  onRetryAnalysis: () => void;
}

export function AnalyzerPanel({
  palette,
  status,
  hasPiece,
  pyConnected,
  analysis,
  analysisNotice,
  secondaryAdvice,
  showMoveGuide,
  suggestedMove,
  isBombPreviewOverGuide,
  dangerBarColor,
  onRetryAnalysis,
}: AnalyzerPanelProps) {
  return (
    <div
      style={{
        background: palette.panelBg,
        border: `1px solid ${palette.panelBorder}`,
        borderRadius: 8,
        padding: 14,
        width: 250,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'nowrap',
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 'bold',
            color: palette.mutedText,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          ANALYZER
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <span
            style={{
              fontSize: 10,
              padding: '2px 6px',
              borderRadius: 4,
              background: palette.subtleBoxBg,
              color: palette.pageText,
              border: `1px solid ${palette.panelBorder}`,
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {pyConnected === 'online'
              ? 'Connected'
              : pyConnected === 'checking'
                ? 'Checking...'
                : 'Offline'}
          </span>
          <button
            type="button"
            onClick={onRetryAnalysis}
            disabled={pyConnected === 'checking'}
            style={{
              fontSize: 10,
              padding: '2px 6px',
              borderRadius: 4,
              whiteSpace: 'nowrap',
              flexShrink: 0,
              cursor: pyConnected === 'checking' ? 'not-allowed' : 'pointer',
              opacity: pyConnected === 'checking' ? 0.6 : 1,
            }}
          >
            再試行
          </button>
        </div>
      </div>

      {pyConnected === 'offline' && analysisNotice && (
        <div
          style={{
            fontSize: 11,
            color: palette.accentText,
            background: palette.subtleBoxBg,
            border: `1px solid ${palette.panelBorder}`,
            borderRadius: 6,
            padding: '5px 8px',
            lineHeight: 1.4,
          }}
        >
          {analysisNotice} — 解析APIは無効化されています
        </div>
      )}

      {analysis ? (
        <>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
              <span>危険度: {analysis.danger_level}</span>
              <span>{analysis.danger_score}%</span>
            </div>
            <div style={{ height: 8, background: palette.subtleBoxBg, borderRadius: 4, overflow: 'hidden' }}>
              <div
                style={{
                  width: `${analysis.danger_score}%`,
                  height: '100%',
                  background: dangerBarColor,
                  transition: 'width 0.2s ease',
                }}
              />
            </div>
          </div>

          <div
            style={{
              fontSize: 12,
              color: palette.pageText,
              lineHeight: 1.5,
              background: palette.subtleBoxBg,
              padding: 8,
              borderRadius: 6,
              minHeight: 42,
            }}
          >
            {analysis.advice}
          </div>

          {secondaryAdvice && (
            <div
              style={{
                fontSize: 11,
                color: palette.accentText,
                lineHeight: 1.45,
                background: palette.subtleBoxBg,
                border: `1px solid ${palette.panelBorder}`,
                padding: '6px 8px',
                borderRadius: 6,
                minHeight: 38,
              }}
            >
              {secondaryAdvice}
            </div>
          )}

          <div
            style={{
              fontSize: 12,
              color: palette.pageText,
              lineHeight: 1.5,
              background: palette.subtleBoxBg,
              padding: 8,
              borderRadius: 6,
              minHeight: 44,
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 'bold',
                color: palette.mutedText,
                marginBottom: 2,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexWrap: 'wrap',
              }}
            >
              <span>
                BEST MOVE
                {showMoveGuide && suggestedMove.col !== null
                  ? ` · ${suggestedMove.col + 1}列目目安`
                  : ''}
              </span>
              {isBombPreviewOverGuide && (
                <span
                  style={{
                    fontSize: 9,
                    padding: '1px 5px',
                    borderRadius: 4,
                    background: palette.panelBg,
                    border: '1px solid #facc15',
                    color: '#facc15',
                  }}
                >
                  起爆優先
                </span>
              )}
            </div>
            {status === 'gameover' || !hasPiece
              ? 'お疲れ様でした！リスタートして再挑戦しましょう'
              : analysis.best_move}

            {status === 'playing' && hasPiece && suggestedMove.tags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                {suggestedMove.tags.map(tag => (
                  <span
                    key={tag}
                    style={{
                      fontSize: 10,
                      padding: '1px 6px',
                      borderRadius: 999,
                      background: palette.panelBg,
                      border: `1px solid ${palette.panelBorder}`,
                      color: palette.accentText,
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, fontSize: 11, textAlign: 'center' }}>
            <div style={{ background: palette.subtleBoxBg, padding: 6, borderRadius: 4 }}>
              <div style={{ color: palette.mutedText }}>高さ</div>
              <div style={{ fontWeight: 'bold', marginTop: 2 }}>{analysis.max_height}</div>
            </div>
            <div style={{ background: palette.subtleBoxBg, padding: 6, borderRadius: 4 }}>
              <div style={{ color: palette.mutedText }}>穴の数</div>
              <div style={{ fontWeight: 'bold', marginTop: 2 }}>{analysis.holes}</div>
            </div>
            <div style={{ background: palette.subtleBoxBg, padding: 6, borderRadius: 4 }}>
              <div style={{ color: palette.mutedText }}>凹凸</div>
              <div style={{ fontWeight: 'bold', marginTop: 2 }}>{analysis.bumpiness}</div>
            </div>
          </div>
        </>
      ) : (
        <div style={{ fontSize: 12, color: palette.mutedText }}>
          スタート後に盤面をリアルタイム解析します（Python未起動でもプレイ可）
        </div>
      )}
    </div>
  );
}