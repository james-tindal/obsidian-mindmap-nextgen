import { parse } from '@markmap/parse'
import remarkMath from 'remark-math'
import { toPlainText, type MarkmapNode } from '@markmap/core'
import { describe, expect, test } from 'vitest'

import { remarkEmbeds } from 'src/embeds/remark-embeds'
import { remarkBlockNodes } from 'src/markdown-extensions/remark-block-nodes'
import { remarkRawHtml } from 'src/markdown-extensions/remark-raw-html'
import { remarkInlineFormatting } from 'src/markdown-extensions/remark-inline-formatting'
import { remarkWikilinks } from 'src/internal-links/remark-wikilinks'
import { applyNodeParams, remarkNodeParams } from 'src/node-params/node-params'
import { inlinesToHtml, loadMath } from 'src/html-nodes/inlines-to-html'

// Pins the markdown -> tree behaviour that the rest of the plugin relies on.

// Same steps as transformMarkdown in renderer-common.ts, without the DOM parts
function pipeline(markdown: string) {
  const { root } = parse(markdown, { plugins: [remarkMath, remarkInlineFormatting, remarkEmbeds, remarkWikilinks, remarkNodeParams, remarkRawHtml, remarkBlockNodes] })
  applyNodeParams(root)
  return root
}

type Shape = { text: string, children: Shape[] }
const shape = ({ content, children }: MarkmapNode): Shape =>
  ({ text: toPlainText(content), children: children.map(shape) })
const texts = (node: MarkmapNode): string[] =>
  [toPlainText(node.content), ...node.children.flatMap(texts)]

describe('structure', () => {
  test('headings nest by level', () => {
    expect(shape(pipeline('# R\n## A\n### B\n#### C\n## D'))).toEqual({
      text: 'R',
      children: [
        { text: 'A', children: [{ text: 'B', children: [{ text: 'C', children: [] }] }] },
        { text: 'D', children: [] },
      ],
    })
  })

  test('list items nest by indentation', () => {
    expect(shape(pipeline('# R\n- a\n    - b\n        - c'))).toEqual({
      text: 'R',
      children: [{ text: 'a', children: [{ text: 'b', children: [{ text: 'c', children: [] }] }] }],
    })
  })

  test('a list with no heading gets an empty root', () => {
    expect(shape(pipeline('- a\n- b'))).toEqual({
      text: '',
      children: [{ text: 'a', children: [] }, { text: 'b', children: [] }],
    })
  })

  test('empty markdown gives an empty root with no children', () => {
    expect(shape(pipeline(''))).toEqual({ text: '', children: [] })
  })

  test('plain text only gives an empty root with the text as a note', () => {
    const root = pipeline('plain text only')
    expect(shape(root)).toEqual({ text: '', children: [] })
    expect(root.notes).toHaveLength(1)
  })

  test('several top-level headings sit under an empty root', () => {
    expect(shape(pipeline('# A\n# B'))).toEqual({
      text: '',
      children: [{ text: 'A', children: [] }, { text: 'B', children: [] }],
    })
  })

  test('list items nest under the heading above them', () => {
    expect(shape(pipeline('# R\n## H\n- a\n- b'))).toEqual({
      text: 'R',
      children: [{ text: 'H', children: [{ text: 'a', children: [] }, { text: 'b', children: [] }] }],
    })
  })

  test('YAML frontmatter is ignored', () => {
    expect(shape(pipeline('---\nmarkmap:\n  a: 1\n---\n# R'))).toEqual({ text: 'R', children: [] })
  })

  test('ordered list items are flagged as ordered', () => {
    const root = pipeline('# R\n1. one\n2. two')
    expect(root.children.map(child => child.data.ordered)).toEqual([true, true])
  })

  test('node order follows document order', () => {
    expect(texts(pipeline('# R\n## B\n## A\n- z\n- y'))).toEqual(['R', 'B', 'A', 'z', 'y'])
  })

  test('each node records whether it is a heading or a list item', () => {
    const root = pipeline('# R\n## A\n- i')
    expect(root.type).toBe('heading')
    expect(root.children[0].type).toBe('heading')
    expect(root.children[0].children[0].type).toBe('listItem')
  })
})

