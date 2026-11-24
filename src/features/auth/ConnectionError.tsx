import { StyleSheet, View } from 'react-native';

import { usePageTitle, titleWithApp } from '@/features/shell/usePageTitle';
import { EmptyState } from '@/features/pages/PageStates';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, spacing } from '@/theme/tokens';

/** Shown over the app when the server cannot be reached, so there is no session to open. */
export const ConnectionError = () => {
  usePageTitle(titleWithApp('Cannot connect'));
  const { bootstrap } = useSpireActions();

  return (
    <View style={styles.root} accessibilityRole="alert">
      <EmptyState
        icon="alert-triangle"
        title="Spire could not start"
        body="The server could not be reached. Check your connection and try again."
        action={{ label: 'Retry', onPress: () => void bootstrap() }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.background },
});

