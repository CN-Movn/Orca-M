import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native'
import { KeyRound, Plus } from 'lucide-react-native'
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

const OPENCODE_PRESETS: readonly { id: string; label: string }[] = [
  { id: 'opencode-go', label: 'OpenCode Go' },
  { id: 'deepseek', label: 'DeepSeek 官方 API' }
]

type Draft = {
  providerId: string
  label: string
  custom: boolean
}

export function LocalOpenCodeConfigSheet(props: {
  visible: boolean
  onClose: () => void
  onChanged?: () => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(localAuthPanelStylesSheet)
  const colors = useMobileColors()
  const [auth, setAuth] = useState<LocalAgentAuthSnapshot>(emptyAuth)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [customId, setCustomId] = useState('')
  const [name, setName] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [defaultModel, setDefaultModel] = useState('')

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
    if (!props.visible) {
      setDraft(null)
      return
    }
    void reload()
  }, [props.visible, reload])

  const state = auth.agents.opencode
  const credentialOf = (providerId: string) =>
    state?.credentials.find((credential) => credential.providerId === providerId)
  const customCredentials = (state?.credentials ?? []).filter(
    (credential) => !OPENCODE_PRESETS.some((preset) => preset.id === credential.providerId)
  )

  const resetDraft = () => {
    setDraft(null)
    setCustomId('')
    setName('')
    setBaseUrl('')
    setApiKey('')
    setDefaultModel('')
  }

  const openPreset = (provider: { id: string; label: string }) => {
    setDraft({ providerId: provider.id, label: provider.label, custom: false })
    setCustomId(provider.id)
    setName('')
    setBaseUrl('')
    setApiKey('')
    setDefaultModel('')
  }

  const openCustom = (
    credential?: LocalAgentAuthSnapshot['agents'][string]['credentials'][number]
  ) => {
    if (credential) {
      setDraft({
        providerId: credential.providerId,
        label: credential.name || credential.providerId,
        custom: true
      })
      setCustomId(credential.providerId)
      setName(credential.name || credential.providerId)
      setBaseUrl(credential.baseUrl || '')
      setDefaultModel(credential.defaultModel || '')
      setApiKey('')
      return
    }
    setDraft({ providerId: '', label: '自定义 Provider', custom: true })
    setCustomId('')
    setName('')
    setBaseUrl('')
    setApiKey('')
    setDefaultModel('')
  }

  const save = async () => {
    if (!draft || saving) {
      return
    }
    const providerId = draft.custom ? customId.trim() : draft.providerId
    if (!providerId) {
      Alert.alert(t('accounts.local.providerRequired', '请填写 Provider 名称'))
      return
    }
    if (draft.custom && OPENCODE_PRESETS.some((preset) => preset.id === providerId)) {
      Alert.alert('Provider ID 已被内置项占用', '请使用其他 Provider ID')
      return
    }
    const existing = credentialOf(providerId)
    if (apiKey.trim().length === 0 && !existing) {
      Alert.alert(t('accounts.local.apiKey', 'API Key'), '请填写 API Key')
      return
    }
    const effectiveBaseUrl = baseUrl.trim() || existing?.baseUrl?.trim() || ''
    if (draft.custom && !effectiveBaseUrl) {
      Alert.alert(
        t('accounts.local.baseUrlRequired', '请填写 Base URL'),
        t('accounts.local.baseUrlRequiredDetail', '自定义 Provider 需要 Base URL 才能调用模型')
      )
      return
    }
    setSaving(true)
    try {
      setAuth(
        await getLocalHostBridge().saveAgentCredential(
          'opencode',
          providerId,
          apiKey.trim(),
          draft.custom ? effectiveBaseUrl : null,
          draft.custom ? name.trim() || providerId : null,
          draft.custom ? defaultModel.trim() : null
        )
      )
      resetDraft()
      props.onChanged?.()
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
      resetDraft()
      props.onChanged?.()
    } catch (reason) {
      Alert.alert(
        t('accounts.local.clearFailed', '清除失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setSaving(false)
    }
  }

  const existingDraftCredential = draft ? credentialOf(draft.providerId) : undefined

  return (
    <BottomDrawer
      visible={props.visible}
      onClose={() => {
        if (!saving) {
          if (draft) {
            resetDraft()
          } else {
            props.onClose()
          }
        }
      }}
      dragContentToDismiss={!saving}
    >
      {draft ? (
        <>
          <SheetHeader
            title={draft.label}
            onBack={{
              label: t('common.back', '返回'),
              onPress: () => {
                if (!saving) {
                  resetDraft()
                }
              }
            }}
          />
          <ListGroup style={styles.drawerGroup}>
            {draft.custom ? (
              <>
                <TextField
                  value={customId}
                  onChangeText={setCustomId}
                  label="Provider ID"
                  placeholder="my-provider"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!saving}
                />
                <TextField
                  value={name}
                  onChangeText={setName}
                  label="名称"
                  placeholder="My Provider"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!saving}
                />
              </>
            ) : null}
            <TextField
              value={apiKey}
              onChangeText={setApiKey}
              label="API Key"
              placeholder={existingDraftCredential ? '留空保持当前密钥' : 'sk-...'}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              editable={!saving}
            />
            {draft.custom ? (
              <>
                <TextField
                  value={baseUrl}
                  onChangeText={setBaseUrl}
                  label="Base URL"
                  placeholder="https://api.example.com/v1"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!saving}
                />
                <TextField
                  value={defaultModel}
                  onChangeText={setDefaultModel}
                  label="默认模型（可选）"
                  placeholder="model-id"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!saving}
                />
              </>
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
              disabled={saving || (apiKey.trim().length === 0 && !existingDraftCredential)}
              onPress={() => void save()}
            />
            {existingDraftCredential ? (
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => void clear(draft.providerId)}
                style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
              >
                <Text style={styles.textButtonDanger}>
                  {t('accounts.local.removeCredential', '删除该 Provider 凭据')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : (
        <>
          <SheetHeader
            title="OpenCode 配置"
            onClose={() => {
              if (!saving) {
                props.onClose()
              }
            }}
          />
          <SectionHeader title="内置 Provider" />
          <ListGroup style={styles.drawerGroup}>
            {OPENCODE_PRESETS.map((provider) => {
              const credential = credentialOf(provider.id)
              return (
                <ListRow
                  key={provider.id}
                  title={provider.label}
                  leading={
                    <KeyRound
                      size={16}
                      color={credential ? colors.statusGreen : colors.textSecondary}
                    />
                  }
                  value={
                    credential?.keyHint
                      ? credential.keyHint
                      : t('accounts.local.configure', '配置 API Key')
                  }
                  valueColor={credential ? colors.textMuted : colors.accentBlue}
                  onPress={() => openPreset(provider)}
                />
              )
            })}
          </ListGroup>
          <SectionHeader title="自定义 Provider" />
          <ListGroup style={styles.drawerGroup}>
            {customCredentials.map((credential) => (
              <ListRow
                key={credential.providerId}
                title={credential.name || credential.providerId}
                subtitle={
                  [credential.providerId, credential.baseUrl, credential.defaultModel]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                leading={<KeyRound size={16} color={colors.statusGreen} />}
                value={credential.keyHint || credential.type}
                valueColor={colors.textMuted}
                onPress={() => openCustom(credential)}
              />
            ))}
            <ListRow
              title="添加自定义 Provider"
              leading={<Plus size={18} color={colors.accentBlue} strokeWidth={2.2} />}
              accent
              onPress={() => openCustom()}
            />
          </ListGroup>
          {loading ? <ActivityIndicator color={colors.textSecondary} /> : null}
        </>
      )}
    </BottomDrawer>
  )
}

export function openCodeProviderLabel(providerId: string, name?: string | null): string {
  if (providerId === 'opencode-go') {
    return 'OpenCode Go'
  }
  if (providerId === 'deepseek') {
    return 'DeepSeek'
  }
  return name?.trim() || providerId
}