describe('inline formatting', () => {
  const html = (markdown: string) => inlinesToHtml(pipeline(markdown).content)

  test('bold, italic, code and strikethrough become HTML', () => {
    expect(html('# A **b** *i* `c` ~~s~~'))
      .toBe('A <strong>b</strong> <em>i</em> <code>c</code> <del>s</del>')
  })

  test('==mark== becomes <mark>', () => {
    expect(html('# C ==mark==')).toBe('C <mark>mark</mark>')
  })

  test.each(['**file**', '*file*', '~file~', '==file==', '^file^', '++file++'])('keeps unaliased target %s literal', target => {
    expect(html(`# [[${target}]]`)).toBe(`<a href="${target}">${target}</a>`)
  })

  test('adjacent block-reference targets do not pair their carets', () => {
    expect(html('# [[a#^one]][[b#^two]]'))
      .toBe('<a href="a#^one">a#^one</a><a href="b#^two">b#^two</a>')
  })

  test.each(['**bold**', '*italic*', '==mark==', '~sub~', '^sup^', '++insert++', '**bold ^sup^**'])('keeps alias %s literal', alias => {
    expect(html(`# before [[target|${alias}]] after`)).toBe(`before <a href="target">${alias}</a> after`)
  })

  test('alias delimiters cannot close formatting outside their link', () => {
    expect(html('# ^before [[target|alias^]]')).toBe('^before <a href="target">alias^</a>')
  })

  test('insert, subscript and superscript become HTML', () => {
    expect(html('# C ++ins++ H~2~O x^2^'))
      .toBe('C <ins>ins</ins> H<sub>2</sub>O x<sup>2</sup>')
  })

  test('inline math shows its TeX until MathJax has loaded, then renders', async () => {
    expect(html('# Math $x^2$')).toBe('Math <span class="mmng-math-pending">x^2</span>')
    await loadMath()
    expect(html('# Math $x^2$')).toContain('<mjx-container')
  })

  test('raw HTML in a heading is kept as HTML', () => {
    expect(html('# HTML <b>x</b> <span>y</span>')).toBe('HTML <b>x</b> <span>y</span>')
  })

  test('markdown links become anchors', () => {
    expect(html('# [l](http://x.y)')).toBe('<a href="http://x.y">l</a>')
  })

  test('markdown images become img tags', () => {
    expect(html('# ![img](a.png)')).toBe('<img src="a.png" alt="img">')
  })

  test('a hard line break inside a list item becomes <br>', () => {
    expect(inlinesToHtml(pipeline('# R\n- line1  \n  line2').children[0].content)).toBe('line1<br>line2')
  })

  test('task list items record whether they are checked', () => {
    const [todo, done] = pipeline('# R\n- [ ] todo\n- [x] done').children
    expect(todo.data.checked).toBe(false)
    expect(done.data.checked).toBe(true)
    expect(toPlainText(todo.content)).toBe('todo')
  })
})

describe('raw html is sanitised', () => {
  const html = (markdown: string) => inlinesToHtml(pipeline(markdown).content)

  test('formatting tags and their harmless attributes are kept', () => {
    expect(html('# a <B>x</B> <span class="c" style="color:red">y</span><br>z'))
      .toBe('a <b>x</b> <span class="c" style="color:red">y</span><br>z')
  })

  test('scripts and other unknown elements are dropped, their text escaped', () => {
    expect(html('# a <script>alert(1)</script>')).toBe('a alert(1)')
    expect(html('# <iframe src="x"></iframe>z')).toBe('z')
  })

  test('event handlers are removed', () => {
    expect(html('# <span onclick="x()" class="k">y</span>')).toBe('<span class="k">y</span>')
    expect(html('# <img src="a.png" onerror="x()">')).toBe('<img src="a.png" alt="">')
  })

  test('script urls are removed, including ones broken up by whitespace', () => {
    expect(html('# <a href="javascript:x()">l</a>')).toBe('<a>l</a>')
    expect(html('# <a href="java\tscript:x()">l</a>')).toBe('<a>l</a>')
    expect(html('# <img src="data:text/html,x">')).toBe('')
  })

  test('styles that can load resources are removed', () => {
    expect(html('# <span style="background:url(http://x/y)">y</span>')).toBe('<span>y</span>')
  })

  test('attribute values cannot break out of their quotes', () => {
    expect(html('# <span title=\'a" onclick="x()\'>y</span>')).toBe('<span title="a&quot; onclick=&quot;x()">y</span>')
  })
})

