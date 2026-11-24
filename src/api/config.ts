import { Platform } from 'react-native';

const DEFAULT_PORT = 8787;

/** Ports Metro and Expo dev servers use on web. A page served from one of these is not on the API origin. */
const DEV_SERVER_PORTS: readonly string[] = [
  '8081',
  '8082',
  '8083',
  '8084',
  '8085',
  '8086',
  '8087',
  '8088',
  '8089',
  '19000',
  '19006',
];

const trimTrailingSlash = (value: string): string => value.replace(/\/+$/, '');

const webOrigin = (): string => {
  if (typeof window === 'undefined') return `http://localhost:${DEFAULT_PORT}`;
  const { hostname, port } = window.location;
  if (DEV_SERVER_PORTS.includes(port)) return `http://${hostname}:${DEFAULT_PORT}`;
  // Served from the API origin itself (the server hosts the web export): same-origin, relative `/api`.
  return '';
};

/**
 * Origin of the Spire API, without the `/api` prefix. An empty string means same-origin.
 * Order: EXPO_PUBLIC_API_URL, then the web page's own origin when the API serves it,
 * then the Android emulator's host alias, then localhost.
 */
export const getApiOrigin = (): string => {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured && configured.length > 0) return trimTrailingSlash(configured);
  if (Platform.OS === 'web') return webOrigin();
  if (Platform.OS === 'android') return `http://10.0.2.2:${DEFAULT_PORT}`;
  return `http://localhost:${DEFAULT_PORT}`;
};

/** Absolute (or same-origin relative) URL of an endpoint such as `/auth/me`. */
export const apiUrl = (path: string): string => `${getApiOrigin()}/api${path}`;
