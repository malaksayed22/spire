import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getApiOrigin } from '@/api/config';
import type { Mode } from '@/contract/api';
import { raisedSurfaceColor, surfaceColor } from '@/features/chrome/surface';
import { describeShortcut, shortcutIds, shortcuts } from '@/features/chrome/shortcuts';
import { titleWithApp, usePageTitle } from '@/features/shell/usePageTitle';
import { useSessionInfo } from '@/state/hooks';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, HIT_TARGET, layout, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { useFocusRing } from '@/ui/useFocusRing';
import { useHealth } from './useHealth';
import type { Health } from './useHealth';

const roleLabels = {
  executive: 'Executive',
  finance: 'Finance',
  it: 'IT operations',
} as const;

const adapterLabels = {
  mock: 'Simulated agent (mock adapter)',
  bedrock: 'Amazon Bedrock agent',
} as const satisfies Record<Health['adapter'], string>;

const adapterNotes = {
  mock: 'Answers come from built-in scenarios, not from a language model. Tool calls, approvals and the audit ledger are real.',
  bedrock: 'Answers come from the configured Amazon Bedrock agent.',
} as const satisfies Record<Health['adapter'], string>;

const modeOptions = [
  { id: 'read-only', label: 'Read-only', description: 'The agent can only read from systems of record. Changes are blocked.' },
  { id: 'executing', label: 'Executing', description: 'Approved actions are written to systems of record, after a confirmation.' },
] as const satisfies readonly { id: Mode; label: string; description: string }[];

const composerShortcuts = [
  { keys: 'Enter', action: 'Send the message' },
  { keys: 'Shift+Enter', action: 'Add a new line in the message' },
  { keys: '/', action: 'Open the commands and templates palette' },
  { keys: 'Esc', action: 'Cancel a dialog, close a menu or drawer, or close the palette' },
] as const;

type SectionProps = { title: string; description?: string; children: ReactNode };

const Section = ({ title, description, children }: SectionProps) => (
  <View style={styles.section} role="region" accessibilityLabel={title}>
    <View style={styles.sectionHead}>
      <AppText variant="heading" accessibilityRole="header">
        {title}
      </AppText>
      {description ? (
        <AppText variant="caption" tone="muted">
          {description}
        </AppText>
      ) : null}
    </View>
    {children}
  </View>
);

type FactProps = { label: string; value: string; mono?: boolean };

const Fact = ({ label, value, mono = false }: FactProps) => (
  <View style={styles.fact}>
    <AppText variant="caption" tone="muted" style={styles.factLabel}>
      {label}
    </AppText>
    <AppText variant={mono ? 'mono' : 'label'} selectable style={styles.factValue}>
      {value}
    </AppText>
  </View>
);

const EnvironmentSection = () => {
  const { state, retry } = useHealth();
  return (
    <Section title="Environment" description="What this app is connected to.">
      <Fact label="Server" value={getApiOrigin() || 'Same origin as this page'} mono />
      {state.status === 'loading' ? (
        <AppText variant="caption" tone="muted" aria-live="polite">
          Checking the server…
        </AppText>
      ) : null}
      {state.status === 'error' ? (
        <View style={styles.stack} role="alert">
          <AppText variant="caption" tone="danger">
            The server did not answer. Check that it is running, then try again.
          </AppText>
          <Button label="Retry" icon="refresh-cw" compact onPress={retry} />
        </View>
      ) : null}
      {state.status === 'ready' ? (
        <>
          <Fact label="Agent" value={adapterLabels[state.health.adapter]} />
          <Fact label="Server version" value={state.health.version} mono />
          <AppText variant="caption" tone="muted">
            {adapterNotes[state.health.adapter]}
          </AppText>
        </>
      ) : null}
    </Section>
  );
};

type ModeOptionRowProps = {
  label: string;
  description: string;
  checked: boolean;
  onSelect: () => void;
};

