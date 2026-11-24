import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { titleWithApp, usePageTitle } from '@/features/shell/usePageTitle';
import { colors, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';

const NotFoundRoute = () => {
  usePageTitle(titleWithApp('Page not found'));
  return (
    <View style={styles.root}>
      <Icon name="compass" size={28} />
      <AppText variant="title" accessibilityRole="header">
        Page not found
      </AppText>
      <AppText tone="muted" style={styles.text}>
        There is nothing at this address. It may have moved, or the link may be mistyped.
      </AppText>
      <Link href="/" accessibilityRole="link" style={styles.link}>
        <AppText variant="label">Back to the Playground</AppText>
      </Link>
    </View>
  );
};

export default NotFoundRoute;

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl, backgroundColor: colors.background },
  text: { textAlign: 'center', maxWidth: 420 },
  link: { minHeight: 44, justifyContent: 'center' },
});
