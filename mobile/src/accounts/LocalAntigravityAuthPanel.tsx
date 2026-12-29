import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent
} from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { LogIn, LogOut } from 'lucide-react-native'
import { MobileAgentIcon } from '../components/icons/MobileAgentIcon'
import { TextField } from '../components/composer-input/TextField'
import { ListGroup, ListRow, SectionHeader } from '../components/list/ListGroup'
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

export function LocalAntigravityAuthPanel(props: {
  reloadKey: number
  highlighted?: boolean
  onLayout?: (event: LayoutChangeEvent) => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(localAuthPanelStylesSheet)
  const colors = useMobileColors()
  const [auth, setAuth] = useState<LocalAgentAuthSnapshot>(emptyAuth)
  const [loading, setLoading] = useState(true)
  const [login, setLogin] = useState<LocalAgentLoginState>(idleLoginState)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const reload = useCallback(async () => {
    try {
      setAuth(await getLocalHostBridge().readAgentAuth())
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload, props.reloadKey])

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  const startPolling = useCallback(
    (flowId: string) => {
      stopPoll()
      pollRef.current = setInterval(() => {
        void getLocalHostBridge()
          .getAgentLoginState('antigravity', flowId)
          .then((next) => {
            setLogin(next)
            if (next.phase === 'signed_in') {
              stopPoll()
              setCode('')
              void reload()
            } else if (next.phase === 'failed' || next.phase === 'idle') {
              stopPoll()
            }
          })
          .catch(() => undefined)
      }, 1000)
    },
    [reload, stopPoll]
  )

  useEffect(() => stopPoll, [stopPoll])

  const state = auth.agents.antigravity
  const startLogin = async () => {
    if (busy) {
      return
    }
    setBusy(true)
    try {
      const next = await getLocalHostBridge().startAgentLogin('antigravity')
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
        void reload()
      }
    } catch (reason) {
      Alert.alert(
        t('accounts.local.loginFailed', '登录失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    if (!login.flowId || busy) {
      return
    }
    const extracted = extractAuthCode(code)
    if (!extracted) {
      Alert.alert(t('accounts.local.codeRequired', '请粘贴授权码或回调链接'))
      return
    }
    setBusy(true)
    try {
      const next = await getLocalHostBridge().submitAgentLoginCode(
        'antigravity',
        login.flowId,
        extracted
      )
      setLogin(next)
      if (next.flowId) {
        startPolling(next.flowId)
      }
    } catch (reason) {
      Alert.alert(
        t('accounts.local.loginFailed', '登录失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setBusy(false)
    }
  }

  const cancel = async () => {
    if (!login.flowId) {
      return
    }
    stopPoll()
    try {
      setLogin(await getLocalHostBridge().cancelAgentLogin('antigravity', login.flowId))
    } catch {
      setLogin(idleLoginState())
    }
    setCode('')
  }

  const logout = async () => {
    stopPoll()
    setBusy(true)
    try {
      setAuth(await getLocalHostBridge().logoutAgent('antigravity'))
      setLogin(idleLoginState())
    } catch (reason) {
      Alert.alert(
        t('accounts.local.logoutFailed', '退出登录失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setBusy(false)
    }
  }

  const activeFlow =
    login.phase === 'starting' || login.phase === 'awaiting_browser' || login.phase === 'verifying'

  return (
    <View
      onLayout={props.onLayout}
      style={[styles.section, props.highlighted && styles.sectionFocused]}
    >
      <SectionHeader
        title="Antigravity"
        icon={<MobileAgentIcon agentId="antigravity" size={14} />}
      />
      <ListGroup>
        <ListRow
          title={t('accounts.local.googleAccount', 'Google 账号')}
          subtitle={state?.summary ?? undefined}
          leading={<MobileAgentIcon agentId="antigravity" size={16} />}
          value={
            loading
              ? undefined
              : state?.signedIn
                ? t('accounts.local.signedIn', '已登录')
                : t('accounts.local.signedOut', '未登录')
          }
          valueColor={state?.signedIn ? colors.statusGreen : colors.textMuted}
          onPress={state?.signedIn && !busy ? () => void logout() : undefined}
          accessory={
            loading ? (
              <ActivityIndicator size="small" color={colors.textSecondary} />
            ) : state?.signedIn ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('accounts.local.logout', '退出登录')}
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
                ? t('accounts.local.startingLogin', '正在启动登录…')
                : t('accounts.local.loginWithGoogle', '使用 Google 登录')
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
                  ? t('accounts.local.loginPreparing', '正在准备授权链接…')
                  : login.phase === 'verifying'
                    ? t('accounts.local.loginVerifying', '正在校验授权码…')
                    : t('accounts.local.loginFailed', '登录失败')
              }
              subtitle={login.message ?? undefined}
              accessory={<ActivityIndicator size="small" color={colors.textSecondary} />}
            />
          ) : null}
          {login.url ? (
            <>
              <ListRow
                title={t('accounts.local.oauthUrl', 'Google OAuth 授权链接')}
                subtitle={login.url}
                subtitleLines={3}
                subtitleMono
                wrapTitle
                onPress={() => void Linking.openURL(login.url ?? '').catch(() => undefined)}
              />
              <ListRow
                title={t('accounts.local.openBrowser', '在系统浏览器打开授权')}
                leading={<LogIn size={16} color={colors.accentBlue} />}
                value={t('accounts.local.open', '打开')}
                valueColor={colors.accentBlue}
                onPress={() => void Linking.openURL(login.url ?? '').catch(() => undefined)}
              />
              <ListRow
                title={t('accounts.local.copyUrl', '复制授权链接')}
                value={t('accounts.local.copy', '复制')}
                onPress={() => void Clipboard.setStringAsync(login.url ?? '')}
              />
              <TextField
                value={code}
                onChangeText={setCode}
                label={t('accounts.local.authCode', '授权码 / 回调链接')}
                placeholder="粘贴 Google 返回的授权码或回调 URL"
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
                    {t('accounts.local.submitCode', '提交授权码')}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void cancel()}
                  style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
                >
                  <Text style={styles.textButtonText}>{t('common.cancel', '取消')}</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </ListGroup>
      ) : null}
      {login.phase === 'failed' && login.message ? (
        <SettingsNote error>{login.message}</SettingsNote>
      ) : null}
      <Text style={styles.caption}>
        {t(
          'accounts.local.antigravityHint',
          '调用 PRoot 内官方 agy 完成 Google OAuth，token 落盘到 ~/.gemini/antigravity-cli/antigravity-oauth-token。'
        )}
      </Text>
    </View>
  )
}
