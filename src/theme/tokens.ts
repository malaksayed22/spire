/**
 * Design tokens for the Spire interface.
 *
 * Surfaces step up in lightness (no heavy shadows) to signal interactivity.
 * The accent colour is reserved for action items. System state uses a muted
 * semantic palette: amber = running, green = succeeded, red = needs a human.
 */
export const colors = {
  background: '#0F172A',
  pane: '#131C30',
  raised: '#1E293B',
  elevated: '#172238',
  terminal: '#0F172A',
  interactive: '#27354B',
  /** Interactive surface under the pointer: one step lighter than `interactive`. */
  hover: '#2F4059',
  /** Interactive surface that has keyboard focus: one step lighter again than `hover`. */
  focusSurface: '#374A66',
  border: '#2A3850',
  borderStrong: '#3B4A63',
  /** Outline of an input or button: at least 3:1 against `background`, `pane` and `raised`. */
  controlBorder: '#6B7C95',

  text: '#E2E8F0',
  textMuted: '#94A3B8',
  /** Placeholder text: 4.6:1 even on the lightest (focused) input surface. */
  placeholder: '#AEBBCF',

  accent: '#4F46E5',
  accentPressed: '#4338CA',
  accentHover: '#5A52E8',
  accentFocus: '#6259EC',
  onAccent: '#FFFFFF',
  focus: '#818CF8',
  focusRing: 'rgba(129, 140, 248, 0.16)',
  brand: '#A5B4FC',

  running: '#E3B04B',
  success: '#3FB984',
  danger: '#F47C74',
  dangerHover: '#F58E87',
  dangerFocus: '#F7A09A',
  /** Neutral colour of a data series. State colours are never used for plain data. */
  series: '#7C93B5',

  runningTint: 'rgba(227, 176, 75, 0.14)',
  successTint: 'rgba(63, 185, 132, 0.14)',
  dangerTint: 'rgba(244, 124, 116, 0.14)',
  scrim: 'rgba(8, 12, 24, 0.72)',
} as const;

/**
 * Syntax-highlight palette for JSON, XML-RPC and logs. Muted, deliberately not the action accent
 * and not the amber/green/red state colours. Each is above 7:1 on the darkest surface.
 */
export const syntax = {
  key: '#7DD3FC',
  string: '#B7C9A8',
  number: '#E8B9A0',
  literal: '#C9B6E4',
  punctuation: '#94A3B8',
  tag: '#7DD3FC',
  attribute: '#C9B6E4',
} as const;

export type SyntaxKind = keyof typeof syntax;

export type ColorName = keyof typeof colors;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
} as const;

/** Minimum touch target (WCAG 2.5.5 / iOS HIG). */
export const HIT_TARGET = 44;

export const fonts = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  mono: 'JetBrainsMono_400Regular',
  display: 'InstrumentSerif_400Regular',
} as const;

export const typography = {
  /** The Playground greeting. Inter, like all conversational text; only the brand wordmark uses the serif. */
  display: { fontFamily: fonts.sansSemibold, fontSize: 36, lineHeight: 44, letterSpacing: -0.6 },
  wordmark: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.2 },
  title: { fontFamily: fonts.sansSemibold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2 },
  heading: { fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 22 },
  body: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 24 },
  label: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.sans, fontSize: 12, lineHeight: 16 },
  mono: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 20 },
  monoSmall: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 16 },
} as const;

/**
 * The three visual classes of everything on screen, so a reader can tell who produced it at a glance.
 * - humanInput: what the person typed. Right-aligned, a lifted slate bubble, Inter.
 * - machineGeneration: what the agent produced. Left-aligned cards on the raised surface, Inter prose.
 * - systemState: what the system is doing or recorded. Terminal surface, JetBrains Mono, state colours.
 */
export const visualClasses = {
  humanInput: {
    background: colors.interactive,
    borderColor: colors.borderStrong,
    fontFamily: fonts.sans,
    align: 'flex-end',
  },
  machineGeneration: {
    background: colors.raised,
    borderColor: colors.border,
    fontFamily: fonts.sans,
    align: 'flex-start',
  },
  systemState: {
    background: colors.terminal,
    borderColor: colors.border,
    fontFamily: fonts.mono,
    align: 'flex-start',
  },
} as const;

export type TypographyVariant = keyof typeof typography;

export const durations = {
  fast: 120,
  base: 220,
  skeleton: 1100,
} as const;

/**
 * Pane geometry from the design brief: left 15-20%, centre 50-60%, right 20-25%.
 * The docked three-plane layout starts at 1100px: below that the minimum pane widths would push the
 * planes outside those ranges, so the right plane becomes a slide-over instead.
 */
export const layout = {
  threePlaneMinWidth: 1100,
  twoPlaneMinWidth: 768,
  leftPaneWidth: '16%',
  leftPaneMinWidth: 236,
  leftPaneMaxWidth: 1000,
  /** The left plane collapsed to an icon rail: logo, icons over short labels, avatar. */
  leftRailWidth: 72,
  rightPaneWidth: '24%',
  rightPaneMinWidth: 304,
  rightPaneMaxWidth: 1000,
  drawerWidth: 320,
  contentMaxWidth: 760,
} as const;
