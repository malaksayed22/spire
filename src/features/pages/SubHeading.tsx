import { Text } from 'react-native';

import { colors, typography } from '@/theme/tokens';

type SubHeadingProps = { children: string; level?: 2 | 3 };

/** A section or card heading below the page's h1. AppText's header role always renders an h1, so the level is set here. */
export const SubHeading = ({ children, level = 2 }: SubHeadingProps) => (
  <Text role="heading" aria-level={level} maxFontSizeMultiplier={1.4} style={[typography.heading, { color: colors.text }]}>
    {children}
  </Text>
);
