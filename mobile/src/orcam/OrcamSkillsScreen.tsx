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
          setError(
            t('orcam.skills.unavailable', '本机引擎暂不支持列出技能，请确认已更新到最新版本。')
          )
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
      <SettingsSection first separatorInset={LIST_LEADING_INSET}>
        <ListRow
          title={t('orcam.skills.mcpServers', 'MCP 服务器')}
          leading={<OrcaMIcon name="integrations" size={19} color={colors.textSecondary} />}
          navigates
          onPress={() => router.push(`/h/${ORCAM_LOCAL_HOST_ID}/mcp`)}
        />
        <ListRow
          title={t('orcam.skills.projectMcp', '项目级 MCP 配置')}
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
      >
        <MobileSearchField
          value={query}
          onChangeText={setQuery}
          placeholder={t('orcam.skills.search', '搜索本机技能')}
          style={{ marginHorizontal: 0 }}
        />
        {host.state !== 'connected' ? (
          <ListRow title={t('orcam.skills.offline', '正在等待本机引擎连接…')} />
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
                : t('orcam.skills.emptyHint', '放入项目技能目录后刷新即可')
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
