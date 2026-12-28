import { View } from 'react-native'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { NotificationDotSignal } from '../notification-dots'

export function NotificationDot({
  signal,
  size = 9,
  ringColor
}: {
  signal: NotificationDotSignal
  size?: number
  ringColor?: string
}) {
  const colors = useMobileColors()
  if (signal === 'none') {
    return null
  }
  const color =
    signal === 'red'
      ? colors.statusRed
      : signal === 'yellow'
        ? colors.statusAmber
        : colors.agentDone
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        width: size + (ringColor ? 4 : 0),
        height: size + (ringColor ? 4 : 0),
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: ringColor
      }}
    >
      <View style={{ width: size, height: size, borderRadius: 999, backgroundColor: color }} />
    </View>
  )
}
