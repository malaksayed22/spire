import { StyleSheet, View } from 'react-native';

import { ChromeButton } from '@/features/chrome/ChromeButton';
import { spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { BrandMark } from './BrandMark';

type SidebarHeaderProps = {
  collapsed: boolean;
  /** Collapses or expands the sidebar. Omitted where the sidebar is a slide-over, which has its own close. */
  onToggle?: () => void;
};

/** The sidebar's top: the brand with a collapse chevron, or in the rail the logo with the expand chevron under it. */
export const SidebarHeader = ({ collapsed, onToggle }: SidebarHeaderProps) =>
  collapsed ? (
    <View style={styles.rail}>
      <BrandMark />
      {onToggle ? (
        <ChromeButton icon="chevron-right" label="Expand sidebar" tooltip="Expand the sidebar" expanded={false} onPress={onToggle} />
      ) : null}
    </View>
  ) : (
    <View style={styles.row}>
      <BrandMark />
      <View style={styles.brand}>
        <AppText variant="title" numberOfLines={1} accessibilityRole="header">
          Spire
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          Veridian Dynamics
        </AppText>
      </View>
      {onToggle ? (
        <ChromeButton icon="chevron-left" label="Collapse sidebar" tooltip="Collapse the sidebar" expanded onPress={onToggle} />
      ) : null}
    </View>
  );

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  brand: { flex: 1, minWidth: 0 },
  rail: { alignItems: 'center', gap: spacing.sm },
});
