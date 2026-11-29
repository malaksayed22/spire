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
  { personaId: 'ceo', name: 'Malak', title: 'Chief Executive Officer', initials: 'MA' },
  { personaId: 'cfo', name: 'Malak', title: 'Chief Financial Officer', initials: 'MA' },
  { personaId: 'it', name: 'Malak', title: 'IT Operations Lead', initials: 'MA' },
];

export const DEFAULT_PERSONA_ID: PersonaId = 'cfo';

export const DEMO_PASSWORD = 'spire-demo';
