// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { parse } from '@markmap/parse'
import { approximateMeasurer, renderTree } from '@markmap/render'
import { primitivesToSVG } from '@markmap/render'
import type { FontStyle, Primitive } from '@markmap/core'

import { inlinesToHtml } from './inlines-to-html'
import { createDomHtmlMeasurer, createHtmlNodesPlugin } from './html-nodes'
import { defaultContentPlugins } from '@markmap/render'


const labelHtml = (markdown: string) => inlinesToHtml(parse(markdown).root.children[0].content)

describe('pending HTML content', () => {
  it.each(['math', 'code'])('defers %s elements only until their loader settles', async kind => {
    vi.resetModules()
    const { createHtmlNodesPlugin } = await import('./html-nodes')
    const atom = createHtmlNodesPlugin(() => ({ width: 10, height: 10 })).atoms!.html as any
    const deferred: Promise<unknown>[] = []
    const measure = (value: string) => atom.measure(
      { type: 'html', value }, { font: {} }, { defer: (task: Promise<unknown>) => deferred.push(task) })
    measure(`literal mmng-${kind}-pending`)
    expect(deferred).toHaveLength(0)
    measure(`<span class="mmng-${kind}-pending">content</span>`)
    expect(deferred).toHaveLength(1)
    await Promise.all(deferred)
    deferred.length = 0
    measure(`<span class="mmng-${kind}-pending">content</span>`)
    expect(deferred).toHaveLength(0)
  })
})

describe('inlinesToHtml', () => {
  it('renders a footnote reference and preserves its definition', () => {
    const { root } = parse('# Heading[^1]\n\n[^1]: Note content')
    expect(inlinesToHtml(root.content)).toBe('Heading<sup>1</sup>')
    expect(root.notes).toEqual([
      expect.objectContaining({
        block: expect.objectContaining({
          type: 'footnoteDefinition',
          identifier: '1',
          children: [expect.objectContaining({
            type: 'paragraph',
            children: [expect.objectContaining({ type: 'text', value: 'Note content' })]
          })]
        })
      })
    ])
    expect(inlinesToHtml([{ type: 'footnoteReference', identifier: '<&', label: '<&' }]))
      .toBe('<sup>&lt;&amp;</sup>')
  })

  it('renders plain text', () => {
    expect(labelHtml('# a\n## plain')).toBe('plain')
  })

  it('escapes html in text', () => {
    expect(labelHtml('# a\n## 1 < 2 & "x"')).toBe('1 &lt; 2 &amp; &quot;x&quot;')
  })

  it('renders bold, italic, strikethrough and inline code', () => {
    expect(labelHtml('# a\n## **b** *i* ~~s~~ `c<d>`'))
      .toBe('<strong>b</strong> <em>i</em> <del>s</del> <code>c&lt;d&gt;</code>')
  })

  it('renders links', () => {
    expect(labelHtml('# a\n## [text](https://example.com/?a=1&b=2)'))
      .toBe('<a href="https://example.com/?a=1&amp;b=2">text</a>')
  })

  it('drops the href of javascript: links but keeps their text', () => {
    expect(labelHtml('# a\n## [text](javascript:alert(1))')).toBe('text')
  })
})

describe('createHtmlNodesPlugin', () => {
  const font: FontStyle = { family: 'sans-serif', size: 16, weight: 400, style: 'normal', lineHeight: 20 }
  const measured: { html: string, wrapWidth?: number }[] = []
  const plugin = createHtmlNodesPlugin((html, _font, wrapWidth) => {
    measured.push({ html, wrapWidth })
    return { width: 100, height: 24 }
  })

  const render = (markdown: string) =>
    renderTree(parse(markdown).root, {
      measurer: approximateMeasurer,
      plugins: [...defaultContentPlugins, plugin]
    })

  const flatten = (primitives: Primitive[]): Primitive[] =>
    primitives.flatMap(p => p.kind === 'group' ? flatten(p.children) : [p])

  it('turns the content of every node into one html inline', () => {
    const { root } = parse('# a\n## **b**')
    const content = plugin.transform!(root.children[0].content, root.children[0])
    expect(content).toEqual([{ type: 'html', value: '<strong>b</strong>' }])
  })

  it('leaves content that is already html unchanged', () => {
    const html = [{ type: 'html', value: 'x' }] as any
    expect(plugin.transform!(html, {} as any)).toBe(html)
  })

  it('measures each node label as html', () => {
    measured.length = 0
    render('# a\n## **b**')
    expect(measured.map(m => m.html)).toEqual(expect.arrayContaining(['a', '<strong>b</strong>']))
  })

  it('draws each node label as a foreignObject with the html inside', () => {
    const { primitives } = render('# a\n## **b**')
    const svg = primitivesToSVG(primitives)
    expect(svg).toContain('<foreignObject')
    expect(svg).toContain('<strong>b</strong>')
  })

  it('sizes the foreignObject from the measured html', () => {
    const svg = primitivesToSVG(render('# a').primitives)
    expect(svg).toContain('width="100" height="24"')
  })

  it('does not draw html atoms for backends other than svg', () => {
    const custom = flatten(render('# a').primitives).filter(p => p.kind === 'custom')
    expect(custom.length).toBeGreaterThan(0)
    expect(custom.every(p => p.backends?.length === 1 && p.backends[0] === 'svg')).toBe(true)
  })
})

