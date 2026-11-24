import { Platform } from 'react-native';

type WebPropValue = string | number | boolean | undefined;

/**
 * DOM-only accessibility attributes React Native's types do not list (aria-pressed, aria-sort,
 * aria-describedby, aria-activedescendant...). react-native-web forwards them to the element; native ignores them.
 * Spread the result into a component: `<View {...webProps({ 'aria-sort': 'ascending' })} />`.
 */
export const webProps = (props: Readonly<Record<string, WebPropValue>>): Readonly<Record<string, WebPropValue>> =>
  Platform.OS === 'web' ? props : {};
