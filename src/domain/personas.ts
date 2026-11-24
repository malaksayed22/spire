import type { Persona, PersonaId } from './types';

/**
 * Mock identities. In production the authenticated role, not a switcher,
 * decides which persona (and therefore which menu and suggestions) applies.
 */
export const personas = {
  ceo: {
    id: 'ceo',
    name: 'Maya Chen',
    title: 'Chief Executive Officer',
    initials: 'MC',
    suggestions: [
      'What decisions are awaiting my approval?',
      'I want to book time off around the long weekend',
      'What is our laptop refresh policy?',
    ],
    navigation: [
      { id: 'playground', label: 'Playground', icon: 'message-square', prompt: null },
      { id: 'decisions', label: 'Decisions', icon: 'check-square', prompt: 'What decisions are awaiting my approval?' },
      { id: 'time-off', label: 'Time off', icon: 'calendar', prompt: 'I want to book time off around the long weekend' },
    ],
  },
  cfo: {
    id: 'cfo',
    name: 'Omar Haddad',
    title: 'Chief Financial Officer',
    initials: 'OH',
    suggestions: [
      'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies',
      'Show CapEx requests awaiting approval',
      'What is our laptop refresh policy?',
    ],
    navigation: [
      { id: 'playground', label: 'Playground', icon: 'message-square', prompt: null },
      { id: 'capex', label: 'CapEx Approvals', icon: 'check-square', prompt: 'Show CapEx requests awaiting approval' },
      {
        id: 'reconciliation',
        label: 'Invoice Reconciliation',
        icon: 'file-text',
        prompt: 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies',
      },
    ],
  },
  it: {
    id: 'it',
    name: 'Lina Park',
    title: 'IT Operations Lead',
    initials: 'LP',
    suggestions: [
      'Show server fleet status',
      'Replace the server',
      'Delete the user account for Jordan',
    ],
    navigation: [
      { id: 'playground', label: 'Playground', icon: 'message-square', prompt: null },
      { id: 'fleet', label: 'Fleet Management', icon: 'server', prompt: 'Show server fleet status' },
      { id: 'assets', label: 'Asset Inventory', icon: 'monitor', prompt: 'Show our MacBook Pro inventory' },
      { id: 'offboarding', label: 'Offboarding', icon: 'user-x', prompt: 'Delete the user account for Jordan' },
    ],
  },
} as const satisfies Record<PersonaId, Persona>;

export const personaIds: readonly PersonaId[] = ['ceo', 'cfo', 'it'];

export const DEFAULT_PERSONA_ID: PersonaId = 'ceo';

export const getPersona = (id: PersonaId): Persona => personas[id];
