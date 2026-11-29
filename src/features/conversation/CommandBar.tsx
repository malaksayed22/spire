import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import type { TextInputKeyPressEvent } from 'react-native';

import { createId, formatFileSize } from '@/domain/format';
import type { AgentRunRequest, CommandEntry } from '@/contract/api';
import type { Attachment } from '@/domain/types';
import { useShell } from '@/features/shell/ShellProvider';
import { useCommands, useSessionInfo } from '@/state/hooks';
import { colors, HIT_TARGET, radius, spacing, typography } from '@/theme/tokens';
import { useTouchTargets } from '@/theme/useLayoutMode';
import { AppText } from '@/ui/AppText';
import { DisabledWithReason } from '@/ui/DisabledWithReason';
import { Icon } from '@/ui/Icon';
import { IconButton } from '@/ui/IconButton';
import { RING_STYLE } from '@/ui/useFocusRing';
import { surfaceFor, useInteraction } from '@/ui/useInteraction';
import type { SurfaceSteps } from '@/ui/useInteraction';
import { webProps } from '@/ui/webProps';
import { canPickFiles, pickFiles, useFileDrop } from './fileSupport';
import type { PickedFile } from './fileSupport';
import { commandToken, toInvoke } from './commands';
import { PALETTE_LIST_ID, paletteOptionId, SlashPalette } from './SlashPalette';
import { useDictation } from './speech';

export type CommandBarSubmission = {
  text: string;
  attachments: readonly Attachment[];
  /** Set when a slash command was picked: the run skips intent routing and invokes this tool. */
  invoke: AgentRunRequest['invoke'];
};

type CommandBarVariant = 'hero' | 'docked';

type CommandBarProps = {
  /** Hero is the large centred card of a new conversation. Docked sits at the bottom of an ongoing one. */
  variant: CommandBarVariant;
  disabled: boolean;
  placeholder: string;
  /** Why the bar is disabled, shown as the Send button's tooltip. */
  disabledReason?: string;
  onSubmit: (submission: CommandBarSubmission) => void;
};

const inputMinHeight = { hero: 104, docked: 68 } as const satisfies Record<CommandBarVariant, number>;
const MAX_INPUT_HEIGHT = 200;
const PALETTE_PATTERN = /^\/\S*$/;
const SHOW_IDENTITY_MIN_WIDTH = 560;
const ACTION_SIZE = HIT_TARGET;
/** Room the mic and send buttons take at the right of the field. */
const ACTIONS_WIDTH = ACTION_SIZE * 2 + spacing.xs + spacing.md * 2;

const hasShiftKey = (event: unknown): boolean =>
  typeof event === 'object' && event !== null && 'shiftKey' in event && event.shiftKey === true;

const toAttachments = (files: readonly PickedFile[]): readonly Attachment[] =>
  files.map((file) => ({ id: createId('att'), name: file.name, sizeBytes: file.sizeBytes }));

type SendButtonProps = { disabled: boolean; reason: string; onPress: () => void };

const sendSteps: SurfaceSteps = {
  rest: colors.accent,
  hover: colors.accentHover,
  focus: colors.accentFocus,
  pressed: colors.accentPressed,
};

