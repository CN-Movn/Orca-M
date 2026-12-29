import { ScrollView, StyleSheet } from 'react-native'
import { BottomDrawer } from '../../components/bottom-drawer/BottomDrawer'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { BotAvatarStudio, type BotAvatarChoice } from '../avatars/bot-avatar-studio'

/** New bot's avatar studio in a drawer; covers native presets, Orca-M marks and letter badges. */
export function MobileNewBotAvatarSheet(props: {
  visible: boolean
  value: BotAvatarChoice
  onChange: (next: BotAvatarChoice) => void
  disabled: boolean
  photoBusy: boolean
  onClose: () => void
  onPickPhoto: () => void
}) {
  const t = useMobileTranslation()
  return (
    <BottomDrawer
      visible={props.visible}
      dismissible={!props.disabled && !props.photoBusy}
      onClose={props.onClose}
    >
      <SheetHeader
        title={t('bots.picture.chooseAvatar', 'Choose avatar')}
        leading={{
          label: t('common.cancel', 'Cancel'),
          onPress: props.onClose,
          disabled: props.photoBusy
        }}
        trailing={{
          label: t('common.done', 'Done'),
          onPress: props.onClose,
          disabled: props.photoBusy
        }}
      />
      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <BotAvatarStudio
          value={props.value}
          onChange={props.onChange}
          disabled={props.disabled}
          takesColor
          takesOutfit
          photoBusy={props.photoBusy}
          onPickPhoto={props.onPickPhoto}
        />
      </ScrollView>
    </BottomDrawer>
  )
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 }
})
