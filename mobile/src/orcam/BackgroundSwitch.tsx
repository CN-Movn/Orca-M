import { requireOptionalNativeModule } from 'expo-modules-core'
import { useEffect, useState } from 'react'
import { MobileSwitch } from '../components/controls/MobileSwitch'
import { Alert } from 'react-native'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'

const background = requireOptionalNativeModule<{
  backgroundEnabled(): Promise<boolean>
  setBackgroundEnabled(enabled: boolean): Promise<boolean>
}>('OrcaMLocalHost')
export function BackgroundSwitch() {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const t = useMobileTranslation()
  const title = t('orcam.agents.keepAwake', 'Keep running in background')
  useEffect(() => {
    void background
      ?.backgroundEnabled?.()
      .then(setEnabled)
      .catch(() => setEnabled(null))
  }, [])
  if (!background || enabled === null) {
    return null
  }
  return (
    <ListRow
      title={title}
      accessory={
        <MobileSwitch
          accessibilityLabel={title}
          value={enabled}
          disabled={saving}
          onValueChange={(next) => {
            setSaving(true)
            setEnabled(next)
            void background
              .setBackgroundEnabled(next)
              .catch(() => {
                setEnabled(!next)
                Alert.alert(
                  t(
                    'orcam.agents.backgroundFailed',
                    'Could not change background settings. Check notification permissions and free space.'
                  )
                )
              })
              .finally(() => setSaving(false))
          }}
        />
      }
    />
  )
}
