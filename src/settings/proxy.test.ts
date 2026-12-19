import type { Editor } from 'obsidian'
import { expect, test, vi } from 'vitest'
import { parse } from 'yaml'

vi.mock('obsidian', () => ({
  getFrontMatterInfo: (markdown: string) => {
    const end = markdown.indexOf('\n---\n', 4)
    return { frontmatter: markdown.slice(4, end), contentStart: end + 5 }
  },
}))
vi.mock('src/rendering/renderer-common', () => ({
  splitMarkdown: () => ({ settings: { maxWidth: 100 } }),
}))

import { createSettingsProxy } from './proxy'

test('successive settings edits use the latest note and update proxy reads', () => {
  const body = '# Note\n\n```markmap\n# Block\n```\n'
  let markdown = `---\ntags: [piby2]\nmarkmap:\n  maxWidth: 100\n---\n${body}`
  const editor = {
    getValue: () => markdown,
    offsetToPos: vi.fn(() => ({ line: 0, ch: 0 })),
    replaceRange: vi.fn((output: string) => { markdown = output }),
  }
  const settings = createSettingsProxy('file', editor as unknown as Editor)
  settings.maxWidth = 250
  expect(settings.maxWidth).toBe(250)
  markdown += '\nNew text\n'
  settings.titleAsRootNode = false
  Reflect.deleteProperty(settings, 'maxWidth')
  expect('maxWidth' in settings).toBe(false)
  const end = markdown.indexOf('\n---\n', 4)
  expect(parse(markdown.slice(4, end))).toEqual({ tags: ['piby2'], markmap: { titleAsRootNode: false } })
  expect(markdown.slice(end + 5)).toBe(body + '\nNew text\n')
})
