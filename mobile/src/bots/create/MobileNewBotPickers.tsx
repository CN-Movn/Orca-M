import { useInstalledRevision } from '../../orcam/agent-install-queue'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { Shuffle } from 'lucide-react-native'
import type { BotAgent } from '../../../../src/shared/bot-types'
import { BottomDrawer } from '../../components/bottom-drawer/BottomDrawer'
import { ActionSheetModal } from '../../components/sheets/ActionSheetModal'
import { HostKindIcon } from '../../components/icons/HostKindIcon'
import { ListGroup, ListRow, SectionHeader } from '../../components/list/ListGroup'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { HostUpdateNotice } from '../../host-update-notice/HostUpdateNotice'
import { SettingsNote } from '../../settings/settings-screen-frame'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import type { NewBotAgentGroups } from './new-bot-agent-groups'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { RpcRefusedError } from '../../transport/rpc/rpc-refused-error'
import {
  refusedForOlderHostPurposeLimit,
  type BotProposal
} from '../../../../src/shared/bots/create/bot-proposal'
import type { MobileBotAvatarSource } from '../host-bot-row-facts'
import { botAgentLabel } from '../core/mobile-bot-sheet-copy'
import { BOT_HERO_FACE, MobileBotAvatar } from '../avatars/MobileBotAvatar'
import { botComputerUpdateTarget, type NewBotComputer } from './new-bot-computers'
import {
  readNewBotAgentChoices,
  readSignedInEmail,
  type NewBotAgentChoices
} from './new-bot-host-reads'

/** New bot's picture, with Another picture's shuffle on its corner. */
export function NewBotPicture(props: {
  avatar: MobileBotAvatarSource
  onShuffle: () => void
  onPress?: () => void
  disabled?: boolean
}) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  return (
    <View style={styles.pictureWrap}>
      <Pressable
        style={({ pressed }) => pressed && styles.pressed}
        onPress={props.onPress ?? props.onShuffle}
        disabled={props.disabled}
        hitSlop={spacing.sm}
        accessibilityRole="button"
        accessibilityLabel={
          props.onPress
            ? t('bots.new.chooseAvatar', 'Choose avatar')
            : t('bots.new.shuffle', 'Another picture')
        }
      >
        <MobileBotAvatar avatar={props.avatar} size={BOT_HERO_FACE} />
      </Pressable>
      <Pressable
        style={({ pressed }) => [styles.shuffle, pressed && styles.pressed]}
        onPress={props.onShuffle}
        disabled={props.disabled}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('bots.new.shuffle', 'Another picture')}
      >
        <Shuffle size={14} color={colors.textSecondary} />
      </Pressable>
    </View>
  )
}

/** The chosen computer's agent choices; null until it answers. `read` may share one read across
 *  callers (`readOfferAgentChoices`). */
export function useNewBotAgentChoices(
  client: RpcClient | null,
  read: (client: RpcClient) => Promise<NewBotAgentChoices> = readNewBotAgentChoices
): NewBotAgentChoices | null {
  const installedRevision = useInstalledRevision()
  const [answer, setAnswer] = useState<{ client: RpcClient; choices: NewBotAgentChoices } | null>(
    null
  )
  useEffect(() => {
    if (!client) {
      return
    }
    let live = true
    void read(client).then((choices) => {
      if (live) {
        setAnswer({ client, choices })
      }
    })
    return () => {
      live = false
    }
  }, [client, read, installedRevision])
  return answer && answer.client === client ? answer.choices : null
}

/** A server signed in to another Orca account than the paired computer's: that account's email. */
export function useOtherOrcaAccount(
  server: RpcClient | null,
  paired: RpcClient | null
): string | null {
  const [answer, setAnswer] = useState<{ server: RpcClient; email: string | null } | null>(null)
  useEffect(() => {
    if (!server || !paired) {
      return
    }
    let live = true
    void Promise.all([readSignedInEmail(server), readSignedInEmail(paired)]).then(
      ([theirs, ours]) => {
        if (live) {
          setAnswer({ server, email: theirs && ours && theirs !== ours ? theirs : null })
        }
      }
    )
    return () => {
      live = false
    }
  }, [server, paired])
  return answer && answer.server === server ? answer.email : null
}

/** Runs on: the chosen computer; locked for a suggestion that takes workspaces over where they are. */
export function NewBotRunsOnRow(props: {
  computer: NewBotComputer | undefined
  locked: boolean
  busy: boolean
  onPick: () => void
}) {
  const t = useMobileTranslation()
  const label = props.computer?.label ?? t('bots.link.computer', 'your computer')
  return (
    <ListRow
      title={t('bots.new.runsOn', 'Runs on')}
      value={label}
      valueIcon={<HostKindIcon hostId={props.computer?.hostId} size={14} />}
      picker={!props.locked}
      busy={props.busy}
      {...(props.locked ? {} : { onPress: props.onPick })}
    />
  )
}