const ModeOptionRow = ({ label, description, checked, onSelect }: ModeOptionRowProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  return (
    <Pressable
      role="radio"
      aria-checked={checked}
      accessibilityLabel={label}
      accessibilityHint={description}
      onPress={onSelect}
      {...focusHandlers}
      style={({ pressed, hovered }) => [
        styles.option,
        {
          backgroundColor: checked
            ? surfaceColor({ pressed, hovered, focused: ringStyle !== undefined }, true)
            : raisedSurfaceColor({ pressed, hovered }),
        },
        ringStyle,
      ]}
    >
      <View style={[styles.radio, checked && styles.radioChecked]}>{checked ? <View style={styles.radioDot} /> : null}</View>
      <View style={styles.optionText}>
        <AppText variant="label">{label}</AppText>
        <AppText variant="caption" tone="muted">
          {description}
        </AppText>
      </View>
    </Pressable>
  );
};

const DefaultModeSection = () => {
  const session = useSessionInfo();
  const { setMode } = useSpireActions();
  if (!session) return null;
  return (
    <Section
      title="Default mode"
      description={`Whether the agent may write to systems of record. ${roleLabels[session.role]} starts in ${session.defaultMode === 'executing' ? 'Executing' : 'Read-only'} mode.`}
    >
      <View role="radiogroup" accessibilityLabel="Agent mode" style={styles.stack}>
        {modeOptions.map((option) => (
          <ModeOptionRow
            key={option.id}
            label={option.label}
            description={option.description}
            checked={session.mode === option.id}
            onSelect={() => void setMode(option.id)}
          />
        ))}
      </View>
    </Section>
  );
};

type ShortcutRowProps = { keys: string; action: string };

const ShortcutRow = ({ keys, action }: ShortcutRowProps) => (
  <View style={styles.shortcut} role="listitem">
    <AppText variant="label" style={styles.shortcutAction}>
      {action}
    </AppText>
    <View style={styles.keycap}>
      <AppText variant="monoSmall">{keys}</AppText>
    </View>
  </View>
);

const ShortcutsSection = () => (
  <Section title="Keyboard shortcuts" description="Ctrl on Windows and Linux, Cmd on macOS.">
    <View role="list" accessibilityLabel="Keyboard shortcuts" style={styles.stack}>
      {shortcutIds.map((id) => (
        <ShortcutRow key={id} keys={describeShortcut(id)} action={shortcuts[id].label} />
      ))}
      {composerShortcuts.map((shortcut) => (
        <ShortcutRow key={shortcut.keys} keys={shortcut.keys} action={shortcut.action} />
      ))}
    </View>
  </Section>
);

const AccountSection = () => {
  const session = useSessionInfo();
  const { logout } = useSpireActions();
  if (!session) return null;
  return (
    <Section title="Account">
      <Fact label="Name" value={session.displayName} />
      <Fact label="Title" value={session.title} />
      <Fact label="Role" value={roleLabels[session.role]} />
      <View style={styles.signOut}>
        <Button label="Sign out" icon="log-out" onPress={() => void logout()} />
      </View>
    </Section>
  );
};

/** Settings page: environment, default mode, keyboard shortcuts and the account. Lives inside the three-plane shell. */
export const SettingsScreen = () => {
  usePageTitle(titleWithApp('Settings'));
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
      style={styles.root}
    >
      <View style={styles.column}>
        <AppText variant="title" accessibilityRole="header">
          Settings
        </AppText>
        <EnvironmentSection />
        <DefaultModeSection />
        <ShortcutsSection />
        <AccountSection />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { alignItems: 'center', padding: spacing.xl },
  column: { width: '100%', maxWidth: layout.contentMaxWidth, gap: spacing.xl },
  section: {
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.pane,
  },
  sectionHead: { gap: spacing.xs },
  stack: { gap: spacing.sm },
  fact: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.sm },
  factLabel: { width: 120 },
  factValue: { flex: 1, minWidth: 160 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: HIT_TARGET,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionText: { flex: 1, minWidth: 0, gap: 2 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioChecked: { borderColor: colors.text },
  radioDot: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.text },
  shortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.raised,
  },
  shortcutAction: { flex: 1, minWidth: 0 },
  keycap: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.interactive,
  },
  signOut: { alignItems: 'flex-start' },
});
