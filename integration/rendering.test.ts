import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { WorkspaceLeaf } from 'obsidian'
import { afterEach, describe, expect, test } from 'vitest'
import { evalInObsidian } from 'obsidian-integration-testing'
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin'

// Regression tests for everything the markmap 1.0 upgrade can change in the
// rendered output: options -> layout/folding/colour, node content, embeds,
// click-to-fold, and the tab view with its toolbar.
//
// Each test creates its own notes, so no fixtures are added to global-setup.
// All knowledge of markmap's DOM (selectors, transform format) is in readMap
// and the interaction helpers, so the port only needs to touch those.

const { id: pluginId } = JSON.parse(readFileSync('manifest.json', 'utf8')) as { id: string }

type Scope = 'codeblock' | 'tab'
type MapNode = {
  text: string
  html: string
  stroke: string | null
  x: number
  y: number
  width: number
  height: number
}
type MapState = {
  nodes: MapNode[]
  scale: number
  widthRatio: number
  heightRatio: number
  centerX: number
  centerY: number
  toolbarTitles: string[]
}

let counter = 0

// Frontmatter settings apply to the whole note; fence settings to one block
function note(body: string, fileSettings: Record<string, unknown> = {}) {
  const lines = Object.entries({ animationDuration: 0, ...fileSettings })
    .map(([key, value]) => `  ${key}: ${JSON.stringify(value)}`)
  return `---\nmarkmap:\n${lines.join('\n')}\n---\n\n${body}`
}
const block = (markdown: string, blockSettings = '') =>
  `\`\`\`\`markmap\n${blockSettings ? `---\nmarkmap:\n${blockSettings}\n---\n` : ''}${markdown}\n\`\`\`\``

async function createNote(content: string, name = `Case${++counter}`) {
  const path = `Rendering/${name}.md`
  await evalInObsidian({
    vaultPath: getTemporaryVault().path,
    input: { path, content },
    callback: async ({ app, path, content }) => {
      const existing = app.vault.getFileByPath(path)
      if (existing) await app.vault.modify(existing, content)
      else {
        if (!app.vault.getFolderByPath('Rendering')) await app.vault.createFolder('Rendering')
        await app.vault.create(path, content)
      }
    },
  })
  return path
}

async function openNote(path: string) {
  await evalInObsidian({
    vaultPath: getTemporaryVault().path,
    input: { path },
    callback: async ({ app, path }) => {
      const file = app.vault.getFileByPath(path)
      if (!file) throw new Error(`Missing note: ${path}`)
      const leaf = app.workspace.getLeaf(false)
      await leaf.openFile(file, { state: { mode: 'preview' } })
      app.workspace.setActiveLeaf(leaf)
    },
  })
}

async function openTab() {
  await evalInObsidian({
    vaultPath: getTemporaryVault().path,
    input: { command: `${pluginId}:mindmapnextgen:unpinned` },
    callback: async ({ app, lib, command }) => {
      app.commands.executeCommandById(command)
      await lib.waitUntil({
        predicate: () => app.workspace.getLeavesOfType('mindmap-nextgen-plugin').length > 0,
        message: 'The mindmap tab must open',
      })
    },
  })
}

async function renderCodeBlock(markdown: string, fileSettings?: Record<string, unknown>, blockSettings = '') {
  await openNote(await createNote(note(block(markdown, blockSettings), fileSettings)))
  return readMap('codeblock')
}

async function renderTab(markdown: string, fileSettings?: Record<string, unknown>) {
  await openNote(await createNote(note(markdown, fileSettings)))
  await openTab()
  return readMap('tab')
}

