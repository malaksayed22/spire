import type { Block } from '@/domain/types';
import { BlockErrorBoundary } from './BlockErrorBoundary';
import { GenericBlock } from './GenericBlock';
import { renderRegisteredBlock } from './registry';

type BlockViewProps = {
  block: Block;
  sessionId: string;
  messageId: string;
};

/** Renders one block through the registry. Unknown kinds use GenericBlock; a throwing block shows a failure card. */
export const BlockView = ({ block, sessionId, messageId }: BlockViewProps) => (
  <BlockErrorBoundary kind={block.kind}>
    {renderRegisteredBlock(block, sessionId, messageId) ?? (
      <GenericBlock block={block} sessionId={sessionId} messageId={messageId} />
    )}
  </BlockErrorBoundary>
);
