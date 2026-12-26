import { describe, expect, it } from 'vitest';
import { THEME_PALETTES } from '../themePalettes';

function palette(theme: string): Record<string, string> {
  return THEME_PALETTES.find(candidate => candidate.id === theme)!.semantics;
}

function luminance(hex: string): number {
  const values = hex.slice(1).match(/../g)!.map((part) => {
    const channel = parseInt(part, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}

function contrast(first: string, second: string): number {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe.each(['nord-light', 'nord-dark'])('%s palette', (theme) => {
  it('defines a complete palette with separate interaction and danger colors', () => {
    const colors = palette(theme);
    expect(colors['--planner-page-bg']).toBe(theme === 'nord-light' ? '#fdfeff' : '#2e3440');
    expect(colors['--color-danger']).not.toBe(colors['--color-accent']);
    const existingTokens = ['--planner-page-bg', '--planner-sidebar-bg', '--planner-card-bg', '--planner-overlay-bg', '--planner-control-bg', '--planner-board-card-bg'];
    for (const token of existingTokens) expect(colors[token], token).toBeDefined();
  });

  it('keeps normal text readable across page, control, card and overlay surfaces', () => {
    const colors = palette(theme);
    for (const foreground of ['--color-ink', '--color-ink-light', '--color-danger-text', '--color-accent-text']) {
      for (const surface of ['--planner-page-bg', '--planner-overlay-bg', '--planner-control-bg', '--planner-board-card-bg']) {
        expect(contrast(colors[foreground], colors[surface]), `${foreground} on ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('keeps focus and accent indicators visible', () => {
    const colors = palette(theme);
    for (const foreground of ['--color-focus', '--color-indicator']) {
      for (const surface of ['--planner-page-bg', '--planner-control-bg', '--planner-overlay-bg']) {
        expect(contrast(colors[foreground], colors[surface]), `${foreground} on ${surface}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('keeps hairlines, dots and switched-off toggles quiet', () => {
    const colors = palette(theme);
    for (const [token, surface, limit] of [
      ['--color-border', '--planner-page-bg', 1.75],
      ['--color-border', '--planner-overlay-bg', 1.75],
      ['--color-border-subtle', '--planner-page-bg', 1.75],
      ['--color-dot', '--planner-page-bg', 1.3],
      ['--planner-toggle-off-bg', '--planner-card-bg', 2],
    ] as const) {
      const ratio = contrast(colors[token], colors[surface]);
      expect(ratio, `${token} on ${surface}`).toBeGreaterThan(1.1);
      expect(ratio, `${token} on ${surface}`).toBeLessThanOrEqual(limit);
    }
  });

  it('makes placeholder text lighter than secondary text', () => {
    const colors = palette(theme);
    const page = colors['--planner-page-bg'];
    expect(contrast(colors['--color-ink-lighter'], page)).toBeLessThan(contrast(colors['--color-ink-light'], page));
    expect(contrast(colors['--color-ink-lighter'], page)).toBeGreaterThanOrEqual(3);
  });
});
