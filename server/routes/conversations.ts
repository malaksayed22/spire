import type { Conversation, ConversationSummary } from '@/contract';

import { ApiError } from '../errors';
import { sendJson } from '../http';
import type { Router } from '../http';

const MAX_CONVERSATION_BYTES = 2 * 1024 * 1024;

/** Text a search should match: the title, every user message and every text block of an answer. */
const searchableText = (conversation: Conversation): string => {
  const parts: string[] = [conversation.title];
  for (const message of conversation.messages) {
    if (message.role === 'user') {
      parts.push(message.text);
      continue;
    }
    for (const block of message.blocks) {
      if (block.kind === 'text' && typeof block.text === 'string') parts.push(block.text);
    }
  }
  return parts.join('\n').toLowerCase();
};

/** Bodies were validated when written, so reading them back is a plain parse. */
const parseStored = (body: string): Conversation => JSON.parse(body);

export const registerConversationRoutes = (router: Router): void => {
  router.get('/api/conversations', {}, ({ res, app, auth, url }) => {
    const query = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const rows = app.store.conversations.list(auth.user.id);
    const matching = query ? rows.filter((row) => searchableText(parseStored(row.body)).includes(query)) : rows;
    const summaries: ConversationSummary[] = matching.map((row) => row.summary);
    sendJson(res, 200, summaries);
  });

  router.get('/api/conversations/:id', {}, ({ res, app, auth, params }) => {
    const conversation = app.store.conversations.get(auth.user.id, params.id ?? '');
    if (!conversation) throw new ApiError(404, 'not_found', 'That conversation does not exist.');
    sendJson(res, 200, conversation);
  });

  router.put('/api/conversations/:id', {}, async ({ res, app, auth, params, body }) => {
    const parsed = await body(app.store.conversationSchema, { limit: MAX_CONVERSATION_BYTES });
    if (parsed.id !== params.id) {
      throw new ApiError(400, 'invalid_request', 'The conversation id in the body must match the URL.');
    }
    const owner = app.store.conversations.ownerOf(parsed.id);
    if (owner !== null && owner !== auth.user.id) throw new ApiError(404, 'not_found', 'That conversation does not exist.');
    app.store.conversations.upsert(auth.user.id, parsed, JSON.stringify(parsed));
    sendJson(res, 200, app.store.conversations.get(auth.user.id, parsed.id) ?? parsed);
  });

  router.delete('/api/conversations/:id', {}, ({ res, app, auth, params }) => {
    const removed = app.store.conversations.delete(auth.user.id, params.id ?? '');
    if (!removed) throw new ApiError(404, 'not_found', 'That conversation does not exist.');
    sendJson(res, 200, { ok: true });
  });
};
