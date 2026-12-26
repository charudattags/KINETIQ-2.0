export interface Palette {
  primary: string;
  secondary: string;
  fault: string;
  casing: string;
  text: string;
}

let cached: Palette | null = null;

/** Reads a CSS custom property from :root (tokens.css is the single source of truth). */
export function readToken(name: string): string {
  if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Canvas/SVG palette resolved from design tokens. Never returns hard-coded colours. */
export function readPalette(): Palette {
  if (cached) return cached;
  const primary = readToken('--bone');
  if (!primary) {
    return {
      primary,
      secondary: readToken('--ash'),
      fault: readToken('--signal'),
      casing: readToken('--ink'),
      text: primary,
    };
  }
  cached = {
    primary,
    secondary: readToken('--ash'),
    fault: readToken('--signal'),
    casing: readToken('--ink'),
    text: primary,
  };
  return cached;
}

/** Resolves a colour token to a 24-bit number for Three.js materials. */
export function tokenToHexNumber(name: string): number {
  const value = readToken(name);
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return parseInt(hex[1], 16);
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(value);
  if (rgb) return (Number(rgb[1]) << 16) + (Number(rgb[2]) << 8) + Number(rgb[3]);
  return 0;
}
