import type { TetrominoType } from '../game/types';

export type ThemeMode = 'dark' | 'retro';

export interface ThemePalette {
  pageBg: string;
  pageText: string;
  panelBg: string;
  panelBorder: string;
  mutedText: string;
  subtleBoxBg: string;
  boardFrameBg: string;
  emptyCellBg: string;
  ghostCellBg: string;
  accentText: string;
  colors: Record<TetrominoType, string>;
}

export const THEMES: Record<ThemeMode, ThemePalette> = {
  dark: {
    pageBg: '#09090b',
    pageText: '#f4f4f5',
    panelBg: '#18181b',
    panelBorder: '#27272a',
    mutedText: '#a1a1aa',
    subtleBoxBg: '#27272a',
    boardFrameBg: '#222222',
    emptyCellBg: '#111111',
    ghostCellBg: '#3f3f46',
    accentText: '#eab308',
    colors: {
      I: '#06b6d4',
      O: '#eab308',
      T: '#a855f7',
      S: '#22c55e',
      Z: '#ef4444',
      J: '#3b82f6',
      L: '#f97316',
    },
  },
  retro: {
    pageBg: '#9bbc0f',
    pageText: '#0f380f',
    panelBg: '#8bac0f',
    panelBorder: '#306230',
    mutedText: '#306230',
    subtleBoxBg: '#7a990e',
    boardFrameBg: '#306230',
    emptyCellBg: '#9bbc0f',
    ghostCellBg: '#829f0e',
    accentText: '#0f380f',
    colors: {
      I: '#0f380f',
      O: '#1e4d1e',
      T: '#306230',
      S: '#0f380f',
      Z: '#254e25',
      J: '#306230',
      L: '#1b441b',
    },
  },
};