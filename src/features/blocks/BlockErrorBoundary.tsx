import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

import { newClientCorrelationId } from '@/api/errors';
import { FailureCard } from './FailureCard';

type BlockErrorBoundaryProps = { kind: string; children: ReactNode };
type BlockErrorBoundaryState = { correlationId: string | null };

/** A block that throws while rendering becomes a failure card with a reference; the rest of the answer survives. */
export class BlockErrorBoundary extends Component<BlockErrorBoundaryProps, BlockErrorBoundaryState> {
  override state: BlockErrorBoundaryState = { correlationId: null };

  static getDerivedStateFromError(): BlockErrorBoundaryState {
    return { correlationId: newClientCorrelationId() };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Details go to the console for developers; they are never rendered.
    console.warn(`[spire] block "${this.props.kind}" failed to render`, this.state.correlationId, error.message, info.componentStack);
  }

  override render() {
    if (this.state.correlationId === null) return this.props.children;
    return (
      <FailureCard
        block={{
          id: `render-failure-${this.state.correlationId}`,
          kind: 'failure',
          title: 'This part of the answer could not be shown',
          detail: 'The rest of the answer is unaffected.',
          step: null,
          advice: 'Reload the conversation, or ask again.',
          correlationId: this.state.correlationId,
          retry: null,
        }}
        onRetry={() => undefined}
      />
    );
  }
}
