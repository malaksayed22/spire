import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { Platform } from 'react-native';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const focusablesIn = (container: HTMLElement): HTMLElement[] =>
  Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (node) => node.getAttribute('aria-hidden') !== 'true' && node.offsetParent !== null,
  );

/**
 * Keyboard containment for a drawer or slide-over (web). While `active`: focus moves into `containerRef`,
 * Tab and Shift+Tab cycle inside it, Escape calls `onEscape`, and on close focus returns to the element
 * that had it before. Native uses `accessibilityViewIsModal` instead.
 */
export const useFocusTrap = (containerRef: RefObject<unknown>, active: boolean, onEscape: () => void): void => {
  const escapeRef = useRef(onEscape);
  useEffect(() => {
    escapeRef.current = onEscape;
  });

  useEffect(() => {
    if (Platform.OS !== 'web' || !active || typeof document === 'undefined') return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const container = (): HTMLElement | null => (containerRef.current instanceof HTMLElement ? containerRef.current : null);

    const moveFocusIn = (): void => {
      const root = container();
      if (!root) return;
      const [first] = focusablesIn(root);
      if (first) first.focus();
      else {
        root.setAttribute('tabindex', '-1');
        root.focus();
      }
    };
    const frame = requestAnimationFrame(moveFocusIn);

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        escapeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = container();
      if (!root) return;
      const nodes = focusablesIn(root);
      if (nodes.length === 0) {
        event.preventDefault();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const current = document.activeElement;
      if (!first || !last) return;
      if (!root.contains(current)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown, true);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [active, containerRef]);
};
