import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { BackHandler, Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { LIST_LEADING_INSET, ListGroup, ListRow } from '../components/list/ListGroup'
import { MobileSearchField } from '../components/controls/MobileSearchField'
import { SettingsNavBar } from '../settings/settings-screen-frame'
import { useMobileTranslation, useMobileUiLocale } from '../i18n/use-mobile-translation'
import { radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { filterOrcamSettings, ORCAM_SETTINGS_ITEM_COUNT } from './settings-tree'
import { OrcaMEmptyIllustration, OrcaMIcon, type OrcaMIconName } from './ui/orcam-icon-adapter'

export function OrcamSettingsTreeScreen() {
  const t = useMobileTranslation()
  const locale = useMobileUiLocale()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const [query, setQuery] = useState('')
  const zh = locale.startsWith('zh')
  const filtered = useMemo(() => filterOrcamSettings(query), [query])
  const totalVisible = useMemo(
    () => filtered.reduce((sum, group) => sum + group.items.length, 0),
    [filtered]
  )

  const goBack = useCallback(() => {
    if (query) {
      setQuery('')
      return
    }
    router.back()
  }, [query, router])

  useFocusEffect(
    useCallback(() => {
      if (!query) {
        return undefined
      }
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setQuery('')
        return true
      })
      return () => subscription.remove()
    }, [query])
  )

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.barContainer}>
        <SettingsNavBar title={t('common.settings', '设置')} onBack={goBack} />
      </View>
      <View style={styles.searchWrap}>
        <MobileSearchField
          value={query}
          onChangeText={setQuery}
          placeholder={t(
            'orcam.settings.searchPlaceholder',
            '搜索全部设置，如 智能体、MCP、Git、orca.yaml'
          )}
          accessibilityLabel={t('orcam.settings.searchLabel', '搜索全部设置')}
          onClear={() => setQuery('')}
          clearAccessibilityLabel={t('orcam.settings.clearSearch', '清除搜索')}
          returnKeyType="search"
          style={styles.searchField}
        />
        <View style={styles.metaRow}>
          <Text style={styles.metaText}>
            {query.trim()
              ? t('orcam.settings.searchCount', '找到 {{count}} 项匹配', {
                  count: totalVisible
                })
              : t('orcam.settings.allCount', '{{count}} 项本机适用设置 · 中英文与别名实时搜索', {
                  count: ORCAM_SETTINGS_ITEM_COUNT
                })}
          </Text>
        </View>
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {filtered.length === 0 ? (
          <View style={styles.emptyCard} accessibilityRole="alert">
            <OrcaMEmptyIllustration kind="search" size={64} />
            <Text style={styles.emptyTitle}>
              {t('orcam.settings.emptyTitle', '未找到匹配的设置')}
            </Text>
            <Text style={styles.emptyBody}>
              {t('orcam.settings.emptyBody', '试试“外观”“智能体”“MCP”“Git”或“orca.yaml”。')}
            </Text>
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.emptyClear, pressed && styles.pressed]}
            >
              <Text style={styles.emptyClearText}>
                {t('orcam.settings.clearSearch', '清除搜索')}
              </Text>
            </Pressable>
          </View>
        ) : (
          filtered.map((group) => (
            <View key={group.id} style={styles.groupBlock}>
              <Text style={styles.groupTitle} accessibilityRole="header">
                {zh ? group.titleZh : group.titleEn}
              </Text>
              <ListGroup separatorInset={LIST_LEADING_INSET}>
                {group.items.map((item) => (
                  <ListRow
                    key={item.id}
                    title={zh ? item.titleZh : item.titleEn}
                    subtitle={zh ? item.descriptionZh : item.descriptionEn}
                    subtitleLines={2}
                    leading={
                      <OrcaMIcon
                        name={item.icon as OrcaMIconName}
                        size={19}
                        color={colors.textSecondary}
                      />
                    }
                    navigates
                    onPress={() => router.push(item.route)}
                  />
                ))}
              </ListGroup>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  container: { flex: 1, backgroundColor: colors.groupedPage },
  barContainer: { backgroundColor: colors.groupedPage },
  searchWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: colors.groupedPage
  },
  searchField: {
    borderRadius: radii.control,
    backgroundColor: colors.sheetGroup,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    shadowOpacity: 0,
    elevation: 0
  },
  metaRow: { paddingTop: spacing.xs, paddingHorizontal: spacing.xs },
  metaText: { ...type.meta, color: colors.textMuted },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, gap: spacing.lg },
  groupBlock: { gap: spacing.xs },
  groupTitle: {
    ...type.sectionHeader,
    color: colors.textSecondary,
    paddingHorizontal: spacing.xs,
    paddingTop: spacing.xs
  },
  emptyCard: {
    marginTop: spacing.lg,
    padding: spacing.xl,
    borderRadius: radii.surface,
    backgroundColor: colors.sheetGroup,
    alignItems: 'center',
    gap: spacing.sm
  },
  emptyTitle: { ...type.rowTitle, color: colors.textPrimary, fontWeight: '600' },
  emptyBody: { ...type.footnote, color: colors.textSecondary, textAlign: 'center' },
  emptyClear: {
    marginTop: spacing.xs,
    minHeight: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  emptyClearText: { ...type.footnote, color: colors.bgBase, fontWeight: '600' },
  pressed: { opacity: 0.72 }
}))
