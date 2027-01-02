import { useRouter } from 'expo-router'
import { groupNewBotAgents } from '../create/new-bot-agent-groups'
import { isOrcamInstallableAgent } from '../../orcam/orcam-agent-merge'
// Agent and model: the agents this bot's computer can run; switching asks first
// because it changes the bot's Home Chat and default agent for new work.
import { useState, type ReactNode } from 'react'
import { Text, View } from 'react-native'
import { RotateCcw } from 'lucide-react-native'
import type { BotAgent } from '../../../../src/shared/bot-types'
import {
  botLaunchFromChoices,
  botLaunchWithPicks,
  type BotLaunch
} from '../../../../src/shared/bots/chats/bot-launch'
import { modelPickerSections } from '../../../../src/shared/agent-session/options/model-catalog/legacy-agent-models'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { ConfirmModal } from '../../components/sheets/ConfirmModal'
import { ListGroup, ListRow } from '../../components/list/ListGroup'
import {
  CheckRow,
  ChoiceRows,
  DrillRow
} from '../../host-screen/workspace-options/workspace-option-rows'
import { useBackClaim } from '../../navigation/use-back-claim'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsSection } from '../../settings/settings-screen-frame'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import type { SheetBot } from '../core/bot-sheet-operations'
import { botAgentLabel } from '../core/mobile-bot-sheet-copy'
import { useNewBotAgentChoices } from '../create/MobileNewBotPickers'
import { useBotModelChoices } from './use-bot-model-choices'
import { PushLevels } from '../../components/bottom-drawer/BottomDrawer'

