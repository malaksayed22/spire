import type { ReactNode } from 'react';
import { Text } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';

import { colors, typography } from '@/theme/tokens';
import type { TypographyVariant } from '@/theme/tokens';

export type TextTone = 'default' | 'muted' | 'running' | 'success' | 'danger' | 'onAccent' | 'onDanger';

const toneColor = {
  default: colors.text,
  muted: colors.textMuted,
  running: colors.running,
  success: colors.success,
  danger: colors.danger,
  onAccent: colors.onAccent,
  onDanger: colors.background,
} as const satisfies Record<TextTone, string>;

type AppTextProps = {
  variant?: TypographyVariant;
  tone?: TextTone;
  numberOfLines?: number;
  selectable?: boolean;
  accessibilityRole?: 'header' | 'alert';
  /** Semantic role, e.g. `status` for a live region. */
  role?: 'status' | 'alert' | 'heading';
  /** Lets another element refer to this text (aria-labelledby, aria-describedby). */
  nativeID?: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
};

/** Sans for prose, mono for system data (IDs, figures, logs, code). */
export const AppText = ({
  variant = 'body',
  tone = 'default',
  numberOfLines,
  selectable,
  accessibilityRole,
  role,
  nativeID,
  style,
  children,
}: AppTextProps) => (
  <Text
    numberOfLines={numberOfLines}
    selectable={selectable}
    accessibilityRole={accessibilityRole}
    role={role}
    nativeID={nativeID}
    maxFontSizeMultiplier={1.4}
    style={[typography[variant], { color: toneColor[tone] }, style]}
  >
    {children}
  </Text>
);
