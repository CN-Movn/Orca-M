import { View, type LayoutChangeEvent } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { MobileAgentIcon } from '../components/icons/MobileAgentIcon'
import { ListGroup, ListRow, SectionHeader } from '../components/list/ListGroup'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { localAuthPanelStylesSheet } from './local-auth-panel-styles'

export function LocalCliLoginPanel(props: {
  agentId: 'copilot' | 'cline'
  title: string
  command: string
  highlighted?: boolean
  onLayout?: (event: LayoutChangeEvent) => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(localAuthPanelStylesSheet)
  const colors = useMobileColors()
  return (
    <View
      onLayout={props.onLayout}
      style={[styles.section, props.highlighted && styles.sectionFocused]}
    >
      <SectionHeader
        title={props.title}
        icon={<MobileAgentIcon agentId={props.agentId} size={14} />}
      />
      <ListGroup>
        <ListRow
          title={t('accounts.local.cliLogin', 'CLI 登录')}
          subtitle={props.command}
          subtitleMono
          leading={<MobileAgentIcon agentId={props.agentId} size={16} />}
          value={t('accounts.local.copy', '复制')}
          valueColor={colors.accentBlue}
          onPress={() => void Clipboard.setStringAsync(props.command)}
        />
      </ListGroup>
    </View>
  )
}
