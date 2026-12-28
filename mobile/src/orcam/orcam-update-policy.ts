import { canCheckForAppUpdates, appUpdateChecker } from '../app-update/app-update-runtime'
import {
  getOrcamPreference,
  hydrateOrcamPreferences,
  setOrcamPreference
} from './orcam-preferences'

const DAILY_MS = 24 * 60 * 60 * 1000

/** Honors the GitHub Release update policy: daily (checker cadence) or every app launch. */
export async function runOrcamLaunchUpdateCheck(now: number = Date.now()): Promise<void> {
  if (!canCheckForAppUpdates) {
    return
  }
  await hydrateOrcamPreferences()
  const policy = getOrcamPreference('updateCheckPolicy')
  if (policy === 'every-launch') {
    await appUpdateChecker.checkNow()
    setOrcamPreference('updateCheckLastAt', now)
    return
  }
  const last = getOrcamPreference('updateCheckLastAt')
  if (last === 0 || now - last >= DAILY_MS) {
    await appUpdateChecker.checkNow()
    setOrcamPreference('updateCheckLastAt', now)
  }
}
