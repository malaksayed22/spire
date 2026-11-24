import { colors } from './tokens';

const STYLE_ELEMENT_ID = 'spire-global-styles';

const THUMB = 'rgba(148, 163, 184, 0.22)';
const THUMB_HOVER = 'rgba(148, 163, 184, 0.42)';

/**
 * Slim, rounded, low-contrast scrollbars that stay out of the way until hovered,
 * plus the text rendering and selection polish the browser does not do by default.
 */
const css = `
  html, body {
    background-color: ${colors.background};
    color-scheme: dark;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    text-rendering: optimizeLegibility;
    -webkit-tap-highlight-color: transparent;
  }

  * {
    scrollbar-width: thin;
    scrollbar-color: ${THUMB} transparent;
  }

  *::-webkit-scrollbar {
    width: 12px;
    height: 12px;
  }

  *::-webkit-scrollbar-track {
    background: transparent;
  }

  *::-webkit-scrollbar-thumb {
    background-color: ${THUMB};
    background-clip: content-box;
    border: 3px solid transparent;
    border-radius: 999px;
    transition: background-color 160ms ease;
  }

  *::-webkit-scrollbar-thumb:hover {
    background-color: ${THUMB_HOVER};
  }

  *::-webkit-scrollbar-corner {
    background: transparent;
  }

  /* Safety net: every text input shows the 2px focus ring, whoever built it (>= 3:1 on every surface). */
  input:focus-visible,
  textarea:focus-visible,
  select:focus-visible {
    outline: 2px solid ${colors.focus} !important;
    outline-offset: 2px !important;
  }

  /* A scrollable region (a table's rows) is a tab stop: the ring shows for keyboard focus only, inset so the card does not clip it. */
  [role="region"][tabindex="0"]:focus-visible {
    outline: 2px solid ${colors.focus};
    outline-offset: -2px;
  }

  ::selection {
    background: rgba(129, 140, 248, 0.35);
  }

  @media (prefers-reduced-motion: reduce) {
    *::-webkit-scrollbar-thumb {
      transition: none;
    }
  }
`;

if (typeof document !== 'undefined' && !document.getElementById(STYLE_ELEMENT_ID)) {
  const element = document.createElement('style');
  element.id = STYLE_ELEMENT_ID;
  element.textContent = css;
  document.head.appendChild(element);
}
