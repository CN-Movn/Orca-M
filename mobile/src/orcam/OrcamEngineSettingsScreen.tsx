import { useRouter } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsAppUpdateSection } from '../settings/settings-app-update-section'
import { SettingsNote, SettingsScreen, SettingsSection } from '../settings/settings-screen-frame'
import { useAppUpdateState } from '../app-update/app-update-runtime'
import { LocalRuntimeCard } from './LocalRuntimeCard'
import { PreferenceChoiceRow } from './orcam-host-settings'

export function OrcamEngineSettingsScreen() {
  const t = useMobileTranslation()
  const router = useRouter()
  const update = useAppUpdateState()
  const lastChecked =
    update.lastCheckedAt === null
      ? t('orcam.engine.neverChecked', '从未检查')
      : new Date(update.lastCheckedAt).toLocaleString()
  return (
    <SettingsScreen title={t('orcam.engine.title', '本机引擎与更新')} onBack={() => router.back()}>
      <LocalRuntimeCard first onOpenAgents={() => router.push('/orcam-agents')} />
      <SettingsSection
        title={t('orcam.engine.updatePolicy', '更新策略（GitHub Release）')}
        footer={t(
          'orcam.engine.updatePolicyFooter',
          'APK 更新通过 GitHub Release 检查并引导系统安装器；桌面端更新通道、远程服务器更新与退出并安装已裁剪。'
        )}
      >
        <PreferenceChoiceRow
          prefKey="updateCheckPolicy"
          title={t('orcam.engine.checkFrequency', '检查更新频率')}
          options={[
            { value: 'daily', label: t('orcam.engine.daily', '按天检查（每 24 小时）') },
            { value: 'every-launch', label: t('orcam.engine.everyLaunch', '每次启动检查') }
          ]}
        />
        <ListRow title={t('orcam.engine.lastChecked', '最近检查')} value={lastChecked} />
      </SettingsSection>
      <SettingsAppUpdateSection />
      <SettingsSection title={t('orcam.engine.links', '本机入口')}>
        <ListRow
          title={t('orcam.engine.hostSettings', '本机宿主设置（Orca 原生）')}
          subtitle={t('orcam.engine.hostSettingsHint', '查看本机连接、端点、诊断与运行时状态')}
          navigates
          onPress={() => router.push('/host-settings')}
        />
        <ListRow
          title={t('orcam.engine.about', '关于 Orca-M')}
          subtitle={t('orcam.engine.aboutHint', '版本、开源源码与 GitHub 星标')}
          navigates
          onPress={() => router.push('/about')}
        />
      </SettingsSection>
      <SettingsNote>
        {t(
          'orcam.engine.note',
          '本机 PRoot 镜像与 orcad 数据存储在 App 私有安全目录；项目与克隆默认保存到 /sdcard/Download。'
        )}
      </SettingsNote>
    </SettingsScreen>
  )
}