// Waits for the map to finish rendering, fitting and animating, then reads it
async function readMap(scope: Scope, index = 0, minNodes = 1): Promise<MapState> {
  return evalInObsidian({
    vaultPath: getTemporaryVault().path,
    input: { scope, index, minNodes },
    callback: async ({ app, lib, scope, index, minNodes }) => {
      function findSvg() {
        const root = scope === 'tab'
          ? app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0]?.view.containerEl
          : app.workspace.getMostRecentLeaf()?.view.containerEl
        return Array.from(root?.querySelectorAll<SVGSVGElement>('svg.markmap') ?? [])
          .filter(svg => svg.getBoundingClientRect().width > 0)[index]
      }
      let previous = ''
      let stableSince = performance.now()
      await lib.waitUntil({
        timeoutInMilliseconds: 10_000,
        message: `${scope} mindmap must finish rendering and fitting`,
        predicate: () => {
          const svg = findSvg()
          const nodes = Array.from(svg?.querySelectorAll<SVGForeignObjectElement>('g[data-key^="node:"] foreignObject') ?? [])
          if (!svg || !svg.querySelector(':scope > g')?.hasAttribute('transform') || nodes.length < minNodes
            || nodes.some(node => (node.textContent?.trim() && !node.width.baseVal.value) || getComputedStyle(node.closest('g[data-key]')!).opacity !== '1')) return false
          const snapshot = `${svg.clientWidth},${svg.clientHeight},${svg.innerHTML}`
          if (snapshot !== previous) {
            previous = snapshot
            stableSince = performance.now()
          }
          return performance.now() - stableSince >= 400
        },
      })
      const svg = findSvg()
      const group = svg?.querySelector<SVGGElement>(':scope > g')
      if (!svg || !group) throw new Error(`Missing ${scope} mindmap`)
      const box = svg.getBoundingClientRect()
      const content = group.getBoundingClientRect()
      const nodes = Array.from(svg.querySelectorAll<SVGGElement>('g[data-key^="node:"]')).map(g => {
        const fo = g.querySelector('foreignObject')!
        const { e: x, f: y } = g.transform.baseVal.consolidate()!.matrix
        return {
          text: fo.textContent!.trim(),
          html: fo.innerHTML,
          stroke: /stroke:\s*([^;]+)/.exec(g.querySelector(':scope > path')?.getAttribute('style') ?? '')?.[1] ?? null,
          x,
          y,
          width: fo.width.baseVal.value,
          height: fo.height.baseVal.value,
        }
      })
      const container = svg.parentElement!
      return {
        nodes,
        scale: group.transform.baseVal.consolidate()!.matrix.a,
        widthRatio: content.width / box.width,
        heightRatio: content.height / box.height,
        centerX: (content.x - box.x + content.width / 2) / box.width,
        centerY: (content.y - box.y + content.height / 2) / box.height,
        toolbarTitles: Array.from(container.querySelectorAll('.markmap-toolbar button'))
          .map(item => item.getAttribute('title') ?? ''),
      }
    },
  })
}

// Click the fold circle of the node with the given text, then wait for the
// number of rendered nodes to change
async function clickFold(scope: Scope, text: string, index = 0) {
  await evalInObsidian({
    vaultPath: getTemporaryVault().path,
    input: { scope, text, index },
    callback: async ({ app, lib, scope, text, index }) => {
      const root = scope === 'tab'
        ? app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0]?.view.containerEl
        : app.workspace.getMostRecentLeaf()?.view.containerEl
      const svg = Array.from(root?.querySelectorAll<SVGSVGElement>('svg.markmap') ?? [])
        .filter(svg => svg.getBoundingClientRect().width > 0)[index]
      const count = () => svg?.querySelectorAll('g[data-key^="node:"]').length
      const before = count()
      const node = Array.from(svg?.querySelectorAll('g[data-key^="node:"]') ?? [])
        .find(g => g.querySelector('foreignObject')?.textContent?.trim() === text)
      const circle = node?.querySelector<SVGRectElement>(':scope > rect[rx]')
      if (!circle) throw new Error(`Missing fold circle for "${text}"`)
      await lib.clickElement({ element: circle as unknown as HTMLElement })
      await lib.waitUntil({
        predicate: () => count() !== before,
        message: `Clicking the fold circle of "${text}" must change the node count`,
      })
    },
  })
}

async function countCheckboxes() {
  return evalInObsidian({
    vaultPath: getTemporaryVault().path,
    callback: async ({ app }) =>
      Array.from(app.workspace.getMostRecentLeaf()?.view.containerEl.querySelectorAll<SVGSVGElement>('svg.markmap') ?? [])
        .filter(svg => svg.getBoundingClientRect().width > 0)[0]
        ?.querySelectorAll('g[data-key^="node:"] rect[style*="--mm-checkbox"]').length ?? 0,
  })
}

const texts = (map: MapState) => map.nodes.map(node => node.text)
const find = (map: MapState, text: string) => {
  const node = map.nodes.find(node => node.text === text)
  if (!node) throw new Error(`No rendered node "${text}" in ${JSON.stringify(texts(map))}`)
  return node
}

