import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/theme/tokens';
import { PersonaCard } from './PersonaCard';
import { RoleNav, SettingsLink } from './RoleNav';
import { SidebarHeader } from './SidebarHeader';
import { sidebar } from './sidebarTheme';

type SidebarPaneProps = {
  /** The icon rail instead of the full sidebar. */
  collapsed?: boolean;
  /** Collapses or expands the docked sidebar. Omitted in a slide-over, which closes instead. */
  onToggleCollapse?: () => void;
  /** Called after any navigation, so a slide-over can close itself. */
  onNavigate?: () => void;
};

/**
 * Left plane: the brand, the destinations (Playground, Tasks, Decisions, History, News, Agent studio) and at the foot
 * who the agent acts for. The header and footer are ruled off and stay put. Settings sits just above the footer. Collapsed, it becomes a narrow rail of icons.
 */
export const SidebarPane = ({ collapsed = false, onToggleCollapse, onNavigate }: SidebarPaneProps) => {
  const insets = useSafeAreaInsets();
  const padding = collapsed ? styles.railPadding : styles.sidebarPadding;

  return (
    <View role="complementary" accessibilityLabel="Context and discovery plane" style={styles.root}>
      <View style={[styles.header, padding, { paddingTop: insets.top + spacing.md }]}>
        <SidebarHeader collapsed={collapsed} onToggle={onToggleCollapse} />
      </View>

      <View style={[styles.nav, padding]}>
        <RoleNav collapsed={collapsed} onNavigate={onNavigate} />
      </View>

      <View style={[styles.settings, padding]}>
        <SettingsLink collapsed={collapsed} onNavigate={onNavigate} />
      </View>

      <View style={[styles.footer, padding, { paddingBottom: insets.bottom + spacing.md }]}>
        <PersonaCard collapsed={collapsed} onExpand={onToggleCollapse} onNavigate={onNavigate} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: sidebar.background },
  header: {
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: sidebar.divider,
  },
  sidebarPadding: { paddingHorizontal: spacing.md },
  railPadding: { paddingHorizontal: spacing.xs },
  nav: { flex: 1, minHeight: 0, paddingVertical: spacing.md },
  settings: { paddingBottom: spacing.md },
  footer: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: sidebar.divider,
  },
});
