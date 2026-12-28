export interface BoardMetrics {
  holes: number;
  bumpiness: number;
}

export function buildMoveFeedback(
  prevMetrics: BoardMetrics | null,
  nextMetrics: BoardMetrics
): string | null {
  if (!prevMetrics) return null;

  const holesDiff = nextMetrics.holes - prevMetrics.holes;
  const bumpDiff = nextMetrics.bumpiness - prevMetrics.bumpiness;

  if (holesDiff > 0 && bumpDiff >= 3) {
    return `さっきの配置で穴が ${holesDiff} 個増え、段差も急になりました！蓋をしない位置を意識しましょう`;
  }
  if (holesDiff > 0) {
    return `さっきの配置で穴が ${holesDiff} 個増えました！下に隙間を残さない置き方を狙いましょう`;
  }
  if (bumpDiff >= 3) {
    return `さっきの手で段差が急になりました（凹凸 +${bumpDiff}）！高さをならすと安定します`;
  }
  if (holesDiff < 0) {
    return `ナイス！穴が ${Math.abs(holesDiff)} 個減って盤面がスッキリしました`;
  }
  if (bumpDiff <= -3) {
    return `いい流れ！段差が落ち着いてフラットに近づいています`;
  }
  return null;
}