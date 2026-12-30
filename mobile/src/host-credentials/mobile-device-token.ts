export const MIGRATED_DEVICE_TOKEN_PREFIX = 'migrated:'

export function migratedDeviceTokenFor(deviceId: string): string {
  return `${MIGRATED_DEVICE_TOKEN_PREFIX}${deviceId}`
}

export function isMigratedDeviceToken(token: string): boolean {
  return token.startsWith(MIGRATED_DEVICE_TOKEN_PREFIX)
}

export function clientIdForStoredToken(deviceToken: string): string {
  return isMigratedDeviceToken(deviceToken)
    ? deviceToken.slice(MIGRATED_DEVICE_TOKEN_PREFIX.length)
    : deviceToken
}
