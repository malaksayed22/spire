import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, spacing, typography } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import type { TextTone } from '@/ui/AppText';
import { InlineFigure, isMoney } from './EvidenceFigure';

type RichTextProps = {
  /**
   * Prose with a little markdown: paragraphs, `- ` and `1. ` lists, **bold**, and `code`. Text between backticks is
   * monospaced system data (a financial figure there is an evidence control).
   */
  text: string;
  tone?: TextTone;
  /** The assistant message the prose belongs to. Lets a financial figure in it open its evidence. */
  messageId?: string;
};

type Part =
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: readonly string[] };

const NEWLINE = '\n';
const BULLET =/^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

/** Splits text into paragraphs and lists. Consecutive list lines of the same kind form one list. */
export const parseRichText = (text: string): readonly Part[] => {
  const parts: Part[] = [];
  const paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) parts.push({ kind: 'paragraph', text: paragraph.join(NEWLINE) });
    paragraph.length = 0;
  };

  for (const line of text.split('\n')) {
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    const item = bullet?.[1] ?? numbered?.[1];
    if (item !== undefined) {
      flush();
      const ordered = numbered !== null;
      const last = parts[parts.length - 1];
      if (last?.kind === 'list' && last.ordered === ordered) parts[parts.length - 1] = { ...last, items: [...last.items, item] };
      else parts.push({ kind: 'list', ordered, items: [item] });
    } else if (line.trim().length === 0) {
      flush();
    } else {
      paragraph.push(line.trim());
    }
  }
  flush();
  return parts;
};

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*)/;

type InlineProps = { text: string; messageId: string | undefined };

/** Backtick code, **bold**, and plain text, in order. */
const Inline = ({ text, messageId }: InlineProps) => (
  <>
    {text.split(INLINE).map((part, index) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        const code = part.slice(1, -1);
        if (isMoney(code)) return <InlineFigure key={index} text={code} label={code} messageId={messageId} style={styles.code} />;
        return (
          <Text key={index} style={styles.code}>
            {code}
          </Text>
        );
      }
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <Text key={index} style={styles.bold}>
            {part.slice(2, -2)}
          </Text>
        );
      }
      return part;
    })}
  </>
);

export const RichText = ({ text, tone = 'default', messageId }: RichTextProps) => {
  const parts = parseRichText(text);
  return (
    <View style={styles.root}>
      {parts.map((part, index) =>
        part.kind === 'paragraph' ? (
          <AppText key={index} selectable tone={tone}>
            <Inline text={part.text} messageId={messageId} />
          </AppText>
        ) : (
          <View key={index} role="list" style={styles.list}>
            {part.items.map((item, itemIndex) => (
              <View key={itemIndex} role="listitem" style={styles.item}>
                <AppText tone={tone} style={styles.marker}>
                  {part.ordered ? `${itemIndex + 1}.` : '•'}
                </AppText>
                <AppText selectable tone={tone} style={styles.itemText}>
                  <Inline text={item} messageId={messageId} />
                </AppText>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  list: { gap: spacing.xs },
  item: { flexDirection: 'row', gap: spacing.sm },
  marker: { width: 20 },
  itemText: { flex: 1, minWidth: 0 },
  bold: { fontFamily: fonts.sansSemibold },
  code: {
    ...typography.mono,
    color: colors.text,
    backgroundColor: colors.interactive,
  },
});
