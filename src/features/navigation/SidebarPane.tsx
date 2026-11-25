import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { ModeBadge } from './ModeBadge';
import { PersonaCard } from './PersonaCard';
import { RoleNav } from './RoleNav';
import { SessionTree } from './SessionTree';
import { SidebarHeader } from './SidebarHeader';

type SidebarPaneProps = {
  /** The icon rail instead of the full sidebar. */
  collapsed?: boolean;
  /** Collapses or expands the docked sidebar. Omitted in a slide-over, which closes instead. */
  onToggleCollapse?: () => void;
  /** Called after any navigation, so a slide-over can close itself. */
  onNavigate?: () => void;
};

/**
 * Left plane (Context & Discovery): the brand, what the role can open, the Session Memory tree of what the agent has
 * already done, and at the foot the mode it runs in and who it acts for. The middle scrolls on its own; the header and
 * footer stay put. Collapsed, it becomes a narrow rail of icons over short labels.
 */
export const SidebarPane = ({ collapsed = false, onToggleCollapse, onNavigate }: SidebarPaneProps) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const startNewConversation = () => {
    router.push('/');
    onNavigate?.();
  };

  return (
    <View role="complementary" accessibilityLabel="Context and discovery plane" style={styles.root}>
      <View style={[styles.header, collapsed ? styles.railPadding : styles.sidebarPadding, { paddingTop: insets.top + spacing.md }]}>
        <SidebarHeader collapsed={collapsed} onToggle={onToggleCollapse} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, collapsed ? styles.railPadding : styles.sidebarPadding]}
      >
        <RoleNav collapsed={collapsed} onNavigate={onNavigate} />
        {collapsed ? (
          <View style={styles.railAction}>
            <IconButton icon="plus" label="New conversation" onPress={startNewConversation} />
          </View>
        ) : (
          <>
            <Button label="New conversation" icon="plus" onPress={startNewConversation} />
            <SessionTree onNavigate={onNavigate} />
          </>
        )}
      </ScrollView>

      <View
        style={[
          styles.footer,
          collapsed ? styles.railPadding : styles.sidebarPadding,
          { paddingBottom: insets.bottom + spacing.md },
        ]}
      >
        {collapsed ? (
          <ModeBadge compact />
        ) : (
          <View style={styles.context}>
            <AppText variant="caption" tone="muted">
              Agent context
            </AppText>
            <ModeBadge />
          </View>
        )}
        <PersonaCard collapsed={collapsed} onExpand={onToggleCollapse} onNavigate={onNavigate} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  header: {
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sidebarPadding: { paddingHorizontal: spacing.lg },
  railPadding: { paddingHorizontal: spacing.xs },
  scroll: { flex: 1 },
  content: { gap: spacing.lg, paddingVertical: spacing.lg },
  railAction: { alignItems: 'center' },
  footer: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  context: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
