import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type ViewStyle
} from 'react-native'
import { requireNativeViewManager } from 'expo-modules-core'
import { ArrowLeft, ArrowRight, Globe, Plus, RotateCw, X } from 'lucide-react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useThemedStyles } from '../theme/themed-styles'
import { localWebViewBrowserPaneStylesSheet as stylesSheet } from './local-webview-browser-pane-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import {
  getLocalBrowserModule,
  loadLocalBrowserState,
  normalizeLocalBrowserState,
  ORCAM_LOCAL_BROWSER_STATE_EVENT,
  subscribeLocalBrowserEvent,
  type LocalBrowserState
} from './local-browser-bridge'

type NativeBrowserViewProps = { style?: StyleProp<ViewStyle> }

const NativeBrowserView =
  Platform.OS === 'android'
    ? requireNativeViewManager<NativeBrowserViewProps>('OrcaMLocalBrowser')
    : null

export function LocalWebViewBrowserPane({
  onClose,
  overlay = false
}: {
  worktreeId?: string
  onClose?: () => void
  overlay?: boolean
}): React.JSX.Element {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const [state, setState] = useState<LocalBrowserState>({
    tabs: [],
    activeTabId: null,
    pendingDialog: null
  })
  const [address, setAddress] = useState('')
  const [addressFocused, setAddressFocused] = useState(false)
  const [dialogText, setDialogText] = useState('')
  const [busy, setBusy] = useState(false)
  const addressRef = useRef<TextInputInstance>(null)
  const activeTab =
    state.tabs.find((tab) => tab.browserPageId === state.activeTabId) ??
    state.tabs.find((tab) => tab.active)
  const activeTabId = activeTab?.browserPageId ?? null
  const activeUrl = activeTab?.url ?? ''

  useEffect(() => {
    let active = true
    void loadLocalBrowserState().then((next) => {
      if (active) {
        setState(next)
      }
    })
    const unsubscribe = subscribeLocalBrowserEvent(ORCAM_LOCAL_BROWSER_STATE_EVENT, (payload) => {
      if (active) {
        setState(normalizeLocalBrowserState(payload))
      }
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!addressFocused) {
      setAddress(activeUrl === 'about:blank' ? '' : activeUrl)
    }
  }, [activeUrl, addressFocused])

  useEffect(() => {
    if (state.pendingDialog) {
      setDialogText(state.pendingDialog.defaultValue ?? '')
    }
  }, [state.pendingDialog])

  const run = useCallback(async (operation: () => Promise<unknown>) => {
    setBusy(true)
    try {
      const result = await operation()
      if (result && typeof result === 'object' && 'tabs' in (result as Record<string, unknown>)) {
        setState(normalizeLocalBrowserState(result))
      }
    } catch {
      // Native bridge failures surface as an unchanged state; keep the pane usable.
    } finally {
      setBusy(false)
    }
  }, [])

  const module = getLocalBrowserModule()

  const submitAddress = () => {
    const target = address.trim()
    if (!target || !module) {
      return
    }
    setAddressFocused(false)
    void run(async () => {
      if (activeTabId) {
        return module.navigate(target)
      }
      return module.openTab(target)
    })
  }

  const openBlankTab = () => {
    if (!module) {
      return
    }
    void run(() => module.openTab('about:blank')).then(() => {
      setTimeout(() => setAddressFocused(true), 120)
    })
  }

  const acceptDialog = () => {
    if (!module || !state.pendingDialog) {
      return
    }
    void run(() => module.answerDialog(true, dialogText))
  }

  const dismissDialog = () => {
    if (!module || !state.pendingDialog) {
      return
    }
    void run(() => module.answerDialog(false, ''))
  }

  return (
    <View style={[styles.container, overlay && styles.overlayContainer]}>
      <View style={styles.statusBar}>
        <View style={styles.statusLeft}>
          <View style={styles.liveDot} />
          <Text style={styles.statusTitle} numberOfLines={1}>
            {t('orcam.browser.builtIn', 'Built-in browser')}
          </Text>
          <Text style={styles.statusHint} numberOfLines={1}>
            {t('orcam.browser.takeover', 'Tap or type directly to take over')}
          </Text>
        </View>
        {onClose ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close', 'Close')}
            onPress={onClose}
            hitSlop={10}
            style={styles.iconButton}
          >
            <X size={20} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.navRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('orcam.browser.back', 'Back')}
          disabled={!activeTab?.canGoBack || busy}
          onPress={() => void run(async () => module?.goBack())}
          style={styles.iconButton}
        >
          <ArrowLeft
            size={20}
            color={activeTab?.canGoBack ? colors.textPrimary : colors.textMuted}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('orcam.browser.forward', 'Forward')}
          disabled={!activeTab?.canGoForward || busy}
          onPress={() => void run(async () => module?.goForward())}
          style={styles.iconButton}
        >
          <ArrowRight
            size={20}
            color={activeTab?.canGoForward ? colors.textPrimary : colors.textMuted}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('orcam.browser.reload', 'Reload')}
          disabled={!activeTab || busy}
          onPress={() => void run(async () => module?.reload())}
          style={styles.iconButton}
        >
          <RotateCw size={18} color={activeTab ? colors.textPrimary : colors.textMuted} />
        </Pressable>
        <View style={styles.addressBox}>
          <Globe size={15} color={colors.textMuted} />
          {addressFocused ? (
            <TextInput
              ref={addressRef}
              autoFocus
              value={address}
              onChangeText={setAddress}
              onFocus={() => setAddressFocused(true)}
              onBlur={() => setAddressFocused(false)}
              onSubmitEditing={submitAddress}
              placeholder={t('orcam.browser.addressPlaceholder', 'Search or enter address')}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              selectTextOnFocus
              style={styles.addressInput}
              accessibilityLabel={t('orcam.browser.address', 'Address')}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('orcam.browser.address', 'Address')}
              onPress={() => setAddressFocused(true)}
              style={{ flex: 1, justifyContent: 'center', minWidth: 0 }}
            >
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.addressInput, { flex: 0 }, !address && { color: colors.textMuted }]}
              >
                {address || t('orcam.browser.addressPlaceholder', 'Search or enter address')}
              </Text>
            </Pressable>
          )}
          {busy ? <ActivityIndicator size="small" color={colors.textMuted} /> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('orcam.browser.go', 'Go')}
          onPress={submitAddress}
          style={styles.goButton}
        >
          <Text style={styles.goText}>{t('orcam.browser.go', 'Go')}</Text>
        </Pressable>
      </View>

      <View style={styles.tabsRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsContent}
        >
          {state.tabs.map((tab) => {
            const selected = tab.browserPageId === activeTabId
            return (
              <View
                key={tab.browserPageId}
                style={[styles.tabChip, selected && styles.tabChipActive]}
              >
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => void run(async () => module?.switchTab(tab.browserPageId))}
                  style={styles.tabLabelButton}
                >
                  {tab.loading ? <ActivityIndicator size="small" color={colors.textMuted} /> : null}
                  <Text
                    numberOfLines={1}
                    style={[styles.tabLabel, selected && styles.tabLabelActive]}
                  >
                    {tab.title && tab.title !== 'about:blank'
                      ? tab.title
                      : tab.url && tab.url !== 'about:blank'
                        ? tab.url
                        : t('orcam.browser.newTabTitle', 'New tab')}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('orcam.browser.closeTab', 'Close tab')}
                  hitSlop={6}
                  onPress={() => void run(async () => module?.closeTab(tab.browserPageId))}
                  style={styles.tabClose}
                >
                  <X size={13} color={colors.textMuted} />
                </Pressable>
              </View>
            )
          })}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('orcam.browser.newTab', 'New tab')}
          onPress={openBlankTab}
          style={styles.newTabButton}
        >
          <Plus size={18} color={colors.textPrimary} />
        </Pressable>
      </View>

      <View style={styles.webArea}>
        {NativeBrowserView ? <NativeBrowserView style={styles.webView} /> : null}
        {state.tabs.length === 0 ? (
          <View style={styles.emptyState}>
            <Globe size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>
              {t('orcam.browser.emptyTitle', 'No page open yet')}
            </Text>
            <Text style={styles.emptyBody}>
              {t(
                'orcam.browser.emptyBody',
                'Open a page here, or ask a bot to browse the web; you can take over at any time.'
              )}
            </Text>
            <Pressable accessibilityRole="button" onPress={openBlankTab} style={styles.emptyButton}>
              <Text style={styles.emptyButtonText}>
                {t('orcam.browser.openPage', 'Open a new tab')}
              </Text>
            </Pressable>
          </View>
        ) : null}
        {state.pendingDialog ? (
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>
              {t('orcam.browser.dialogTitle', 'This page says')}
            </Text>
            <Text style={styles.dialogMessage}>{state.pendingDialog.message}</Text>
            {state.pendingDialog.type === 'prompt' ? (
              <TextInput
                value={dialogText}
                onChangeText={setDialogText}
                placeholder={t('orcam.browser.dialogPlaceholder', 'Enter a response')}
                placeholderTextColor={colors.textMuted}
                style={styles.dialogInput}
              />
            ) : null}
            <View style={styles.dialogActions}>
              <Pressable
                accessibilityRole="button"
                onPress={dismissDialog}
                style={[styles.dialogButton, styles.dialogCancel]}
              >
                <Text style={styles.dialogCancelText}>{t('common.cancel', 'Cancel')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={acceptDialog}
                style={[styles.dialogButton, styles.dialogAccept]}
              >
                <Text style={styles.dialogAcceptText}>{t('common.ok', 'OK')}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  )
}
