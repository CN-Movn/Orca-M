import type { RpcContext } from '../core'
import { isPersonCaller } from '../methods/orchestration/access/worker-approval-access'

/** Only the local Android owner app talking directly to its own local engine. */
export function isLocalMobileOwner(
  context: Pick<RpcContext, 'clientKind' | 'caller' | 'plugin' | 'callerScope'>
): boolean {
  return (
    process.env.ORCA_LOCAL_MOBILE_OWNER === '1' &&
    context.clientKind === 'mobile' &&
    isPersonCaller(context) &&
    context.callerScope?.kind !== 'relayed-browser'
  )
}
