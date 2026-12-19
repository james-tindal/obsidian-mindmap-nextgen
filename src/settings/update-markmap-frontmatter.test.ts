import { describe, expect, test, vi } from 'vitest'
import { parse } from 'yaml'

vi.mock('obsidian', () => ({ getFrontMatterInfo: vi.fn() }))

import { getFrontMatterInfo } from 'obsidian'
import { updateMarkmapFrontmatter } from './update-markmap-frontmatter'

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

describe('markmap frontmatter persistence', () => {
  test('adds frontmatter without changing the Markdown body', () => {
    const body = '# Test\n## Open\n- First bug\n'
    expect(updateMarkmapFrontmatter(input(undefined, body), settings => {
      settings.height = 250
    })).toBe(`---\nmarkmap:\n  height: 250\n---\n${body}`)
  })

  test('preserves unrelated YAML, comments, settings and body', () => {
    const body = '\n# Test\n- item\n'
    const output = updateMarkmapFrontmatter(input('# keep this\ntags:\n  - piby2\nmarkmap:\n  height: 150\n  maxWidth: 300', body), settings => {
      settings.height = 250
    })
    const end = output.indexOf('\n---\n', 4)
    expect(parse(output.slice(4, end))).toEqual({ tags: ['piby2'], markmap: { height: 250, maxWidth: 300 } })
    expect(output).toContain('# keep this')
    expect(output.slice(end + 5)).toBe(body)
  })

  test('removes the last setting without deleting other properties or note content', () => {
    const body = '# Test\n\n```markmap\n# Block\n```\n'
    expect(updateMarkmapFrontmatter(input('tags: [piby2]\nmarkmap:\n  height: 150', body), settings => {
      delete settings.height
    })).toBe(`---\ntags: [ piby2 ]\n---\n${body}`)
  })

  test('updates file settings without replacing the note with a code-block body', () => {
    const body = '# Note\n\n```markmap\n# Block\n```\n\nAfter block\n'
    const output = updateMarkmapFrontmatter<{ titleAsRootNode: boolean }>(input('tags: [piby2]', body), settings => {
      settings.titleAsRootNode = false
    })
    expect(output).toContain('titleAsRootNode: false')
    expect(output.endsWith(body)).toBe(true)
    expect(output).toContain('tags: [ piby2 ]')
  })

  test('invalid YAML throws instead of overwriting the block', () => {
    expect(() => updateMarkmapFrontmatter(input('tags: [', '# Test'), settings => {
      settings.height = 250
    })).toThrow()
  })
})
