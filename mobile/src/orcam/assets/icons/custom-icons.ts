// Hand-drawn Orca-M glyphs on the shared 24 grid (content stays inside the 2..22 optical safe frame).
// Everything is expressed as path data so the registry can be audited and rendered without native primitives.
import { BOT_EYES_PATH, BOT_FACE_PATH } from '../../../../../src/shared/bots/avatars/bot-face-glyph'

export type OrcaMIconShapeFill = 'stroke' | 'solid' | 'soft'

export type OrcaMIconShape = {
  readonly d: string
  readonly fill?: OrcaMIconShapeFill
  readonly fillRule?: 'nonzero' | 'evenodd'
}

export type OrcaMCustomIconDef = {
  readonly idle: readonly OrcaMIconShape[]
  readonly active?: readonly OrcaMIconShape[]
}

// Exact Orca Mobile tray glyph (home-tab-icons.tsx), kept verbatim for instant visual continuity.
const TRAY =
  'M2.25 13.838V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18v-4.162c0-.224-.034-.447-.1-.661L19.24 5.338a2.25 2.25 0 0 0-2.15-1.588H6.911a2.25 2.25 0 0 0-2.15 1.588L2.35 13.177a2.25 2.25 0 0 0-.1.661Z'
const TRAY_NOTCH =
  'M2.25 13.5h3.86a2.25 2.25 0 0 1 2.012 1.244l.256.512a2.25 2.25 0 0 0 2.013 1.244h3.218a2.25 2.25 0 0 0 2.013-1.244l.256-.512a2.25 2.25 0 0 1 2.013-1.244h3.859'
const TRAY_ACTIVE_FILL = `${TRAY_NOTCH}V18a2.25 2.25 0 0 1-2.25 2.25h-15A2.25 2.25 0 0 1 2.25 18Z`

// Exact Orca sessions bubble (home-tab-icons.tsx).
const SESSIONS_IDLE =
  'M2.25 12.76c0 1.6 1.123 2.994 2.707 3.227 1.068.157 2.148.279 3.238.364.466.037.893.281 1.153.671L12 21l2.652-3.978c.26-.39.687-.634 1.153-.67 1.09-.086 2.17-.208 3.238-.365 1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z'
const SESSIONS_ACTIVE =
  'M2.5 6.5A3 3 0 0 1 5.5 3.5h13a3 3 0 0 1 3 3v7.5a3 3 0 0 1-3 3h-5.7l-3.9 3.3a.8.8 0 0 1-1.3-.62V17H5.5a3 3 0 0 1-3-3z'

// Exact Orca usage gauge (home-tab-icons.tsx).
const GAUGE_ARC = 'M4.206 18.75A9 9 0 1 1 19.794 18.75'
const GAUGE_NEEDLE = 'M12 14.25L16.066 10.184'
const GAUGE_NEEDLE_CUTOUT =
  'M12.718 12.118L15.359 9.477A1 1 0 0 1 16.773 10.891L14.132 13.532A2.25 2.25 0 1 1 12.718 12.118Z'

const FOLDER =
  'M3 7.5A2.5 2.5 0 0 1 5.5 5h3.19a2 2 0 0 1 1.52.7L11.6 7.2h6.9A2.5 2.5 0 0 1 21 9.7v6.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z'
const SQUARE_FRAME =
  'M3.5 6A2.5 2.5 0 0 1 6 3.5h12A2.5 2.5 0 0 1 20.5 6v12a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18z'

const circle = (cx: number, cy: number, r: number): string => {
  const left = cx - r
  return `M${left} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0Z`
}

const dot = (cx: number, cy: number, r: number): string => circle(cx, cy, r)

