// Quiet 1.5px single-colour line illustrations on a 64 grid: restrained dot, line and plane balance.
export const ORCAM_EMPTY_KINDS = [
  'feed',
  'bots',
  'projects',
  'diff',
  'tasks',
  'artifacts',
  'search'
] as const

export type OrcaMEmptyKind = (typeof ORCAM_EMPTY_KINDS)[number]

export type OrcaMEmptyShape = {
  readonly d: string
  readonly fill?: boolean
  readonly fillRule?: 'nonzero' | 'evenodd'
}

export type OrcaMEmptyDef = {
  readonly kind: OrcaMEmptyKind
  readonly label: string
  readonly labelZh: string
  readonly shapes: readonly OrcaMEmptyShape[]
}

const circle = (cx: number, cy: number, r: number): string => {
  const left = cx - r
  return `M${left} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0Z`
}

const dot = (cx: number, cy: number, r: number): OrcaMEmptyShape => ({
  d: circle(cx, cy, r),
  fill: true
})

export const ORCAM_EMPTY_ILLUSTRATIONS: Record<OrcaMEmptyKind, OrcaMEmptyDef> = {
  feed: {
    kind: 'feed',
    label: 'All quiet',
    labelZh: '暂无动态',
    shapes: [
      { d: 'M12 36l4.5-11h31L52 36' },
      {
        d: 'M12 36h9l2.5 5h17l2.5-5h9v11a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z'
      },
      dot(18, 15, 1.5),
      { d: 'M23 15h18' },
      dot(18, 21, 1.5),
      { d: 'M23 21h10' }
    ]
  },
  bots: {
    kind: 'bots',
    label: 'No bots yet',
    labelZh: '还没有 Bot',
    shapes: [
      { d: circle(33, 34, 13) },
      dot(28.5, 32, 1.5),
      dot(37.5, 32, 1.5),
      { d: 'M29.5 39c1.8 1.8 5.2 1.8 7 0' },
      { d: 'M33 21V15' },
      dot(33, 13.5, 1.5),
      { d: 'M13 27c-1.2 2.6-1.7 5.4-1.3 8.2' }
    ]
  },
  projects: {
    kind: 'projects',
    label: 'No projects yet',
    labelZh: '还没有项目',
    shapes: [
      {
        d: 'M11 23a4 4 0 0 1 4-4h12l5 5h17a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4z'
      },
      { d: circle(25, 29.5, 2) },
      { d: circle(25, 43, 2) },
      { d: circle(39, 32, 2) },
      { d: 'M25 31.5v9.5' },
      { d: 'M25 37h6a6 6 0 0 0 6-6v1' }
    ]
  },
  diff: {
    kind: 'diff',
    label: 'No changes yet',
    labelZh: '暂无改动',
    shapes: [
      { d: 'M10 18a4 4 0 0 1 4-4h11a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z' },
      { d: 'M19.5 25v8M15.5 29h8' },
      { d: 'M15.5 39h8' },
      { d: 'M35 18a4 4 0 0 1 4-4h11a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H39a4 4 0 0 1-4-4z' },
      { d: 'M40 29h9' },
      { d: 'M40 36h9M40 42h5' },
      dot(32, 24, 1.2),
      dot(32, 32, 1.2),
      dot(32, 40, 1.2)
    ]
  },
  tasks: {
    kind: 'tasks',
    label: 'All clear',
    labelZh: '暂无任务',
    shapes: [
      { d: 'M14 18a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z' },
      { d: 'M26 15V13a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v2' },
      { d: circle(23, 25, 3) },
      { d: 'M21.4 25l1.3 1.3 2.3-2.6' },
      { d: 'M31 25h12' },
      { d: circle(23, 34, 3) },
      { d: 'M31 34h12' },
      dot(23, 43, 1.5),
      { d: 'M31 43h8' }
    ]
  },
  artifacts: {
    kind: 'artifacts',
    label: 'No artifacts yet',
    labelZh: '暂无产物',
    shapes: [
      {
        d: 'M17 13a4 4 0 0 1 4-4h16l10 10v28a4 4 0 0 1-4 4H21a4 4 0 0 1-4-4z'
      },
      { d: 'M37 9v6a4 4 0 0 0 4 4h6' },
      { d: 'M32 28l7 7-7 7-7-7z' },
      dot(32, 35, 1.7)
    ]
  },
  search: {
    kind: 'search',
    label: 'Nothing found',
    labelZh: '没有找到结果',
    shapes: [
      { d: circle(28, 28, 13) },
      { d: 'M38 38l10 10' },
      { d: 'M22 25h12M22 31h8' },
      dot(15, 46, 1.5)
    ]
  }
}

export type OrcaMEmptyIllustrationProps = {
  kind: OrcaMEmptyKind
  size?: number
  color?: string
}
