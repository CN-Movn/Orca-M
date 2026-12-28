import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement, type ReactElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { describe, expect, it, vi } from 'vitest'
import {
  ORCAM_ASSET_SPEC,
  ORCAM_AVATAR_PRESETS,
  ORCAM_AVATARS,
  ORCAM_BRAND_IDS,
  ORCAM_BRANDS,
  ORCAM_CUSTOM_ICONS,
  ORCAM_EMPTY_ILLUSTRATIONS,
  ORCAM_EMPTY_KINDS,
  ORCAM_ICON_GROUPS,
  ORCAM_ICON_NAMES,
  ORCAM_ICON_SOURCES,
  ORCAM_LEGACY_LOGO,
  ORCAM_LEGACY_LOGO_DARK,
  ORCAM_SETTINGS_ENTRIES,
  OrcaMAppLogo,
  OrcaMBotAvatar,
  OrcaMBrandMark,
  OrcaMEmptyIllustration,
  OrcaMIcon,
  type OrcaMBrandId,
  type OrcaMIconName
} from '../index'
import type { OrcaMCustomIconDef, OrcaMCustomIconName } from '../icons/custom-icons'
import { ORCAM_LUCIDE_ICONS } from '../icons/lucide-icons'

const CUSTOM_ICONS: Record<OrcaMCustomIconName, OrcaMCustomIconDef> = ORCAM_CUSTOM_ICONS

function typeOf(node: { type: unknown }): string {
  return String(node.type)
}

vi.mock('react-native-svg', () => ({
  default: 'Svg',
  Svg: 'Svg',
  Circle: 'Circle',
  Defs: 'Defs',
  Ellipse: 'Ellipse',
  G: 'G',
  Line: 'Line',
  LinearGradient: 'LinearGradient',
  Path: 'Path',
  Rect: 'Rect',
  Stop: 'Stop'
}))

type Bounds = { minX: number; minY: number; maxX: number; maxY: number }

const COMMAND_ARITY: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0
}

const NUMBER_TOKEN = /-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y

function vectorAngle(ux: number, uy: number, vx: number, vy: number): number {
  const dot = ux * vx + uy * vy
  const len = Math.hypot(ux, uy) * Math.hypot(vx, vy)
  const angle = Math.acos(Math.max(-1, Math.min(1, dot / len)))
  return ux * vy - uy * vx < 0 ? -angle : angle
}

function arcPoints(
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  rotation: number,
  largeArc: number,
  sweep: number,
  x2: number,
  y2: number
): Array<[number, number]> {
  const points: Array<[number, number]> = [[x2, y2]]
  if (x1 === x2 && y1 === y2) {
    return points
  }
  const phi = (rotation * Math.PI) / 180
  const cosPhi = Math.cos(phi)
  const sinPhi = Math.sin(phi)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const x1p = cosPhi * dx + sinPhi * dy
  const y1p = -sinPhi * dx + cosPhi * dy
  let radiusX = Math.abs(rx)
  let radiusY = Math.abs(ry)
  const lambda = (x1p * x1p) / (radiusX * radiusX) + (y1p * y1p) / (radiusY * radiusY)
  if (lambda > 1) {
    const scale = Math.sqrt(lambda)
    radiusX *= scale
    radiusY *= scale
  }
  const numerator = Math.max(
    0,
    radiusX * radiusX * radiusY * radiusY -
      radiusX * radiusX * y1p * y1p -
      radiusY * radiusY * x1p * x1p
  )
  const denominator = radiusX * radiusX * y1p * y1p + radiusY * radiusY * x1p * x1p
  const sign = largeArc === sweep ? -1 : 1
  const coefficient = sign * Math.sqrt(numerator / denominator)
  const cxp = (coefficient * radiusX * y1p) / radiusY
  const cyp = (-coefficient * radiusY * x1p) / radiusX
  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2
  const theta1 = vectorAngle(1, 0, (x1p - cxp) / radiusX, (y1p - cyp) / radiusY)
  let delta = vectorAngle(
    (x1p - cxp) / radiusX,
    (y1p - cyp) / radiusY,
    (-x1p - cxp) / radiusX,
    (-y1p - cyp) / radiusY
  )
  if (!sweep && delta > 0) {
    delta -= 2 * Math.PI
  } else if (sweep && delta < 0) {
    delta += 2 * Math.PI
  }
  for (let step = 1; step <= 48; step += 1) {
    const theta = theta1 + (delta * step) / 48
    points.push([
      cx + cosPhi * radiusX * Math.cos(theta) - sinPhi * radiusY * Math.sin(theta),
      cy + sinPhi * radiusX * Math.cos(theta) + cosPhi * radiusY * Math.sin(theta)
    ])
  }
  return points
}

