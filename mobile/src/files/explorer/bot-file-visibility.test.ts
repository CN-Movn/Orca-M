import { describe, expect, it } from 'vitest'
import { filterVisibleBotFileRows, isHiddenBotInternalPath } from './bot-file-visibility'

describe('bot file visibility in local mode', () => {
  it('hides .claude compatibility folders and CLAUDE.md files', () => {
    expect(isHiddenBotInternalPath('.claude')).toBe(true)
    expect(isHiddenBotInternalPath('.claude/settings.json')).toBe(true)
    expect(isHiddenBotInternalPath('docs/.claude/notes.md')).toBe(true)
    expect(isHiddenBotInternalPath('CLAUDE.md')).toBe(true)
    expect(isHiddenBotInternalPath('nested/CLAUDE.md')).toBe(true)
    expect(isHiddenBotInternalPath('CLAUDE.mdx')).toBe(false)
    expect(isHiddenBotInternalPath('SOUL.md')).toBe(false)
  })

  it('filters only when asked so remote bots retain their files', () => {
    const rows = [
      { relativePath: 'SOUL.md', name: 'SOUL.md' },
      { relativePath: '.claude', name: '.claude' },
      { relativePath: 'CLAUDE.md', name: 'CLAUDE.md' },
      { relativePath: 'memory/topic.md', name: 'topic.md' }
    ]
    expect(filterVisibleBotFileRows(rows, true).map((row) => row.relativePath)).toEqual([
      'SOUL.md',
      'memory/topic.md'
    ])
    expect(filterVisibleBotFileRows(rows, false)).toHaveLength(4)
  })
})
