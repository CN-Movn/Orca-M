import { useState } from 'react'
import { Alert, Pressable, Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { ConfirmModal } from '../../components/sheets/ConfirmModal'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { getLocalHostBridge } from '../../orcam/local-host-bridge'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { spacing, type, typography } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import type { ProjectTreeRepo } from '../projects/project-tree'
import {
  isDeletableLocalProjectPath,
  isPhoneStoragePermissionError
} from '../projects/project-delete'

/** Confirms removing a project from Orca, optionally deleting its safe local folder on this phone. */
export function ProjectDeleteConfirmModal(props: {
  target: ProjectTreeRepo | null
  client: RpcClient | null
  onClose: () => void
  onRemoved: (repo: ProjectTreeRepo) => void | Promise<void>
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const [deleteLocalFolder, setDeleteLocalFolder] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const close = () => {
    if (!deleting) {
      props.onClose()
    }
  }

  const confirmDelete = async () => {
    const target = props.target
    if (!target || !props.client || deleting) {
      return
    }
    const removeFolder = deleteLocalFolder && isDeletableLocalProjectPath(target.path)
    setDeleting(true)
    try {
      const reply = await props.client.sendRequest('repo.rm', { repo: target.id })
      if (!reply.ok) {
        throw new Error(reply.error.message)
      }
      if (removeFolder && target.path) {
        try {
          await getLocalHostBridge().deletePhoneDirectory(target.path)
        } catch (reason) {
          if (isPhoneStoragePermissionError(reason)) {
            Alert.alert(
              t('orcam.projects.storagePermissionTitle', 'Storage permission needed'),
              t(
                'orcam.projects.storagePermissionMessage',
                'Allow all files access in Android settings to delete this folder, then try again.'
              ),
              [
                { text: t('common.cancel', 'Cancel'), style: 'cancel' },
                {
                  text: t('orcam.projects.openSettings', 'Open settings'),
                  onPress: () => void getLocalHostBridge().openPhoneStorageSettings()
                }
              ]
            )
          } else {
            Alert.alert(
              t(
                'orcam.projects.deleteLocalFailed',
                'Project was removed, but the phone folder could not be deleted'
              ),
              reason instanceof Error ? reason.message : String(reason)
            )
          }
        }
      }
      props.onClose()
      await props.onRemoved(target)
    } catch (reason) {
      Alert.alert(
        t('orcam.projects.deleteFailed', 'Could not delete project'),
        reason instanceof Error ? reason.message : String(reason)
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <ConfirmModal
      visible={props.target !== null}
      dismissible={!deleting}
      title={t('orcam.projects.deleteTitle', 'Delete project?')}
      message={t(
        'orcam.projects.deleteMessage',
        'Remove {{name}} from Orca? Its workspaces leave Orca, but files stay on disk unless you choose to delete them.',
        { name: props.target?.displayName ?? '' }
      )}
      destructive
      confirmLabel={t('common.delete', 'Delete')}
      confirmInSheet={{ ready: !deleting, busy: deleting }}
      onConfirm={() => void confirmDelete()}
      onCancel={close}
      details={
        <View style={styles.details}>
          {isDeletableLocalProjectPath(props.target?.path) ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: deleteLocalFolder, disabled: deleting }}
              disabled={deleting}
              onPress={() => setDeleteLocalFolder((value) => !value)}
              style={styles.checkRow}
            >
              <View style={[styles.checkbox, deleteLocalFolder && styles.checkboxChecked]}>
                {deleteLocalFolder ? (
                  <Check size={13} color={colors.bgBase} strokeWidth={3} />
                ) : null}
              </View>
              <Text style={styles.checkLabel}>
                {t(
                  'orcam.projects.deleteLocalFolder',
                  'Also delete the project folder on this phone'
                )}
              </Text>
            </Pressable>
          ) : null}
          {deleteLocalFolder && props.target?.path ? (
            <>
              <Text selectable style={styles.path}>
                {props.target.path}
              </Text>
              <Text style={styles.warning}>
                {t(
                  'orcam.projects.deleteLocalWarning',
                  '{{path}} and everything in it will be permanently deleted from this phone. This cannot be undone.',
                  { path: props.target.path }
                )}
              </Text>
            </>
          ) : null}
        </View>
      }
    />
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  details: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center'
  },
  checkboxChecked: { backgroundColor: colors.statusRed, borderColor: colors.statusRed },
  checkLabel: { ...type.body, color: colors.textPrimary, flex: 1 },
  path: { ...type.meta, color: colors.textSecondary, fontFamily: typography.monoFamily },
  warning: { ...type.footnote, color: colors.statusRed }
}))
