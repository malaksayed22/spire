import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import type { TypographyVariant } from '@/theme/tokens';
import { RING_STYLE } from '@/ui/useFocusRing';
import { webProps } from '@/ui/webProps';
import { surfaceFor, useInteraction } from '@/ui/useInteraction';
import type { SurfaceSteps } from '@/ui/useInteraction';
import { useShowEvidence } from './useEvidence';

/** A financial figure: $1,234 or USD 1,234.50 or a negative one. */
const MONEY_PATTERN = /([-+]?[$€£¥]\s?[\d,]+(?:\.\d+)?|\b(?:USD|AED|EUR|GBP|SAR)\s[\d,]+(?:\.\d+)?)/;
const MONEY_ONLY = new RegExp(`^${MONEY_PATTERN.source}$`);

export const isMoney = (text: string): boolean => MONEY_ONLY.test(text.trim());

const evidenceName = (label: string): string => `Show evidence for ${label}`;

const steps: SurfaceSteps = { rest: 'transparent', hover: colors.interactive, focus: colors.hover, pressed: colors.hover };

type EvidenceFigureProps = {
  /** The figure as shown, e.g. "$17,093". */
  text: string;
  /** What the figure is, for the accessible name and the control pane, e.g. "$17,093 exposure (INV-2041)". */
  label: string;
  messageId: string | undefined;
  variant?: TypographyVariant;
  align?: 'start' | 'end';
};

/**
 * A figure that opens its evidence. It is a real button (name "Show evidence for ..."): hover and focus lighten it,
 * and pressing it asks the control pane to highlight the source rows and steps that produced the number.
 * Without a message to attribute it to, it is plain text.
 */
export const EvidenceFigure = ({ text, label, messageId, variant = 'monoSmall', align = 'start' }: EvidenceFigureProps) => {
  const showEvidence = useShowEvidence(messageId);
  const { hovered, focused, ringStyle, handlers } = useInteraction();

  if (!showEvidence) {
    return (
      <AppText variant={variant} selectable>
        {text}
      </AppText>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={evidenceName(label)}
      onPress={() => showEvidence(label)}
      {...handlers}
      style={({ pressed }) => [
        styles.figure,
        align === 'end' ? styles.end : styles.start,
        { backgroundColor: surfaceFor(steps, { hovered, focused, pressed }) },
        ringStyle,
      ]}
    >
      <AppText variant={variant} selectable style={styles.underline}>
        {text}
      </AppText>
    </Pressable>
  );
};

type InlineFigureProps = { text: string; label: string; messageId: string | undefined; style?: StyleProp<TextStyle> };

/** The same control, inline inside a run of text. */
export const InlineFigure = ({ text, label, messageId, style }: InlineFigureProps) => {
  const showEvidence = useShowEvidence(messageId);
  const [focused, setFocused] = useState(false);
  if (!showEvidence) return <Text style={style}>{text}</Text>;

  const open = () => showEvidence(label);
  // react-native-web forwards focus and keyboard handlers on Text; native ignores them.
  const domHandlers = {
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    onKeyDown: (event: { key: string; preventDefault: () => void }) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    },
  } as object;

  return (
    <Text
      role="button"
      accessibilityLabel={evidenceName(label)}
      {...webProps({ tabIndex: 0 })}
      onPress={open}
      {...domHandlers}
      style={[style, styles.inline, focused && (RING_STYLE as TextStyle)]}
    >
      {text}
    </Text>
  );
};

type MoneyTextProps = {
  text: string;
  /** Names the figure for the accessible name and the control pane, e.g. "Amount". */
  context?: string;
  messageId: string | undefined;
  variant?: TypographyVariant;
  tone?: 'default' | 'muted';
};

/** Text in which every financial figure is an evidence control. Everything else stays as it was. */
export const MoneyText = ({ text, context, messageId, variant = 'mono', tone = 'default' }: MoneyTextProps) => {
  const parts = text.split(MONEY_PATTERN);
  const base = [typography[variant], { color: tone === 'muted' ? colors.textMuted : colors.text }];
  return (
    <AppText variant={variant} tone={tone} selectable>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <InlineFigure
            key={index}
            text={part}
            label={context ? `${part} ${context.toLowerCase()}` : part}
            messageId={messageId}
            style={base}
          />
        ) : (
          part
        ),
      )}
    </AppText>
  );
};

const styles = StyleSheet.create({
  figure: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  start: { alignSelf: 'flex-start' },
  end: { alignSelf: 'flex-end' },
  underline: { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: colors.textMuted },
  inline: {
    textDecorationLine: 'underline',
    textDecorationStyle: 'dotted',
    textDecorationColor: colors.textMuted,
    cursor: 'pointer',
  },
});
