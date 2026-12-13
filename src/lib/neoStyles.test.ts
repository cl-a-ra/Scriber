import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ThemeConfig } from './themeStyles';
import { contrastRatio, neoPalette, readableOn } from './neoStyles';

test('contrast maths and readable ink selection', () => {
  assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 0.01);
  assert.ok(contrastRatio(readableOn('#777777'), '#777777') >= 4.5);
  assert.equal(readableOn('#ffffff', ['#eeeeee', '#222222']), '#222222');
});

// themeStyles.ts imports image assets that plain node cannot load, so read the colour tokens from its source.
const source = readFileSync(new URL('./themeStyles.ts', import.meta.url), 'utf8');
const THEME_CONFIGS: Record<string, ThemeConfig> = {};
for (const match of source.matchAll(/'([a-z-]+)':\s*\{([^}]*?primary:[^}]*?)\}/g)) {
  const fields = Object.fromEntries([...match[2].matchAll(/(\w+):\s*'([^']*)'/g)].map((m) => [m[1], m[2]]));
  THEME_CONFIGS[match[1]] = fields as unknown as ThemeConfig;
}
test('found every theme preset', () => assert.ok(Object.keys(THEME_CONFIGS).length >= 6, Object.keys(THEME_CONFIGS).join()));

for (const [id, theme] of Object.entries(THEME_CONFIGS)) {
  for (const dark of [false, true]) {
    test(`${id} ${dark ? 'dark' : 'light'}: surface text >= 4.5:1 and ink visible`, () => {
      const p = neoPalette(theme, dark);
      for (const [name, s] of Object.entries({ bot: p.bot, user: p.user, closed: p.closed, built: p.built, ai: p.ai, care: p.care, error: p.error, chipOff: p.chipOff })) {
        assert.ok(contrastRatio(s.fg, s.bg) >= 4.5, `${id} ${dark ? 'dark' : 'light'} ${name}: ${contrastRatio(s.fg, s.bg).toFixed(2)}`);
      }
      assert.ok(contrastRatio(p.ink, p.bg) >= 4.5);
    });
  }
}

import { ACTION_COLOR_SLOTS, MOOD_COLOR_SLOTS, hexToHsl, hslToHex, quoteSurfaces, vividColor, vividHues } from './neoStyles';
import type { Mood } from '../types/moodChat';

test('hsl round trip and vivid colour nudging', () => {
  const [h, s, l] = hexToHsl('#3b82f6');
  assert.ok(contrastRatio(hslToHex(h, s, l), '#3b82f6') < 1.05);
  // a pale ink-on-colour request that would fail is nudged until it passes
  assert.ok(contrastRatio('#000000', vividColor(240, '#000000', false)) >= 4.5);
  assert.ok(contrastRatio('#ffffff', vividColor(60, '#ffffff', true)) >= 4.5);
  assert.ok(contrastRatio('#ffffff', vividColor(60, '#ffffff', true, 1)) >= 4.5);
});

test('theme presets: all nine found', () => assert.equal(Object.keys(THEME_CONFIGS).length, 9));

for (const [id, theme] of Object.entries(THEME_CONFIGS)) {
  for (const dark of [false, true]) {
    test(`${id} ${dark ? 'dark' : 'light'}: vivid palette is related, distinct and readable`, () => {
      const p = neoPalette(theme, dark);
      const label = `${id} ${dark ? 'dark' : 'light'}`;
      const hues = vividHues(theme);
      assert.equal(p.vivid.length, 6);
      assert.ok(Math.abs(hexToHsl(p.vivid[0].bg)[0] - hexToHsl(theme.primary)[0]) < 8 || hexToHsl(theme.primary)[1] < 8, `${label} anchors on primary hue`);
      assert.ok(hues.length === 6 && new Set(hues.map(Math.round)).size === 6);
      const surfaces: [string, { bg: string; fg: string }][] = [
        ...p.vivid.map((s, i) => [`vivid${i}`, s] as [string, typeof s]),
        ...(Object.keys(MOOD_COLOR_SLOTS) as Mood[]).flatMap((m) => [[`mood ${m}`, p.mood[m]], [`soft ${m}`, p.moodSoft[m]]] as [string, typeof p.bot][]),
        ...Object.entries(p.intent).map(([k, s]) => [`intent ${k}`, s] as [string, typeof p.bot]),
        ...p.action.map((s, i) => [`action${i}`, s] as [string, typeof p.bot]),
        ['selected', p.selected], ['save', p.save],
      ];
      for (const [name, s] of surfaces) assert.ok(contrastRatio(s.fg, s.bg) >= 4.5, `${label} ${name}: ${contrastRatio(s.fg, s.bg).toFixed(2)}`);
      for (const m of Object.keys(MOOD_COLOR_SLOTS) as Mood[]) assert.ok(contrastRatio(p.ink, p.mood[m].bg) >= 4.5, `${label} ink on ${m}`);
      assert.equal(new Set(Object.values(p.mood).map((s) => s.bg)).size, 10, `${label}: ten distinct mood colours`);
      assert.equal(new Set(Object.values(p.intent).map((s) => s.bg)).size, 3);
      assert.equal(new Set(p.action.map((s) => s.bg)).size, ACTION_COLOR_SLOTS.length);
      for (const m of Object.keys(MOOD_COLOR_SLOTS) as Mood[]) {
        const q = quoteSurfaces(p, m);
        assert.notEqual(q.built.bg, q.ai.bg);
        assert.ok(contrastRatio(q.built.fg, q.built.bg) >= 4.5 && contrastRatio(q.ai.fg, q.ai.bg) >= 4.5);
        // the card is a different colour from its own mood
        assert.notEqual(q.built.bg, p.mood[m].bg);
      }
      // selected chip stays distinguishable from every unselected chip colour
      for (const s of [...p.vivid, ...Object.values(p.mood)]) assert.ok(contrastRatio(p.selected.bg, s.bg) >= 1.3, `${label} selected vs chip ${s.bg}: ${contrastRatio(p.selected.bg, s.bg).toFixed(2)}`);
      // ink stays near-black in light and near-white in dark; dots are low contrast
      assert.ok(dark ? luminanceOf(p.ink) > 0.5 : luminanceOf(p.ink) < 0.2, `${label} ink`);
      assert.ok(contrastRatio(p.dot, p.bg) < 1.6);
    });
  }
}

import { luminance as luminanceOf, NEO_CSS } from './neoStyles';
test('css keeps focus ring, 44px targets, and disables tilt under reduced motion', () => {
  assert.match(NEO_CSS, /min-height: 44px/);
  assert.match(NEO_CSS, /focus-visible[^}]*outline: 3px solid/);
  assert.match(NEO_CSS, /prefers-reduced-motion: reduce\) \{[^]*neo-tilt-l[^}]*transform: none/);
});

