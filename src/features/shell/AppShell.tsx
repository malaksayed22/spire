import { usePathname } from 'expo-router';
import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { PlaneBoundary } from '@/features/chrome/PlaneBoundary';
import { TopBar } from '@/features/chrome/TopBar';
import { useGlobalShortcuts } from '@/features/chrome/useGlobalShortcuts';
import { AuditPane } from '@/features/audit/AuditPane';
import { SidebarPane } from '@/features/navigation/SidebarPane';
import { colors, layout } from '@/theme/tokens';
import { useLayoutMode } from '@/theme/useLayoutMode';
import { useShell } from './ShellProvider';
import { SlideOver } from './SlideOver';

type AppShellProps = {
  /** The interaction plane: the current route. */
  children: ReactNode;
  /** False on the sign-in screen: the route fills the window and the side planes do not exist. */
  chrome: boolean;
};

/** Renders nothing; keeps the window-level keyboard shortcuts alive while the shell is on screen. */
const ShortcutListener = () => {
  useGlobalShortcuts();
  return null;
};

/**
 * A top bar over three decoupled planes that mirror the backend: context (left), interaction (centre)
 * and control and audit (right). Each plane has its own error boundary and scrolls on its own. Narrower screens
 * turn the side planes into slide-overs instead of squeezing the conversation.
 */
export const AppShell = ({ children, chrome }: AppShellProps) => {
  const mode = useLayoutMode();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { leftOpen, leftCollapsed, rightVisible, toggleLeft, closeLeft, closeRight } = useShell();

  // The top bar already pads for the status bar, so the planes below it must not do it a second time.
  const planeInsets = useMemo(() => (chrome ? { ...insets, top: 0 } : insets), [chrome, insets]);

  return (
    <View style={styles.root}>
      {chrome ? <TopBar /> : null}
      {chrome ? <ShortcutListener /> : null}

      <SafeAreaInsetsContext.Provider value={planeInsets}>
        <View style={[styles.planes, { paddingLeft: insets.left, paddingRight: insets.right }]}>
          {chrome && mode !== 'single' ? (
            <View style={leftCollapsed ? styles.leftRail : styles.leftDock}>
              <PlaneBoundary plane="left">
                <SidebarPane collapsed={leftCollapsed} onToggleCollapse={toggleLeft} />
              </PlaneBoundary>
            </View>
          ) : null}

          <View style={styles.center}>
            <PlaneBoundary plane="centre" resetKey={pathname}>
              {children}
            </PlaneBoundary>
          </View>

          {chrome && mode === 'three-plane' && rightVisible ? (
            <View style={styles.rightDock}>
              <PlaneBoundary plane="right">
                <AuditPane />
              </PlaneBoundary>
            </View>
          ) : null}

          {chrome && mode === 'single' ? (
            <SlideOver side="left" open={leftOpen} onClose={closeLeft} label="navigation panel">
              <PlaneBoundary plane="left">
                <SidebarPane onNavigate={closeLeft} />
              </PlaneBoundary>
            </SlideOver>
          ) : null}

          {chrome && mode !== 'three-plane' ? (
            <SlideOver side="right" open={rightVisible} onClose={closeRight} label="Run settings panel">
              <PlaneBoundary plane="right">
                <AuditPane />
              </PlaneBoundary>
            </SlideOver>
          ) : null}
        </View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'column', backgroundColor: colors.background },
  planes: { flex: 1, minHeight: 0, flexDirection: 'row' },
  center: { flex: 1, minWidth: 0, minHeight: 0, backgroundColor: colors.background },
  leftDock: {
    width: layout.leftPaneWidth,
    minWidth: layout.leftPaneMinWidth,
    maxWidth: layout.leftPaneMaxWidth,
    backgroundColor: colors.pane,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  leftRail: {
    width: layout.leftRailWidth,
    backgroundColor: colors.pane,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  rightDock: {
    width: layout.rightPaneWidth,
    minWidth: layout.rightPaneMinWidth,
    maxWidth: layout.rightPaneMaxWidth,
    backgroundColor: colors.pane,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
});
