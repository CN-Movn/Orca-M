import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PICKABLE_BOT_MASCOT_IDS } from '../../../../src/shared/bot-avatar'
import {
  proposalCreateParams,
  templateProposal
} from '../../../../src/shared/bots/create/bot-proposal'
import {
  BOT_TEMPLATE_CATEGORIES,
  botTemplate
} from '../../../../src/shared/bots/create/bot-templates'
import { botTemplateGroups } from '../../../../src/shared/bots/create/bot-template-view'

const NEW_PERSONAL_IDS = [
  'all-round-assistant',
  'private-secretary',
  'life-manager',
  'learning-companion'
] as const

const TEMPLATE_FIELDS = [
  'name',
  'line',
  'firstChat',
  'watches',
  'does',
  'reports',
  'example1',
  'example2'
] as const

function templateCatalog(file: string) {
  return JSON.parse(readFileSync(join(__dirname, file), 'utf8')) as {
    bots: { templates: Record<string, Record<(typeof TEMPLATE_FIELDS)[number], string>> }
  }
}

describe('Bot templates catalog', () => {
  it('puts personal assistant before coding', () => {
    expect(BOT_TEMPLATE_CATEGORIES[0]).toBe('personal')
    expect(BOT_TEMPLATE_CATEGORIES.indexOf('personal')).toBeLessThan(
      BOT_TEMPLATE_CATEGORIES.indexOf('coding')
    )
    const groups = botTemplateGroups(() => true)
    expect(groups[0]?.category).toBe('personal')
    expect(groups.map((group) => group.category)).toEqual(BOT_TEMPLATE_CATEGORIES)
  })

  it('leads the personal assistant category with the four broad everyday roles', () => {
    const personal = botTemplateGroups(() => true)[0]?.templates ?? []
    expect(personal.slice(0, 4).map((template) => template.id)).toEqual([...NEW_PERSONAL_IDS])
    for (const id of NEW_PERSONAL_IDS) {
      const template = botTemplate(id)
      expect(template?.category, id).toBe('personal')
      expect(template?.name.length, id).toBeGreaterThan(0)
      expect(template?.line.length, id).toBeGreaterThan(20)
      expect(template?.firstChat.length, id).toBeGreaterThan(120)
      expect(template?.does.length, id).toBeLessThanOrEqual(500)
      expect(template?.watches.length, id).toBeLessThanOrEqual(300)
      expect(template?.reports.length, id).toBeLessThanOrEqual(200)
      expect(template?.example, id).toHaveLength(2)
      expect(PICKABLE_BOT_MASCOT_IDS, id).toContain(template?.mascot)
      expect(template?.skills.length, id).toBeGreaterThanOrEqual(0)
      expect(template?.connectors.length, id).toBeGreaterThanOrEqual(0)
    }
  })

  it('prefills the name, native mascot avatar and persona when a new template is chosen', () => {
    for (const id of NEW_PERSONAL_IDS) {
      const template = botTemplate(id)!
      const proposal = templateProposal(template)
      expect(proposal.name).toBe(template.name)
      expect(proposal.mascot).toBe(template.mascot)
      expect(proposal.purpose).toBe(template.line)
      expect(proposal.does).toBe(template.does)
      const params = proposalCreateParams(proposal, 'codex', { templatePackages: true })
      expect(params.avatar).toBe(`mascot:${template.mascot}`)
      expect(params.fromTemplate?.id).toBe(id)
      expect(params.seed?.purpose).toBe(template.line)
    }
  })

  it('keeps the four new personal template translations intact in both zh catalogs', () => {
    for (const file of [
      '../../i18n/locales/zh.json',
      '../../../../src/renderer/src/i18n/locales/zh.json'
    ]) {
      const catalog = templateCatalog(file)
      for (const id of NEW_PERSONAL_IDS) {
        const template = catalog.bots.templates[id]
        expect(template, `${file} ${id}`).toBeDefined()
        for (const field of TEMPLATE_FIELDS) {
          const value = template?.[field] ?? ''
          expect(value, `${file} ${id}.${field}`).toMatch(/[\u3400-\u9fff]/)
          expect(value, `${file} ${id}.${field}`).not.toContain('??')
        }
      }
    }
  })

  it('keeps the four new personal template English strings free of corrupted question marks', () => {
    for (const file of [
      '../../i18n/locales/en.json',
      '../../../../src/renderer/src/i18n/locales/en.json'
    ]) {
      const catalog = templateCatalog(file)
      for (const id of NEW_PERSONAL_IDS) {
        const template = catalog.bots.templates[id]
        expect(template, `${file} ${id}`).toBeDefined()
        for (const field of TEMPLATE_FIELDS) {
          expect(template?.[field] ?? '', `${file} ${id}.${field}`).not.toContain('?')
        }
      }
    }
  })
})
