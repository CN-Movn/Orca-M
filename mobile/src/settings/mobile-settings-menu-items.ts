import {
  Bell,
  Bot,
  Globe,
  Info,
  LifeBuoy,
  MessageSquare,
  Mic,
  MonitorSmartphone,
  Shield,
  SunMoon,
  Terminal,
  Wrench
} from 'lucide-react-native'
import type { MobileSettingsMenuItem } from './mobile-settings-menu'
import type { Translate } from '../i18n/mobile-i18n'
import { getLocalBrandConfig, isLocalOnlyMode } from '../orcam/local-mode-config'

/** Settings' groups: paired hosts, how the app looks and sounds, its surfaces, then help. */
export function mobileSettingsMenuGroups({
  push,
  openExternal,
  appearanceValue,
  aboutValue,
  t
}: {
  push: (route: string) => void
  openExternal: (url: string) => void
  appearanceValue?: string
  aboutValue?: string
  t: Translate
}): [
  MobileSettingsMenuItem[],
  MobileSettingsMenuItem[],
  MobileSettingsMenuItem[],
  MobileSettingsMenuItem[]
] {
  const hostItems: MobileSettingsMenuItem[] = isLocalOnlyMode()
    ? [
        {
          id: 'hosts',
          label: getLocalBrandConfig().localHostTitle,
          icon: MonitorSmartphone,
          onPress: () => push('/host-settings')
        },
        {
          id: 'localAgents',
          label: t('orcam.menu.agents', '智能体'),
          icon: Bot,
          onPress: () => push('/orcam-agents')
        }
      ]
    : [
        {
          id: 'hosts',
          label: t('diagnostics.useTroubleshootDiagnostics.hosts', 'Hosts'),
          icon: MonitorSmartphone,
          onPress: () => push('/host-settings')
        }
      ]
  return [
    hostItems,
    [
      {
        id: 'appearance',
        label: t('settings.menuItems.appearance', 'Appearance'),
        icon: SunMoon,
        value: appearanceValue,
        onPress: () => push('/appearance-settings')
      },
      {
        id: 'notifications',
        label: t('settings.menuItems.notifications', 'Notifications'),
        icon: Bell,
        onPress: () => push('/notifications')
      },
      {
        id: 'voice',
        label: t('settings.menuItems.voice', 'Voice'),
        icon: Mic,
        onPress: () => push('/voice-settings')
      }
    ],
    [
      ...(!isLocalOnlyMode()
        ? [
            {
              id: 'terminal',
              label: t('settings.menuItems.terminal', 'Terminal'),
              icon: Terminal,
              onPress: () => push('/terminal-settings')
            }
          ]
        : []),
      {
        id: 'nativeChat',
        label: t('settings.menuItems.chat', 'Chat'),
        icon: MessageSquare,
        onPress: () => push('/native-chat-settings')
      },
      {
        id: 'browser',
        label: t('settings.menuItems.browser', 'Browser'),
        icon: Globe,
        onPress: () => push('/browser-settings')
      }
    ],
    [
      {
        id: 'troubleshoot',
        label: t('settings.menuItems.troubleshooting', 'Troubleshooting'),
        icon: Wrench,
        onPress: () => push('/troubleshoot')
      },
      {
        id: 'about',
        label: t('settings.menuItems.about', 'About'),
        icon: Info,
        value: aboutValue,
        onPress: () => push('/about')
      },
      {
        id: 'privacyPolicy',
        label: t('settings.menuScreen.privacyPolicy', 'Privacy policy'),
        icon: Shield,
        external: true,
        onPress: () => openExternal('https://orca.dev/privacy')
      },
      {
        id: 'support',
        label: t('settings.menuScreen.support', 'Support'),
        icon: LifeBuoy,
        external: true,
        onPress: () => openExternal('https://github.com/stablyai/orca/issues')
      }
    ]
  ]
}