/** Agent: the chosen agent, which opens the computer's choices; null when the computer has none. */
export function NewBotAgentRow(props: {
  agent: BotAgent | null
  /** The computer hasn't said which agents it has yet: the row waits, as the desktop's picker does. */
  loading: boolean
  busy: boolean
  onPick: () => void
}) {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const { agent } = props
  return (
    <ListRow
      title={t('bots.new.agent', 'Agent')}
      value={
        props.loading
          ? undefined
          : agent
            ? botAgentLabel(agent)
            : t('bots.new.noneInstalled', 'Not installed')
      }
      {...(agent ? { valueIcon: <MobileAgentIcon agentId={agent} size={14} /> } : {})}
      accessory={
        props.loading ? <ActivityIndicator size="small" color={colors.textMuted} /> : undefined
      }
      picker={!props.loading}
      busy={props.loading || props.busy}
      {...(!props.loading ? { onPress: props.onPick } : {})}
    />
  )
}

/** The one thing true of the chosen computer that stops or changes the bot, under its rows. */
export function newBotComputerNote(
  t: ReturnType<typeof useMobileTranslation>,
  facts: {
    host: string
    reachable: boolean
    canSwitch: boolean
    otherAccount: string | null
    noAgents: boolean
  }
): string | null {
  if (!facts.reachable) {
    if (!facts.canSwitch) {
      return t('bots.new.unreachable', 'Can’t reach {{host}}.', { host: facts.host })
    }
    return t('bots.new.cantReach', 'Can’t reach {{host}}. Pick another computer.', {
      host: facts.host
    })
  }
  if (facts.noAgents) {
    return t('bots.new.noChatAgents', 'No chat agents available on {{host}}.', { host: facts.host })
  }
  return facts.otherAccount
    ? t(
        'bots.new.otherAccount',
        '{{host}} uses its own Orca account ({{email}}). Its bots post and connect as that account.',
        { host: facts.host, email: facts.otherAccount }
      )
    : null
}

export function NewBotComputerSheet(props: {
  visible: boolean
  computers: readonly NewBotComputer[]
  chosen: string | null
  onPick: (computerId: string) => void
  onClose: () => void
}) {
  const t = useMobileTranslation()
  return (
    <ActionSheetModal
      visible={props.visible}
      title={t('bots.new.computer', 'Device')}
      message={t('bots.new.computerMessage', 'Where the bot runs.')}
      onClose={props.onClose}
      actions={props.computers.map((computer) => ({
        id: computer.id,
        label: computer.label,
        renderIcon: () => <HostKindIcon hostId={computer.hostId} size={16} />,
        checked: computer.id === props.chosen,
        disabled: computer.refusal !== undefined,
        mutedWhenDisabled: true,
        ...(computer.refusal
          ? {
              hint: computer.refusal,
              hintLines: 0,
              accessibilityLabel: `${computer.label}, ${computer.refusal}`
            }
          : {}),
        onPress: () => props.onPick(computer.id)
      }))}
    />
  )
}

export function NewBotAgentSheet(props: {
  visible: boolean
  hostLabel: string
  groups: NewBotAgentGroups
  chosen: BotAgent | null
  onPick: (agent: BotAgent) => void
  onManageAgents: () => void
  onClose: () => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(stylesSheet)
  const { installed, uninstalled } = props.groups
  return (
    <BottomDrawer visible={props.visible} onClose={props.onClose}>
      <SheetHeader title={t('bots.new.agent', 'Agent')} onClose={props.onClose} />
      <View style={styles.agentSheetBody}>
        {installed.length > 0 ? (
          <>
            <SectionHeader title={t('bots.new.installedAgents', 'Installed')} first />
            <ListGroup>
              {installed.map((agent) => (
                <ListRow
                  key={agent}
                  title={botAgentLabel(agent)}
                  leading={<MobileAgentIcon agentId={agent} size={18} />}
                  selected={agent === props.chosen}
                  accessory={
                    agent === props.chosen ? (
                      <Text style={styles.agentChosen}>{t('common.selected', 'Selected')}</Text>
                    ) : undefined
                  }
                  onPress={() => {
                    props.onPick(agent)
                    props.onClose()
                  }}
                />
              ))}
            </ListGroup>
          </>
        ) : (
          <SettingsNote>
            {t('bots.new.noInstalledAgentsHint', 'Install an agent in Settings → Agents first.')}
          </SettingsNote>
        )}
        {uninstalled.length > 0 ? (
          <>
            <SectionHeader
              title={t('bots.new.uninstalledAgents', 'Not installed')}
              first={installed.length === 0}
            />
            <ListGroup>
              {uninstalled.map((agent) => (
                <ListRow
                  key={agent}
                  title={botAgentLabel(agent)}
                  leading={<MobileAgentIcon agentId={agent} size={18} />}
                  value={t('bots.new.notInstalled', 'Not installed')}
                  valueColor={undefined}
                  navigates
                  onPress={() => {
                    props.onClose()
                    props.onManageAgents()
                  }}
                />
              ))}
            </ListGroup>
          </>
        ) : null}
        <ListGroup style={styles.agentSettingsGroup}>
          <ListRow
            title={t('orcam.agents.title', 'Agents')}
            value={t('bots.new.manageAgents', 'Install agents')}
            navigates
            onPress={() => {
              props.onClose()
              props.onManageAgents()
            }}
          />
        </ListGroup>
      </View>
    </BottomDrawer>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  agentSheetBody: { gap: spacing.sm, paddingBottom: spacing.xl },
  agentSettingsGroup: { marginTop: spacing.sm },
  agentChosen: { ...type.meta, color: colors.accentBlue },
  pictureWrap: { position: 'relative' },
  shuffle: {
    position: 'absolute',
    right: -spacing.sm,
    bottom: -spacing.sm,
    padding: spacing.xs,
    borderRadius: radii.pill,
    // bgRaised is the light sheet's own colour; the group fill lifts off the sheet in both themes.
    backgroundColor: colors.sheetGroup
  },
  pressed: { opacity: 0.7 }
}))

