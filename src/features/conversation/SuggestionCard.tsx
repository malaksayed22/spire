import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';
import { surfaceFor, useInteraction } from '@/ui/useInteraction';
import type { SurfaceSteps } from '@/ui/useInteraction';

type SuggestionCardProps = { prompt: string; onPress: (prompt: string) => void };

const MAX_LINES = 4;

const steps: SurfaceSteps = { rest: colors.pane, hover: colors.interactive, focus: colors.hover, pressed: colors.focusSurface };

/** One suggested first prompt. Cards share a row's height, so a long suggestion never makes the row ragged. */
export const SuggestionCard = ({ prompt, onPress }: SuggestionCardProps) => {
  const { hovered, focused, ringStyle, handlers } = useInteraction();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={prompt}
      onPress={() => onPress(prompt)}
      {...handlers}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: surfaceFor(steps, { hovered, focused, pressed }), transform: [{ scale: pressed ? 0.98 : 1 }] },
        ringStyle,
      ]}
    >
      <View style={styles.icon}>
        <Icon name="corner-down-right" size={16} color="textMuted" />
      </View>
      <AppText variant="label" numberOfLines={MAX_LINES}>
        {prompt}
      </AppText>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    flexBasis: 200,
    minWidth: 0,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: { height: 18, justifyContent: 'center' },
});
