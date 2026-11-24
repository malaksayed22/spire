/**
 * The block registry: the single place that knows which component renders which block kind.
 * A new MCP data type needs exactly one `registerBlock` call; anything unregistered falls back to GenericBlock.
 */
import { createElement } from 'react';
import type { ComponentType, ReactNode } from 'react';
import type { z } from 'zod';

import type { UnknownBlock } from '@/domain/types';

export type BlockComponentProps<Block extends UnknownBlock = UnknownBlock> = {
  block: Block;
  sessionId: string;
  messageId: string;
};

export type BlockRegistration<Block extends UnknownBlock = UnknownBlock> = {
  component: ComponentType<BlockComponentProps<Block>>;
  /** Checked when the block arrives (and when a stored conversation is loaded). Omit to accept any payload. */
  schema?: z.ZodType<Block>;
};

type StoredRegistration = {
  component: ComponentType<BlockComponentProps>;
  validate: (block: UnknownBlock) => { ok: true; block: UnknownBlock } | { ok: false };
};

const registry = new Map<string, StoredRegistration>();

export const registerBlock = <Block extends UnknownBlock>(kind: string, registration: BlockRegistration<Block>): void => {
  const { schema, component } = registration;
  registry.set(kind, {
    // Cast: a component for a narrower block type is stored under the widest one. It is only ever
    // rendered with a block that passed this same registration's schema (see parseBlock).
    component: component as ComponentType<BlockComponentProps>,
    validate: (block) => {
      if (!schema) return { ok: true, block };
      const result = schema.safeParse(block);
      return result.success ? { ok: true, block: result.data } : { ok: false };
    },
  });
};

/** The element for a registered kind, or null when nothing is registered for it. */
export const renderRegisteredBlock = (block: UnknownBlock, sessionId: string, messageId: string): ReactNode => {
  const component = registry.get(block.kind)?.component;
  return component ? createElement(component, { block, sessionId, messageId }) : null;
};

export const isRegisteredKind = (kind: string): boolean => registry.has(kind);

export type ParsedBlock = { ok: true; block: UnknownBlock } | { ok: false };

/** Validates a block against its kind's schema. Unregistered kinds pass: the generic renderer handles them. */
export const parseBlock = (block: UnknownBlock): ParsedBlock => registry.get(block.kind)?.validate(block) ?? { ok: true, block };
