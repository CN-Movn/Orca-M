import { useState, type ReactNode } from 'react'
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import type { LocalAgentAuthState } from './local-host-contract'
import { getLocalHostBridge } from './local-host-bridge'
import { openCodeProviderLabel } from '../accounts/LocalOpenCodeConfigSheet'
import { ProviderUsageWindows } from '../accounts/ProviderUsageWindows'
import type { useLocalCodexAccount } from './use-local-codex-account'

function CardAction(props: {
  label: string
  onPress: () => void
  primary?: boolean
  busy?: boolean
  disabled?: boolean
}) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      disabled={props.disabled || props.busy}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.chip,
        props.primary && styles.chipPrimary,
        (props.disabled || props.busy) && styles.disabled,
        pressed && styles.pressed
      ]}
    >
      {props.busy ? (
        <ActivityIndicator
          size="small"
          color={props.primary ? colors.onAccent : colors.textPrimary}
        />
      ) : null}
      <Text
        numberOfLines={2}
        style={[styles.chipText, props.primary && { color: colors.onAccent }]}
      >
        {props.label}
      </Text>
    </Pressable>
  )
}

function AuthRow(props: { summary: string; signedIn?: boolean; children?: ReactNode }) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  return (
    <View style={styles.authBlock}>
      <Text
        numberOfLines={2}
        style={[styles.summary, props.signedIn && { color: colors.textPrimary }]}
      >
        {props.summary}
      </Text>
      <View style={styles.buttons}>{props.children}</View>
    </View>
  )
}

function formatOpenCodeSummary(
  t: ReturnType<typeof useMobileTranslation>,
  state?: LocalAgentAuthState
): string {
  if (!state?.signedIn || state.credentials.length === 0) {
    return t('orcam.agents.unconfigured', 'Not configured')
  }
  return state.credentials
    .map((credential) => {
      const label = openCodeProviderLabel(credential.providerId, credential.name)
      return credential.keyHint ? `${label} · ${credential.keyHint}` : label
    })
    .join(' / ')
}

export function OpenCodeCardAuth(props: { state?: LocalAgentAuthState; onConfigure: () => void }) {
  const t = useMobileTranslation()
  return (
    <AuthRow summary={formatOpenCodeSummary(t, props.state)} signedIn={props.state?.signedIn}>
      <CardAction
        label={t('orcam.agents.api', 'Manage API settings')}
        primary
        onPress={props.onConfigure}
      />
    </AuthRow>
  )
}

export function AntigravityCardAuth(props: {
  state?: LocalAgentAuthState
  onLogin: () => void
  onChanged: () => void
}) {
  const t = useMobileTranslation()
  const [busy, setBusy] = useState(false)
  const signedIn = props.state?.signedIn === true
  const logout = async () => {
    if (busy) {
      return
    }
    setBusy(true)
    try {
      await getLocalHostBridge().logoutAgent('antigravity')
      props.onChanged()
    } catch (reason) {
      Alert.alert(
        t('accounts.local.logoutFailed', 'Could not sign out'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <AuthRow
      summary={
        signedIn
          ? props.state?.summary || t('orcam.agents.googleActive', 'Signed in to Google')
          : t('orcam.agents.signedOut', 'Signed out')
      }
      signedIn={signedIn}
    >
      {signedIn ? (
        <CardAction
          label={t('orcam.agents.logout', 'Sign out')}
          busy={busy}
          onPress={() => void logout()}
        />
      ) : (
        <CardAction
          label={t('orcam.agents.google', 'Sign in with Google')}
          primary
          onPress={props.onLogin}
        />
      )}
    </AuthRow>
  )
}

export function CodexCardAuth(props: { codex: ReturnType<typeof useLocalCodexAccount> }) {
  const t = useMobileTranslation()
  const { codex } = props
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const summary = codex.signedIn
    ? [codex.email ?? t('orcam.agents.active', 'Signed in'), codex.planLabel]
        .filter(Boolean)
        .join(' · ')
    : t('orcam.agents.signedOut', 'Signed out')
  return (
    <View style={styles.authBlock}>
      <Text
        numberOfLines={2}
        style={[styles.summary, codex.signedIn && { color: colors.textPrimary }]}
      >
        {summary}
      </Text>
      {codex.signedIn && codex.limits ? (
        <View style={styles.quota}>
          <ProviderUsageWindows
            limits={codex.limits}
            now={codex.now}
            isFetching={codex.isFetching}
            showEmptyWindows
          />
        </View>
      ) : null}
      <View style={styles.buttons}>
        <CardAction
          label={t('orcam.agents.loginCodex', 'Sign in to Codex')}
          primary={!codex.signedIn}
          onPress={codex.startLogin}
        />
        {codex.signedIn ? (
          <CardAction
            label={t('orcam.agents.switch', 'Switch account')}
            onPress={codex.openSwitch}
          />
        ) : null}
        {codex.signedIn ? (
          <CardAction
            label={t('orcam.agents.logout', 'Sign out')}
            busy={codex.busy}
            onPress={() => void codex.logout()}
          />
        ) : null}
      </View>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  authBlock: {
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 0.5,
    borderTopColor: colors.borderSubtle,
    gap: spacing.xs
  },
  summary: { minWidth: 0, flexShrink: 1, ...type.footnote, color: colors.textSecondary },
  quota: { marginTop: 2 },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    minHeight: 34,
    borderRadius: radii.pill,
    paddingVertical: spacing.xs
  },
  chipPrimary: { backgroundColor: colors.textPrimary },
  chipText: {
    minWidth: 0,
    flexShrink: 1,
    ...type.footnote,
    color: colors.textPrimary,
    fontWeight: '600'
  },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.72 }
}))
