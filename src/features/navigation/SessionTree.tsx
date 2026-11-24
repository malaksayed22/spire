import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { Session } from '@/domain/types';
import { keyOf } from '@/features/chrome/keyboard';
import { surfaceColor } from '@/features/chrome/surface';
import type { PressKeyEvent } from '@/features/chrome/keyboard';
import { useDomAttributes } from '@/features/chrome/useDomAttributes';
import { useMergedRef } from '@/features/chrome/useMergedRef';
import { useSessions } from '@/state/hooks';
import { useSpireActions, useSpireSelector } from '@/state/SpireProvider';
import { colors, HIT_TARGET, radius, spacing, typography } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';
import { useFocusRing } from '@/ui/useFocusRing';
import { formatSessionTime, groupSessions, matchesQuery } from './groupSessions';
import type { SessionGroup } from './groupSessions';
import { useActiveSessionId } from './useActiveSessionId';

const SEARCH_DEBOUNCE_MS = 250;

type SessionTreeProps = { onNavigate?: () => void };

/** The current time, refreshed every minute, so "Today" and "Yesterday" stay right while the app stays open. */
const useMinuteClock = (): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
};

/** One visible row of the tree, in reading order. */
type TreeEntry =
  | { kind: 'group'; id: string; group: SessionGroup; expanded: boolean; position: number; setSize: number }
  | { kind: 'session'; id: string; session: Session; parentId: string; position: number; setSize: number };

const groupDomId = (groupId: string): string => `session-memory-group-${groupId}`;

const focusNode = (node: unknown): void => {
  if (Platform.OS === 'web' && typeof HTMLElement !== 'undefined' && node instanceof HTMLElement) node.focus();
};

type TreeRowProps = {
  entry: TreeEntry;
  tabbable: boolean;
  active: boolean;
  time: string;
  onFocused: () => void;
  onPress: () => void;
  onKey: (event: PressKeyEvent) => void;
  setNode: (node: unknown) => void;
};

/** A date group (level 1) or a session (level 2). Rows are 44px tall and labels truncate with an ellipsis. */
const TreeRow = ({ entry, tabbable, active, time, onFocused, onPress, onKey, setNode }: TreeRowProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  const isGroup = entry.kind === 'group';
  const title = isGroup ? entry.group.label : entry.session.title;
  const domRef = useDomAttributes({
    title: isGroup ? undefined : title,
    'aria-level': isGroup ? '1' : '2',
    'aria-setsize': String(entry.setSize),
    'aria-posinset': String(entry.position),
    'aria-owns': isGroup && entry.expanded ? groupDomId(entry.group.id) : undefined,
  });
  const setRef = useMergedRef(domRef, setNode);

  return (
    <Pressable
      ref={setRef}
      role="treeitem"
      aria-expanded={isGroup ? entry.expanded : undefined}
      aria-selected={isGroup ? undefined : active}
      accessibilityLabel={isGroup ? `${title}, ${entry.group.sessions.length} ${entry.group.sessions.length === 1 ? 'session' : 'sessions'}` : `${title}, ${time}`}
      tabIndex={tabbable ? 0 : -1}
      onPress={onPress}
      onKeyDown={onKey}
      onFocus={() => {
        focusHandlers.onFocus();
        onFocused();
      }}
      onBlur={focusHandlers.onBlur}
      style={({ pressed, hovered }) => [
        isGroup ? styles.groupRow : styles.sessionRow,
        { backgroundColor: surfaceColor({ pressed, hovered, focused: ringStyle !== undefined }, active) },
        ringStyle,
      ]}
    >
      {isGroup ? (
        <>
          <Icon name={entry.expanded ? 'chevron-down' : 'chevron-right'} size={16} />
          <AppText variant="label" tone="muted" numberOfLines={1} style={styles.rowTitle}>
            {title}
          </AppText>
          <AppText variant="monoSmall" tone="muted">
            {entry.group.sessions.length}
          </AppText>
        </>
      ) : (
        <>
          <Icon name="message-circle" size={16} color={active ? 'text' : 'textMuted'} />
          <AppText variant="label" tone={active ? 'default' : 'muted'} numberOfLines={1} style={styles.rowTitle}>
            {title}
          </AppText>
          <AppText variant="monoSmall" tone="muted">
            {time}
          </AppText>
        </>
      )}
    </Pressable>
  );
};

