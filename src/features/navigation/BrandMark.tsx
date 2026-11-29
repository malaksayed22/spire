import { StyleSheet, View } from 'react-native';

import { sidebar } from './sidebarTheme';

const SIZE = 32;

/** The product's mark: a glowing core with crosshair lines in a dark tile. Decorative; the name sits beside it. */
export const BrandMark = () => (
  <View style={styles.tile} accessible={false} importantForAccessibility="no-hide-descendants">
    <View style={styles.horizontal} />
    <View style={styles.vertical} />
    <View style={styles.halo} />
    <View style={styles.core} />
  </View>
);

const styles = StyleSheet.create({
  tile: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: sidebar.brandBorder,
    backgroundColor: sidebar.brandTile,
  },
  horizontal: { position: 'absolute', width: 20, height: 1, backgroundColor: sidebar.brandGlow, opacity: 0.7 },
  vertical: { position: 'absolute', width: 1, height: 20, backgroundColor: sidebar.brandGlow, opacity: 0.7 },
  halo: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: sidebar.brandGlow, opacity: 0.35 },
  core: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: sidebar.brandCore },
});
