import { describe, expect, it } from 'vitest';
import { buildMoveFeedback } from './moveFeedback';

describe('buildMoveFeedback', () => {
  it('returns null when there are no previous metrics', () => {
    expect(buildMoveFeedback(null, { holes: 2, bumpiness: 6 })).toBeNull();
  });

  it('prioritizes combined holes increase and steep bumpiness warning', () => {
    const msg = buildMoveFeedback({ holes: 1, bumpiness: 5 }, { holes: 3, bumpiness: 8 });
    expect(msg).toContain('穴が 2 個増え、段差も急になりました');
  });

  it('reports holes increase or steep bumpiness separately', () => {
    expect(buildMoveFeedback({ holes: 1, bumpiness: 5 }, { holes: 2, bumpiness: 5 })).toContain(
      '穴が 1 個増えました'
    );
    expect(buildMoveFeedback({ holes: 1, bumpiness: 5 }, { holes: 1, bumpiness: 8 })).toContain(
      '凹凸 +3'
    );
  });

  it('reports improvements when holes decrease or bumpiness flattens', () => {
    expect(buildMoveFeedback({ holes: 3, bumpiness: 7 }, { holes: 1, bumpiness: 7 })).toContain(
      '穴が 2 個減って'
    );
    expect(buildMoveFeedback({ holes: 1, bumpiness: 9 }, { holes: 1, bumpiness: 6 })).toContain(
      'フラットに近づいています'
    );
  });

  it('returns null for minor unchanged deltas', () => {
    expect(buildMoveFeedback({ holes: 2, bumpiness: 6 }, { holes: 2, bumpiness: 7 })).toBeNull();
  });
});