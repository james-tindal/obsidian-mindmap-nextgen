import { Transformer } from 'markmap-lib'
import type { IPureNode } from 'markmap-common'
import { describe, expect, test } from 'vitest'

import { parseInternalLinks } from 'src/internal-links/parse-internal-links'
import { nodeParams } from './node-params'

const transformer = new Transformer()

function pipeline(markdown: string) {
  const { root } = transformer.transform(markdown)
  parseInternalLinks(root)
  nodeParams(root)
  return root
}

const byText = (node: IPureNode, text: string): IPureNode =>
  find(node, text) ?? (() => { throw new Error(`No node "${text}"`) })()
function find(node: IPureNode, text: string): IPureNode | undefined {
  if (node.content.includes(text)) return node
  for (const child of node.children) {
    const found = find(child, text)
    if (found) return found
  }
}

describe('node params (nodeParams)', () => {
  const md = [
    '# A <!-- nodeColor: red -->',
    '## B',
    '## C <!-- nodeColor: blue; bgColor: #111; color: #eee; fold: tree -->',
    '### D',
    '## E <!-- fold: this -->',
    '- leaf',
  ].join('\n')

  test('nodeColor is stored on the node payload', () => {
    const root = pipeline(md)
    expect(root.payload?.nodeColor).toBe('red')
  })

  test('nodeColor is inherited by descendants', () => {
    const root = pipeline(md)
    expect(byText(root, 'B').payload?.nodeColor).toBe('red')
    expect(byText(root, 'leaf').payload?.nodeColor).toBe('red')
  })

  test('a descendant nodeColor overrides the inherited one for its subtree', () => {
    const root = pipeline(md)
    expect(byText(root, 'C <').payload?.nodeColor).toBe('blue')
    expect(byText(root, 'D').payload?.nodeColor).toBe('blue')
  })

  test('siblings are not affected by a sibling nodeColor override', () => {
    const root = pipeline(md)
    expect(byText(root, 'E <').payload?.nodeColor).toBe('red')
  })

  test('no nodeColor anywhere leaves it unset', () => {
    const root = pipeline('# R\n## A')
    expect(root.payload?.nodeColor).toBeUndefined()
    expect(root.children[0].payload?.nodeColor).toBeUndefined()
  })

  test('bgColor and color wrap the content in a styled span', () => {
    const root = pipeline(md)
    expect(byText(root, 'C <').content).toBe(
      '<span style="background-color: #111; color: #eee">C <!-- nodeColor: blue; bgColor: #111; color: #eee; fold: tree --></span>'
    )
  })

  test('bgColor alone and color alone each produce one style', () => {
    expect(pipeline('# R <!-- bgColor: red -->').content)
      .toBe('<span style="background-color: red">R <!-- bgColor: red --></span>')
    expect(pipeline('# R <!-- color: red -->').content)
      .toBe('<span style="color: red">R <!-- color: red --></span>')
  })

  test('bgColor and color are not inherited', () => {
    const root = pipeline('# R <!-- bgColor: red -->\n## child')
    expect(root.children[0].content).toBe('child')
  })

  test('fold: this stores 1 and fold: tree stores 2 on the payload', () => {
    const root = pipeline(md)
    expect(byText(root, 'E <').payload?.fold).toBe(1)
    expect(byText(root, 'C <').payload?.fold).toBe(2)
  })

  test('fold is not inherited', () => {
    const root = pipeline(md)
    expect(byText(root, 'D').payload?.fold).toBeUndefined()
  })

  test('a node without a comment has no fold', () => {
    expect(pipeline('# R\n## A').children[0].payload?.fold).toBeUndefined()
  })

  test('the comment stays in the node content when there is no styling', () => {
    expect(pipeline('# R <!-- nodeColor: red -->').content).toBe('R <!-- nodeColor: red -->')
  })

  test('params work on list items', () => {
    const root = pipeline('# R\n- a <!-- nodeColor: green; fold: this -->\n  - b')
    const a = root.children[0]
    expect(a.payload?.nodeColor).toBe('green')
    expect(a.payload?.fold).toBe(1)
    expect(a.children[0].payload?.nodeColor).toBe('green')
  })

  test('wikilink and node params can share a node', () => {
    const root = pipeline('# R\n- [[x]] <!-- bgColor: red -->')
    expect(root.children[0].content)
      .toBe('<span style="background-color: red"><a href="x">x</a> <!-- bgColor: red --></span>')
  })
})
