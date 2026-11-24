import { useEffect, useRef } from 'react';
import type { ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { CommandEntry } from '@/contract/api';
import { colors, HIT_TARGET, radius, spacing } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { surfaceFor, useInteraction } from '@/ui/useInteraction';
import type { SurfaceSteps } from '@/ui/useInteraction';
import { webProps } from '@/ui/webProps';
import { commandToken } from './commands';

const MAX_LIST_HEIGHT = 288;
const MIN_LIST_HEIGHT = 132;
/** Room above the centred Playground card, after the header and the palette's own padding. */
const listHeightFor = (windowHeight: number): number =>
  Math.max(MIN_LIST_HEIGHT, Math.min(MAX_LIST_HEIGHT, windowHeight * 0.32 - 100));

export const PALETTE_LIST_ID = 'command-palette-list';

/** The id of option `index`, referenced by the input's aria-activedescendant. */
export const paletteOptionId = (index: number): string => `${PALETTE_LIST_ID}-option-${index}`;

type SlashPaletteProps = {
  commands: readonly CommandEntry[];
  highlighted: number;
  onPick: (command: CommandEntry) => void;
};

// Rows rest on the palette's surface, lighten under the pointer, and lighten again for the keyboard's choice.
const rowSteps: SurfaceSteps = { rest: colors.raised, hover: colors.interactive, focus: colors.hover, pressed: colors.hover };

type OptionRowProps = {
  command: CommandEntry;
  index: number;
  active: boolean;
  onPick: (command: CommandEntry) => void;
  onLayout: (index: number, top: number) => void;
};

const OptionRow = ({ command, index, active, onPick, onLayout }: OptionRowProps) => {
  const { hovered, handlers } = useInteraction();
  return (
    <Pressable
      nativeID={paletteOptionId(index)}
      role="option"
      tabIndex={-1}
      aria-selected={active}
      accessibilityLabel={`${commandToken(command)}, ${command.label}. ${command.description}`}
      onPress={() => onPick(command)}
      onLayout={(event) => onLayout(index, event.nativeEvent.layout.y)}
      {...handlers}
      style={({ pressed }) => [styles.item, { backgroundColor: surfaceFor(rowSteps, { hovered, focused: active, pressed }) }]}
    >
      <AppText variant="mono" style={styles.command}>
        {commandToken(command)}
      </AppText>
      <View style={styles.text}>
        <AppText variant="label">{command.label}</AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {command.description}
        </AppText>
      </View>
    </Pressable>
  );
};

/**
 * Lists the MCP-backed capabilities a user can force with `/`, instead of leaving them to guess what exists.
 * It is a listbox the composer drives with aria-activedescendant: focus stays in the text field while ↑ ↓ move the choice.
 */
export const SlashPalette = ({ commands, highlighted, onPick }: SlashPaletteProps) => {
  const { height } = useWindowDimensions();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const rowTops = useRef<Record<number, number>>({});
  const maxHeight = listHeightFor(height);

  // Keyboard navigation can move the highlight past the visible rows: keep it in view.
  useEffect(() => {
    const top = rowTops.current[highlighted];
    if (top !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, top - maxHeight / 2), animated: false });
  }, [highlighted, maxHeight]);

  return (
    <View style={styles.root}>
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" style={{ maxHeight }}>
        <View nativeID={PALETTE_LIST_ID} aria-label="Commands" {...webProps({ role: 'listbox' })}>
          {commands.map((command, index) => (
            <OptionRow
              key={command.id}
              command={command}
              index={index}
              active={index === highlighted}
              onPick={onPick}
              onLayout={(rowIndex, top) => {
                rowTops.current[rowIndex] = top;
              }}
            />
          ))}
        </View>
        {commands.length === 0 ? (
          <View style={styles.empty} role="status">
            <AppText variant="caption" tone="muted">
              No command matches. Keep typing to ask in plain language.
            </AppText>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: '100%',
    marginBottom: spacing.sm,
    padding: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    backgroundColor: colors.raised,
    zIndex: 10,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
  },
  command: { width: 104 },
  text: { flex: 1, minWidth: 0 },
  empty: { padding: spacing.md },
});
