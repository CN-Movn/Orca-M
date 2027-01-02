import { useState } from 'react'
import { useLocalSearchParams } from 'expo-router'
import { firstParam } from '../src/navigation/route-param-reader'
import { NewWorkspaceOverlay } from '../src/new-workspace/NewWorkspaceOverlay'
import { readOfferedHostIds } from '../src/new-workspace/new-workspace-overlay-route'
import { isRemoteOnlyFeatureHidden, ORCAM_LOCAL_HOST_ID } from '../src/orcam/local-mode-config'

/** New Workspace, over Home or a computer's screens. */
export default function NewWorkspaceOverlayRoute() {
  const params = useLocalSearchParams<{
    hostIds?: string | string[]
    overHost?: string | string[]
    resume?: string | string[]
  }>()
  const [offered] = useState(() => {
    const ids = readOfferedHostIds(firstParam(params.hostIds))
    return isRemoteOnlyFeatureHidden('multiHostPicker')
      ? ids.filter((id) => id === ORCAM_LOCAL_HOST_ID)
      : ids
  })
  return (
    <NewWorkspaceOverlay
      offered={offered}
      overHost={firstParam(params.overHost) === '1'}
      resume={firstParam(params.resume) === '1'}
    />
  )
}
