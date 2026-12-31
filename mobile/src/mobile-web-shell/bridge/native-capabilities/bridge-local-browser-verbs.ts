import * as z from 'zod'

export const BRIDGE_LOCAL_BROWSER_VERB = 'native.localbrowser.act'

export const localBrowserTabSchema = z.strictObject({
  browserPageId: z.string().min(1),
  url: z.string(),
  title: z.string(),
  loading: z.boolean(),
  canGoBack: z.boolean(),
  canGoForward: z.boolean(),
  active: z.boolean(),
  index: z.number()
})

export const localBrowserResultSchema = z.strictObject({
  tabs: z.array(localBrowserTabSchema),
  activeTabId: z.string().nullable()
})

export type BridgeLocalBrowserState = z.infer<typeof localBrowserResultSchema>

export const localBrowserParamsSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('state') }),
  z.strictObject({ action: z.literal('open') }),
  z.strictObject({ action: z.literal('openTab'), url: z.string().min(1).max(4096) }),
  z.strictObject({ action: z.literal('navigate'), url: z.string().min(1).max(4096) }),
  z.strictObject({ action: z.literal('switch'), browserPageId: z.string().min(1).max(200) }),
  z.strictObject({ action: z.literal('close'), browserPageId: z.string().min(1).max(200) })
])
