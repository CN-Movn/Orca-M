import { useCallback, useMemo, useState } from 'react'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import { useOpenMobileSession } from '../../session/use-open-mobile-session'
import { botChildSessions, type BotChildSession } from '../bots/bot-child-sessions'
import type { HomeBotRow } from '../bots/home-bot-rows'
import type { MobileHomeData } from '../use-mobile-home-data'

export function useBotChildSessions(args: {
  listedRows: readonly HomeBotRow[]
  worktreeInfo: MobileHomeData['worktreeInfo']
  activeNow: number
  onOpenBot: (row: HomeBotRow, paneKey?: string) => void
}) {
  const { listedRows, worktreeInfo, activeNow, onOpenBot } = args
  const openMobileSession = useOpenMobileSession()
  const [collapsedChildren, setCollapsedChildren] = useState<ReadonlySet<string>>(() => new Set())
  const toggleChildren = useCallback((rowKey: string) => {
    setCollapsedChildren((current) => {
      const next = new Set(current)
      if (next.has(rowKey)) {
        next.delete(rowKey)
      } else {
        next.add(rowKey)
      }
      return next
    })
  }, [])
  const childrenByRowKey = useMemo(() => {
    const map = new Map<string, readonly BotChildSession[]>()
    for (const row of listedRows) {
      if (row.kind !== 'bot' || row.executionHost !== LOCAL_EXECUTION_HOST_ID) {
        continue
      }
      const info = worktreeInfo[row.pairedHostId]
      if (!info) {
        continue
      }
      map.set(row.key, botChildSessions(row, info, activeNow))
    }
    return map
  }, [activeNow, listedRows, worktreeInfo])
  const openChildSession = useCallback(
    (row: HomeBotRow, child: BotChildSession) => {
      if (child.inBotHome) {
        onOpenBot(row, child.paneKey ?? undefined)
        return
      }
      openMobileSession({
        hostId: row.pairedHostId,
        worktreeId: child.worktreeId,
        name: child.title,
        standalone: true,
        ...(child.paneKey ? { paneKey: child.paneKey } : {})
      })
    },
    [onOpenBot, openMobileSession]
  )
  const openMainChat = useCallback(
    (row: HomeBotRow, paneKey?: string) => {
      const main = childrenByRowKey.get(row.key)?.find((child) => child.kind === 'main')
      if (main && !paneKey) {
        openChildSession(row, main)
        return
      }
      onOpenBot(row, paneKey)
    },
    [childrenByRowKey, onOpenBot, openChildSession]
  )
  return { childrenByRowKey, collapsedChildren, toggleChildren, openChildSession, openMainChat }
}
