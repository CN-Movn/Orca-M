import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator } from 'react-native'
import { NavBarButton } from '../components/nav-bar/NavBarButton'
import { LIST_LEADING_INSET, ListRow } from '../components/list/ListGroup'
import { MobileSearchField } from '../components/controls/MobileSearchField'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { nativeChatSkillDiscoveryRead } from '../session/native-chat/composer/skills/mobile-native-chat-skill-operations'
import type { DiscoveredSkill } from '../../../src/shared/skills/discovery/skills'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { OrcaMIcon, orcaMIconButton } from './ui/orcam-icon-adapter'

const RefreshIcon = orcaMIconButton('refresh')

export function OrcamSkillsScreen() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const router = useRouter()
  const host = useHostClient(ORCAM_LOCAL_HOST_ID)
  const [skills, setSkills] = useState<DiscoveredSkill[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const load = useCallback(
    async (refresh: boolean) => {
      if (!host.client || host.state !== 'connected') {
        return
      }
      setLoading(true)
      setError(null)
      try {
        const reply = await nativeChatSkillDiscoveryRead.request(host.client, {
          refresh,
          compact: false
        })
        const result = nativeChatSkillDiscoveryRead.interpret(reply)
        if (result.accepted) {
          if (result.value.kind === 'full' || result.value.kind === 'compact') {
            setSkills(result.value.skills)
          }
        } else {
          setError(t('orcam.skills.unavailable', '本机引擎暂不支持列出技能，请确认 orcad 已更新。'))
        }
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : String(reason))
      } finally {
        setLoading(false)
      }
    },
    [host.client, host.state, t]
  )

  useFocusEffect(
    useCallback(() => {
      void load(false)
      return undefined
    }, [load])
  )

  const filtered = useMemo(() => {
    if (!skills) {
      return []
    }
    const normalized = query.trim().toLowerCase()
    if (!normalized) {
      return skills
    }
    return skills.filter((skill) =>
      `${skill.name} ${skill.description ?? ''} ${skill.sourceLabel} ${skill.providers.join(' ')}`
        .toLowerCase()
        .includes(normalized)
    )
  }, [query, skills])

  return (
    <SettingsScreen
      title={t('orcam.skills.title', '技能与 MCP')}
      onBack={() => router.back()}
      trailing={
        <NavBarButton
          icon={RefreshIcon}
          accessibilityLabel={t('orcam.skills.refresh', '刷新技能')}
          busy={loading}
          disabled={loading || host.state !== 'connected'}
          onPress={() => void load(true)}
        />
      }
    >
      <SettingsSection
        first
        separatorInset={LIST_LEADING_INSET}
        footer={t(
          'orcam.skills.mcpFooter',
          'MCP 服务器目录、添加、OAuth、Agent 与工作区开关均由本机 orcad 管理；项目级继承/覆盖在项目设置中配置。'
        )}
      >
        <ListRow
          title={t('orcam.skills.mcpServers', 'MCP 服务器')}
          subtitle={t('orcam.skills.mcpServersHint', '打开宿主 MCP 设置页（orcad 原生能力）')}
          leading={<OrcaMIcon name="integrations" size={19} color={colors.textSecondary} />}
          navigates
          onPress={() => router.push(`/h/${ORCAM_LOCAL_HOST_ID}/mcp`)}
        />
        <ListRow
          title={t('orcam.skills.projectMcp', '项目级 MCP 配置')}
          subtitle={t('orcam.skills.projectMcpHint', '继承全局、项目覆盖或关闭')}
          leading={<OrcaMIcon name="projects" size={19} color={colors.textSecondary} />}
          navigates
          onPress={() =>
            router.push({ pathname: '/orcam-settings/projects', params: { page: 'mcp' } })
          }
        />
      </SettingsSection>

      <SettingsSection
        title={t('orcam.skills.localHeading', '本机技能')}
        separatorInset={LIST_LEADING_INSET}
        footer={t(
          'orcam.skills.localFooter',
          '列表来自本机 orcad 的 skills.discover；本地技能包导入与删除可在智能体的 /skills 或桌面端完成，公网分享链接已裁剪。'
        )}
      >
        <MobileSearchField
          value={query}
          onChangeText={setQuery}
          placeholder={t('orcam.skills.search', '搜索本机技能')}
          style={{ marginHorizontal: 0 }}
        />
        {host.state !== 'connected' ? (
          <ListRow
            title={t('orcam.skills.offline', '正在等待本机 orcad 连接…')}
            subtitle={t('orcam.skills.offlineHint', '连接后自动读取本机技能目录')}
          />
        ) : loading && skills === null ? (
          <ListRow
            title={t('orcam.skills.loading', '正在扫描本机技能…')}
            accessory={<ActivityIndicator size="small" color={colors.textSecondary} />}
          />
        ) : error ? (
          <ListRow
            title={t('orcam.skills.loadFailed', '读取技能失败')}
            subtitle={error}
            wrapTitle
            value={t('common.retry', '重试')}
            onPress={() => void load(true)}
          />
        ) : filtered.length === 0 ? (
          <ListRow
            title={
              query.trim()
                ? t('orcam.skills.noMatch', '没有匹配的技能')
                : t('orcam.skills.empty', '本机技能目录为空')
            }
            subtitle={
              query.trim()
                ? t('orcam.skills.noMatchHint', '换一个关键词或清除搜索')
                : t('orcam.skills.emptyHint', '在项目 .agents / .claude 目录或主目录放置技能后刷新')
            }
            wrapTitle
          />
        ) : (
          filtered.map((skill) => (
            <ListRow
              key={skill.id}
              title={skill.name}
              subtitle={
                skill.description?.trim()
                  ? skill.description
                  : t('orcam.skills.noDescription', '暂无描述')
              }
              subtitleLines={2}
              value={skill.sourceLabel}
              leading={<OrcaMIcon name="skills" size={19} color={colors.textSecondary} />}
            />
          ))
        )}
      </SettingsSection>
      {error && skills !== null ? <SettingsNote error>{error}</SettingsNote> : null}
    </SettingsScreen>
  )
}