afterEach(async () => {
  await evalInObsidian({
    vaultPath: getTemporaryVault().path,
    callback: async ({ app, lib }) => {
      await lib.pressKey({ key: 'Escape' })
      const leaves: WorkspaceLeaf[] = []
      app.workspace.iterateAllLeaves(leaf => { leaves.push(leaf) })
      for (const leaf of leaves) leaf.detach()
    },
  })
})

const TREE = '# Root\n## A\n### A1\n#### A1a\n### A2\n## B\n### B1'

describe('structure', () => {
  test('renders every node in document order with its text', async () => {
    const map = await renderCodeBlock(TREE)
    expect(texts(map).sort()).toEqual(['A', 'A1', 'A1a', 'A2', 'B', 'B1', 'Root'])
  })

  test('children are laid out to the right of their parent and siblings top to bottom', async () => {
    const map = await renderCodeBlock(TREE)
    expect(find(map, 'A').x).toBeGreaterThan(find(map, 'Root').x)
    expect(find(map, 'A1').x).toBeGreaterThan(find(map, 'A').x)
    expect(find(map, 'B').y).toBeGreaterThan(find(map, 'A').y)
    expect(find(map, 'A2').y).toBeGreaterThan(find(map, 'A1').y)
  })

  test('list items render as nodes under their heading', async () => {
    const map = await renderCodeBlock('# R\n## H\n- one\n  - two\n- three')
    expect(texts(map).sort()).toEqual(['H', 'R', 'one', 'three', 'two'])
    expect(find(map, 'two').x).toBeGreaterThan(find(map, 'one').x)
  })

  test('a list with no heading renders under an empty root', async () => {
    const map = await renderCodeBlock('- a\n- b')
    expect(map.nodes).toHaveLength(3)
    expect(texts(map)).toEqual(expect.arrayContaining(['a', 'b']))
  })

  test('two code blocks in one note render independently', async () => {
    await openNote(await createNote(note(`${block('# One\n## a')}\n\n${block('# Two\n## b\n## c')}`)))
    const first = await readMap('codeblock', 0)
    const second = await readMap('codeblock', 1)
    expect(texts(first).sort()).toEqual(['One', 'a'])
    expect(texts(second).sort()).toEqual(['Two', 'b', 'c'])
  })

  test('a code block is fitted inside its container', async () => {
    const map = await renderCodeBlock(TREE)
    expect(Math.max(map.widthRatio, map.heightRatio)).toBeGreaterThan(0.9)
    expect(Math.max(map.widthRatio, map.heightRatio)).toBeLessThan(1.1)
    expect(Math.abs(map.centerX - 0.5)).toBeLessThan(0.05)
    expect(Math.abs(map.centerY - 0.5)).toBeLessThan(0.05)
  })
})

describe('initial fold level (initialExpandLevel)', () => {
  test.each([
    [-1, 7],
    [0, 1],
    [1, 3],
    [2, 6],
    [3, 7],
    [4, 7],
  ])('level %s shows %s nodes', async (level, count) => {
    const map = await renderCodeBlock(TREE, { initialExpandLevel: level })
    expect(map.nodes).toHaveLength(count)
  })

  test('level 1 shows only the root and its children', async () => {
    const map = await renderCodeBlock(TREE, { initialExpandLevel: 1 })
    expect(texts(map).sort()).toEqual(['A', 'B', 'Root'])
  })

  test('a code block setting overrides the note setting', async () => {
    const map = await renderCodeBlock(TREE, { initialExpandLevel: -1 }, '  initialExpandLevel: 0')
    expect(map.nodes).toHaveLength(1)
  })

  test('a note setting overrides the global default', async () => {
    const map = await renderCodeBlock(TREE, { initialExpandLevel: 1 })
    expect(map.nodes).toHaveLength(3)
  })
})

