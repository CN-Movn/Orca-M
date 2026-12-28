import { useRouter } from 'expo-router'
import type { ReactNode } from 'react'
import { ListRow } from '../components/list/ListGroup'
import { SettingsNote, SettingsScreen } from '../settings/settings-screen-frame'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { OrcaMIcon } from './ui/orcam-icon-adapter'

export function Page({
  title,
  children,
  footer
}: {
  title: string
  children: ReactNode
  footer?: string
}) {
  const router = useRouter()
  return (
    <SettingsScreen title={title} onBack={() => router.back()}>
      {children}
      {footer ? <SettingsNote>{footer}</SettingsNote> : null}
    </SettingsScreen>
  )
}

export function NavRow({
  title,
  subtitle,
  icon,
  onPress
}: {
  title: string
  subtitle?: string
  icon: Parameters<typeof OrcaMIcon>[0]['name']
  onPress: () => void
}) {
  const colors = useMobileColors()
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      leading={<OrcaMIcon name={icon} size={18} color={colors.textSecondary} />}
      navigates
      onPress={onPress}
    />
  )
}
