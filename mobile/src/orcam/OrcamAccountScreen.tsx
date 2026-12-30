import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Check, CircleUserRound, Copy, ExternalLink, LogOut, RefreshCw } from 'lucide-react-native'
import * as z from 'zod'
import { ListRow } from '../components/list/ListGroup'
import { SheetPrimaryButton } from '../components/sheets/SheetPrimaryButton'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileCopyFeedback } from '../platform/clipboard/use-mobile-copy-feedback'
import { openExternalLink } from '../platform/external-links/external-link'
import { SettingsNote, SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { hostCopyCodeText } from '../session/native-chat/host-copy-text'
import { feedback, radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { useHostOrcaSignIn } from '../bots/sharing/use-host-orca-sign-in'
import { MobileBotTextButton } from '../bots/core/MobileBotTextButton'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'

const accountStatusSchema = z.looseObject({
  state: z.string(),
  email: z.string().optional(),
  displayName: z.string().optional(),
  userId: z.string().optional(),
  orgId: z.string().optional(),
  orgName: z.string().optional(),
  organizations: z
    .array(
      z.looseObject({
        orgId: z.string(),
        name: z.string(),
        role: z.string().optional()
      })
    )
    .optional(),
  lastConfirmedAt: z.number().optional(),
  reason: z.string().optional(),
  storage: z
    .looseObject({
      kind: z.string(),
      warning: z.string().optional(),
      reason: z.string().optional()
    })
    .optional()
})

type AccountStatus = z.infer<typeof accountStatusSchema>

function parseStatus(value: unknown): AccountStatus | null {
  const parsed = accountStatusSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function OrcamAccountScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { copyText, copiedText, copiedLabel, copyAnnouncement } = useMobileCopyFeedback()
  const { client, state } = useHostClient(ORCAM_LOCAL_HOST_ID)
  const connected = state === 'connected' && client !== null
  const [status, setStatus] = useState<AccountStatus | null>(null)
  const [revision, setRevision] = useState(0)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [actionBusy, setActionBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const reread = useCallback(() => {
    setRevision((value) => value + 1)
  }, [])
  const signIn = useHostOrcaSignIn(client, reread, { openPromptInBrowser: false })

  useEffect(() => {
    if (!client || state !== 'connected') {
      setStatus(null)
      return
    }
    let live = true
    setStatusError(null)
    const accept = (value: unknown) => {
      const next = parseStatus(value)
      if (next && live) {
        setStatus(next)
      }
      return next !== null
    }
    const unsubscribe = client.subscribe('orcaAccount.subscribe', null, (payload) => {
      if (!payload || typeof payload !== 'object') {
        return
      }
      const message = payload as { type?: string; status?: unknown }
      if (message.type === 'ready' || message.type === 'status') {
        accept(message.status)
      } else if (message.type === 'error' && live) {
        setStatusError(t('orcam.account.loadFailed', 'Could not read Orca Cloud status.'))
      }
    })
    void client
      .sendRequest('orcaAccount.status')
      .then((reply) => {
        if (!live) {
          return
        }
        if (!reply.ok) {
          throw new Error(reply.error.message)
        }
        if (!accept(reply.result)) {
          throw new Error(t('orcam.account.loadFailed', 'Could not read Orca Cloud status.'))
        }
      })
      .catch((reason: unknown) => {
        if (live) {
          setStatusError(
            reason instanceof Error
              ? reason.message
              : t('orcam.account.loadFailed', 'Could not read Orca Cloud status.')
          )
        }
      })
    return () => {
      live = false
      unsubscribe()
    }
  }, [client, revision, state, t])

  const runStatusAction = async (
    busyKey: string,
    method: 'orcaAccount.selectOrg' | 'orcaAccount.signOut',
    params: unknown,
    fallbackError: string
  ) => {
    if (!client || actionBusy) {
      return
    }
    setActionBusy(busyKey)
    setActionError(null)
    try {
      const reply = await client.sendRequest(method, params)
      if (!reply.ok) {
        throw new Error(reply.error.message)
      }
      const next = parseStatus(reply.result)
      if (next) {
        setStatus(next)
      } else {
        reread()
      }
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : fallbackError)
    } finally {
      setActionBusy(null)
    }
  }

  const signInFailedText =
    signIn.view.phase === 'failed'
      ? hostCopyCodeText(signIn.view.errorCode, t, signIn.view.errorParams) ||
        signIn.view.error ||
        t('orcam.account.signInFailed', 'Sign-in failed. Try again.')
      : null

  const renderSignInFlow = (switchAccount = false) => {
    if (signIn.view.phase === 'idle') {
      return null
    }
    if (signIn.view.phase === 'failed') {
      return (
        <>
          <SettingsNote error>{signInFailedText}</SettingsNote>
          <View style={styles.primaryWrap}>
            <SheetPrimaryButton
              label={t('orcam.account.signIn', 'Sign in to Orca Cloud')}
              disabled={!connected}
              onPress={() => signIn.start(switchAccount ? { switchAccount: true } : undefined)}
            />
          </View>
        </>
      )
    }
    const prompt = signIn.view.prompt
    if (!prompt) {
      return (
        <SettingsSection>
          <ListRow
            leading={<ActivityIndicator size="small" color={colors.textSecondary} />}
            title={t('orcam.account.starting', 'Starting sign-in…')}
            accessory={
              <MobileBotTextButton
                label={t('orcam.account.cancelSignIn', 'Cancel sign-in')}
                onPress={signIn.cancel}
              />
            }
          />
        </SettingsSection>
      )
    }
    const code = prompt.userCode
    return (
      <>
        <SettingsNote>
          {t(
            'orcam.account.codeHint',
            'Open the Orca Cloud sign-in page in a browser and approve this code:'
          )}
        </SettingsNote>
        {code ? (
          <View style={styles.codeCard}>
            <Text style={styles.codeLabel}>{t('orcam.account.code', 'Sign-in code')}</Text>
            <Text selectable style={styles.codeValue} accessibilityLabel={code}>
              {code}
            </Text>
            <Text selectable style={styles.codeUrl} numberOfLines={2}>
              {prompt.verificationUrl}
            </Text>
          </View>
        ) : null}
        <SettingsSection>
          <ListRow
            leading={<ActivityIndicator size="small" color={colors.textSecondary} />}
            title={t('orcam.account.waiting', 'Waiting for approval in the browser…')}
          />
        </SettingsSection>
        <View style={styles.actions}>
          <SheetPrimaryButton
            label={t('orcam.account.openInBrowser', 'Open in browser')}
            icon={ExternalLink}
            onPress={() => void openExternalLink(prompt.verificationUrl)}
          />
          <View style={styles.secondaryActions}>
            {code ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('orcam.account.copyCode', 'Copy code')}
                onPress={() =>
                  void copyText(code, () =>
                    setActionError(t('orcam.account.copyFailed', 'Couldn’t copy the code'))
                  )
                }
                hitSlop={8}
                style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              >
                {copiedText === code ? (
                  <Check size={16} color={colors.textSecondary} />
                ) : (
                  <Copy size={16} color={colors.textSecondary} />
                )}
                <Text style={styles.secondaryButtonText}>
                  {copiedText === code ? copiedLabel : t('orcam.account.copyCode', 'Copy code')}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('orcam.account.cancelSignIn', 'Cancel sign-in')}
              onPress={signIn.cancel}
              hitSlop={8}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryButtonText}>
                {t('orcam.account.cancelSignIn', 'Cancel sign-in')}
              </Text>
            </Pressable>
          </View>
        </View>
      </>
    )
  }

  const storage = status?.storage
  const storageLabel =
    storage?.kind === 'os-keychain'
      ? t('orcam.account.storageKeychain', 'System keychain')
      : storage?.kind === 'host-key'
        ? t('orcam.account.storageHostKey', 'Sealed on this device')
        : storage?.kind === 'refused'
          ? t('orcam.account.storageRefused', 'Unavailable')
          : undefined
  const storageWarning =
    storage?.kind === 'host-key'
      ? storage.warning
      : storage?.kind === 'refused'
        ? storage.reason
        : undefined
  const organizations = status?.organizations ?? []
  const signedIn = status?.state === 'signed-in'
  const signInBusy = signIn.view.phase === 'waiting'
  const statusActionBusy = actionBusy !== null
  const actionDisabled = !connected || signInBusy || statusActionBusy

  return (
    <SettingsScreen
      title={t('orcam.account.title', 'Orca Cloud account')}
      onBack={() => router.back()}
      trailing={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.refresh', 'Refresh')}
          disabled={!connected || statusActionBusy}
          hitSlop={8}
          onPress={reread}
          style={({ pressed }) => [styles.refresh, pressed && styles.pressed]}
        >
          <RefreshCw size={18} color={colors.textSecondary} />
        </Pressable>
      }
    >
      {copyAnnouncement}
      {!connected ? (
        <SettingsNote error>{t('orcam.engine.offline', 'Local engine is offline')}</SettingsNote>
      ) : null}
      {statusError ? <SettingsNote error>{statusError}</SettingsNote> : null}
      {actionError ? <SettingsNote error>{actionError}</SettingsNote> : null}

      {!connected ? null : status === null ? (
        <SettingsSection first>
          <ListRow
            leading={<ActivityIndicator size="small" color={colors.textSecondary} />}
            title={t('orcam.account.checking', 'Checking Orca Cloud sign-in…')}
          />
        </SettingsSection>
      ) : signedIn ? (
        <>
          <SettingsSection first>
            <ListRow
              leading={<CircleUserRound size={20} color={colors.textSecondary} />}
              title={status.email ?? t('orcam.account.signedIn', 'Signed in')}
              subtitle={status.displayName}
              value={t('orcam.account.signedIn', 'Signed in')}
              valueColor={colors.statusGreen}
            />
            {status.orgName || status.orgId ? (
              <ListRow
                title={t('orcam.account.organization', 'Organization')}
                value={status.orgName ?? status.orgId}
              />
            ) : null}
            {storageLabel ? (
              <ListRow
                title={t('orcam.account.storage', 'Credential storage')}
                value={storageLabel}
              />
            ) : null}
          </SettingsSection>
          {storageWarning ? (
            <SettingsNote>
              {t('orcam.account.storageNote', 'Storage note: {{warning}}', {
                warning: storageWarning
              })}
            </SettingsNote>
          ) : null}
          {organizations.length > 0 ? (
            <SettingsSection title={t('orcam.account.organizations', 'Organizations')}>
              {organizations.map((organization) => (
                <ListRow
                  key={organization.orgId}
                  title={organization.name}
                  subtitle={organization.role}
                  selected={organization.orgId === status.orgId}
                  disabled={actionDisabled}
                  busy={actionBusy === `org:${organization.orgId}`}
                  accessibilityRole="radio"
                  onPress={() =>
                    void runStatusAction(
                      `org:${organization.orgId}`,
                      'orcaAccount.selectOrg',
                      { orgId: organization.orgId },
                      t('orcam.account.selectOrgFailed', 'Could not change organization.')
                    )
                  }
                />
              ))}
            </SettingsSection>
          ) : null}
          {renderSignInFlow(true)}
          <SettingsSection title={t('orcam.account.actions', 'Account actions')}>
            <ListRow
              title={t('orcam.account.switchAccount', 'Switch account')}
              subtitle={t(
                'orcam.account.switchAccountHint',
                "Replaces this device's Orca Cloud account."
              )}
              accent
              disabled={actionDisabled}
              onPress={() => signIn.start({ switchAccount: true })}
            />
            <ListRow
              leading={<LogOut size={18} color={colors.statusRed} />}
              title={
                actionBusy === 'signOut'
                  ? t('orcam.account.signingOut', 'Signing out…')
                  : t('orcam.account.signOut', 'Sign out')
              }
              destructive
              disabled={actionDisabled}
              busy={actionBusy === 'signOut'}
              onPress={() =>
                void runStatusAction(
                  'signOut',
                  'orcaAccount.signOut',
                  null,
                  t('orcam.account.signOutFailed', 'Could not sign out.')
                )
              }
            />
          </SettingsSection>
        </>
      ) : (
        <>
          <SettingsSection first>
            <ListRow
              leading={<CircleUserRound size={20} color={colors.textSecondary} />}
              title={t('orcam.account.signedOut', 'Not signed in')}
              subtitle={t(
                'orcam.account.signInDescription',
                'Sign in on this device to connect GitHub, Linear, Slack, Webhooks and share bots.'
              )}
              subtitleLines={3}
              value={t('orcam.account.signedOut', 'Not signed in')}
            />
            {status.reason ? <SettingsNote>{status.reason}</SettingsNote> : null}
            {status.state === 'reconnect-required' ? (
              <SettingsNote>
                {t('orcam.account.reconnectRequired', 'Sign in again to keep using Orca Cloud.')}
              </SettingsNote>
            ) : null}
          </SettingsSection>
          {storageWarning ? (
            <SettingsNote error>
              {t('orcam.account.storageNote', 'Storage note: {{warning}}', {
                warning: storageWarning
              })}
            </SettingsNote>
          ) : null}
          {renderSignInFlow(false)}
          {signIn.view.phase === 'idle' ? (
            <View style={styles.primaryWrap}>
              <SheetPrimaryButton
                label={t('orcam.account.signIn', 'Sign in to Orca Cloud')}
                disabled={!connected}
                onPress={() => signIn.start()}
              />
            </View>
          ) : null}
        </>
      )}
    </SettingsScreen>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  refresh: { padding: spacing.xs },
  primaryWrap: { paddingTop: spacing.lg },
  codeCard: {
    padding: spacing.lg,
    borderRadius: radii.surface,
    backgroundColor: colors.sheetGroup,
    alignItems: 'center',
    gap: spacing.xs
  },
  codeLabel: { ...type.footnote, color: colors.textSecondary },
  codeValue: {
    ...type.pageTitle,
    color: colors.textPrimary,
    fontFamily: type.code.fontFamily,
    letterSpacing: 2
  },
  codeUrl: {
    ...type.footnote,
    color: colors.textSecondary,
    fontFamily: type.code.fontFamily,
    textAlign: 'center'
  },
  actions: { paddingTop: spacing.md, gap: spacing.sm },
  secondaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingTop: spacing.xs
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 36,
    paddingHorizontal: spacing.sm
  },
  secondaryButtonText: { ...type.rowSubtitle, color: colors.accentBlue, fontWeight: '600' },
  pressed: { opacity: feedback.pressedOpacity }
}))