/** The computer refused a purpose over 200 characters because its Orca is older. */
export function NewBotPurposeUpdateNotice(props: {
  computer: NewBotComputer | undefined
  /** The computer that refused; a later pick of another computer hides the notice. */
  refusedBy: string | null
}) {
  const t = useMobileTranslation()
  return props.refusedBy === null || props.refusedBy !== props.computer?.id ? null : (
    <NewBotUpdateNotice
      computer={props.computer}
      feature={t(
        'bots.new.longerPurposeNeedsNewerOrca',
        'What it’s for is over 200 characters. Shorten it, or update for longer ones.'
      )}
    />
  )
}

/** The computer's Orca is too old to list other apps' bots to import. */
export function NewBotImportUpdateNotice(props: { computer: NewBotComputer | undefined }) {
  const t = useMobileTranslation()
  return (
    <NewBotUpdateNotice
      computer={props.computer}
      feature={t('bots.import.needsNewerOrca', 'Importing bots needs a newer version.')}
    />
  )
}

// The notice names the computer with its Update, or the server it updates.
function NewBotUpdateNotice(props: { computer: NewBotComputer | undefined; feature: string }) {
  return props.computer ? (
    <ListGroup>
      <HostUpdateNotice
        variant="row"
        feature={props.feature}
        {...botComputerUpdateTarget(props.computer)}
      />
    </ListGroup>
  ) : null
}

/** The computer refused the purpose for its length because its Orca is older than the 200-character cap. */
export function isOlderHostPurposeRefusal(error: unknown, purpose: string): boolean {
  return (
    error instanceof RpcRefusedError &&
    refusedForOlderHostPurposeLimit(error.code, error.message, purpose)
  )
}

/** The agent a card asked for, which the computer only offers to install first: not picked at first. */
export function askedNotRunnable(
  seed: NewBotSeed | undefined,
  agent: BotAgent,
  answer: NewBotAgentChoices | null
): boolean {
  return Boolean(
    seed?.askedBy && seed.agent === agent && answer?.unavailable?.[agent] !== undefined
  )
}

/** The owner's pick, else the seed's agent, while the computer offers it; until it answers, kept. A
 *  card's asked-for agent the computer would only install first isn't picked for the owner. */
export function keptAgent(
  picked: BotAgent | undefined,
  seed: NewBotSeed | undefined,
  answer: NewBotAgentChoices | null
): BotAgent | undefined {
  const wanted = picked ?? seed?.agent
  const choices = answer?.agents
  if (!wanted || !choices?.length) {
    return wanted
  }
  return choices.includes(wanted) && (picked || !askedNotRunnable(seed, wanted, answer))
    ? wanted
    : undefined
}

export type NewBotSeed = {
  proposal: BotProposal
  /** The card's asked-for agent, else the proposer's; absent when this build doesn't know it. */
  agent?: BotAgent
  /** The proposer, when its card asked for `agent`. */
  askedBy?: string
  fromOffer?: { botId: string; offerId: string }
  /** Its first turn is the hand-over, sent once the workspace moved. */
  takingOver?: true
  /** "Proposed by …" under the title. */
  origin: string
}

/** Under Agent, until the owner picks one (`picked`): the agent a bot's card asked for (`askedBy`), and when
 *  the computer `on` can't run it, so the form shows the computer's own. */
export function NewBotAskedAgentNote(props: {
  seed: NewBotSeed | undefined
  picked: BotAgent | undefined
  answer: NewBotAgentChoices | null
  on: string | undefined
}) {
  const t = useMobileTranslation()
  const { seed, answer } = props
  if (!seed?.askedBy || !seed.agent || props.picked || !answer?.agents.length) {
    return null
  }
  const values = {
    bot: seed.askedBy,
    agent: botAgentLabel(seed.agent),
    computer: props.on || t('bots.link.computer', 'your computer')
  }
  return (
    <SettingsNote>
      {answer.agents.includes(seed.agent) && !askedNotRunnable(seed, seed.agent, answer)
        ? t('bots.new.agentAsked', '{{bot}} asked for {{agent}}.', values)
        : t(
            'bots.new.agentAskedUnavailableOn',
            '{{bot}} asked for {{agent}}, which {{computer}} can’t run.',
            values
          )}
    </SettingsNote>
  )
}
