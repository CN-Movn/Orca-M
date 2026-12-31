import { defineMethod } from '../../core'
import { UsageCallParams } from '#shared/backend/backend-service-contract'
import { invokeHostUsageAnalytics } from '../../../../usage/host-usage-analytics'
import { isLocalMobileOwner } from '../../callers/local-mobile-owner'

// The host that holds the agent transcripts computes their usage; clients only read it.
export const USAGE_ANALYTICS_METHODS = [
  defineMethod({
    name: 'usage.call',
    permission: 'workspace',
    share: 'not-shared',
    // The local Android owner reads local OpenCode/Codex usage from its own engine; other phones stay refused.
    callers: { phone: 'execution-host', teammate: 'refused' },
    params: UsageCallParams,
    handler: async (params, context) => {
      if (context.clientKind === 'mobile' && !isLocalMobileOwner(context)) {
        throw new Error('Usage analytics from a phone are only available in Orca-M local mode.')
      }
      return invokeHostUsageAnalytics(params)
    }
  })
]
