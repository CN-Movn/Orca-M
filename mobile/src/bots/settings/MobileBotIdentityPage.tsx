// Name and picture: the desktop header's rename and picture picker on one page. Everything, a picked
// photo included, saves on Done, so Cancel keeps the picture: an upload overwrites the bot's only copy.
import { useState, type ReactNode } from 'react'
import { BOT_NAME_MAX_LENGTH } from '../../../../src/shared/bot-types'
import { wornBotOutfit } from '../../../../src/shared/bots/avatars/bot-avatar-outfit'
import type { BotUpdateParams } from '../../../../src/shared/rpc-contract/bots-params'
import { TextField } from '../../components/composer-input/TextField'
import { MobileBotFormHeader } from '../core/MobileBotFormHeader'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { ImageLibraryPermissionError } from '../../platform/media-picking/media-picker-contract'
import { useMediaPicker } from '../../platform/media-picking/media-picker'
import { SettingsNote } from '../../settings/settings-screen-frame'
import { spacing } from '../../theme/mobile-theme'
import { useBotDraftBack } from './use-bot-draft-back'
import { BotAvatarPhotoError, botAvatarPngFromPhoto } from '../avatars/bot-avatar-photo'
import type { SheetBot } from '../core/bot-sheet-operations'
import type { MobileBotAvatarSource } from '../host-bot-row-facts'
import {
  BotAvatarStudio,
  choiceFromAvatarString,
  choiceToAvatarFields,
  randomMascotChoice,
  sameAvatarChoice,
  type BotAvatarChoice
} from '../avatars/bot-avatar-studio'

type IdentityUpdates = Pick<
  BotUpdateParams['updates'],
  'name' | 'avatar' | 'avatarColor' | 'avatarOutfit'
>

export function MobileBotIdentityPage(props: {
  bot: SheetBot
  avatar: MobileBotAvatarSource
  /** The host keeps a mascot's background; an older one drops it, so the row hides. */
  takesColor: boolean
  /** The host keeps what a mascot wears; an older one refuses it, so the outfits hide. */
  takesOutfit: boolean
  disabled: boolean
  banner: ReactNode
  onCancel: () => void
  /** Saves the changed fields; resolves true once the host took them. */
  onSave: (updates: IdentityUpdates) => Promise<boolean>
  /** Uploads a square 512 px PNG; resolves true once the host took it. */
  onUpload: (png: string) => Promise<boolean>
  showToast: (message: string) => void
}) {
  const t = useMobileTranslation()
  const picker = useMediaPicker()
  const { bot } = props
  const [opened] = useState(() => ({
    name: bot.name,
    choice: choiceFromAvatarString(
      bot.avatar,
      bot.avatarColor,
      wornBotOutfit(bot.avatarOutfit),
      props.avatar
    )
  }))
  const [name, setName] = useState(opened.name)
  const [choice, setChoice] = useState<BotAvatarChoice>(opened.choice)
  const [busy, setBusy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)

  const trimmed = name.trim()
  const locked = props.disabled || busy
  const avatarChanged = !sameAvatarChoice(choice, opened.choice)
  const png = choice.kind === 'photo' ? choice.png : null
  const guard = useBotDraftBack(
    Boolean(name !== opened.name || avatarChanged || png),
    busy,
    t('bots.picture.profile', 'Bot profile'),
    props.onCancel
  )

  const done = async () => {
    if (locked || trimmed === '') {
      return
    }
    const updates: IdentityUpdates = {}
    if (trimmed !== opened.name) {
      updates.name = trimmed
    }
    if (avatarChanged && choice.kind !== 'photo') {
      const fields = choiceToAvatarFields(choice)
      updates.avatar = fields.avatar
      updates.avatarColor = fields.avatarColor
      updates.avatarOutfit = fields.avatarOutfit
    }
    const edits = Object.keys(updates).length > 0
    if (!edits && !png) {
      props.onCancel()
      return
    }
    setBusy(true)
    const ok = (!edits || (await props.onSave(updates))) && (!png || (await props.onUpload(png)))
    setBusy(false)
    if (ok) {
      props.onCancel()
    }
  }

  const choosePhoto = async () => {
    setPhotoBusy(true)
    try {
      const picked = await picker.pickImage('library')
      if (!picked) {
        return
      }
      setChoice({ kind: 'photo', png: await botAvatarPngFromPhoto(picked) })
    } catch (error) {
      props.showToast(
        error instanceof BotAvatarPhotoError
          ? error.message
          : error instanceof ImageLibraryPermissionError
            ? t('bots.picture.permissionDenied', 'Photo permission denied')
            : t('bots.picture.unreadable', "Orca can't read that image. Try PNG or JPEG.")
      )
    } finally {
      setPhotoBusy(false)
    }
  }

  return (
    <>
      {guard.prompt}
      <MobileBotFormHeader
        title={t('bots.picture.profile', 'Bot profile')}
        titleAccessibilityLabel={t('bots.picture.title', 'Name and picture')}
        leading={{ label: t('common.cancel', 'Cancel'), onPress: props.onCancel, disabled: busy }}
        trailing={{
          label: t('common.done', 'Done'),
          onPress: () => void done(),
          disabled: locked || trimmed === '',
          busy
        }}
      />
      {props.banner}
      <BotAvatarStudio
        value={choice}
        onChange={setChoice}
        fallbackPreview={props.avatar}
        disabled={locked}
        takesColor={props.takesColor}
        takesOutfit={props.takesOutfit}
        photoBusy={photoBusy}
        onPickPhoto={() => void choosePhoto()}
        onRandom={() => setChoice(randomMascotChoice(choice))}
        afterHero={
          <TextField
            value={name}
            onChangeText={setName}
            placeholder={t('bots.new.namePlaceholder', 'Name your bot')}
            maxLength={BOT_NAME_MAX_LENGTH}
            editable={!locked}
            label={t('bots.picture.nameLabel', 'Bot name')}
            returnKeyType="done"
            onSubmitEditing={() => void done()}
            style={{ marginBottom: spacing.lg }}
          />
        }
      />
      {bot.slack ? (
        <SettingsNote>
          {t('bots.picture.slackToo', 'Changes your bot’s picture in Slack too.')}
        </SettingsNote>
      ) : null}
    </>
  )
}
