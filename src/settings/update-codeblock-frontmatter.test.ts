import { describe, expect, test, vi } from 'vitest'
import { parse } from 'yaml'

vi.mock('obsidian', () => ({ getFrontMatterInfo: vi.fn() }))

import { getFrontMatterInfo } from 'obsidian'
import { updateCodeBlockFrontmatter } from './update-codeblock-frontmatter'

function input(frontmatter: string | undefined, body: string) {
  const prefix = frontmatter === undefined ? '' : `---\n${frontmatter}\n---\n`
  vi.mocked(getFrontMatterInfo).mockReturnValue({
    exists: frontmatter !== undefined,
    frontmatter: frontmatter ?? '',
    from: 4,
    to: prefix.length - 4,
    contentStart: prefix.length,
  })
  return prefix + body
}

describe('code-block height persistence', () => {
  test('adds frontmatter without changing the Markdown body', () => {
    const body = '# Test\n## Open\n- First bug\n'
    expect(updateCodeBlockFrontmatter(input(undefined, body), settings => {
      settings.height = 250
    })).toBe(`---\nmarkmap:\n  height: 250\n---\n${body}`)
  })

  test('preserves unrelated YAML, comments, settings and body', () => {
    const body = '\n# Test\n- item\n'
    const output = updateCodeBlockFrontmatter(input('# keep this\ntags:\n  - piby2\nmarkmap:\n  height: 150\n  maxWidth: 300', body), settings => {
      settings.height = 250
    })
    const end = output.indexOf('\n---\n', 4)
    expect(parse(output.slice(4, end))).toEqual({ tags: ['piby2'], markmap: { height: 250, maxWidth: 300 } })
    expect(output).toContain('# keep this')
    expect(output.slice(end + 5)).toBe(body)
  })

  test('invalid YAML throws instead of overwriting the block', () => {
    expect(() => updateCodeBlockFrontmatter(input('tags: [', '# Test'), settings => {
      settings.height = 250
    })).toThrow()
  })
})
