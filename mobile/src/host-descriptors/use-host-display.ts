import {
  resolveHostDisplay,
  type HostDisplayResolution
} from '../../../src/shared/execution-host/host-display-resolution'
import { useHostDescriptor } from './host-descriptor-store'
import { classifyLegacyHostName } from '../host-catalog/host-name-identity'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { getLocalHostTitle, isLocalOnlyMode, ORCAM_LOCAL_HOST_ID } from '../orcam/local-mode-config'
import type { HostMachine } from '../../../src/shared/execution-host/host-machine-line'

export type HostDisplaySource = {
  id: string
  name: string
  personalName?: string
  lastKnownMachineName?: string
  lastKnownHostPlatform?: NodeJS.Platform
  lastKnownHostMachine?: HostMachine
}

// Live descriptors override persisted identity even when empty; the phone’s rename still wins the title.
// Pass null while loading; older shell labels retain their legacy classification.
export function useHostDisplay(host: HostDisplaySource | null): HostDisplayResolution {
  const t = useMobileTranslation()
  const live = useHostDescriptor(host?.id)
  // Why: a source without identity fields (a page handed its host by an older shell) holds a label.
  const identity = host ? classifyLegacyHostName(host) : null
  const defaultLocalName =
    host?.id === ORCAM_LOCAL_HOST_ID &&
    isLocalOnlyMode() &&
    (host.personalName === undefined ||
      host.personalName === getLocalHostTitle() ||
      host.personalName === 'This device')
  const localHostName = defaultLocalName ? t('orcam.localDevice', 'This device') : null
  return resolveHostDisplay({
    name: localHostName ?? identity?.personalName ?? live?.machineName ?? identity?.name ?? '',
    machineName: live ? live.machineName : (host?.lastKnownMachineName ?? null),
    platform: live ? live.platform : (host?.lastKnownHostPlatform ?? null),
    machine: live ? (live.machine ?? null) : (host?.lastKnownHostMachine ?? null)
  })
}
