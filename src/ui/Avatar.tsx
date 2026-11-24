import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme/tokens';
import { AppText } from './AppText';

type AvatarProps = {
  initials: string;
  size?: number;
};

export const Avatar = ({ initials, size = 36 }: AvatarProps) => (
  <View style={[styles.base, { width: size, height: size, borderRadius: radius.md }]} accessible={false}>
    <AppText variant="label">{initials}</AppText>
  </View>
);

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.interactive,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
});
