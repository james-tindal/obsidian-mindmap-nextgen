import { Transformer } from 'markmap-lib'
import type { IPureNode } from 'markmap-common'
import { parseInternalLinks } from './parse-internal-links'
import { describe, expect, test } from 'vitest'

describe('markmap plugins: internal links', () => {
  const transformer = new Transformer()
  const transform = transformer.transform.bind(transformer)

  test('[[wikilink]]', () => {
    const markdown = '* [[wikilink]]'
    const { root: rootNode } = transform(markdown)
    parseInternalLinks(rootNode)

    const actual = rootNode.content
    const expected = '<a href="wikilink">wikilink</a>'

    expect(actual).toEqual(expected)
  })

  test('[[wikilink|with display text]]', () => {
    const markdown = '* [[wikilink|with display text]]'
    const { root: rootNode } = transform(markdown)
    parseInternalLinks(rootNode)

    const actual = rootNode.content
    const expected = '<a href="wikilink">with display text</a>'

    expect(actual).toEqual(expected)
  })

  test('[markdown link](url)', () => {
    const markdown = '* [link text](url)'
    const { root: rootNode } = transform(markdown)

    const actual = rootNode.content
    const expected = '<a href="url">link text</a>'

    expect(actual).toEqual(expected)
  })

  test('[markdown link](url with space)', () => {
    const markdown = '* [link text](url with space)'
    const { root: rootNode } = transform(markdown)

    const actual = rootNode.content
    const expected = '<a href="url with space">link text</a>'

    expect(actual).toEqual(expected)
  })
})

describe('wikilinks in the full tree', () => {
  const transformer = new Transformer()
  function pipeline(markdown: string) {
    const { root } = transformer.transform(markdown)
    parseInternalLinks(root)
    return root
  }
  const texts = (node: IPureNode): string[] =>
    [node.content, ...node.children.flatMap(texts)]
  const linked = (markdown: string) => pipeline(markdown).children[0].content

  test('[[target]] becomes an anchor with the target as text', () => {
    expect(linked('# R\n- [[target]]')).toBe('<a href="target">target</a>')
  })

  test('[[target|display]] uses the display text', () => {
    expect(linked('# R\n- [[target|display]]')).toBe('<a href="target">display</a>')
  })

  test('several wikilinks in one node are all converted', () => {
    expect(linked('# R\n- [[x|y]] and [[z]]'))
      .toBe('<a href="x">y</a> and <a href="z">z</a>')
  })

  test('wikilinks in headings and the root are converted', () => {
    const root = pipeline('# [[root]]\n## [[child]]')
    expect(root.content).toBe('<a href="root">root</a>')
    expect(root.children[0].content).toBe('<a href="child">child</a>')
  })

  test('wikilinks at every depth are converted', () => {
    const root = pipeline('# R\n- a\n  - b\n    - [[deep]]')
    expect(texts(root)).toContain('<a href="deep">deep</a>')
  })

  test('wikilinks with a subpath keep it in the href', () => {
    expect(linked('# R\n- [[note#Heading|shown]]')).toBe('<a href="note#Heading">shown</a>')
    expect(linked('# R\n- [[note#^block]]')).toBe('<a href="note#^block">note#^block</a>')
  })

  test('wikilinks with spaces keep them in the href', () => {
    expect(linked('# R\n- [[my note|my note]]')).toBe('<a href="my note">my note</a>')
  })

  test('wikilink text next to formatting is preserved', () => {
    expect(linked('# R\n- **bold** [[x]] *it*'))
      .toBe('<strong>bold</strong> <a href="x">x</a> <em>it</em>')
  })


  test('text without wikilinks is unchanged', () => {
    expect(linked('# R\n- plain [not] a link')).toBe('plain [not] a link')
  })
})
