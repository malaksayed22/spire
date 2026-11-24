import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import { ApprovalDialogContent } from './ApprovalDialogContent';
import type { ApprovalDialogProps } from './ApprovalDialogContent';

/** Native shell: the platform Modal. Hardware back or the system gesture cancels (nothing is sent). */
export const ApprovalDialog = (props: ApprovalDialogProps) => (
  <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onCancel}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.scrim}>
      <ScrollView
        contentContainerStyle={styles.center}
        keyboardShouldPersistTaps="handled"
        accessibilityViewIsModal
      >
        <View style={styles.dialog} accessibilityLabel={props.block.title}>
          <ApprovalDialogContent {...props} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </Modal>
);

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: colors.scrim },
  center: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg },
  dialog: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.danger,
    backgroundColor: colors.raised,
  },
});