// Parses one SVG path string, rejecting unknown commands/characters or wrong arity, and returns its bounds.
function parsePath(d: string): Bounds {
  expect(d.length).toBeGreaterThan(0)
  const tokens: Array<string | number> = []
  let index = 0
  while (index < d.length) {
    const char = d[index]
    if (char === ' ' || char === ',' || char === '\n' || char === '\t' || char === '\r') {
      index += 1
      continue
    }
    if (/[a-zA-Z]/.test(char)) {
      expect([
        'M',
        'm',
        'L',
        'l',
        'H',
        'h',
        'V',
        'v',
        'C',
        'c',
        'S',
        's',
        'Q',
        'q',
        'T',
        't',
        'A',
        'a',
        'Z',
        'z'
      ]).toContain(char)
      tokens.push(char)
      index += 1
      continue
    }
    NUMBER_TOKEN.lastIndex = index
    const match = NUMBER_TOKEN.exec(d)
    expect(match, `bad number at ${index} in ${d.slice(index, index + 12)}`).not.toBeNull()
    tokens.push(Number(match![0]))
    index = NUMBER_TOKEN.lastIndex
  }
  expect(tokens[0]).toMatch(/^[Mm]$/)

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const include = (x: number, y: number): void => {
    expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true)
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }

  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  let cursor = 0
  while (cursor < tokens.length) {
    const rawCommand = tokens[cursor]
    expect(typeof rawCommand).toBe('string')
    const command = rawCommand as string
    const upper = command.toUpperCase()
    const relative = command !== upper
    cursor += 1
    const args: number[] = []
    while (cursor < tokens.length && typeof tokens[cursor] === 'number') {
      args.push(tokens[cursor] as number)
      cursor += 1
    }
    if (upper === 'Z') {
      expect(args.length).toBe(0)
      x = startX
      y = startY
      continue
    }
    const arity = COMMAND_ARITY[upper]
    expect(args.length).toBeGreaterThan(0)
    expect(args.length % arity).toBe(0)

    for (let group = 0; group < args.length; group += arity) {
      const a = args.slice(group, group + arity)
      if (upper === 'M') {
        const nx = relative ? x + a[0] : a[0]
        const ny = relative ? y + a[1] : a[1]
        x = nx
        y = ny
        startX = nx
        startY = ny
        include(x, y)
      } else if (upper === 'L') {
        x = relative ? x + a[0] : a[0]
        y = relative ? y + a[1] : a[1]
        include(x, y)
      } else if (upper === 'H') {
        x = relative ? x + a[0] : a[0]
        include(x, y)
      } else if (upper === 'V') {
        y = relative ? y + a[0] : a[0]
        include(x, y)
      } else if (upper === 'C') {
        const c1x = relative ? x + a[0] : a[0]
        const c1y = relative ? y + a[1] : a[1]
        const c2x = relative ? x + a[2] : a[2]
        const c2y = relative ? y + a[3] : a[3]
        const ex = relative ? x + a[4] : a[4]
        const ey = relative ? y + a[5] : a[5]
        include(c1x, c1y)
        include(c2x, c2y)
        x = ex
        y = ey
        include(x, y)
      } else if (upper === 'S' || upper === 'Q') {
        const c1x = relative ? x + a[0] : a[0]
        const c1y = relative ? y + a[1] : a[1]
        const ex = relative ? x + a[2] : a[2]
        const ey = relative ? y + a[3] : a[3]
        include(c1x, c1y)
        x = ex
        y = ey
        include(x, y)
      } else if (upper === 'T') {
        x = relative ? x + a[0] : a[0]
        y = relative ? y + a[1] : a[1]
        include(x, y)
      } else if (upper === 'A') {
        expect(a[0]).toBeGreaterThan(0)
        expect(a[1]).toBeGreaterThan(0)
        expect([0, 1]).toContain(a[3])
        expect([0, 1]).toContain(a[4])
        const ex = relative ? x + a[5] : a[5]
        const ey = relative ? y + a[6] : a[6]
        for (const [px, py] of arcPoints(x, y, a[0], a[1], a[2], a[3], a[4], ex, ey)) {
          include(px, py)
        }
        x = ex
        y = ey
      }
    }
  }
  return { minX, minY, maxX, maxY }
}

