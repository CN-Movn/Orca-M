const HIDDEN_INTERNAL_PATH = /(^|\/)(?:\.claude|CLAUDE\.md)(?:\/|$)/i

export function isHiddenBotInternalPath(relativePath: string): boolean {
  return HIDDEN_INTERNAL_PATH.test(relativePath)
}

export function filterVisibleBotFileRows<T extends { relativePath: string }>(
  rows: readonly T[],
  hideInternal: boolean
): readonly T[] {
  return hideInternal ? rows.filter((row) => !isHiddenBotInternalPath(row.relativePath)) : rows
}
