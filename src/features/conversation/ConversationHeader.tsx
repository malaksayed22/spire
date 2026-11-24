import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModeBadge } from '@/features/navigation/ModeBadge';
import { useShell } from '@/features/shell/ShellProvider';
import { colors, spacing } from '@/theme/tokens';
import { useLayoutMode } from '@/theme/useLayoutMode';
import { AppText } from '@/ui/AppText';
import { IconButton } from '@/ui/IconButton';

type ConversationHeaderProps = {
  /** Null renders a bare header (no title, no rule) for the Playground start. */
  title: string | null;
};

export const ConversationHeader = ({ title }: ConversationHeaderProps) => {
  const insets = useSafeAreaInsets();
  const mode = useLayoutMode();
  const { openLeft, toggleRight, rightVisible } = useShell();
  const sideDocked = mode !== 'single';

  return (
    <View style={[styles.root, title !== null && styles.ruled, { paddingTop: insets.top + spacing.sm }]}>
      {sideDocked ? null : <IconButton icon="menu" label="Open navigation" onPress={openLeft} />}
      <View style={styles.title}>
        {title !== null ? (
          <AppText variant="heading" numberOfLines={1} accessibilityRole="header">
            {title}
          </AppText>
        ) : null}
      </View>
      {sideDocked ? null : <ModeBadge />}
      <IconButton
        icon="sidebar"
        label={rightVisible ? 'Hide control and audit panel' : 'Show control and audit panel'}
        active={rightVisible}
        onPress={toggleRight}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
  },
  ruled: { borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { flex: 1, minWidth: 0, paddingLeft: spacing.xs },
});
