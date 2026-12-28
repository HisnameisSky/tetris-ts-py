export const STORAGE_HIGH_SCORE_KEY = 'tetris_ts_py_high_score';
export const STORAGE_HISTORY_KEY = 'tetris_ts_py_history';
export const STORAGE_DAS_ARR_PRESET_KEY = 'tetris_ts_py_das_arr_preset';

export type DasArrPresetKey = 'standard' | 'fast' | 'custom';
export type CcwKeyPreset = 'ctrl_y' | 'z' | 'q';

export interface DasArrPreset {
  key: DasArrPresetKey;
  label: string;
  dasMs: number;
  arrMs: number;
}

export interface ControlSettings {
  dasArrPreset: DasArrPresetKey;
  customDasMs: number;
  customArrMs: number;
  ccwKey: CcwKeyPreset;
}

export const STORAGE_CONTROL_SETTINGS_KEY = 'tetris_control_settings_v1';

export const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  dasArrPreset: 'standard',
  customDasMs: 130,
  customArrMs: 45,
  ccwKey: 'ctrl_y',
};

export function clampDasMs(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CONTROL_SETTINGS.customDasMs;
  return Math.min(400, Math.max(40, Math.round(value)));
}

export function clampArrMs(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CONTROL_SETTINGS.customArrMs;
  return Math.min(150, Math.max(10, Math.round(value)));
}

export function loadControlSettings(): ControlSettings {
  try {
    const raw = localStorage.getItem(STORAGE_CONTROL_SETTINGS_KEY);
    if (!raw) return DEFAULT_CONTROL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ControlSettings>;
    const preset: DasArrPresetKey =
      parsed.dasArrPreset === 'fast' ||
      parsed.dasArrPreset === 'custom' ||
      parsed.dasArrPreset === 'standard'
        ? parsed.dasArrPreset
        : 'standard';
    const ccwKey: CcwKeyPreset =
      parsed.ccwKey === 'z' || parsed.ccwKey === 'q' || parsed.ccwKey === 'ctrl_y'
        ? parsed.ccwKey
        : 'ctrl_y';

    return {
      dasArrPreset: preset,
      customDasMs: clampDasMs(parsed.customDasMs ?? DEFAULT_CONTROL_SETTINGS.customDasMs),
      customArrMs: clampArrMs(parsed.customArrMs ?? DEFAULT_CONTROL_SETTINGS.customArrMs),
      ccwKey,
    };
  } catch {
    return DEFAULT_CONTROL_SETTINGS;
  }
}

export function saveControlSettings(settings: ControlSettings): void {
  localStorage.setItem(STORAGE_CONTROL_SETTINGS_KEY, JSON.stringify(settings));
}
//

export const DAS_ARR_PRESETS: Record<DasArrPresetKey, DasArrPreset> = {
  standard: {
    key: 'standard',
    label: '150/55 (標準)',
    dasMs: 150,
    arrMs: 55,
  },
  fast: {
    key: 'fast',
    label: '110/40 (高速)',
    dasMs: 110,
    arrMs: 40,
  },
  custom: {
    key: 'custom',
    label: 'カスタム',
    dasMs: DEFAULT_CONTROL_SETTINGS.customDasMs,
    arrMs: DEFAULT_CONTROL_SETTINGS.customArrMs,
  },
};

const VALID_DAS_ARR_PRESETS = new Set<DasArrPresetKey>([
  'standard',
  'fast',
  'custom',
]);

export function loadDasArrPreset(): DasArrPresetKey {
  try {
    const raw = localStorage.getItem(STORAGE_DAS_ARR_PRESET_KEY);
    if (raw === null) return 'standard';
    const trimmed = raw.trim() as DasArrPresetKey;
    return VALID_DAS_ARR_PRESETS.has(trimmed) ? trimmed : 'standard';
  } catch {
    return 'standard';
  }
}

export function saveDasArrPreset(preset: DasArrPresetKey): void {
  try {
    localStorage.setItem(STORAGE_DAS_ARR_PRESET_KEY, preset);
  } catch {
    // ストレージ書き込み不可環境でもゲーム進行を妨げない
  }
}


//
const MAX_HISTORY_ITEMS = 5;
const VALID_RANKS = new Set(['S', 'A', 'B', 'C']);

export interface PlayHistoryItem {
  id: string;
  score: number;
  lines: number;
  level?: number; //新規
  rank: string;
  comment: string;
  playedAt: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toSafeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return fallback;
    return Math.floor(value);
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) return fallback;
    return Math.floor(parsed);
  }
  return fallback;
}

export function loadHighScore(): number {
  try {
    const raw = localStorage.getItem(STORAGE_HIGH_SCORE_KEY);
    if (raw === null) return 0;
    return toSafeNonNegativeInt(raw, 0);
  } catch {
    return 0;
  }
}

function normalizeHistoryItem(rawItem: unknown): PlayHistoryItem | null {
  if (!isPlainObject(rawItem)) return null;

  if (typeof rawItem.id !== 'string' || rawItem.id.trim() === '') return null;
  if (typeof rawItem.comment !== 'string') return null;
  if (typeof rawItem.playedAt !== 'string') return null;

  const score = toSafeNonNegativeInt(rawItem.score, -1);
  const lines = toSafeNonNegativeInt(rawItem.lines, -1);
  if (score < 0 || lines < 0) return null;

  const rawRank = typeof rawItem.rank === 'string' ? rawItem.rank.trim() : '';
  const rank = VALID_RANKS.has(rawRank) ? rawRank : 'C';

  const parsedLevel = toSafeNonNegativeInt(rawItem.level, 0);
  const level = parsedLevel >= 1 ? parsedLevel : undefined;

  return {
    id: rawItem.id,
    score,
    lines,
    ...(level !== undefined ? { level } : {}),
    rank,
    comment: rawItem.comment,
    playedAt: rawItem.playedAt,
  };
}

export function loadHistory(): PlayHistoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const normalized: PlayHistoryItem[] = [];
    for (const item of parsed) {
      const valid = normalizeHistoryItem(item);
      if (valid) {
        normalized.push(valid);
      }
      if (normalized.length >= MAX_HISTORY_ITEMS) {
        break;
      }
    }
    return normalized;
  } catch {
    return [];
  }
}

export const STORAGE_SHOW_MOVE_GUIDE_KEY = 'tetris_show_move_guide_v1';
export const STORAGE_HISTORY_SORT_KEY = 'tetris_history_sort_v1';
export const STORAGE_HISTORY_FILTER_KEY = 'tetris_history_filter_v1';

export type HistorySortMode = 'recent' | 'score';
export type HistoryFilterMode = 'all' | 'sa' | 'high';

export function loadShowMoveGuide(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_SHOW_MOVE_GUIDE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function loadHistorySort(): HistorySortMode {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_SORT_KEY);
    return raw === 'score' ? 'score' : 'recent';
  } catch {
    return 'recent';
  }
}

export function loadHistoryFilter(): HistoryFilterMode {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_FILTER_KEY);
    if (raw === 'sa' || raw === 'high' || raw === 'all') return raw;
    return 'all';
  } catch {
    return 'all';
  }
}