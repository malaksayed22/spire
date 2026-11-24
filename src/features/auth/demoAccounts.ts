import type { PersonaId } from '@/domain/types';

export type DemoAccount = {
  personaId: PersonaId;
  name: string;
  title: string;
  initials: string;
};

/**
 * The accounts the sign-in screen offers before any server session exists.
 * After sign-in every identity detail (role, menu, mode) comes from the server.
 */
export const demoAccounts: readonly DemoAccount[] = [
  { personaId: 'ceo', name: 'Maya Chen', title: 'Chief Executive Officer', initials: 'MC' },
  { personaId: 'cfo', name: 'Omar Haddad', title: 'Chief Financial Officer', initials: 'OH' },
  { personaId: 'it', name: 'Lina Park', title: 'IT Operations Lead', initials: 'LP' },
];

export const DEMO_PASSWORD = 'spire-demo';
