import { colors } from '@/theme/tokens';

/** Colours of the left sidebar: the same navy as the Run settings pane, with one purple accent for the page you are on. */
export const sidebar = {
  background: colors.pane,
  divider: colors.border,
  hover: colors.interactive,
  active: '#7C3AED',
  activeHover: '#8B4DF0',
  text: '#FFFFFF',
  muted: colors.textMuted,
  avatar: '#7C3AED',
  online: '#22C55E',
  brandTile: '#1A1230',
  brandBorder: '#3D2B6B',
  brandGlow: '#8B5CF6',
  brandCore: '#38BDF8',
} as const;
