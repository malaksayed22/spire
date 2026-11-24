import { usePathname } from 'expo-router';

const SESSION_PATH = /^\/session\/([^/]+)/;

/** The session the current route shows, or null on the new-conversation route. */
export const useActiveSessionId = (): string | null => SESSION_PATH.exec(usePathname())?.[1] ?? null;