describe('fold comments', () => {
  test('<!-- fold: this --> hides the children of that node only', async () => {
    const map = await renderCodeBlock('# Root\n## A <!-- fold: this -->\n### A1\n## B\n### B1')
    expect(texts(map).sort()).toEqual(['A', 'B', 'B1', 'Root'])
    expect(texts(map)).not.toContain('A1')
  })

  test('<!-- fold: tree --> hides the children of that node', async () => {
    const map = await renderCodeBlock('# Root\n## A <!-- fold: tree -->\n### A1\n#### A1a\n## B')
    expect(texts(map)).not.toContain('A1')
    expect(texts(map)).toContain('B')
  })

  test('fold comments also work on list items', async () => {
    const map = await renderCodeBlock('# Root\n- a <!-- fold: this -->\n  - a1\n- b')
    expect(texts(map)).not.toContain('a1')
    expect(texts(map)).toContain('b')
  })
})

describe('initialExpandLevel combined with fold comments', () => {
  const md = (kind: string) =>
    `# Root\n## A <!-- fold: ${kind} -->\n### A1\n#### A1a\n## B\n### B1`

  test.each([
    ['this', -1, ['A', 'B', 'B1', 'Root']],
    ['tree', -1, ['A', 'B', 'B1', 'Root']],
    ['this', 0, ['Root']],
    ['tree', 0, ['Root']],
    ['this', 2, ['A', 'B', 'B1', 'Root']],
    ['tree', 2, ['A', 'B', 'B1', 'Root']],
    ['this', 4, ['A', 'B', 'B1', 'Root']],
    ['tree', 4, ['A', 'B', 'B1', 'Root']],
  ])('fold: %s with initialExpandLevel %s shows %j', async (kind, level, expected) => {
    const map = await renderCodeBlock(md(kind), { initialExpandLevel: level })
    expect(texts(map).sort()).toEqual(expected)
  })

  test('a fold comment still folds its node when initialExpandLevel is large', async () => {
    const map = await renderCodeBlock(md('this'), { initialExpandLevel: 10 })
    expect(texts(map)).not.toContain('A1')
    expect(texts(map)).toContain('B1')
  })
})

describe('click to fold', () => {
  test('clicking a node circle folds and unfolds its children', async () => {
    const full = await renderCodeBlock(TREE)
    expect(full.nodes).toHaveLength(7)

    await clickFold('codeblock', 'A')
    const folded = await readMap('codeblock')
    expect(texts(folded).sort()).toEqual(['A', 'B', 'B1', 'Root'])

    await clickFold('codeblock', 'A')
    const unfolded = await readMap('codeblock', 0, 7)
    expect(unfolded.nodes).toHaveLength(7)
  })

  test('folding a node leaves its siblings in place', async () => {
    await renderCodeBlock(TREE)
    await clickFold('codeblock', 'A')
    const map = await readMap('codeblock')
    expect(texts(map)).toEqual(expect.arrayContaining(['B', 'B1']))
  })
})

describe('layout options', () => {
  const FLAT = '# Root\n## A\n## B'

  test('spacingHorizontal sets the gap between a node and its children', async () => {
    const narrow = await renderCodeBlock(FLAT, { spacingHorizontal: 20 })
    const wide = await renderCodeBlock(FLAT, { spacingHorizontal: 200 })
    const gap = (map: MapState) => find(map, 'A').x - find(map, 'Root').x
    expect(gap(wide) - gap(narrow)).toBeCloseTo(180, 0)
  })

  test('spacingVertical sets the gap between siblings', async () => {
    const tight = await renderCodeBlock(FLAT, { spacingVertical: 5 })
    const loose = await renderCodeBlock(FLAT, { spacingVertical: 55 })
    const gap = (map: MapState) => find(map, 'B').y - find(map, 'A').y
    expect(gap(loose) - gap(tight)).toBeCloseTo(50, 0)
  })

  test('maxWidth wraps long node text', async () => {
    const long = '# Root\n## This is a very long node text that must wrap once a maximum width is set'
    const free = await renderCodeBlock(long, { maxWidth: 0 })
    const capped = await renderCodeBlock(long, { maxWidth: 100 })
    const text = 'This is a very long node text that must wrap once a maximum width is set'
    expect(find(capped, text).width).toBeLessThan(find(free, text).width)
    expect(find(capped, text).width).toBeLessThanOrEqual(130)
    expect(find(capped, text).height).toBeGreaterThan(find(free, text).height)
  })

  test('maxWidth 0 leaves long text on one line', async () => {
    const map = await renderCodeBlock('# Root\n## A fairly long single line of node text', { maxWidth: 0 })
    const node = find(map, 'A fairly long single line of node text')
    expect(node.height).toBeLessThan(40)
  })

  test('paddingX widens the space a node takes before its children', async () => {
    const narrow = await renderCodeBlock(FLAT, { paddingX: 0 })
    const wide = await renderCodeBlock(FLAT, { paddingX: 20 })
    const gap = (map: MapState) => find(map, 'A').x - find(map, 'Root').x
    expect(gap(wide)).toBeGreaterThan(gap(narrow))
  })

  test('animationDuration 0 renders the final state immediately', async () => {
    const map = await renderCodeBlock(TREE, { animationDuration: 0 })
    expect(map.nodes).toHaveLength(7)
  })
})

