import type { CommandEntry } from '@/contract/api';

/** The text the user types to reach a command, e.g. `/invoices`. */
export const commandToken = (command: CommandEntry): string => `/${command.id.replace(/^\//, '')}`;

/** What a pinned command sends: it forces the tool and skips intent routing. */
export const toInvoke = (command: CommandEntry): { commandId: string; toolId: CommandEntry['toolId'] } => ({
  commandId: command.id,
  toolId: command.toolId,
});
