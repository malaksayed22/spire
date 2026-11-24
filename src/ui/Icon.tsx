import Feather from '@expo/vector-icons/Feather';
import type { ComponentProps } from 'react';

import { colors } from '@/theme/tokens';
import type { ColorName } from '@/theme/tokens';

export type IconName = ComponentProps<typeof Feather>['name'];

const FALLBACK_ICON: IconName = 'circle';

const isIconName = (name: string): name is IconName => name in Feather.glyphMap;

/** Menu icons arrive from the server by name; an unknown name renders a generic icon instead of nothing. */
export const resolveIconName = (name: string): IconName => (isIconName(name) ? name : FALLBACK_ICON);

type IconProps = {
  name: IconName;
  size?: number;
  color?: ColorName;
};

/** Decorative by default: pair it with a text label or an accessible parent. */
export const Icon = ({ name, size = 18, color = 'textMuted' }: IconProps) => (
  <Feather name={name} size={size} color={colors[color]} accessible={false} />
);
