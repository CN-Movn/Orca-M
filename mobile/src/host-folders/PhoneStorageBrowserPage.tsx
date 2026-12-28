// Local Android project folder picker: browses the phone's shared storage mapped at /sdcard.
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native'
import { ArrowUp, Folder, FolderGit2, FolderOpen, FolderPlus } from 'lucide-react-native'
import { MobileStateView } from '../components/feedback/MobileStateView'
import { LIST_LEADING_INSET, ListGroup, ListRow, SectionHeader } from '../components/list/ListGroup'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { SheetPrimaryButton } from '../components/sheets/SheetPrimaryButton'
import { TextField } from '../components/composer-input/TextField'
import { groupFieldStylesSheet } from '../components/composer-input/composer-input-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useBackClaim } from '../navigation/use-back-claim'
import { getLocalHostBridge } from '../orcam/local-host-bridge'
import { DEFAULT_PROJECTS_ROOT, normalizeLocalRootPath } from '../orcam/orcam-project-path'
import { feedback, radii, spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { HostFolder } from './HostFolderBrowserPage'

const SDCARD_ROOT = '/sdcard'

function parentOf(path: string): string | null {
  const normalized = normalizeLocalRootPath(path) ?? DEFAULT_PROJECTS_ROOT
  if (normalized === SDCARD_ROOT) {
    return null
  }
  const parent = normalized.slice(0, normalized.lastIndexOf('/')) || '/'
  return parent === '/' ? SDCARD_ROOT : parent
}

function baseNameOf(path: string): string {
  const normalized = normalizeLocalRootPath(path) ?? SDCARD_ROOT
  if (normalized === SDCARD_ROOT) {
    return '手机存储'
  }
  return normalized.slice(normalized.lastIndexOf('/') + 1) || normalized
}

export function PhoneStorageBrowserPage(props: {
  onBack: () => void
  onPick: (folder: HostFolder) => void
  pickLabel?: (folder: HostFolder) => string
  startPath?: string
  markingGitRepos?: boolean
  picking?: boolean
  pickError?: string | null
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const fieldStyles = useThemedStyles(groupFieldStylesSheet)
  const [path, setPath] = useState(() => {
    const start = normalizeLocalRootPath(props.startPath)
    return start && (start === SDCARD_ROOT || start.startsWith(`${SDCARD_ROOT}/`))
      ? start
      : DEFAULT_PROJECTS_ROOT
  })
  const [entries, setEntries] = useState<{ name: string; isGitRepo: boolean }[]>([])
  const [pathIsGitRepo, setPathIsGitRepo] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [opening, setOpening] = useState<string | null>(null)
  const [accessGranted, setAccessGranted] = useState(true)
  const [creating, setCreating] = useState(false)
  const [folderName, setFolderName] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const navigation = useRef(0)
  const currentPath = useRef(path)
  currentPath.current = path

  const readAccess = useCallback(async () => {
    try {
      const access = await getLocalHostBridge().getPhoneStorageAccess()
      setAccessGranted(access.granted)
    } catch {
      setAccessGranted(true)
    }
  }, [])

  const open = useCallback(async (next: string, rowKey: string, replace = false) => {
    const at = ++navigation.current
    setOpening(rowKey)
    setError(null)
    setCreateError(null)
    try {
      const listing = await getLocalHostBridge().listPhoneDirectories(next)
      if (at !== navigation.current) {
        return
      }
      setPath(listing.path)
      setPathIsGitRepo(listing.isGitRepo === true)
      setEntries(
        listing.entries
          .filter((entry) => entry.isDirectory)
          .map((entry) => ({ name: entry.name, isGitRepo: entry.isGitRepo }))
      )
      if (replace) {
        setCreating(false)
        setFolderName('')
      }
    } catch (reason) {
      if (at === navigation.current) {
        setError(reason instanceof Error ? reason.message : String(reason))
      }
    } finally {
      if (at === navigation.current) {
        setOpening(null)
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    let active = true
    void readAccess().then(() => {
      if (active) {
        void open(currentPath.current, 'init', true)
      }
    })
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        return
      }
      void readAccess().then(() => {
        if (active) {
          void open(currentPath.current, 'refresh', false)
        }
      })
    })
    return () => {
      active = false
      subscription.remove()
    }
    // Only the initial path opens the first folder; later changes use open().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useBackClaim(
    path !== SDCARD_ROOT
      ? () => {
          const parent = parentOf(path)
          if (parent) {
            void open(parent, '..', true)
          }
          return true
        }
      : null
  )

  const requestAccess = () => {
    void getLocalHostBridge()
      .openPhoneStorageSettings()
      .catch(() => undefined)
  }

  const quickPlaces = [
    { path: '/sdcard/Download', label: t('hostFolders.phoneDownload', '手机下载') },
    { path: '/sdcard/Documents', label: t('hostFolders.phoneDocuments', '手机文档') },
    { path: SDCARD_ROOT, label: t('hostFolders.phoneRoot', '手机根目录') }
  ]

  const choose = (target = path) => {
    const normalized = normalizeLocalRootPath(target) ?? path
    const baseName = baseNameOf(normalized)
    props.onPick({
      path: normalized,
      name: baseName,
      baseName,
      shown: normalized,
      count: entries.length,
      isGitRepo: pathIsGitRepo
    })
  }

  const submitNewFolder = async () => {
    const name = folderName.trim()
    if (!name || createBusy) {
      return
    }
    setCreateBusy(true)
    setCreateError(null)
    try {
      const made = await getLocalHostBridge().createPhoneDirectory(path, name)
      setFolderName('')
      setCreating(false)
      await open(made.path, '..')
    } catch (reason) {
      setCreateError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setCreateBusy(false)
    }
  }

  const parent = parentOf(path)
  const busy = opening !== null || props.picking === true
  return (
    <View style={styles.page}>
      <SheetHeader
        title={t('hostFolders.chooseFolderTitle', '选择文件夹')}
        subtitle={t('hostFolders.phoneStorage', '手机存储')}
        onBack={{ label: t('common.back', 'Back'), onPress: props.onBack }}
      />
      <View style={styles.quickRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickContent}
        >
          {quickPlaces.map((place) => {
            const selected = path === place.path
            return (
              <Pressable
                key={place.path}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => void open(place.path, `quick:${place.path}`, true)}
                style={({ pressed }) => [
                  styles.chip,
                  selected && styles.chipSelected,
                  pressed && styles.pressed
                ]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                  {place.label}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      </View>
      {!accessGranted ? (
        <View style={styles.permissionBanner}>
          <Text style={styles.permissionText}>
            {t('hostFolders.storageAccessHint', '需要允许访问手机存储才能浏览并新建项目目录')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={requestAccess}
            style={({ pressed }) => [styles.permissionButton, pressed && styles.pressed]}
          >
            <Text style={styles.permissionButtonText}>
              {t('hostFolders.storageAccessAction', '去授权')}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <SectionHeader
        first
        clipMiddle
        title={path}
        trailing={
          parent !== null ? (
            <Pressable
              onPress={() => void open(parent, '..', true)}
              disabled={busy}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t('hostFolders.enclosingFolder', '上一级')}
              style={({ pressed }) => pressed && styles.pressed}
            >
              {opening === '..' ? (
                <ActivityIndicator size="small" color={colors.textSecondary} />
              ) : (
                <ArrowUp size={16} color={colors.textSecondary} strokeWidth={2.2} />
              )}
            </Pressable>
          ) : null
        }
      />
      {creating ? (
        <View style={styles.createBox}>
          <TextField
            value={folderName}
            onChangeText={setFolderName}
            placeholder={t('hostFolders.newFolderPlaceholder', '新文件夹名称')}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={255}
            returnKeyType="done"
            onSubmitEditing={() => void submitNewFolder()}
            style={fieldStyles.line}
          />
          {createError ? <Text style={styles.createError}>{createError}</Text> : null}
          <View style={styles.createActions}>
            <Pressable
              accessibilityRole="button"
              disabled={createBusy}
              onPress={() => {
                setCreating(false)
                setFolderName('')
                setCreateError(null)
              }}
              style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
            >
              <Text style={styles.textButtonLabel}>{t('common.cancel', '取消')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!folderName.trim() || createBusy}
              onPress={() => void submitNewFolder()}
              style={({ pressed }) => [
                styles.primaryMini,
                (!folderName.trim() || createBusy) && styles.disabled,
                pressed && styles.pressed
              ]}
            >
              {createBusy ? (
                <ActivityIndicator size="small" color={colors.bgBase} />
              ) : (
                <Text style={styles.primaryMiniLabel}>{t('common.create', '创建')}</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        <ListGroup style={styles.newFolderGroup}>
          <ListRow
            leading={<FolderPlus size={18} color={colors.textSecondary} />}
            title={t('hostFolders.newFolder', '新建文件夹')}
            disabled={busy}
            onPress={() => {
              setCreateError(null)
              setCreating(true)
            }}
          />
        </ListGroup>
      )}
      <View style={styles.list}>
        {error && !accessGranted ? (
          <MobileStateView
            title={t('hostFolders.storageAccessTitle', '需要访问手机存储')}
            message={t('hostFolders.storageAccessMessage', '授予存储权限后即可浏览并新建项目目录')}
            action={{
              label: t('hostFolders.storageAccessAction', '去授权'),
              onPress: requestAccess
            }}
          />
        ) : error ? (
          <MobileStateView
            title={t('hostFolders.loadFailed', '无法读取文件夹')}
            message={error}
            action={{
              label: t('common.retry', '重试'),
              onPress: () => void open(path, path, true)
            }}
          />
        ) : loading ? (
          <MobileStateView loading title={t('hostFolders.loadingFolders', '正在读取文件夹…')} />
        ) : entries.length === 0 ? (
          <MobileStateView icon={FolderOpen} title={t('hostFolders.noFolders', '没有子文件夹')} />
        ) : (
          <FlatList
            data={entries}
            keyExtractor={(entry) => entry.name}
            style={styles.group}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={RowSeparator}
            renderItem={({ item }) => {
              const childPath = `${path === '/' ? '' : path}/${item.name}`
              const Icon = item.isGitRepo ? FolderGit2 : Folder
              return (
                <ListRow
                  leading={<Icon size={18} color={colors.textSecondary} />}
                  title={item.name}
                  navigates={opening !== childPath}
                  accessory={
                    opening === childPath ? (
                      <ActivityIndicator size="small" color={colors.textSecondary} />
                    ) : undefined
                  }
                  busy={busy}
                  onPress={() => void open(childPath, childPath)}
                />
              )
            }}
          />
        )}
      </View>
      {props.pickError ? <Text style={styles.error}>{props.pickError}</Text> : null}
      <View style={styles.foot}>
        <SheetPrimaryButton
          label={
            props.pickLabel
              ? props.pickLabel({
                  path,
                  name: baseNameOf(path),
                  baseName: baseNameOf(path),
                  shown: path,
                  count: entries.length
                })
              : t('hostFolders.selectFolder', '选择文件夹')
          }
          disabled={loading || opening !== null}
          busy={props.picking}
          onPress={() => choose()}
        />
      </View>
    </View>
  )
}

function RowSeparator() {
  const styles = useThemedStyles(stylesSheet)
  return <View style={styles.separator} />
}

const stylesSheet = themedStyleSheet((colors) => ({
  page: { flex: 1, backgroundColor: colors.sheetSurface },
  quickRow: { paddingTop: spacing.sm },
  quickContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center'
  },
  chip: {
    paddingHorizontal: spacing.md,
    minHeight: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.bgRaised,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center'
  },
  chipSelected: { backgroundColor: colors.textPrimary, borderColor: colors.textPrimary },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  chipTextSelected: { color: colors.bgBase },
  permissionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.surface,
    backgroundColor: colors.statusAmberTint
  },
  permissionText: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  permissionButton: {
    paddingHorizontal: spacing.md,
    minHeight: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  permissionButtonText: { fontSize: 13, fontWeight: '600', color: colors.bgBase },
  list: { flex: 1 },
  group: {
    flexGrow: 0,
    flexShrink: 1,
    backgroundColor: colors.sheetGroup,
    borderRadius: radii.surface,
    overflow: 'hidden',
    marginHorizontal: spacing.lg
  },
  newFolderGroup: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
  createBox: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    gap: spacing.sm
  },
  createError: { fontSize: 13, color: colors.statusRed },
  createActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  textButton: {
    minHeight: 34,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center'
  },
  textButtonLabel: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  primaryMini: {
    minHeight: 34,
    minWidth: 72,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  primaryMiniLabel: { fontSize: 14, fontWeight: '600', color: colors.bgBase },
  disabled: { opacity: 0.45 },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle,
    marginLeft: LIST_LEADING_INSET
  },
  pressed: { opacity: feedback.pressedOpacity },
  error: {
    fontSize: 13,
    color: colors.statusRed,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md
  },
  foot: { paddingTop: spacing.md, paddingHorizontal: spacing.lg }
}))
