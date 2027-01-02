import { Plus } from 'lucide-react-native'
import type { Translate } from '../../i18n/mobile-i18n'
import { MobileBotFaceIcon } from '../../components/icons/MobileBotFaceIcon'

/** The Feed + always opens the Start menu when it has anything to offer, even with no bots yet. */
export function feedSearchPlusAvailable(input: {
  hasBots: boolean
  onNewWorkspace?: () => void
  onNewBot?: () => void
}): boolean {
  return input.hasBots || input.onNewWorkspace !== undefined || input.onNewBot !== undefined
}

export function feedStartActions(
  t: Translate,
  props: {
    onNewWorkspace?: () => void
    onNewBot?: () => void
  }
) {
  return [
    props.onNewWorkspace
      ? {
          key: 'workspace',
          title: t('home.search.newThreadOrWorkspace', 'New thread or workspace'),
          icon: Plus,
          onPress: props.onNewWorkspace
        }
      : null,
    props.onNewBot
      ? {
          key: 'bot',
          title: t('home.search.newBot', 'New bot'),
          icon: MobileBotFaceIcon,
          onPress: props.onNewBot
        }
      : null
  ].filter((start) => start !== null)
}
