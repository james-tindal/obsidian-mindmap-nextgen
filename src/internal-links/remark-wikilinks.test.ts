import { describe, expect, test } from 'vitest'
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

  test.each([
    ['**alias**', '<strong>alias</strong>'],
    ['*alias*', '<em>alias</em>'],
    ['a **bold** and *italic* alias', 'a <strong>bold</strong> and <em>italic</em> alias'],
  ])('preserves formatting in the alias %s', (alias, expected) => {
    expect(html(`# R\n- before [[target|${alias}]] after [[other]]`))
      .toBe(`before <a href="target">${expected}</a> after <a href="other">other</a>`)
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
