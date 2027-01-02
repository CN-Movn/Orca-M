import { describe, expect, it } from 'vitest'
import { projectRepoMarks } from './project-repo-marks'

describe('Project repo marks', () => {
  it('derives a monogram and tinted color for projects without a chosen icon', () => {
    const marks = projectRepoMarks([
      { id: 'repo-a', displayName: 'Orca-M' },
      { id: 'repo-b', displayName: 'sopc-skill' }
    ])
    const alpha = marks.get('repo-a')
    const beta = marks.get('repo-b')
    expect(alpha?.icon.type).toBe('letters')
    expect(beta?.icon.type).toBe('letters')
    expect(alpha?.color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(beta?.color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(alpha?.color).not.toBe(beta?.color)
  })

  it('keeps a chosen project icon and explicit badge color', () => {
    const marks = projectRepoMarks([
      {
        id: 'repo-a',
        displayName: 'Orca-M',
        repoIcon: { type: 'lucide', name: 'Rocket' },
        badgeColor: '#ef4444'
      }
    ])
    expect(marks.get('repo-a')).toEqual({
      icon: { type: 'lucide', name: 'Rocket' },
      color: '#ef4444'
    })
  })
})
