import { beforeAll, describe, expect, test } from 'vitest'
import { build } from 'esbuild'
import { evalInObsidian } from 'obsidian-integration-testing'
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin'

// Runs the real src/html-nodes code inside Obsidian's renderer, where layout,
// fonts and foreignObject behave as they do for users. The callbacks cannot
// import, so the module and its markmap dependencies are bundled and evaluated.

let bundle: string

beforeAll(async () => {
  const result = await build({
    stdin: {
      contents: `
        import { parse } from '@markmap/parse'
        import remarkMath from 'remark-math'
        import { approximateMeasurer, defaultContentPlugins, primitivesToSVG, renderTree, renderTreeAsync } from '@markmap/render'
        import { createDomHtmlMeasurer, createHtmlNodesPlugin } from './src/html-nodes/html-nodes'
        import { takeScreenshot } from './src/rendering/screenshot'
        globalThis.__mm = { parse, remarkMath, approximateMeasurer, defaultContentPlugins, primitivesToSVG, renderTree, renderTreeAsync,
          createDomHtmlMeasurer, createHtmlNodesPlugin, takeScreenshot }`,
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    plugins: [{
      name: 'screenshot-context',
      setup(build) {
        build.onResolve({ filter: /^obsidian$/ }, () => ({ path: 'obsidian', namespace: 'screenshot-context' }))
        build.onResolve({ filter: /^src\/settings\/filesystem$/ }, () => ({ path: 'settings', namespace: 'screenshot-context' }))
        build.onLoad({ filter: /.*/, namespace: 'screenshot-context' }, ({ path }) => ({
          contents: path === 'obsidian'
            ? 'export class Notice {}; export const renderMath = (...args) => globalThis.__obsidian.renderMath(...args); export const loadPrism = () => globalThis.__obsidian.loadPrism(); export const loadMathJax = () => globalThis.__obsidian.loadMathJax(); export const finishRenderMath = () => globalThis.__obsidian.finishRenderMath()'
            : `export const ScreenshotBgStyle = { Transparent: 'transparent', Color: 'color', Theme: 'theme' };
               export const globalSettings = { screenshotBgStyle: 'transparent', screenshotTextColorEnabled: false };`,
        }))
      },
    }],
  })
  bundle = result.outputFiles[0].text
})

const run = <Result>(callback: (args: { bundle: string }) => Result | Promise<Result>) =>
  evalInObsidian({ vaultPath: getTemporaryVault().path, input: { bundle }, callback: callback as any }) as Promise<Result>

describe('html nodes in Obsidian', () => {
  test('embed measurement does not change with ancestor zoom', async () => {
    const sizes = await run(async ({ bundle }) => {
      ;(0, eval)(bundle)
      const app = (window as any).app
      const leaf = app.workspace.getLeaf(false)
      await leaf.openFile(app.vault.getAbstractFileByPath('Source/map.md'))
      const pluginId = 'obsidian-mindmap-nextgen'
      app.commands.executeCommandById(`${pluginId}:mindmapnextgen:unpinned`)
      const deadline = Date.now() + 5000
      while (!app.workspace.getLeavesOfType('mindmap-nextgen-plugin').length) {
        if (Date.now() >= deadline) throw new Error('The mindmap tab did not open')
        await new Promise(resolve => setTimeout(resolve, 20))
      }
      const view = app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0].view
      const host = document.createElement('div')
      host.style.cssText = 'position:absolute;width:600px;transform-origin:0 0'
      view.containerEl.append(host)
      const font = { family: 'sans-serif', size: 16, weight: 400, style: 'normal', lineHeight: 20 }
      const sizes = []
      try {
        for (const scale of [1, 0.5, 2]) {
          host.style.transform = `scale(${scale})`
          const measure = (globalThis as any).__mm.createDomHtmlMeasurer(() => host)
          const html = '<mmng-embed linkText="Source/target"></mmng-embed>'
          const initial = measure(html, font)
          if (initial.ready) await initial.ready
          const { width, height } = measure(html, font)
          sizes.push({ width, height })
        }
        return sizes
      } finally {
        host.remove()
      }
    })
    expect(sizes[0].width).toBeGreaterThan(0)
    expect(sizes[0].height).toBeGreaterThan(0)
    expect(sizes[1]).toEqual(sizes[0])
    expect(sizes[2]).toEqual(sizes[0])
  })

  test('screenshot capture restores the original inline colors', async () => {
    const result = await run(async ({ bundle }) => {
      ;(0, eval)(bundle)
      const host = document.createElement('div')
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('width', '400')
      svg.setAttribute('height', '200')
      svg.innerHTML = '<foreignObject width="180" height="50"><div xmlns="http://www.w3.org/1999/xhtml" style="color:rgb(255,0,0)">Screenshot label</div></foreignObject>'
      host.append(svg)
      document.body.append(host)
      const label = svg.querySelector('div')!
      const before = { svg: svg.style.color, label: label.style.color }
      const originalWrite = Object.getOwnPropertyDescriptor(navigator.clipboard, 'write')
      let captured: Blob | undefined
      Object.defineProperty(navigator.clipboard, 'write', {
        configurable: true,
        value: async (items: ClipboardItem[]) => { captured = await items[0].getType('image/png') },
      })
      try {
        await (globalThis as any).__mm.takeScreenshot({
          element: svg,
          options: { duration: 0 },
          transform: { k: 1 },
          fit: () => {},
        }, {})
        for (let attempt = 0; attempt < 50 && !captured; attempt++)
          await new Promise(resolve => setTimeout(resolve, 20))
        return { before, after: { svg: svg.style.color, label: label.style.color }, bytes: captured?.size ?? 0 }
      } finally {
        if (originalWrite) Object.defineProperty(navigator.clipboard, 'write', originalWrite)
        else Reflect.deleteProperty(navigator.clipboard, 'write')
        host.remove()
      }
    })
    expect(result.bytes).toBeGreaterThan(0)
    expect(result.after).toEqual(result.before)
  })

  test('the DOM measurer sizes html, grows with content and wraps at wrapWidth', async () => {
    const sizes = await run(({ bundle }) => {
      ;(0, eval)(bundle)
      const { createDomHtmlMeasurer } = (globalThis as any).__mm
      const measure = createDomHtmlMeasurer()
      const font = { family: 'sans-serif', size: 16, weight: 400, style: 'normal', lineHeight: 20 }
      const text = 'a fairly long label that needs to wrap onto several lines'
      return {
        short: measure('hi', font),
        long: measure(text, font),
        wrapped: measure(text, font, 80),
        bold: measure('<strong>hi</strong>', font),
        leftover: document.body.querySelectorAll('div[style*="visibility:hidden"]').length,
      }
    })
    expect(sizes.short.width).toBeGreaterThan(0)
    expect(sizes.short.height).toBeGreaterThan(0)
    expect(sizes.long.width).toBeGreaterThan(sizes.short.width)
    expect(sizes.wrapped.width).toBeLessThanOrEqual(80)
    expect(sizes.wrapped.height).toBeGreaterThan(sizes.long.height)
    expect(sizes.bold.width).toBeGreaterThan(sizes.short.width)
    expect(sizes.leftover).toBe(0)
  })

  test('a rendered map shows html labels in foreignObjects sized to their content', async () => {
    const nodes = await run(({ bundle }) => {
      ;(0, eval)(bundle)
      const mm = (globalThis as any).__mm
      const plugin = mm.createHtmlNodesPlugin(mm.createDomHtmlMeasurer())
      const { primitives } = mm.renderTree(mm.parse('# Root\n## **bold** label\n## [link](https://example.com)').root, {
        measurer: mm.approximateMeasurer,
        plugins: [...mm.defaultContentPlugins, plugin],
      })
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('width', '800')
      svg.setAttribute('height', '600')
      svg.innerHTML = mm.primitivesToSVG(primitives)
      document.body.append(svg)
      const result = Array.from(svg.querySelectorAll('foreignObject')).map(fo => ({
        html: fo.querySelector('div')!.innerHTML,
        declared: fo.getBoundingClientRect().width,
        content: fo.querySelector('div')!.scrollWidth,
      }))
      svg.remove()
      return result
    })
    expect(nodes.map(node => node.html)).toEqual(
      expect.arrayContaining(['Root', '<strong>bold</strong> label', '<a href="https://example.com">link</a>']))
    for (const node of nodes) expect(node.declared).toBeGreaterThanOrEqual(node.content)
  })

  test('math in a label renders as math and fits its foreignObject', async () => {
    const nodes = await run(async ({ bundle, obsidianModule }: any) => {
      ;(globalThis as any).__obsidian = obsidianModule
      ;(0, eval)(bundle)
      const mm = (globalThis as any).__mm
      const plugin = mm.createHtmlNodesPlugin(mm.createDomHtmlMeasurer())
      const { primitives } = await mm.renderTreeAsync(mm.parse('# Root\n## Math $x^2$', { plugins: [mm.remarkMath] }).root, {
        measurer: mm.approximateMeasurer,
        plugins: [...mm.defaultContentPlugins, plugin],
      })
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('width', '800')
      svg.setAttribute('height', '600')
      svg.innerHTML = mm.primitivesToSVG(primitives)
      document.body.append(svg)
      const result = Array.from(svg.querySelectorAll('foreignObject')).map(fo => ({
        hasMath: fo.querySelector('mjx-container') !== null,
        text: fo.textContent,
        declared: fo.getBoundingClientRect().width,
        content: fo.querySelector('div')!.scrollWidth,
      }))
      svg.remove()
      return result
    })
    const math = nodes.find(node => node.text?.startsWith('Math'))!
    expect(math.hasMath).toBe(true)
    expect(math.text).not.toContain('$')
    expect(math.declared).toBeGreaterThanOrEqual(math.content)
  })

  test('anchors inside a node label receive clicks', async () => {
    const clicked = await run(async ({ bundle }) => {
      ;(0, eval)(bundle)
      const app = (window as any).app
      const file = await app.vault.create('HtmlNodesClick.md', '# host')
      const leaf = app.workspace.getLeaf(false)
      await leaf.openFile(file)
      const container = leaf.view.containerEl as HTMLElement
      const mm = (globalThis as any).__mm
      const plugin = mm.createHtmlNodesPlugin(mm.createDomHtmlMeasurer())
      const { primitives, bounds } = mm.renderTree(mm.parse('# Root\n## [link](target)').root, {
        measurer: mm.approximateMeasurer,
        plugins: [...mm.defaultContentPlugins, plugin],
      })
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('width', '600')
      svg.setAttribute('height', '400')
      svg.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`)
      svg.style.cssText = 'position:absolute;top:0;left:0'
      svg.innerHTML = mm.primitivesToSVG(primitives)
      container.append(svg)
      const anchor = svg.querySelector('foreignObject a') as HTMLAnchorElement
      const { x, y, width, height } = anchor.getBoundingClientRect()
      const hit = document.elementFromPoint(x + width / 2, y + height / 2)
      let received = false
      svg.addEventListener('click', event => { received = event.target instanceof HTMLAnchorElement })
      anchor.click()
      svg.remove()
      return { hitIsAnchor: hit === anchor, received }
    })
    expect(clicked).toEqual({ hitIsAnchor: true, received: true })
  })
})
