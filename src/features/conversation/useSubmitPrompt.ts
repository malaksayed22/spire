import { useRouter } from 'expo-router';

import type { AgentRunRequest } from '@/contract/api';
import type { Attachment } from '@/domain/types';
import { useSpireActions } from '@/state/SpireProvider';

type PromptOptions = {
  attachments?: readonly Attachment[];
  invoke?: AgentRunRequest['invoke'];
};

/** Sends a prompt into a session. The first prompt of a new conversation moves the route onto its new session. */
export const useSubmitPrompt = (sessionId: string | null) => {
  const router = useRouter();
  const { submitPrompt } = useSpireActions();

  return (text: string, { attachments = [], invoke = null }: PromptOptions = {}): void => {
    const startedId = submitPrompt({ sessionId, text, attachments, invoke });
    if (startedId && startedId !== sessionId) router.replace(`/session/${startedId}`);
  };
};
