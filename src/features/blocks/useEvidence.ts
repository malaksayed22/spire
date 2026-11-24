import { useCallback } from 'react';

import { useOptionalShell } from '@/features/shell/ShellProvider';

/**
 * Returns a function that asks the control pane to highlight the source rows and steps behind a figure (ES-11),
 * or null when there is no message to attribute the figure to or no shell around (a block rendered on its own).
 */
export const useShowEvidence = (messageId: string | undefined): ((label: string) => void) | null => {
  const show = useOptionalShell()?.showEvidence ?? null;
  const request = useCallback(
    (label: string) => {
      if (show && messageId) show({ messageId, label });
    },
    [show, messageId],
  );
  return show && messageId ? request : null;
};