function expectInside(d: string, min: number, max: number): Bounds {
  const bounds = parsePath(d)
  expect(bounds.minX, `minX of ${d.slice(0, 40)}`).toBeGreaterThanOrEqual(min - 0.02)
  expect(bounds.minY, `minY of ${d.slice(0, 40)}`).toBeGreaterThanOrEqual(min - 0.02)
  expect(bounds.maxX, `maxX of ${d.slice(0, 40)}`).toBeLessThanOrEqual(max + 0.02)
  expect(bounds.maxY, `maxY of ${d.slice(0, 40)}`).toBeLessThanOrEqual(max + 0.02)
  return bounds
}

function render(element: ReactElement): ReactTestRenderer {
  let tree: ReactTestRenderer | undefined
  act(() => {
    tree = create(element)
  })
  return tree!
}

function collectFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? collectFiles(path) : [path]
  })
}

describe('Orca-M asset spec', () => {
  it('pins the shared 24 grid, 20 optical frame, 1.75 stroke and quiet palette', () => {
    expect(ORCAM_ASSET_SPEC.viewBox).toBe(24)
    expect(ORCAM_ASSET_SPEC.opticalSafeFrame).toBe(20)
    expect(ORCAM_ASSET_SPEC.safeInset).toBe(2)
    expect(ORCAM_ASSET_SPEC.strokeWidth).toBe(1.75)
    expect(ORCAM_ASSET_SPEC.strokeLinecap).toBe('round')
    expect(ORCAM_ASSET_SPEC.strokeLinejoin).toBe('round')
    expect(ORCAM_ASSET_SPEC.activeFillOpacity).toBe(0.12)
    expect(ORCAM_ASSET_SPEC.colors.light.primary).toBe('#111317')
    expect(ORCAM_ASSET_SPEC.colors.light.secondary).toBe('#525866')
    expect(ORCAM_ASSET_SPEC.colors.dark.primary).toBe('#F4F5F7')
    expect(ORCAM_ASSET_SPEC.colors.dark.secondary).toBe('#9CA3AF')
    expect(ORCAM_ASSET_SPEC.signals.error).toBe('#E5484D')
    expect(ORCAM_ASSET_SPEC.signals.needsYou).toBe('#E5A000')
    expect(ORCAM_ASSET_SPEC.signals.delivered).toBe('#2E9E5B')
    expect(ORCAM_ASSET_SPEC.empty.strokeWidth).toBe(1.5)
    expect(ORCAM_ASSET_SPEC.empty.viewBox).toBe(64)
  })
})

