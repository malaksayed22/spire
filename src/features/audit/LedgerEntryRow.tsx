import { Pressable, StyleSheet, View } from 'react-native';

import type { AuditCall } from '@/contract/api';
import { useDomAttributes } from '@/features/chrome/useDomAttributes';
import { colors, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { CodeBlock } from '@/ui/CodeBlock';
import { useFocusRing } from '@/ui/useFocusRing';
import { surfaceColor } from '@/features/chrome/surface';
import { localClock, localDateTime, statusTone, statusWord } from './ledgerFormat';

type LedgerEntryRowProps = {
  entry: AuditCall;
  open: boolean;
  /** The user asked for evidence of the answer this call belongs to. */
  highlighted: boolean;
  onToggle: () => void;
};

type FieldProps = { label: string; value: string; mono?: boolean };

const Field = ({ label, value, mono = false }: FieldProps) => (
  <View style={styles.field}>
    <AppText variant="caption" tone="muted">
      {label}
    </AppText>
    <AppText variant={mono ? 'monoSmall' : 'caption'} selectable>
      {value}
    </AppText>
  </View>
);

/**
 * One read-only ledger line: `[hh:mm:ss] ADT-xxxxx: OK`. Opening it shows what was recorded: the prompt, the tool,
 * the time in UTC and local, the hashes and the exact request payload. There is deliberately nothing to edit or delete.
 */
export const LedgerEntryRow = ({ entry, open, highlighted, onToggle }: LedgerEntryRowProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  const local = localDateTime(entry.ts);
  const domRef = useDomAttributes({ title: `${local} · ${entry.ts}` });
  const tone = statusTone[entry.responseStatus];
  const status = statusWord[entry.responseStatus];
  const verb = entry.access === 'write' ? 'POST' : 'READ';

  return (
    <View style={[styles.root, highlighted && styles.highlighted]}>
      <Pressable
        ref={domRef}
        role="button"
        accessibilityLabel={`${entry.id}, ${verb} ${entry.operation}, ${status}, ${local}. ${open ? 'Hide' : 'Show'} details`}
        aria-expanded={open}
        onPress={onToggle}
        {...focusHandlers}
        style={({ pressed, hovered }) => [
          styles.line,
          { backgroundColor: surfaceColor({ pressed, hovered }) },
          ringStyle,
        ]}
      >
        <AppText variant="monoSmall" numberOfLines={1}>
          [{localClock(entry.ts)}] {entry.id}:{' '}
          <AppText variant="monoSmall" tone={tone}>
            {status}
          </AppText>
        </AppText>
      </Pressable>

      {open ? (
        <View style={styles.detail}>
          <Field label="Prompt" value={entry.prompt} />
          <Field label="Tool" value={`${entry.tool} · ${verb} ${entry.operation} (${entry.protocol})`} mono />
          <View style={styles.field}>
            <AppText variant="caption" tone="muted">
              Status
            </AppText>
            <AppText variant="monoSmall" tone={tone}>
              {status}
              {entry.responseStatus === 'declined' ? ' (not sent)' : ''}
            </AppText>
          </View>
          <Field label={`Local time (${local.split(' ').pop() ?? 'local'})`} value={local} mono />
          <Field label="UTC" value={entry.ts} mono />
          <Field label="Hash" value={entry.hash} mono />
          <Field label="Previous hash" value={entry.prevHash} mono />
          <View style={styles.field}>
            <AppText variant="caption" tone="muted">
              Request payload (exactly as recorded)
            </AppText>
            <CodeBlock code={entry.requestPayload} label={`Request payload of ${entry.id}`} />
          </View>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { borderLeftWidth: 2, borderLeftColor: 'transparent' },
  highlighted: { borderLeftColor: colors.text, backgroundColor: colors.interactive },
  line: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md },
  detail: { gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  field: { gap: 2 },
});
