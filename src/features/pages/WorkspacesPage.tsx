import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import type { RefObject } from 'react';
import { StyleSheet, View } from 'react-native';

import * as api from '@/api/endpoints';
import { isApiError } from '@/api/errors';
import type { ApiError } from '@/api/errors';
import type { Workspace } from '@/contract/api';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { PageFrame } from './PageFrame';
import { EmptyState, ErrorState, PageSkeleton } from './PageStates';
import { SubHeading } from './SubHeading';
import { TextField } from './TextField';
import type { InputHandle } from './TextField';
import { TimeLabel } from './TimeLabel';
import { useApiResource } from './useApiResource';

const NAME_MAX = 80;
const DESCRIPTION_MAX = 500;
const PROMPT_MAX = 4000;

type FormValues = { name: string; description: string; prompt: string };
type FieldName = keyof FormValues;
type FormErrors = Readonly<Record<FieldName, string | null>>;

const EMPTY_FORM: FormValues = { name: '', description: '', prompt: '' };
const FIELD_ORDER: readonly FieldName[] = ['name', 'description', 'prompt'];

const validate = (values: FormValues): FormErrors => ({
  name:
    values.name.trim().length === 0
      ? 'Enter a name so you can find this workspace later.'
      : values.name.trim().length > NAME_MAX
        ? `Use ${NAME_MAX} characters or fewer for the name.`
        : null,
  description: values.description.length > DESCRIPTION_MAX ? `Use ${DESCRIPTION_MAX} characters or fewer.` : null,
  prompt:
    values.prompt.trim().length === 0
      ? 'Enter the prompt this workspace starts a conversation with.'
      : values.prompt.length > PROMPT_MAX
        ? `Use ${PROMPT_MAX} characters or fewer for the prompt.`
        : null,
});

type WorkspaceFormProps = {
  nameRef: RefObject<InputHandle | null>;
  onCreated: (workspace: Workspace) => void;
};

/** Blur-first validation: a field shows its error after it is left, then updates as the user types. */
const WorkspaceForm = ({ nameRef, onCreated }: WorkspaceFormProps) => {
  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const [touched, setTouched] = useState<ReadonlySet<FieldName>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const descriptionRef = useRef<InputHandle>(null);
  const promptRef = useRef<InputHandle>(null);

  const errors = validate(values);
  const visibleError = (field: FieldName): string | null => (touched.has(field) ? errors[field] : null);
  const inputFor = { name: nameRef, description: descriptionRef, prompt: promptRef } as const;

  const touch = (field: FieldName) => setTouched((current) => new Set(current).add(field));
  const update = (field: FieldName, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setCreated(null);
  };

  const submit = async () => {
    setTouched(new Set(FIELD_ORDER));
    const firstInvalid = FIELD_ORDER.find((field) => errors[field] !== null);
    if (firstInvalid) {
      inputFor[firstInvalid].current?.focus();
      return;
    }
    setSubmitting(true);
    setFailure(null);
    try {
      const workspace = await api.createWorkspace({
        name: values.name.trim(),
        description: values.description.trim(),
        prompt: values.prompt.trim(),
      });
      onCreated(workspace);
      setValues(EMPTY_FORM);
      setTouched(new Set());
      setCreated(workspace.name);
    } catch (error) {
      if (isApiError(error)) setFailure(error);
      else throw error;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.form} accessibilityRole="form" accessibilityLabel="Create workspace">
      <SubHeading>Create a workspace</SubHeading>
      <TextField
        ref={nameRef}
        label="Name"
        required
        value={values.name}
        maxLength={NAME_MAX + 20}
        onChangeText={(text) => update('name', text)}
        onBlur={() => touch('name')}
        error={visibleError('name')}
      />
      <TextField
        ref={descriptionRef}
        label="Description"
        hint="What this workspace is for."
        multiline
        value={values.description}
        onChangeText={(text) => update('description', text)}
        onBlur={() => touch('description')}
        error={visibleError('description')}
      />
      <TextField
        ref={promptRef}
        label="Prompt"
        required
        mono
        hint="Pinned to the workspace. Opening the workspace sends it as the first message."
        multiline
        value={values.prompt}
        onChangeText={(text) => update('prompt', text)}
        onBlur={() => touch('prompt')}
        error={visibleError('prompt')}
      />
      {failure ? (
        <View accessibilityRole="alert" style={styles.formError}>
          <AppText tone="danger">{failure.message} Check the details and try again.</AppText>
          <AppText variant="monoSmall" tone="muted" selectable>
            {failure.correlationId}
          </AppText>
        </View>
      ) : null}
      {created ? (
        <AppText tone="success" accessibilityRole="alert">
          {`Created workspace "${created}".`}
        </AppText>
      ) : null}
      <View style={styles.formActions}>
        <Button
          label={submitting ? 'Creating workspace' : 'Create workspace'}
          variant="primary"
          disabled={submitting}
          onPress={() => void submit()}
        />
      </View>
    </View>
  );
};