describe('raw html outside labels', () => {
  test('block-level html is still dropped', () => {
    const root = pipeline('# R\n\n<div>x</div>\n\n- item\n\n  <div>y</div>')
    expect(root.notes).toHaveLength(0)
    expect(root.children[0].notes).toHaveLength(0)
  })

  test('html in a table cell is kept', () => {
    const cell = inlinesToHtml(pipeline('# T\n| a |\n|---|\n| <b>x</b> |').children[0].content)
    expect(cell).toContain('<td><b>x</b></td>')
  })
})

describe('nested inline formatting', () => {
  const html = (markdown: string) => inlinesToHtml(pipeline(markdown).content)

  test('insert and superscript can contain other formatting', () => {
    expect(html('# ++**b**++')).toBe('<ins><strong>b</strong></ins>')
    expect(html('# x^**b**^')).toBe('x<sup><strong>b</strong></sup>')
    expect(html('# ++a *b* c++')).toBe('<ins>a <em>b</em> c</ins>')
  })

  test.each([
    ['++', 'ins'], ['~', 'sub'], ['^', 'sup'], ['==', 'mark'],
  ])('parameter comments inside %s formatting apply without losing formatting', (delimiter, tag) => {
    const root = pipeline(`# ${delimiter}hello<!--nodeColor:red-->${delimiter}`)
    expect(root.data.nodeColor).toBe('red')
    expect(inlinesToHtml(root.content)).toBe(`<${tag}>hello</${tag}>`)
  })

  test('unmatched insert delimiters retain their characters inside formatting', () => {
    expect(html('# ++a ++ b++')).toBe('<ins>a ++ b</ins>')
  })

  test('delimiters next to whitespace stay literal', () => {
    expect(html('# a ++ b ++ c')).toBe('a ++ b ++ c')
    expect(html('# 2^10 and 3^4')).toBe('2^10 and 3^4')
  })
})

// Behaviour from before the markmap 1.0 upgrade that must be preserved
describe('blocks', () => {
  test('parameter comments in formatted table cells are removed before serialization', () => {
    const root = pipeline('# T\n| a |\n|---|\n| **x<!--nodeColor:red-->** |')
    expect(inlinesToHtml(root.children[0].content)).toContain('<td><strong>x</strong></td>')
  })

  test('table column alignment is kept', () => {
    const html = inlinesToHtml(pipeline('# T\n| a | b | c |\n|:--|--:|:-:|\n| 1 | 2 | 3 |').children[0].content)
    expect(html).toContain('<th class="mmng-align-left">a</th>')
    expect(html).toContain('<th class="mmng-align-right">b</th>')
    expect(html).toContain('<td class="mmng-align-center">3</td>')
  })

  test('code blocks become visible child nodes', () => {
    const root = pipeline('# H\n```js\ncode\n```')
    expect(root.children).toHaveLength(1)
    expect(inlinesToHtml(root.children[0].content)).toContain('language-js')
  })

  test('tables become visible child nodes', () => {
    const root = pipeline('# T\n| a | b |\n|---|---|\n| 1 | 2 |')
    expect(root.children).toHaveLength(1)
    const html = inlinesToHtml(root.children[0].content)
    expect(html).toContain('<th>a</th>')
    expect(html).toContain('<td>2</td>')
  })

  test('paragraphs and blockquotes are dropped, and list items stay nodes', () => {
    expect(shape(pipeline('# R\nparagraph\n\n> quote\n\n- li')))
      .toEqual({ text: 'R', children: [{ text: 'li', children: [] }] })
  })
})
