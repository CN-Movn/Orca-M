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
  { id: 'deepseek', label: 'DeepSeek API' }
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
  const showAlert = (title: string, message?: string) =>
    Alert.alert(title, message, [{ text: t('common.ok', 'OK') }])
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
    setDraft({
      providerId: '',
      label: t('accounts.local.customProvider', 'Custom provider'),
      custom: true
    })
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
      showAlert(t('accounts.local.providerRequired', 'Enter a provider name.'))
      return
    }
    if (draft.custom && OPENCODE_PRESETS.some((preset) => preset.id === providerId)) {
      showAlert(
        t('accounts.local.reserved', 'Reserved provider ID'),
        t('accounts.local.changeId', 'Choose another provider ID.')
      )
      return
    }
    const existing = credentialOf(providerId)
    if (apiKey.trim().length === 0 && !existing) {
      showAlert(
        t('accounts.local.apiKey', 'API Key'),
        t('accounts.local.needKey', 'Enter an API key.')
      )
      return
    }
    const effectiveBaseUrl = baseUrl.trim() || existing?.baseUrl?.trim() || ''
    if (draft.custom && !effectiveBaseUrl) {
      showAlert(
        t('accounts.local.baseUrlRequired', 'Enter a base URL.'),
        t(
          'accounts.local.baseUrlRequiredDetail',
          'Custom providers need a base URL to call models.'
        )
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
      showAlert(
        t('accounts.local.saveFailed', 'Could not save'),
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
      showAlert(
        t('accounts.local.clearFailed', 'Could not remove credentials'),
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
      dragContentToDismiss={!draft && !saving}
      dismissible={!saving}
      onBackPress={() => {
        if (draft && !saving) {
          resetDraft()
          return true
        }
        return false
      }}
    >
      {draft ? (
        <>
          <SheetHeader
            title={draft.label}
            onBack={{
              label: t('common.back', 'Back'),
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
                  labelAbove
                  value={customId}
                  onChangeText={setCustomId}
                  label="Provider ID"
                  placeholder="my-provider"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!saving}
                />
                <TextField
                  labelAbove
                  value={name}
                  onChangeText={setName}
                  label={t('accounts.local.name', 'Name')}
                  placeholder="My Provider"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!saving}
                />
              </>
            ) : null}
            <TextField
              labelAbove
              value={apiKey}
              onChangeText={setApiKey}
              label={t('accounts.local.apiKey', 'API Key')}
              placeholder={
                existingDraftCredential
                  ? t('accounts.local.keepKey', 'Leave blank to keep the current key')
                  : 'sk-...'
              }
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              editable={!saving}
            />
            {draft.custom ? (
              <>
                <TextField
                  labelAbove
                  value={baseUrl}
                  onChangeText={setBaseUrl}
                  label="Base URL"
                  placeholder="https://api.example.com/v1"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!saving}
                />
                <TextField
                  labelAbove
                  value={defaultModel}
                  onChangeText={setDefaultModel}
                  label={t('accounts.local.defaultModel', 'Default model (optional)')}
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
                  ? t('accounts.local.saving', 'Saving…')
                  : t('accounts.local.saveApiKey', 'Save API key')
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
                  {t('accounts.local.removeCredential', 'Remove provider credentials')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : (
        <>
          <SheetHeader
            title={t('accounts.local.config', 'OpenCode settings')}
            onClose={() => {
              if (!saving) {
                props.onClose()
              }
            }}
          />
          <SectionHeader title={t('accounts.local.presets', 'Built-in providers')} />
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
                      : t('accounts.local.configure', 'Configure API key')
                  }
                  valueColor={credential ? colors.textMuted : colors.accentBlue}
                  onPress={() => openPreset(provider)}
                />
              )
            })}
          </ListGroup>
          <SectionHeader title={t('accounts.local.customProvider', 'Custom provider')} />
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
              title={t('accounts.local.addCustom', 'Add custom provider')}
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
