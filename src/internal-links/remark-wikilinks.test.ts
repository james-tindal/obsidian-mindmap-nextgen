import { describe, expect, test } from 'vitest'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import { parse } from '@markmap/parse'
import type { MarkmapNode } from '@markmap/core'
import { toPlainText } from '@markmap/core'

import { remarkWikilinks } from './remark-wikilinks'
import { inlinesToHtml } from 'src/html-nodes/inlines-to-html'


const tree = (markdown: string) => parse(markdown, { plugins: [remarkWikilinks] }).root
const first = (markdown: string) => tree(markdown).children[0]
const html = (markdown: string) => inlinesToHtml(first(markdown).content)
const texts = (node: MarkmapNode): string[] =>
  [toPlainText(node.content), ...node.children.flatMap(texts)]

describe('remarkWikilinks', () => {
  test('[[target]] becomes a link with the target as text', () => {
    expect(first('# R\n- [[target]]').content).toEqual([
      { type: 'link', url: 'target', title: null, children: [{ type: 'text', value: 'target' }] },
    ])
  })

  test('[[target|display]] uses the display text', () => {
    expect(html('# R\n- [[target|display]]')).toBe('<a href="target">display</a>')
  })

  test.each(['**alias**', '*alias*', 'a **bold** and *italic* alias'])('keeps alias %s literal', alias => {
    expect(html(`# R\n- before [[target|${alias}]] after [[other]]`))
      .toBe(`before <a href="target">${alias}</a> after <a href="other">other</a>`)
  })

  test.each(['**file**', '*file*', '~file~', '==file==', '^file^', '++file++'])('keeps target %s literal', target => {
    expect(first(`# R\n- [[${target}|alias]]`).content).toEqual([
      { type: 'link', url: target, title: null, children: [{ type: 'text', value: 'alias' }] }
    ])
  })

  test('an empty alias terminates and stays empty', () => {
    const bundle = buildSync({
      entryPoints: [fileURLToPath(new URL('./wikilink-syntax.ts', import.meta.url))],
      bundle: true, write: false, format: 'esm', platform: 'node'
    })
    const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
    const script = `import {parse} from '@markmap/parse'; import {remarkObsidianLinks} from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify(parse('# [[target|]]', {plugins:[remarkObsidianLinks]}).root.content))`
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 5000 })
    expect(result.error).toBeUndefined()
    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual([
      { type: 'link', url: 'target', title: null, children: [{ type: 'text', value: '' }] }
    ])
  })

  // Observed with Obsidian 1.15.1 MarkdownRenderer.
  test.each([
    ['[[target|[bracket]]]', '<a href="target">[bracket</a>]'],
    ['[[target|[a [b] c]]]', '<a href="target">[a [b] c</a>]'],
    ['[[target|`a]]b`]]', '<a href="target">`a</a>b`]]'],
    ['[[target|$a]]b$]]', '<a href="target">$a</a>b$]]'],
    ['[[target|a\\]]b]]', '<a href="target">a\\</a>b]]'],
    ['[[target|**bold**]]', '<a href="target">**bold**</a>'],
    ['[[target|]]', '<a href="target"></a>'],
  ])('matches Obsidian for %s', (source, expected) => {
    expect(html(`# R\n- ${source}`)).toBe(expected)
  })

  test.each(['``a]]b`]]', '```a]]b``]]'])('unmatched backticks do not hide the closer in %s', source => {
    const [alias, remainder] = source.split(']]')
    expect(html(`# R\n- [[target|${source}`)).toBe(`<a href="target">${alias}</a>${remainder}]]`)
  })

  test('does not produce nested links in an alias', () => {
    expect(html('# R\n- [[target|a [link](url)]]'))
      .toBe('<a href="target">a [link](url)</a>')
  })

  test.each(['[inner][ref]', '[ref][]', '[ref]'])('does not create nested anchors for %s', reference => {
    const content = html(`# R\n- [[target|${reference}]]\n\n[ref]: https://example.com`)
    expect(content.match(/<a /g)).toHaveLength(1)
    expect(content).not.toContain('href="https://example.com"')
  })

  test('keeps formatting around a reference link literal inside an alias', () => {
    expect(html('# R\n- [[target|**before [inner][ref] after**]]\n\n[ref]: https://example.com'))
      .toBe('<a href="target">**before [inner][ref] after**</a>')
  })

  test.each(['[[target', '[[target|alias', '![[path'])('preserves incomplete syntax %s', source => {
    expect(toPlainText(first(`# R\n- ${source}`).content)).toBe(source)
  })

  test('several wikilinks in one node are all converted', () => {
    expect(html('# R\n- [[x|y]] and [[z]]')).toBe('<a href="x">y</a> and <a href="z">z</a>')
  })

  test('wikilinks in headings and the root are converted', () => {
    const root = tree('# [[root]]\n## [[child]]')
    expect(inlinesToHtml(root.content)).toBe('<a href="root">root</a>')
    expect(inlinesToHtml(root.children[0].content)).toBe('<a href="child">child</a>')
  })

  test('wikilinks at every depth are converted', () => {
    const deepest = tree('# R\n- a\n  - b\n    - [[deep]]').children[0].children[0].children[0]
    expect(inlinesToHtml(deepest.content)).toBe('<a href="deep">deep</a>')
  })

  test('a subpath stays in the href', () => {
    expect(html('# R\n- [[note#Heading|shown]]')).toBe('<a href="note#Heading">shown</a>')
    expect(html('# R\n- [[note#^block]]')).toBe('<a href="note#^block">note#^block</a>')
  })

  test('spaces in the target stay in the href', () => {
    expect(html('# R\n- [[my note|shown]]')).toBe('<a href="my note">shown</a>')
  })

  test('text and formatting around a wikilink are preserved', () => {
    expect(html('# R\n- **bold** [[x]] *it*')).toBe('<strong>bold</strong> <a href="x">x</a> <em>it</em>')
  })

  test('wikilinks inside bold are converted', () => {
    expect(html('# R\n- **[[x]]**')).toBe('<strong><a href="x">x</a></strong>')
  })

  test('text without wikilinks is unchanged', () => {
    expect(html('# R\n- plain [not] a link')).toBe('plain [not] a link')
  })

  test('wikilinks inside inline code stay as code', () => {
    expect(html('# R\n- `[[x]]`')).toBe('<code>[[x]]</code>')
  })

  test('the plain text of a node is the display text', () => {
    expect(texts(tree('# R\n- [[a|b]]'))).toEqual(['R', 'b'])
  })
})
