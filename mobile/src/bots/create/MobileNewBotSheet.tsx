import { useState } from 'react'
import { Alert, View } from 'react-native'
import { useRouter } from 'expo-router'
import { BottomDrawer } from '../../components/bottom-drawer/BottomDrawer'
import { BottomDrawerModalHost } from '../../components/bottom-drawer/bottom-drawer-modal-host'
import { MessageBox } from '../../components/composer-input/MessageBox'
import { TextField } from '../../components/composer-input/TextField'
import { ListGroup } from '../../components/list/ListGroup'
import { MobileBotFormHeader } from '../core/MobileBotFormHeader'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { triggerError, triggerSuccess } from '../../platform/haptics/haptics'
import { ImageLibraryPermissionError } from '../../platform/media-picking/media-picker-contract'
import { useMediaPicker } from '../../platform/media-picking/media-picker'
import { SettingsNote } from '../../settings/settings-screen-frame'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import {
  isBotMascotId,
  randomMascotAvatar,
  type BotMascotId
} from '../../../../src/shared/bot-avatar'
import {
  BOT_PURPOSE_MAX_LENGTH,
  proposalCreateParams,
  type BotProposal
} from '../../../../src/shared/bots/create/bot-proposal'
import { botTemplate } from '../../../../src/shared/bots/create/bot-templates'
import { botTemplateWord } from '../../../../src/shared/bots/create/bot-template-text'
import { MobileBotTemplatesSheet } from './MobileBotTemplatesSheet'
import { groupNewBotAgents } from './new-bot-agent-groups'
import { MobileNewBotSources } from './MobileNewBotSources'
import { MobileBotImportSheet, type BotImportFrom } from './MobileBotImportSheet'
import { MobileBotShareReceiveSheet } from '../sharing/MobileBotShareReceiveSheet'
import { useBotImportSources } from './bot-import-host-reads'
import { BOT_NAME_MAX_LENGTH, type BotAgent } from '../../../../src/shared/bot-types'
import { botAvatarUpload, botCreate } from '../core/bot-sheet-operations'
import { sendBotCreate } from '../core/send-bot-create'
import type { ListedBot, PhoneBot } from '../core/host-bots-operations'
import type { NewBotComputer } from './new-bot-computers'
import { groupFieldStylesSheet } from '../../components/composer-input/composer-input-styles'
import { BotAvatarPhotoError, botAvatarPngFromPhoto } from '../avatars/bot-avatar-photo'
import {
  choiceToAvatarFields,
  previewOfAvatarChoice,
  randomMascotChoice,
  type BotAvatarChoice
} from '../avatars/bot-avatar-studio'
import { MobileNewBotAvatarSheet } from './MobileNewBotAvatarSheet'
import {
  newBotComputerNote,
  NewBotAgentRow,
  NewBotAskedAgentNote,
  keptAgent,
  type NewBotSeed,
  NewBotAgentSheet,
  NewBotComputerSheet,
  NewBotPicture,
  NewBotImportUpdateNotice,
  NewBotPurposeUpdateNotice,
  isOlderHostPurposeRefusal,
  NewBotRunsOnRow,
  useNewBotAgentChoices,
  useOtherOrcaAccount
} from './MobileNewBotPickers'

type NewBotSheetProps = {
  visible: boolean
  /** The computer it starts on, by `NewBotComputer.id`; Runs on changes it. */
  computerId: string | null
  /** Runs on's choices: this computer, then each server. */
  computers: readonly NewBotComputer[]
  /** The bots on a computer now, so a template's name is free there ("Pull request review 2"), and a
   *  link one was made from offers that bot. */
  botsOn: (computerId: string) => readonly ListedBot[]
  /** Opens a bot already made from a pasted link or an earlier import, `homeDraft` in its Home Chat;
   *  absent, From a link doesn't show. */
  onOpenBot?: (bot: ListedBot, computer: NewBotComputer, homeDraft?: string) => void
  /** The route to a computer's bots.create; null once it can't be reached. */
  clientFor: (computerId: string) => RpcClient | null
  /** The route to the paired computer that reaches it, whose Orca account a server's is compared with. */
  pairedClientFor: (computerId: string) => RpcClient | null
  onClose: () => void
  /** The form's drawer finished closing, when a picker hasn't replaced it. */
  onAfterClose?: () => void
  /** The bot the computer made; its Home opens next, where it speaks first. */
  onCreated: (bot: PhoneBot, computer: NewBotComputer) => void
  /** A filled-in form, on a computer it pins: an offer card's proposal, whose bot answers that card,
   *  or Hand to bot's, whose bot takes the workspace over. */
  seed?: NewBotSeed
}

