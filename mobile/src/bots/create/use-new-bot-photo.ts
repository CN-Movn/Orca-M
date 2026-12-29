import { ImageLibraryPermissionError } from '../../platform/media-picking/media-picker-contract'
import { useMediaPicker } from '../../platform/media-picking/media-picker'
import { BotAvatarPhotoError, botAvatarPngFromPhoto } from '../avatars/bot-avatar-photo'
import { useState } from 'react'
import { Alert } from 'react-native'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import type { BotAvatarChoice } from '../avatars/bot-avatar-studio'

export function useNewBotPhoto(setAvatarChoice: (value: BotAvatarChoice) => void) {
  const t = useMobileTranslation()
  const picker = useMediaPicker()
  const [photoBusy, setPhotoBusy] = useState(false)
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
  return { choosePhoto, photoBusy }
}
