import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent
} from 'react-native'
import { KeyRound } from 'lucide-react-native'
import { MobileAgentIcon } from '../components/icons/MobileAgentIcon'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { TextField } from '../components/composer-input/TextField'
import { ListGroup, ListRow, SectionHeader } from '../components/list/ListGroup'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { SheetPrimaryButton } from '../components/sheets/SheetPrimaryButton'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { getLocalHostBridge, type LocalAgentAuthSnapshot } from '../orcam/local-host-bridge'
import { emptyAuth } from './local-auth-panel-helpers'
import { localAuthPanelStylesSheet } from './local-auth-panel-styles'

const OPENCODE_PROVIDERS: readonly { id: string; label: string; custom?: true }[] = [
  { id: 'opencode-go', label: 'OpenCode Go' },
  { id: 'anthropic', label: 'Anthropic' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'google', label: 'Google' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'deepseek', label: 'DeepSeek' },
  { id: 'custom', label: '自定义 Provider', custom: true }
]

export function LocalOpenCodeAuthPanel(props: {
  reloadKey: number
  highlighted?: boolean
  onLayout?: (event: LayoutChangeEvent) => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(localAuthPanelStylesSheet)
  const colors = useMobileColors()
  const [auth, setAuth] = useState<LocalAgentAuthSnapshot>(emptyAuth)
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState<{
    providerId: string
    label: string
    custom?: true
  } | null>(null)
  const [customId, setCustomId] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [saving, setSaving] = useState(false)

  const reload = useCallback(async () => {
    try {
      setAuth(await getLocalHostBridge().readAgentAuth())
    } catch {
      // Older native module: leave empty.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload, props.reloadKey])

  const state = auth.agents.opencode
  const credentialOf = (providerId: string) =>
    state?.credentials.find((credential) => credential.providerId === providerId)
  const extraCredentials = (state?.credentials ?? []).filter(
    (credential) => !OPENCODE_PROVIDERS.some((provider) => provider.id === credential.providerId)
  )
  const providerIdForDraft = draft ? (draft.custom ? customId.trim() : draft.providerId) : ''

  const openDraft = (providerId: string, label: string, custom?: true) => {
    setDraft({ providerId, label, ...(custom ? { custom: true as const } : {}) })
    setCustomId(custom ? providerId : '')
    setBaseUrl('')
    setApiKey('')
  }

  const save = async () => {
    if (!draft || saving) {
      return
    }
    const providerId = providerIdForDraft
    if (!providerId) {
      Alert.alert(t('accounts.local.providerRequired', '请填写 Provider 名称'))
      return
    }
    setSaving(true)
    try {
      setAuth(
        await getLocalHostBridge().saveAgentCredential(
          'opencode',
          providerId,
          apiKey.trim(),
          baseUrl.trim()
        )
      )
      setDraft(null)
      setApiKey('')
      setBaseUrl('')
      setCustomId('')
    } catch (reason) {
      Alert.alert(
        t('accounts.local.saveFailed', '保存失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setSaving(false)
    }
  }

  const clear = async (providerId: string) => {
    if (saving) {
      return
    }
    setSaving(true)
    try {
      setAuth(await getLocalHostBridge().clearAgentCredential('opencode', providerId))
      setDraft(null)
    } catch (reason) {
      Alert.alert(
        t('accounts.local.clearFailed', '清除失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <View
      onLayout={props.onLayout}
      style={[styles.section, props.highlighted && styles.sectionFocused]}
    >
      <SectionHeader title="OpenCode" icon={<MobileAgentIcon agentId="opencode" size={14} />} />
      <ListGroup>
        <ListRow
          title={t('accounts.local.authStatus', '认证状态')}
          subtitle={state?.summary ?? undefined}
          leading={<KeyRound size={16} color={colors.textSecondary} />}
          value={
            loading
              ? undefined
              : state?.signedIn
                ? t('accounts.local.signedIn', '已登录')
                : t('accounts.local.signedOut', '未配置')
          }
          accessory={
            loading ? <ActivityIndicator size="small" color={colors.textSecondary} /> : undefined
          }
          valueColor={state?.signedIn ? colors.statusGreen : colors.textMuted}
        />
        {OPENCODE_PROVIDERS.map((provider) => {
          const credential = credentialOf(provider.id)
          return (
            <ListRow
              key={provider.id}
              title={provider.label}
              leading={
                <MobileAgentIcon
                  agentId={provider.id === 'opencode-go' ? 'opencode' : provider.id}
                  size={16}
                />
              }
              value={
                credential?.keyHint
                  ? credential.keyHint
                  : t('accounts.local.configure', '配置 API Key')
              }
              valueColor={credential ? colors.textMuted : colors.accentBlue}
              onPress={() => openDraft(provider.id, provider.label, provider.custom)}
            />
          )
        })}
        {extraCredentials.map((credential) => (
          <ListRow
            key={credential.providerId}
            title={credential.providerId}
            value={credential.keyHint || credential.type}
            valueColor={colors.textMuted}
            onPress={() => openDraft(credential.providerId, credential.providerId, true)}
          />
        ))}
      </ListGroup>
      <Text style={styles.caption}>
        {t(
          'accounts.local.opencodeHint',
          'API Key 写入 PRoot 内 OpenCode 认证配置（~/.local/share/opencode/auth.json），重启新对话后生效。'
        )}
      </Text>
      <BottomDrawer
        visible={draft !== null}
        onClose={() => {
          if (!saving) {
            setDraft(null)
          }
        }}
        dragContentToDismiss={!saving}
      >
        {draft ? (
          <>
            <SheetHeader
              title={draft.label}
              onClose={() => {
                if (!saving) {
                  setDraft(null)
                }
              }}
            />
            <ListGroup style={styles.drawerGroup}>
              {draft.custom ? (
                <TextField
                  value={customId}
                  onChangeText={setCustomId}
                  label={t('accounts.local.providerId', 'Provider ID')}
                  placeholder="my-provider"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!saving}
                />
              ) : null}
              <TextField
                value={apiKey}
                onChangeText={setApiKey}
                label={t('accounts.local.apiKey', 'API Key')}
                placeholder="sk-..."
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                editable={!saving}
              />
              {draft.custom ? (
                <TextField
                  value={baseUrl}
                  onChangeText={setBaseUrl}
                  label={t('accounts.local.baseUrl', 'Base URL（可选）')}
                  placeholder="https://api.example.com/v1"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!saving}
                />
              ) : null}
            </ListGroup>
            <View style={styles.drawerActions}>
              <SheetPrimaryButton
                label={
                  saving
                    ? t('accounts.local.saving', '正在保存…')
                    : t('accounts.local.saveApiKey', '保存 API Key')
                }
                busy={saving}
                disabled={saving || apiKey.trim().length === 0}
                onPress={() => void save()}
              />
              {credentialOf(providerIdForDraft) ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => void clear(providerIdForDraft)}
                  style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
                >
                  <Text style={styles.textButtonDanger}>
                    {t('accounts.local.removeCredential', '清除该 Provider 凭据')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </>
        ) : null}
      </BottomDrawer>
    </View>
  )
}