describe('colouring', () => {
  const DEEP = '# Root\n## A\n### A1\n#### A1a\n##### A1a1\n## B'
  const colours = {
    depth1Color: '#ff0000',
    depth2Color: '#00ff00',
    depth3Color: '#0000ff',
    defaultColor: '#111111',
  }

  test('depth colouring uses the depth 1-3 colours then the default', async () => {
    const map = await renderCodeBlock(DEEP, { coloring: 'depth', ...colours })
    expect(find(map, 'Root').stroke).toBe('#ff0000')
    expect(find(map, 'A').stroke).toBe('#00ff00')
    expect(find(map, 'A1').stroke).toBe('#0000ff')
    expect(find(map, 'A1a').stroke).toBe('#111111')
    expect(find(map, 'A1a1').stroke).toBe('#111111')
  })

  test('depth colouring with a custom colour list cycles through it by depth', async () => {
    const map = await renderCodeBlock(DEEP, { coloring: 'depth', color: ['#111111', '#222222'] })
    expect(find(map, 'Root').stroke).toBe('#222222')
    expect(find(map, 'A').stroke).toBe('#111111')
    expect(find(map, 'A1').stroke).toBe('#222222')
  })

  test('single colouring paints every node with the default colour', async () => {
    const map = await renderCodeBlock(DEEP, { coloring: 'single', defaultColor: '#123456' })
    expect(map.nodes.map(node => node.stroke)).toEqual(Array(map.nodes.length).fill('#123456'))
  })

  test('branch colouring gives each top-level branch its own colour', async () => {
    const map = await renderCodeBlock(DEEP, { coloring: 'branch' })
    expect(find(map, 'A').stroke).toBeTruthy()
    expect(find(map, 'B').stroke).toBeTruthy()
    expect(find(map, 'A').stroke).not.toBe(find(map, 'B').stroke)
  })

  test('branch colouring with colorFreezeLevel 1 gives the whole map one colour', async () => {
    const map = await renderCodeBlock(DEEP, { coloring: 'branch', colorFreezeLevel: 1 })
    expect(new Set(map.nodes.map(node => node.stroke)).size).toBe(1)
  })

  test('branch colouring with colorFreezeLevel 2 keeps a branch one colour', async () => {
    const map = await renderCodeBlock(DEEP, { coloring: 'branch', colorFreezeLevel: 2 })
    const branch = find(map, 'A').stroke
    expect(find(map, 'A1').stroke).toBe(branch)
    expect(find(map, 'A1a').stroke).toBe(branch)
    expect(find(map, 'A1a1').stroke).toBe(branch)
    expect(find(map, 'B').stroke).not.toBe(branch)
  })

  test('branch colouring with a custom colour list uses those colours', async () => {
    const map = await renderCodeBlock('# Root\n## A\n## B', { coloring: 'branch', color: ['#aa0000', '#00aa00'] })
    const strokes = [find(map, 'A').stroke, find(map, 'B').stroke]
    expect(strokes.every(stroke => ['#aa0000', '#00aa00'].includes(stroke!))).toBe(true)
    expect(strokes[0]).not.toBe(strokes[1])
  })

  test('<!-- nodeColor --> overrides the colour for a node and its descendants', async () => {
    const map = await renderCodeBlock(
      '# Root\n## A <!-- nodeColor: #abcdef -->\n### A1\n## B',
      { coloring: 'single', defaultColor: '#123456' },
    )
    expect(find(map, 'A').stroke).toBe('#abcdef')
    expect(find(map, 'A1').stroke).toBe('#abcdef')
    expect(find(map, 'B').stroke).toBe('#123456')
  })

  test('<!-- nodeColor --> overrides depth colouring', async () => {
    const map = await renderCodeBlock('# Root\n## A <!-- nodeColor: #abcdef -->\n### A1\n## B', { coloring: 'depth' })
    expect(find(map, 'A').stroke).toBe('#abcdef')
    expect(find(map, 'A1').stroke).toBe('#abcdef')
    expect(find(map, 'B').stroke).not.toBe('#abcdef')
  })

  test('<!-- nodeColor --> overrides branch colouring', async () => {
    const map = await renderCodeBlock('# Root\n## A <!-- nodeColor: #abcdef -->\n### A1\n## B', { coloring: 'branch' })
    expect(find(map, 'A').stroke).toBe('#abcdef')
    expect(find(map, 'A1').stroke).toBe('#abcdef')
    expect(find(map, 'B').stroke).not.toBe('#abcdef')
  })

  test('a nested <!-- nodeColor --> replaces the inherited one', async () => {
    const map = await renderCodeBlock(
      '# Root <!-- nodeColor: #aa0000 -->\n## A\n### A1 <!-- nodeColor: #00aa00 -->\n#### A1a',
      { coloring: 'single' },
    )
    expect(find(map, 'A').stroke).toBe('#aa0000')
    expect(find(map, 'A1').stroke).toBe('#00aa00')
    expect(find(map, 'A1a').stroke).toBe('#00aa00')
  })
})

