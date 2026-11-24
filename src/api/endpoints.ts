/** One typed function per REST endpoint of the Spire API (see docs/spire-agent-contract.md). */
import { z } from 'zod';

import type {
  AuditCall,
  AuditVerification,
  CapexRequest,
  ChallengeResponse,
  CommandEntry,
  Conversation,
  ConversationSummary,
  CreateWorkspaceRequest,
  DecisionItem,
  DeclineResponse,
  ExecuteResponse,
  FleetServer,
  Mode,
  SessionInfo,
  ToolDescriptor,
  Workspace,
} from '@/contract/api';
import type { PersonaId } from '@/domain/types';

import { apiFetch, apiRequest } from './client';
import {
  auditListSchema,
  auditVerificationSchema,
  capexListSchema,
  challengeResponseSchema,
  commandListSchema,
  conversationSchema,
  declineResponseSchema,
  decisionListSchema,
  executeResponseSchema,
  fleetListSchema,
  loginResponseSchema,
  sessionEnvelopeSchema,
  summaryListSchema,
  toolListSchema,
  workspaceListSchema,
  workspaceSchema,
} from './schemas';
import type { RawConversation } from './schemas';

/** A session plus, when the server rotated it, the new bearer token. */
export type SessionUpdate = { token: string | null; session: SessionInfo };

const encode = (segment: string): string => encodeURIComponent(segment);

const toSessionUpdate = (envelope: z.output<typeof sessionEnvelopeSchema>): SessionUpdate => ({
  token: envelope.token,
  session: envelope.session,
});

export const login = (personaId: PersonaId, password: string) =>
  apiRequest(loginResponseSchema, '/auth/login', { method: 'POST', body: { personaId, password } });

export const logout = async (): Promise<void> => {
  await apiFetch('/auth/logout', { method: 'POST' });
};

export const fetchMe = async (): Promise<SessionInfo> =>
  (await apiRequest(sessionEnvelopeSchema, '/auth/me')).session;

export const switchPersona = async (personaId: PersonaId): Promise<SessionUpdate> =>
  toSessionUpdate(await apiRequest(sessionEnvelopeSchema, '/auth/switch', { method: 'POST', body: { personaId } }));

export const putMode = async (mode: Mode): Promise<SessionInfo> =>
  (await apiRequest(sessionEnvelopeSchema, '/session/mode', { method: 'PUT', body: { mode } })).session;

export const putSources = async (enabledSourceIds: readonly string[]): Promise<SessionInfo> =>
  (await apiRequest(sessionEnvelopeSchema, '/session/sources', { method: 'PUT', body: { enabledSourceIds } })).session;

export const listConversations = async (query?: string): Promise<readonly ConversationSummary[]> =>
  apiRequest(summaryListSchema, query ? `/conversations?q=${encode(query)}` : '/conversations');

export const getConversation = (id: string): Promise<RawConversation> =>
  apiRequest(conversationSchema, `/conversations/${encode(id)}`);

export const putConversation = async (conversation: Conversation): Promise<void> => {
  await apiFetch(`/conversations/${encode(conversation.id)}`, { method: 'PUT', body: conversation });
};

export const deleteConversation = async (id: string): Promise<void> => {
  await apiFetch(`/conversations/${encode(id)}`, { method: 'DELETE' });
};

export const listAudit = (): Promise<readonly AuditCall[]> => apiRequest(auditListSchema, '/audit');

export const verifyAudit = (): Promise<AuditVerification> => apiRequest(auditVerificationSchema, '/audit/verify');

export const listCommands = (): Promise<readonly CommandEntry[]> => apiRequest(commandListSchema, '/commands');

export const challengeAction = (actionId: string, password?: string): Promise<ChallengeResponse> =>
  apiRequest(challengeResponseSchema, `/actions/${encode(actionId)}/challenge`, {
    method: 'POST',
    body: password === undefined ? {} : { password },
  });

export const executeAction = (actionId: string, confirmToken?: string): Promise<ExecuteResponse> =>
  apiRequest(executeResponseSchema, `/actions/${encode(actionId)}/execute`, {
    method: 'POST',
    body: confirmToken === undefined ? {} : { confirmToken },
  });

export const declineAction = (actionId: string): Promise<DeclineResponse> =>
  apiRequest(declineResponseSchema, `/actions/${encode(actionId)}/decline`, { method: 'POST', body: {} });

/* Page data. Fleet and CapEx are role-gated on the server: other roles get 403 forbidden_role. */

export const listWorkspaces = (signal?: AbortSignal): Promise<readonly Workspace[]> =>
  apiRequest(workspaceListSchema, '/workspaces', { signal });

export const createWorkspace = (input: CreateWorkspaceRequest): Promise<Workspace> =>
  apiRequest(workspaceSchema, '/workspaces', { method: 'POST', body: input });

export const deleteWorkspace = async (id: string): Promise<void> => {
  await apiFetch(`/workspaces/${encode(id)}`, { method: 'DELETE' });
};

export const listDecisions = (signal?: AbortSignal): Promise<readonly DecisionItem[]> =>
  apiRequest(decisionListSchema, '/decisions', { signal });

export const listTools = (signal?: AbortSignal): Promise<readonly ToolDescriptor[]> =>
  apiRequest(toolListSchema, '/tools', { signal });

export const listFleet = (signal?: AbortSignal): Promise<readonly FleetServer[]> =>
  apiRequest(fleetListSchema, '/fleet', { signal });

export const listCapex = (signal?: AbortSignal): Promise<readonly CapexRequest[]> =>
  apiRequest(capexListSchema, '/capex', { signal });
