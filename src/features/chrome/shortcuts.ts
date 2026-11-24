import { Platform } from 'react-native';

/** Global keyboard shortcuts of the shell. Documented in the tooltips, in `aria-keyshortcuts` and on the Settings page. */
export type ShortcutId = 'leftRail' | 'rightPane' | 'palette' | 'home';

type ShortcutDefinition = {
  /** What it does, in sentence case. */
  label: string;
  /** `KeyboardEvent.key`, lower case. */
  key: string;
  /** The key as printed on a keycap. */
  keyLabel: string;
  shift: boolean;
};

export const shortcuts = {
  leftRail: { label: 'Collapse or expand the left rail', key: 'b', keyLabel: 'B', shift: false },
  rightPane: { label: 'Show or hide the Run settings pane', key: '.', keyLabel: '.', shift: false },
  palette: { label: 'Open templates and commands', key: 'k', keyLabel: 'K', shift: false },
  home: { label: 'Go to the Playground', key: 'h', keyLabel: 'H', shift: true },
} as const satisfies Record<ShortcutId, ShortcutDefinition>;

export const shortcutIds = Object.keys(shortcuts) as readonly ShortcutId[];

const isApplePlatform = (): boolean =>
  Platform.OS === 'ios' ||
  (Platform.OS === 'web' && typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(`${navigator.platform} ${navigator.userAgent}`));

/** "Ctrl+Shift+H" on Windows and Linux, "⌘⇧H" on Apple platforms. */
export const formatShortcut = (id: ShortcutId): string => {
  const { keyLabel, shift } = shortcuts[id];
  return isApplePlatform() ? `⌘${shift ? '⇧' : ''}${keyLabel}` : `Ctrl+${shift ? 'Shift+' : ''}${keyLabel}`;
};

/** Platform-neutral wording for documentation: "Ctrl/Cmd+Shift+H". */
export const describeShortcut = (id: ShortcutId): string => {
  const { keyLabel, shift } = shortcuts[id];
  return `Ctrl/Cmd+${shift ? 'Shift+' : ''}${keyLabel}`;
};

/** Value for `aria-keyshortcuts`. */
export const ariaShortcut = (id: ShortcutId): string => {
  const { keyLabel, shift } = shortcuts[id];
  const keys = `${shift ? 'Shift+' : ''}${keyLabel}`;
  return `Control+${keys} Meta+${keys}`;
};

type KeyEventLike = { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean };

/** Which shell shortcut a key press is, if any. */
export const matchShortcut = (event: KeyEventLike): ShortcutId | null => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  const key = event.key.toLowerCase();
  return shortcutIds.find((id) => shortcuts[id].key === key && shortcuts[id].shift === event.shiftKey) ?? null;
};
