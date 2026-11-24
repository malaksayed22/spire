let pointerDriven = false;
let release: ReturnType<typeof setTimeout> | undefined;

/** A click moves focus on mousedown, so only focus within this window of a pointer press counts as pointer-driven. */
const POINTER_WINDOW_MS = 150;

if (typeof document !== 'undefined') {
  // The same idea as CSS :focus-visible: a click or tap that moves focus does not draw a ring; a key press or a
  // script moving focus later does.
  document.addEventListener(
    'pointerdown',
    () => {
      pointerDriven = true;
      if (release) clearTimeout(release);
      release = setTimeout(() => { pointerDriven = false; }, POINTER_WINDOW_MS);
    },
    true,
  );
  document.addEventListener('keydown', () => { pointerDriven = false; }, true);
}

/** True when focus arrived by keyboard (or by script, not a pointer press), so a focus ring should show. */
export const focusIsVisible = (): boolean => !pointerDriven;