describe('legacy MCode logo', () => {
  it('keeps the exact original paths, stroke widths and colors', () => {
    expect(ORCAM_LEGACY_LOGO.viewBox).toBe('0 0 108 108')
    expect(ORCAM_LEGACY_LOGO.background).toBe('#FFFFFF')
    expect(ORCAM_LEGACY_LOGO.paths.mark).toEqual({
      d: 'M36,68 L36,41 L54,57 L72,41 L72,68',
      stroke: '#111317',
      strokeWidth: 10.06
    })
    expect(ORCAM_LEGACY_LOGO.paths.prompt).toEqual({
      d: 'M48.8,65.5 L53.6,69.7 L48.8,73.9',
      stroke: '#68717E',
      strokeWidth: 3.2
    })
    expect(ORCAM_LEGACY_LOGO.paths.cursor).toEqual({
      d: 'M55.8,73.9 L62.6,73.9',
      stroke: '#949DAA',
      strokeWidth: 3.2
    })
    expect(ORCAM_LEGACY_LOGO_DARK).toEqual({
      background: '#18181B',
      strokes: { mark: '#F4F5F7', prompt: '#9CA3AF', cursor: '#68717E' }
    })
  })

  it('renders square, monochrome and dark variants from the legacy geometry', () => {
    const square = render(createElement(OrcaMAppLogo, { size: 48, variant: 'square' }))
    const squarePaths = square.root.findAll((node) => typeOf(node) === 'Path')
    const squareRect = square.root.findAll((node) => typeOf(node) === 'Rect')[0]
    expect(squareRect.props.fill).toBe('#FFFFFF')
    expect(squarePaths.map((path) => path.props.d)).toEqual([
      'M36,68 L36,41 L54,57 L72,41 L72,68',
      'M48.8,65.5 L53.6,69.7 L48.8,73.9',
      'M55.8,73.9 L62.6,73.9'
    ])
    expect(squarePaths.map((path) => path.props.stroke)).toEqual(['#111317', '#68717E', '#949DAA'])
    expect(squarePaths.map((path) => path.props.strokeWidth)).toEqual([10.06, 3.2, 3.2])
    expect(squarePaths.every((path) => path.props.strokeLinecap === 'round')).toBe(true)
    expect(squarePaths.every((path) => path.props.strokeLinejoin === 'round')).toBe(true)

    const dark = render(createElement(OrcaMAppLogo, { size: 48, variant: 'dark' }))
    const darkRect = dark.root.findAll((node) => typeOf(node) === 'Rect')[0]
    const darkPaths = dark.root.findAll((node) => typeOf(node) === 'Path')
    expect(darkRect.props.fill).toBe('#18181B')
    expect(darkPaths.map((path) => path.props.stroke)).toEqual(['#F4F5F7', '#9CA3AF', '#68717E'])

    const mono = render(createElement(OrcaMAppLogo, { size: 48, variant: 'monochrome' }))
    const monoRects = mono.root.findAll((node) => typeOf(node) === 'Rect')
    const monoPaths = mono.root.findAll((node) => typeOf(node) === 'Path')
    expect(monoRects).toHaveLength(0)
    expect(monoPaths.map((path) => path.props.stroke)).toEqual(['#111317', '#111317', '#111317'])
    expect(monoPaths.map((path) => path.props.strokeOpacity)).toEqual([1, 0.7, 0.45])
  })
})

