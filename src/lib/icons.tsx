import type { CSSProperties } from 'react';
import {
  Anchor,
  Atom,
  BookMarked,
  BookOpen,
  Bot,
  Brain,
  ChartLine,
  CircleHelp,
  Code,
  Compass,
  Database,
  Feather,
  Flag,
  Flame,
  FlaskConical,
  Globe,
  GraduationCap,
  Heart,
  Lightbulb,
  Microscope,
  Puzzle,
  Quote,
  Rocket,
  Ruler,
  Scale,
  Sparkles,
  Sprout,
  StickyNote,
  Target,
  Telescope,
  Trophy,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

/** Pictograms a note type (zone) can wear. Stored in data by their key. */
export const ZONE_ICONS: Record<string, LucideIcon> = {
  lightbulb: Lightbulb,
  trophy: Trophy,
  puzzle: Puzzle,
  'book-open': BookOpen,
  'flask-conical': FlaskConical,
  'circle-help': CircleHelp,
  quote: Quote,
  target: Target,
  sparkles: Sparkles,
  telescope: Telescope,
  microscope: Microscope,
  brain: Brain,
  atom: Atom,
  rocket: Rocket,
  'chart-line': ChartLine,
  database: Database,
  code: Code,
  bot: Bot,
  scale: Scale,
  ruler: Ruler,
  wrench: Wrench,
  zap: Zap,
  flame: Flame,
  feather: Feather,
  heart: Heart,
  flag: Flag,
  compass: Compass,
  anchor: Anchor,
  globe: Globe,
  'graduation-cap': GraduationCap,
  'book-marked': BookMarked,
  sprout: Sprout,
  'sticky-note': StickyNote,
};

export const zoneIcon = (key: string): LucideIcon => ZONE_ICONS[key] ?? StickyNote;

/** The resort palette: every trail and zone colour is picked from here. */
export const SWATCHES = [
  '#2E9BFF', // lagoon blue
  '#13B3C6', // sea teal
  '#2FB874', // palm leaf
  '#9ACD32', // lime
  '#FFB020', // sunshine
  '#FF8A3D', // tangerine
  '#FF5E57', // coral
  '#FF6FAE', // flamingo
  '#8B6CFF', // grape
  '#5B6CFF', // twilight
];

/** Papers that aren't on any trail wear this blue, as the map legend says. */
export const UNTRAILED = '#2E9BFF';

/** Colour for a new trail: the first unused swatch, never the untrailed blue, so a paper on
 *  a new trail never looks like it's on no trail at all. */
export function nextTrailColor(used: string[]): string {
  const taken = new Set(used.map((c) => c.toUpperCase()));
  const pool = SWATCHES.filter((c) => c !== UNTRAILED);
  return pool.find((c) => !taken.has(c)) ?? pool[used.length % pool.length];
}

/** Darken a hex colour, for the pressable lip under discs and pills. */
export function shade(hex: string, amount = 0.18): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.round(c * (1 - amount)));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Mix a hex colour with white; `amount` is how much of the colour survives. */
export function tint(hex: string, amount = 0.14): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(255 - (255 - c) * amount);
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Ink that stays readable on a colour: deep navy for light fills, white for dark ones. */
const NAVY = '#17325C';
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
function mix(hex: string, toward: string, t: number): string {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(toward.slice(1), 16);
  const ch = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

/** Icon colour on a coloured disc: white while it keeps 3:1, otherwise navy ink. */
export function inkOn(hex: string): string {
  return luminance(hex) > 0.3 ? NAVY : '#FFFFFF';
}

/**
 * Fill + text colour for words printed on a coloured pill, always at least 4.5:1.
 * Bright colours keep their fill and take navy ink; mid-tones are nudged lighter (navy ink)
 * or deeper (white ink), whichever is the smaller move.
 */
export function pillColors(hex: string): { fill: string; ink: string } {
  const L = luminance(hex);
  const navy = luminance(NAVY);
  if (contrast(L, navy) >= 4.5) return { fill: hex, ink: NAVY };
  if (contrast(L, 1) >= 4.5) return { fill: hex, ink: '#FFFFFF' };
  const lighten = contrast(L, navy) >= contrast(L, 1);
  for (let t = 0.04; t < 1; t += 0.04) {
    const fill = mix(hex, lighten ? '#FFFFFF' : '#0F2A52', t);
    const Lf = luminance(fill);
    if (lighten ? contrast(Lf, navy) >= 4.6 : contrast(Lf, 1) >= 4.6) return { fill, ink: lighten ? NAVY : '#FFFFFF' };
  }
  return { fill: hex, ink: NAVY };
}

/** CSS variables for a pill or chip tinted by `hex`: --c (identity), --c-fill and --c-ink (readable). */
export function pillVars(hex: string): CSSProperties {
  const { fill, ink } = pillColors(hex);
  return { ['--c' as string]: hex, ['--c-fill' as string]: fill, ['--c-ink' as string]: ink };
}

export function ZoneDisc({ icon, color, size = 28 }: { icon: string; color: string; size?: number }) {
  const Icon = zoneIcon(icon);
  return (
    <span
      className="zone-disc"
      style={{ width: size, height: size, background: color, color: inkOn(color), boxShadow: `0 2px 0 ${shade(color, 0.22)}` }}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.56)} strokeWidth={2.6} />
    </span>
  );
}
