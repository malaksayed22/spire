import { useEffect } from 'react';
import { Platform } from 'react-native';

export const APP_TITLE = 'Veridian Dynamics Spire';

/** Sets the browser tab title on web. Native has no document, so it does nothing there. */
export const usePageTitle = (title: string): void => {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.title = title;
  }, [title]);
};

export const titleWithApp = (page: string): string => `${page} · ${APP_TITLE}`;
