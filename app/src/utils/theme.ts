import type { BackgroundPreference, ResolvedTheme } from '../types/theme';

export const BACKGROUND_CACHE_KEY = 'planner_background';

/** Browser and PWA colors use sidebar colors for the original themes and page colors for Nord. */
export const THEME_COLORS: Record<ResolvedTheme, string> = {
  beige: '#ebe6de',
  white: '#f1f1f1',
  dark: '#292219',
  'nord-light': '#fdfeff',
  'nord-dark': '#2e3440',
};

/**
 * Literal preview colors per option. Swatches must show their own palette no
 * matter which theme is active, so they cannot use the theme tokens.
 */
export const THEME_SWATCHES: Record<BackgroundPreference, { paper: string; dot: string; mark: string }> = {
  beige: { paper: 'linear-gradient(#f5f0e8, #f5f0e8)', dot: '#d8d3cb', mark: '#44443d' },
  white: { paper: 'linear-gradient(#fffdf9, #fffdf9)', dot: '#d4d4d4', mark: '#44443d' },
  dark: { paper: 'linear-gradient(#292219, #292219)', dot: '#3b3229', mark: '#ede3d3' },
  'nord-light': { paper: 'linear-gradient(135deg, #fdfeff 78%, #88c0d0 78%)', dot: '#e5e9f0', mark: '#2e3440' },
  'nord-dark': { paper: 'linear-gradient(135deg, #2e3440 78%, #88c0d0 78%)', dot: '#3b4252', mark: '#eceff4' },
  system: { paper: 'linear-gradient(135deg, #f5f0e8 50%, #292219 50%)', dot: 'rgba(139, 134, 126, 0.45)', mark: '#44443d' },
};

export const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';

export function resolveTheme(preference: BackgroundPreference, prefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return prefersDark ? 'dark' : 'beige';
  return preference;
}

export function updateDocumentThemeColor(
  theme: ResolvedTheme,
  targetDocument: Document = document,
): void {
  const color = Object.prototype.hasOwnProperty.call(THEME_COLORS, theme)
    ? THEME_COLORS[theme]
    : THEME_COLORS.beige;
  const existing = targetDocument.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  if (existing.length === 1 && existing[0].content === color) return;
  existing.forEach((node) => node.remove());
  const meta = targetDocument.createElement('meta');
  meta.name = 'theme-color';
  meta.content = color;
  targetDocument.head.append(meta);
}
