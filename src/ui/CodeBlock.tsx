import { ScrollView, StyleSheet, Text } from 'react-native';

import { colors, spacing, syntax, typography } from '@/theme/tokens';
import { tokenizeCode } from './tokenizeCode';
import type { CodeLanguage } from './tokenizeCode';

type CodeBlockProps = {
  code: string;
  language?: CodeLanguage;
  /** Accessible name for the scroll region, e.g. "Request payload". */
  label: string;
};

/**
 * Syntax-highlighted, selectable, monospaced code for JSON and XML-RPC payloads and raw event logs.
 * Used wherever the product shows a request body, so highlighting is consistent.
 */
export const CodeBlock = ({ code, language = 'auto', label }: CodeBlockProps) => (
  <ScrollView horizontal accessibilityLabel={label} style={styles.root} contentContainerStyle={styles.content}>
    <Text selectable style={styles.text}>
      {tokenizeCode(code, language).map((token, index) => (
        <Text key={index} style={token.kind ? { color: syntax[token.kind] } : undefined}>
          {token.text}
        </Text>
      ))}
    </Text>
  </ScrollView>
);

const styles = StyleSheet.create({
  root: { backgroundColor: colors.terminal, borderRadius: 8 },
  content: { padding: spacing.md },
  text: { ...typography.monoSmall, color: colors.text },
});
