import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(import.meta.dirname, '../../..')

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...sourceFiles(full))
    } else if (
      /\.tsx?$/.test(entry.name) &&
      !entry.name.endsWith('.d.ts') &&
      !/\.test\.tsx?$/.test(entry.name)
    ) {
      out.push(full)
    }
  }
  return out
}

describe('Confirm sheet body usage guard', () => {
  const files = [...sourceFiles(path.join(root, 'src')), ...sourceFiles(path.join(root, 'app'))]
  const relative = (file: string) => path.relative(root, file).replaceAll('\\', '/')
  const allowed = new Set([
    'src/components/sheets/ConfirmModal.tsx',
    'src/account/screens/AccountDeleteSheet.tsx',
    'src/terminal/quick-commands/QuickCommandsSheet.tsx',
    'src/source-control/review/diff-screen/MobileDiffReviewDrawers.tsx',
    'src/home/bots/MobileSharedAgentRequestRows.tsx',
    'src/files/explorer/mobile-file-explorer-row-actions-sheet.tsx',
    'src/host-screen/workspace-actions/workspace-delete-confirm-sheet.tsx'
  ])

  it('never exposes ConfirmContent and only lets knowing drawer hosts reference ConfirmSheetBody', () => {
    const offenders: string[] = []
    for (const file of files) {
      const name = relative(file)
      const text = fs.readFileSync(file, 'utf8')
      if (/\bConfirmContent\b/.test(text)) {
        offenders.push(`${name}: ConfirmContent`)
      }
      if (/\bConfirmSheetBody\b/.test(text) && !allowed.has(name)) {
        offenders.push(`${name}: ConfirmSheetBody`)
      }
    }
    expect(offenders).toEqual([])
  }, 20_000)
})
