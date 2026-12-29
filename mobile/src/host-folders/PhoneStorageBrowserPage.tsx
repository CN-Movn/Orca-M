import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  View
} from 'react-native'
import { ArrowUp, Folder, FolderGit2, FolderOpen, FolderPlus } from 'lucide-react-native'
import { MobileStateView } from '../components/feedback/MobileStateView'
import { ListGroup, ListRow, SectionHeader } from '../components/list/ListGroup'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { SheetPrimaryButton } from '../components/sheets/SheetPrimaryButton'
import { TextField } from '../components/composer-input/TextField'
import { groupFieldStylesSheet } from '../components/composer-input/composer-input-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useBackClaim } from '../navigation/use-back-claim'
import { getLocalHostBridge } from '../orcam/local-host-bridge'
import { DEFAULT_PROJECTS_ROOT, normalizeLocalRootPath } from '../orcam/orcam-project-path'
import { spacing } from '../theme/mobile-theme'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { stylesSheet } from './phone-storage-browser-styles'
import type { HostFolder } from './HostFolderBrowserPage'
import {
  baseNameOf,
  isPhoneStoragePermissionError,
  parentOf,
  phoneStorageQuickPlaces,
  promptPhoneStorageAccess,
  SDCARD_ROOT
} from './phone-storage-browser-helpers'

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

  const quickPlaces = phoneStorageQuickPlaces(t)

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
      const access = await getLocalHostBridge().getPhoneStorageAccess()
      if (!access.granted) {
        setAccessGranted(false)
        setCreating(false)
        setFolderName('')
        promptPhoneStorageAccess(t, requestAccess)
        return
      }
      const made = await getLocalHostBridge().createPhoneDirectory(path, name)
      setFolderName('')
      setCreating(false)
      await open(made.path, '..')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason)
      if (isPhoneStoragePermissionError(message)) {
        setAccessGranted(false)
        setCreating(false)
        setFolderName('')
        promptPhoneStorageAccess(t, requestAccess)
        return
      }
      setCreateError(message)
    } finally {
      setCreateBusy(false)
    }
  }

  const parent = parentOf(path)
  const busy = opening !== null || props.picking === true
  return (
    <View style={styles.page}>
      <SheetHeader
        title={t('hostFolders.chooseFolderTitle', 'Choose a folder')}
        subtitle={t('hostFolders.phoneStorage', 'Phone storage')}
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
            {t(
              'hostFolders.storageAccessHint',
              'Allow storage access to browse and create project folders.'
            )}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={requestAccess}
            style={({ pressed }) => [styles.permissionButton, pressed && styles.pressed]}
          >
            <Text style={styles.permissionButtonText}>
              {t('hostFolders.storageAccessAction', 'Grant access')}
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

              accessibilityRole="button"
              accessibilityLabel={t('hostFolders.enclosingFolder', 'Enclosing folder')}
              style={({ pressed }) => [
                {
                  width: 48,
                  height: 48,
                  marginRight: spacing.sm,
                  alignItems: 'center',
                  justifyContent: 'center'
                },
                pressed && styles.pressed
              ]}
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
            placeholder={t('hostFolders.newFolderPlaceholder', 'New folder name')}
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
              <Text style={styles.textButtonLabel}>{t('common.cancel', 'Cancel')}</Text>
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
                <Text style={styles.primaryMiniLabel}>{t('common.create', 'Create')}</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        <ListGroup style={styles.newFolderGroup}>
          <ListRow
            leading={<FolderPlus size={18} color={colors.textSecondary} />}
            title={t('hostFolders.newFolder', 'New folder')}
            disabled={busy}
            onPress={() => {
              if (!accessGranted) {
                promptPhoneStorageAccess(t, requestAccess)
                return
              }
              setCreateError(null)
              setCreating(true)
            }}
          />
        </ListGroup>
      )}
      <View style={styles.list}>
        {error && !accessGranted ? (
          <MobileStateView
            title={t('hostFolders.storageAccessTitle', 'Storage access required')}
            message={t(
              'hostFolders.storageAccessMessage',
              'Allow storage access to browse and create project folders.'
            )}
            action={{
              label: t('hostFolders.storageAccessAction', 'Grant access'),
              onPress: requestAccess
            }}
          />
        ) : error ? (
          <MobileStateView
            title={t('hostFolders.loadFailed', 'Could not read folder')}
            message={error}
            action={{
              label: t('common.retry', 'Retry'),
              onPress: () => void open(path, path, true)
            }}
          />
        ) : loading ? (
          <MobileStateView loading title={t('hostFolders.loadingFolders', 'Loading folders…')} />
        ) : entries.length === 0 ? (
          <MobileStateView icon={FolderOpen} title={t('hostFolders.noFolders', 'No folders')} />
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
              : t('hostFolders.selectFolder', 'Select folder')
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
