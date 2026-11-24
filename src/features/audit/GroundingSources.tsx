import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { GroundingSource } from '@/contract/api';
import { ExternalLink } from '@/features/chrome/ExternalLink';
import { surfaceColor } from '@/features/chrome/surface';
import { useSessionInfo } from '@/state/hooks';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';
import { useFocusRing } from '@/ui/useFocusRing';

type SourceRowProps = {
  source: GroundingSource;
  pending: boolean;
  onToggle: () => void;
};

const SourceRow = ({ source, pending, onToggle }: SourceRowProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  return (
    <View style={styles.row}>
      <Pressable
        role="checkbox"
        aria-checked={source.enabled}
        accessibilityLabel={source.label}
        accessibilityHint={`${source.system}. Checked sources are sent with every run`}
        aria-busy={pending}
        onPress={onToggle}
        {...focusHandlers}
        style={({ hovered, pressed }) => [
          styles.toggle,
          { backgroundColor: surfaceColor({ pressed, hovered }) },
          ringStyle,
        ]}
      >
        <View style={[styles.box, source.enabled && styles.boxChecked]}>
          {source.enabled ? <Icon name="check" size={14} color="background" /> : null}
        </View>
        <View style={styles.label}>
          <AppText variant="label">{source.label}</AppText>
          <AppText variant="caption" tone="muted">
            {source.system}
          </AppText>
        </View>
      </Pressable>
      <ExternalLink url={source.url} label={`Open ${source.label} in a new tab`} layout="icon">
        <Icon name="external-link" size={16} />
      </ExternalLink>
    </View>
  );
};

/**
 * The systems the agent may read for this user. Each checkbox is a real switch on the server's session: what is
 * checked here is sent with every run, and an unchecked source is never queried or cited.
 */
export const GroundingSources = () => {
  const session = useSessionInfo();
  const { toggleSource } = useSpireActions();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  const toggle = async (sourceId: string): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setPendingId(sourceId);
    setFailed(false);
    const saved = await toggleSource(sourceId);
    busy.current = false;
    setPendingId(null);
    setFailed(!saved);
  };

  const sources = session?.sources ?? [];

  return (
    <View style={styles.root}>
      <AppText variant="heading" accessibilityRole="header">
        Grounding Sources
      </AppText>
      <AppText variant="caption" tone="muted">
        Checked sources are sent with every run. Unchecked ones are never queried or cited.
      </AppText>
      <View role="group" accessibilityLabel="Grounding sources" style={styles.list}>
        {sources.map((source) => (
          <SourceRow key={source.id} source={source} pending={pendingId === source.id} onToggle={() => void toggle(source.id)} />
        ))}
      </View>
      {failed ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          The change could not be saved. Check your connection and try again.
        </AppText>
      ) : null}
    </View>
  );
};

const BOX_SIZE = 20;

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  list: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  toggle: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  box: {
    width: BOX_SIZE,
    height: BOX_SIZE,
    borderRadius: radius.sm - 2,
    borderWidth: 2,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: { backgroundColor: colors.text, borderColor: colors.text },
  label: { flex: 1, minWidth: 0 },
});
