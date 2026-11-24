import { StyleSheet, View } from 'react-native';

import { formatFileSize } from '@/domain/format';
import type { UserMessage } from '@/domain/types';
import { radius, spacing, visualClasses } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';
import { formatTime } from './formatTime';

type UserBubbleProps = { message: UserMessage };

/** Human input: right-aligned, on a lifted slate bubble, in the sans face, with its time beneath. */
export const UserBubble = ({ message }: UserBubbleProps) => (
  <View style={styles.row}>
    <View style={styles.bubble}>
      <AppText selectable>{message.text}</AppText>
      {message.attachments.map((attachment) => (
        <View key={attachment.id} style={styles.attachment}>
          <Icon name="paperclip" size={14} />
          <AppText variant="caption" numberOfLines={1} style={styles.attachmentName}>
            {attachment.name}
          </AppText>
          <AppText variant="monoSmall" tone="muted">
            {formatFileSize(attachment.sizeBytes)}
          </AppText>
        </View>
      ))}
    </View>
    <AppText variant="monoSmall" tone="muted">
      {formatTime(message.at)}
    </AppText>
  </View>
);

const styles = StyleSheet.create({
  row: { alignItems: visualClasses.humanInput.align, gap: spacing.xs },
  bubble: {
    maxWidth: '85%',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderRadius: radius.lg,
    borderBottomRightRadius: radius.sm,
    backgroundColor: visualClasses.humanInput.background,
    borderWidth: 1,
    borderColor: visualClasses.humanInput.borderColor,
  },
  attachment: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  attachmentName: { flexShrink: 1 },
});
