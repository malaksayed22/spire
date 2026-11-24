import type { Session } from '@/domain/types';

const DAY_MS = 24 * 60 * 60 * 1000;

export type SessionGroupId = 'today' | 'yesterday' | 'earlier';

export type SessionGroup = {
  id: SessionGroupId;
  label: string;
  sessions: readonly Session[];
};

const startOfDay = (at: number): number => {
  const date = new Date(at);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

const bucketFor = (updatedAt: number, now: number): SessionGroupId => {
  const daysAgo = Math.round((startOfDay(now) - startOfDay(updatedAt)) / DAY_MS);
  if (daysAgo <= 0) return 'today';
  if (daysAgo === 1) return 'yesterday';
  return 'earlier';
};

const labels = {
  today: 'Today',
  yesterday: 'Yesterday',
  earlier: 'Earlier',
} as const satisfies Record<SessionGroupId, string>;

const order: readonly SessionGroupId[] = ['today', 'yesterday', 'earlier'];

/** Groups sessions (already sorted newest first) into the hierarchy shown in the session memory tree. */
export const groupSessions = (sessions: readonly Session[], now: number): readonly SessionGroup[] =>
  order
    .map((id) => ({
      id,
      label: labels[id],
      sessions: sessions.filter((session) => bucketFor(session.updatedAt, now) === id),
    }))
    .filter((group) => group.sessions.length > 0);

export const formatSessionTime = (updatedAt: number, now: number): string => {
  const date = new Date(updatedAt);
  if (bucketFor(updatedAt, now) === 'today') {
    return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
};

export const matchesQuery = (session: Session, query: string): boolean => {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return true;
  return (
    session.title.toLowerCase().includes(needle) ||
    session.messages.some((message) => message.role === 'user' && message.text.toLowerCase().includes(needle))
  );
};