/** Send is accent-coloured (it commits the prompt). While disabled it stays focusable and says why on hover and focus. */
const SendButton = ({ disabled, reason, onPress }: SendButtonProps) => {
  const { hovered, focused, ringStyle, handlers } = useInteraction();

  if (disabled) {
    return (
      <DisabledWithReason
        label="Send message"
        reason={reason}
        align="end"
        style={[styles.send, { backgroundColor: colors.interactive }]}
      >
        <Icon name="arrow-up" size={20} color="textMuted" />
      </DisabledWithReason>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Send message"
      onPress={onPress}
      {...handlers}
      style={({ pressed }) => [
        styles.send,
        {
          backgroundColor: surfaceFor(sendSteps, { hovered, focused, pressed }),
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
        ringStyle,
      ]}
    >
      <Icon name="arrow-up" size={20} color="onAccent" />
    </Pressable>
  );
};

type TokenProps = { icon: 'paperclip' | 'terminal'; label: string; detail?: string; mono?: boolean; removeLabel: string; onRemove: () => void };

/** A removable chip: a pinned command or an attached file. Its remove control is a separate, named button. */
const Token = ({ icon, label, detail, mono = false, removeLabel, onRemove }: TokenProps) => {
  const size = useTouchTargets() ? HIT_TARGET : 36;
  return (
    <View style={[styles.token, { minHeight: size }]}>
      <Icon name={icon} size={14} />
      <AppText variant={mono ? 'monoSmall' : 'caption'} numberOfLines={1} style={styles.tokenName}>
        {label}
      </AppText>
      {detail ? (
        <AppText variant="monoSmall" tone="muted">
          {detail}
        </AppText>
      ) : null}
      <RemoveButton label={removeLabel} size={size} onPress={onRemove} />
    </View>
  );
};

const removeSteps: SurfaceSteps = { rest: 'transparent', hover: colors.hover, focus: colors.focusSurface, pressed: colors.focusSurface };

const RemoveButton = ({ label, size, onPress }: { label: string; size: number; onPress: () => void }) => {
  const { hovered, focused, ringStyle, handlers } = useInteraction();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      {...handlers}
      style={({ pressed }) => [
        styles.remove,
        { width: size, height: size, backgroundColor: surfaceFor(removeSteps, { hovered, focused, pressed }) },
        ringStyle,
      ]}
    >
      <Icon name="x" size={14} />
    </Pressable>
  );
};

// The field is lighter than the page behind it, lighter under the pointer, and lighter again while focused.
const fieldSteps: SurfaceSteps = { rest: colors.raised, hover: colors.interactive, focus: colors.hover, pressed: colors.hover };

/**
 * The persistent command bar: multi-line input with the microphone and Send inside it, file drag-and-drop (web),
 * and a `/` palette that forces a specific tool instead of relying on intent matching.
 */
export const CommandBar = ({ variant, disabled, placeholder, disabledReason, onSubmit }: CommandBarProps) => {
  const persona = useSessionInfo();
  const commands = useCommands();
  const { paletteRequest } = useShell();
  const { width } = useWindowDimensions();
  const minHeight = inputMinHeight[variant];
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<readonly Attachment[]>([]);
  const [pinned, setPinned] = useState<CommandEntry | null>(null);
  const [highlighted, setHighlighted] = useState(0);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [inputHeight, setInputHeight] = useState<number>(minHeight);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const dictationBase = useRef('');

  const addFiles = (files: readonly PickedFile[]) => {
    if (disabled || files.length === 0) return;
    setAttachments((current) => [...current, ...toAttachments(files)]);
  };
  const { isDragging } = useFileDrop(addFiles);

  const dictation = useDictation((heard) => setText(`${dictationBase.current}${heard}`));

  const paletteQuery = !pinned && PALETTE_PATTERN.test(text) ? text.toLowerCase() : null;
  const matches = useMemo(
    () =>
      paletteQuery === null
        ? []
        : commands.filter(
            (command) =>
              commandToken(command).startsWith(paletteQuery) || command.label.toLowerCase().includes(paletteQuery.slice(1)),
          ),
    [paletteQuery, commands],
  );
  const paletteOpen = paletteQuery !== null;
  const hasContent = text.trim().length > 0 || pinned !== null;
  const canSubmit = !disabled && !paletteOpen && hasContent;
  const showIdentity = width >= SHOW_IDENTITY_MIN_WIDTH;
  const toolsInline = variant === 'docked' && width >= SHOW_IDENTITY_MIN_WIDTH;
  const hero = variant === 'hero';

  const sendReason = disabled
    ? (disabledReason ?? 'Sending is paused until the decision above is made')
    : paletteOpen
      ? 'Pick a command from the list first'
      : 'Type a message to send';

  // The top bar asks for the palette by bumping a counter. React to changes, not to the value the page opened with.
  const [seenPaletteRequest, setSeenPaletteRequest] = useState(paletteRequest);
  const focusedPaletteRequest = useRef(paletteRequest);
  const paletteRequested = paletteRequest !== seenPaletteRequest;
  if (paletteRequested) {
    setSeenPaletteRequest(paletteRequest);
    if (!disabled && !pinned) {
      setText('/');
      setHighlighted(0);
    }
  }
  useEffect(() => {
    if (paletteRequest === focusedPaletteRequest.current) return;
    focusedPaletteRequest.current = paletteRequest;
    if (disabled || pinned) return;
    input.current?.focus();
  }, [paletteRequest, disabled, pinned]);

  // On the web the textarea reports its scroll height, which never shrinks by itself: collapse it, read the
  // height the text needs, and grow up to the maximum (then it scrolls). Native uses onContentSizeChange below.
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const element = input.current as unknown as HTMLElement | null;
    if (!element || typeof element.scrollHeight !== 'number') return;
    const previous = element.style.height;
    element.style.height = 'auto';
    const needed = element.scrollHeight + 2;
    element.style.height = previous;
    setInputHeight(Math.min(MAX_INPUT_HEIGHT, Math.max(minHeight, needed)));
  }, [text, minHeight]);

  const reset = () => {
    setText('');
    setAttachments([]);
    setPinned(null);
    setHighlighted(0);
    setInputHeight(minHeight);
  };

  const submit = () => {
    if (!canSubmit) return;
    dictation.stop();
    onSubmit({
      text: text.trim().length > 0 ? text.trim() : (pinned?.template ?? ''),
      attachments,
      invoke: pinned ? toInvoke(pinned) : null,
    });
    reset();
  };

  const pick = (command: CommandEntry) => {
    setPinned(command);
    setText(command.template);
    setHighlighted(0);
  };

  const toggleDictation = () => {
    if (!dictation.listening) dictationBase.current = text.trim().length > 0 ? `${text.trimEnd()} ` : '';
    dictation.toggle();
  };

  const handleKeyPress = (event: TextInputKeyPressEvent) => {
    if (Platform.OS !== 'web') return;
    const { key } = event.nativeEvent;

    if (paletteOpen) {
      const highlightedCommand = matches[highlighted];
      if (key === 'ArrowDown' && matches.length > 0) {
        event.preventDefault();
        setHighlighted((current) => (current + 1) % matches.length);
      } else if (key === 'ArrowUp' && matches.length > 0) {
        event.preventDefault();
        setHighlighted((current) => (current - 1 + matches.length) % matches.length);
      } else if ((key === 'Enter' || key === 'Tab') && highlightedCommand) {
        event.preventDefault();
        pick(highlightedCommand);
      } else if (key === 'Escape') {
        setText('');
      }
      return;
    }

    if (key === 'Enter' && !hasShiftKey(event.nativeEvent)) {
      event.preventDefault();
      submit();
    }
  };

  const handleAttach = async () => {
    addFiles(await pickFiles());
  };

  const tools = (
    <View style={styles.tools}>
      <IconButton
        icon="plus"
        label="Browse commands"
        tooltip="Browse commands (or type /)"
        tooltipAlign="start"
        disabled={disabled || pinned !== null}
        onPress={() => {
          setText('/');
          setHighlighted(0);
          input.current?.focus();
        }}
      />
      {canPickFiles ? (
        <IconButton icon="paperclip" label="Attach files" tooltip="Attach files" disabled={disabled} onPress={handleAttach} />
      ) : null}
    </View>
  );

  const fieldSurface = surfaceFor(fieldSteps, { hovered: hovered && !disabled, focused, pressed: false });
  const listening = dictation.listening;

  return (
    <View style={styles.root}>
      {paletteOpen ? <SlashPalette commands={matches} highlighted={highlighted} onPick={pick} /> : null}

      {pinned || attachments.length > 0 ? (
        <View style={styles.tokens}>
          {pinned ? (
            <Token
              icon="terminal"
              label={commandToken(pinned)}
              mono
              removeLabel={`Remove ${commandToken(pinned)} command`}
              onRemove={() => {
                setPinned(null);
                setText('');
              }}
            />
          ) : null}
          {attachments.map((attachment) => (
            <Token
              key={attachment.id}
              icon="paperclip"
              label={attachment.name}
              detail={formatFileSize(attachment.sizeBytes)}
              removeLabel={`Remove attachment ${attachment.name}`}
              onRemove={() => setAttachments((current) => current.filter((item) => item.id !== attachment.id))}
            />
          ))}
        </View>
      ) : null}

      <View style={styles.row}>
        {toolsInline ? tools : null}

        <View
          style={styles.fieldWrap}
          {...({ onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false) } as object)}
        >
          <TextInput
            ref={input}
            accessibilityLabel="Message Spire"
            multiline
            numberOfLines={1}
            editable={!disabled}
            value={text}
            placeholder={placeholder}
            placeholderTextColor={colors.placeholder}
            {...(paletteOpen ? { role: 'combobox' as const } : {})}
            {...webProps({
              'aria-expanded': paletteOpen ? true : undefined,
              'aria-controls': paletteOpen ? PALETTE_LIST_ID : undefined,
              'aria-activedescendant': paletteOpen && matches.length > 0 ? paletteOptionId(highlighted) : undefined,
              'aria-autocomplete': paletteOpen ? 'list' : undefined,
            })}
            onChangeText={(next) => {
              setText(next);
              setHighlighted(0);
            }}
            onKeyPress={handleKeyPress}
            onContentSizeChange={(event) => {
              if (Platform.OS === 'web') return;
              const verticalPadding = (hero ? spacing.xl : spacing.lg) * 2;
              setInputHeight(
                Math.min(MAX_INPUT_HEIGHT, Math.max(minHeight, event.nativeEvent.contentSize.height + verticalPadding)),
              );
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={[
              styles.input,
              hero ? styles.inputHero : styles.inputDocked,
              { height: inputHeight, backgroundColor: fieldSurface },
              focused && RING_STYLE,
              disabled && styles.inputDisabled,
            ]}
          />

          <View style={[styles.actions, { bottom: hero ? spacing.lg : spacing.md }]}>
            <IconButton
              icon="mic"
              label={listening ? 'Stop dictation' : 'Dictate message'}
              pressed={dictation.supported ? listening : undefined}
              iconColor={listening ? 'running' : undefined}
              disabled={disabled || !dictation.supported}
              disabledReason={!dictation.supported ? (dictation.unsupportedReason ?? undefined) : undefined}
              tooltip={listening ? 'Stop dictation' : 'Dictate your message'}
              tooltipAlign="end"
              onPress={toggleDictation}
            />
            <SendButton disabled={!canSubmit} reason={sendReason} onPress={submit} />
          </View>
        </View>
      </View>

      <View role="status" aria-live="polite" style={styles.status}>
        {listening ? (
          <View style={styles.listening}>
            <View style={styles.listeningDot} />
            <AppText variant="caption" tone="running">
              Listening… speak now. Press the microphone to stop.
            </AppText>
          </View>
        ) : null}
        {dictation.error ? (
          <AppText variant="caption" tone="danger">
            {dictation.error}
          </AppText>
        ) : null}
      </View>

      {!toolsInline || showIdentity ? (
        <View style={styles.footer}>
          {!toolsInline ? tools : <View />}
          {showIdentity ? (
            <View style={styles.footerText}>
              {Platform.OS === 'web' ? (
                <AppText variant="caption" tone="muted">
                  Enter to send · Shift+Enter for a new line · / for commands
                </AppText>
              ) : null}
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                Acting as {persona?.displayName ?? ''}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      {isDragging ? (
        <View pointerEvents="none" style={styles.dropZone} role="status">
          <Icon name="paperclip" size={18} color="text" />
          <AppText variant="label">Drop files to attach</AppText>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { position: 'relative', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  tools: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  tokens: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  token: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: 320,
    paddingLeft: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.interactive,
    borderWidth: 1,
    borderColor: colors.controlBorder,
  },
  tokenName: { flexShrink: 1 },
  remove: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  fieldWrap: { flex: 1, minWidth: 0, position: 'relative' },
  input: {
    minWidth: 0,
    paddingTop: spacing.md + 1,
    paddingBottom: spacing.md + 1,
    paddingLeft: spacing.lg,
    paddingRight: ACTIONS_WIDTH + spacing.sm,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    color: colors.text,
    ...typography.body,
    outlineWidth: 0,
  },
  inputDocked: { fontSize: 17, lineHeight: 26, borderRadius: 34, paddingTop: spacing.lg, paddingBottom: spacing.lg, paddingLeft: spacing.xl },
  inputHero: {
    fontSize: 20,
    lineHeight: 30,
    borderRadius: 40,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    paddingLeft: spacing.xxl,
  },
  inputDisabled: { opacity: 0.7 },
  actions: {
    position: 'absolute',
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  send: {
    width: ACTION_SIZE,
    height: ACTION_SIZE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: { minHeight: 0 },
  listening: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm },
  listeningDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.running },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  footerText: { flexShrink: 1, alignItems: 'flex-end', gap: 2 },
  dropZone: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.controlBorder,
    backgroundColor: colors.raised,
    zIndex: 30,
  },
});
