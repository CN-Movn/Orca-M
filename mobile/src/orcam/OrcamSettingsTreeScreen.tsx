import { useFocusEffect, useRouter } from 'expo-router'
import { memo, useCallback, useMemo, useState } from 'react'
import { BackHandler, Pressable, ScrollView, SectionList, Text, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { LIST_LEADING_INSET, ListGroup, ListRow } from '../components/list/ListGroup'
import { MobileSearchField } from '../components/controls/MobileSearchField'
import { SettingsNavBar } from '../settings/settings-screen-frame'
import { useMobileTranslation, useMobileUiLocale } from '../i18n/use-mobile-translation'
import { radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { filterOrcamSettings, type OrcamSettingsItem } from './settings-tree'
import { OrcaMEmptyIllustration, OrcaMIcon, type OrcaMIconName } from './ui/orcam-icon-adapter'

const SettingsTreeRow = memo(function SettingsTreeRow(props: {
  item: OrcamSettingsItem
  zh: boolean
  onOpen: (route: string) => void
}) {
  const { item, zh, onOpen } = props
  const colors = useMobileColors()
  const handlePress = useCallback(() => onOpen(item.route), [item.route, onOpen])
  return (
    <ListRow
      title={zh ? item.titleZh : item.titleEn}
      leading={
        <OrcaMIcon name={item.icon as OrcaMIconName} size={19} color={colors.textSecondary} />
      }
      navigates
      onPress={handlePress}
    />
  )
})

export function OrcamSettingsTreeScreen() {
  const t = useMobileTranslation()
  const locale = useMobileUiLocale()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const styles = useThemedStyles(stylesSheet)
  const [query, setQuery] = useState('')
  const zh = locale.startsWith('zh')
  const filtered = useMemo(() => filterOrcamSettings(query), [query])
  const openRoute = useCallback((route: string) => router.push(route), [router])
  const sections = useMemo(
    () =>
      filtered.map((group, index) => ({
        key: group.id,
        index,
        last: index === filtered.length - 1,
        group,
        data: [group] as const
      })),
    [filtered]
  )
  const renderSectionHeader = useCallback(
    ({ section }: { section: (typeof sections)[number] }) => (
      <Text style={styles.groupTitle} accessibilityRole="header">
        {zh ? section.group.titleZh : section.group.titleEn}
      </Text>
    ),
    [styles.groupTitle, zh]
  )
  const renderSectionItem = useCallback(
    ({ item }: { item: (typeof sections)[number]['group'] }) => (
      <ListGroup separatorInset={LIST_LEADING_INSET}>
        {item.items.map((entry) => (
          <SettingsTreeRow key={entry.id} item={entry} zh={zh} onOpen={openRoute} />
        ))}
      </ListGroup>
    ),
    [openRoute, zh]
  )
  const renderSectionFooter = useCallback(
    ({ section }: { section: (typeof sections)[number] }) =>
      section.last ? null : <View style={styles.groupGap} />,
    [styles.groupGap]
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
        <SettingsNavBar title={t('common.settings', 'Settings')} onBack={goBack} />
      </View>
      <View style={styles.searchWrap}>
        <MobileSearchField
          value={query}
          onChangeText={setQuery}
          placeholder={t('orcam.settings.searchPlaceholder', 'Search settings, agents, MCP or Git')}
          accessibilityLabel={t('orcam.settings.searchLabel', 'Search all settings')}
          onClear={() => setQuery('')}
          clearAccessibilityLabel={t('orcam.settings.clearSearch', 'Clear search')}
          returnKeyType="search"
          style={styles.searchField}
        />
      </View>
      {filtered.length === 0 ? (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.emptyCard} accessibilityRole="alert">
            <OrcaMEmptyIllustration kind="search" size={64} />
            <Text style={styles.emptyTitle}>
              {t('orcam.settings.emptyTitle', 'No matching settings')}
            </Text>
            <Text style={styles.emptyBody}>
              {t(
                'orcam.settings.emptyBody',
                'Try “Appearance”, “Agents”, “MCP”, “Git” or “orca.yaml”.'
              )}
            </Text>
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.emptyClear, pressed && styles.pressed]}
            >
              <Text style={styles.emptyClearText}>
                {t('orcam.settings.clearSearch', 'Clear search')}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(group) => group.id}
          renderSectionHeader={renderSectionHeader}
          renderItem={renderSectionItem}
          renderSectionFooter={renderSectionFooter}
          initialNumToRender={10}
          maxToRenderPerBatch={5}
          windowSize={5}
          removeClippedSubviews
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + spacing.xl }
          ]}
        />
      )}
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
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.lg
  },
  listContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  groupGap: { height: spacing.lg },
  groupTitle: {
    ...type.sectionHeader,
    color: colors.textSecondary,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs
  },
  emptyCard: {
    marginTop: spacing.lg,
    padding: spacing.lg,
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
