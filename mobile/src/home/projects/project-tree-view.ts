import type { ProjectTreeRepo, ProjectTreeRow } from './project-tree'

export type ProjectWorktreeRow = Extract<ProjectTreeRow, { type: 'worktree' }>
export type ProjectRepoRow = Extract<ProjectTreeRow, { type: 'repo' }>
export type ProjectEmptyRow = Extract<ProjectTreeRow, { type: 'empty' }>

export type ProjectBranchNode = {
  row: ProjectWorktreeRow
  children: ProjectBranchNode[]
}

export type ProjectViewSection = {
  repo: ProjectTreeRepo
  repoRow: ProjectRepoRow
  main: ProjectBranchNode | null
  roots: ProjectBranchNode[]
  empty: ProjectEmptyRow | null
}

/** Nests the flat visible rows under each project, keeping the primary row as the main branch. */
export function buildProjectView(rows: readonly ProjectTreeRow[]): ProjectViewSection[] {
  const sections: ProjectViewSection[] = []
  let current: ProjectViewSection | null = null
  let stack: { node: ProjectBranchNode; depth: number }[] = []
  for (const row of rows) {
    if (row.type === 'repo') {
      current = {
        repo: row.repo,
        repoRow: row,
        main: null,
        roots: [],
        empty: null
      }
      sections.push(current)
      stack = []
      continue
    }
    if (!current) {
      continue
    }
    if (row.type === 'empty') {
      current.empty = row
      continue
    }
    const node: ProjectBranchNode = { row, children: [] }
    if (row.primary && row.depth === 1) {
      current.main = node
      stack = [{ node, depth: row.depth }]
      continue
    }
    while (stack.length > 0 && (stack.at(-1)?.depth ?? 0) >= row.depth) {
      stack.pop()
    }
    const parent = stack.at(-1)
    if (parent) {
      parent.node.children.push(node)
    } else {
      current.roots.push(node)
    }
    stack.push({ node, depth: row.depth })
  }
  return sections
}