/** New bot from the Bots list: the desktop dialog's picture, name, agent and computer. Each opening
 *  gets its own form, so a template picked and cancelled never carries into the next New bot, and a
 *  late answer lands on a form that is gone. */
export function MobileNewBotSheet(props: NewBotSheetProps) {
  const [form, setForm] = useState({ open: props.visible, key: 0 })
  if (form.open !== props.visible) {
    setForm({ open: props.visible, key: props.visible ? form.key + 1 : form.key })
  }
  return <NewBotForm key={form.key} {...props} />
}

function NewBotForm(props: NewBotSheetProps) {
  const groupFieldStyles = useThemedStyles(groupFieldStylesSheet)
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const router = useRouter()
  const { seed } = props
  const [typedName, setTypedName] = useState<string | null>(null)
  const [purpose, setPurpose] = useState('')
  const [computerId, setComputerId] = useState(props.computerId)
  // The owner's own pick; until then the seed's agent (`keptAgent`).
  const [picked, setPicked] = useState<BotAgent | undefined>()
  const picker = useMediaPicker()
  const [photoBusy, setPhotoBusy] = useState(false)
  const [draftAvatarChoice, setDraftAvatarChoice] = useState<BotAvatarChoice>(() => {
    const seedMascot =
      seed?.proposal.mascot && isBotMascotId(seed.proposal.mascot) ? seed.proposal.mascot : null
    const id = (seedMascot ?? randomMascotAvatar(null).slice('mascot:'.length)) as BotMascotId
    return { kind: 'mascot', id, color: null, outfit: null }
  })
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The computer refused a longer purpose because its Orca is older: the update notice, not an error.
  const [purposeRefusedBy, setPurposeRefusedBy] = useState<string | null>(null)
  // Keep the draft intact while trying a template. An offer or handover stays pinned.
  const [choice, setChoice] = useState<{ proposal: BotProposal; avatar: BotAvatarChoice } | null>(
    null
  )
  const proposal = seed?.proposal ?? choice?.proposal
  const name = typedName ?? proposal?.name ?? ''
  const avatarChoice = choice?.avatar ?? draftAvatarChoice
  const setAvatarChoice = (next: BotAvatarChoice) => {
    if (choice) {
      setChoice({ ...choice, avatar: next })
    } else {
      setDraftAvatarChoice(next)
    }
  }
  const avatarPreview = previewOfAvatarChoice(avatarChoice)
  const [picking, setPicking] = useState<'template' | 'computer' | 'agent' | 'avatar' | null>(null)
  // While the computer makes the bot the form stays as it is, as the desktop dialog does.
  const pick = (next: 'template' | 'computer' | 'agent' | 'avatar') => {
    if (!creating) {
      setPicking(next)
    }
  }
  const choosePhoto = async () => {
    setPhotoBusy(true)
    try {
      const picked = await picker.pickImage('library')
      if (!picked) {
        return
      }
      const png = await botAvatarPngFromPhoto(picked)
      setAvatarChoice({ kind: 'photo', png })
    } catch (reason) {
      Alert.alert(
        t('bots.photo.pickFailed', '无法读取图片'),
        reason instanceof BotAvatarPhotoError
          ? reason.message
          : reason instanceof ImageLibraryPermissionError
            ? t('bots.picture.permissionDenied', '需要相册权限才能选择图片')
            : t('bots.picture.unreadable', '无法读取该图片，请尝试 PNG 或 JPEG')
      )
    } finally {
      setPhotoBusy(false)
    }
  }
  // Import from another app stays under the computer and agent pickers it opens.
  const [importing, setImporting] = useState(false)
  // From a link stays under the computer and agent pickers it opens.
  const [receiving, setReceiving] = useState(false)
  const listed = props.computers.find((entry) => entry.id === computerId)
  // A chosen computer that drops out keeps its name, unreachable, so Runs on can move the draft.
  const [lastChosen, setLastChosen] = useState(listed)
  if (listed && listed !== lastChosen) {
    setLastChosen(listed)
  }
  const computer = listed ?? (computerId === lastChosen?.id ? lastChosen : undefined)
  const client = listed && listed.refusal === undefined ? props.clientFor(listed.id) : null
  const answer = useNewBotAgentChoices(client)
  const groups = groupNewBotAgents(answer)
  const choices = answer ? groups.installed : null
  const importRead = useBotImportSources(seed ? null : client)
  // The kept agent moves to the computer's default (else by rank) when it lacks it, as does none
  // kept; until it answers, the kept one shows.
  const kept = keptAgent(picked, seed, answer)
  const selectedAgent =
    [kept, answer?.defaultAgent].find((id) => id && choices?.includes(id)) ?? choices?.[0] ?? null
  const agent = selectedAgent ?? 'codex'
  const otherAccount = useOtherOrcaAccount(
    computer?.hostId.startsWith('runtime:') ? client : null,
    computer ? props.pairedClientFor(computer.id) : null
  )
  // Runs on shows when there is another computer to pick, and, locked, for a seed's pinned one.
  const choosesComputer = props.computers.length > 1 || seed !== undefined || !listed
  const locked = seed !== undefined || Boolean(proposal?.worktrees?.length)
  const canSwitch =
    !locked &&
    props.computers.some((entry) => entry.id !== computerId && entry.refusal === undefined)
  const trimmed = name.trim()
  const template = botTemplate(proposal?.templateId)
  // Until the computer says which agents it has, or when it has none, it makes no bot, as the desktop's New bot.
  const agentsReady =
    client !== null && choices !== null && choices.length > 0 && selectedAgent !== null
  const ready = trimmed.length > 0 && agentsReady

  // An import names its bot on its own page.
  const create = async (imported?: { name: string; importFrom: BotImportFrom }) => {
    if (!(imported ? agentsReady : ready) || creating || !client || !computer) {
      return
    }
    setCreating(true)
    setError(null)
    setPurposeRefusedBy(null)
    // A typed purpose seeds SOUL.md as a template's does.
    const made = proposal ?? { name: trimmed, purpose: purpose.trim() }
    const fields = choiceToAvatarFields(avatarChoice)
    const png = avatarChoice.kind === 'photo' ? avatarChoice.png : null
    try {
      const created = botCreate.interpret(
        await sendBotCreate(client, botCreate.operation.method, (host, clientWriteId) =>
          botCreate.request(host, {
            clientWriteId,
            ...(imported
              ? {
                  name: imported.name,
                  agent,
                  ...(fields.avatar !== null ? { avatar: fields.avatar } : {}),
                  ...(fields.avatarColor ? { avatarColor: fields.avatarColor } : {}),
                  ...(fields.avatarOutfit ? { avatarOutfit: fields.avatarOutfit } : {}),
                  importFrom: imported.importFrom
                }
              : {
                  // A workspace with no note or branch words seeds no purpose: a plain bot, as on the desktop.
                  ...(made.purpose.trim()
                    ? proposalCreateParams({ ...made, name: trimmed }, agent, {
                        templatePackages: computer?.templatePackages === true,
                        templateNameShown: template
                          ? botTemplateWord(template, 'name', t)
                          : undefined,
                        ...(seed?.fromOffer ? { fromOffer: seed.fromOffer } : {})
                      })
                    : { name: trimmed, agent }),
                  ...(fields.avatar !== null ? { avatar: fields.avatar } : {}),
                  ...(fields.avatarColor ? { avatarColor: fields.avatarColor } : {}),
                  ...(fields.avatarOutfit ? { avatarOutfit: fields.avatarOutfit } : {}),
                  ...(seed?.takingOver ? { takingOver: true as const } : {})
                })
          })
        )
      )
      let madeBot = created.bot
      if (png) {
        try {
          const uploaded = botAvatarUpload.interpret(
            await botAvatarUpload.request(client, { botId: madeBot.id, png })
          )
          madeBot = uploaded.bot
        } catch (uploadError) {
          const message = uploadError instanceof Error ? uploadError.message : String(uploadError)
          setError(t('bots.avatar.uploadFailed', '头像上传失败：{{message}}', { message }))
        }
      }
      setTypedName(null)
      setPurpose('')
      setChoice(null)
      setDraftAvatarChoice(randomMascotChoice(avatarChoice))
      triggerSuccess()
      props.onCreated(madeBot, computer)
    } catch (error) {
      triggerError()
      if (isOlderHostPurposeRefusal(error, made.purpose)) {
        setPurposeRefusedBy(computer.id)
        return
      }
      setError(
        error instanceof Error ? error.message : t('bots.new.failed', 'Couldn’t create the bot')
      )
    } finally {
      setCreating(false)
    }
  }

  const leaveImport = () => {
    setError(null)
    setImporting(false)
  }
  const removeTemplate = () => {
    setChoice(null)
    setPurposeRefusedBy(null)
    setError(null)
  }
  const pictureView = (
    <NewBotPicture
      avatar={avatarPreview}
      disabled={creating}
      onPress={() => pick('avatar')}
      onShuffle={() => setAvatarChoice(randomMascotChoice(avatarChoice))}
    />
  )
  const pickerRows = [
    ...(choosesComputer
      ? [
          <NewBotRunsOnRow
            key="runs-on"
            computer={computer}
            locked={locked || (!listed && props.computers.length === 0)}
            busy={creating}
            onPick={() => pick('computer')}
          />
        ]
      : []),
    <NewBotAgentRow
      key="agent"
      agent={agentsReady ? selectedAgent : null}
      loading={client !== null && answer === null}
      busy={creating}
      onPick={() => pick('agent')}
    />
  ]
  const note =
    computer?.refusal ??
    newBotComputerNote(t, {
      host: computer?.label ?? t('bots.link.computer', 'your computer'),
      reachable: client !== null,
      canSwitch,
      otherAccount,
      noAgents: choices?.length === 0
    })
  const pickerNote = note ? <SettingsNote>{note}</SettingsNote> : null

  return (
    // iOS cannot present over a closing sibling Modal; the form and its pickers share one.
    <BottomDrawerModalHost>
      <MobileBotTemplatesSheet
        visible={props.visible && picking === 'template'}
        botNames={
          picking === 'template' && computer ? props.botsOn(computer.id).map((bot) => bot.name) : []
        }
        onClose={() => setPicking(null)}
        onPick={(pick) => {
          setPicking(null)
          if ('blank' in pick) {
            removeTemplate()
            return
          }
          setError(null)
          setPurposeRefusedBy(null)
          if (!trimmed) {
            setTypedName(null)
          }
          setChoice({
            proposal: pick.proposal,
            avatar: pick.proposal.mascot
              ? {
                  kind: 'mascot',
                  id: pick.proposal.mascot as BotMascotId,
                  color: null,
                  outfit: null
                }
              : draftAvatarChoice
          })
        }}
      />
      <NewBotComputerSheet
        visible={props.visible && picking === 'computer'}
        computers={props.computers}
        chosen={computerId}
        onPick={(id) => {
          setError(null)
          setComputerId(id)
        }}
        onClose={() => setPicking(null)}
      />
      <NewBotAgentSheet
        visible={props.visible && picking === 'agent'}
        hostLabel={computer?.label ?? ''}
        groups={groups}
        chosen={selectedAgent}
        onPick={setPicked}
        onManageAgents={() => {
          props.onClose()
          router.push('/orcam-agents')
        }}
        onClose={() => setPicking(null)}
      />
      <MobileNewBotAvatarSheet
        visible={props.visible && picking === 'avatar'}
        value={avatarChoice}
        onChange={setAvatarChoice}
        disabled={creating}
        photoBusy={photoBusy}
        onClose={() => setPicking(null)}
        onPickPhoto={() => void choosePhoto()}
      />
      <MobileBotImportSheet
        // A folder or pick from one computer never goes to another.
        key={computerId ?? ''}
        visible={props.visible && importing && picking === null}
        hostLabel={computer?.label ?? ''}
        updateNotice={<NewBotImportUpdateNotice computer={computer} />}
        client={client}
        read={importRead}
        picture={pictureView}
        pickerRows={pickerRows}
        pickerNote={pickerNote}
        ready={agentsReady}
        bots={computer ? props.botsOn(computer.id) : []}
        onUpdate={
          props.onOpenBot && computer
            ? (bot, draft) => props.onOpenBot?.(bot, computer, draft)
            : null
        }
        creating={creating}
        error={error}
        onBack={leaveImport}
        onClose={leaveImport}
        onAfterClose={props.onAfterClose}
        onCreate={(importName, importFrom) => void create({ name: importName, importFrom })}
      />
      {props.onOpenBot ? (
        <MobileBotShareReceiveSheet
          visible={props.visible && receiving && picking === null}
          client={client}
          bots={computer ? props.botsOn(computer.id) : []}
          agent={agent}
          pickerRows={pickerRows}
          pickerNote={pickerNote}
          ready={agentsReady}
          creating={creating}
          setCreating={setCreating}
          onBack={() => setReceiving(false)}
          onClose={props.onClose}
          onAfterClose={props.onAfterClose}
          onCreated={(bot) => computer && props.onCreated(bot, computer)}
          onOpenBot={(bot) => computer && props.onOpenBot?.(bot, computer)}
        />
      ) : null}
      <BottomDrawer
        visible={props.visible && !importing && !receiving && picking === null}
        dismissible={!creating}
        onClose={props.onClose}
        onAfterClose={props.onAfterClose}
      >
        <MobileBotFormHeader
          title={t('bots.new.title', 'New bot')}
          subtitle={
            seed?.origin ??
            (choosesComputer
              ? undefined
              : t('bots.new.runsOnHost', 'Runs on {{host}}', { host: computer?.label ?? '' }))
          }
          leading={{
            label: t('common.cancel', 'Cancel'),
            onPress: props.onClose,
            disabled: creating
          }}
          trailing={{
            label: t('bots.new.create', 'Create'),
            onPress: () => void create(),
            disabled: !ready,
            busy: creating
          }}
        />
        <View style={styles.picture}>{pictureView}</View>
        <ListGroup>
          <TextField
            key="name"
            value={name}
            onChangeText={setTypedName}
            label={proposal ? t('bots.picture.nameLabel', 'Bot name') : undefined}
            accessibilityLabel={t('bots.picture.nameLabel', 'Bot name')}
            placeholder={t('bots.new.namePlaceholder', 'Name your bot')}
            maxLength={BOT_NAME_MAX_LENGTH}
            autoFocus={!proposal && !trimmed}
            editable={!creating}
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => void create()}
            style={groupFieldStyles.line}
          />
          {proposal ? null : (
            <MessageBox
              key="purpose"
              value={purpose}
              onChangeText={(text) => {
                setPurpose(text)
                setPurposeRefusedBy(null)
              }}
              editable={!creating}
              maxLength={BOT_PURPOSE_MAX_LENGTH}
              placeholder={t('bots.new.purposePlaceholder', 'Who it is and what it does')}
              accessibilityLabel={t('bots.new.purposeLabel', 'Identity')}
              style={groupFieldStyles.lines}
            />
          )}
          {pickerRows}
        </ListGroup>
        {pickerNote}
        <NewBotAskedAgentNote seed={seed} picked={picked} answer={answer} on={computer?.label} />
        {proposal?.worktrees?.length ? (
          <SettingsNote>
            {t('bots.new.takesOverList', 'Takes over {{names}}. Their agents keep running.', {
              names: proposal.worktrees.map((entry) => entry.name).join(', ')
            })}
          </SettingsNote>
        ) : null}
        <NewBotPurposeUpdateNotice computer={computer} refusedBy={purposeRefusedBy} />
        {error ? <SettingsNote error>{error}</SettingsNote> : null}
        {seed ? null : (
          <MobileNewBotSources
            creating={creating}
            template={template}
            importRead={importRead}
            onTemplate={() => pick('template')}
            onRemove={removeTemplate}
            onImport={() => {
              setError(null)
              setImporting(true)
            }}
            onReceive={props.onOpenBot ? () => setReceiving(true) : undefined}
          />
        )}
      </BottomDrawer>
    </BottomDrawerModalHost>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  picture: { alignItems: 'center', paddingTop: spacing.sm, paddingBottom: spacing.lg }
}))
