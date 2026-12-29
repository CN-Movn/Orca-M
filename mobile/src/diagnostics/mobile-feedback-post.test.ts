import { expect, it, vi, afterEach } from 'vitest'
afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})
it.each(['', 'http://external.example/report', 'https://reports.example/submit'])(
  'keeps reports local unless explicitly configured for secure delivery %s',
  async (url) => {
    vi.stubEnv('EXPO_PUBLIC_ORCAM_LOCAL_ONLY', '1')
    vi.stubEnv('EXPO_PUBLIC_ORCAM_FEEDBACK_URL', url)
    const { postMobileFeedback } = await import('./mobile-feedback-post')
    const destinations: string[] = []
    await postMobileFeedback(
      { feedback: 'example', submissionType: 'crash', appVersion: '1', platform: 'android' },
      async (destination) => {
        destinations.push(destination)
        return new Response()
      }
    )
    expect(destinations).toEqual(url.startsWith('https:') ? [url] : [])
  }
)