describe('icon registries', () => {
  it('exposes unique, non-empty icon names that cover navigation, tools, 20 settings, views and states', () => {
    expect(ORCAM_ICON_NAMES.length).toBeGreaterThan(80)
    expect(new Set(ORCAM_ICON_NAMES).size).toBe(ORCAM_ICON_NAMES.length)
    for (const name of ORCAM_ICON_NAMES) {
      expect(name.trim()).toBe(name)
      expect(name.length).toBeGreaterThan(0)
    }
    expect(new Set(Object.keys(ORCAM_ICON_SOURCES))).toEqual(new Set(ORCAM_ICON_NAMES))
    expect(new Set(Object.keys(ORCAM_CUSTOM_ICONS))).toEqual(
      new Set(
        ORCAM_ICON_NAMES.filter((name) => ORCAM_ICON_SOURCES[name].kind === 'custom').map(
          (name) => (ORCAM_ICON_SOURCES[name] as { glyph: string }).glyph
        )
      )
    )

    for (const required of [
      'feed',
      'bots',
      'projects',
      'more',
      'sessions',
      'activity',
      'usage',
      'automations',
      'tasks',
      'artifacts',
      'skills',
      'worktree',
      'bot-group',
      'engine',
      'proot',
      'view-chat',
      'view-diff',
      'view-terminal',
      'view-files',
      'status-error',
      'status-needs-you',
      'status-delivered',
      'status-running',
      'status-idle'
    ] as const) {
      expect(ORCAM_ICON_NAMES).toContain(required)
    }

    expect(ORCAM_SETTINGS_ENTRIES).toHaveLength(20)
    expect(new Set(ORCAM_SETTINGS_ENTRIES.map((entry) => entry.key)).size).toBe(20)
    for (const entry of ORCAM_SETTINGS_ENTRIES) {
      expect(entry.key.trim().length).toBeGreaterThan(0)
      expect(entry.labelZh.trim().length).toBeGreaterThan(0)
      expect(ORCAM_ICON_NAMES).toContain(entry.icon)
      expect(entry.icon).not.toBe('')
    }
    for (const group of Object.values(ORCAM_ICON_GROUPS)) {
      expect(group.length).toBeGreaterThan(0)
      for (const name of group) {
        expect(ORCAM_ICON_NAMES).toContain(name)
      }
    }
    for (const name of ORCAM_ICON_NAMES) {
      const source = ORCAM_ICON_SOURCES[name]
      if (source.kind === 'lucide') {
        expect(ORCAM_LUCIDE_ICONS[source.icon], `${name} -> ${source.icon}`).toBeDefined()
      } else {
        expect(ORCAM_CUSTOM_ICONS[source.glyph], name).toBeDefined()
      }
    }
  })

  it('validates every custom icon path and keeps geometry inside the 2..22 safe frame', () => {
    for (const [glyphName, glyph] of Object.entries(CUSTOM_ICONS)) {
      const variants = glyph.active
        ? { idle: glyph.idle, active: glyph.active }
        : { idle: glyph.idle }
      for (const [variant, shapes] of Object.entries(variants)) {
        expect(shapes.length, `${glyphName}:${variant}`).toBeGreaterThan(0)
        for (const shape of shapes) {
          expect(shape.d.trim().length, `${glyphName}:${variant}`).toBeGreaterThan(0)
          expectInside(shape.d, 2, 22)
        }
      }
    }
  })

  it('renders every icon idle and active at the unified stroke width', () => {
    for (const name of ORCAM_ICON_NAMES) {
      const idle = render(createElement(OrcaMIcon, { name, size: 24 }))
      const active = render(createElement(OrcaMIcon, { name, size: 24, active: true }))
      const source = ORCAM_ICON_SOURCES[name]
      const svg = idle.root.findAll((node) => typeOf(node) === 'Svg' || typeOf(node) === 'svg')
      expect(svg.length, name).toBeGreaterThan(0)
      expect(svg[0].props.viewBox, name).toBe('0 0 24 24')
      expect(active.toJSON(), `${name} active`).not.toBeNull()
      if (source.kind === 'custom') {
        const glyph = CUSTOM_ICONS[source.glyph]
        const activeGlyph = glyph.active ?? glyph.idle
        const paths = idle.root.findAll((node) => typeOf(node) === 'Path')
        expect(paths.length, name).toBe(glyph.idle.length)
        for (const path of paths) {
          if (path.props.fill === 'none') {
            expect(path.props.strokeWidth, name).toBe(ORCAM_ASSET_SPEC.strokeWidth)
            expect(path.props.strokeLinecap, name).toBe('round')
            expect(path.props.strokeLinejoin, name).toBe('round')
          }
        }
        const activePaths = active.root.findAll((node) => typeOf(node) === 'Path')
        expect(activePaths.length, `${name}:active`).toBe(activeGlyph.length)
      } else {
        const paths = idle.root.findAll((node) => typeOf(node) !== 'Svg' && typeOf(node) !== 'svg')
        expect(paths.length, name).toBeGreaterThan(0)
        const stroked = paths.find((path) => typeof path.props.strokeWidth === 'number')
        if (stroked) {
          expect(stroked.props.strokeWidth, name).toBe(ORCAM_ASSET_SPEC.strokeWidth)
        }
      }
    }
  })

  it('uses restrained active treatments: solid core glyphs and 12% fills', () => {
    const feed = render(createElement(OrcaMIcon, { name: 'feed', color: '#111317', active: true }))
    const feedPaths = feed.root.findAll((node) => typeOf(node) === 'Path')
    expect(
      feedPaths.some((path) => path.props.fill === '#111317' && path.props.stroke === 'none')
    ).toBe(true)

    const activity = render(
      createElement(OrcaMIcon, { name: 'activity', color: '#111317', active: true })
    )
    const activityPaths = activity.root.findAll(
      (node) => typeOf(node) !== 'Svg' && typeOf(node) !== 'svg'
    )
    expect(activityPaths.some((path) => path.props.fillOpacity === 0.12)).toBe(true)

    const statusError = render(createElement(OrcaMIcon, { name: 'status-error' }))
    expect(statusError.root.findAll((node) => typeOf(node) === 'Path')[0].props.fill).toBe(
      '#E5484D'
    )
    const needsYou = render(createElement(OrcaMIcon, { name: 'status-needs-you' }))
    expect(needsYou.root.findAll((node) => typeOf(node) === 'Path')[0].props.fill).toBe('#E5A000')
    const delivered = render(createElement(OrcaMIcon, { name: 'status-delivered' }))
    expect(delivered.root.findAll((node) => typeOf(node) === 'Path')[0].props.fill).toBe('#2E9E5B')
  })
})

