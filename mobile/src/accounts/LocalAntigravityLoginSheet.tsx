import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Linking, Pressable, Text, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { LogIn, LogOut } from 'lucide-react-native'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { TextField } from '../components/composer-input/TextField'
import { ListGroup, ListRow, SectionHeader } from '../components/list/ListGroup'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { SettingsNote } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import {
  getLocalHostBridge,
  type LocalAgentAuthSnapshot,
  type LocalAgentLoginState
} from '../orcam/local-host-bridge'
import { emptyAuth, extractAuthCode, idleLoginState } from './local-auth-panel-helpers'
import { localAuthPanelStylesSheet } from './local-auth-panel-styles'

export function LocalAntigravityLoginSheet(props: {
  visible: boolean
  onClose: () => void
  onChanged?: () => void
}) {
  const t = useMobileTranslation()
  const showAlert = (title: string, message?: string) =>
    Alert.alert(title, message, [{ text: t('common.ok', 'OK') }])
  const styles = useThemedStyles(localAuthPanelStylesSheet)
  const colors = useMobileColors()
  const [auth, setAuth] = useState<LocalAgentAuthSnapshot>(emptyAuth)
  const [login, setLogin] = useState<LocalAgentLoginState>(idleLoginState)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const generation = useRef(0)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const reload = useCallback(async () => {
    try {
      setAuth(await getLocalHostBridge().readAgentAuth())
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (props.visible) {
      setCode('')
      setLogin(idleLoginState())
      void reload()
    }
  }, [props.visible, reload])

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  const startPolling = useCallback(
    (flowId: string) => {
      stopPoll()
      const current = generation.current
      let pending = false
      pollRef.current = setInterval(() => {
        if (pending) {
          return
        }
        pending = true
        void getLocalHostBridge()
          .getAgentLoginState('antigravity', flowId)
          .then((next) => {
            if (current !== generation.current || !pollRef.current || next.flowId !== flowId) {
              return
            }
            setLogin(next)
            if (next.phase === 'signed_in') {
              stopPoll()
              setCode('')
              void reload().then(() => props.onChanged?.())
            } else if (next.phase === 'failed' || next.phase === 'idle') {
              stopPoll()
            }
          })
          .catch(() => undefined)
          .finally(() => {
            pending = false
          })
      }, 1000)
    },
    [props, reload, stopPoll]
  )

  useEffect(() => {
    if (!props.visible) {
      stopPoll()
      setBusy(false)
      setCode('')
    }
    return () => {
      generation.current++
      stopPoll()
    }
  }, [props.visible, stopPoll])

  const state = auth.agents.antigravity
  const startLogin = async () => {
    if (busy) {
      return
    }
    stopPoll()
    const request = ++generation.current
    setBusy(true)
    try {
      const next = await getLocalHostBridge().startAgentLogin('antigravity')
      if (request !== generation.current) {
        return
      }
      setLogin(next)
      if (
        next.flowId &&
        (next.phase === 'starting' ||
          next.phase === 'awaiting_browser' ||
          next.phase === 'verifying')
      ) {
        startPolling(next.flowId)
      }
      if (next.phase === 'signed_in') {
        await reload()
        props.onChanged?.()
      }
    } catch (reason) {
      if (request !== generation.current) {
        return
      }
      showAlert(
        t('accounts.local.loginFailed', 'Sign-in failed'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      if (request === generation.current) {
        setBusy(false)
      }
    }
  }

  const submit = async () => {
    if (!login.flowId || busy) {
      return
    }
    const extracted = extractAuthCode(code)
    if (!extracted) {
      showAlert(t('accounts.local.codeRequired', 'Paste the authorization code or callback URL.'))
      return
    }
    stopPoll()
    const request = ++generation.current
    setBusy(true)
    try {
      const next = await getLocalHostBridge().submitAgentLoginCode(
        'antigravity',
        login.flowId,
        extracted
      )
      if (request !== generation.current) {
        return
      }
      setLogin(next)
      if (next.flowId) {
        startPolling(next.flowId)
      }
    } catch (reason) {
      if (request !== generation.current) {
        return
      }
      showAlert(
        t('accounts.local.loginFailed', 'Sign-in failed'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      if (request === generation.current) {
        setBusy(false)
      }
    }
  }

  const cancel = async () => {
    if (!login.flowId) {
      return
    }
    stopPoll()
    const request = ++generation.current
    try {
      const next = await getLocalHostBridge().cancelAgentLogin('antigravity', login.flowId)
      if (request === generation.current) {
        setLogin(next)
      }
    } catch {
      if (request === generation.current) {
        setLogin(idleLoginState())
      }
    }
    setCode('')
  }

  const logout = async () => {
    stopPoll()
    const request = ++generation.current
    setBusy(true)
    try {
      setAuth(await getLocalHostBridge().logoutAgent('antigravity'))
      setLogin(idleLoginState())
      props.onChanged?.()
    } catch (reason) {
      if (request !== generation.current) {
        return
      }
      showAlert(
        t('accounts.local.logoutFailed', 'Could not sign out'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      if (request === generation.current) {
        setBusy(false)
      }
    }
  }

  const activeFlow =
    login.phase === 'starting' || login.phase === 'awaiting_browser' || login.phase === 'verifying'

  return (
    <BottomDrawer dragContentToDismiss={false} visible={props.visible} onClose={props.onClose}>
      <SheetHeader title="Antigravity" onClose={props.onClose} />
      <SectionHeader title={t('accounts.local.googleAccount', 'Google account')} />
      <ListGroup style={styles.drawerGroup}>
        <ListRow
          title={t('accounts.local.googleAccount', 'Google account')}
          subtitle={state?.summary ?? undefined}
          value={
            state?.signedIn
              ? t('accounts.local.signedIn', 'Signed in')
              : t('accounts.local.signedOut', 'Signed out')
          }
          valueColor={state?.signedIn ? colors.statusGreen : colors.textMuted}
          accessory={
            state?.signedIn ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('accounts.local.logout', 'Sign out')}
                hitSlop={10}
                disabled={busy}
                onPress={() => void logout()}
              >
                <LogOut size={16} color={colors.textMuted} />
              </Pressable>
            ) : undefined
          }
        />
        {!state?.signedIn && !activeFlow ? (
          <ListRow
            title={
              busy
                ? t('accounts.local.startingLogin', 'Starting sign-in…')
                : t('accounts.local.loginWithGoogle', 'Sign in with Google')
            }
            leading={<LogIn size={16} color={colors.accentBlue} />}
            value="OAuth"
            valueColor={colors.accentBlue}
            disabled={busy}
            onPress={() => void startLogin()}
          />
        ) : null}
      </ListGroup>
      {activeFlow ? (
        <ListGroup style={styles.loginCard}>
          {login.phase !== 'awaiting_browser' || !login.url ? (
            <ListRow
              title={
                login.phase === 'starting'
                  ? t('accounts.local.loginPreparing', 'Preparing authorization link…')
                  : login.phase === 'verifying'
                    ? t('accounts.local.loginVerifying', 'Verifying authorization code…')
                    : t('accounts.local.loginFailed', 'Sign-in failed')
              }
              subtitle={login.message ?? undefined}
              accessory={<ActivityIndicator size="small" color={colors.textSecondary} />}
            />
          ) : null}
          {login.url ? (
            <>
              <ListRow
                title={t('accounts.local.oauthUrl', 'Google OAuth authorization link')}
                subtitle={login.url}
                subtitleLines={3}
                subtitleMono
                wrapTitle
                onPress={() => void Linking.openURL(login.url ?? '').catch(() => undefined)}
              />
              <ListRow
                title={t('accounts.local.openBrowser', 'Open in browser')}
                leading={<LogIn size={16} color={colors.accentBlue} />}
                value={t('accounts.local.open', 'Open')}
                valueColor={colors.accentBlue}
                onPress={() => void Linking.openURL(login.url ?? '').catch(() => undefined)}
              />
              <ListRow
                title={t('accounts.local.copyUrl', 'Copy authorization link')}
                value={t('accounts.local.copy', 'Copy')}
                onPress={() => void Clipboard.setStringAsync(login.url ?? '')}
              />
              <TextField
                value={code}
                onChangeText={setCode}
                label={t('accounts.local.authCode', 'Authorization code or callback URL')}
                placeholder={t(
                  'accounts.local.googlePlaceholder',
                  'Paste the Google authorization code or callback URL'
                )}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!busy}
              />
              <View style={styles.inlineActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || code.trim().length === 0}
                  onPress={() => void submit()}
                  style={({ pressed }) => [
                    styles.primaryChip,
                    (busy || code.trim().length === 0) && styles.disabled,
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={styles.primaryChipText}>
                    {t('accounts.local.submitCode', 'Submit code')}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void cancel()}
                  style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
                >
                  <Text style={styles.textButtonText}>{t('common.cancel', 'Cancel')}</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </ListGroup>
      ) : null}
      {login.phase === 'failed' && login.message ? (
        <SettingsNote error>{login.message}</SettingsNote>
      ) : null}
    </BottomDrawer>
  )
}
