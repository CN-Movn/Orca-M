import { ActivityIndicator, Text, View } from 'react-native'
import { BottomDrawer } from '../../components/bottom-drawer/BottomDrawer'
import { TextField } from '../../components/composer-input/TextField'
import { ListGroup } from '../../components/list/ListGroup'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { SheetPrimaryButton } from '../../components/sheets/SheetPrimaryButton'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useThemedStyles } from '../../theme/themed-styles'
import { suggestChildBranchName } from './child-branch-create'
import type { ProjectTreeRepo, ProjectTreeWorktree } from './project-tree'
import { projectsStylesSheet } from '../tabs/mobile-home-projects-styles'

export type ChildBranchDraft = {
  repo: ProjectTreeRepo
  parent: ProjectTreeWorktree | null
  name: string
}

export function ChildBranchDrawer(props: {
  draft: ChildBranchDraft | null
  creating: boolean
  onChangeName: (name: string) => void
  onClose: () => void
  onSubmit: () => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(projectsStylesSheet)
  const colors = useMobileColors()
  const { draft } = props
  return (
    <BottomDrawer
      visible={draft !== null}
      onClose={() => {
        if (!props.creating) {
          props.onClose()
        }
      }}
      dragContentToDismiss={!props.creating}
    >
      {draft ? (
        <>
          <SheetHeader
            title={t('orcam.projects.newChildBranch', '新建子分支')}
            onClose={() => {
              if (!props.creating) {
                props.onClose()
              }
            }}
          />
          <ListGroup style={styles.branchGroup}>
            <TextField
              value={draft.name}
              onChangeText={props.onChangeName}
              label={t('orcam.projects.branchName', '分支名称')}
              placeholder={suggestChildBranchName(draft.parent?.branch)}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!props.creating}
              returnKeyType="done"
              onSubmitEditing={props.onSubmit}
            />
          </ListGroup>
          <Text style={styles.branchParent}>
            {t('orcam.projects.branchFrom', '基于 {{branch}} 创建于 {{repo}}', {
              branch: draft.parent?.branch?.replace(/^refs\/heads\//, '') || 'main',
              repo: draft.repo.displayName
            })}
          </Text>
          <View style={styles.branchActions}>
            <SheetPrimaryButton
              label={
                props.creating
                  ? t('orcam.projects.creatingBranch', '正在创建…')
                  : t('orcam.projects.createBranch', '创建分支')
              }
              busy={props.creating}
              disabled={props.creating || draft.name.trim().length === 0}
              onPress={props.onSubmit}
            />
            {props.creating ? (
              <ActivityIndicator size="small" color={colors.textSecondary} />
            ) : null}
          </View>
        </>
      ) : null}
    </BottomDrawer>
  )
}