describe('brand marks', () => {
  it('lists nine unique brands with valid paths that fit the 24-grid safe frame', () => {
    expect(ORCAM_BRAND_IDS).toHaveLength(9)
    expect(new Set(ORCAM_BRAND_IDS).size).toBe(9)
    expect(new Set(Object.keys(ORCAM_BRANDS))).toEqual(new Set(ORCAM_BRAND_IDS))
    for (const brand of ORCAM_BRAND_IDS) {
      const def = ORCAM_BRANDS[brand]
      expect(brand.trim().length).toBeGreaterThan(0)
      expect(def.id).toBe(brand)
      expect(def.label.length).toBeGreaterThan(0)
      expect(def.shapes.length).toBeGreaterThan(0)
      expect(def.accent.light).toMatch(/^#[0-9A-F]{6}$/)
      expect(def.accent.dark).toMatch(/^#[0-9A-F]{6}$/)
      const viewBox = def.sourceGrid
      for (const shape of def.shapes) {
        expect(shape.d.trim().length).toBeGreaterThan(0)
        expectInside(shape.d, 0, viewBox)
      }
      const transform =
        /^translate\((-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)\) scale\((\d+(?:\.\d+)?)\)$/.exec(
          def.transform
        )
      expect(transform, `${brand} transform`).not.toBeNull()
      const [tx, ty, scale] = [Number(transform![1]), Number(transform![2]), Number(transform![3])]
      for (const shape of def.shapes) {
        const bounds = parsePath(shape.d)
        expect(bounds.minX * scale + tx, `${brand} minX`).toBeGreaterThanOrEqual(2 - 0.02)
        expect(bounds.maxX * scale + tx, `${brand} maxX`).toBeLessThanOrEqual(22 + 0.02)
        expect(bounds.minY * scale + ty, `${brand} minY`).toBeGreaterThanOrEqual(2 - 0.02)
        expect(bounds.maxY * scale + ty, `${brand} maxY`).toBeLessThanOrEqual(22 + 0.02)
      }
    }
  })

  it('renders mono and subtle tones in light and dark modes without gradients', () => {
    for (const brand of ORCAM_BRAND_IDS) {
      for (const tone of ['mono', 'subtle'] as const) {
        for (const dark of [false, true]) {
          const tree = render(createElement(OrcaMBrandMark, { brand, tone, dark, size: 24 }))
          const svg = tree.root.findAll((node) => typeOf(node) === 'Svg')[0]
          expect(svg.props.viewBox, brand).toBe('0 0 24 24')
          const paths = tree.root.findAll((node) => typeOf(node) === 'Path')
          expect(paths.length, `${brand}:${tone}:${dark}`).toBe(ORCAM_BRANDS[brand].shapes.length)
          const expected =
            tone === 'subtle'
              ? dark
                ? ORCAM_BRANDS[brand].accent.dark
                : ORCAM_BRANDS[brand].accent.light
              : dark
                ? ORCAM_ASSET_SPEC.colors.dark.primary
                : ORCAM_ASSET_SPEC.colors.light.primary
          expect(paths.every((path) => path.props.fill === expected)).toBe(true)
          expect(paths.every((path) => !String(path.props.fill).includes('url('))).toBe(true)
        }
      }
    }
  })
})

describe('bot avatar presets', () => {
  it('offers ten unique paper-and-ink presets with valid 48-grid paths', () => {
    expect(ORCAM_AVATAR_PRESETS).toHaveLength(10)
    expect(new Set(ORCAM_AVATAR_PRESETS).size).toBe(10)
    expect(new Set(Object.keys(ORCAM_AVATARS))).toEqual(new Set(ORCAM_AVATAR_PRESETS))
    for (const preset of ORCAM_AVATAR_PRESETS) {
      const def = ORCAM_AVATARS[preset]
      expect(def.id).toBe(preset)
      expect(def.label.length).toBeGreaterThan(0)
      expect(def.labelZh.length).toBeGreaterThan(0)
      expect(def.background.light).toMatch(/^#[0-9A-F]{6}$/)
      expect(def.background.dark).toMatch(/^#[0-9A-F]{6}$/)
      expect(def.shapes.length).toBeGreaterThan(0)
      for (const shape of def.shapes) {
        expectInside(shape.d, 4, 44)
      }
    }
  })

  it('renders every preset in light and dark modes', () => {
    for (const preset of ORCAM_AVATAR_PRESETS) {
      for (const dark of [false, true]) {
        const tree = render(createElement(OrcaMBotAvatar, { preset, size: 40, dark }))
        const svg = tree.root.findAll((node) => typeOf(node) === 'Svg')[0]
        expect(svg.props.viewBox).toBe('0 0 48 48')
        const rect = tree.root.findAll((node) => typeOf(node) === 'Rect')[0]
        expect(rect.props.fill).toBe(
          dark ? ORCAM_AVATARS[preset].background.dark : ORCAM_AVATARS[preset].background.light
        )
        const paths = tree.root.findAll((node) => typeOf(node) === 'Path')
        expect(paths.length).toBe(ORCAM_AVATARS[preset].shapes.length)
        for (const path of paths) {
          if (path.props.fill === 'none') {
            expect(path.props.strokeWidth).toBe(ORCAM_ASSET_SPEC.avatar.strokeWidth)
            expect(path.props.strokeLinecap).toBe('round')
            expect(path.props.strokeLinejoin).toBe('round')
          }
        }
      }
    }
  })
})

describe('empty-state illustrations', () => {
  it('covers the seven quiet line illustrations on a valid 64 grid', () => {
    expect(ORCAM_EMPTY_KINDS).toEqual([
      'feed',
      'bots',
      'projects',
      'diff',
      'tasks',
      'artifacts',
      'search'
    ])
    expect(new Set(Object.keys(ORCAM_EMPTY_ILLUSTRATIONS))).toEqual(new Set(ORCAM_EMPTY_KINDS))
    for (const kind of ORCAM_EMPTY_KINDS) {
      const def = ORCAM_EMPTY_ILLUSTRATIONS[kind]
      expect(def.kind).toBe(kind)
      expect(def.label.length).toBeGreaterThan(0)
      expect(def.labelZh.length).toBeGreaterThan(0)
      expect(def.shapes.length).toBeGreaterThan(0)
      for (const shape of def.shapes) {
        expectInside(shape.d, 4, 60)
      }
    }
  })

  it('renders every illustration with the 1.5px monochrome line weight', () => {
    for (const kind of ORCAM_EMPTY_KINDS) {
      const tree = render(createElement(OrcaMEmptyIllustration, { kind, color: '#525866' }))
      const svg = tree.root.findAll((node) => typeOf(node) === 'Svg')[0]
      expect(svg.props.viewBox).toBe('0 0 64 64')
      const paths = tree.root.findAll((node) => typeOf(node) === 'Path')
      expect(paths.length).toBe(ORCAM_EMPTY_ILLUSTRATIONS[kind].shapes.length)
      const stroked = paths.filter((path) => path.props.stroke !== 'none')
      expect(stroked.length).toBeGreaterThan(0)
      for (const path of stroked) {
        expect(path.props.strokeWidth).toBe(ORCAM_ASSET_SPEC.empty.strokeWidth)
        expect(path.props.stroke).toBe('#525866')
      }
    }
  })
})

describe('hygiene and export completeness', () => {
  it('contains no emoji or variation selectors anywhere in the asset source tree', () => {
    const root = join(import.meta.dirname, '..')
    const files = collectFiles(root).filter((file) => /\.(ts|tsx)$/.test(file))
    expect(files.length).toBeGreaterThan(10)
    const emoji = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\uFE0F/u
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      expect(emoji.test(text), `emoji found in ${file}`).toBe(false)
    }
    const serialized = JSON.stringify([
      ORCAM_ICON_NAMES,
      ORCAM_BRANDS,
      ORCAM_AVATARS,
      ORCAM_EMPTY_ILLUSTRATIONS,
      ORCAM_LEGACY_LOGO
    ])
    expect(emoji.test(serialized)).toBe(false)
  })

  it('exports every contracted component, constant and type with non-empty registries', () => {
    expect(typeof OrcaMAppLogo).toBe('function')
    expect(typeof OrcaMIcon).toBe('function')
    expect(typeof OrcaMBrandMark).toBe('function')
    expect(typeof OrcaMBotAvatar).toBe('function')
    expect(typeof OrcaMEmptyIllustration).toBe('function')
    expect(ORCAM_ICON_NAMES.length).toBeGreaterThan(0)
    expect(ORCAM_BRAND_IDS.length).toBe(9)
    expect(ORCAM_AVATAR_PRESETS.length).toBe(10)
    expect(ORCAM_EMPTY_KINDS.length).toBe(7)

    const brandIds: readonly OrcaMBrandId[] = ORCAM_BRAND_IDS
    const iconNames: readonly OrcaMIconName[] = ORCAM_ICON_NAMES
    const customIcons: readonly OrcaMCustomIconName[] = Object.keys(
      ORCAM_CUSTOM_ICONS
    ) as OrcaMCustomIconName[]
    expect(brandIds.length).toBeGreaterThan(0)
    expect(iconNames.length).toBeGreaterThan(0)
    expect(customIcons.length).toBeGreaterThan(0)
  })
})