import { NEO_APP_CSS, neoAppVars } from './neoStyles';
for (const [id, theme] of Object.entries(THEME_CONFIGS)) {
  for (const dark of [false, true]) {
    test(`${id} ${dark ? 'dark' : 'light'}: app-wide neo variables are readable and theme-driven`, () => {
      const v = neoAppVars(theme, dark);
      const pairs: [string, string, string][] = [['card', '--neo-card', '--neo-card-fg'], ['primary', '--neo-primary', '--neo-primary-fg'], ['selected', '--neo-sel', '--neo-sel-fg'],
        ...[0, 1, 2, 3, 4, 5].map((n) => [`v${n}`, `--neo-v${n}`, `--neo-v${n}-fg`] as [string, string, string])];
      for (const [name, bg, fg] of pairs) assert.ok(contrastRatio(v[fg], v[bg]) >= 4.5, `${id} ${dark} ${name}: ${contrastRatio(v[fg], v[bg]).toFixed(2)}`);
      assert.ok(contrastRatio(v['--neo-ink'], v['--neo-bg']) >= 4.5);
      assert.ok(contrastRatio(v['--neo-ink'], v['--neo-card']) >= 4.5, `${id} ${dark} ink on card`);
      assert.equal(v['--neo-primary'], theme.primary);
      assert.equal(new Set([0, 1, 2, 3, 4, 5].map((n) => v[`--neo-v${n}`])).size, 6);
    });
  }
}

test('app-wide css is scoped, accessible, and leaves type and the shared image alone', () => {
  const rules = NEO_APP_CSS.split('\n').filter((line) => /^[.@}]/.test(line) && !line.startsWith('}'));
  for (const line of rules.filter((l) => !l.startsWith('@') && !l.startsWith('  '))) assert.match(line, /^\.neo-app/, line);
  assert.doesNotMatch(NEO_APP_CSS, /font-size|font-weight|font-family/);
  assert.doesNotMatch(NEO_APP_CSS, /#[0-9a-fA-F]{3,8}\b/, 'no hard-coded colours');
  assert.match(NEO_APP_CSS, /focus-visible[^}]*outline: 3px solid/);
  assert.match(NEO_APP_CSS, /prefers-reduced-motion: reduce\) \{[^]*transform: none/);
  assert.match(NEO_APP_CSS, /\.neo-keep/);
  assert.match(NEO_APP_CSS, /min-height: 44px/);
});
