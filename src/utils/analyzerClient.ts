const DEFAULT_ANALYZER_API_URL = 'http://localhost:8000/api/analyze';

export function isAnalyzerDisabled(): boolean {
  return import.meta.env?.VITE_DISABLE_ANALYZER === 'true';
}

export function getAnalyzerApiUrl(): string {
  const envUrl = import.meta.env?.VITE_ANALYZER_API_URL;
  if (typeof envUrl === 'string' && envUrl.trim() !== '') {
    return envUrl.trim();
  }
  return DEFAULT_ANALYZER_API_URL;
}