import type { ThemeConfig } from './themeStyles';
import type { Intent, Mood } from '../types/moodChat';

// Neobrutalist palette for the Mood chat, derived entirely from the active theme.
const channel = (value: number) => {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const parse = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
};
const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

export const luminance = (hex: string) => {
  const [r, g, b] = parse(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
export const contrastRatio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
export const mix = (a: string, b: string, weightOfB: number) => {
  const [pa, pb] = [parse(a), parse(b)];
  return toHex(pa.map((v, i) => v * (1 - weightOfB) + pb[i] * weightOfB));
};
/** First preferred colour that reads at >= 4.5:1 on bg, otherwise pure black or white, whichever is stronger. */
export const readableOn = (bg: string, preferred: string[] = []) => {
  const ok = preferred.find((c) => contrastRatio(c, bg) >= 4.5);
  if (ok) return ok;
  return contrastRatio('#000000', bg) >= contrastRatio('#ffffff', bg) ? '#000000' : '#ffffff';
};

export interface NeoSurface { bg: string; fg: string }
export interface NeoPalette {
  ink: string; bg: string; shadow: string; focus: string; dot: string;
  bot: NeoSurface; user: NeoSurface; closed: NeoSurface; built: NeoSurface; ai: NeoSurface; care: NeoSurface; error: NeoSurface; chipOff: NeoSurface;
  /** Six flat accent colours: theme-hue family, warm to cool is not guaranteed, see `warmToCool`. */
  vivid: NeoSurface[];
  /** The same six, ordered warmest to coolest (nearest orange first). */
  warmToCool: NeoSurface[];
  mood: Record<Mood, NeoSurface>;
  moodSoft: Record<Mood, NeoSurface>;
  intent: Record<Intent, NeoSurface>;
  /** Softer, Stronger, Shorter, Another. */
  action: NeoSurface[];
  /** Selected chip: deeper than any chip colour, so it stays obviously chosen. */
  selected: NeoSurface;
  save: NeoSurface;
}

// ---- HSL helpers and the vivid palette ----
export const hexToHsl = (hex: string): [number, number, number] => {
  const [r, g, b] = parse(hex).map((v) => v / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2; const d = max - min;
  if (d === 0) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s * 100, l * 100];
};
export const hslToHex = (h: number, s: number, l: number) => {
  const hh = ((h % 360) + 360) % 360; const ss = s / 100; const ll = l / 100;
  const a = ss * Math.min(ll, 1 - ll);
  const f = (n: number) => { const k = (n + hh / 30) % 12; return ll - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return toHex([f(0) * 255, f(8) * 255, f(4) * 255]);
};
const hueGap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** A flat colour at the given hue; lightness is nudged away from the ink until ink text reads on it at >= 4.5:1. */
export const vividColor = (hue: number, ink: string, darkMode: boolean, shift = 0) => {
  const saturation = (darkMode ? 62 : 78) - (shift ? 8 : 0);
  let lightness = (darkMode ? 38 : 70) + (shift ? (darkMode ? 7 : 6) : 0);
  const step = darkMode ? -2 : 2; // dark mode: ink is near-white, so go deeper; light mode: ink is near-black, so go lighter
  let hex = hslToHex(hue + (shift ? 14 : 0), saturation, lightness);
  while (contrastRatio(ink, hex) < 4.5 && lightness > 6 && lightness < 94) { lightness += step; hex = hslToHex(hue + (shift ? 14 : 0), saturation, lightness); }
  return hex;
};

/** Hue anchors: the theme primary's hue, the accent's hue (or a stand-in if too close), then analogous and triadic/complementary steps. */
export const vividHues = (theme: ThemeConfig) => {
  const hp = hexToHsl(theme.primary)[0];
  let ha = hexToHsl(theme.accent)[0];
  if (hueGap(hp, ha) < 25) ha = hp - 50;
  return [hp, ha, hp + 45, hp + 120, hp + 180, hp + 250].map((h) => ((h % 360) + 360) % 360);
};

export const MOOD_COLOR_SLOTS: Record<Mood, { slot: number; shift: boolean }> = {
  angry: { slot: 0, shift: false }, anxious: { slot: 0, shift: true },
  overwhelmed: { slot: 1, shift: false }, hopeful: { slot: 1, shift: true },
  proud: { slot: 2, shift: false }, unmotivated: { slot: 2, shift: true },
  grateful: { slot: 4, shift: false }, heartbroken: { slot: 4, shift: true },
  calm: { slot: 5, shift: false }, lonely: { slot: 5, shift: true },
};
export const INTENT_COLOR_SLOTS: Record<Intent, number> = { comfort: 4, push: 1, perspective: 3 };
export const ACTION_COLOR_SLOTS = [3, 4, 2, 5]; // Softer, Stronger, Shorter, Another (indices into warmToCool)

export const neoPalette = (theme: ThemeConfig, darkMode: boolean): NeoPalette => {
  const bg = darkMode ? theme.bgDark : theme.bgLight;
  const card = darkMode ? theme.cardDark : theme.cardLight;
  const text = darkMode ? theme.textDark : theme.textLight;
  const ink = readableOn(bg, [text, darkMode ? '#ffffff' : '#000000']);
  const surface = (fill: string): NeoSurface => ({ bg: fill, fg: readableOn(fill, [text, ink, '#000000', '#ffffff']) });
  const inkSurface = (fill: string): NeoSurface => ({ bg: fill, fg: readableOn(fill, [ink, '#000000', '#ffffff']) });
  const hues = vividHues(theme);
  const vivid = hues.map((h) => inkSurface(vividColor(h, ink, darkMode)));
  const order = [...hues.keys()].sort((a, b) => hueGap(hues[a], 25) - hueGap(hues[b], 25));
  const warmToCool = order.map((i) => vivid[i]);
  const mood = {} as Record<Mood, NeoSurface>;
  const moodSoft = {} as Record<Mood, NeoSurface>;
  for (const [name, { slot, shift }] of Object.entries(MOOD_COLOR_SLOTS) as [Mood, { slot: number; shift: boolean }][]) {
    const hue = hues[order[slot]];
    mood[name] = inkSurface(vividColor(hue, ink, darkMode, shift ? 1 : 0));
    moodSoft[name] = inkSurface(mix(mood[name].bg, card, 0.45));
  }
  const intent = Object.fromEntries(Object.entries(INTENT_COLOR_SLOTS).map(([k, slot]) => [k, warmToCool[slot]])) as Record<Intent, NeoSurface>;
  const action = ACTION_COLOR_SLOTS.map((slot) => warmToCool[slot]);
  const chipColors = [...vivid, ...Object.values(mood)].map((s) => s.bg);
  // Selected chip: primary pulled toward the ink until it clearly differs from every chip colour.
  let weight = 0.25;
  const distinct = (c: string) => chipColors.every((other) => contrastRatio(c, other) >= 1.3);
  let selectedBg = mix(theme.primary, ink, weight);
  while (!distinct(selectedBg) && weight < 0.85) { weight += 0.05; selectedBg = mix(theme.primary, ink, weight); }
  return {
    ink, bg,
    shadow: ink,
    focus: ink,
    dot: mix(bg, ink, darkMode ? 0.16 : 0.12),
    bot: surface(card),
    user: surface(theme.primary),
    closed: surface(darkMode ? mix(card, theme.accentBg, 0.82) : theme.accentBg),
    built: surface(mix(card, theme.accent, darkMode ? 0.32 : 0.22)),
    ai: surface(mix(card, theme.primary, darkMode ? 0.4 : 0.14)),
    care: surface(mix(bg, darkMode ? '#7fb3a0' : '#9fd3c0', darkMode ? 0.3 : 0.55)),
    error: surface(darkMode ? '#4a1717' : '#fee2e2'),
    chipOff: surface(card),
    vivid, warmToCool, mood, moodSoft, intent, action,
    selected: surface(selectedBg),
    save: surface(theme.primary),
  };
};

/** Quote-card colours for a chosen mood: two palette colours that are not the mood's own hue family. */
export const quoteSurfaces = (pal: NeoPalette, mood: Mood | null) => {
  const own = mood ? hexToHsl(pal.mood[mood].bg)[0] : -999;
  const others = pal.warmToCool.filter((s) => hueGap(hexToHsl(s.bg)[0], own) >= 30);
  const pool = others.length >= 2 ? others : pal.warmToCool;
  return { built: pool[Math.floor(pool.length / 2) - 1] ?? pool[0], ai: pool[pool.length - 1] };
};

/** Scoped CSS for hover / press / focus states (inline styles cannot express these). */
export const NEO_CSS = `
.neo-mood { --neo-border: 3px; background-color: var(--neo-bg); background-image: radial-gradient(var(--neo-dot) 1.5px, transparent 1.6px); background-size: 16px 16px; border-radius: 0.75rem; padding: 0.75rem; }
@media (min-width: 640px) { .neo-mood { padding: 1.25rem; } }
.neo-mood .neo-tilt-l { transform: rotate(-1deg); }
.neo-mood .neo-tilt-r { transform: rotate(1deg); }
.neo-mood .neo-tilt-l, .neo-mood .neo-tilt-r { backface-visibility: hidden; -webkit-font-smoothing: antialiased; }
.neo-mood .neo-card { position: relative; }
.neo-mood .neo-sticker { position: absolute; top: -14px; right: -10px; display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 3px solid var(--neo-ink); border-radius: 9999px; box-shadow: 2px 2px 0 0 var(--neo-ink); transform: rotate(12deg); }
.neo-mood .neo-box { border: 3px solid var(--neo-ink); box-shadow: 4px 4px 0 0 var(--neo-ink); border-radius: 0.5rem; overflow-wrap: anywhere; }
.neo-mood .neo-btn { border: 3px solid var(--neo-ink); box-shadow: 3px 3px 0 0 var(--neo-ink); border-radius: 0.5rem; min-height: 44px; font-weight: 600; transition: transform 80ms, box-shadow 80ms; cursor: pointer; }
.neo-mood strong { font-weight: 700; }
.neo-mood .neo-btn:hover:not(:disabled) { transform: translate(-1px, -1px); box-shadow: 4px 4px 0 0 var(--neo-ink); }
.neo-mood .neo-btn:active:not(:disabled), .neo-mood .neo-btn[aria-pressed='true'] { transform: translate(2px, 2px); box-shadow: 1px 1px 0 0 var(--neo-ink); }
.neo-mood .neo-btn:disabled { opacity: 0.55; cursor: not-allowed; box-shadow: 2px 2px 0 0 var(--neo-ink); }
.neo-mood .neo-save { box-shadow: 5px 5px 0 0 var(--neo-ink); }
.neo-mood .neo-btn[aria-pressed='true'] { box-shadow: inset 0 0 0 2px var(--neo-bg), 1px 1px 0 0 var(--neo-ink); }
.neo-mood .neo-btn:focus-visible, .neo-mood .neo-field:focus-within, .neo-mood summary:focus-visible { outline: 3px solid var(--neo-ink); outline-offset: 3px; }
.neo-mood .neo-field:focus-within { outline-style: dashed; }
@media (prefers-reduced-motion: reduce) { .neo-mood .neo-btn { transition: none; } .neo-mood .neo-tilt-l, .neo-mood .neo-tilt-r { transform: none; } .neo-mood strong { font-weight: 700; }
.neo-mood .neo-btn:hover:not(:disabled), .neo-mood .neo-btn:active:not(:disabled) { transform: none; } }
`;

/** CSS custom properties for the app-wide neobrutalist layer, set on the root wrapper; every colour comes from the active theme and dark mode. */
export const neoAppVars = (theme: ThemeConfig, darkMode: boolean): Record<string, string> => {
  const p = neoPalette(theme, darkMode);
  const vars: Record<string, string> = {
    '--neo-ink': p.ink, '--neo-bg': p.bg, '--neo-dot': p.dot,
    '--neo-card': p.bot.bg, '--neo-card-fg': p.bot.fg,
    '--neo-primary': p.user.bg, '--neo-primary-fg': p.user.fg,
    '--neo-sel': p.selected.bg, '--neo-sel-fg': p.selected.fg,
  };
  p.warmToCool.forEach((s, i) => { vars[`--neo-v${i}`] = s.bg; vars[`--neo-v${i}-fg`] = s.fg; });
  return vars;
};

/** Six fill colours as classes: .neo-fill-N sets one, .neo-cycle spreads them across siblings (and chip buttons below). */
const NEO_SLOTS = [0, 1, 2, 3, 4, 5];
const NEO_FILL_RULES = NEO_SLOTS.map((n) => `.neo-app .neo-fill-${n}, .neo-app .neo-cycle:nth-child(6n + ${n + 1}) { background: var(--neo-v${n}) !important; color: var(--neo-v${n}-fg) !important; }`).join('\n');
const NEO_CHIP_RULES = NEO_SLOTS.map((n) => `.neo-app button.rounded-full.text-xs.font-medium:not(.text-white):not(.neo-keep *):nth-child(6n + ${n + 1}) { background: var(--neo-v${n}) !important; color: var(--neo-v${n}-fg) !important; }`).join('\n');

/**
 * App-wide neobrutalist layer. Everything is scoped under .neo-app, which App only adds while the
 * "Neobrutalist style" preference is on, so with the switch off none of this applies.
 * Type size and weight are never changed here. The shareable image (canvas) and the Design-studio
 * preview (.neo-keep) are excluded on purpose.
 */
export const NEO_APP_CSS = `
.neo-app { --neo-b: 3px; --neo-b-sm: 2px; background-image: radial-gradient(var(--neo-dot) 1.5px, transparent 1.6px); background-size: 16px 16px; }
.neo-app :is(.rounded-2xl, .rounded-3xl, .rounded-xl):not(.neo-keep):not(.neo-keep *) { border-radius: 0.5rem; }
.neo-app :is(.rounded-2xl, .rounded-3xl, .rounded-xl).border:not(.neo-keep):not(.neo-keep *) { border: var(--neo-b) solid var(--neo-ink) !important; box-shadow: 4px 4px 0 0 var(--neo-ink); }
.neo-app :is(.border-t, .border-b, .border-y):not(.neo-keep *) { border-color: var(--neo-ink) !important; }
.neo-app hr { border-color: var(--neo-ink); border-top-width: 2px; opacity: 1; }
.neo-app :is(.divide-y, .divide-x) > * { border-color: var(--neo-ink) !important; }

.neo-app button:not(:disabled):not(.neo-keep *):not(.neo-flat) { transition: transform 80ms, box-shadow 80ms; }
.neo-app button.border:not(:disabled):not(.neo-keep *):not(.neo-flat) { cursor: pointer; }
.neo-app button.border:not(:disabled):not(.neo-keep *):not(.neo-flat):hover { transform: translate(-1px, -1px); box-shadow: 5px 5px 0 0 var(--neo-ink); }
.neo-app button.border:not(:disabled):not(.neo-keep *):not(.neo-flat):active { transform: translate(2px, 2px); box-shadow: 1px 1px 0 0 var(--neo-ink); }
.neo-app button:disabled { opacity: 0.55; cursor: not-allowed; }

.neo-app :is(input:not([type='checkbox'], [type='radio'], [type='range'], [type='color'], [type='file'], [type='hidden']), textarea, select):not(.neo-keep *) {
  border: var(--neo-b-sm) solid var(--neo-ink) !important; border-radius: 0.5rem;
}
.neo-app :is(input, textarea, select, button, a, summary, [role='switch'], [tabindex]):focus-visible { outline: 3px solid var(--neo-ink) !important; outline-offset: 2px; }
.neo-app :is(input, textarea, select):focus-visible { box-shadow: 3px 3px 0 0 var(--neo-ink); }
.neo-app :is(input[type='checkbox'], input[type='radio'], input[type='range']) { accent-color: var(--neo-primary); }

.neo-app dialog.sanctuary-sheet { border: var(--neo-b) solid var(--neo-ink) !important; box-shadow: 6px 6px 0 0 var(--neo-ink); border-radius: 0.5rem; }
.neo-app dialog.sanctuary-sheet::backdrop { background: rgba(0, 0, 0, 0.55); backdrop-filter: none; }
.neo-app dialog.sanctuary-sheet h2 { display: inline-block; padding: 0.15rem 0.6rem; border: var(--neo-b-sm) solid var(--neo-ink); border-radius: 0.5rem; background: var(--neo-v1); color: var(--neo-v1-fg); box-shadow: 3px 3px 0 0 var(--neo-ink); }
.neo-app dialog.sanctuary-sheet [aria-label^='Close'] { background: var(--neo-v0) !important; color: var(--neo-v0-fg) !important; border: var(--neo-b-sm) solid var(--neo-ink); border-radius: 0.5rem; box-shadow: 2px 2px 0 0 var(--neo-ink); }

.neo-app #scriber-header { border-bottom: var(--neo-b) solid var(--neo-ink) !important; box-shadow: 0 4px 0 0 var(--neo-ink); backdrop-filter: none; background-color: var(--neo-card) !important; }
.neo-app #scriber-header [aria-label='Scriber home'] > span:first-child { border: var(--neo-b-sm) solid var(--neo-ink); border-radius: 0.5rem; box-shadow: 3px 3px 0 0 var(--neo-ink); background: var(--neo-v1) !important; color: var(--neo-v1-fg) !important; }
.neo-app nav[aria-label='Main navigation'] { border-top: var(--neo-b) solid var(--neo-ink) !important; box-shadow: 0 -4px 0 0 var(--neo-ink); backdrop-filter: none; background-color: var(--neo-card) !important; }
.neo-app nav[aria-label='Main navigation'] button { border: var(--neo-b-sm) solid transparent; border-radius: 0.5rem; color: var(--neo-card-fg) !important; }
.neo-app nav[aria-label='Main navigation'] button > span:first-child { background: transparent !important; color: inherit !important; border-radius: 0.5rem; }
.neo-app nav[aria-label='Main navigation'] button[aria-current='page'] { border-color: var(--neo-ink); box-shadow: 3px 3px 0 0 var(--neo-ink); transform: translateY(-3px); }
.neo-app #nav-tab-studio[aria-current='page'] { background: var(--neo-primary); color: var(--neo-primary-fg) !important; }
.neo-app #nav-tab-explore[aria-current='page'] { background: var(--neo-v0); color: var(--neo-v0-fg) !important; }
.neo-app #nav-tab-manifest[aria-current='page'] { background: var(--neo-v1); color: var(--neo-v1-fg) !important; }
.neo-app #nav-tab-mood[aria-current='page'] { background: var(--neo-v2); color: var(--neo-v2-fg) !important; }
.neo-app #nav-tab-favorites[aria-current='page'] { background: var(--neo-v3); color: var(--neo-v3-fg) !important; }
.neo-app #nav-tab-profile[aria-current='page'] { background: var(--neo-v4); color: var(--neo-v4-fg) !important; }

.neo-app [role='tab'] { border: var(--neo-b-sm) solid var(--neo-ink); border-radius: 0.5rem; box-shadow: 2px 2px 0 0 var(--neo-ink); min-height: 44px; }
.neo-app [role='tab'][aria-selected='true'] { background: var(--neo-primary) !important; color: var(--neo-primary-fg) !important; box-shadow: 1px 1px 0 0 var(--neo-ink); transform: translate(1px, 1px); }

.neo-app :is(.rounded-\\[2rem\\], .rounded-\\[1\\.5rem\\]):not(.neo-keep *) { border-radius: 0.5rem; }
.neo-app .rounded-\\[2rem\\].border { border: var(--neo-b) solid var(--neo-ink) !important; box-shadow: 4px 4px 0 0 var(--neo-ink); }
.neo-app .border-dashed.border.border-dashed.border:not(.neo-keep *) { border-style: dashed !important; box-shadow: none !important; }
.neo-app .neo-keep.border { border: var(--neo-b) solid var(--neo-ink) !important; box-shadow: 5px 5px 0 0 var(--neo-ink); border-radius: 0.5rem; }

.neo-app :is(h1, h2).font-display:not(dialog *):not(.neo-fill *) { width: fit-content; max-width: 100%; padding: 0.1rem 0.6rem; border: var(--neo-b-sm) solid var(--neo-ink); border-radius: 0.5rem; background: var(--neo-v1); color: var(--neo-v1-fg); box-shadow: 3px 3px 0 0 var(--neo-ink); overflow-wrap: anywhere; }
.neo-app h1.font-display:not(dialog *):not(.neo-fill *) { background: var(--neo-v2); color: var(--neo-v2-fg); }
.neo-app :is(h1, h2).font-display:not(dialog *):not(.neo-fill *) :is(span, svg) { color: inherit !important; }
.neo-app .text-center :is(h1, h2).font-display:not(dialog *):not(.neo-fill *) { margin-left: auto; margin-right: auto; }

${NEO_FILL_RULES}
.neo-app .neo-fill { border: var(--neo-b) solid var(--neo-ink) !important; box-shadow: 4px 4px 0 0 var(--neo-ink); border-radius: 0.5rem; }
.neo-app .neo-fill * { color: inherit !important; }
.neo-app .neo-fill :is(svg, path) { stroke: currentColor; }

.neo-app :is(button, a).text-white:not([class*='bg-']):not(.neo-keep *):not(.neo-flat):not(.neo-fill) { background: var(--neo-primary) !important; color: var(--neo-primary-fg) !important; border: var(--neo-b-sm) solid var(--neo-ink); border-radius: 0.5rem; box-shadow: 3px 3px 0 0 var(--neo-ink); }
.neo-app :is(button, a).text-white:not([class*='bg-']):not(.neo-keep *):not(.neo-flat):not(:disabled):hover { transform: translate(-1px, -1px); box-shadow: 4px 4px 0 0 var(--neo-ink); }
.neo-app :is(button, a).text-white:not([class*='bg-']):not(.neo-keep *):not(.neo-flat):not(:disabled):active { transform: translate(2px, 2px); box-shadow: 1px 1px 0 0 var(--neo-ink); }
.neo-app button.border:not(.neo-keep *):not(.neo-flat) { border-width: var(--neo-b-sm); border-color: var(--neo-ink) !important; border-radius: 0.5rem; box-shadow: 3px 3px 0 0 var(--neo-ink); }
.neo-app button.rounded-full.text-xs.font-medium:not(.neo-keep *) { border: var(--neo-b-sm) solid var(--neo-ink) !important; border-radius: 0.5rem; box-shadow: 2px 2px 0 0 var(--neo-ink); }
${NEO_CHIP_RULES}
.neo-app button.rounded-full.text-xs.font-medium.text-white:not(.neo-keep *) { background: var(--neo-sel) !important; color: var(--neo-sel-fg) !important; box-shadow: inset 0 0 0 2px var(--neo-bg), 1px 1px 0 0 var(--neo-ink); transform: translate(1px, 1px); }
.neo-app button[aria-pressed='true']:not(.neo-keep *) { box-shadow: inset 0 0 0 2px var(--neo-bg), 1px 1px 0 0 var(--neo-ink); }
.neo-app [role='tablist'] { gap: 0.5rem; padding: 0.5rem; }
.neo-app [role='switch'] > span:last-child { border: var(--neo-b-sm) solid var(--neo-ink); }

@media (prefers-reduced-motion: reduce) {
  .neo-app button, .neo-app [role='tab'] { transition: none !important; }
  .neo-app button.border:not(:disabled):hover, .neo-app button.border:not(:disabled):active, .neo-app nav[aria-label='Main navigation'] button[aria-current='page'], .neo-app [role='tab'][aria-selected='true'] { transform: none !important; }
  .neo-app .neo-tilt { transform: none !important; }
}
`;