type WorkspaceCardProps = {
  workspace: Workspace;
  onOpen: (workspace: Workspace) => void;
  onDeleted: (workspace: Workspace) => void;
};

const WorkspaceCard = ({ workspace, onOpen, onDeleted }: WorkspaceCardProps) => {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);

  const remove = async () => {
    setDeleting(true);
    setFailure(null);
    try {
      await api.deleteWorkspace(workspace.id);
      onDeleted(workspace);
    } catch (error) {
      if (isApiError(error)) setFailure(error);
      else throw error;
      setDeleting(false);
    }
  };

  return (
    <View style={styles.card} accessibilityLabel={`Workspace ${workspace.name}`}>
      <View style={styles.cardHead}>
        <SubHeading level={3}>{workspace.name}</SubHeading>
        <TimeLabel iso={workspace.createdAt} prefix="Created" />
      </View>
      {workspace.description.length > 0 ? <AppText tone="muted">{workspace.description}</AppText> : null}
      <View style={styles.prompt}>
        <AppText variant="caption" tone="muted">
          Pinned prompt
        </AppText>
        <AppText variant="mono" selectable>
          {workspace.prompt}
        </AppText>
      </View>
      {confirming ? (
        <View style={styles.confirm} accessibilityRole="alert">
          <AppText>{`Delete the workspace "${workspace.name}"? This removes it and its pinned prompt. Conversations already started from it stay.`}</AppText>
          {failure ? (
            <AppText tone="danger">
              {failure.message}{' '}
              <AppText variant="monoSmall" tone="muted">
                {failure.correlationId}
              </AppText>
            </AppText>
          ) : null}
          <View style={styles.cardActions}>
            <Button
              label={deleting ? 'Deleting workspace' : `Delete workspace "${workspace.name}"`}
              variant="danger"
              disabled={deleting}
              onPress={() => void remove()}
            />
            <Button label="Keep workspace" disabled={deleting} onPress={() => setConfirming(false)} />
          </View>
        </View>
      ) : (
        <View style={styles.cardActions}>
          <Button label="Open" icon="play" variant="primary" onPress={() => onOpen(workspace)} />
          <Button label="Delete" icon="trash-2" onPress={() => setConfirming(true)} />
        </View>
      )}
    </View>
  );
};

export const WorkspacesPage = () => {
  const router = useRouter();
  const { submitPrompt } = useSpireActions();
  const { state, retry, replace } = useApiResource(api.listWorkspaces);
  const nameRef = useRef<InputHandle>(null);

  const open = (workspace: Workspace) => {
    const sessionId = submitPrompt({ sessionId: null, text: workspace.prompt, attachments: [], invoke: null });
    if (sessionId) router.push(`/session/${sessionId}`);
  };

  return (
    <PageFrame
      title="Workspaces"
      description="Saved starting points for work you repeat. Open one to start a new conversation with its pinned prompt."
    >
      {state.status === 'loading' ? <PageSkeleton shape="cards" label="Loading workspaces" /> : null}
      {state.status === 'error' ? <ErrorState error={state.error} what="Workspaces" onRetry={retry} /> : null}
      {state.status === 'ready' && state.data.length === 0 ? (
        <EmptyState
          icon="layers"
          title="No workspaces yet"
          body="A workspace pins a prompt you use often, so you can start that conversation in one click. Create your first one below."
          action={{ label: 'Create a workspace', onPress: () => nameRef.current?.focus() }}
        />
      ) : null}
      {state.status === 'ready' && state.data.length > 0 ? (
        <View style={styles.grid}>
          {state.data.map((workspace) => (
            <WorkspaceCard
              key={workspace.id}
              workspace={workspace}
              onOpen={open}
              onDeleted={(removed) => replace((list) => list.filter((item) => item.id !== removed.id))}
            />
          ))}
        </View>
      ) : null}
      <WorkspaceForm nameRef={nameRef} onCreated={(workspace) => replace((list) => [...list, workspace])} />
    </PageFrame>
  );
};

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  card: {
    flexGrow: 1,
    flexBasis: 320,
    maxWidth: '100%',
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  cardHead: { gap: spacing.xs },
  prompt: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  confirm: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.dangerTint,
  },
  form: {
    gap: spacing.lg,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  formError: { gap: spacing.xs },
  formActions: { flexDirection: 'row' },
});
