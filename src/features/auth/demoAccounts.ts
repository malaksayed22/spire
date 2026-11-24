import type { PersonaId } from '@/domain/types';

export type DemoAccount = {
  personaId: PersonaId;
  name: string;
  title: string;
  initials: string;
};

/**
 * The demo identities the account menu offers. There is no sign-in screen: the app enters as `DEFAULT_PERSONA_ID`
 * and the menu switches between these. After entry every identity detail (role, menu, mode) comes from the server.
 */
export const demoAccounts: readonly DemoAccount[] = [
  { personaId: 'ceo', name: 'Maya Chen', title: 'Chief Executive Officer', initials: 'MC' },
  { personaId: 'cfo', name: 'Omar Haddad', title: 'Chief Financial Officer', initials: 'OH' },
  { personaId: 'it', name: 'Lina Park', title: 'IT Operations Lead', initials: 'LP' },
];

export const DEFAULT_PERSONA_ID: PersonaId = 'cfo';

export const DEMO_PASSWORD = 'spire-demo';
