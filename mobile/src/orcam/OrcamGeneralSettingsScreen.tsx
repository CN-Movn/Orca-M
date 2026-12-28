import { useRouter } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import {
  HostSwitchRow,
  HostTextRow,
  PreferenceChoiceRow,
  PreferenceSwitchRow,
  PreferenceTextRow,
  useOrcamHostSettings
} from './orcam-host-settings'
import { resolveDefaultProjectsRoot } from './orcam-project-path'
import { useLocalStoragePaths } from './LocalRuntimeCard'
import { OrcaMIcon } from './ui/orcam-icon-adapter'
import { NavRow, Page } from './OrcamSettingsPageFrame'

export function OrcamGeneralSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  const host = useOrcamHostSettings()
  const paths = useLocalStoragePaths()
  const defaultProjectsRoot = resolveDefaultProjectsRoot(paths ?? undefined)
  const colors = useMobileColors()
  return (
    <Page title={t('orcam.settings.general.title', '基础')}>
      <SettingsSection title={t('orcam.settings.general.workspace', '工作区')} first>
        <ListRow
          title={t('orcam.settings.general.defaultProjectsRoot', '项目默认父目录')}
          value={defaultProjectsRoot}
          leading={<OrcaMIcon name="folder" size={18} color={colors.textSecondary} />}
          navigates
          onPress={() => router.push('/orcam-settings/workspace')}
        />
        <HostTextRow
          host={host}
          settingKey="workspaceDir"
          title={t('orcam.settings.general.workspaceDir', '工作区目录')}
          placeholder={defaultProjectsRoot}
        />
        <HostSwitchRow
          host={host}
          settingKey="nestWorkspaces"
          title={t('orcam.settings.general.folderPerProject', '按项目分文件夹')}
          fallback
        />
      </SettingsSection>

      <SettingsSection title={t('orcam.settings.general.editor', '编辑器与 Diff')}>
        <PreferenceSwitchRow
          prefKey="editorAutoSave"
          title={t('orcam.settings.general.autoSave', '自动保存')}
        />
        <PreferenceSwitchRow
          prefKey="editorFormatOnSave"
          title={t('orcam.settings.general.formatOnSave', '保存时格式化')}
        />
        <PreferenceSwitchRow
          prefKey="editorInsertFinalNewline"
          title={t('orcam.settings.general.finalNewline', '末尾插入换行')}
        />
        <PreferenceChoiceRow
          prefKey="editorLineEndings"
          title={t('orcam.settings.general.lineEndings', '换行符')}
          options={[
            { value: 'auto', label: t('orcam.settings.general.lineEndingsAuto', '自动') },
            { value: 'lf', label: 'LF' },
            { value: 'crlf', label: 'CRLF' }
          ]}
        />
        <PreferenceSwitchRow
          prefKey="editorWrapLines"
          title={t('orcam.settings.general.wrapLines', '编辑器自动换行')}
        />
        <PreferenceChoiceRow
          prefKey="editorLigatures"
          title={t('orcam.settings.general.ligatures', '连字')}
          options={[
            { value: 'off', label: t('orcam.settings.general.off', '关闭') },
            { value: 'auto', label: t('orcam.settings.general.auto', '自动') },
            { value: 'on', label: t('orcam.settings.general.on', '开启') }
          ]}
        />
        <PreferenceChoiceRow
          prefKey="editorKeybindings"
          title={t('orcam.settings.general.keybindings', '编辑器按键')}
          options={[
            { value: 'default', label: t('orcam.settings.general.keybindingsDefault', 'Default') },
            { value: 'vim', label: 'Vim' }
          ]}
        />
        <PreferenceSwitchRow
          prefKey="editorInlineGitBlame"
          title={t('orcam.settings.general.inlineBlame', '行内 Git Blame')}
        />
        <PreferenceChoiceRow
          prefKey="diffView"
          title={t('orcam.settings.general.diffView', '默认 Diff 视图')}
          options={[
            { value: 'inline', label: t('orcam.settings.general.diffInline', '单列 Inline') },
            {
              value: 'side-by-side',
              label: t('orcam.settings.general.diffSideBySide', '并排 Side-by-side')
            }
          ]}
        />
        <PreferenceSwitchRow
          prefKey="diffWrapLines"
          title={t('orcam.settings.general.diffWrapLines', 'Diff 自动换行')}
        />
      </SettingsSection>

      <SettingsSection title={t('orcam.settings.general.confirmations', '操作确认')}>
        <PreferenceSwitchRow
          prefKey="confirmDeleteWorkspace"
          title={t('orcam.settings.general.confirmDeleteWorkspace', '删除工作区前确认')}
        />
        <PreferenceSwitchRow
          prefKey="confirmDeleteAutomation"
          title={t('orcam.settings.general.confirmDeleteAutomation', '删除自动化前确认')}
        />
        <PreferenceSwitchRow
          prefKey="confirmDeleteChat"
          title={t('orcam.settings.general.confirmDeleteChat', '删除聊天前确认')}
        />
        <PreferenceSwitchRow
          prefKey="confirmDeleteArtifact"
          title={t('orcam.settings.general.confirmDeleteArtifact', '删除产物前确认')}
        />
        <PreferenceSwitchRow
          prefKey="confirmRunningSession"
          title={t('orcam.settings.general.confirmRunning', '关闭运行中会话前确认')}
        />
      </SettingsSection>

      <SettingsSection title={t('orcam.settings.general.cli', '高级')}>
        <PreferenceSwitchRow
          prefKey="cliRegisterInProot"
          title={t('orcam.settings.general.cliRegister', '注册 orca 命令')}
        />
        <PreferenceTextRow
          prefKey="proxyUrl"
          title={t('orcam.settings.general.proxyUrl', 'HTTP 代理')}
          placeholder="http://proxy.example:8080"
        />
        <PreferenceTextRow
          prefKey="proxyBypass"
          title={t('orcam.settings.general.proxyBypass', '代理绕过规则')}
        />
        <PreferenceTextRow
          prefKey="nodeMirror"
          title={t('orcam.settings.general.nodeMirror', 'Node.js 下载镜像')}
          placeholder="https://npmmirror.com/mirrors/node/"
        />
        <NavRow
          title={t('orcam.settings.general.engine', '本机引擎与更新')}
          icon="engine"
          onPress={() => router.push('/orcam-settings/engine')}
        />
      </SettingsSection>
    </Page>
  )
}
