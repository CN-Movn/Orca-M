import { useRouter } from 'expo-router'
import { Bot, RefreshCw } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Alert } from 'react-native'
import { NavBarButton } from '../components/nav-bar/NavBarButton'
import { LIST_LEADING_INSET, ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import {
  createDefaultLocalAgents,
  getLocalHostBridge,
  LOCAL_AGENT_IDS,
  type LocalAgentId,
  type LocalAgentInfo
} from './local-host-bridge'
import { useLocalRuntimeSnapshot } from './local-runtime'

const AGENT_NAMES: Record<LocalAgentId, string> = {
  opencode: 'OpenCode',
  codex: 'Codex',
  antigravity: 'Antigravity'
}

function agentRows(agents: readonly LocalAgentInfo[]): LocalAgentInfo[] {
  const defaults = new Map(createDefaultLocalAgents().map((agent) => [agent.id, agent]))
  return LOCAL_AGENT_IDS.flatMap((id) => {
    const agent = agents.find((item) => item.id === id) ?? defaults.get(id)
    return agent ? [agent] : []
  })
}

export function LocalAgentsScreen() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const router = useRouter()
  const snapshot = useLocalRuntimeSnapshot()
  const state = snapshot.hostState
  const [refreshing, setRefreshing] = useState(false)
  const [pendingAgent, setPendingAgent] = useState<LocalAgentId | null>(null)
  const runtimeReady = state.phase === 'ready'
  const rows = agentRows(state.agents)

  const refresh = async () => {
    if (refreshing) {
      return
    }
    setRefreshing(true)
    try {
      await getLocalHostBridge().refreshAgents()
    } catch (error) {
      Alert.alert(
        t('orcam.agents.refreshFailed', '刷新 Agent 状态失败'),
        error instanceof Error ? error.message : String(error)
      )
    } finally {
      setRefreshing(false)
    }
  }

  const installOrUpdate = async (agentId: LocalAgentId) => {
    if (pendingAgent || !runtimeReady) {
      return
    }
    setPendingAgent(agentId)
    try {
      await getLocalHostBridge().installOrUpdateAgent(agentId)
    } catch (error) {
      Alert.alert(
        t('orcam.agents.installFailed', '操作失败'),
        error instanceof Error ? error.message : String(error)
      )
    } finally {
      setPendingAgent((current) => (current === agentId ? null : current))
    }
  }

  return (
    <SettingsScreen
      title={t('orcam.agents.title', 'Agent 管理与更新')}
      onBack={() => router.back()}
      trailing={
        <NavBarButton
          icon={RefreshCw}
          accessibilityLabel={t('orcam.agents.refresh', '刷新 Agent 状态')}
          busy={refreshing}
          disabled={refreshing}
          onPress={() => void refresh()}
        />
      }
    >
      <SettingsSection
        first
        separatorInset={LIST_LEADING_INSET}
        footer={t(
          'orcam.agents.footer',
          'Agent 安装、登录与更新均在手机本机运行时内完成，无需连接远程电脑。'
        )}
      >
        {rows.map((agent) => {
          const updating = agent.updating || pendingAgent === agent.id
          const name = AGENT_NAMES[agent.id]
          const statusParts: string[] = []
          if (updating) {
            statusParts.push(t('orcam.agents.updating', '正在更新…'))
          } else if (agent.installed) {
            statusParts.push(
              agent.version
                ? t('orcam.agents.version', 'v{{version}}', { version: agent.version })
                : t('orcam.agents.installed', '已安装')
            )
          } else {
            statusParts.push(t('orcam.agents.notInstalled', '未安装'))
          }
          if (!updating && agent.installed) {
            if (agent.signedIn === true) {
              statusParts.push(
                agent.accountSummary
                  ? t('orcam.agents.signedInWith', '已登录 · {{account}}', {
                      account: agent.accountSummary
                    })
                  : t('orcam.agents.signedIn', '已登录')
              )
            } else if (agent.signedIn === false) {
              statusParts.push(t('orcam.agents.signedOut', '未登录'))
            }
          }
          const actionLabel = agent.updating
            ? t('orcam.agents.updatingShort', '更新中')
            : agent.installed
              ? t('orcam.agents.update', '更新')
              : t('orcam.agents.install', '安装')
          return (
            <ListRow
              key={agent.id}
              title={name}
              subtitle={statusParts.join(' · ')}
              subtitleLines={2}
              leading={<Bot size={18} color={colors.textSecondary} />}
              value={actionLabel}
              valueColor={updating ? colors.textMuted : colors.accentBlue}
              accessory={
                updating ? (
                  <ActivityIndicator size="small" color={colors.textSecondary} />
                ) : undefined
              }
              disabled={!runtimeReady}
              busy={updating}
              accessibilityLabel={`${name}, ${statusParts.join(', ')}, ${actionLabel}`}
              onPress={() => void installOrUpdate(agent.id)}
            />
          )
        })}
      </SettingsSection>
      {!runtimeReady ? (
        <SettingsNote error>
          {state.errorMessage ??
            snapshot.lastError ??
            t('orcam.agents.runtimeUnavailable', '本机引擎尚未就绪，暂时无法安装或更新 Agent。')}
        </SettingsNote>
      ) : null}
      <SettingsSection
        separatorInset={LIST_LEADING_INSET}
        footer={t(
          'orcam.agents.refreshHint',
          '下拉或点击右上角刷新可重新检测本机 Agent 的安装与登录状态。'
        )}
      >
        <ListRow
          title={t('orcam.agents.refreshRow', '重新检测本机 Agent')}
          leading={<RefreshCw size={18} color={colors.textSecondary} />}
          disabled={refreshing}
          busy={refreshing}
          onPress={() => void refresh()}
        />
      </SettingsSection>
    </SettingsScreen>
  )
}
