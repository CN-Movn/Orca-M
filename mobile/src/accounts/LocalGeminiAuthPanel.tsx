import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent
} from 'react-native'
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

export function LocalGeminiAuthPanel(props: {
  reloadKey: number
  highlighted?: boolean
  onLayout?: (event: LayoutChangeEvent) => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(localAuthPanelStylesSheet)
  const colors = useMobileColors()
  const [auth, setAuth] = useState<LocalAgentAuthSnapshot>(emptyAuth)
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const [saving, setSaving] = useState(false)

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

  const state = auth.agents.gemini
  const save = async () => {
    if (saving) {
      return
    }
    setSaving(true)
    try {
      setAuth(await getLocalHostBridge().saveAgentCredential('gemini', 'gemini-api-key', apiKey))
      setApiKey('')
      setOpen(false)
    } catch (reason) {
      Alert.alert(
        t('accounts.local.saveFailed', '保存失败'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setSaving(false)
    }
  }
  const clear = async () => {
    if (saving) {
      return
    }
    setSaving(true)
    try {
      setAuth(await getLocalHostBridge().clearAgentCredential('gemini', 'gemini-api-key'))
      setOpen(false)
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
      <SectionHeader title="Gemini" icon={<MobileAgentIcon agentId="gemini" size={14} />} />
      <ListGroup>
        <ListRow
          title={t('accounts.local.geminiApiKey', 'Gemini API Key')}
          subtitle={state?.summary ?? undefined}
          leading={<MobileAgentIcon agentId="gemini" size={16} />}
          value={
            loading
              ? undefined
              : state?.signedIn
                ? state.credentials[0]?.keyHint || t('accounts.local.signedIn', '已登录')
                : t('accounts.local.configure', '配置 API Key')
          }
          accessory={
            loading ? <ActivityIndicator size="small" color={colors.textSecondary} /> : undefined
          }
          valueColor={state?.signedIn ? colors.textMuted : colors.accentBlue}
          onPress={() => {
            setApiKey('')
            setOpen(true)
          }}
        />
      </ListGroup>
      <Text style={styles.caption}>
        {t(
          'accounts.local.geminiHint',
          '写入 PRoot 内 Gemini CLI 的 ~/.gemini/.env 与 settings.json，供 Gemini CLI / orcad 直接读取。'
        )}
      </Text>
      <BottomDrawer
        visible={open}
        onClose={() => {
          if (!saving) {
            setOpen(false)
          }
        }}
        dragContentToDismiss={!saving}
      >
        <SheetHeader
          title={t('accounts.local.geminiApiKey', 'Gemini API Key')}
          onClose={() => {
            if (!saving) {
              setOpen(false)
            }
          }}
        />
        <ListGroup style={styles.drawerGroup}>
          <TextField
            value={apiKey}
            onChangeText={setApiKey}
            label={t('accounts.local.apiKey', 'API Key')}
            placeholder="AIza..."
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            editable={!saving}
          />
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
          {state?.signedIn ? (
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => void clear()}
              style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
            >
              <Text style={styles.textButtonDanger}>
                {t('accounts.local.removeCredential', '清除该 Provider 凭据')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </BottomDrawer>
    </View>
  )
}