describe('node content', () => {
  test('inline formatting renders as elements inside the node', async () => {
    const map = await renderCodeBlock('# Root\n## **bold** *it* `code` ~~gone~~')
    const html = map.nodes.find(node => node.text.startsWith('bold'))!.html
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<em>it</em>')
    expect(html).toContain('<code>code</code>')
    expect(html).toContain('<del>gone</del>')
  })

  test('markdown links render as anchors', async () => {
    const map = await renderCodeBlock('# Root\n## [site](https://example.com/x)')
    expect(find(map, 'site').html).toContain('<a href="https://example.com/x">site</a>')
  })

  test('wikilinks render as anchors with the target as href', async () => {
    const map = await renderCodeBlock('# Root\n## [[Target note|shown]]')
    expect(find(map, 'shown').html).toContain('<a href="Target note">shown</a>')
  })

  test('bgColor and color comments style the node text', async () => {
    const map = await renderCodeBlock('# Root\n## Styled <!-- bgColor: #112233; color: #ddeeff -->')
    const html = find(map, 'Styled').html
    expect(html).toContain('background-color: #112233')
    expect(html).toContain('color: #ddeeff')
  })

  // markmap 1.0 does not render math in labels
  test('math is rendered in labels', async () => {
    const map = await renderCodeBlock('# Root\n## Euler $e^{i\\pi}$')
    expect(map.nodes.some(node => node.html.includes('mjx-container'))).toBe(true)
    expect(texts(map).some(text => text.includes('$'))).toBe(false)
  })

  test('task list items render a checkbox icon', async () => {
    const map = await renderCodeBlock('# Root\n- [ ] todo\n- [x] done')
    expect(await countCheckboxes()).toBe(2)
  })

  test('images render as img elements', async () => {
    const map = await renderCodeBlock('# Root\n## ![alt](https://example.com/a.png)')
    expect(map.nodes.some(node => node.html.includes('<img'))).toBe(true)
  })

  test('code blocks render as nodes', async () => {
    const map = await renderCodeBlock('# Root\n```js\nconst x = 1\n```')
    expect(map.nodes.some(node => node.html.includes('<pre') && node.html.includes('language-js') && node.text === 'const x = 1')).toBe(true)
  })

  test('tables render as nodes', async () => {
    const map = await renderCodeBlock('# Root\n| h1 | h2 |\n|----|----|\n| c1 | c2 |')
    expect(map.nodes.some(node => node.html.includes('<table>') && node.html.includes('<td>c2</td>'))).toBe(true)
  })

  test('paragraphs are not rendered as nodes', async () => {
    const map = await renderCodeBlock('# Root\n\nJust a paragraph.\n\n- item')
    expect(texts(map).sort()).toEqual(['Root', 'item'])
  })
})

