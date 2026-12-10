import { describe, expect, test } from 'vitest'
import { parse } from '@markmap/parse'
import { toPlainText, type MarkmapNode } from '@markmap/core'

import { remarkWikilinks } from 'src/internal-links/remark-wikilinks'
import { inlinesToHtml } from 'src/html-nodes/inlines-to-html'
import { applyNodeParams, remarkNodeParams } from './node-params'


function pipeline(markdown: string) {
  const { root } = parse(markdown, { plugins: [remarkWikilinks, remarkNodeParams] })
  applyNodeParams(root)
  return root
}

const byText = (node: MarkmapNode, text: string): MarkmapNode =>
  find(node, text) ?? (() => { throw new Error(`No node "${text}"`) })()
function find(node: MarkmapNode, text: string): MarkmapNode | undefined {
  if (toPlainText(node.content) === text) return node
  for (const child of node.children) {
    const found = find(child, text)
    if (found) return found
  }
}

describe('node params (applyNodeParams)', () => {
  const md = [
    '# A <!-- nodeColor: red -->',
    '## B',
    '## C <!-- nodeColor: blue; bgColor: #111; color: #eee; fold: tree -->',
    '### D',
    '## E <!-- fold: this -->',
    '- leaf',
  ].join('\n')

  test('nodeColor is stored on the node data', () => {
    expect(pipeline(md).data.nodeColor).toBe('red')
  })

  test('nodeColor is inherited by descendants', () => {
    const root = pipeline(md)
    expect(byText(root, 'B').data.nodeColor).toBe('red')
    expect(byText(root, 'leaf').data.nodeColor).toBe('red')
  })

  test('a descendant nodeColor overrides the inherited one for its subtree', () => {
    const root = pipeline(md)
    expect(byText(root, 'C').data.nodeColor).toBe('blue')
    expect(byText(root, 'D').data.nodeColor).toBe('blue')
  })

  test('siblings are not affected by a sibling nodeColor override', () => {
    expect(byText(pipeline(md), 'E').data.nodeColor).toBe('red')
  })

  test('no nodeColor anywhere leaves it unset', () => {
    const root = pipeline('# R\n## A')
    expect(root.data.nodeColor).toBeUndefined()
    expect(root.children[0].data.nodeColor).toBeUndefined()
  })

  test('bgColor and color are stored on the node data', () => {
    const c = byText(pipeline(md), 'C')
    expect(c.data.bgColor).toBe('#111')
    expect(c.data.textColor).toBe('#eee')
  })

  test('bgColor alone and color alone are each stored on their own', () => {
    const bg = pipeline('# R <!-- bgColor: red -->')
    expect(bg.data.bgColor).toBe('red')
    expect(bg.data.textColor).toBeUndefined()
    const text = pipeline('# R <!-- color: red -->')
    expect(text.data.textColor).toBe('red')
    expect(text.data.bgColor).toBeUndefined()
  })

  test('bgColor and color are not inherited', () => {
    const child = pipeline('# R <!-- bgColor: red; color: blue -->\n## child').children[0]
    expect(child.data.bgColor).toBeUndefined()
    expect(child.data.textColor).toBeUndefined()
  })

  test('fold: this sets data.fold and fold: tree sets data.foldAll', () => {
    const root = pipeline(md)
    expect(byText(root, 'E').data.fold).toBe(true)
    expect(byText(root, 'E').data.foldAll).toBeUndefined()
    expect(byText(root, 'C').data.foldAll).toBe(true)
    expect(byText(root, 'C').data.fold).toBeUndefined()
  })

  test('fold is not inherited', () => {
    const d = byText(pipeline(md), 'D')
    expect(d.data.fold).toBeUndefined()
    expect(d.data.foldAll).toBeUndefined()
  })

  test('a node without a comment has no fold', () => {
    expect(pipeline('# R\n## A').children[0].data.fold).toBeUndefined()
  })

  test('the comment is removed from the node content', () => {
    const root = pipeline('# R <!-- nodeColor: red -->')
    expect(inlinesToHtml(root.content)).toBe('R')
  })

  test('params inside formatting apply without reaching the HTML serializer', () => {
    const root = pipeline('# **hello <!-- nodeColor: red -->**')
    expect(root.data.nodeColor).toBe('red')
    expect(inlinesToHtml(root.content)).toBe('<strong>hello </strong>')
  })

  test('params work on list items', () => {
    const a = pipeline('# R\n- a <!-- nodeColor: green; fold: this -->\n  - b').children[0]
    expect(a.data.nodeColor).toBe('green')
    expect(a.data.fold).toBe(true)
    expect(a.children[0].data.nodeColor).toBe('green')
  })

  test('wikilinks and node params can share a node', () => {
    const node = pipeline('# R\n- [[x]] <!-- bgColor: red -->').children[0]
    expect(inlinesToHtml(node.content)).toBe('<a href="x">x</a>')
    expect(node.data.bgColor).toBe('red')
  })

  test('invalid colors are ignored', () => {
    const root = pipeline('# R <!-- bgColor: red} body{x:y -->')
    expect(root.data.bgColor).toBeUndefined()
  })

  test('markmap directive comments are left for the parser', () => {
    const root = pipeline('# R\n## A <!-- markmap: fold -->')
    expect(root.children[0].data.fold).toBe(true)
  })
})
