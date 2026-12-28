import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ORCAM_ROOT = join(__dirname)

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    if (entry === 'assets' || entry === 'node_modules') {
      continue
    }
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full))
    } else if (/\.(ts|tsx)$/.test(entry) && !entry.endsWith('.test.ts')) {
      out.push(full)
    }
  }
  return out
}

describe('Orca-M UI copy', () => {
  it('contains no hard-coded emoji in orcam UI source files', () => {
    const emoji = /\p{Extended_Pictographic}/u
    const offenders = sourceFiles(ORCAM_ROOT).flatMap((file) => {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/)
      return lines.flatMap((line, index) =>
        emoji.test(line) ? [`${relative(ORCAM_ROOT, file)}:${index + 1}`] : []
      )
    })
    expect(offenders).toEqual([])
  })
})