describe('embeds (tab only)', () => {
  async function renderWithEmbeds() {
    await evalInObsidian({
      vaultPath: getTemporaryVault().path,
      callback: async ({ app }) => {
        if (!app.vault.getFolderByPath('Rendering')) await app.vault.createFolder('Rendering')
        if (!app.vault.getFileByPath('Rendering/Embedded note.md'))
          await app.vault.create('Rendering/Embedded note.md', '# Embedded heading\nEmbedded body')
        if (!app.vault.getFileByPath('Rendering/pixel.png')) {
          const png = Uint8Array.from(atob(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
          ), c => c.charCodeAt(0))
          await app.vault.createBinary('Rendering/pixel.png', png.buffer)
        }
      },
    })
    await openNote(await createNote(note(
      '# Root\n## ![[pixel.png]]\n## ![[Embedded note]]\n## ![[Does not exist]]'
    )))
    await openTab()
    await readMap('tab', 0, 4)
    return evalInObsidian({
      vaultPath: getTemporaryVault().path,
      callback: async ({ app, lib }) => {
        const svg = () => app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0].view.containerEl.querySelector('svg.markmap')!
        await lib.waitUntil({
          timeoutInMilliseconds: 10_000,
          message: 'Embeds must finish rendering',
          predicate: () => !!svg().querySelector('.internal-embed img')
            && !!svg().querySelector('.markdown-embed-title')
            && !!svg().querySelector('.file-not-found'),
        })
        return {
          imageEmbeds: svg().querySelectorAll('.internal-embed img').length,
          noteTitle: svg().querySelector('.markdown-embed-title')!.textContent,
          notFound: svg().querySelector('.file-not-found')!.textContent,
          customElements: svg().querySelectorAll('mmng-embed').length,
        }
      },
    })
  }

  test('![[image]] renders the image, ![[note]] renders its title, a missing file renders an error', async () => {
    const embeds = await renderWithEmbeds()
    expect(embeds.imageEmbeds).toBe(1)
    expect(embeds.noteTitle).toBe('Embedded note')
    expect(embeds.notFound).toBe('File not found: Does not exist')
  })

  test('the temporary embed element is replaced by the rendered embed', async () => {
    const embeds = await renderWithEmbeds()
    expect(embeds.customElements).toBe(0)
  })
})

