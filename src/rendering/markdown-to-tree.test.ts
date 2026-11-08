import { Transformer } from 'markmap-lib'
import type { IPureNode } from 'markmap-common'
import { describe, expect, test } from 'vitest'

import { parseInternalLinks } from 'src/internal-links/parse-internal-links'
import { nodeParams } from 'src/node-params/node-params'

// Pins the markdown -> tree behaviour that the markmap 1.0 upgrade replaces
// (Transformer -> parse) and that the rest of the plugin relies on.

const transformer = new Transformer()

// Same steps as transformMarkdown in renderer-common.ts, without the DOM parts
function pipeline(markdown: string) {
  const { root } = transformer.transform(markdown)
  parseInternalLinks(root)
  nodeParams(root)
  return root
}


type Shape = { text: string, children: Shape[] }
const shape = ({ content, children }: IPureNode): Shape =>
  ({ text: content, children: children.map(shape) })
const texts = (node: IPureNode): string[] =>
  [node.content, ...node.children.flatMap(texts)]

describe('structure', () => {
  test('headings nest by level', () => {
    const { root } = transformer.transform('# R\n## A\n### B\n#### C\n## D')
    expect(shape(root)).toEqual({
      text: 'R',
      children: [
        { text: 'A', children: [{ text: 'B', children: [{ text: 'C', children: [] }] }] },
        { text: 'D', children: [] },
      ],
    })
  })

  test('list items nest by indentation', () => {
    const { root } = transformer.transform('# R\n- a\n    - b\n        - c')
    expect(shape(root)).toEqual({
      text: 'R',
      children: [{ text: 'a', children: [{ text: 'b', children: [{ text: 'c', children: [] }] }] }],
    })
  })

  test('a list with no heading gets an empty root', () => {
    const { root } = transformer.transform('- a\n- b')
    expect(shape(root)).toEqual({
      text: '',
      children: [{ text: 'a', children: [] }, { text: 'b', children: [] }],
    })
  })

  test('empty and plain-text markdown give an empty root with no children', () => {
    expect(shape(transformer.transform('').root)).toEqual({ text: '', children: [] })
    expect(shape(transformer.transform('plain text only').root)).toEqual({ text: '', children: [] })
  })

  test('several top-level headings sit under an empty root', () => {
    const { root } = transformer.transform('# A\n# B')
    expect(shape(root)).toEqual({
      text: '',
      children: [{ text: 'A', children: [] }, { text: 'B', children: [] }],
    })
  })

  test('list items nest under the heading above them', () => {
    const { root } = transformer.transform('# R\n## H\n- a\n- b')
    expect(shape(root)).toEqual({
      text: 'R',
      children: [{ text: 'H', children: [{ text: 'a', children: [] }, { text: 'b', children: [] }] }],
    })
  })

  test('YAML frontmatter is ignored', () => {
    const { root } = transformer.transform('---\nmarkmap:\n  a: 1\n---\n# R')
    expect(shape(root)).toEqual({ text: 'R', children: [] })
  })

  test('ordered list items keep their number in the text', () => {
    const { root } = transformer.transform('# R\n- 1. x')
    expect(root.children[0].content).toBe('1. x')
  })

  test('node order follows document order', () => {
    const root = pipeline('# R\n## B\n## A\n- z\n- y')
    expect(texts(root)).toEqual(['R', 'B', 'A', 'z', 'y'])
  })

  test('each node records its source tag', () => {
    const { root } = transformer.transform('# R\n## A\n- i')
    expect(root.payload?.tag).toBe('h1')
    expect(root.children[0].payload?.tag).toBe('h2')
    expect(root.children[0].children[0].payload?.tag).toBe('li')
  })
})

describe('inline formatting', () => {
  const content = (markdown: string) => transformer.transform(markdown).root.content

  test('bold, italic, code and strikethrough become HTML', () => {
    expect(content('# A **b** *i* `c` ~~s~~'))
      .toBe('A <strong>b</strong> <em>i</em> <code>c</code> <s>s</s>')
  })

  test('mark, insert, subscript and superscript become HTML', () => {
    expect(content('# C ==mark== ++ins++ H~2~O x^2^'))
      .toBe('C <mark>mark</mark> <ins>ins</ins> H<sub>2</sub>O x<sup>2</sup>')
  })

  test('markdown links become anchors', () => {
    expect(content('# [l](http://x.y)')).toBe('<a href="http://x.y">l</a>')
  })

  test('markdown images become img tags', () => {
    expect(content('# ![img](a.png)')).toBe('<img src="a.png" alt="img">')
  })

  test('a hard line break inside a list item becomes <br>', () => {
    const { root } = transformer.transform('# R\n- line1  \n  line2')
    expect(root.children[0].content).toBe('line1<br>\nline2')
  })

  test('task list items get a checkbox icon before the text', () => {
    const { root } = transformer.transform('# R\n- [ ] todo\n- [x] done')
    const [todo, done] = root.children
    expect(todo.content).toMatch(/^<svg .*<\/svg> todo$/)
    expect(done.content).toMatch(/^<svg .*<\/svg> done$/)
    expect(todo.content).not.toEqual(done.content.replace('done', 'todo'))
  })

  test('inline math is rendered to HTML', () => {
    const c = content('# Math $x^2$')
    expect(c).toContain('class="katex"')
    expect(c).toContain('<annotation encoding="application/x-tex">x^2</annotation>')
  })

  test('block math is rendered to HTML', () => {
    expect(content('# Math $$y$$')).toContain('class="katex-display"')
  })
})

// These pin behaviour of markmap 0.18 that markmap 1.0 changes on purpose
// (see its migration guide). When these fail after the upgrade, check each
// difference is intended and update the expectation.
describe('0.18 behaviour that 1.0 changes', () => {
  test('code blocks become <pre> child nodes', () => {
    const { root } = transformer.transform('# H\n```js\ncode\n```')
    expect(root.children).toHaveLength(1)
    expect(root.children[0].content).toBe('<pre data-lines="1,4"><code class="language-js">code\n</code></pre>')
    expect(root.children[0].payload?.tag).toBe('pre')
  })

  test('tables become <table> child nodes', () => {
    const { root } = transformer.transform('# T\n| a | b |\n|---|---|\n| 1 | 2 |')
    expect(root.children).toHaveLength(1)
    expect(root.children[0].payload?.tag).toBe('table')
    expect(root.children[0].content).toContain('<th>a</th>')
    expect(root.children[0].content).toContain('<td>2</td>')
  })

  test('paragraphs and blockquotes are dropped', () => {
    const { root } = transformer.transform('# R\nparagraph\n\n> quote\n\n- li')
    expect(shape(root)).toEqual({ text: 'R', children: [{ text: 'li', children: [] }] })
  })

  test('raw HTML in a heading is kept as HTML', () => {
    const { root } = transformer.transform('# HTML <b>x</b> <span>y</span>')
    expect(root.content).toBe('HTML <b>x</b> <span>y</span>')
  })

  test('the transformer reports which asset features the content needs', () => {
    expect(transformer.transform('# plain').features).toEqual({})
    expect(transformer.transform('# $x$').features).toEqual({ katex: true })
    expect(transformer.transform('# H\n```js\nx\n```').features).toEqual({ hljs: true })
  })
})