/**
 * Searchable, hierarchical memory of past conversations, as a real ARIA tree: date groups (Today, Yesterday, Earlier)
 * hold sessions. One row is tabbable at a time (roving tabindex); arrow keys move, Right and Left expand and collapse
 * or step between levels, Home and End jump, Enter or Space (turned into a press by the Pressable) opens a session or toggles a group.
 */
export const SessionTree = ({ onNavigate }: SessionTreeProps) => {
  const router = useRouter();
  const sessions = useSessions();
  const activeSessionId = useActiveSessionId();
  const { searchConversations, updatePrefs } = useSpireActions();
  const searchResults = useSpireSelector((state) => state.searchResults);
  const collapsedGroups = useSpireSelector((state) => state.prefs.collapsedGroups);
  const [query, setQuery] = useState('');
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const searchRing = useFocusRing();
  const nodes = useRef(new Map<string, unknown>());
  const now = useMinuteClock();
  const trimmed = query.trim();

  // Search runs on the server. Until its answer for the current text arrives, filter locally so typing never feels stuck.
  useEffect(() => {
    const timer = setTimeout(() => void searchConversations(trimmed), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [trimmed, searchConversations]);

  const groups = useMemo(() => {
    const answered = searchResults !== null && searchResults.query === trimmed ? new Set(searchResults.ids) : null;
    const matching = sessions.filter((session) => (answered ? answered.has(session.id) : matchesQuery(session, query)));
    return groupSessions(matching, now);
  }, [sessions, query, trimmed, searchResults, now]);

  const collapsed = useMemo(() => new Set(collapsedGroups), [collapsedGroups]);

  const toggleGroup = (id: string) =>
    updatePrefs({
      collapsedGroups: collapsed.has(id) ? collapsedGroups.filter((group) => group !== id) : [...collapsedGroups, id],
    });

  const open = (sessionId: string) => {
    router.push(`/session/${sessionId}`);
    onNavigate?.();
  };

  const entries = useMemo<readonly TreeEntry[]>(
    () =>
      groups.flatMap((group, groupIndex): TreeEntry[] => {
        const expanded = !collapsed.has(group.id);
        const id = `group:${group.id}`;
        const head: TreeEntry = { kind: 'group', id, group, expanded, position: groupIndex + 1, setSize: groups.length };
        if (!expanded) return [head];
        return [
          head,
          ...group.sessions.map(
            (session, index): TreeEntry => ({
              kind: 'session',
              id: `session:${session.id}`,
              session,
              parentId: id,
              position: index + 1,
              setSize: group.sessions.length,
            }),
          ),
        ];
      }),
    [groups, collapsed],
  );

  // Exactly one row is in the tab order: the one last focused, else the open session, else the first row.
  const activeEntryId = activeSessionId ? `session:${activeSessionId}` : null;
  const tabbableId =
    entries.find((entry) => entry.id === focusedId)?.id ??
    entries.find((entry) => entry.id === activeEntryId)?.id ??
    entries[0]?.id ??
    null;

  const focusEntry = (index: number): void => {
    const target = entries[Math.min(Math.max(index, 0), entries.length - 1)];
    if (!target) return;
    setFocusedId(target.id);
    focusNode(nodes.current.get(target.id));
  };

  const activate = (entry: TreeEntry): void => {
    if (entry.kind === 'group') toggleGroup(entry.group.id);
    else open(entry.session.id);
  };

  const onKey = (entry: TreeEntry, index: number) => (event: PressKeyEvent) => {
    const key = keyOf(event);
    const handled = (): void => event.preventDefault();
    switch (key) {
      case 'ArrowDown':
        handled();
        focusEntry(index + 1);
        break;
      case 'ArrowUp':
        handled();
        focusEntry(index - 1);
        break;
      case 'Home':
        handled();
        focusEntry(0);
        break;
      case 'End':
        handled();
        focusEntry(entries.length - 1);
        break;
      case 'ArrowRight':
        if (entry.kind !== 'group') break;
        handled();
        if (!entry.expanded) toggleGroup(entry.group.id);
        else focusEntry(index + 1);
        break;
      case 'ArrowLeft':
        if (entry.kind === 'group') {
          if (!entry.expanded) break;
          handled();
          toggleGroup(entry.group.id);
        } else {
          handled();
          focusEntry(entries.findIndex((candidate) => candidate.id === entry.parentId));
        }
        break;
      default:
        break;
    }
  };

  const setNode = (id: string) => (node: unknown) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  };

  const renderRow = (entry: TreeEntry) => {
    const index = entries.indexOf(entry);
    return (
      <TreeRow
        key={entry.id}
        entry={entry}
        tabbable={entry.id === tabbableId}
        active={entry.kind === 'session' && entry.session.id === activeSessionId}
        time={entry.kind === 'session' ? formatSessionTime(entry.session.updatedAt, now) : ''}
        onFocused={() => setFocusedId(entry.id)}
        onPress={() => {
          setFocusedId(entry.id);
          activate(entry);
        }}
        onKey={onKey(entry, index)}
        setNode={setNode(entry.id)}
      />
    );
  };

  return (
    <View style={styles.root}>
      <AppText variant="heading" accessibilityRole="header">
        Session Memory
      </AppText>

      <View style={[styles.search, searchRing.ringStyle]}>
        <Icon name="search" size={16} />
        <TextInput
          accessibilityLabel="Search sessions"
          placeholder="Search sessions"
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          onFocus={searchRing.focusHandlers.onFocus}
          onBlur={searchRing.focusHandlers.onBlur}
          onKeyPress={(event) => {
            if (event.nativeEvent.key === 'ArrowDown' && entries.length > 0) {
              event.preventDefault();
              focusEntry(entries.findIndex((entry) => entry.id === tabbableId));
            }
          }}
          style={styles.searchInput}
        />
      </View>

      {groups.length === 0 ? (
        <View style={styles.empty}>
          <AppText variant="caption" tone="muted">
            {query.length > 0 ? `No sessions match "${query}".` : 'Past conversations will appear here.'}
          </AppText>
          {query.length > 0 ? <ClearSearch onPress={() => setQuery('')} /> : null}
        </View>
      ) : (
        <View role="tree" accessibilityLabel="Session Memory" aria-orientation="vertical" style={styles.tree}>
          {groups.map((group) => {
            const head = entries.find((entry) => entry.kind === 'group' && entry.group.id === group.id);
            const children = entries.filter((entry) => entry.kind === 'session' && entry.parentId === `group:${group.id}`);
            return (
              <View key={group.id}>
                {head ? renderRow(head) : null}
                {children.length > 0 ? (
                  <View role="group" nativeID={groupDomId(group.id)} accessibilityLabel={group.label}>
                    {children.map(renderRow)}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

const ClearSearch = ({ onPress }: { onPress: () => void }) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  return (
    <Pressable
      role="button"
      accessibilityLabel="Clear search"
      onPress={onPress}
      {...focusHandlers}
      style={({ hovered, pressed }) => [
        styles.clear,
        { backgroundColor: surfaceColor({ pressed, hovered }) },
        ringStyle,
      ]}
    >
      <AppText variant="label">Clear search</AppText>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: HIT_TARGET + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    backgroundColor: colors.background,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    minHeight: HIT_TARGET,
    color: colors.text,
    ...typography.label,
    outlineWidth: 0,
  },
  tree: { gap: spacing.xs },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: HIT_TARGET,
    paddingLeft: spacing.xl,
    paddingRight: spacing.sm,
    borderRadius: radius.md,
  },
  rowTitle: { flex: 1, minWidth: 0 },
  empty: { gap: spacing.sm, paddingVertical: spacing.sm },
  clear: {
    minHeight: HIT_TARGET,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
});