export function MobileBotAgentPage(props: {
  bot: SheetBot
  client: RpcClient | null
  disabled: boolean
  online: boolean
  banner: ReactNode
  onBack: { label: string; onPress: () => void }
  /** Saves the new agent; its old launch belongs to the old agent, so it goes too. */
  onSwitch: (agent: BotAgent) => Promise<void>
  /** Saves its model and options; null goes back to the chat defaults. */
  onLaunch: (launch: BotLaunch | null) => void
}) {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const { bot } = props
  const read = useNewBotAgentChoices(props.client)
  const router = useRouter()
  const groups = groupNewBotAgents(read)
  const [switching, setSwitching] = useState<BotAgent | null>(null)
  const [switchingBusy, setSwitchingBusy] = useState(false)
  const [picking, setPicking] = useState<'model' | 'effort' | null>(null)
  const [legacyToggled, setLegacyToggled] = useState<boolean | null>(null)
  const modelChoices = useBotModelChoices(props.client, props.online, bot)
  const closePicking = () => {
    setPicking(null)
    setLegacyToggled(null)
  }
  useBackClaim(
    picking || switching
      ? () => {
          if (switchingBusy) {
            return true
          }
          closePicking()
          setSwitching(null)
          return true
        }
      : null
  )
  const { model, modelId, effort } = modelChoices ?? {}
  const effortLabel = (choice: { value: string; label: string }): string =>
    choice.value.trim().toLowerCase() === 'default' ||
    choice.label.trim().toLowerCase() === 'default'
      ? t('bots.settings.modelDefault', 'Default')
      : choice.label
  const selectedModelId = model?.id ?? modelId ?? ''
  const currentModelIsLegacy = Boolean(
    modelChoices?.models.some((choice) => choice.id === selectedModelId && choice.isLegacy)
  )
  const legacyExpanded = legacyToggled ?? currentModelIsLegacy
  const pick = (optionId: 'model' | 'effort', value: string) => {
    closePicking()
    const pickedModel = optionId === 'model' ? value : modelId
    // With no model known, an effort is kept on its own rather than adopting a model.
    const launch = pickedModel
      ? botLaunchWithPicks(bot.agent, bot.launch, [{ modelId: pickedModel, optionId, value }])
      : botLaunchFromChoices({ options: { ...bot.launch?.options, [optionId]: value } })
    if (launch && JSON.stringify(launch) !== JSON.stringify(bot.launch)) {
      props.onLaunch(launch)
    }
  }
  // A model or effort list slides in over the agent's page.
  const levelNode = (): ReactNode => {
    if (picking && modelChoices) {
      return (
        <>
          <SheetHeader
            title={
              picking === 'model'
                ? t('bots.settings.model', 'Model')
                : t('bots.settings.effort', 'Effort')
            }
            onBack={{
              label: t('bots.settings.backToAgent', 'Back to Agent and model'),
              onPress: closePicking
            }}
          />
          {props.banner}
          {picking === 'model' ? (
            (() => {
              const sections = modelPickerSections({
                models: modelChoices.models,
                current: selectedModelId || undefined,
                expanded: legacyExpanded
              })
              const renderModel = (choice: (typeof sections.rows)[number]) => (
                <CheckRow
                  key={choice.id}
                  label={choice.label}
                  detail={choice.description}
                  radio
                  checked={choice.id === selectedModelId}
                  disabled={props.disabled}
                  onPress={() => pick('model', choice.id)}
                />
              )
              return (
                <ListGroup>
                  {sections.rows.map(renderModel)}
                  {(sections.legacy?.rows ?? []).map(renderModel)}
                  {sections.legacy ? (
                    <ListRow
                      key="more-models"
                      title={
                        legacyExpanded
                          ? t('chat.sessionOptionRows.fewerModels', 'Fewer models')
                          : t('chat.sessionOptionRows.moreModels', 'More models')
                      }
                      onPress={() => setLegacyToggled(!legacyExpanded)}
                    />
                  ) : null}
                </ListGroup>
              )
            })()
          ) : effort ? (
            <ChoiceRows
              choices={effort.option.kind.choices.map((choice) => ({
                id: choice.value,
                label: effortLabel(choice)
              }))}
              selected={effort.value}
              disabled={props.disabled}
              onSelect={(value) => pick('effort', value)}
            />
          ) : null}
        </>
      )
    }
    const agents = groups.installed.filter((id) => !read?.unavailable?.[id])
    return (
      <>
        <SheetHeader
          title={t('bots.settings.agentAndModel', 'Agent and model')}
          onBack={props.onBack}
        />
        {props.banner}
        <SettingsSection title={t('bots.settings.agent', 'Agent')} first radioGroup>
          {agents.map((agent) => (
            <CheckRow
              key={agent}
              label={botAgentLabel(agent)}
              radio
              checked={agent === bot.agent}
              disabled={props.disabled}
              onPress={() => {
                if (agent !== bot.agent) {
                  setSwitching(agent)
                }
              }}
            />
          ))}
        </SettingsSection>
        {read && !read.failed && groups.uninstalled.length > 0 ? (
          <SettingsSection title={t('bots.new.uninstalledAgents', 'Not installed')}>
            {groups.uninstalled.map((agent) => (
              <DrillRow
                key={agent}
                label={botAgentLabel(agent)}
                value={t('orcam.agents.install', 'Install')}
                disabled={props.disabled}
                onPress={() => router.push('/orcam-agents')}
              />
            ))}
          </SettingsSection>
        ) : null}
        {isOrcamInstallableAgent(bot.agent) && modelChoices && modelChoices.models.length > 0 ? (
          <SettingsSection
            title={botAgentLabel(bot.agent)}
            footer={
              bot.launch
                ? undefined
                : t('bots.settings.usingChatDefault', 'Using your chat default.')
            }
          >
            <DrillRow
              label={t('bots.settings.model', 'Model')}
              value={model?.label ?? modelId ?? t('bots.settings.modelDefault', 'Default')}
              disabled={props.disabled}
              onPress={() => setPicking('model')}
            />
            {effort ? (
              <DrillRow
                label={t('bots.settings.effort', 'Effort')}
                value={(() => {
                  const choice = effort.option.kind.choices.find(
                    (item) => item.value === effort.value
                  )
                  return choice ? effortLabel(choice) : effort.value
                })()}
                disabled={props.disabled}
                onPress={() => setPicking('effort')}
              />
            ) : null}
          </SettingsSection>
        ) : null}
        {bot.launch ? (
          <SettingsSection>
            <ListRow
              leading={<RotateCcw size={18} color={colors.textPrimary} />}
              title={t('bots.settings.useChatDefaults', 'Use chat defaults')}
              disabled={props.disabled}
              onPress={() => props.onLaunch(null)}
            />
          </SettingsSection>
        ) : null}
      </>
    )
  }
  const switchingAgent = switching ? botAgentLabel(switching) : ''
  return (
    <>
      <PushLevels
        level={picking && modelChoices ? picking : 'agent'}
        depth={picking && modelChoices ? 1 : 0}
      >
        {levelNode()}
      </PushLevels>
      <ConfirmModal
        visible={switching !== null}
        dismissible={!switchingBusy}
        title={t('bots.agentSwitch.title', 'Switch {{name}} to {{agent}}?', {
          name: bot.name,
          agent: switchingAgent
        })}
        details={switching ? <AgentSwitchDetails agent={switching} /> : undefined}
        confirmLabel={t('bots.agentSwitch.action', 'Switch to {{agent}}', {
          agent: switchingAgent
        })}
        confirmInSheet={{ ready: !switchingBusy && props.online, busy: switchingBusy }}
        onCancel={() => {
          if (!switchingBusy) {
            setSwitching(null)
          }
        }}
        onConfirm={() => {
          if (!switching || switchingBusy) {
            return
          }
          const target = switching
          setSwitchingBusy(true)
          void props.onSwitch(target).finally(() => {
            setSwitchingBusy(false)
            setSwitching(null)
          })
        }}
      />
    </>
  )
}

