import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';

const SIZE = 36;

/** The product's mark: the wordmark's initial in a rounded square. Decorative; the name sits beside it. */
export const BrandMark = () => (
  <View style={styles.mark} accessible={false} importantForAccessibility="no-hide-descendants">
    <AppText variant="wordmark" style={styles.letter}>
      S
    </AppText>
  </View>
);

const styles = StyleSheet.create({
  mark: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.raised,
  },
  letter: { textAlign: 'center', includeFontPadding: false },
});
