import { fetch as streamingFetch } from 'expo/fetch';

import type { AgentRunRequest, StreamEvent } from '@/contract/api';
import { parseStreamLine } from '@/contract/schemas';

import { authHeaders, errorFromResponse, notifyUnauthorized } from './client';
import { apiUrl } from './config';
import { newClientCorrelationId } from './errors';

type ErrorEvent = Extract<StreamEvent, { type: 'error' }>;

const RETRY_ADVICE = 'Try again in a moment. If it keeps happening, quote the reference to support.';

const clientError = (code: string, message: string, advice: string, retryable: boolean): ErrorEvent => ({
  type: 'error',
  code,
  message,
  step: null,
  advice,
  correlationId: newClientCorrelationId(),
  retryable,
  ts: new Date().toISOString(),
});

const connectionLost = (): ErrorEvent =>
  clientError(
    'connection_lost',
    'The connection to the server was lost before the answer finished.',
    'Check your connection and retry. Nothing was changed unless you approved an action.',
    true,
  );

const invalidPayload = (): ErrorEvent =>
  clientError(
    'invalid_payload',
    'The server sent a message this app could not understand.',
    'Retry the request. If it keeps happening, quote the reference to support.',
    true,
  );

/**
 * Splits a byte stream into NDJSON lines as they arrive. A line is complete at "\n";
 * a trailing partial line stays buffered until more bytes (or the end of the stream) arrive.
 */
export const createLineSplitter = () => {
  const decoder = new TextDecoder();
  let buffer = '';

  const take = (): string[] => {
    const lines: string[] = [];
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line.length > 0) lines.push(line);
      newline = buffer.indexOf('\n');
    }
    return lines;
  };

  return {
    push: (chunk: Uint8Array): string[] => {
      buffer += decoder.decode(chunk, { stream: true });
      return take();
    },
    /** Call once at the end of the stream: returns the final line when the server omitted the last "\n". */
    end: (): string[] => {
      buffer += decoder.decode();
      const rest = buffer.trim();
      buffer = '';
      return rest.length > 0 ? [rest] : [];
    },
  };
};

const isAbort = (signal: AbortSignal | undefined): boolean => signal?.aborted === true;

/**
 * Runs the agent and yields each stream event the moment its line is complete, so the UI can update
 * before the stream ends. Every failure (HTTP error, bad line, dropped connection) becomes a synthesized
 * `error` event; the generator itself never throws. Aborting the signal ends the stream silently.
 */
export async function* streamAgentRun(request: AgentRunRequest, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
  let response: Awaited<ReturnType<typeof streamingFetch>>;
  try {
    response = await streamingFetch(apiUrl('/agent/run'), {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson', ...authHeaders() },
      body: JSON.stringify(request),
    });
  } catch {
    if (!isAbort(signal)) yield connectionLost();
    return;
  }

  if (!response.ok) {
    if (response.status === 401) notifyUnauthorized();
    const failure = await errorFromResponse(response);
    yield {
      type: 'error',
      code: failure.code,
      message: failure.message,
      step: null,
      advice: RETRY_ADVICE,
      correlationId: failure.correlationId,
      retryable: response.status >= 500,
      ts: new Date().toISOString(),
    };
    return;
  }

  const splitter = createLineSplitter();
  let finished = false;

  const handleLine = (line: string): { event: StreamEvent; stop: boolean } => {
    const parsed = parseStreamLine(line);
    if (!parsed.ok) return { event: invalidPayload(), stop: true };
    if (parsed.event.type === 'run.finished' || parsed.event.type === 'error') finished = true;
    return { event: parsed.event, stop: false };
  };

  try {
    const reader = response.body?.getReader();
    if (!reader) {
      // No streaming body on this platform: read it whole, then replay line by line.
      const text = await response.text();
      for (const line of splitter.push(new TextEncoder().encode(text)).concat(splitter.end())) {
        const { event, stop } = handleLine(line);
        yield event;
        if (stop) return;
      }
    } else {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of splitter.push(value)) {
          const { event, stop } = handleLine(line);
          yield event;
          if (stop) {
            await reader.cancel().catch(() => undefined);
            return;
          }
        }
      }
      for (const line of splitter.end()) {
        const { event, stop } = handleLine(line);
        yield event;
        if (stop) return;
      }
    }
  } catch {
    if (!isAbort(signal)) yield connectionLost();
    return;
  }

  if (!finished && !isAbort(signal)) yield connectionLost();
}
