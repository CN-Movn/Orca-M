// Ten quiet-paper Bot badges on a 48 grid: Swiss geometry, ink seals and minimal animal outlines.
export const ORCAM_AVATAR_PRESETS = [
  'orca',
  'fox',
  'crane',
  'moth',
  'arch',
  'grid',
  'orbit',
  'sprig',
  'tide',
  'seal'
] as const

export type OrcaMAvatarPreset = (typeof ORCAM_AVATAR_PRESETS)[number]

export type OrcaMAvatarShape = {
  readonly d: string
  readonly role: 'ink' | 'accent'
  readonly fill?: boolean
  readonly fillRule?: 'nonzero' | 'evenodd'
  readonly strokeWidth?: number
}

export type OrcaMAvatarDef = {
  readonly id: OrcaMAvatarPreset
  readonly label: string
  readonly labelZh: string
  readonly background: { readonly light: string; readonly dark: string }
  readonly ink: { readonly light: string; readonly dark: string }
  readonly accent: { readonly light: string; readonly dark: string }
  readonly shapes: readonly OrcaMAvatarShape[]
}

const circle = (cx: number, cy: number, r: number): string => {
  const left = cx - r
  return `M${left} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0Z`
}

export const ORCAM_AVATARS: Record<OrcaMAvatarPreset, OrcaMAvatarDef> = {
  orca: {
    id: 'orca',
    label: 'Orca fin',
    labelZh: '虎鲸背鳍',
    background: { light: '#DCE7EF', dark: '#22303B' },
    ink: { light: '#16242E', dark: '#E6EEF4' },
    accent: { light: '#FFFFFF', dark: '#A9C9DC' },
    shapes: [
      {
        d: 'M12 33C19 32 24 26 25 13C29 19 31 25 36 28C30 33.5 20 36.5 12 33Z',
        role: 'ink',
        fill: true
      },
      { d: 'M11 36.5c4-1.8 8-1.8 13 0s9 1.8 13 0', role: 'accent' }
    ]
  },
  fox: {
    id: 'fox',
    label: 'Geometric fox',
    labelZh: '几何狐面',
    background: { light: '#F1E2D7', dark: '#352A25' },
    ink: { light: '#4A342B', dark: '#F1DDD2' },
    accent: { light: '#C58B6B', dark: '#D8A88E' },
    shapes: [
      { d: 'M12 13L20 16L24 13L28 16L36 13L39 22L35 32L24 38L13 32L9 22Z', role: 'ink' },
      { d: circle(18.5, 24, 1.4), role: 'ink', fill: true },
      { d: circle(29.5, 24, 1.4), role: 'ink', fill: true },
      { d: 'M22.4 29.6h3.2L24 32z', role: 'accent', fill: true }
    ]
  },
  crane: {
    id: 'crane',
    label: 'Line crane',
    labelZh: '线描鹤',
    background: { light: '#E8EAEC', dark: '#272B30' },
    ink: { light: '#2F3640', dark: '#E5E9EE' },
    accent: { light: '#8FA3B0', dark: '#9FB3C2' },
    shapes: [
      { d: 'M14 28c0-5 4-8 9-8s8 3 8 7-4 7-9 7c-2 0-4-.5-5-1.5', role: 'ink' },
      { d: 'M31 21c.5-4.5 2-8 5-10', role: 'ink' },
      { d: 'M35.5 11.5l4.5-1.5-2.5 3.5', role: 'ink' },
      { d: 'M21 25c2-2.5 5-3.5 8-3', role: 'accent' },
      { d: 'M19 34l-1 4.5M27 34l1 4.5', role: 'ink' }
    ]
  },
  moth: {
    id: 'moth',
    label: 'Minimal moth',
    labelZh: '极简飞蛾',
    background: { light: '#EFE9E2', dark: '#302C28' },
    ink: { light: '#3D372F', dark: '#EDE5DA' },
    accent: { light: '#B49B7A', dark: '#C9B393' },
    shapes: [
      { d: 'M24 22c-5-8-13-8-14-1-1 6 6 9 14 5 8 4 15 1 14-5-1-7-9-7-14 1Z', role: 'ink' },
      { d: 'M13 23c2-2 4-2 6-1M35 23c-2-2-4-2-6-1', role: 'accent' },
      { d: 'M24 19v18', role: 'ink' },
      { d: 'M24 19l-4-6M24 19l4-6', role: 'ink' }
    ]
  },
  arch: {
    id: 'arch',
    label: 'Swiss arch',
    labelZh: '瑞士拱门',
    background: { light: '#F0ECE4', dark: '#2F2C27' },
    ink: { light: '#3D3A34', dark: '#EDE8DF' },
    accent: { light: '#B7A78F', dark: '#C7B79F' },
    shapes: [
      { d: 'M13 37V25a11 11 0 0 1 22 0v12', role: 'ink' },
      { d: 'M19 37V25a5 5 0 0 1 10 0v12', role: 'ink' },
      { d: 'M10 37h28', role: 'ink' },
      { d: circle(24, 26, 2), role: 'accent', fill: true }
    ]
  },
  grid: {
    id: 'grid',
    label: 'Swiss grid',
    labelZh: '瑞士方格',
    background: { light: '#E6E8EB', dark: '#25282D' },
    ink: { light: '#24292F', dark: '#E7EAEF' },
    accent: { light: '#8E9AA8', dark: '#9AA7B6' },
    shapes: [
      { d: 'M13 13h9v9h-9z', role: 'ink' },
      { d: 'M26 13h9v9h-9z', role: 'ink' },
      { d: 'M13 26h9v9h-9z', role: 'ink' },
      { d: 'M26 26h9v9h-9z', role: 'accent', fill: true }
    ]
  },
  orbit: {
    id: 'orbit',
    label: 'Quiet orbit',
    labelZh: '静轨',
    background: { light: '#E1E8EC', dark: '#222C32' },
    ink: { light: '#23313B', dark: '#E3EDF3' },
    accent: { light: '#7E9AAB', dark: '#9AB4C4' },
    shapes: [
      { d: circle(24, 24, 11), role: 'ink' },
      { d: circle(24, 24, 4.5), role: 'ink' },
      { d: circle(31.8, 16.2, 2.2), role: 'accent', fill: true }
    ]
  },
  sprig: {
    id: 'sprig',
    label: 'Sage sprig',
    labelZh: '鼠尾草枝',
    background: { light: '#E3EBE1', dark: '#252E29' },
    ink: { light: '#32463A', dark: '#E2ECE6' },
    accent: { light: '#8BA78E', dark: '#9DBBA2' },
    shapes: [
      { d: 'M15 37c2-8 8-15 19-21', role: 'ink' },
      { d: 'M21 28c-5 0-8-3-8-7 4 0 7 2 8 7Z', role: 'ink' },
      { d: 'M25 21c0-5 3-8 7-8 0 4-2 7-7 8Z', role: 'ink' },
      { d: 'M28 28c5 0 8 3 8 7-4 0-7-2-8-7Z', role: 'ink' },
      { d: circle(17, 34, 1.5), role: 'accent', fill: true }
    ]
  },
  tide: {
    id: 'tide',
    label: 'Tide lines',
    labelZh: '潮线',
    background: { light: '#DDE7EE', dark: '#212D36' },
    ink: { light: '#243746', dark: '#E4EEF5' },
    accent: { light: '#90A8BA', dark: '#A8BFD0' },
    shapes: [
      { d: 'M10 18c4.67-4 9.33-4 14 0s9.33 4 14 0', role: 'ink' },
      { d: 'M10 26c4.67-4 9.33-4 14 0s9.33 4 14 0', role: 'accent' },
      { d: 'M10 34c4.67-4 9.33-4 14 0s9.33 4 14 0', role: 'ink' }
    ]
  },
  seal: {
    id: 'seal',
    label: 'Ink seal',
    labelZh: '墨迹印章',
    background: { light: '#F2EFE9', dark: '#2E2B27' },
    ink: { light: '#38342E', dark: '#EEE9E1' },
    accent: { light: '#B08968', dark: '#C49E7E' },
    shapes: [
      {
        d: 'M16 12h16a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z',
        role: 'ink'
      },
      { d: 'M18 30V19l6 6 6-6v11', role: 'accent' }
    ]
  }
}

export type OrcaMBotAvatarProps = {
  preset: OrcaMAvatarPreset
  size?: number
  dark?: boolean
}