describe('node colors in html nodes', () => {
  const plugin = createHtmlNodesPlugin(() => ({ width: 10, height: 10 }))
  const html = (data: Record<string, unknown>) => {
    const { root } = parse('# a')
    root.data = data
    return (plugin.transform!(root.content, root)[0] as any).value
  }

  it('wraps the label in a span with the background color', () => {
    expect(html({ bgColor: 'red' })).toBe('<span style="background-color: red">a</span>')
  })

  it('wraps the label in a span with the text color', () => {
    expect(html({ textColor: '#eee' })).toBe('<span style="color: #eee">a</span>')
  })

  it('applies both colors in one span', () => {
    expect(html({ bgColor: '#111', textColor: '#eee' }))
      .toBe('<span style="background-color: #111; color: #eee">a</span>')
  })

  it('adds no span without colors', () => {
    expect(html({})).toBe('a')
  })
})

describe('inlinesToHtml: images and marks', () => {
  it('renders images with alt text', () => {
    expect(labelHtml('# a\n## ![alt](https://example.com/a.png)'))
      .toBe('<img src="https://example.com/a.png" alt="alt">')
  })

  it('preserves explicit image dimensions from the parser', () => {
    const { root } = parse('# <img src="photo.png" width="120" height="80" alt="Photo">')
    expect(inlinesToHtml(root.content)).toBe('<img src="photo.png" alt="Photo" width="120" height="80">')
  })

  it.each([0, -1, Infinity, NaN, '120" onload="alert(1)'])('omits invalid image dimensions: %j', width => {
    expect(inlinesToHtml([{ type: 'image', url: 'photo.png', data: { width } }]))
      .toBe('<img src="photo.png" alt="">')
  })

  it.each([
    ['![30x40](a.png)', '<img src="a.png" alt="" width="30" height="40">'],
    ['![30](a.png)', '<img src="a.png" alt="" width="30">'],
    ['![A photo|30x40](a.png)', '<img src="a.png" alt="A photo" width="30" height="40">'],
    ['![A photo|30](a.png)', '<img src="a.png" alt="A photo" width="30">'],
    ['![A|B](a.png)', '<img src="a.png" alt="A|B">'],
    ['![Top 10](a.png)', '<img src="a.png" alt="Top 10">'],
    ['<img src="a.png" width="120" alt="30x40">', '<img src="a.png" alt="30x40" width="120">'],
  ])('sizes external images like Obsidian: %s', (markdown, expected) => {
    expect(labelHtml(`# a\n## ${markdown}`)).toBe(expected)
  })

  it('drops javascript: image sources', () => {
    expect(labelHtml('# a\n## ![alt](javascript:alert(1))')).toBe('')
  })

  it('renders ==marks==', () => {
    expect(labelHtml('# a\n## ==hi==')).toBe('<mark>hi</mark>')
  })
})

describe('html nodes: content that is not ready when measured', () => {
  it('defers the render until the measurer says the content is ready', () => {
    const ready = Promise.resolve()
    const plugin = createHtmlNodesPlugin(() => ({ width: 10, height: 10, ready }))
    const deferred: Promise<unknown>[] = []
    const atom = (plugin.atoms as any).html
    atom.measure({ type: 'html', value: 'x' }, { font: {} }, { defer: (p: Promise<unknown>) => deferred.push(p) })
    expect(deferred).toEqual([ready])
  })
})

describe('createDomHtmlMeasurer: where content is measured', () => {
  const font: FontStyle = { family: 'sans-serif', size: 16, weight: 400, style: 'normal', lineHeight: 20 }

  it('measures ordinary labels in the document body, not in the host', () => {
    const host = document.createElement('div')
    const measure = createDomHtmlMeasurer(() => host)
    measure('x', font)
    expect(host.children).toHaveLength(0)
  })

  it('waits for the host of an embed to be attached before measuring', async () => {
    const host = document.createElement('div')
    const measure = createDomHtmlMeasurer(() => host)
    const result = measure('<mmng-embed linkText="x"></mmng-embed>', font)
    expect(result.ready).toBeInstanceOf(Promise)
    expect(host.children).toHaveLength(0)
  })
})
