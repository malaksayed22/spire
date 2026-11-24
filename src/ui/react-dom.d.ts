/** react-dom ships no types here and only the web build of the app imports it (for the dialog portal). */
declare module 'react-dom' {
  import type { ReactNode, ReactPortal } from 'react';

  export function createPortal(children: ReactNode, container: Element): ReactPortal;
}
