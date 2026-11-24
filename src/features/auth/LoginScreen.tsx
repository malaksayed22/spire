import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import type { ApiError } from '@/api/errors';
import type { PersonaId } from '@/domain/types';
import { titleWithApp, usePageTitle } from '@/features/shell/usePageTitle';
import { useSpireActions } from '@/state/SpireProvider';
import { colors, HIT_TARGET, radius, spacing, typography } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { useFocusRing } from '@/ui/useFocusRing';
import { DEMO_PASSWORD, demoAccounts } from './demoAccounts';
import type { DemoAccount } from './demoAccounts';

type AccountOptionProps = { account: DemoAccount; selected: boolean; onPress: () => void };

const AccountOption = ({ account, selected, onPress }: AccountOptionProps) => {
  const { ringStyle, focusHandlers } = useFocusRing();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${account.name}, ${account.title}`}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.optionPressed, ringStyle]}
    >
      <Avatar initials={account.initials} size={36} />
      <View style={styles.optionText}>
        <AppText variant="heading" numberOfLines={1}>
          {account.name}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {account.title}
        </AppText>
      </View>
      {selected ? <Icon name="check" size={18} color="success" /> : null}
    </Pressable>
  );
};

const errorMessage = (error: ApiError): string => {
  switch (error.code) {
    case 'invalid_credentials':
      return 'That password is not correct for this account.';
    case 'network_error':
      return 'The server could not be reached. Check your connection and try again.';
    default:
      return 'Sign-in did not work. Try again in a moment.';
  }
};

/** The sign-in screen, outside the three-plane shell. The server decides role, menu and mode once it accepts the login. */
export const LoginScreen = () => {
  usePageTitle(titleWithApp('Sign in'));
  const { login } = useSpireActions();
  const [personaId, setPersonaId] = useState<PersonaId>('cfo');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = password.length > 0 && !submitting;

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const result = await login(personaId, password);
    // On success the route guard moves to the Playground and this screen unmounts.
    if (!result.ok) {
      setError(result.error);
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <View style={styles.brand}>
          <AppText variant="wordmark" accessibilityRole="header">
            Spire
          </AppText>
          <AppText variant="caption" tone="muted">
            Veridian Dynamics
          </AppText>
        </View>
        <AppText variant="title">Sign in</AppText>

        <View style={styles.field}>
          <AppText variant="label">Account</AppText>
          <View accessibilityRole="radiogroup" accessibilityLabel="Account" style={styles.options}>
            {demoAccounts.map((account) => (
              <AccountOption
                key={account.personaId}
                account={account}
                selected={account.personaId === personaId}
                onPress={() => setPersonaId(account.personaId)}
              />
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <AppText variant="label">Password</AppText>
          <TextInput
            accessibilityLabel="Password"
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            editable={!submitting}
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
            style={styles.input}
          />
          <AppText variant="caption" tone="muted">
            Demo password: <AppText variant="monoSmall">{DEMO_PASSWORD}</AppText>
          </AppText>
        </View>

        {error ? (
          <View style={styles.error} accessibilityRole="alert">
            <AppText tone="danger">{errorMessage(error)}</AppText>
            {error.code !== 'invalid_credentials' ? (
              <AppText variant="mono" selectable tone="muted">
                {error.correlationId}
              </AppText>
            ) : null}
          </View>
        ) : null}

        <Button label={submitting ? 'Signing in…' : 'Sign in'} variant="primary" disabled={!canSubmit} onPress={submit} />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  card: {
    width: '100%',
    maxWidth: 440,
    gap: spacing.xl,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  brand: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  field: { gap: spacing.sm },
  options: { gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: HIT_TARGET + 12,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.pane,
  },
  optionSelected: { borderColor: colors.accent, backgroundColor: colors.interactive },
  optionPressed: { backgroundColor: colors.interactive },
  optionText: { flex: 1, minWidth: 0 },
  input: {
    minHeight: HIT_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    color: colors.text,
    ...typography.body,
  },
  error: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.dangerTint },
});
