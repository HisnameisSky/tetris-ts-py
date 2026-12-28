import type { TetrominoType } from '../game/types';
import { TETROMINO_SHAPES } from '../game/engine';
import type { ThemePalette } from '../constants/theme';

export function PiecePreviewBox({
  type,
  label,
  palette,
  dimmed = false,
}: {
  type: TetrominoType | null;
  label?: string;
  palette: ThemePalette;
  dimmed?: boolean;
}) {
  const shape = type ? TETROMINO_SHAPES[type] : null;
  const color = type ? palette.colors[type] : 'transparent';

  return (
    <div
      style={{
        background: palette.panelBg,
        border: `1px solid ${palette.panelBorder}`,
        borderRadius: 6,
        padding: 8,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
        opacity: dimmed ? 0.45 : 1,
      }}
    >
      {label && (
        <span style={{ fontSize: 11, color: palette.mutedText, letterSpacing: 1 }}>{label}</span>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 16px)',
          gridTemplateRows: 'repeat(4, 16px)',
          gap: 1,
        }}
      >
        {Array.from({ length: 4 }, (_, rIdx) =>
          Array.from({ length: 4 }, (__, cIdx) => {
            const filled = shape ? shape[rIdx]?.[cIdx] === 1 : false;
            return (
              <div
                key={`${rIdx}-${cIdx}`}
                style={{
                  width: 16,
                  height: 16,
                  background: filled ? color : 'transparent',
                  borderRadius: 2,
                }}
              />
            );
          })
        )}
      </div>
    </div>
  );
}