// Stands in for the agent so its mark can sit beside its name.
const AGENT_SLOT = '\uFFFC'

function AgentSwitchDetails({ agent }: { agent: BotAgent }) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(stylesSheet)
  const label = botAgentLabel(agent)
  const [before, after] = t(
    'bots.agentSwitch.homeChatContinuesOn',
    'Home Chat continues on {{agent}}',
    { agent: AGENT_SLOT }
  ).split(AGENT_SLOT)
  const bullet = (content: ReactNode) => (
    <View style={styles.item}>
      <View style={styles.dot} />
      <Text style={styles.itemText}>{content}</Text>
    </View>
  )
  return (
    <View style={styles.groups}>
      <View>
        <Text style={styles.label}>{t('bots.agentSwitch.changesHeading', 'Changes')}</Text>
        {bullet(
          <>
            {after === undefined ? `${before} ` : before}
            <View style={styles.mark}>
              <MobileAgentIcon agentId={agent} size={14} />
            </View>
            {/* Word joiner: the mark never wraps away from the name. */}
            {`\u2060${label}`}
            {after}
          </>
        )}
        {bullet(
          t('bots.agentSwitch.newChatsUse', 'New chats and automations use {{agent}}', {
            agent: label
          })
        )}
        {bullet(t('bots.agentSwitch.groupsSwitchToo', 'Groups switch too'))}
      </View>
      <View>
        <Text style={styles.label}>{t('bots.agentSwitch.staysSameHeading', 'Stays the same')}</Text>
        {bullet(t('bots.agentSwitch.keptItems', 'Home Chat history, memory, skills and tools'))}
        {bullet(t('bots.agentSwitch.otherChatsKeep', 'Other chats keep their agent'))}
      </View>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  // On the title's edge, like the message it replaces.
  groups: { marginTop: spacing.sm, gap: spacing.md },
  label: { ...type.navSubtitle, color: colors.textMuted },
  item: { flexDirection: 'row', alignItems: 'flex-start', marginTop: spacing.xs },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.textMuted,
    marginTop: 8,
    marginLeft: spacing.xxs,
    marginRight: spacing.sm
  },
  itemText: { ...type.footnote, color: colors.textPrimary, flexShrink: 1 },
  mark: { paddingRight: spacing.xs, transform: [{ translateY: 2 }] }
}))
