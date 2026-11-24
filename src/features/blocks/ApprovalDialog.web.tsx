import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { ComponentRef, RefObject } from 'react';

import { colors, radius, spacing } from '@/theme/tokens';
import { ApprovalDialogContent, dialogIds } from './ApprovalDialogContent';
import type { ApprovalDialogProps } from './ApprovalDialogContent';
import { webProps } from '@/ui/webProps';

const FOCUSABLE = 'input, textarea, select, button, a[href], [tabindex="0"]';

const focusableWithin = (container: HTMLElement): HTMLElement[] =>
  Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => element.getAttribute('tabindex') !== '-1' && element.offsetParent !== null,
  );

/**
 * Moves focus into the dialog, keeps Tab inside it, makes the page behind it inert, and turns Escape into a cancel.
 * Closing hands focus back to whoever opened it (the card does that: its Review button).
 */
const useDialogFocus = (container: RefObject<HTMLElement | null>, destructive: boolean, onCancel: () => void) => {
  const cancelRef = useRef(onCancel);
  useEffect(() => {
    cancelRef.current = onCancel;
  });

  useEffect(() => {
    const node = container.current;
    if (!node) return;

    const focusable = focusableWithin(node);
    const initial = destructive
      ? focusable.find((element) => element.tagName === 'INPUT')
      : focusable.find((element) => element.getAttribute('aria-label') === 'Cancel');
    (initial ?? focusable[0] ?? node).focus();

    const page = document.getElementById('root');
    page?.setAttribute('inert', '');

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancelRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusableWithin(node);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !node.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !node.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      page?.removeAttribute('inert');
    };
  }, [container, destructive]);
};

type DialogSurfaceProps = ApprovalDialogProps;

const DialogSurface = (props: DialogSurfaceProps) => {
  const surface = useRef<ComponentRef<typeof View>>(null);
  const ids = dialogIds(props.block.id);
  useDialogFocus(
    surface as RefObject<HTMLElement | null>,
    props.block.risk === 'destructive',
    props.onCancel,
  );

  return (
    <View style={styles.scrim}>
      <ScrollView contentContainerStyle={styles.center} keyboardShouldPersistTaps="handled">
        <View
          ref={surface}
          role="alertdialog"
          aria-modal
          aria-labelledby={ids.title}
          {...webProps({ 'aria-describedby': ids.description, tabIndex: -1 })}
          style={styles.dialog}
        >
          <ApprovalDialogContent {...props} />
        </View>
      </ScrollView>
    </View>
  );
};

/**
 * Web shell: an alertdialog rendered in a portal at the end of the body, above the three planes.
 * react-native-web's own Modal is always role=dialog, so this one is built to the alertdialog pattern.
 */
export const ApprovalDialog = (props: ApprovalDialogProps) => {
  if (!props.visible || typeof document === 'undefined') return null;
  return createPortal(<DialogSurface {...props} />, document.body);
};

const styles = StyleSheet.create({
  scrim: {
    position: 'fixed' as unknown as 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    backgroundColor: colors.scrim,
  },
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
