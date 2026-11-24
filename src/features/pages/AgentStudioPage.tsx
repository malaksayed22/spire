import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import * as api from '@/api/endpoints';
import type { CommandEntry, ToolDescriptor } from '@/contract/api';
import { isRegisteredKind } from '@/features/blocks/registry';
import { useCommands } from '@/state/hooks';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { PageFrame } from './PageFrame';
import { PageTable } from './PageTable';
import type { PageTableColumn } from './PageTable';
import { EmptyState, ErrorState, PageSkeleton } from './PageStates';
import { SubHeading } from './SubHeading';
import { TitledView } from './TitledView';
import { useApiResource } from './useApiResource';

/** Kinds the client ships a renderer for. The registry has no listing call, so each candidate is probed with `isRegisteredKind`. */
const SHIPPED_KINDS: readonly string[] = [
  'text',
  'table',
  'chart',
  'disambiguation',
  'approval',
  'failure',
  'purchase_order',
  'form',
  'facility_booking',
];

const unique = (values: readonly string[]): readonly string[] => [...new Set(values)];

type KindListProps = { kinds: readonly string[]; empty: string };

const KindList = ({ kinds, empty }: KindListProps) =>
  kinds.length === 0 ? (
    <AppText tone="muted">{empty}</AppText>
  ) : (
    <View style={styles.kinds}>
      {kinds.map((kind) => (
        <Badge key={kind} label={kind} mono />
      ))}
    </View>
  );

const RenderersPanel = ({ tools }: { tools: readonly ToolDescriptor[] }) => {
  const declared = [...unique(tools.flatMap((tool) => tool.renders))].sort();
  const registered = [...unique([...SHIPPED_KINDS, ...declared])].filter(isRegisteredKind).sort();
  const generic = declared.filter((kind) => !isRegisteredKind(kind));

  return (
    <View style={styles.panel} accessibilityLabel="Renderers">
      <SubHeading>Renderers</SubHeading>
      <AppText tone="muted">
        Results arrive as typed blocks. Each kind below is drawn by its own component; a kind the client does not know is drawn by
        the generic renderer, so a new tool never breaks the page.
      </AppText>
      <View style={styles.panelGroup}>
        <AppText variant="label">{`Registered in this client (${registered.length})`}</AppText>
        <KindList kinds={registered} empty="No block renderers are registered." />
      </View>
      <View style={styles.panelGroup}>
        <AppText variant="label">{`Declared by tools (${declared.length})`}</AppText>
        <KindList kinds={declared} empty="No tool declares a block kind." />
      </View>
      <View style={styles.panelGroup}>
        <AppText variant="label">{`Using the generic renderer (${generic.length})`}</AppText>
        <KindList kinds={generic} empty="Every declared kind has its own renderer." />
      </View>
    </View>
  );
};

type TryProps = {
  tool: ToolDescriptor;
  command: CommandEntry | undefined;
  onTry: (tool: ToolDescriptor, command: CommandEntry) => void;
};

const TryButton = ({ tool, command, onTry }: TryProps) =>
  command ? (
    <Button label="Try" icon="play" onPress={() => onTry(tool, command)} />
  ) : (
    <TitledView title={`${tool.label} has no slash command, so there is nothing to start from.`}>
      <Button label="Try" icon="play" disabled onPress={() => undefined} />
    </TitledView>
  );

export const AgentStudioPage = () => {
  const router = useRouter();
  const { submitPrompt } = useSpireActions();
  const commands = useCommands();
  const { state, retry } = useApiResource(api.listTools);

  const tryTool = (tool: ToolDescriptor, command: CommandEntry) => {
    const sessionId = submitPrompt({
      sessionId: null,
      text: command.template,
      attachments: [],
      invoke: { commandId: command.id, toolId: tool.id },
    });
    if (sessionId) router.push(`/session/${sessionId}`);
  };

  const columns: readonly PageTableColumn<ToolDescriptor>[] = [
    {
      key: 'tool',
      header: 'Tool',
      width: 180,
      render: (tool) => (
        <>
          <AppText variant="label">{tool.label}</AppText>
          <AppText variant="monoSmall" tone="muted">
            {tool.id}
          </AppText>
        </>
      ),
    },
    { key: 'system', header: 'System', width: 130, render: (tool) => <AppText>{tool.system}</AppText> },
    {
      key: 'access',
      header: 'Access',
      width: 120,
      render: (tool) => (
        <View style={styles.badgeRow}>
          {tool.access.map((access) => (
            <Badge key={access} label={access} tone={access === 'write' ? 'running' : 'neutral'} />
          ))}
        </View>
      ),
    },
    {
      key: 'renders',
      header: 'Block kinds rendered',
      width: 220,
      render: (tool) => (
        <View style={styles.badgeRow}>
          {tool.renders.map((kind) => (
            <Badge key={kind} label={kind} mono />
          ))}
        </View>
      ),
    },
    {
      key: 'try',
      header: 'Playground',
      width: 100,
      render: (tool) => (
        <TryButton tool={tool} command={commands.find((command) => command.id === tool.commandId)} onTry={tryTool} />
      ),
    },
  ];

  return (
    <PageFrame
      title="Agent Studio"
      description="The tools the agent can call for your role, what each can do to a system of record, and how its results are drawn. Try a tool to start a conversation that is forced through it."
    >
      {state.status === 'loading' ? <PageSkeleton shape="table" label="Loading tools" /> : null}
      {state.status === 'error' ? <ErrorState error={state.error} what="Tools" onRetry={retry} /> : null}
      {state.status === 'ready' && state.data.length === 0 ? (
        <EmptyState
          icon="cpu"
          title="No tools are connected"
          body="The agent has no tools to call, so every answer would be text only. Ask an administrator to connect an MCP server, then reload."
          action={{ label: 'Reload tools', onPress: retry }}
        />
      ) : null}
      {state.status === 'ready' && state.data.length > 0 ? (
        <>
          <PageTable label="Agent tools" columns={columns} rows={state.data} rowKey={(tool) => tool.id} />
          <RenderersPanel tools={state.data} />
        </>
      ) : null}
    </PageFrame>
  );
};

const styles = StyleSheet.create({
  panel: {
    gap: spacing.lg,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  panelGroup: { gap: spacing.sm },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
