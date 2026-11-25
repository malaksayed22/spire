import { usePathname, useRouter } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { readPrefsJson } from '@/api/storage';
import { useAuthStatus } from '@/state/hooks';
import { useSpireActions, useSpireSelector } from '@/state/SpireProvider';
import { useLayoutMode } from '@/theme/useLayoutMode';

type ShellContextValue = {
  /** Context pane as a slide-over (single-plane layouts only). */
  leftOpen: boolean;
  /** Docked layouts: the user collapsed the left sidebar to its icon rail, so the centre reclaims the width. */
  leftCollapsed: boolean;
  /** Whether the full sidebar is showing, in whichever form the layout uses (docked or slide-over). */
  leftExpanded: boolean;
  /** Control and audit pane. Docked or slide-over depending on layout. */
  rightVisible: boolean;
  openLeft: () => void;
  closeLeft: () => void;
  /** Collapses the docked sidebar to its icon rail or expands it again, or opens or closes the slide-over on narrow screens. */
  toggleLeft: () => void;
  openRight: () => void;
  toggleRight: () => void;
  closeRight: () => void;
  /** Opens the control pane and asks it to scroll to the Execution Graph. Increments on every request. */
  graphRequest: number;
  showExecutionGraph: () => void;
  /** What the user asked to see evidence for (ES-11): a figure in an answer. The control pane highlights its steps, ledger rows and sources. */
  evidence: EvidenceRequest | null;
  /** Increments each time something outside the composer (e.g. the top bar) asks for the `/` command palette. The composer opens it when this changes. */
  paletteRequest: number;
  /** Opens the templates and commands palette. Off the Playground it goes there first, because the composer lives there. */
  requestPalette: () => void;
  showEvidence: (request: EvidenceRequest) => void;
  clearEvidence: () => void;
};

export type EvidenceRequest = {
  /** The assistant message the figure belongs to. */
  messageId: string;
  /** Human label of the figure, e.g. "$17,093 exposure". */
  label: string;
};

const ShellContext = createContext<ShellContextValue | null>(null);

const PALETTE_AFTER_NAVIGATION_MS = 250;

const isConversationRoute = (pathname: string): boolean => pathname === '/' || pathname.startsWith('/session/');

/** The right-pane preference as stored before the app state has loaded, so a reload does not flash the wrong state. */
const readStoredRightPane = async (): Promise<boolean | null> => {
  try {
    const json = await readPrefsJson();
    const value: unknown = json === null ? null : JSON.parse(json)?.rightPaneOpen;
    return typeof value === 'boolean' ? value : null;
  } catch {
    return null;
  }
};

type ShellProviderProps = { children: ReactNode };

export const ShellProvider = ({ children }: ShellProviderProps) => {
  const mode = useLayoutMode();
  const router = useRouter();
  const pathname = usePathname();
  const authStatus = useAuthStatus();
  const { updatePrefs } = useSpireActions();
  const savedRightPane = useSpireSelector((state) => state.prefs.rightPaneOpen);
  const [storedRightPane, setStoredRightPane] = useState<boolean | null>(null);
  const [leftOpen, setLeftOpen] = useState(false);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  // Null means "use the saved preference or the layout's default": docked and open on wide screens, closed elsewhere.
  const [rightOverride, setRightOverride] = useState<boolean | null>(null);
  const [evidence, setEvidence] = useState<EvidenceRequest | null>(null);
  const [paletteRequest, setPaletteRequest] = useState(0);
  const [graphRequest, setGraphRequest] = useState(0);
  const docked = mode === 'three-plane';
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let active = true;
    void readStoredRightPane().then((value) => {
      if (active) setStoredRightPane(value);
    });
    return () => {
      active = false;
    };
  }, []);

  // A different person signing in starts from the defaults.
  useEffect(() => {
    if (authStatus !== 'anonymous') return;
    // Resetting UI state when the session ends is exactly what an effect on `authStatus` is for.
    /* eslint-disable react-hooks/set-state-in-effect */
    setRightOverride(null);
    setStoredRightPane(null);
    setEvidence(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [authStatus]);

  const rightVisible = rightOverride ?? (docked ? (savedRightPane ?? storedRightPane ?? true) : false);
  const leftExpanded = mode === 'single' ? leftOpen : !leftCollapsed;

  const setRight = useCallback(
    (open: boolean) => {
      setRightOverride(open);
      // Only the docked layout remembers the choice: a slide-over is always closed when the app starts.
      if (docked) updatePrefs({ rightPaneOpen: open });
    },
    [docked, updatePrefs],
  );

  const requestPalette = useCallback(() => {
    const bump = () => setPaletteRequest((count) => count + 1);
    if (isConversationRoute(pathnameRef.current)) {
      bump();
      return;
    }
    router.push('/');
    setTimeout(bump, PALETTE_AFTER_NAVIGATION_MS);
  }, [router]);

  const value = useMemo<ShellContextValue>(
    () => ({
      leftOpen,
      leftCollapsed,
      leftExpanded,
      rightVisible,
      openLeft: () => setLeftOpen(true),
      closeLeft: () => setLeftOpen(false),
      toggleLeft: () => (mode === 'single' ? setLeftOpen(!leftOpen) : setLeftCollapsed(!leftCollapsed)),
      openRight: () => setRight(true),
      toggleRight: () => setRight(!rightVisible),
      closeRight: () => setRight(false),
      graphRequest,
      showExecutionGraph: () => {
        setRight(true);
        setGraphRequest((count) => count + 1);
      },
      evidence,
      paletteRequest,
      requestPalette,
      showEvidence: (request) => {
        setEvidence(request);
        setRightOverride(true);
        setGraphRequest((count) => count + 1);
      },
      clearEvidence: () => setEvidence(null),
    }),
    [mode, leftOpen, leftCollapsed, leftExpanded, rightVisible, setRight, graphRequest, evidence, paletteRequest, requestPalette],
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
};

/** The shell, or null when rendered outside <ShellProvider> (a block shown on its own). */
export const useOptionalShell = (): ShellContextValue | null => useContext(ShellContext);

export const useShell = (): ShellContextValue => {
  const value = useContext(ShellContext);
  if (!value) throw new Error('useShell must be used inside <ShellProvider>.');
  return value;
};
