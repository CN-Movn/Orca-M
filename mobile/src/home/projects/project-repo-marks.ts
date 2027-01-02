import type { RepoIcon } from '../../../../src/shared/repository/appearance/repo-icon'
import {
  repoMarkKey,
  resolveRepoMarkAppearances
} from '../../../../src/shared/repository/appearance/repo-mark-appearance'
import type { MobileRenderableRepoIcon } from '../../host-screen/host-screen-reply-schema'
import type { ProjectTreeRepo } from './project-tree'

export type ProjectRepoMark = {
  icon: MobileRenderableRepoIcon
  color: string
}

/** Each project's desktop mark: the chosen icon, or its two-letter monogram tinted from the repo palette. */
export function projectRepoMarks(repos: readonly ProjectTreeRepo[]): Map<string, ProjectRepoMark> {
  const input = repos.map((repo) => ({
    id: repo.id,
    displayName: repo.displayName,
    addedAt: 0,
    ...(repo.repoIcon ? { repoIcon: repo.repoIcon as RepoIcon } : {}),
    badgeColor: repo.badgeColor ?? ''
  }))
  const resolved = resolveRepoMarkAppearances(input)
  const marks = new Map<string, ProjectRepoMark>()
  for (const repo of input) {
    const mark = resolved.get(repoMarkKey(repo))
    if (mark) {
      marks.set(repo.id, { icon: mark.icon, color: mark.color })
    }
  }
  return marks
}
