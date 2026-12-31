import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextInputInstance
} from 'react-native'
import { Globe, Plus, X } from 'lucide-react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useThemedStyles } from '../theme/themed-styles'
import { localWebViewBrowserPaneStylesSheet as stylesSheet } from './local-webview-browser-pane-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useNativeVerbs } from '../mobile-web-shell/bridge/native-capabilities/use-native-verbs'
import type { BridgeLocalBrowserState } from '../mobile-web-shell/bridge/native-capabilities/bridge-local-browser-verbs'

const EMPTY_STATE: BridgeLocalBrowserState = { tabs: [], activeTabId: null }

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
  const verbs = useNativeVerbs()
  const [state, setState] = useState<BridgeLocalBrowserState>(EMPTY_STATE)
  const [address, setAddress] = useState('')
  const [addressFocused, setAddressFocused] = useState(false)
  const [busy, setBusy] = useState(false)
  const addressRef = useRef<TextInputInstance>(null)
  const autoOpened = useRef(false)
  const activeTab =
    state.tabs.find((tab) => tab.browserPageId === state.activeTabId) ??
    state.tabs.find((tab) => tab.active)
  const activeUrl = activeTab?.url ?? ''

  useEffect(() => {
    if (!addressFocused) {
      setAddress(activeUrl === 'about:blank' ? '' : activeUrl)
    }
  }, [activeUrl, addressFocused])

  const refresh = useCallback(async () => {
    if (!verbs.canUseLocalBrowser) {
      return
    }
    try {
      const next = await verbs.localBrowserState()
      setState((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next))
    } catch {
      // Older shells or transient bridge failures leave the last known state visible.
    }
  }, [verbs])

  useEffect(() => {
    if (!verbs.canUseLocalBrowser) {
      return
    }
    let mounted = true
    void refresh()
    const timer = setInterval(() => {
      if (mounted) {
        void refresh()
      }
    }, 1000)
    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [verbs.canUseLocalBrowser, refresh])

  useEffect(() => {
    if (!verbs.canUseLocalBrowser || autoOpened.current) {
      return
    }
    autoOpened.current = true
    void verbs
      .openLocalBrowser()
      .then((next) => setState(next))
      .catch(() => {})
  }, [verbs])

  const run = useCallback(async (operation: () => Promise<BridgeLocalBrowserState>) => {
    setBusy(true)
    try {
      setState(await operation())
    } catch {
      // Refusals leave the pane usable with its last state.
    } finally {
      setBusy(false)
    }
  }, [])

  const submitAddress = () => {
    const target = address.trim()
    if (!target || !verbs.canUseLocalBrowser) {
      return
    }
    setAddressFocused(false)
    void run(() =>
      activeTab ? verbs.navigateLocalBrowser(target) : verbs.openLocalBrowserTab(target)
    )
  }

  const openBlankTab = () => {
    if (!verbs.canUseLocalBrowser) {
      return
    }
    void run(() => verbs.openLocalBrowserTab('about:blank')).then(() => {
      setTimeout(() => addressRef.current?.focus(), 120)
    })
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
        <View style={styles.addressBox}>
          <Globe size={15} color={colors.textMuted} />
          <TextInput
            ref={addressRef}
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
            const selected = tab.browserPageId === activeTab?.browserPageId
            return (
              <View
                key={tab.browserPageId}
                style={[styles.tabChip, selected && styles.tabChipActive]}
              >
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => void run(() => verbs.switchLocalBrowserTab(tab.browserPageId))}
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
                  onPress={() => void run(() => verbs.closeLocalBrowserTab(tab.browserPageId))}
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
        ) : (
          <View style={styles.emptyState}>
            <Globe size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>
              {t('orcam.browser.pageOpenTitle', 'Page open in built-in browser')}
            </Text>
            <Text style={styles.emptyBody} numberOfLines={2}>
              {activeTab?.title || activeUrl}
            </Text>
            {activeUrl && activeUrl !== 'about:blank' ? (
              <Text style={styles.emptyBody} numberOfLines={2}>
                {activeUrl}
              </Text>
            ) : null}
            <Text style={styles.emptyBody}>
              {t(
                'orcam.browser.pageOpenBody',
                'Tap to open the page, switch tabs, or enter a new address.'
              )}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void run(() => verbs.openLocalBrowser())}
              style={styles.emptyButton}
            >
              <Text style={styles.emptyButtonText}>
                {t('orcam.browser.openBrowser', 'Open built-in browser')}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  )
}
