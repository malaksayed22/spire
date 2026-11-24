import { StyleSheet, View } from 'react-native';

import type { Citation } from '@/domain/types';
import { ExternalLink } from '@/features/chrome/ExternalLink';
import { spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';

type SourceListProps = {
  citations: readonly Citation[];
  /** The user asked for evidence of this answer: its sources are marked. */
  highlighted?: boolean;
};

type SourceRowProps = { citation: Citation; highlighted: boolean };

const SourceRow = ({ citation, highlighted }: SourceRowProps) => (
  <ExternalLink
    url={citation.url}
    layout="row"
    highlighted={highlighted}
    label={`${citation.title}, ${citation.reference}, in ${citation.system}. Supports: ${citation.claim}. Opens in a new tab`}
  >
    <View style={styles.text}>
      <AppText variant="label">{citation.title}</AppText>
      <AppText variant="monoSmall" tone="muted" numberOfLines={1}>
        {citation.reference} · {citation.system}
      </AppText>
      <AppText variant="caption" tone="muted">
        Supports: {citation.claim}
      </AppText>
    </View>
    <Icon name="external-link" size={16} />
  </ExternalLink>
);

/** The exact documents, records and invoices behind one answer, each with the claim it supports and a link to its system. */
export const SourceList = ({ citations, highlighted = false }: SourceListProps) => (
  <View style={styles.root}>
    <AppText variant="heading" accessibilityRole="header">
      Sources for this answer
    </AppText>
    {citations.length === 0 ? (
      <AppText variant="caption" tone="muted">
        This answer is not grounded in any document or record, so there are no sources to list.
      </AppText>
    ) : (
      <View role="list" style={styles.list}>
        {citations.map((citation) => (
          <View key={citation.id} role="listitem">
            <SourceRow citation={citation} highlighted={highlighted} />
          </View>
        ))}
      </View>
    )}
  </View>
);

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  list: { gap: spacing.sm },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
