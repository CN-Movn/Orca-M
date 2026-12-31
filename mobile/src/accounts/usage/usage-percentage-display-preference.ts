import type { UsagePercentageDisplay } from '../../../../src/shared/agent-usage/display/usage-percentage-display'
import { createStoredPreference } from '../../storage/create-stored-preference'

// Per device, like desktop's setting: one phone can show remaining while the desktop shows used.
export const USAGE_PERCENTAGE_DISPLAY_KEY = 'orca:usagePercentageDisplay'

/** The phone shows remaining quota by default; an explicit saved choice wins. */
export function decodeMobileUsagePercentageDisplay(value: unknown): UsagePercentageDisplay {
  return value === 'used' || value === 'remaining' ? value : 'remaining'
}

/** Whether this phone's usage bars show the percentage remaining (default) or used. */
export const { useValue: useUsagePercentageDisplay, setValue: setUsagePercentageDisplay } =
  createStoredPreference<UsagePercentageDisplay>({
    key: USAGE_PERCENTAGE_DISPLAY_KEY,
    initial: 'remaining',
    decode: decodeMobileUsagePercentageDisplay,
    encode: String,
    saveFailedMessage: 'Usage percentage display could not be saved'
  })
