import { usePathname, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useShell } from '@/features/shell/ShellProvider';
import { APP_TITLE } from '@/features/shell/usePageTitle';
import { colors, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { AccountMenu } from './AccountMenu';
import { ChromeButton } from './ChromeButton';

/** Below this width the five left buttons, the title and the right cluster cannot share one row at 44px each. */
const STACKED_TITLE_BELOW = 700;

/**
 * Full-width bar above the three planes: the product title in the middle, the five shell controls on the left
 * (left rail, execution graph, Run settings pane, templates, home) and settings plus the account menu on the right.
 * Every button is icon-only: it has an accessible name, a tooltip (with its shortcut) and does something visible.
 */
export const TopBar = () => {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { toggleLeft, leftExpanded, rightVisible, toggleRight, showExecutionGraph, requestPalette } = useShell();
  const stacked = width < STACKED_TITLE_BELOW;

  return (
    <View
      role="banner"
      style={[styles.root, { paddingTop: insets.top, paddingLeft: insets.left + spacing.sm, paddingRight: insets.right + spacing.sm }]}
    >
      <View style={styles.row}>
        <View style={[styles.cluster, !stacked && styles.clusterGrow]}>
          <ChromeButton
            icon="menu"
            label="Toggle left rail"
            tooltip="Collapse or expand the left rail"
            shortcut="leftRail"
            expanded={leftExpanded}
            onPress={toggleLeft}
          />
          <ChromeButton
            icon="git-branch"
            label="Show execution graph"
            tooltip="Open Run settings at the Execution Graph"
            onPress={showExecutionGraph}
          />
          <ChromeButton
            icon="sidebar"
            label="Toggle Run settings pane"
            tooltip="Show or hide the Run settings pane"
            shortcut="rightPane"
            active={rightVisible}
            pressed={rightVisible}
            onPress={toggleRight}
          />
          <ChromeButton
            icon="tag"
            label="Open templates and commands"
            tooltip="Templates and commands"
            shortcut="palette"
            onPress={requestPalette}
          />
          <ChromeButton
            icon="home"
            label="Home"
            tooltip="Go to the Playground"
            shortcut="home"
            current={pathname === '/'}
            onPress={() => router.push('/')}
          />
        </View>

        {stacked ? <View style={styles.spacer} /> : <AppText variant="heading" style={styles.title}>{APP_TITLE}</AppText>}

        <View style={[styles.cluster, styles.clusterEnd, !stacked && styles.clusterGrow]}>
          <ChromeButton
            icon="settings"
            label="Settings"
            tooltip="Settings"
            current={pathname === '/settings'}
            active={pathname === '/settings'}
            onPress={() => router.push('/settings' as Href)}
          />
          <AccountMenu />
        </View>
      </View>
      {stacked ? (
        <AppText variant="label" style={styles.stackedTitle}>
          {APP_TITLE}
        </AppText>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    // Above the planes, so the account menu opens over them.
    zIndex: 40,
    backgroundColor: colors.pane,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  cluster: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  clusterGrow: { flex: 1 },
  clusterEnd: { justifyContent: 'flex-end' },
  spacer: { flex: 1 },
  title: { flexShrink: 0, textAlign: 'center' },
  stackedTitle: { textAlign: 'center', paddingBottom: spacing.sm },
});
