import { useWindowDimensions } from 'react-native';

import { layout } from './tokens';

/**
 * three-plane: context | interaction | control, all docked.
 * two-plane:   context | interaction, control slides over.
 * single:      interaction only, context and control slide over.
 */
export type LayoutMode = 'three-plane' | 'two-plane' | 'single';

export const useLayoutMode = (): LayoutMode => {
  const { width } = useWindowDimensions();
  if (width >= layout.threePlaneMinWidth) return 'three-plane';
  if (width >= layout.twoPlaneMinWidth) return 'two-plane';
  return 'single';
};

/** At phone and tablet widths (768px and below) the product is used by touch: every control is at least 44x44. */
export const useTouchTargets = (): boolean => {
  const { width } = useWindowDimensions();
  return width <= layout.twoPlaneMinWidth;
};