describe('tab view', () => {
  test('renders the active note as a mindmap', async () => {
    const map = await renderTab('# Root\n## A\n## B')
    expect(texts(map).sort()).toEqual(['A', 'B', 'Root'])
  })

  test('applies the note settings', async () => {
    const map = await renderTab(TREE, { initialExpandLevel: 1, coloring: 'single', defaultColor: '#123456' })
    expect(map.nodes).toHaveLength(3)
    expect(map.nodes.map(node => node.stroke)).toEqual(Array(3).fill('#123456'))
  })

  test('is fitted inside the tab', async () => {
    const map = await renderTab(TREE)
    expect(Math.max(map.widthRatio, map.heightRatio)).toBeGreaterThan(0.5)
    expect(Math.max(map.widthRatio, map.heightRatio)).toBeLessThan(1.05)
    expect(Math.abs(map.centerX - 0.5)).toBeLessThan(0.05)
    expect(Math.abs(map.centerY - 0.5)).toBeLessThan(0.05)
  })

  test('a list-only note uses the note title as the root (titleAsRootNode)', async () => {
    const path = await createNote(note('- a\n- b'), 'Title source')
    await openNote(path)
    await openTab()
    const map = await readMap('tab')
    expect(texts(map)).toContain('Title source')
  })

  test('titleAsRootNode false leaves the root empty', async () => {
    const path = await createNote(note('- a\n- b', { titleAsRootNode: false }), 'No title source')
    await openNote(path)
    await openTab()
    const map = await readMap('tab')
    expect(texts(map)).not.toContain('No title source')
    expect(texts(map)).toEqual(expect.arrayContaining(['a', 'b']))
  })

  test('the initial fit waits for an image-only heading to load', async () => {
    let release!: () => void
    const ready = new Promise<void>(resolve => { release = resolve })
    const server = createServer(async (_request, response) => {
      await ready
      response.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'max-age=3600' })
      response.end('<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1000"></svg>')
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    try {
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Missing image server address')
      const path = await createNote(note(`# ![](http://127.0.0.1:${address.port}/heading.svg)`))
      await openNote(path)
      await openTab()
      await evalInObsidian({
        vaultPath: getTemporaryVault().path,
        callback: async ({ app, lib }) => {
          await lib.waitUntil({
            predicate: () => !!app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0]
              ?.view.containerEl.querySelector('svg.markmap foreignObject img'),
            message: 'The image label must appear before the image loads',
          })
        },
      })
      release()
      const map = await readMap('tab')
      expect(map.widthRatio).toBeLessThan(1.05)
      expect(map.heightRatio).toBeLessThan(1.05)
    } finally {
      release()
      server.closeAllConnections()
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    }
  })

  test('an image-only heading is kept instead of the note title', async () => {
    await evalInObsidian({
      vaultPath: getTemporaryVault().path,
      callback: async ({ app }) => {
        await app.vault.create('heading-image.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>')
      },
    })
    const path = await createNote(note('# ![](heading-image.svg)\n## child'), 'Image heading source')
    await openNote(path)
    await openTab()
    const map = await readMap('tab')
    expect(map.nodes.some(node => node.html.includes('<img'))).toBe(true)
    expect(texts(map)).not.toContain('Image heading source')
  })

  test('a heading root is kept instead of the note title', async () => {
    const path = await createNote(note('# My heading\n## child'), 'Ignored title')
    await openNote(path)
    await openTab()
    const map = await readMap('tab')
    expect(texts(map)).toContain('My heading')
    expect(texts(map)).not.toContain('Ignored title')
  })

  test('follows the active note when another note is opened', async () => {
    await renderTab('# First\n## one')
    await openNote(await createNote(note('# Second\n## two')))
    await evalInObsidian({
      vaultPath: getTemporaryVault().path,
      callback: async ({ app, lib }) => {
        await lib.waitUntil({
          predicate: () => !!app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0]
            ?.view.containerEl.textContent?.includes('Second'),
          message: 'The tab must show the newly opened note',
        })
      },
    })
    const map = await readMap('tab')
    expect(texts(map).sort()).toEqual(['Second', 'two'])
  })

  test('click-to-fold works in the tab', async () => {
    await renderTab(TREE)
    await clickFold('tab', 'A')
    const map = await readMap('tab')
    expect(texts(map).sort()).toEqual(['A', 'B', 'B1', 'Root'])
  })

  test('collapse all folds everything but the root', async () => {
    await renderTab(TREE)
    await evalInObsidian({
      vaultPath: getTemporaryVault().path,
      callback: async ({ app }) => {
        const view = app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0].view as unknown as {
          renderer: { collapseAll(): void }
        }
        view.renderer.collapseAll()
      },
    })
    const map = await readMap('tab')
    expect(texts(map)).toEqual(['Root'])
  })

  test('collapse all keeps the note settings (colour, spacing)', async () => {
    await renderTab(TREE, { coloring: 'single', defaultColor: '#123456' })
    await evalInObsidian({
      vaultPath: getTemporaryVault().path,
      callback: async ({ app }) => {
        const view = app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0].view as unknown as {
          renderer: { collapseAll(): void }
        }
        view.renderer.collapseAll()
      },
    })
    const map = await readMap('tab')
    expect(find(map, 'Root').stroke).toBe('#123456')
  })
})

describe('toolbar (tab only)', () => {
  test('has zoom in, zoom out, fit and expand-all buttons', async () => {
    const map = await renderTab(TREE)
    expect(map.toolbarTitles).toEqual(expect.arrayContaining([
      'Zoom in', 'Zoom out', 'Fit to view', 'Expand all',
    ]))
  })

  async function clickToolbar(title: string) {
    await evalInObsidian({
      vaultPath: getTemporaryVault().path,
      input: { title },
      callback: async ({ app, lib, title }) => {
        const item = Array.from(app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0]
          .view.containerEl.querySelectorAll<HTMLElement>('.markmap-toolbar button'))
          .find(item => item.getAttribute('title') === title)
        if (!item) throw new Error(`Missing toolbar button "${title}"`)
        await lib.clickElement({ element: item })
      },
    })
  }

  test('zoom in enlarges the map and zoom out shrinks it', async () => {
    const start = await renderTab(TREE)
    await clickToolbar('Zoom in')
    const zoomedIn = await readMap('tab')
    expect(zoomedIn.scale).toBeGreaterThan(start.scale)
    await clickToolbar('Zoom out')
    await clickToolbar('Zoom out')
    const zoomedOut = await readMap('tab')
    expect(zoomedOut.scale).toBeLessThan(start.scale)
  })
})
