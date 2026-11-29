import { useEffect, useRef } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { useShell } from '@/features/shell/ShellProvider';
import { titleWithApp, usePageTitle } from '@/features/shell/usePageTitle';
import { colors, spacing } from '@/theme/tokens';
import { useLayoutMode } from '@/theme/useLayoutMode';
import { AppText } from '@/ui/AppText';
import { IconButton } from '@/ui/IconButton';

const CONTENT_MAX_WIDTH = 1040;

type PageFrameProps = {
  /** The page heading and the browser tab title. */
  title: string;
  description?: string;
  /** Page-level actions, aligned to the heading. */
  actions?: ReactNode;
  children: ReactNode;
};

/** The interaction plane for a non-conversation page: heading and a scrolling body. On a phone it carries the button that opens the sidebar. */
export const PageFrame = ({ title, description, actions, children }: PageFrameProps) => {
  usePageTitle(titleWithApp(title));
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const single = useLayoutMode() === 'single';
  const { openLeft } = useShell();

  // react-native-web does not emit testID here, so the page body is marked on the DOM node for tests and tooling.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof HTMLElement === 'undefined') return;
    const node: unknown = rootRef.current;
    if (node instanceof HTMLElement) node.setAttribute('data-testid', 'page-frame');
  }, []);

  return (
    <View ref={rootRef} style={styles.root}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          {single ? <IconButton icon="menu" label="Open navigation" onPress={openLeft} /> : null}
          <View style={styles.heading}>
            <View style={styles.headingText}>
              <AppText variant="title" accessibilityRole="header">
                {title}
              </AppText>
              {description ? (
                <AppText tone="muted" style={styles.description}>
                  {description}
                </AppText>
              ) : null}
            </View>
            {actions ? <View style={styles.actions}>{actions}</View> : null}
          </View>
          {children}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.xxl * 2 },
  content: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center', gap: spacing.xl },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.lg },
  headingText: { flexShrink: 1, gap: spacing.xs, minWidth: 220 },
  description: { maxWidth: 640 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
