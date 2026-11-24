import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useShell } from '@/features/shell/ShellProvider';
import { matchShortcut } from './shortcuts';

/**
 * The shell's keyboard shortcuts, handled by one `keydown` listener on the window (web only):
 * Ctrl/Cmd+B left rail, Ctrl/Cmd+. Run settings pane, Ctrl/Cmd+K templates, Ctrl/Cmd+Shift+H home.
 */
export const useGlobalShortcuts = (): void => {
  const router = useRouter();
  const { toggleLeft, toggleRight, requestPalette } = useShell();
  const latest = useRef({ toggleLeft, toggleRight, requestPalette, goHome: () => router.push('/') });
  useEffect(() => {
    latest.current = { toggleLeft, toggleRight, requestPalette, goHome: () => router.push('/') };
  });

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent): void => {
      const shortcut = matchShortcut(event);
      if (!shortcut) return;
      event.preventDefault();
      const actions = latest.current;
      if (shortcut === 'leftRail') actions.toggleLeft();
      else if (shortcut === 'rightPane') actions.toggleRight();
      else if (shortcut === 'palette') actions.requestPalette();
      else actions.goHome();
    };
    // Capture phase: the shortcuts keep working while a text field has focus and handles its own keys.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
};