export const ORCAM_CUSTOM_ICONS = {
  feed: {
    idle: [{ d: TRAY_NOTCH }, { d: TRAY }],
    active: [{ d: TRAY_ACTIVE_FILL, fill: 'solid' }, { d: TRAY }]
  },
  bots: {
    idle: [{ d: BOT_FACE_PATH }, { d: BOT_EYES_PATH, fill: 'solid' }],
    active: [{ d: BOT_FACE_PATH + BOT_EYES_PATH, fill: 'solid', fillRule: 'evenodd' }]
  },
  projects: {
    idle: [{ d: FOLDER }],
    active: [{ d: FOLDER, fill: 'solid' }, { d: FOLDER }]
  },
  more: {
    idle: [
      { d: dot(5.75, 12, 1.6), fill: 'solid' },
      { d: dot(12, 12, 1.6), fill: 'solid' },
      { d: dot(18.25, 12, 1.6), fill: 'solid' }
    ],
    active: [
      { d: dot(5.75, 12, 2), fill: 'solid' },
      { d: dot(12, 12, 2), fill: 'solid' },
      { d: dot(18.25, 12, 2), fill: 'solid' }
    ]
  },
  sessions: {
    idle: [{ d: SESSIONS_IDLE }],
    active: [{ d: SESSIONS_ACTIVE, fill: 'solid' }]
  },
  usage: {
    idle: [{ d: GAUGE_ARC }, { d: GAUGE_NEEDLE }, { d: dot(12, 14.25, 1.5), fill: 'solid' }],
    active: [
      { d: `${GAUGE_ARC}Z${GAUGE_NEEDLE_CUTOUT}`, fill: 'solid', fillRule: 'evenodd' },
      { d: `${GAUGE_ARC}Z` }
    ]
  },
  skills: {
    idle: [
      { d: 'M12 3.8 20 8.2 12 12.6 4 8.2Z' },
      { d: 'M4 11.9 12 16.3 20 11.9' },
      { d: 'M4 15.4 12 19.8 20 15.4' }
    ],
    active: [
      { d: 'M12 3.8 20 8.2 12 12.6 4 8.2Z', fill: 'solid' },
      { d: 'M4 11.9 12 16.3 20 11.9' },
      { d: 'M4 15.4 12 19.8 20 15.4' }
    ]
  },
  accounts: {
    idle: [
      {
        d: 'M3.5 6.5A2.5 2.5 0 0 1 6 4h12a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5z'
      },
      { d: circle(9, 10.5, 1.75) },
      { d: 'M6.2 16.1a3.1 3.1 0 0 1 5.6 0' },
      { d: 'M14 10h3.5M14 13.5h3.5' }
    ],
    active: [
      {
        d: 'M3.5 6.5A2.5 2.5 0 0 1 6 4h12a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5z',
        fill: 'soft'
      },
      { d: circle(9, 10.5, 1.75) },
      { d: 'M6.2 16.1a3.1 3.1 0 0 1 5.6 0' },
      { d: 'M14 10h3.5M14 13.5h3.5' }
    ]
  },
  'chat-voice': {
    idle: [
      {
        d: 'M3.5 7A3.5 3.5 0 0 1 7 3.5h10A3.5 3.5 0 0 1 20.5 7v6a3.5 3.5 0 0 1-3.5 3.5h-4.3l-3.7 3.1a.9.9 0 0 1-1.45-.7V16.5H7A3.5 3.5 0 0 1 3.5 13z'
      },
      { d: 'M8.5 9.5v3M12 8v6M15.5 9.5v3' }
    ],
    active: [
      {
        d: 'M3.5 7A3.5 3.5 0 0 1 7 3.5h10A3.5 3.5 0 0 1 20.5 7v6a3.5 3.5 0 0 1-3.5 3.5h-4.3l-3.7 3.1a.9.9 0 0 1-1.45-.7V16.5H7A3.5 3.5 0 0 1 3.5 13z',
        fill: 'soft'
      },
      { d: 'M8.5 9.5v3M12 8v6M15.5 9.5v3' }
    ]
  },
  orchestration: {
    idle: [
      { d: circle(12, 5.5, 1.75) },
      { d: circle(6, 17, 1.75) },
      { d: circle(18, 17, 1.75) },
      {
        d: 'M12 7.25v3.25M12 10.5a2 2 0 0 1-2 2H8a2 2 0 0 0-2 2v.75M12 10.5a2 2 0 0 0 2 2h2a2 2 0 0 1 2 2v.75'
      }
    ],
    active: [
      { d: circle(12, 5.5, 1.75), fill: 'soft' },
      { d: circle(6, 17, 1.75) },
      { d: circle(18, 17, 1.75) },
      {
        d: 'M12 7.25v3.25M12 10.5a2 2 0 0 1-2 2H8a2 2 0 0 0-2 2v.75M12 10.5a2 2 0 0 0 2 2h2a2 2 0 0 1 2 2v.75'
      }
    ]
  },
  cleanup: {
    idle: [
      { d: 'M3 5.5A1.5 1.5 0 0 1 4.5 4h15A1.5 1.5 0 0 1 21 5.5V8H3z' },
      { d: 'M4 8h16v9.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z' },
      { d: 'M9.5 12h5' }
    ],
    active: [
      { d: 'M3 5.5A1.5 1.5 0 0 1 4.5 4h15A1.5 1.5 0 0 1 21 5.5V8H3z' },
      { d: 'M4 8h16v9.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', fill: 'soft' },
      { d: 'M9.5 12h5' }
    ]
  },
  terminal: {
    idle: [{ d: SQUARE_FRAME }, { d: 'M7.5 9l3 3-3 3M13 15h3.5' }],
    active: [{ d: SQUARE_FRAME, fill: 'soft' }, { d: 'M7.5 9l3 3-3 3M13 15h3.5' }]
  },
  'project-settings': {
    idle: [
      { d: FOLDER },
      { d: 'M7.5 12h2.2M12.3 12h4.2' },
      { d: circle(11, 12, 1.3), fill: 'solid' },
      { d: 'M7.5 15.2h4.2M14.3 15.2h2.2' },
      { d: circle(13, 15.2, 1.3), fill: 'solid' }
    ],
    active: [
      { d: FOLDER, fill: 'soft' },
      { d: 'M7.5 12h2.2M12.3 12h4.2' },
      { d: circle(11, 12, 1.3), fill: 'solid' },
      { d: 'M7.5 15.2h4.2M14.3 15.2h2.2' },
      { d: circle(13, 15.2, 1.3), fill: 'solid' }
    ]
  },
  integrations: {
    idle: [
      { d: 'M9 3.5v4M15 3.5v4' },
      { d: 'M6.5 7.5h11v3a5.5 5.5 0 0 1-11 0z' },
      { d: 'M12 16v4.5' }
    ],
    active: [
      { d: 'M9 3.5v4M15 3.5v4' },
      { d: 'M6.5 7.5h11v3a5.5 5.5 0 0 1-11 0z', fill: 'soft' },
      { d: 'M12 16v4.5' }
    ]
  },
  browser: {
    idle: [
      {
        d: 'M3.5 6.5A2.5 2.5 0 0 1 6 4h12a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5z'
      },
      { d: 'M3.5 9h17' },
      { d: dot(6.5, 6.5, 0.75), fill: 'solid' },
      { d: dot(9, 6.5, 0.75), fill: 'solid' }
    ],
    active: [
      {
        d: 'M3.5 6.5A2.5 2.5 0 0 1 6 4h12a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5z',
        fill: 'soft'
      },
      { d: 'M3.5 9h17' },
      { d: dot(6.5, 6.5, 0.75), fill: 'solid' },
      { d: dot(9, 6.5, 0.75), fill: 'solid' }
    ]
  },
  privacy: {
    idle: [
      { d: 'M12 3.2 19.3 5.8v5.4c0 4.6-3.1 7.8-7.3 9.6-4.2-1.8-7.3-5-7.3-9.6V5.8z' },
      { d: 'M9 12.2l2.1 2.1 4.1-4.3' }
    ],
    active: [
      { d: 'M12 3.2 19.3 5.8v5.4c0 4.6-3.1 7.8-7.3 9.6-4.2-1.8-7.3-5-7.3-9.6V5.8z', fill: 'soft' },
      { d: 'M9 12.2l2.1 2.1 4.1-4.3' }
    ]
  },
  experimental: {
    idle: [
      { d: 'M9.5 3.5h5' },
      {
        d: 'M10.5 3.5v5.1l-4.6 8.3c-.4.8-.6 1.5-.6 2.1 0 .8.7 1.5 2.7 1.5h8c2 0 2.7-.7 2.7-1.5 0-.6-.2-1.3-.6-2.1l-4.6-8.3V3.5'
      },
      { d: 'M8.2 14h7.6' }
    ]
  },
  about: {
    idle: [
      { d: circle(12, 12, 9.5) },
      { d: dot(12, 8.2, 1.1), fill: 'solid' },
      { d: 'M12 11.5v4.8' }
    ],
    active: [
      { d: circle(12, 12, 9.5), fill: 'soft' },
      { d: dot(12, 8.2, 1.1), fill: 'solid' },
      { d: 'M12 11.5v4.8' }
    ]
  },
  engine: {
    idle: [
      { d: 'M12 3 20 7.5v9L12 21l-8-4.5v-9z' },
      { d: 'M4 7.5 12 12l8-4.5' },
      { d: 'M12 12v9' }
    ],
    active: [
      { d: 'M12 3 20 7.5 12 12 4 7.5z', fill: 'soft' },
      { d: 'M12 3 20 7.5v9L12 21l-8-4.5v-9z' },
      { d: 'M4 7.5 12 12l8-4.5' },
      { d: 'M12 12v9' }
    ]
  },
  grip: {
    idle: [
      { d: dot(9, 6.5, 1.3), fill: 'solid' },
      { d: dot(15, 6.5, 1.3), fill: 'solid' },
      { d: dot(9, 12, 1.3), fill: 'solid' },
      { d: dot(15, 12, 1.3), fill: 'solid' },
      { d: dot(9, 17.5, 1.3), fill: 'solid' },
      { d: dot(15, 17.5, 1.3), fill: 'solid' }
    ]
  },
  worktree: {
    idle: [
      { d: circle(7, 5.75, 1.75) },
      { d: circle(7, 18.25, 1.75) },
      { d: circle(17, 9, 1.75) },
      { d: 'M7 7.5v9' },
      { d: 'M7 11.75h4c3.31 0 6-2.69 6-6v1.5' }
    ]
  },
  'bot-group': {
    idle: [
      { d: circle(9, 12, 5.25) },
      { d: 'M14.5 6.75a5.25 5.25 0 0 1 0 10.5' },
      { d: dot(7.4, 11.5, 1.05), fill: 'solid' },
      { d: dot(10.6, 11.5, 1.05), fill: 'solid' }
    ],
    active: [
      { d: circle(9, 12, 5.25), fill: 'soft' },
      { d: 'M14.5 6.75a5.25 5.25 0 0 1 0 10.5' },
      { d: dot(7.4, 11.5, 1.05), fill: 'solid' },
      { d: dot(10.6, 11.5, 1.05), fill: 'solid' }
    ]
  },
  'view-chat': {
    idle: [
      {
        d: 'M4 7.5A3.5 3.5 0 0 1 7.5 4h9A3.5 3.5 0 0 1 20 7.5v5.5a3.5 3.5 0 0 1-3.5 3.5h-4.2l-3.7 3.1a.8.8 0 0 1-1.3-.62V16.3A3.5 3.5 0 0 1 4 13z'
      },
      { d: 'M8 8.5h8M8 12h5' }
    ],
    active: [
      {
        d: 'M4 7.5A3.5 3.5 0 0 1 7.5 4h9A3.5 3.5 0 0 1 20 7.5v5.5a3.5 3.5 0 0 1-3.5 3.5h-4.2l-3.7 3.1a.8.8 0 0 1-1.3-.62V16.3A3.5 3.5 0 0 1 4 13z',
        fill: 'soft'
      },
      { d: 'M8 8.5h8M8 12h5' }
    ]
  },
  'view-diff': {
    idle: [{ d: SQUARE_FRAME }, { d: 'M8 8.5v3M6.5 10h3M13.5 14.5h3.5' }],
    active: [{ d: SQUARE_FRAME, fill: 'soft' }, { d: 'M8 8.5v3M6.5 10h3M13.5 14.5h3.5' }]
  },
  'view-files': {
    idle: [
      {
        d: 'M5.5 5.5A2.5 2.5 0 0 1 8 3h5.5a2.5 2.5 0 0 1 1.77.73l2.5 2.5A2.5 2.5 0 0 1 18.5 8v10.5A2.5 2.5 0 0 1 16 21H8a2.5 2.5 0 0 1-2.5-2.5z'
      },
      { d: 'M13.5 3v3.5A1.5 1.5 0 0 0 15 8h3.5' },
      { d: 'M8.75 12h6.5M8.75 15.5h4.5' }
    ],
    active: [
      {
        d: 'M5.5 5.5A2.5 2.5 0 0 1 8 3h5.5a2.5 2.5 0 0 1 1.77.73l2.5 2.5A2.5 2.5 0 0 1 18.5 8v10.5A2.5 2.5 0 0 1 16 21H8a2.5 2.5 0 0 1-2.5-2.5z',
        fill: 'soft'
      },
      { d: 'M13.5 3v3.5A1.5 1.5 0 0 0 15 8h3.5' },
      { d: 'M8.75 12h6.5M8.75 15.5h4.5' }
    ]
  },
  'status-error': {
    idle: [{ d: dot(12, 12, 3.25), fill: 'solid' }]
  },
  'status-needs-you': {
    idle: [{ d: dot(12, 12, 3.25), fill: 'solid' }]
  },
  'status-delivered': {
    idle: [{ d: dot(12, 12, 3.25), fill: 'solid' }]
  },
  'status-running': {
    idle: [{ d: circle(12, 12, 4.5) }]
  },
  'status-idle': {
    idle: [{ d: circle(12, 12, 3.5) }]
  }
} as const satisfies Record<string, OrcaMCustomIconDef>

export type OrcaMCustomIconName = keyof typeof ORCAM_CUSTOM_ICONS
