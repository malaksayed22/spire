import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { ModeBadge } from './ModeBadge';
import { PersonaCard } from './PersonaCard';
import { RoleNav } from './RoleNav';
import { SessionTree } from './SessionTree';

type SidebarPaneProps = {
  /** Called after any navigation, so a slide-over can close itself. */
  onNavigate?: () => void;
};

/**
 * Left plane (Context & Discovery): who the agent acts for, the mode it runs in, what the role can open, and the
 * Session Memory tree of what it has already done. It scrolls on its own, independently of the other planes.
 */
export const SidebarPane = ({ onNavigate }: SidebarPaneProps) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const startNewConversation = () => {
    router.push('/');
    onNavigate?.();
  };

  return (
    <ScrollView
      role="complementary"
      accessibilityLabel="Context and discovery plane"
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg },
      ]}
    >
      <PersonaCard onNavigate={onNavigate} />

      <View style={styles.context}>
        <AppText variant="caption" tone="muted">
          Agent context
        </AppText>
        <ModeBadge />
      </View>

      <RoleNav onNavigate={onNavigate} />
      <Button label="New conversation" icon="plus" onPress={startNewConversation} />
      <SessionTree onNavigate={onNavigate} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingHorizontal: spacing.lg },
  context: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
